/** Number and time formatting. One place, so every widget says it the same way. */

export function ago(t: string | number | null | undefined): string {
  if (!t) return "never";
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function duration(seconds: number): string {
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} min`;
  if (seconds < 86400) return `${(seconds / 3600).toFixed(1)} h`;
  return `${(seconds / 86400).toFixed(1)} d`;
}

export function dateTime(t: string | number): string {
  return new Date(t).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export const fixed = (v: number | null | undefined, digits = 0) => (v == null || Number.isNaN(v) ? "—" : v.toFixed(digits));
/** Litres, the same way everywhere (tiles, list, map, charts, events). */
export const litresText = (v: number | null | undefined) => fixed(v, 1);

/** Car battery charge estimate from voltage (12 V or 24 V system, detected from the reading). */
export function batteryPct(v: number | null | undefined): number | null {
  if (v == null || v < 1) return null;
  const [lo, hi] = v > 18 ? [23.0, 28.8] : [11.5, 14.4];
  return Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
}

/** Mobile signal 0..31 (99 = unknown) as a percentage. */
export function signalPct(csq: number | null | undefined): number | null {
  return csq == null || csq >= 99 ? null : Math.round((csq / 31) * 100);
}
