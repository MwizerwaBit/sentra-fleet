/**
 * Durable Objects (Cloudflare adapter for the LiveHub port).
 *
 * DeviceHub — one per vehicle (named by device id). Strongly consistent:
 *   token check, duplicate detection, config cache, pending commands,
 *   and a buffer of records that is written to Postgres every FLUSH_SECONDS (batched -> few DB calls).
 * FleetHub  — one per fleet. Latest summary of every vehicle + WebSocket push to dashboards.
 */
import { DurableObject } from "cloudflare:workers";
import { Command, DEFAULT_CONFIG, DeviceConfig, IngestBatch } from "@sentra/protocol";
import type { Env } from "../env";
import type { IngestOutcome, LiveSummary } from "../ports";
import { batchKey, batchToRows, clockOffset, summarize, type IngestMeta } from "../domain/ingest";
import { safeEqual } from "../domain/crypto";
import { PgStore, connect } from "../adapters/postgres/PgStore";

const RECENT_KEYS = 64;
const FLUSH_NOW_ROWS = 400;

export class DeviceHub extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`create table if not exists buf (id integer primary key autoincrement, kind text, body text)`);
  }

  async ingest(batch: IngestBatch, tokenHash: string, meta: IngestMeta = {}): Promise<IngestOutcome> {
    const stored = await this.ctx.storage.get<string>("tokenHash");
    if (!stored || !safeEqual(stored, tokenHash)) return { status: "unauthorized" };
    await this.ctx.storage.put("dev", batch.dev);

    const cfg = (await this.ctx.storage.get<DeviceConfig>("config")) ?? DEFAULT_CONFIG;
    const recent = (await this.ctx.storage.get<string[]>("recent")) ?? [];
    const key = batchKey(batch);
    if (recent.includes(key)) return { status: "duplicate", cfgv: cfg.cfgv, cmd: [] };
    recent.push(key);
    if (recent.length > RECENT_KEYS) recent.shift();

    const now = Date.now();
    // Clock per boot (unix = offset + uptime), so records measured with t = 0 get their real time.
    const clocks = (await this.ctx.storage.get<Record<string, number>>("clocks")) ?? {};
    const found = clockOffset(batch, Math.floor(now / 1000), meta);
    if (found !== null) clocks[batch.boot] = found;
    if (meta.boot !== undefined && meta.uptime !== undefined && clocks[meta.boot] === undefined) clocks[meta.boot] = Math.floor(now / 1000) - meta.uptime;
    for (const k of Object.keys(clocks).map(Number).sort((a, b) => b - a).slice(8)) delete clocks[k];
    const { records, events } = batchToRows(batch, new Date(now), clocks[batch.boot] ?? null);
    for (const r of records) this.sql.exec(`insert into buf (kind, body) values ('r', ?)`, JSON.stringify(r));
    for (const e of events) this.sql.exec(`insert into buf (kind, body) values ('e', ?)`, JSON.stringify(e));

    const summary = summarize(batch, records, (await this.ctx.storage.get<LiveSummary>("summary")) ?? null, now);
    const cmds = (await this.ctx.storage.get<Command[]>("cmds")) ?? [];
    await this.ctx.storage.put({ recent, summary, cmds: [], clocks });

    // Live push to dashboards (does not touch the database).
    await this.env.FLEET_HUB.get(this.env.FLEET_HUB.idFromName("fleet")).publish(summary);

    const pending = (this.sql.exec(`select count(*) as n from buf`).one().n as number) ?? 0;
    const due = (await this.ctx.storage.getAlarm()) ?? null;
    const flushMs = Number(this.env.FLUSH_SECONDS || "900") * 1000;
    if (pending >= FLUSH_NOW_ROWS) await this.ctx.storage.setAlarm(now + 5000);
    else if (due === null) await this.ctx.storage.setAlarm(now + flushMs);

    return { status: "ok", cfgv: cfg.cfgv, cmd: cmds };
  }

  async deviceConfig(tokenHash: string): Promise<DeviceConfig | null> {
    const stored = await this.ctx.storage.get<string>("tokenHash");
    if (!stored || !safeEqual(stored, tokenHash)) return null;
    return (await this.ctx.storage.get<DeviceConfig>("config")) ?? DEFAULT_CONFIG;
  }

  async provision(dev: string, p: { tokenHash?: string | null; config?: DeviceConfig }): Promise<void> {
    await this.ctx.storage.put("dev", dev);
    if (p.tokenHash !== undefined) {
      if (p.tokenHash === null) await this.ctx.storage.delete("tokenHash");
      else await this.ctx.storage.put("tokenHash", p.tokenHash);
    }
    if (p.config) await this.ctx.storage.put("config", p.config);
  }

  async queueCommand(cmd: Command): Promise<void> {
    const cmds = (await this.ctx.storage.get<Command[]>("cmds")) ?? [];
    cmds.push(cmd);
    await this.ctx.storage.put("cmds", cmds.slice(-20));
  }

  /** Rows waiting for the next database write, so the dashboard can show them at once. */
  async unsaved(): Promise<{ records: unknown[]; events: unknown[] }> {
    const rows = this.sql.exec(`select kind, body from buf order by id limit 5000`).toArray();
    return {
      records: rows.filter((r) => r.kind === "r").map((r) => JSON.parse(r.body as string)),
      events: rows.filter((r) => r.kind === "e").map((r) => JSON.parse(r.body as string)),
    };
  }

  /** Write buffered rows to Postgres in one go. Retries in 60 s on failure. */
  async alarm(): Promise<void> {
    const rows = this.sql.exec(`select id, kind, body from buf order by id limit 2000`).toArray();
    if (!rows.length) return;
    const sql = connect(this.env.HYPERDRIVE.connectionString);
    const store = new PgStore(sql);
    try {
      const recs = rows.filter((r) => r.kind === "r").map((r) => revive(JSON.parse(r.body as string)));
      const evs = rows.filter((r) => r.kind === "e").map((r) => revive(JSON.parse(r.body as string)));
      await store.insertRecords(recs);
      await store.insertEvents(evs);
      const summary = await this.ctx.storage.get<LiveSummary>("summary");
      const dev = await this.ctx.storage.get<string>("dev");
      if (summary && dev) await store.saveLastState(dev, summary);
      const maxId = rows[rows.length - 1].id as number;
      this.sql.exec(`delete from buf where id <= ?`, maxId);
      const left = this.sql.exec(`select count(*) as n from buf`).one().n as number;
      if (left > 0) await this.ctx.storage.setAlarm(Date.now() + 1000);
    } catch (e) {
      console.error("flush failed", e);
      await this.ctx.storage.setAlarm(Date.now() + 60_000);
    } finally {
      await sql.end({ timeout: 2 });
    }
  }
}

