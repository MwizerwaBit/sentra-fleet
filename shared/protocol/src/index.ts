/**
 * Sentra protocol v1 — single source of truth for device ↔ cloud messages.
 * Used by cloud/ (validation) and dashboard/ (types).
 * Keep cpp/sentra_protocol.h in sync when you add keys.
 */
import { z } from "zod";

export const PROTOCOL_VERSION = 1 as const;

export const DeviceId = z.string().regex(/^sb-[0-9a-f]{12}$/, "device id must be sb- + 12 hex chars");

/** drv driving · stp stopped (ignition on) · off ignition off, awake · prk parked watch (asleep, one record per minute) */
export const Mode = z.enum(["drv", "stp", "off", "prk"]);
export type Mode = z.infer<typeof Mode>;

export const Record = z.object({
  t: z.number().int().nonnegative(),        // Unix time; 0 = box had no clock yet
  q: z.number().int().nonnegative(),
  u: z.number().int().nonnegative().optional(),   // seconds since boot (lets the cloud fix t = 0)
  la: z.number().min(-90).max(90).optional(),
  lo: z.number().min(-180).max(180).optional(),
  sp: z.number().min(0).max(400).optional(),
  hd: z.number().min(0).max(360).optional(),
  sa: z.number().int().min(0).max(64).optional(),
  hp: z.number().min(0).max(99.9).optional(),
  fr: z.number().optional(),
  ff: z.number().optional(),
  ig: z.union([z.literal(0), z.literal(1)]),
  vb: z.number().min(0).max(60).optional(),
  m: Mode,
});
export type TelemetryRecord = z.infer<typeof Record>;

export const EventKind = z.enum([
  "boot", "ign_on", "ign_off", "fuel_jump", "btn_wifi", "btn_led", "btn_reset",
  "cfg_applied", "net_change", "sd_fail", "low_volt", "ota_ok", "ota_fail", "cmd_done", "offline", "move_no_ign",
]);
/** Why the box could not upload (sent in the "offline" event when the link comes back). */
export const OfflineReason = z.enum([
  "no_sim", "no_coverage", "weak_signal", "no_data", "wifi_lost", "server_unreachable", "server_error", "unknown",
]);
export type OfflineReason = z.infer<typeof OfflineReason>;
export const DeviceEvent = z.object({
  t: z.number().int().nonnegative(),
  u: z.number().int().nonnegative().optional(),
  // Any short string is accepted so a newer box never gets its data rejected by an older cloud.
  // Known kinds: EventKind.
  k: z.string().min(1).max(24),
  d: z.record(z.string(), z.unknown()).optional(),
});
export type DeviceEvent = z.infer<typeof DeviceEvent>;

const bit = z.union([z.literal(0), z.literal(1)]);
export const Health = z.object({
  gps: z.object({ ok: bit, ch: z.number(), fa: z.number(), sa: z.number() }).partial().optional(),
  cell: z.object({ ok: bit, sim: bit, reg: bit, csq: z.number(), fl: z.number() }).partial().optional(),
  wifi: z.object({ on: bit, rssi: z.number() }).partial().optional(),
  sd: z.object({ ok: bit, fmb: z.number(), qd: z.number() }).partial().optional(),
  fuel: z.object({ src: z.enum(["adc", "obd"]), st: z.enum(["ok", "open", "over", "noisy", "obd_none"]), nz: z.number() }).partial().optional(),
  pwr: z.object({ vb: z.number(), v5: z.number() }).partial().optional(),
  sys: z.object({ up: z.number(), hp: z.number(), rr: z.string(), led: bit }).partial().optional(),
});
export type Health = z.infer<typeof Health>;

export const IngestBatch = z.object({
  v: z.literal(PROTOCOL_VERSION),
  dev: DeviceId,
  fw: z.string().max(24),
  cfgv: z.number().int().nonnegative(),
  boot: z.number().int().nonnegative(),
  net: z.enum(["cell", "wifi"]),
  recs: z.array(Record).max(500),
  ev: z.array(DeviceEvent).max(100).optional(),
  h: Health.optional(),
});
export type IngestBatch = z.infer<typeof IngestBatch>;

