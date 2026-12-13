/** Every user-facing description of codes sent by the box. Plain words, one place. */
import type { Live } from "./api";
import type { Tone } from "../components/ui";
import type { IconName } from "../components/Icon";
import { freshness } from "./fleet";

export const EVENT_TEXT: Record<string, string> = {
  boot: "Box started", ign_on: "Ignition on", ign_off: "Ignition off", fuel_jump: "Fuel level jump",
  btn_wifi: "WiFi button pressed", btn_led: "Lights button (5 s)", btn_reset: "Settings reset (10 s)",
  cfg_applied: "New settings applied", net_change: "Network changed", sd_fail: "Memory card failure",
  low_volt: "Low battery voltage", ota_ok: "Firmware updated", ota_fail: "Firmware update failed",
  cmd_done: "Command done", offline: "Was offline", move_no_ign: "Moved with ignition off",
};

export const EVENT_ICON: Record<string, { icon: IconName; tone: Tone }> = {
  boot: { icon: "power", tone: "info" }, ign_on: { icon: "key", tone: "ok" }, ign_off: { icon: "key", tone: "muted" },
  fuel_jump: { icon: "fuel", tone: "warn" }, btn_wifi: { icon: "wifi", tone: "info" }, btn_led: { icon: "alert", tone: "info" },
  btn_reset: { icon: "alert", tone: "warn" }, cfg_applied: { icon: "settings", tone: "info" }, net_change: { icon: "signal", tone: "muted" },
  sd_fail: { icon: "sd", tone: "bad" }, low_volt: { icon: "battery", tone: "bad" }, ota_ok: { icon: "check", tone: "ok" },
  ota_fail: { icon: "alert", tone: "bad" }, cmd_done: { icon: "check", tone: "ok" }, offline: { icon: "offline", tone: "warn" },
  move_no_ign: { icon: "route", tone: "bad" },
};

export const RESET_TEXT: Record<string, string> = {
  poweron: "power applied", brownout: "supply dipped", panic: "firmware crash", watchdog: "watchdog (hang)",
  software: "planned", deepsleep: "wake from sleep", external: "reset pin", other: "other",
};

const WHY_TEXT: Record<string, string> = {
  no_sim: "no SIM", no_coverage: "no mobile network", weak_signal: "weak signal", no_data: "no internet (APN or airtime)",
  wifi_lost: "WiFi lost", server_unreachable: "server not reachable", server_error: "server error", unknown: "unknown",
};

const NET_TEXT: Record<string, string> = { cell: "4G", wifi: "WiFi", wifi_fb: "WiFi fallback", setup: "WiFi setup", offline: "offline" };

export function eventDetail(kind: string, d: Record<string, any>): string {
  switch (kind) {
    case "boot": return `restart cause: ${RESET_TEXT[d.rr] ?? d.rr ?? "?"}`;
    case "offline": return `${Math.round((d.dur ?? 0) / 60)} min, ${WHY_TEXT[d.why] ?? d.why}, ${d.n ?? 0} failed uploads, data kept`;
    // Calibrated: litres (the cloud adds l = level after, dl = change). Otherwise the raw change, whose
    // sign depends on the sender (on many cars the voltage FALLS as the tank fills).
    case "fuel_jump": return d.dl != null
      ? `${d.dl > 0 ? "+" : ""}${d.dl.toFixed(1)} L, now ${d.l.toFixed(1)} L${d.parked ? " while parked" : ""}`
      : `sender changed ${d.d > 0 ? "+" : ""}${d.d} ${d.src === "obd" ? "‰" : "mV"}${d.parked ? " while parked" : ""}`;
    case "cfg_applied": return `settings v${d.cfgv}`;
    case "low_volt": return `${d.v} V${d.parked ? " while parked" : ""}`;
    case "move_no_ign": return d.m ? `moved ${d.m} m while parked` : `driving at ${d.sp} km/h with ignition off (towed, theft or wiring)`;
    case "net_change": return `now ${NET_TEXT[d.to] ?? d.to}`;
    case "ota_fail": return `error: ${d.e ?? "?"}`;
    case "cmd_done": return `command ${d.id}`;
    default: return Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(", ");
  }
}

/** Driving state as shown to people: word, colour, gear-style letter. Colour is always paired with the word. */
export function vehicleState(s: Live | null | undefined): { label: string; tone: Tone; gear: string } {
  if (!s) return { label: "No data", tone: "muted", gear: "–" };
  if (freshness(s.at) === "stale") return { label: "No contact", tone: "bad", gear: "–" };
  if (!s.ig) return { label: "Parked", tone: "muted", gear: "P" };
  return (s.sp ?? 0) > 3 ? { label: "Driving", tone: "ok", gear: "D" } : { label: "Idling", tone: "warn", gear: "N" };
}

export const FRESH_TEXT = { live: "Online", recent: "Seen < 1 h", stale: "No contact", never: "Never seen" } as const;
export const FRESH_TONE = { live: "ok", recent: "warn", stale: "bad", never: "muted" } as const;
