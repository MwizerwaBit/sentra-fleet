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

export function batchToRows(b: IngestBatch, receivedAt: Date): { records: TelemetryRow[]; events: EventRow[] } {
  const ts = (t: number) => (t > 1_600_000_000 ? new Date(t * 1000) : receivedAt);
  const records: TelemetryRow[] = b.recs.map((r) => ({
    dev: b.dev, ts: ts(r.t), receivedAt, boot: b.boot, seq: r.q,
    lat: r.la, lon: r.lo, speed: r.sp, heading: r.hd, sats: r.sa, hdop: r.hp,
    fuelRaw: r.fr, fuelFilt: r.ff, ign: r.ig, vbat: r.vb, mode: r.m, net: b.net,
  }));
  const events: EventRow[] = (b.ev ?? []).map((e) => ({ dev: b.dev, ts: ts(e.t), kind: e.k, data: e.d }));
  return { records, events };
}

/** Latest state for the live map, from the newest record (keeps last known position). */
export function summarize(b: IngestBatch, prev: LiveSummary | null, receivedAtMs: number): LiveSummary {
  const s: LiveSummary = { ...(prev ?? { dev: b.dev }), dev: b.dev, at: receivedAtMs, net: b.net, fw: b.fw };
  const last = b.recs[b.recs.length - 1];
  if (last) {
    Object.assign(s, { t: last.t, sp: last.sp ?? 0, sa: last.sa, hp: last.hp, fr: last.fr, ff: last.ff, ig: last.ig, vb: last.vb, m: last.m });
    const fix = [...b.recs].reverse().find((r) => r.la !== undefined && r.lo !== undefined);
    if (fix) Object.assign(s, { la: fix.la, lo: fix.lo, hd: fix.hd });
  }
  if (b.h) s.h = b.h;
  return s;
}
