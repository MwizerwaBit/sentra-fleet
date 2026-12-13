import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { MemoryStore } from "../src/adapters/memory/MemoryStore";
import { MemoryLiveHub } from "../src/adapters/memory/MemoryLiveHub";
import { MemoryRateGate } from "../src/adapters/memory/MemoryRateGate";
import { TableGeocoder, KIGALI_PLACES } from "../src/adapters/memory/TableGeocoder";

const DEV = "sb-0123456789ab";
const PK = "test-provision-key";

function setup() {
  const store = new MemoryStore();
  const hub = new MemoryLiveHub(store);
  const app = createApp(() => ({
    store, hub, jwtSecret: "x".repeat(40), provisionKeys: [PK], bootstrapAdmin: "admin@sentra.rw:admin-password-1", corsOrigin: "*",
    geocoder: new TableGeocoder(KIGALI_PLACES), gate: new MemoryRateGate(), geocodePerMinute: 60,
  }));
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { store, hub, call };
}

const batch = (q: number) => ({
  v: 1, dev: DEV, fw: "0.1.0", cfgv: 0, boot: 3, net: "cell",
  recs: [{ t: 1_765_000_000 + q, q, la: -1.95, lo: 30.06, sp: 0, ig: 1, m: "stp", fr: 1500, ff: 1500 }],
  ev: [{ t: 1_765_000_000, k: "boot" }],
});

