/** Typed client for the Sentra API. One place for auth headers and errors. */
import type { DeviceConfig, Health } from "@sentra/protocol";

export type Role = "admin" | "operator" | "viewer";
export interface Me { id: string; email: string; role: Role; devices: string[] }
export interface Calibration { unit: "mv" | "permille"; tank: number; points: [number, number][] }
export interface Live {
  dev: string; at: number; t?: number; la?: number; lo?: number; sp?: number; hd?: number; sa?: number; hp?: number;
  fr?: number; ff?: number; ig?: 0 | 1; vb?: number; m?: string; net?: string; fw?: string; h?: Health; litres?: number | null;
}
export interface DeviceSummary {
  id: string;
  name: string;     // model / description ("Prado TX-L")
  plate: string;    // plate number ("RAD 123 A"), "" when not set — the vehicle's tag on the map
  status: "pending" | "approved" | "rejected"; fw: string; hw: string;
  /** The box has collected its access token (false right after approval, until the box asks again). */
  hasToken?: boolean;
  lastSeen: string | null; live: Live | null; calibration: Calibration; cfgv: number;
  /** Why a vehicle is silent right now (null when online). */
  silentReason?: string | null;
  /** Place name of the last known position ("KN 5 Rd, Kimihurura"); null until looked up. */
  place?: string | null;
}
export interface Outage {
  from: string; to: string; durS: number; cause: string; text: string;
  dataKept: boolean; source: "box" | "cloud"; detail?: Record<string, unknown>;
  place?: string | null;
}
export interface DeviceDetail extends Omit<DeviceSummary, "live" | "cfgv" | "silentReason" | "place"> { config: DeviceConfig; lastState: Live | null; hasToken: boolean }
export interface HistoryRow { ts: string; tq?: number; delay_s?: number; lat?: number; lon?: number; speed?: number; fuel_raw?: number; fuel_filt?: number; ign?: number; vbat?: number; litres?: number | null; late?: boolean }
/** One position of the route trail with what was measured there. gap = no line from the previous point. */
export interface TrackPoint { ts: string; lat: number; lon: number; speed: number | null; litres: number | null; raw: number | null; ign: 0 | 1; vbat: number | null; late: boolean; gap: boolean }
export interface EventRow { dev: string; ts: string; kind: string; data?: Record<string, unknown>; place?: string | null }
export interface UserRow { id: string; email: string; name: string; role: Role; devices: string[]; active: boolean }

export const API_BASE: string = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const TOKEN_KEY = "sentra.token";

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

class Api {
  token: string | null = safeGet(TOKEN_KEY);
  onUnauthorized: () => void = () => {};

  setToken(t: string | null) {
    this.token = t;
    try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ }
  }

  async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await fetch(API_BASE + path, {
      method,
      headers: { "Content-Type": "application/json", ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== "/api/auth/login") { this.setToken(null); this.onUnauthorized(); }
    if (!r.ok) throw new ApiError(r.status, (data as any).error ?? r.statusText);
    return data as T;
  }

  login(email: string, password: string) { return this.req<{ token: string; user: UserRow }>("POST", "/api/auth/login", { email, password }); }
  me() { return this.req<Me>("GET", "/api/me"); }
  meta() { return this.req<{ placeAttribution: string | null }>("GET", "/api/meta"); }
  devices() { return this.req<DeviceSummary[]>("GET", "/api/devices"); }
  device(id: string) { return this.req<DeviceDetail>("GET", `/api/devices/${id}`); }
  history(id: string, from: Date, to = new Date()) {
    return this.req<{ step: number; rows: HistoryRow[] }>("GET", `/api/devices/${id}/history?from=${from.toISOString()}&to=${to.toISOString()}`);
  }
  events(id: string, from: Date) { return this.req<EventRow[]>("GET", `/api/devices/${id}/events?from=${from.toISOString()}`); }
  outages(id: string, from: Date) { return this.req<Outage[]>("GET", `/api/devices/${id}/outages?from=${from.toISOString()}`); }
  track(id: string, from: Date) { return this.req<TrackPoint[]>("GET", `/api/devices/${id}/track?from=${from.toISOString()}`); }
  place(lat: number, lon: number) { return this.req<{ place: string | null }>("GET", `/api/place?lat=${lat}&lon=${lon}`); }
  approve(id: string) { return this.req("POST", `/api/devices/${id}/approve`); }
  reject(id: string) { return this.req("POST", `/api/devices/${id}/reject`); }
  revoke(id: string) { return this.req("POST", `/api/devices/${id}/revoke`); }
  updateDevice(id: string, labels: { name?: string; plate?: string }) { return this.req("PATCH", `/api/devices/${id}`, labels); }
  saveConfig(id: string, patch: unknown) { return this.req<DeviceConfig>("PUT", `/api/devices/${id}/config`, patch); }
  saveCalibration(id: string, cal: Calibration) { return this.req("PUT", `/api/devices/${id}/calibration`, cal); }
  command(id: string, k: string, a?: Record<string, unknown>) { return this.req<{ id: string; note: string }>("POST", `/api/devices/${id}/commands`, { k, a }); }
  users() { return this.req<UserRow[]>("GET", "/api/users"); }
  createUser(u: { email: string; name: string; role: Role; password: string; devices: string[] }) { return this.req<UserRow>("POST", "/api/users", u); }
  updateUser(id: string, p: Partial<UserRow> & { password?: string }) { return this.req("PATCH", `/api/users/${id}`, p); }

  liveSocketUrl(): string | null {
    if (!this.token) return null;
    const base = API_BASE || location.origin;
    return base.replace(/^http/, "ws") + `/api/live?token=${encodeURIComponent(this.token)}`;
  }
}

function safeGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }

export const api = new Api();

export function can(role: Role | undefined, action: "command" | "calibrate" | "configure" | "approve" | "users"): boolean {
  if (!role) return false;
  if (role === "admin") return true;
  return role === "operator" && (action === "command" || action === "calibrate");
}
