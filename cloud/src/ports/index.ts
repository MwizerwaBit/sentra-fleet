/**
 * Ports: what the business logic needs from the outside world.
 * Routes depend ONLY on these interfaces. Adapters implement them:
 *   - postgres/   PgStore        (Neon via Hyperdrive, or any Postgres on a VPS)
 *   - cloudflare/ DurableLiveHub (Durable Objects)
 *   - memory/     MemoryLiveHub  (single-process Node server / tests)
 */
import type { Command, DeviceConfig, Health, IngestBatch } from "@sentra/protocol";

export type DeviceStatus = "pending" | "approved" | "rejected";
export type Role = "admin" | "operator" | "viewer";

export interface Calibration {
  unit: "mv" | "permille";
  tank: number;                 // litres
  points: [number, number][];   // [raw, litres]
}

export interface DeviceRow {
  id: string;
  name: string;
  status: DeviceStatus;
  fw: string;
  hw: string;
  tokenHash: string | null;
  config: DeviceConfig;
  calibration: Calibration;
  lastSeen: string | null;
  lastState: LiveSummary | null;
  createdAt: string;
}

/** Small per-device summary used by the fleet map and lists. */
export interface LiveSummary {
  dev: string;
  at: number;              // server receive time (ms)
  t?: number;              // device time (s)
  la?: number; lo?: number; sp?: number; hd?: number; sa?: number; hp?: number;
  fr?: number; ff?: number; ig?: 0 | 1; vb?: number; m?: string;
  net?: string; fw?: string;
  h?: Health;
}

export interface TelemetryRow {
  dev: string; ts: Date; receivedAt: Date; boot: number; seq: number;
  lat?: number; lon?: number; speed?: number; heading?: number; sats?: number; hdop?: number;
  fuelRaw?: number; fuelFilt?: number; ign: number; vbat?: number; mode: string; net: string;
}

export interface EventRow { dev: string; ts: Date; kind: string; data?: unknown }

export interface UserRow {
  id: string; email: string; name: string; role: Role; passwordHash: string;
  devices: string[];           // viewers: assigned devices
  active: boolean;
}

export interface AuditEntry { userId: string | null; action: string; target?: string; data?: unknown }

export interface DeviceRegistry {
  upsertPending(dev: string, fw: string, hw: string): Promise<DeviceRow>;
  get(dev: string): Promise<DeviceRow | null>;
  listDevices(): Promise<DeviceRow[]>;
  setStatus(dev: string, status: DeviceStatus): Promise<void>;
  setTokenHash(dev: string, hash: string | null): Promise<void>;
  setConfig(dev: string, config: DeviceConfig): Promise<void>;
  setCalibration(dev: string, cal: Calibration): Promise<void>;
  setName(dev: string, name: string): Promise<void>;
}

export interface TelemetryStore {
  insertRecords(rows: TelemetryRow[]): Promise<void>;
  insertEvents(rows: EventRow[]): Promise<void>;
  saveLastState(dev: string, s: LiveSummary): Promise<void>;
  history(dev: string, from: Date, to: Date, stepSec: number): Promise<Record<string, unknown>[]>;
  events(dev: string, from: Date, to: Date): Promise<EventRow[]>;
  purgeOlderThan(days: number): Promise<number>;
}

export interface UserStore {
  countUsers(): Promise<number>;
  byEmail(email: string): Promise<UserRow | null>;
  byId(id: string): Promise<UserRow | null>;
  listUsers(): Promise<UserRow[]>;
  create(u: Omit<UserRow, "id">): Promise<UserRow>;
  update(id: string, patch: Partial<Omit<UserRow, "id">>): Promise<void>;
}

export interface AuditLog { write(e: AuditEntry): Promise<void> }

export type IngestOutcome =
  | { status: "ok" | "duplicate"; cfgv: number; cmd: Command[] }
  | { status: "unauthorized" };

/** Live, strongly consistent per-device state and command delivery. */
export interface LiveHub {
  ingest(batch: IngestBatch, tokenHash: string): Promise<IngestOutcome>;
  deviceConfig(dev: string, tokenHash: string): Promise<DeviceConfig | null>;
  /** Push token / config / calibration after an admin change. */
  provision(dev: string, p: { tokenHash?: string | null; config?: DeviceConfig }): Promise<void>;
  queueCommand(dev: string, cmd: Command): Promise<void>;
  fleetSnapshot(): Promise<LiveSummary[]>;
}

export interface Store extends DeviceRegistry, TelemetryStore, UserStore, AuditLog {}
