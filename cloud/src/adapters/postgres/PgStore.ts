/**
 * Postgres adapter (Neon via Hyperdrive on Cloudflare, or any Postgres on a VPS).
 * Uses only portable SQL (date_bin, jsonb, arrays). TimescaleDB is optional.
 */
import postgres from "postgres";
import { DEFAULT_CONFIG, DeviceConfig } from "@sentra/protocol";
import { DEFAULT_CALIBRATION } from "../../domain/fuel";
import type {
  AuditEntry, Calibration, DeviceRow, DeviceStatus, EventRow, LatLon, LiveSummary, Place, Store, TelemetryRow, UserRow,
} from "../../ports";

type Sql = ReturnType<typeof postgres>;

export function connect(url: string): Sql {
  // Small pool: Hyperdrive pools for us; on a VPS raise max.
  return postgres(url, { max: 5, fetch_types: false, prepare: true, idle_timeout: 20 });
}

/**
 * Postgres text[] literal. Needed because the client runs with fetch_types: false (Hyperdrive),
 * so it cannot encode JS arrays itself: always pass `${textArray(a)}::text[]`.
 */
export const textArray = (a: readonly string[]) => `{${a.map((s) => `"${s.replace(/["\\]/g, "\\$&")}"`).join(",")}}`;

/** Reads a text[] column, which arrives as its literal ('{a,"b c"}') for the same reason. */
export function parseTextArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v !== "string" || v.length < 2 || v === "{}") return [];
  const out: string[] = [];
  let cur = "", quoted = false, inQ = false;
  for (let i = 1; i < v.length - 1; i++) {
    const ch = v[i];
    if (inQ) {
      if (ch === "\\") cur += v[++i];
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') { inQ = true; quoted = true; }
    else if (ch === ",") { out.push(!quoted && cur === "NULL" ? "" : cur); cur = ""; quoted = false; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

const toDevice = (r: any): DeviceRow => ({
  id: r.id,
  name: r.name,
  plate: r.plate ?? "",
  status: r.status,
  fw: r.fw,
  hw: r.hw,
  tokenHash: r.token_hash,
  config: DeviceConfig.parse({ ...DEFAULT_CONFIG, ...(r.config ?? {}) }),
  calibration: (r.calibration ?? DEFAULT_CALIBRATION) as Calibration,
  lastSeen: r.last_seen ? new Date(r.last_seen).toISOString() : null,
  lastState: r.last_state ?? null,
  createdAt: new Date(r.created_at).toISOString(),
});

const toUser = (r: any): UserRow => ({
  id: r.id, email: r.email, name: r.name, role: r.role, passwordHash: r.password_hash,
  devices: parseTextArray(r.devices), active: r.active,
});

export class PgStore implements Store {
  constructor(private sql: Sql) {}

  // ---------------------------------------------------------------- devices
  async upsertPending(dev: string, fw: string, hw: string): Promise<DeviceRow> {
    const [r] = await this.sql`
      insert into devices (id, fw, hw, config) values (${dev}, ${fw}, ${hw}, ${this.sql.json(DEFAULT_CONFIG as any)})
      on conflict (id) do update set fw = excluded.fw, hw = excluded.hw
      returning *`;
    return toDevice(r);
  }
  async get(dev: string) {
    const [r] = await this.sql`select * from devices where id = ${dev}`;
    return r ? toDevice(r) : null;
  }
  async listDevices() {
    return (await this.sql`select * from devices order by status, plate, name, id`).map(toDevice);
  }
  async setStatus(dev: string, status: DeviceStatus) { await this.sql`update devices set status = ${status} where id = ${dev}`; }
  async setTokenHash(dev: string, hash: string | null) { await this.sql`update devices set token_hash = ${hash} where id = ${dev}`; }
  async setConfig(dev: string, config: DeviceConfig) { await this.sql`update devices set config = ${this.sql.json(config as any)} where id = ${dev}`; }
  async setCalibration(dev: string, cal: Calibration) { await this.sql`update devices set calibration = ${this.sql.json(cal as any)} where id = ${dev}`; }
  async setLabels(dev: string, l: { name?: string; plate?: string }) {
    const cols: Record<string, string> = {};
    if (l.name !== undefined) cols.name = l.name;
    if (l.plate !== undefined) cols.plate = l.plate;
    if (Object.keys(cols).length) await this.sql`update devices set ${this.sql(cols)} where id = ${dev}`;
  }

  // ---------------------------------------------------------------- telemetry
  async insertRecords(rows: TelemetryRow[]) {
    if (!rows.length) return;
    const data = rows.map((r) => ({
      device_id: r.dev, ts: r.ts, received_at: r.receivedAt, boot: r.boot, seq: r.seq, tq: r.tq, delay_s: r.delayS,
      lat: r.lat ?? null, lon: r.lon ?? null, speed: r.speed ?? null, heading: r.heading ?? null,
      sats: r.sats ?? null, hdop: r.hdop ?? null, fuel_raw: r.fuelRaw ?? null, fuel_filt: r.fuelFilt ?? null,
      ign: r.ign, vbat: r.vbat ?? null, mode: r.mode, net: r.net,
    }));
    await this.sql`insert into telemetry ${this.sql(data)} on conflict do nothing`;
  }
  async insertEvents(rows: EventRow[]) {
    if (!rows.length) return;
    const data = rows.map((e) => ({ device_id: e.dev, ts: e.ts, kind: e.kind, data: e.data === undefined ? null : this.sql.json(e.data as any) }));
    await this.sql`insert into events ${this.sql(data)} on conflict do nothing`;
  }
  async saveLastState(dev: string, s: LiveSummary) {
    await this.sql`update devices set last_state = ${this.sql.json(s as any)}, last_seen = ${new Date(s.at)} where id = ${dev}`;
  }
  async history(dev: string, from: Date, to: Date, stepSec: number) {
    if (stepSec <= 0) {
      return await this.sql`
        select ts, lat, lon, speed, heading, sats, hdop, fuel_raw, fuel_filt, ign, vbat, mode, net, tq, delay_s
        from telemetry where device_id = ${dev} and ts between ${from} and ${to} order by ts limit 20000`;
    }
    // Downsample with core Postgres date_bin (works with or without TimescaleDB).
    return await this.sql`
      select date_bin(${stepSec + " seconds"}::interval, ts, ${from}) as ts,
             avg(lat) as lat, avg(lon) as lon, max(speed) as speed, avg(sats)::int as sats,
             avg(fuel_raw) as fuel_raw, avg(fuel_filt) as fuel_filt, max(ign) as ign, avg(vbat) as vbat,
             max(tq) as tq, max(delay_s) as delay_s
      from telemetry where device_id = ${dev} and ts between ${from} and ${to}
      group by 1 order by 1 limit 20000`;
  }
  async events(dev: string, from: Date, to: Date) {
    const rows = await this.sql`select * from events where device_id = ${dev} and ts between ${from} and ${to} order by ts desc limit 2000`;
    return rows.map((r: any) => ({ dev: r.device_id, ts: r.ts, kind: r.kind, data: r.data }));
  }
  async outageData(dev: string, from: Date, to: Date, gapS: number) {
    const gaps = await this.sql`
      select prev_ts as "from", ts as "to", prev_ign as "prevIgn", ign as "nextIgn" from (
        select ts, ign, lag(ts) over w as prev_ts, lag(ign) over w as prev_ign
        from telemetry where device_id = ${dev} and ts between ${from} and ${to}
        window w as (order by ts)
      ) x where prev_ts is not null and ts - prev_ts > ${gapS + " seconds"}::interval
      order by ts desc limit 500`;
    const ev = await this.sql`
      select * from events where device_id = ${dev} and kind in ('boot', 'offline') and ts between ${from} and ${to}
      order by ts desc limit 2000`;
    return {
      gaps: gaps.map((g: any) => ({ from: new Date(g.from), to: new Date(g.to), prevIgn: g.prevIgn, nextIgn: g.nextIgn })),
      events: ev.map((r: any) => ({ dev: r.device_id, ts: new Date(r.ts), kind: r.kind, data: r.data })),
    };
  }

  async positionsAt(dev: string, times: Date[]) {
    if (!times.length) return [];
    // One query: for each time, the record with a fix closest in time (within 10 minutes).
    const rows = await this.sql`
      select t.i, p.lat, p.lon
      from unnest(${textArray(times.map((t) => t.toISOString()))}::timestamptz[]) with ordinality as t(ts, i)
      left join lateral (
        select lat, lon from telemetry
        where device_id = ${dev} and lat is not null and ts between t.ts - interval '10 minutes' and t.ts + interval '10 minutes'
        order by abs(extract(epoch from ts - t.ts)) limit 1
      ) p on true
      order by t.i`;
    return rows.map((r: any): LatLon | null => (r.lat == null ? null : { lat: r.lat, lon: r.lon }));
  }

  async getPlaces(keys: string[]) {
    const out = new Map<string, Place>();
    if (!keys.length) return out;
    const rows = await this.sql`select key, short_name, full_name, source from places where key = any(${textArray(keys)}::text[])`;
    for (const r of rows as any[]) out.set(r.key, { key: r.key, short: r.short_name, full: r.full_name, source: r.source });
    return out;
  }
  async putPlaces(places: Place[]) {
    if (!places.length) return;
    const data = places.map((p) => ({ key: p.key, short_name: p.short, full_name: p.full, source: p.source }));
    await this.sql`insert into places ${this.sql(data)} on conflict (key) do nothing`;
  }

  async purgeOlderThan(days: number) {
    const r = await this.sql`delete from telemetry where ts < now() - ${days + " days"}::interval`;
    return r.count;
  }

  // ---------------------------------------------------------------- users
  async countUsers() { const [r] = await this.sql`select count(*)::int as n from users`; return r.n as number; }
  async byEmail(email: string) { const [r] = await this.sql`select * from users where lower(email) = lower(${email})`; return r ? toUser(r) : null; }
  async byId(id: string) { const [r] = await this.sql`select * from users where id = ${id}`; return r ? toUser(r) : null; }
  async listUsers() { return (await this.sql`select * from users order by email`).map(toUser); }
  async create(u: Omit<UserRow, "id">) {
    const [r] = await this.sql`
      insert into users (email, name, role, password_hash, devices, active)
      values (${u.email}, ${u.name}, ${u.role}, ${u.passwordHash}, ${textArray(u.devices)}::text[], ${u.active}) returning *`;
    return toUser(r);
  }
  async update(id: string, p: Partial<Omit<UserRow, "id">>) {
    const cols: Record<string, unknown> = {};
    if (p.email !== undefined) cols.email = p.email;
    if (p.name !== undefined) cols.name = p.name;
    if (p.role !== undefined) cols.role = p.role;
    if (p.passwordHash !== undefined) cols.password_hash = p.passwordHash;
    if (p.devices !== undefined) cols.devices = textArray(p.devices);
    if (p.active !== undefined) cols.active = p.active;
    if (!Object.keys(cols).length) return;
    await this.sql`update users set ${this.sql(cols as any)} where id = ${id}`;
  }

  // ---------------------------------------------------------------- audit
  async write(e: AuditEntry) {
    await this.sql`insert into audit_log (user_id, action, target, data)
      values (${e.userId}, ${e.action}, ${e.target ?? null}, ${e.data === undefined ? null : this.sql.json(e.data as any)})`;
  }
}
