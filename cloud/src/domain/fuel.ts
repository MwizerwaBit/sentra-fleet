import type { Calibration } from "../ports";

/**
 * Raw fuel value (mV at the pin, or per-mille from OBD) -> litres, by linear interpolation
 * in the calibration table. Works whether raw rises or falls with fuel.
 */
export function rawToLitres(raw: number | null | undefined, cal: Calibration | null | undefined): number | null {
  if (raw === null || raw === undefined || Number.isNaN(raw) || !cal) return null;
  if (cal.unit === "permille" && cal.points.length < 2) return (raw / 1000) * cal.tank;
  const p = [...cal.points].filter((x) => Number.isFinite(x[0]) && Number.isFinite(x[1])).sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return null;
  if (raw <= p[0][0]) return p[0][1];
  const last = p[p.length - 1];
  if (raw >= last[0]) return last[1];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, la] = p[i], [b, lb] = p[i + 1];
    if (raw >= a && raw <= b) return b === a ? la : la + ((raw - a) / (b - a)) * (lb - la);
  }
  return null;
}

/**
 * Litres for a fuel_jump event (the box reports the change in raw units: mV or per-mille).
 * Level after = first record at or after the event; level before = after − delta. Calibration
 * may be non-linear, so the change is computed from both levels, not from the delta alone.
 */
export function jumpLitres(
  delta: number, atMs: number, rows: { ts: Date | string; fuel_filt?: number | null; fuel_raw?: number | null }[],
  cal: Calibration | null | undefined,
): { l: number; dl: number } | null {
  if (!Number.isFinite(delta)) return null;
  const r = rows.find((x) => +new Date(x.ts) >= atMs - 5000 && (x.fuel_filt ?? x.fuel_raw) != null);
  if (!r) return null;
  const after = +(r.fuel_filt ?? r.fuel_raw)!;
  const la = rawToLitres(after, cal), lb = rawToLitres(after - delta, cal);
  if (la == null || lb == null) return null;
  const one = (v: number) => Math.round(v * 10) / 10;
  return { l: one(la), dl: one(la - lb) };
}

export const DEFAULT_CALIBRATION: Calibration = { unit: "mv", tank: 87, points: [] };
