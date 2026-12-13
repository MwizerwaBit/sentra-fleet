/** In-memory Store for tests and quick local demos. Not for production. */
import { DEFAULT_CONFIG, type DeviceConfig } from "@sentra/protocol";
import { DEFAULT_CALIBRATION } from "../../domain/fuel";
import type { AuditEntry, Calibration, DeviceRow, DeviceStatus, EventRow, LatLon, LiveSummary, Place, Store, TelemetryRow, UserRow } from "../../ports";

export class MemoryStore implements Store {
  devices = new Map<string, DeviceRow>();
  users = new Map<string, UserRow>();
  records: TelemetryRow[] = [];
  eventsList: EventRow[] = [];
  audit: AuditEntry[] = [];
  places = new Map<string, Place>();

  async upsertPending(dev: string, fw: string, hw: string) {
    const d = this.devices.get(dev) ?? {
      id: dev, name: "", plate: "", status: "pending" as DeviceStatus, fw, hw, tokenHash: null, config: DEFAULT_CONFIG,
      calibration: DEFAULT_CALIBRATION, lastSeen: null, lastState: null, createdAt: new Date().toISOString(),
    };
    Object.assign(d, { fw, hw });
    this.devices.set(dev, d);
    return d;
  }
  async get(dev: string) { return this.devices.get(dev) ?? null; }
  async listDevices() { return [...this.devices.values()]; }
  private patch(dev: string, p: Partial<DeviceRow>) { const d = this.devices.get(dev); if (d) Object.assign(d, p); }
  async setStatus(dev: string, status: DeviceStatus) { this.patch(dev, { status }); }
  async setTokenHash(dev: string, tokenHash: string | null) { this.patch(dev, { tokenHash }); }
  async setConfig(dev: string, config: DeviceConfig) { this.patch(dev, { config }); }
  async setCalibration(dev: string, calibration: Calibration) { this.patch(dev, { calibration }); }
  async setLabels(dev: string, l: { name?: string; plate?: string }) { this.patch(dev, l); }

  async insertRecords(rows: TelemetryRow[]) { this.records.push(...rows); }
  async insertEvents(rows: EventRow[]) { this.eventsList.push(...rows); }
  async saveLastState(dev: string, s: LiveSummary) { this.patch(dev, { lastState: s, lastSeen: new Date(s.at).toISOString() }); }
  async history(dev: string, from: Date, to: Date) {
    return this.records.filter((r) => r.dev === dev && r.ts >= from && r.ts <= to)
      .sort((a, b) => +a.ts - +b.ts)
      .map((r) => ({ ts: r.ts, lat: r.lat, lon: r.lon, speed: r.speed, fuel_raw: r.fuelRaw, fuel_filt: r.fuelFilt, ign: r.ign, vbat: r.vbat, mode: r.mode, tq: r.tq, delay_s: r.delayS }));
  }
  async events(dev: string, from: Date, to: Date) { return this.eventsList.filter((e) => e.dev === dev && e.ts >= from && e.ts <= to); }
  async outageData(dev: string, from: Date, to: Date, gapS: number) {
    const rs = this.records.filter((r) => r.dev === dev && r.ts >= from && r.ts <= to).sort((a, b) => +a.ts - +b.ts);
    const gaps = [];
    for (let i = 1; i < rs.length; i++)
      if ((+rs[i].ts - +rs[i - 1].ts) / 1000 > gapS) gaps.push({ from: rs[i - 1].ts, to: rs[i].ts, prevIgn: rs[i - 1].ign, nextIgn: rs[i].ign });
    return { gaps, events: this.eventsList.filter((e) => e.dev === dev && (e.kind === "boot" || e.kind === "offline") && e.ts >= from && e.ts <= to) };
  }
  async positionsAt(dev: string, times: Date[]) {
    const fixes = this.records.filter((r) => r.dev === dev && r.lat != null && r.lon != null);
    return times.map((t): LatLon | null => {
      let best: TelemetryRow | null = null;
      for (const r of fixes) if (Math.abs(+r.ts - +t) <= 600_000 && (!best || Math.abs(+r.ts - +t) < Math.abs(+best.ts - +t))) best = r;
      return best ? { lat: best.lat!, lon: best.lon! } : null;
    });
  }
  async getPlaces(keys: string[]) { return new Map(keys.filter((k) => this.places.has(k)).map((k) => [k, this.places.get(k)!])); }
  async putPlaces(places: Place[]) { for (const p of places) if (!this.places.has(p.key)) this.places.set(p.key, p); }
  async purgeOlderThan(days: number) {
    const cut = Date.now() - days * 86400_000, before = this.records.length;
    this.records = this.records.filter((r) => r.ts.getTime() >= cut);
    return before - this.records.length;
  }

  async countUsers() { return this.users.size; }
  async byEmail(email: string) { return [...this.users.values()].find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null; }
  async byId(id: string) { return this.users.get(id) ?? null; }
  async listUsers() { return [...this.users.values()]; }
  async create(u: Omit<UserRow, "id">) { const r = { ...u, id: crypto.randomUUID() }; this.users.set(r.id, r); return r; }
  async update(id: string, p: Partial<Omit<UserRow, "id">>) { const u = this.users.get(id); if (u) Object.assign(u, p); }

  async write(e: AuditEntry) { this.audit.push(e); }
}
