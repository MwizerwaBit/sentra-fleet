/**
 * Offline periods for one vehicle and their probable reason. Two sources:
 *  1. "offline" events from the box: it was measuring but could not upload (it says why).
 *  2. Gaps in the records: the box was not measuring at all (the cloud works out why).
 */
export interface Gap { from: Date; to: Date; prevIgn: number; nextIgn: number }
export interface OutageEvent { ts: Date; kind: string; data?: any }

export type OutageCause =
  | "no_sim" | "no_coverage" | "weak_signal" | "no_data" | "wifi_lost" | "server_unreachable" | "server_error" | "unknown"
  | "power_cut" | "crash_restart" | "box_hang" | "parked_no_heartbeat" | "parked_sleep";

export interface Outage {
  from: string; to: string; durS: number;
  cause: OutageCause;
  /** Data was kept on the SD card and delivered later (charts are complete). */
  dataKept: boolean;
  /** Normal operation (parked and sleeping) — shown greyed, not as a problem. */
  normal: boolean;
  source: "box" | "cloud";
  text: string;
  detail?: Record<string, unknown>;
}

export const CAUSE_TEXT: Record<OutageCause, string> = {
  no_sim: "No SIM card detected",
  no_coverage: "No mobile network (out of coverage)",
  weak_signal: "Mobile signal too weak",
  no_data: "Network found but no internet (APN or airtime/data bundle)",
  wifi_lost: "WiFi network lost",
  server_unreachable: "Server not reachable (server down or blocked)",
  server_error: "Server answered with an error",
  unknown: "Could not upload (reason unknown)",
  power_cut: "Box lost power while the engine was on (fuse, wiring or tampering)",
  crash_restart: "Box crashed and restarted",
  box_hang: "Box stopped recording without restarting",
  parked_no_heartbeat: "No heartbeat while parked (box unpowered or car battery disconnected)",
  parked_sleep: "Parked — box sleeping (normal)",
};

const POWER_LOSS = new Set(["poweron", "brownout"]);
const CRASH = new Set(["panic", "watchdog"]);

export function buildOutages(gaps: Gap[], events: OutageEvent[], opts: { gapS?: number; heartbeatS?: number } = {}): Outage[] {
  const gapS = opts.gapS ?? 300;
  const hb = opts.heartbeatS ?? 3600;
  const out: Outage[] = [];

  for (const e of events) {
    if (e.kind !== "offline") continue;
    const d = e.data ?? {};
    const to = d.to > 1_600_000_000 ? new Date(d.to * 1000) : new Date(e.ts.getTime() + (d.dur ?? 0) * 1000);
    const cause = (d.why in CAUSE_TEXT ? d.why : "unknown") as OutageCause;
    out.push({
      from: e.ts.toISOString(), to: to.toISOString(), durS: d.dur ?? Math.round((+to - +e.ts) / 1000),
      cause, dataKept: true, normal: false, source: "box", text: CAUSE_TEXT[cause],
      detail: { attempts: d.n, lowestCsq: d.csq, lastHttp: d.http },
    });
  }

  const boots = events.filter((e) => e.kind === "boot").sort((a, b) => +a.ts - +b.ts);
  for (const g of gaps) {
    const durS = Math.round((+g.to - +g.from) / 1000);
    if (durS < gapS) continue;
    const boot = boots.find((b) => b.ts > g.from && b.ts <= new Date(+g.to + 60_000));
    const rr: string | undefined = boot?.data?.rr;
    let cause: OutageCause;
    if (g.prevIgn) {
      cause = !boot ? "box_hang" : rr && POWER_LOSS.has(rr) ? "power_cut" : rr && CRASH.has(rr) ? "crash_restart" : rr === "deepsleep" ? "parked_sleep" : "power_cut";
    } else {
      cause = durS > hb * 1.5 + 600 ? "parked_no_heartbeat" : "parked_sleep";
    }
    out.push({
      from: g.from.toISOString(), to: g.to.toISOString(), durS, cause, dataKept: false, normal: cause === "parked_sleep",
      source: "cloud", text: CAUSE_TEXT[cause], detail: rr ? { resetReason: rr } : undefined,
    });
  }
  return out.sort((a, b) => (a.from < b.from ? 1 : -1));
}

/** Best guess for a vehicle that is silent RIGHT NOW (shown in the fleet list). */
export function silentNowReason(last: { at: number; ig?: 0 | 1; h?: any } | null, heartbeatS = 3600, now = Date.now()): string | null {
  if (!last) return "Never connected";
  const age = (now - last.at) / 1000;
  if (age < 180) return null;
  const cell = last.h?.cell;
  if (!last.ig) return age < heartbeatS * 1.5 + 600 ? "Parked — sleeping (normal)" : "Parked — missed heartbeat: box unpowered, car battery off, or no coverage where parked";
  if (cell && !cell.sim) return "Last report: no SIM";
  if (cell && cell.csq != null && cell.csq < 8) return "Was driving with weak signal — likely out of coverage (data is kept on SD)";
  return "Was driving — lost contact: coverage gap, power cut to the box, or server problem";
}
