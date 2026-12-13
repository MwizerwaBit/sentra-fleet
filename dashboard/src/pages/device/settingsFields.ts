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
    { p: ["rate", "drive_s"], label: "Record while driving below 40 km/h, every", type: "number", unit: "s" },
    { p: ["rate", "fast_s"], label: "Record at 80 km/h and faster, every", type: "number", unit: "s", hint: "Between 40 and 80 km/h: halfway. Turns, big speed changes, start and stop add a record at once" },
    { p: ["rate", "stop_s"], label: "Record while stopped, every", type: "number", unit: "s" },
    { p: ["rate", "batch_s"], label: "Upload while moving, every", type: "number", unit: "s" },
    { p: ["rate", "batch_stop_s"], label: "Upload while stopped, every", type: "number", unit: "s", hint: "Start, stop and every event (ignition, fuel jump …) are sent at once" },
    { p: ["rate", "sleep_after_s"], label: "Parked watch starts after ignition off", type: "number", unit: "s" },
  ] },
  { title: "Parked watch", fields: [
    { p: ["park", "sample_s"], label: "Record while parked, every", type: "number", unit: "s", hint: "60 = one point per minute, so charts have no gaps" },
    { p: ["park", "upload_s"], label: "Upload while parked, every", type: "number", unit: "s", hint: "Fuel change, movement and ignition on are sent at once" },
    { p: ["park", "gps_s"], label: "Check position while parked, every", type: "number", unit: "s" },
    { p: ["park", "move_m"], label: "Movement alert above", type: "number", unit: "m" },
    { p: ["park", "low_v"], label: "Save car battery below", type: "number", unit: "V", hint: "Then records every 4 min. 11.8 for 12 V cars, 23.6 for 24 V" },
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
    { p: ["rate", "turn_deg"], label: "Extra record at a turn of", type: "number", unit: "°" },
    { p: ["fuel", "r1"], label: "Divider R1 (information)", type: "number", unit: "Ω" },
    { p: ["fuel", "r2"], label: "Divider R2 (information)", type: "number", unit: "Ω" },
    { p: ["park", "slow_s"], label: "Record while parked on a weak battery, every", type: "number", unit: "s" },
  ] },
];