export const CommandKind = z.enum(["leds_on", "leds_off", "wifi_window", "reboot", "flush_queue", "ota"]);
export const Command = z.object({
  id: z.string(),
  k: CommandKind,
  a: z.record(z.string(), z.unknown()).optional(),
});
export type Command = z.infer<typeof Command>;

export const IngestResponse = z.object({
  ok: z.boolean(),
  time: z.number().int(),
  cfgv: z.number().int(),
  cmd: z.array(Command).optional(),
});
export type IngestResponse = z.infer<typeof IngestResponse>;

export const RegisterRequest = z.object({
  v: z.literal(PROTOCOL_VERSION),
  dev: DeviceId,
  fw: z.string().max(24),
  hw: z.string().max(24),
});
export type RegisterRequest = z.infer<typeof RegisterRequest>;

export const DeviceConfig = z.object({
  cfgv: z.number().int().nonnegative(),
  net: z.object({
    prefer: z.enum(["cell", "wifi"]).default("cell"),
    apn: z.string().max(63).default(""),
    setup_ssid: z.string().max(32).default("SENTRA-SETUP"),
    setup_pass: z.string().max(63).default(""),
    known: z.array(z.object({ ssid: z.string().max(32), pass: z.string().max(63) })).max(5).default([]),
    setup_window_s: z.number().int().min(30).max(600).default(120),
  }),
  rate: z.object({
    drive_s: z.number().int().min(5).max(600).default(15),         // record period moving < 40 km/h
    fast_s: z.number().int().min(2).max(60).default(5),            // record period at >= 80 km/h (40–80: halfway)
    stop_s: z.number().int().min(10).max(3600).default(60),        // record period stopped (ignition on)
    batch_s: z.number().int().min(10).max(3600).default(30),       // upload period while moving
    batch_stop_s: z.number().int().min(30).max(3600).default(120), // upload period while stopped
    turn_deg: z.number().int().min(10).max(90).default(30),        // heading change that adds a record
    sleep_after_s: z.number().int().min(60).max(86400).default(600),
  }),
  fuel: z.object({
    src: z.enum(["adc", "obd"]).default("adc"),
    r1: z.number().positive().default(100000),
    r2: z.number().positive().default(22000),
    range: z.number().int().min(0).max(3).default(0),
    stop_win_s: z.number().min(1).max(60).default(5),
    drive_tau_s: z.number().min(5).max(600).default(90),
    jump_mv: z.number().min(20).max(2000).default(150),
  }),
  /** Parked watch: while the ignition is off the box wakes every sample_s, records, and uploads every upload_s.
   *  Fuel change, movement without ignition or ignition on are sent at once. */
  park: z.object({
    sample_s: z.number().int().min(30).max(600).default(60),
    slow_s: z.number().int().min(60).max(1800).default(240),        // used while the car battery is below low_v
    upload_s: z.number().int().min(60).max(3600).default(600),
    gps_s: z.number().int().min(60).max(3600).default(300),
    move_m: z.number().int().min(20).max(2000).default(50),
    low_v: z.number().min(9).max(30).default(11.8),                  // 23.6 for 24 V vehicles
  }),
  led: z.object({ on_min: z.number().int().min(1).max(60).default(5) }),
  server: z.object({ url: z.string().url().optional() }).default({}),
});
export type DeviceConfig = z.infer<typeof DeviceConfig>;

export const DEFAULT_CONFIG: DeviceConfig = DeviceConfig.parse({ cfgv: 0, net: {}, rate: {}, fuel: {}, park: {}, led: {}, server: {} });

/** CSQ (0..31, 99 = unknown) to dBm. */
export function csqToDbm(csq: number | undefined | null): number | null {
  if (csq === undefined || csq === null || csq >= 99) return null;
  return -113 + 2 * csq;
}
