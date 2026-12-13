/**
 * The HTTP application. Platform-neutral: it receives its dependencies (store, hub, settings)
 * per request, so the same code runs on Cloudflare Workers (worker.ts) and on Node (server-node.ts).
 */
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import {
  Command, DeviceConfig, IngestBatch, RegisterRequest, PROTOCOL_VERSION,
} from "@sentra/protocol";
import type { Geocoder, LiveHub, LiveSummary, RateGate, Store, UserRow } from "./ports";
import { randomToken, sha256, hashPassword, verifyPassword } from "./domain/crypto";
import { deviceFromToken } from "./domain/ingest";
import { canSeeDevice } from "./domain/rbac";
import { jumpLitres, rawToLitres } from "./domain/fuel";
import { buildTrack, lateAfterS } from "./domain/track";
import { mergeEvents, mergeHistory, type HistoryRow } from "./domain/unsaved";
import { buildOutages, silentNowReason } from "./domain/outages";
import { normalizePlate } from "./domain/plate";
import { PlaceService } from "./domain/places";
import { issueToken, requirePermission, requireUser, type SessionUser } from "./auth/session";

export interface Deps {
  store: Store;
  hub: LiveHub;
  jwtSecret: string;
  provisionKeys: string[];
  bootstrapAdmin?: string;          // "email:password", used once when there are no users
  corsOrigin: string;
  /** Optional: WebSocket live feed (Cloudflare: FleetHub). */
  connectLive?: (req: Request, allowed: string[] | null) => Promise<Response>;
  /** Optional: place names for positions. Without a geocoder only cached names are shown. */
  geocoder?: Geocoder | null;
  gate?: RateGate | null;
  geocodePerMinute?: number;
  /** Optional: release per-request resources (Workers: close the DB connection). */
  close?: () => Promise<void>;
}

type Env = { Variables: { deps: Deps; user: SessionUser } };