describe("device + dashboard flow", () => {
  let t: ReturnType<typeof setup>;
  let admin: string;
  beforeEach(async () => {
    t = setup();
    const r = await t.call("POST", "/api/auth/login", { email: "admin@sentra.rw", password: "admin-password-1" });
    expect(r.status).toBe(200);
    admin = (await r.json() as any).token;
  });
  const as = (tok: string) => ({ Authorization: `Bearer ${tok}` });

  it("rejects bad provision key", async () => {
    const r = await t.call("POST", "/v1/register", { v: 1, dev: DEV, fw: "0.1.0", hw: "proto-a" }, { "X-Provision-Key": "nope" });
    expect(r.status).toBe(403);
  });

  it("register → pending → approve → token → ingest → duplicate → config → commands", async () => {
    const reg = () => t.call("POST", "/v1/register", { v: 1, dev: DEV, fw: "0.1.0", hw: "proto-a" }, { "X-Provision-Key": PK });
    const pending = await reg();
    expect(pending.status).toBe(202);
    expect(await pending.json()).toEqual({ state: "pending", retry: 300 });   // PROTOCOL.md §1
    expect((await t.call("POST", `/api/devices/${DEV}/approve`, undefined, as(admin))).status).toBe(200);

    const r2 = await reg();
    expect(r2.status).toBe(200);
    const { token } = await r2.json() as any;
    expect(token.startsWith(DEV + ".")).toBe(true);
    expect(t.store.devices.get(DEV)!.tokenHash).not.toContain(token);   // only hash stored

    const ing = await t.call("POST", "/v1/ingest", batch(1), as(token));
    expect(ing.status).toBe(200);
    expect(((await ing.json()) as any).cfgv).toBe(0);
    expect((await t.call("POST", "/v1/ingest", batch(1), as(token))).status).toBe(409);
    expect((await t.call("POST", "/v1/ingest", batch(1), as(token + "x"))).status).toBe(401);

    // admin changes settings → cfgv bumps → device sees it
    const cfg = await t.call("PUT", `/api/devices/${DEV}/config`, { rate: { drive_s: 10 }, net: { known: [{ ssid: "Office", pass: "secret123" }] } }, as(admin));
    expect(cfg.status).toBe(200);
    expect(t.store.audit.some((a) => JSON.stringify(a.data ?? "").includes("secret123"))).toBe(false);
    const ing2 = await t.call("POST", "/v1/ingest", batch(2), as(token));
    expect(((await ing2.json()) as any).cfgv).toBe(1);
    const dc = await t.call("GET", "/v1/config", undefined, as(token));
    expect(((await dc.json()) as any).rate.drive_s).toBe(10);

    // command delivered once
    await t.call("POST", `/api/devices/${DEV}/commands`, { k: "leds_on" }, as(admin));
    const i3 = await (await t.call("POST", "/v1/ingest", batch(3), as(token))).json() as any;
    expect(i3.cmd).toHaveLength(1);
    const i4 = await (await t.call("POST", "/v1/ingest", batch(4), as(token))).json() as any;
    expect(i4.cmd).toHaveLength(0);

    // calibration → litres in fleet list
    await t.call("PUT", `/api/devices/${DEV}/calibration`, { unit: "mv", tank: 87, points: [[2900, 0], [300, 87]] }, as(admin));
    const list = await (await t.call("GET", "/api/devices", undefined, as(admin))).json() as any[];
    expect(list[0].live.litres).toBeCloseTo(46.85, 1);

    // outage reported by the box shows up with its reason
    const late = { ...batch(6), ev: [{ t: 1_765_000_000, k: "offline", d: { to: 1_765_000_900, dur: 900, why: "no_coverage", n: 9, csq: 99, http: 0 } }] };
    expect((await t.call("POST", "/v1/ingest", late, { ...as(token), "X-Uptime": "5000", "X-Boot": "3" })).status).toBe(200);
    await t.hub.flush();
    const out = await (await t.call("GET", `/api/devices/${DEV}/outages?from=2025-01-01T00:00:00Z`, undefined, as(admin))).json() as any[];
    expect(out.find((o) => o.cause === "no_coverage")?.dataKept).toBe(true);

    // plate: normalised, unique, shown in the fleet list
    expect((await t.call("PATCH", `/api/devices/${DEV}`, { plate: "rad123a", name: "Prado TX-L" }, as(admin))).status).toBe(200);
    const listed = await (await t.call("GET", "/api/devices", undefined, as(admin))).json() as any[];
    expect(listed[0]).toMatchObject({ plate: "RAD 123 A", name: "Prado TX-L", place: "KN 2 Ave, Kiyovu, Kigali" });
    const evs = await (await t.call("GET", `/api/devices/${DEV}/events?from=2025-01-01T00:00:00Z`, undefined, as(admin))).json() as any[];
    expect(evs.find((e) => e.kind === "boot")?.place).toBe("KN 2 Ave, Kiyovu, Kigali");   // position from the nearest record
    await t.call("POST", "/v1/register", { v: 1, dev: "sb-0123456789ac", fw: "0.1.0", hw: "proto-a" }, { "X-Provision-Key": PK });
    expect((await t.call("PATCH", "/api/devices/sb-0123456789ac", { plate: "RAD 123 A" }, as(admin))).status).toBe(409);

    // revoke → old token fails
    await t.call("POST", `/api/devices/${DEV}/revoke`, undefined, as(admin));
    expect((await t.call("POST", "/v1/ingest", batch(5), as(token))).status).toBe(401);
  });

  it("enforces roles and device visibility", async () => {
    await t.call("POST", "/v1/register", { v: 1, dev: DEV, fw: "0.1.0", hw: "proto-a" }, { "X-Provision-Key": PK });
    await t.call("POST", "/api/users", { email: "v@x.rw", role: "viewer", password: "viewer-pass-1", devices: [] }, as(admin));
    await t.call("POST", "/api/users", { email: "o@x.rw", role: "operator", password: "operator-pass1" }, as(admin));
    const login = async (e: string, p: string) => ((await (await t.call("POST", "/api/auth/login", { email: e, password: p })).json()) as any).token;
    const viewer = await login("v@x.rw", "viewer-pass-1");
    const op = await login("o@x.rw", "operator-pass1");

    expect(await (await t.call("GET", "/api/devices", undefined, as(viewer))).json()).toEqual([]);
    expect((await t.call("GET", `/api/devices/${DEV}`, undefined, as(viewer))).status).toBe(404);
    expect((await t.call("POST", `/api/devices/${DEV}/commands`, { k: "leds_on" }, as(viewer))).status).toBe(403);
    expect((await t.call("POST", `/api/devices/${DEV}/commands`, { k: "leds_on" }, as(op))).status).toBe(200);
    expect((await t.call("PUT", `/api/devices/${DEV}/config`, {}, as(op))).status).toBe(403);
    expect((await t.call("GET", "/api/users", undefined, as(op))).status).toBe(403);
    expect((await t.call("GET", "/api/devices")).status).toBe(401);
  });
});
