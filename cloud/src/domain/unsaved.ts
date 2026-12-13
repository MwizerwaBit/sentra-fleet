/**
 * Records and events that the vehicle's live hub holds but has not written to the database yet
 * (it writes in batches every FLUSH_SECONDS). Merged into history, route and event answers so the
 * dashboard shows data at once. Pure functions (tested in test/domain.test.ts).
 */
import type { EventRow, TelemetryRow } from "../ports";

/** Same shape as a database history row (snake_case, as the dashboard expects). */
export interface HistoryRow {
  ts: Date; lat: number | null; lon: number | null; speed: number | null; heading?: number | null; sats: number | null;
  hdop?: number | null; fuel_raw: number | null; fuel_filt: number | null; ign: number; vbat: number | null;
  mode?: string; net?: string; tq: number; delay_s: number;
}

export function toHistoryRow(r: TelemetryRow): HistoryRow {
  return {
    ts: new Date(r.ts), lat: r.lat ?? null, lon: r.lon ?? null, speed: r.speed ?? null, heading: r.heading ?? null, sats: r.sats ?? null,
    hdop: r.hdop ?? null, fuel_raw: r.fuelRaw ?? null, fuel_filt: r.fuelFilt ?? null, ign: r.ign, vbat: r.vbat ?? null,
    mode: r.mode, net: r.net, tq: r.tq, delay_s: r.delayS,
  };
}

const avg = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const max = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? Math.max(...v) : null;
};

/** Buckets of stepSec seconds counted from `from`, aggregated like the database query does. */
export function downsample(rows: HistoryRow[], from: Date, stepSec: number): HistoryRow[] {
  const groups = new Map<number, HistoryRow[]>();
  for (const r of rows) {
    const b = from.getTime() + Math.floor((r.ts.getTime() - from.getTime()) / (stepSec * 1000)) * stepSec * 1000;
    groups.set(b, [...(groups.get(b) ?? []), r]);
  }
  return [...groups.entries()].map(([b, g]) => ({
    ts: new Date(b), lat: avg(g.map((r) => r.lat)), lon: avg(g.map((r) => r.lon)), speed: max(g.map((r) => r.speed)),
    sats: avg(g.map((r) => r.sats)) == null ? null : Math.round(avg(g.map((r) => r.sats))!),
    fuel_raw: avg(g.map((r) => r.fuel_raw)), fuel_filt: avg(g.map((r) => r.fuel_filt)), ign: max(g.map((r) => r.ign)) ?? 0,
    vbat: avg(g.map((r) => r.vbat)), tq: max(g.map((r) => r.tq)) ?? 0, delay_s: max(g.map((r) => r.delay_s)) ?? 0,
  }));
}

/**
 * Database rows + unsaved rows in [from, to], in time order. A row can be in both for a moment while the
 * hub writes; the database copy wins (same time stamp / same bucket).
 */
export function mergeHistory(db: HistoryRow[], unsaved: TelemetryRow[], from: Date, to: Date, stepSec: number): HistoryRow[] {
  const inRange = unsaved.map(toHistoryRow).filter((r) => r.ts >= from && r.ts <= to);
  if (!inRange.length) return db;
  const extra = stepSec > 0 ? downsample(inRange, from, stepSec) : inRange;
  const seen = new Set(db.map((r) => new Date(r.ts).getTime()));
  const out = [...db, ...extra.filter((r) => !seen.has(r.ts.getTime()))];
  return out.sort((a, b) => new Date(a.ts).getTime() - new Date(b.ts).getTime());
}

/** Database events + unsaved events in [from, to], newest first, without duplicates. */
export function mergeEvents(db: EventRow[], unsaved: EventRow[], from: Date, to: Date): EventRow[] {
  const key = (e: EventRow) => `${new Date(e.ts).getTime()}|${e.kind}`;
  const seen = new Set(db.map(key));
  const extra = unsaved.filter((e) => new Date(e.ts) >= from && new Date(e.ts) <= to && !seen.has(key(e)));
  if (!extra.length) return db;
  return [...db, ...extra].sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime());
}
