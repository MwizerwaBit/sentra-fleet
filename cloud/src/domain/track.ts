/**
 * Route and chart helpers: which records arrived late, and a route trail thin enough for a map.
 * Pure functions (tested in test/domain.test.ts).
 */
import type { DeviceConfig } from "@sentra/protocol";

/** Records are "sent late" when they arrived well after the box would normally upload them. */
export function lateAfterS(cfg: DeviceConfig, ign: number | null | undefined): number {
  const parked = !ign;
  const awake = Math.max(cfg.rate.batch_s, cfg.rate.batch_stop_s ?? cfg.rate.batch_s);   // stopped uploads are slower
  return (parked ? cfg.park?.upload_s ?? 600 : awake) + 300;
}

export interface TrackRow {
  ts: Date | string; lat: number | null; lon: number | null; speed?: number | null;
  fuel_raw?: number | null; fuel_filt?: number | null; ign?: number | null; vbat?: number | null; delay_s?: number | null; mode?: string | null;
}
export interface TrackPoint {
  ts: string; lat: number; lon: number; speed: number | null; litres: number | null; raw: number | null;
  ign: 0 | 1; vbat: number | null; late: boolean;
  /** Time since the previous point was longer than gapS: draw no line from the previous point. */
  gap: boolean;
}

/** Keep at most maxPoints, always keeping ignition changes, gaps and the first/last point. */
export function buildTrack(rows: TrackRow[], cfg: DeviceConfig, toLitres: (raw: number | null) => number | null,
  opts: { gapS?: number; maxPoints?: number } = {}): TrackPoint[] {
  const gapS = opts.gapS ?? 300, max = opts.maxPoints ?? 4000;
  const fixes = rows.filter((r) => r.lat != null && r.lon != null);
  const pts: TrackPoint[] = fixes.map((r, i) => {
    const ts = new Date(r.ts as any);
    const prev = i ? +new Date(fixes[i - 1].ts as any) : null;
    const raw = r.fuel_filt ?? r.fuel_raw ?? null;
    return {
      ts: ts.toISOString(), lat: +r.lat!, lon: +r.lon!, speed: r.speed == null ? null : +r.speed,
      litres: toLitres(raw), raw: raw == null ? null : +raw, ign: r.ign ? 1 : 0, vbat: r.vbat == null ? null : +r.vbat,
      late: (r.delay_s ?? 0) > lateAfterS(cfg, r.ign), gap: prev != null && (+ts - prev) / 1000 > gapS,
    };
  });
  if (pts.length <= max) return pts;
  const keep = (i: number) => i === 0 || i === pts.length - 1 || pts[i].gap || pts[i].ign !== pts[i - 1].ign || pts[i].late !== pts[i - 1].late
    || (i + 1 < pts.length && pts[i + 1].gap);
  const every = Math.ceil(pts.length / max);
  return pts.filter((_, i) => keep(i) || i % every === 0);
}
