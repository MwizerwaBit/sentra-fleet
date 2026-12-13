/**
 * What was measured at one moment, as shown in chart tooltips and route-trail popups (same words everywhere).
 */
import { fixed, litresText } from "./format";

export interface PointInfo {
  ts: string; speed?: number | null; litres?: number | null; raw?: number | null; ign?: number | null; vbat?: number | null;
  late?: boolean; place?: string | null;
  /** Heading above the time, e.g. "Latest reading". */
  title?: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function pointInfoHtml(p: PointInfo, opts: { hint?: string } = {}): string {
  const d = new Date(p.ts);
  const date = d.toLocaleDateString([], { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const fuel = p.litres != null ? `${litresText(p.litres)} L` : p.raw != null ? `${fixed(p.raw)} mV (not calibrated)` : "—";
  const state = !p.ign ? "Parked (ignition off)" : (p.speed ?? 0) > 3 ? "Driving" : "Idling (ignition on)";
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  return `<div class="pinfo">
    ${p.title ? `<div class="pinfo-title">${esc(p.title)}</div>` : ""}
    <div class="pinfo-time"><b>${time}</b> · ${date}</div>
    ${p.place ? `<div class="pinfo-place">${esc(p.place)}</div>` : ""}
    <table>${row("Speed", p.speed != null ? `${fixed(p.speed)} km/h` : "—")}${row("Fuel", fuel)}${row("State", state)}${row("Battery", p.vbat != null ? `${fixed(p.vbat, 1)} V` : "—")}</table>
    ${p.late ? `<div class="pinfo-late">Sent late — kept on the card during an outage</div>` : ""}
    ${opts.hint ? `<div class="pinfo-hint">${esc(opts.hint)}</div>` : ""}
  </div>`;
}

/** Index of the row closest in time to ms (rows sorted by ts). */
export function nearestIndex<T extends { ts: string }>(rows: T[], ms: number): number {
  let lo = 0, hi = rows.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(rows[mid].ts) < ms) lo = mid + 1; else hi = mid;
  }
  if (lo > 0 && Math.abs(Date.parse(rows[lo - 1].ts) - ms) < Math.abs(Date.parse(rows[lo].ts) - ms)) return lo - 1;
  return lo;
}
