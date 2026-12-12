/** Remote settings shown on the vehicle page. Keys and ranges: shared/protocol (DeviceConfig). */
import type { DeviceConfig } from "@sentra/protocol";

export type Path = [keyof DeviceConfig, string];
export interface Field { p: Path; label: string; hint?: string; type?: "number" | "text" | "password"; options?: [string, string][]; unit?: string }
export interface Section { title: string; advanced?: boolean; fields: Field[] }

export const SECTIONS: Section[] = [
  { title: "Network", fields: [
    { p: ["net", "prefer"], label: "Preferred connection", options: [["cell", "4G (recommended)"], ["wifi", "WiFi first"]] },
    { p: ["net", "apn"], label: "APN", hint: "MTN and Airtel Rwanda: internet" },
    { p: ["net", "setup_ssid"], label: "Setup hotspot name", hint: "The box looks for it for 2 minutes after power-on or the WIFI button" },
    { p: ["net", "setup_pass"], label: "Setup hotspot password", type: "password" },
  ] },
  { title: "Reporting", fields: [
    { p: ["rate", "drive_s"], label: "Record while driving, every", type: "number", unit: "s" },
    { p: ["rate", "stop_s"], label: "Record while stopped, every", type: "number", unit: "s" },
    { p: ["rate", "batch_s"], label: "Upload every", type: "number", unit: "s" },
    { p: ["rate", "sleep_after_s"], label: "Sleep after ignition off", type: "number", unit: "s" },
    { p: ["rate", "heartbeat_s"], label: "Check-in while parked, every", type: "number", unit: "s", hint: "Longer = less battery use (3600 = 1 h)" },
  ] },
  { title: "Fuel input", fields: [
    { p: ["fuel", "src"], label: "Fuel source", options: [["adc", "Fuel sender wire"], ["obd", "OBD-II (CAN)"]] },
    { p: ["fuel", "range"], label: "Input range (PCB boxes)", hint: "Prototype boxes have a fixed range", options: [["0", "0–10 V (low-voltage senders)"], ["1", "0–20 V (12 V cars)"], ["2", "0–43 V (24 V trucks)"], ["3", "0–50 V (maximum)"]] },
    { p: ["fuel", "jump_mv"], label: "Refuel / theft alert above", type: "number", unit: "mV" },
  ] },
  { title: "Lights", fields: [{ p: ["led", "on_min"], label: "Lights stay on for", type: "number", unit: "min" }] },
  { title: "Advanced", advanced: true, fields: [
    { p: ["net", "setup_window_s"], label: "Setup hotspot search time", type: "number", unit: "s" },
    { p: ["fuel", "stop_win_s"], label: "Fuel median window when stopped", type: "number", unit: "s" },
    { p: ["fuel", "drive_tau_s"], label: "Fuel smoothing while driving", type: "number", unit: "s" },
    { p: ["fuel", "r1"], label: "Divider R1 (information)", type: "number", unit: "Ω" },
    { p: ["fuel", "r2"], label: "Divider R2 (information)", type: "number", unit: "Ω" },
  ] },
];
