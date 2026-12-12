import type { IngestBatch } from "@sentra/protocol";
import type { EventRow, LiveSummary, TelemetryRow } from "../ports";

/** Device token format: "<deviceId>.<random>". The prefix lets us route without a DB lookup. */
export function deviceFromToken(token: string): string | null {
  const i = token.indexOf(".");
  return i > 0 ? token.slice(0, i) : null;
}

/** Key that identifies a batch; the same batch re-sent from the SD queue has the same key. */
export function batchKey(b: IngestBatch): string {
  const q = b.recs.map((r) => r.q);
  const e = (b.ev ?? []).map((x) => `${x.t}${x.k}`).join(",");
  return `${b.boot}:${q.length ? Math.min(...q) : -1}:${q.length ? Math.max(...q) : -1}:${b.recs.length}:${e.length}`;
}

/** Headers sent with each ingest: box uptime and boot counter at the moment of sending. */
export interface IngestMeta { uptime?: number; boot?: number }

const VALID_T = 1_600_000_000;
/** Time quality: 0 measured by the box · 1 rebuilt from uptime · 2 arrival time (last resort). */
export type TimeQuality = 0 | 1 | 2;

/**
 * Clock of one boot: unix seconds = offset + uptime.
 * Best source: any record that has both a real time and its uptime. Next: headers of a batch sent
 * in the same boot (offset = arrival − uptime now). Returns null when neither exists.
 */
export function clockOffset(b: IngestBatch, receivedAtS: number, meta: IngestMeta): number | null {
  for (const r of [...b.recs, ...(b.ev ?? [])]) if (r.t > VALID_T && r.u !== undefined) return r.t - r.u;
  if (meta.uptime !== undefined && meta.boot === b.boot) return receivedAtS - meta.uptime;
  return null;
}

export function resolveTime(t: number, u: number | undefined, offset: number | null | undefined, receivedAt: Date): { ts: Date; tq: TimeQuality } {
  if (t > VALID_T) return { ts: new Date(t * 1000), tq: 0 };
  if (offset != null && u !== undefined) return { ts: new Date((offset + u) * 1000), tq: 1 };
  return { ts: receivedAt, tq: 2 };
}

export function batchToRows(b: IngestBatch, receivedAt: Date, offset: number | null = null): { records: TelemetryRow[]; events: EventRow[] } {
  const records: TelemetryRow[] = b.recs.map((r) => {
    const { ts, tq } = resolveTime(r.t, r.u, offset, receivedAt);
    return {
      dev: b.dev, ts, tq, delayS: Math.max(0, Math.round((receivedAt.getTime() - ts.getTime()) / 1000)),
      receivedAt, boot: b.boot, seq: r.q,
      lat: r.la, lon: r.lo, speed: r.sp, heading: r.hd, sats: r.sa, hdop: r.hp,
      fuelRaw: r.fr, fuelFilt: r.ff, ign: r.ig, vbat: r.vb, mode: r.m, net: b.net,
    };
  });
  const events: EventRow[] = (b.ev ?? []).map((e) => ({ dev: b.dev, ts: resolveTime(e.t, e.u, offset, receivedAt).ts, kind: e.k, data: e.d }));
  return { records, events };
}

/**
 * Latest state for the live map. A batch that was stored on the SD card and sent late is OLDER than
 * what we already show; it must not move the vehicle back in time. Only newer records update the state.
 */
export function summarize(b: IngestBatch, records: TelemetryRow[], prev: LiveSummary | null, receivedAtMs: number): LiveSummary {
  const prevT = prev?.t ?? 0;
  const newest = records.reduce<TelemetryRow | null>((a, r) => (!a || r.ts > a.ts ? r : a), null);
  const newestT = newest ? Math.floor(newest.ts.getTime() / 1000) : 0;
  const isNewer = !prev || newestT >= prevT || (newest !== null && newest.tq === 2 && b.recs.length > 0 && prevT === 0);

  // `at` = last contact. Even a late batch proves the box is reachable now.
  const s: LiveSummary = { ...(prev ?? { dev: b.dev }), dev: b.dev, at: receivedAtMs, net: b.net, fw: b.fw };
  if (newest && isNewer) {
    const last = b.recs[records.indexOf(newest)];
    Object.assign(s, { t: newestT, sp: last.sp ?? 0, sa: last.sa, hp: last.hp, fr: last.fr, ff: last.ff, ig: last.ig, vb: last.vb, m: last.m });
    const fix = records.filter((r) => r.lat !== undefined && r.lon !== undefined).sort((a, z) => +z.ts - +a.ts)[0];
    if (fix) Object.assign(s, { la: fix.lat, lo: fix.lon, hd: fix.heading });
  }
  if (b.h && (isNewer || !newest)) s.h = b.h;
  return s;
}
