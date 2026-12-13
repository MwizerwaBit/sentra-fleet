/**
 * The whole dashboard + device API against a real Postgres (the production store).
 * Runs only when TEST_DATABASE_URL points at an empty, migrated database:
 *   TEST_DATABASE_URL=postgres://… npm run db:migrate && npx vitest run test/pg.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { connect, PgStore } from "../src/adapters/postgres/PgStore";
import { MemoryLiveHub } from "../src/adapters/memory/MemoryLiveHub";
import { MemoryRateGate } from "../src/adapters/memory/MemoryRateGate";
import { TableGeocoder, KIGALI_PLACES } from "../src/adapters/memory/TableGeocoder";

const URL = process.env.TEST_DATABASE_URL;
const DEV = "sb-0a0b0c0d0e0f", PK = "pk-test";
const T0 = Math.floor(Date.now() / 1000) - 3600;

describe.skipIf(!URL)("real Postgres", () => {
  const sql = connect(URL ?? "");
  const store = new PgStore(sql), hub = new MemoryLiveHub(store);
  const app = createApp(() => ({
    store, hub, jwtSecret: "x".repeat(40), provisionKeys: [PK], bootstrapAdmin: "admin@sentra.rw:admin-password-1",
    corsOrigin: "*", geocoder: new TableGeocoder(KIGALI_PLACES), gate: new MemoryRateGate(), geocodePerMinute: 60,
  }));
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const r = await app.request(path, { method, headers: { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => null)) as any };
  };
  const as = (tok: string) => ({ Authorization: `Bearer ${tok}` });
  let admin = "", token = "";

  beforeAll(async () => { await sql`truncate users, devices, telemetry, events, audit_log, places cascade`; });
  afterAll(async () => { await sql.end(); });

  it("first login creates the admin from BOOTSTRAP_ADMIN", async () => {
    const r = await call("POST", "/api/auth/login", { email: "Admin@Sentra.rw", password: "admin-password-1" });
    expect(r.status).toBe(200);
    admin = r.body.token;
    expect((await call("POST", "/api/auth/login", { email: "admin@sentra.rw", password: "wrong" })).status).toBe(401);
  });

  it("users with device lists", async () => {
    const v = await call("POST", "/api/users", { email: "v@x.rw", role: "viewer", password: "viewer-pass-1", devices: [DEV] }, as(admin));
    expect(v.status).toBe(201);
    expect((await call("PATCH", `/api/users/${v.body.id}`, { devices: [DEV, "sb-ffffffffffff"] }, as(admin))).status).toBe(200);
    const users = (await call("GET", "/api/users", undefined, as(admin))).body;
    expect(users.find((u: any) => u.email === "v@x.rw").devices).toEqual([DEV, "sb-ffffffffffff"]);
  });

  it("register → approve → ingest → dashboard reads", async () => {
    const reg = () => call("POST", "/v1/register", { v: 1, dev: DEV, fw: "0.1.0", hw: "proto-a" }, { "X-Provision-Key": PK });
    expect((await reg()).status).toBe(202);
    expect((await call("POST", `/api/devices/${DEV}/approve`, undefined, as(admin))).status).toBe(200);
    const r2 = await reg();
    expect(r2.body).toMatchObject({ state: "approved" });
    token = r2.body.token;

    const recs = Array.from({ length: 30 }, (_, i) => ({ t: T0 + i * 60, q: i, la: -1.95 + i * 1e-4, lo: 30.06, sp: i < 20 ? 30 : 0, ig: i < 20 ? 1 : 0, m: i < 20 ? "drv" : "prk", fr: 1500, ff: 1500, vb: 12.6 }));
    const ing = await call("POST", "/v1/ingest", { v: 1, dev: DEV, fw: "0.1.0", cfgv: 0, boot: 1, net: "cell", recs,
      ev: [{ t: T0, k: "boot", d: { rr: "poweron" } }, { t: T0 + 1500, k: "fuel_jump", d: { d: -450, src: "adc", parked: 1 } }] }, as(token));
    expect(ing.body).toMatchObject({ cfgv: 0 });
    await hub.flush();   // production: the Durable Object flushes every FLUSH_SECONDS

    expect((await call("PUT", `/api/devices/${DEV}/config`, { park: { upload_s: 300 } }, as(admin))).status).toBe(200);
    expect((await call("PUT", `/api/devices/${DEV}/calibration`, { unit: "mv", tank: 87, points: [[2900, 0], [300, 87]] }, as(admin))).status).toBe(200);
    expect((await call("PATCH", `/api/devices/${DEV}`, { plate: "rad123a", name: "Prado" }, as(admin))).status).toBe(200);

    const from = new Date((T0 - 60) * 1000).toISOString();
    const list = (await call("GET", "/api/devices", undefined, as(admin))).body;
    expect(list[0].plate).toBe("RAD 123 A");
    const hist = (await call("GET", `/api/devices/${DEV}/history?from=${from}`, undefined, as(admin))).body;
    expect(hist.rows).toHaveLength(30);
    expect(hist.rows[0].litres).toBeGreaterThan(0);
    const track = (await call("GET", `/api/devices/${DEV}/track?from=${from}`, undefined, as(admin))).body;
    expect(track).toHaveLength(30);
    expect(track[25].ign).toBe(0);
    expect((await call("GET", `/api/devices/${DEV}/events?from=${from}`, undefined, as(admin))).body.length).toBeGreaterThanOrEqual(2);
    expect((await call("GET", `/api/devices/${DEV}/outages?from=${from}`, undefined, as(admin))).status).toBe(200);
    expect((await call("GET", "/api/place?lat=-1.9441&lon=30.0619", undefined, as(admin))).body.place).toBeTruthy();
    expect((await call("GET", `/api/devices/${DEV}`, undefined, as(admin))).body.config.park.upload_s).toBe(300);
  });

  it("viewer sees only assigned vehicles", async () => {
    const v = (await call("POST", "/api/auth/login", { email: "v@x.rw", password: "viewer-pass-1" })).body.token;
    expect((await call("GET", "/api/devices", undefined, as(v))).body.map((d: any) => d.id)).toEqual([DEV]);
  });
});