const deps = (c: Context<Env>) => c.get("deps");
const places = (c: Context<Env>) => {
  const d = deps(c);
  return new PlaceService(d.store, d.geocoder ?? null, d.gate ?? null, { maxLookupsPerCall: 2, perMinute: d.geocodePerMinute ?? 4 });
};
const user = (c: Context<Env>) => c.get("user");
const json = async <S extends z.ZodTypeAny>(c: Context<Env>, schema: S): Promise<z.output<S>> => {
  const body = await c.req.json().catch(() => null);
  const r = schema.safeParse(body);
  if (!r.success) throw new HTTPException(400, { message: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  return r.data;
};

export function createApp(resolve: (c: Context<Env>) => Deps | Promise<Deps>) {
  const app = new Hono<Env>();

  app.use("*", async (c, next) => {
    const d = await resolve(c);
    c.set("deps", d);
    try { await next(); }
    finally {
      if (d.close) {
        let ctx: { waitUntil(p: Promise<unknown>): void } | undefined;
        try { ctx = c.executionCtx; } catch { /* Node: no execution context */ }
        ctx ? ctx.waitUntil(d.close()) : await d.close();
      }
    }
  });
  app.use("/api/*", async (c, next) => cors({ origin: deps(c).corsOrigin, allowHeaders: ["Authorization", "Content-Type"] })(c, next));

  app.onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "internal error" }, 500);
  });

  app.get("/", (c) => c.json({ name: "sentra-api", protocol: PROTOCOL_VERSION }));

  // =========================================================================== device API (/v1)
  app.post("/v1/register", async (c) => {
    const key = c.req.header("X-Provision-Key") ?? "";
    if (!deps(c).provisionKeys.includes(key)) return c.json({ error: "bad provision key" }, 403);
    const req = await json(c, RegisterRequest);
    const d = await deps(c).store.upsertPending(req.dev, req.fw, req.hw);
    if (d.status === "rejected") return c.json({ state: "rejected" }, 403);
    if (d.status === "pending") return c.json({ state: "pending", retry: 60 }, 202);   // box connects within a minute of approval
    // Approved: issue a fresh token (old one stops working). Only the hash is stored.
    const token = `${d.id}.${randomToken()}`;
    const hash = await sha256(token);
    await deps(c).store.setTokenHash(d.id, hash);
    await deps(c).hub.provision(d.id, { tokenHash: hash, config: d.config });
    await deps(c).store.write({ userId: null, action: "device.token_issued", target: d.id });
    return c.json({ state: "approved", token, cfg: d.config });
  });

  const deviceAuth = async (c: Context<Env>) => {
    const h = c.req.header("Authorization") ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7) : "";
    const dev = deviceFromToken(token);
    if (!dev) throw new HTTPException(401, { message: "bad token" });
    return { dev, hash: await sha256(token) };
  };

  app.post("/v1/ingest", async (c) => {
    const { dev, hash } = await deviceAuth(c);
    const batch = await json(c, IngestBatch);
    if (batch.dev !== dev) return c.json({ error: "token does not match device" }, 401);
    const num = (h: string) => { const v = Number(c.req.header(h)); return Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined; };
    const r = await deps(c).hub.ingest(batch, hash, { uptime: num("X-Uptime"), boot: num("X-Boot") });
    if (r.status === "unauthorized") return c.json({ error: "unauthorized" }, 401);
    return c.json({ ok: true, time: Math.floor(Date.now() / 1000), cfgv: r.cfgv, cmd: r.cmd }, r.status === "duplicate" ? 409 : 200);
  });

  app.get("/v1/config", async (c) => {
    const { dev, hash } = await deviceAuth(c);
    const cfg = await deps(c).hub.deviceConfig(dev, hash);
    return cfg ? c.json(cfg) : c.json({ error: "unauthorized" }, 401);
  });

  // =========================================================================== dashboard API (/api)
  app.post("/api/auth/login", async (c) => {
    const body = await json(c, z.object({ email: z.string().email(), password: z.string().min(1) }));
    const d = deps(c);
    if ((await d.store.countUsers()) === 0 && d.bootstrapAdmin) {
      const [email, ...rest] = d.bootstrapAdmin.split(":");
      await d.store.create({ email, name: "Administrator", role: "admin", passwordHash: await hashPassword(rest.join(":")), devices: [], active: true });
    }
    const u = await d.store.byEmail(body.email);
    if (!u || !u.active || !(await verifyPassword(body.password, u.passwordHash))) {
      await d.store.write({ userId: null, action: "auth.login_failed", target: body.email });
      return c.json({ error: "wrong email or password" }, 401);
    }
    await d.store.write({ userId: u.id, action: "auth.login" });
    const s: SessionUser = { id: u.id, email: u.email, role: u.role, devices: u.devices };
    return c.json({ token: await issueToken(s, d.jwtSecret), user: publicUser(u) });
  });

  const authed = new Hono<Env>();
  authed.use("*", requireUser((c) => deps(c as Context<Env>).jwtSecret, (c) => deps(c as Context<Env>).store));

  const visible = (c: Context<Env>, dev: string) => {
    if (!canSeeDevice(user(c), dev)) throw new HTTPException(404, { message: "no such device" });
  };
  /** Saved history + what the vehicle's hub has not written to the database yet: charts are live. */
  const historyNow = async (c: Context<Env>, dev: string, from: Date, to: Date, step: number) => {
    const [saved, unsaved] = await Promise.all([deps(c).store.history(dev, from, to, step), deps(c).hub.unsaved(dev)]);
    return mergeHistory(saved as unknown as HistoryRow[], unsaved.records, from, to, step);
  };
  const mustGet = async (c: Context<Env>, dev: string) => {
    visible(c, dev);
    const d = await deps(c).store.get(dev);
    if (!d) throw new HTTPException(404, { message: "no such device" });
    return d;
  };

  authed.get("/me", (c) => c.json(user(c)));
  authed.get("/meta", (c) => c.json({ placeAttribution: places(c).attribution }));

  // ---- fleet
  authed.get("/devices", requirePermission("fleet.view"), async (c) => {
    const [rows, live] = await Promise.all([deps(c).store.listDevices(), deps(c).hub.fleetSnapshot()]);
    const liveBy = new Map(live.map((s) => [s.dev, s]));
    const visible = rows.filter((d) => canSeeDevice(user(c), d.id));
    const states = visible.map((d) => liveBy.get(d.id) ?? d.lastState);
    const names = await places(c).names(states.map((s) => (s?.la != null && s.lo != null ? { lat: s.la, lon: s.lo } : null)));
    const out = visible.map((d, i) => {
      const s = states[i];
      return {
        place: names[i],
        id: d.id, name: d.name, plate: d.plate, status: d.status, hasToken: !!d.tokenHash, fw: d.fw, hw: d.hw, lastSeen: s ? new Date(s.at).toISOString() : d.lastSeen,
        live: s ? withLitres(s, d.calibration) : null, calibration: d.calibration, cfgv: d.config.cfgv,
        silentReason: d.status === "approved" ? silentNowReason(s ?? null, d.config.park?.upload_s ?? 600) : null,
      };
    });
    return c.json(out);
  });

  authed.get("/live", requirePermission("fleet.view"), async (c) => {
    if (c.req.header("Upgrade") === "websocket" && deps(c).connectLive) {
      const u = user(c);
      return deps(c).connectLive!(c.req.raw, u.role === "viewer" ? u.devices : null);
    }
    const all = await deps(c).hub.fleetSnapshot();
    return c.json(all.filter((s) => canSeeDevice(user(c), s.dev)));
  });

  authed.get("/devices/:id", requirePermission("fleet.view"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const { tokenHash, ...rest } = d;
    return c.json({ ...rest, hasToken: !!tokenHash });
  });

  authed.get("/devices/:id/history", requirePermission("fleet.view"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const q = z.object({
      from: z.coerce.date(), to: z.coerce.date().default(() => new Date()),
      step: z.coerce.number().int().min(0).max(86400).optional(),
    }).parse(c.req.query());
    const span = (q.to.getTime() - q.from.getTime()) / 1000;
    if (span <= 0 || span > 92 * 86400) throw new HTTPException(400, { message: "range must be 1 s – 92 days" });
    const step = q.step ?? (span <= 6 * 3600 ? 0 : Math.ceil(span / 2000));
    const rows = await historyNow(c, d.id, q.from, q.to, step);
    return c.json({ step, rows: rows.map((r: any) => ({
      ...r, litres: rawToLitres(r.fuel_filt ?? r.fuel_raw, d.calibration), late: (r.delay_s ?? 0) > lateAfterS(d.config, r.ign),
    })) });
  });

  /** Route trail for the map: every position with what was measured there (thinned to ≤ 4000 points). */
  authed.get("/devices/:id/track", requirePermission("fleet.view"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const q = z.object({ from: z.coerce.date(), to: z.coerce.date().default(() => new Date()) }).parse(c.req.query());
    const span = (q.to.getTime() - q.from.getTime()) / 1000;
    if (span <= 0 || span > 31 * 86400) throw new HTTPException(400, { message: "range must be 1 s – 31 days" });
    const rows = await historyNow(c, d.id, q.from, q.to, span <= 2 * 86400 ? 0 : Math.ceil(span / 4000));
    return c.json(buildTrack(rows as any, d.config, (raw) => rawToLitres(raw, d.calibration)));
  });

  /** Place name for one position (map popups). Cached per ~110 m, so repeated clicks cost nothing. */
  authed.get("/place", requirePermission("fleet.view"), async (c) => {
    const q = z.object({ lat: z.coerce.number().min(-90).max(90), lon: z.coerce.number().min(-180).max(180) }).parse(c.req.query());
    const [name] = await places(c).names([{ lat: q.lat, lon: q.lon }]);
    return c.json({ place: name ?? null });
  });

  authed.get("/devices/:id/events", requirePermission("fleet.view"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const q = z.object({ from: z.coerce.date(), to: z.coerce.date().default(() => new Date()) }).parse(c.req.query());
    const [saved, unsaved] = await Promise.all([deps(c).store.events(d.id, q.from, q.to), deps(c).hub.unsaved(d.id)]);
    const merged = mergeEvents(saved, unsaved.events, q.from, q.to);
    // Fuel jumps in litres too, so events match the fuel tile and chart (newest 50; each needs a short read).
    let budget = 50;
    const events = await Promise.all(merged.map(async (e) => {
      const delta = (e.data as { d?: number } | undefined)?.d;
      if (e.kind !== "fuel_jump" || typeof delta !== "number" || budget-- <= 0) return e;
      const at = new Date(e.ts).getTime(), from = new Date(at - 5000), to = new Date(at + 180_000);
      const rows = mergeHistory((await deps(c).store.history(d.id, from, to, 0)) as unknown as HistoryRow[], unsaved.records, from, to, 0);
      const l = jumpLitres(delta, at, rows, d.calibration);
      return l ? { ...e, data: { ...(e.data as object), ...l } } : e;
    }));
    const at = await deps(c).store.positionsAt(d.id, events.map((e) => new Date(e.ts)));
    const names = await places(c).names(at);
    return c.json(events.map((e, i) => ({ ...e, place: names[i] })));
  });

  /** Offline periods and their probable reason (box-reported + detected from gaps). */
  authed.get("/devices/:id/outages", requirePermission("fleet.view"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const q = z.object({ from: z.coerce.date(), to: z.coerce.date().default(() => new Date()) }).parse(c.req.query());
    const { gaps, events } = await deps(c).store.outageData(d.id, q.from, q.to, 300);
    const list = buildOutages(gaps, events, { gapS: 300 });
    const at = await deps(c).store.positionsAt(d.id, list.map((o) => new Date(o.from)));
    const names = await places(c).names(at);
    return c.json(list.map((o, i) => ({ ...o, place: names[i] })));
  });

  // ---- admin: approval
  authed.post("/devices/:id/approve", requirePermission("device.approve"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    await deps(c).store.setStatus(d.id, "approved");
    await deps(c).store.write({ userId: user(c).id, action: "device.approve", target: d.id });
    return c.json({ ok: true });
  });
  authed.post("/devices/:id/reject", requirePermission("device.approve"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    await deps(c).store.setStatus(d.id, "rejected");
    await deps(c).store.setTokenHash(d.id, null);
    await deps(c).hub.provision(d.id, { tokenHash: null });
    await deps(c).store.write({ userId: user(c).id, action: "device.reject", target: d.id });
    return c.json({ ok: true });
  });
  /** Revoke the token: the box re-registers and gets a new one (device stays approved). */
  authed.post("/devices/:id/revoke", requirePermission("device.approve"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    await deps(c).store.setTokenHash(d.id, null);
    await deps(c).hub.provision(d.id, { tokenHash: null });
    await deps(c).store.write({ userId: user(c).id, action: "device.revoke", target: d.id });
    return c.json({ ok: true });
  });

  /** Name (model/description) and plate number. The plate is the vehicle's tag on the map. */
  authed.patch("/devices/:id", requirePermission("device.rename"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const b = await json(c, z.object({
      name: z.string().trim().max(60).optional(),
      plate: z.string().max(16).transform(normalizePlate).optional(),
    }));
    if (b.plate) {
      const taken = (await deps(c).store.listDevices()).find((x) => x.id !== d.id && x.plate === b.plate);
      if (taken) throw new HTTPException(409, { message: `plate ${b.plate} is already used by ${taken.id}` });
    }
    await deps(c).store.setLabels(d.id, b);
    await deps(c).store.write({ userId: user(c).id, action: "device.label", target: d.id, data: { from: { name: d.name, plate: d.plate }, to: b } });
    return c.json({ ok: true });
  });

  // ---- remote settings: admin edits, server bumps cfgv, device pulls on next upload
  authed.put("/devices/:id/config", requirePermission("device.configure"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const patch = await c.req.json().catch(() => ({}));
    const next = DeviceConfig.safeParse(deepMerge(d.config, patch));
    if (!next.success) throw new HTTPException(400, { message: next.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
    const cfg = { ...next.data, cfgv: d.config.cfgv + 1 };
    await deps(c).store.setConfig(d.id, cfg);
    await deps(c).hub.provision(d.id, { config: cfg });
    await deps(c).store.write({ userId: user(c).id, action: "device.configure", target: d.id, data: redact(patch) });
    return c.json(cfg);
  });

  // ---- calibration: cloud-side only, no firmware change
  authed.put("/devices/:id/calibration", requirePermission("device.calibrate"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const cal = await json(c, z.object({
      unit: z.enum(["mv", "permille"]),
      tank: z.number().positive().max(2000),
      points: z.array(z.tuple([z.number(), z.number().min(0)])).max(40),
    }));
    await deps(c).store.setCalibration(d.id, cal);
    await deps(c).store.write({ userId: user(c).id, action: "device.calibrate", target: d.id, data: cal });
    return c.json({ ok: true });
  });

  // ---- commands
  authed.post("/devices/:id/commands", requirePermission("device.command"), async (c) => {
    const d = await mustGet(c, c.req.param("id"));
    const cmd = await json(c, Command.omit({ id: true }));
    const full: Command = { ...cmd, id: crypto.randomUUID().slice(0, 8) };
    await deps(c).hub.queueCommand(d.id, full);
    await deps(c).store.write({ userId: user(c).id, action: "device.command", target: d.id, data: full });
    return c.json({ ok: true, id: full.id, note: "delivered on the box's next upload" });
  });

  // ---- users (admin)
  authed.get("/users", requirePermission("user.manage"), async (c) => c.json((await deps(c).store.listUsers()).map(publicUser)));
  authed.post("/users", requirePermission("user.manage"), async (c) => {
    const b = await json(c, z.object({
      email: z.string().email(), name: z.string().max(80).default(""), role: z.enum(["admin", "operator", "viewer"]),
      password: z.string().min(10), devices: z.array(z.string()).default([]),
    }));
    if (await deps(c).store.byEmail(b.email)) throw new HTTPException(409, { message: "email already used" });
    const u = await deps(c).store.create({ email: b.email, name: b.name, role: b.role, devices: b.devices, active: true, passwordHash: await hashPassword(b.password) });
    await deps(c).store.write({ userId: user(c).id, action: "user.create", target: u.id, data: { email: u.email, role: u.role } });
    return c.json(publicUser(u), 201);
  });
  authed.patch("/users/:id", requirePermission("user.manage"), async (c) => {
    const id = c.req.param("id");
    const b = await json(c, z.object({
      name: z.string().max(80).optional(), role: z.enum(["admin", "operator", "viewer"]).optional(),
      password: z.string().min(10).optional(), devices: z.array(z.string()).optional(), active: z.boolean().optional(),
    }));
    if (id === user(c).id && (b.active === false || (b.role && b.role !== "admin"))) throw new HTTPException(400, { message: "you cannot demote or disable yourself" });
    const { password, ...rest } = b;
    await deps(c).store.update(id, { ...rest, ...(password ? { passwordHash: await hashPassword(password) } : {}) });
    await deps(c).store.write({ userId: user(c).id, action: "user.update", target: id, data: { ...rest, password: password ? "changed" : undefined } });
    return c.json({ ok: true });
  });

  app.route("/api", authed);
  return app;
}

// --------------------------------------------------------------------------- helpers
function publicUser(u: UserRow) { const { passwordHash, ...p } = u; return p; }

function withLitres(s: LiveSummary, cal: Parameters<typeof rawToLitres>[1]) {
  return { ...s, litres: rawToLitres(s.ff ?? s.fr, cal) };
}

function deepMerge(a: any, b: any): any {
  if (Array.isArray(b) || typeof b !== "object" || b === null) return b === undefined ? a : b;
  const out: any = { ...(a ?? {}) };
  for (const k of Object.keys(b)) out[k] = deepMerge(a?.[k], b[k]);
  return out;
}

/** Never write WiFi passwords into the audit log. */
function redact(x: any): any {
  if (Array.isArray(x)) return x.map(redact);
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, /pass/i.test(k) ? "***" : redact(v)]));
  return x;
}