function revive<T extends Record<string, any>>(o: T): T {
  for (const k of ["ts", "receivedAt"]) if (typeof o[k] === "string") (o as any)[k] = new Date(o[k]);
  return o;
}

// =====================================================================================
export class FleetHub extends DurableObject<Env> {
  async publish(s: LiveSummary): Promise<void> {
    await this.ctx.storage.put(`s:${s.dev}`, s);
    const msg = JSON.stringify({ type: "summary", data: s });
    for (const ws of this.ctx.getWebSockets()) {
      const allowed = ws.deserializeAttachment() as string[] | null;   // null = all devices
      if (allowed && !allowed.includes(s.dev)) continue;
      try { ws.send(msg); } catch { /* closed */ }
    }
  }

  /** System-wide rate gate (this object is a singleton): sliding one-minute window, at most 1 per second. */
  private gateHits = new Map<string, number[]>();
  async take(name: string, perMinute: number): Promise<boolean> {
    const now = Date.now();
    const list = (this.gateHits.get(name) ?? []).filter((t) => now - t < 60_000);
    const ok = list.length < perMinute && (!list.length || now - list[list.length - 1] >= 1000);
    if (ok) list.push(now);
    this.gateHits.set(name, list);
    return ok;
  }

  async snapshot(): Promise<LiveSummary[]> {
    const all = await this.ctx.storage.list<LiveSummary>({ prefix: "s:" });
    return [...all.values()];
  }

  /** WebSocket for dashboards. The Worker has already authenticated the user. */
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
    const allowedHeader = req.headers.get("X-Allowed-Devices");
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(allowedHeader ? JSON.parse(allowedHeader) : null);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer): Promise<void> {
    if (msg === "ping") ws.send("pong");
  }
}
