import { describe, expect, it } from "vitest";
import { rawToLitres } from "../src/domain/fuel";
import { can, canSeeDevice } from "../src/domain/rbac";
import { hashPassword, verifyPassword, sha256 } from "../src/domain/crypto";
import { batchKey, batchToRows, clockOffset, deviceFromToken, summarize } from "../src/domain/ingest";
import { buildOutages, silentNowReason } from "../src/domain/outages";
import { buildTrack, lateAfterS } from "../src/domain/track";
import { mergeEvents, mergeHistory } from "../src/domain/unsaved";
import { jumpLitres } from "../src/domain/fuel";
import { DEFAULT_CONFIG } from "@sentra/protocol";
import { normalizePlate } from "../src/domain/plate";
import { PlaceService, placeKey, shortAddress } from "../src/domain/places";
import { MemoryStore } from "../src/adapters/memory/MemoryStore";
import { MemoryRateGate } from "../src/adapters/memory/MemoryRateGate";
import { TableGeocoder, KIGALI_PLACES } from "../src/adapters/memory/TableGeocoder";

const cal = { unit: "mv" as const, tank: 87, points: [[2900, 0], [1500, 43], [300, 87]] as [number, number][] };

describe("fuel calibration", () => {
  it("interpolates between points (falling sender)", () => {
    expect(rawToLitres(1500, cal)).toBe(43);
    expect(rawToLitres(2200, cal)).toBeCloseTo(21.5, 1);
  });
  it("clamps outside the table", () => {
    expect(rawToLitres(3300, cal)).toBe(0);
    expect(rawToLitres(100, cal)).toBe(87);
  });
  it("returns null without calibration", () => {
    expect(rawToLitres(1500, { unit: "mv", tank: 87, points: [] })).toBeNull();
    expect(rawToLitres(undefined, cal)).toBeNull();
  });
  it("uses tank size for OBD per-mille without points", () => {
    expect(rawToLitres(500, { unit: "permille", tank: 80, points: [] })).toBe(40);
  });
});

describe("rbac", () => {
  it("roles", () => {
    expect(can("viewer", "fleet.view")).toBe(true);
    expect(can("viewer", "device.command")).toBe(false);
    expect(can("operator", "device.configure")).toBe(false);
    expect(can("admin", "user.manage")).toBe(true);
  });
  it("viewers see only assigned devices", () => {
    expect(canSeeDevice({ role: "viewer", devices: ["sb-a"] }, "sb-a")).toBe(true);
    expect(canSeeDevice({ role: "viewer", devices: ["sb-a"] }, "sb-b")).toBe(false);
    expect(canSeeDevice({ role: "operator", devices: [] }, "sb-b")).toBe(true);
  });
});

describe("crypto", () => {
  it("password hash round-trip", async () => {
    const h = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
  });
  it("sha256 is stable", async () => {
    expect(await sha256("x")).toBe(await sha256("x"));
  });
});

describe("ingest", () => {
  const batch = {
    v: 1 as const, dev: "sb-0123456789ab", fw: "0.1.0", boot: 7, net: "cell" as const, cfgv: 0,
    recs: [
      { t: 1_765_000_000, q: 1, la: -1.95, lo: 30.06, sp: 0, ig: 1 as const, m: "stp" as const, fr: 1500 },
      { t: 1_765_000_015, q: 2, sp: 12, ig: 1 as const, m: "drv" as const, fr: 1490, ff: 1495 },
    ],
  };
  it("token prefix gives device id", () => {
    expect(deviceFromToken("sb-0123456789ab.abc")).toBe("sb-0123456789ab");
    expect(deviceFromToken("nodot")).toBeNull();
  });
  it("same batch has same key", () => {
    expect(batchKey(batch as any)).toBe(batchKey(structuredClone(batch) as any));
  });
  it("maps rows and keeps last known fix", () => {
    const { records } = batchToRows(batch as any, new Date());
    expect(records).toHaveLength(2);
    expect(records[0].ts.getTime()).toBe(1_765_000_000_000);
    const s = summarize(batch as any, records, null, 1);
    expect(s.la).toBe(-1.95);
    expect(s.sp).toBe(12);
    expect(s.ff).toBe(1495);
  });
});

describe("late data", () => {
  const T = 1_765_000_000;
  const base = { v: 1 as const, dev: "sb-0123456789ab", fw: "0.1.0", boot: 4, net: "cell" as const, cfgv: 0 };
  it("rebuilds time for records measured without a clock (from uptime)", () => {
    const b = { ...base, recs: [{ t: 0, u: 100, q: 1, ig: 1 as const, m: "stp" as const }, { t: T + 60, u: 160, q: 2, ig: 1 as const, m: "stp" as const }] };
    const off = clockOffset(b as any, T + 999, {});
    expect(off).toBe(T - 100);
    const { records } = batchToRows(b as any, new Date((T + 999) * 1000), off);
    expect(records[0].ts.getTime()).toBe(T * 1000);
    expect(records[0].tq).toBe(1);
    expect(records[1].tq).toBe(0);
    expect(records[0].delayS).toBe(999);
  });
  it("uses the upload headers when no record has a clock", () => {
    const b = { ...base, recs: [{ t: 0, u: 40, q: 1, ig: 0 as const, m: "off" as const }] };
    expect(clockOffset(b as any, T, { uptime: 100, boot: 4 })).toBe(T - 100);
    expect(clockOffset(b as any, T, { uptime: 100, boot: 5 })).toBeNull();       // different boot: unknown
  });
  it("a late batch does not move the vehicle back on the map", () => {
    const now = { ...base, recs: [{ t: T + 600, u: 700, q: 9, la: -1.9, lo: 30.1, ig: 1 as const, m: "drv" as const, sp: 50 }] };
    const old = { ...base, recs: [{ t: T, u: 100, q: 2, la: -2.0, lo: 30.0, ig: 1 as const, m: "stp" as const, sp: 0 }] };
    const s1 = summarize(now as any, batchToRows(now as any, new Date()).records, null, 1000);
    const s2 = summarize(old as any, batchToRows(old as any, new Date()).records, s1, 2000);
    expect(s2.la).toBe(-1.9);
    expect(s2.sp).toBe(50);
    expect(s2.at).toBe(2000);     // but it does count as contact
  });
});

describe("outages", () => {
  const d = (m: number) => new Date(Date.UTC(2026, 11, 12, 8, m));
  it("box-reported outage keeps reason and says data was kept", () => {
    const o = buildOutages([], [{ ts: d(0), kind: "offline", data: { to: d(20).getTime() / 1000, dur: 1200, why: "server_unreachable", n: 14, csq: 19, http: -1 } }]);
    expect(o[0]).toMatchObject({ cause: "server_unreachable", dataKept: true, durS: 1200, source: "box" });
  });
  it("gap while driving + power-on reboot = power cut", () => {
    const o = buildOutages([{ from: d(0), to: d(30), prevIgn: 1, nextIgn: 1 }], [{ ts: d(29), kind: "boot", data: { rr: "poweron" } }]);
    expect(o[0].cause).toBe("power_cut");
    expect(o[0].dataKept).toBe(false);
  });
  it("gap while driving without reboot = hang; with panic = crash", () => {
    expect(buildOutages([{ from: d(0), to: d(30), prevIgn: 1, nextIgn: 1 }], [])[0].cause).toBe("box_hang");
    expect(buildOutages([{ from: d(0), to: d(30), prevIgn: 1, nextIgn: 1 }], [{ ts: d(30), kind: "boot", data: { rr: "panic" } }])[0].cause).toBe("crash_restart");
  });
  it("any parked gap is a problem (the box records every minute when parked)", () => {
    const o = buildOutages([{ from: d(0), to: d(12), prevIgn: 0, nextIgn: 0 }], []);
    expect(o[0]).toMatchObject({ cause: "parked_no_records", dataKept: false });
    expect(buildOutages([{ from: d(0), to: d(4), prevIgn: 0, nextIgn: 0 }], [])).toHaveLength(0);
  });
  it("explains a vehicle that is silent now", () => {
    expect(silentNowReason({ at: Date.now() - 10_000, ig: 1 })).toBeNull();
    expect(silentNowReason({ at: Date.now() - 600_000, ig: 0 })).toMatch(/every minute/);
    expect(silentNowReason({ at: Date.now() - 3 * 3600_000, ig: 0 })).toMatch(/no upload/);
    expect(silentNowReason({ at: Date.now() - 600_000, ig: 1, h: { cell: { sim: 1, csq: 4 } } })).toMatch(/weak signal/);
  });
});

describe("plates", () => {
  it("normalises Rwanda plates", () => {
    expect(normalizePlate("rad123a")).toBe("RAD 123 A");
    expect(normalizePlate(" RAD  123 a ")).toBe("RAD 123 A");
    expect(normalizePlate("rad-123-a")).toBe("RAD 123 A");
  });
  it("keeps other formats", () => {
    expect(normalizePlate("gr 001 b")).toBe("GR 001 B");
    expect(normalizePlate("kbx 456y")).toBe("KBX 456 Y");   // same letter/digit pattern as Rwanda
    expect(normalizePlate("t 123 abc")).toBe("T 123 ABC");
  });
});

describe("place names", () => {
  it("formats a Nominatim address as road, area, town", () => {
    expect(shortAddress({ road: "KN 5 Road", suburb: "Kimihurura", city: "Kigali" })).toBe("KN 5 Road, Kimihurura, Kigali");
    expect(shortAddress({ village: "Nyanza", county: "Nyanza" })).toBe("Nyanza");
    expect(shortAddress({})).toBeNull();
  });
  it("groups positions ~110 m apart into one cell", () => {
    expect(placeKey({ lat: -1.94412, lon: 30.06191 })).toBe(placeKey({ lat: -1.94405, lon: 30.06199 }));
    expect(placeKey({ lat: -1.9441, lon: 30.0619 })).not.toBe(placeKey({ lat: -1.9461, lon: 30.0619 }));
  });
  it("caches names and respects the rate limit", async () => {
    let now = 0;
    const store = new MemoryStore(), geo = new TableGeocoder(KIGALI_PLACES), gate = new MemoryRateGate(() => now);
    const svc = new PlaceService(store, geo, gate, { maxLookupsPerCall: 2, perMinute: 4 });
    const a = { lat: -1.9441, lon: 30.0619 }, b = { lat: -1.9706, lon: 30.1044 }, c = { lat: -1.9355, lon: 30.0928 };
    // one call: 1 lookup allowed (1 per second), others null for now
    expect(await svc.names([a, b, null])).toEqual(["KN 4 Ave, Nyarugenge, Kigali", null, null]);
    now += 1500;
    expect(await svc.names([a, b, c])).toEqual(["KN 4 Ave, Nyarugenge, Kigali", "KK 15 Rd, Kicukiro, Kigali", null]);
    expect(geo.calls).toBe(2);                   // a was served from the cache
    now += 1500; await svc.names([c]); now += 1500;
    const d = { lat: -1.9578, lon: 30.1127 }, e = { lat: -1.98, lon: 30.045 };
    await svc.names([d]); now += 1500;
    expect(await svc.names([e])).toEqual([null]); // 5th new lookup within a minute: refused
    now += 61_000;
    expect(await svc.names([e])).toEqual(["KN 3 Rd, Nyamirambo, Kigali"]);
  });
  it("works without a geocoder (cached names only)", async () => {
    const svc = new PlaceService(new MemoryStore(), null, null);
    expect(await svc.names([{ lat: -1.9, lon: 30 }])).toEqual([null]);
  });
});

describe("track", () => {
  const at = (s: number) => new Date(Date.UTC(2026, 11, 12, 8, 0, s));
  const row = (s: number, extra: object = {}) => ({ ts: at(s), lat: -1.95, lon: 30.06, speed: 40, fuel_filt: 1500, ign: 1, delay_s: 5, ...extra });
  it("parked records are late only after the parked upload period", () => {
    expect(lateAfterS(DEFAULT_CONFIG, 1)).toBe(420);   // slowest awake upload (stopped, 120) + 300
    expect(lateAfterS(DEFAULT_CONFIG, 0)).toBe(900);   // upload 600 + 300
  });
  it("marks gaps, late points, skips positions without a fix", () => {
    const t = buildTrack([row(0), row(15, { lat: null, lon: null }), row(30, { delay_s: 1200 }), row(900)], DEFAULT_CONFIG, (r) => (r == null ? null : r / 30));
    expect(t).toHaveLength(3);
    expect(t[1]).toMatchObject({ late: true, gap: false, litres: 50 });
    expect(t[2].gap).toBe(true);
  });
  it("thins long tracks but keeps ignition changes", () => {
    const rows = Array.from({ length: 10000 }, (_, i) => row(i * 10, { ign: i === 5001 ? 0 : 1 }));
    const t = buildTrack(rows, DEFAULT_CONFIG, () => null, { maxPoints: 1000 });
    expect(t.length).toBeLessThanOrEqual(1010);
    expect(t.some((p) => p.ign === 0)).toBe(true);
  });
});

describe("unsaved rows (live charts before the database write)", () => {
  const T = (m: number) => new Date(Date.UTC(2026, 11, 13, 20, m));
  const rec = (m: number, extra: object = {}) => ({ dev: "d", ts: T(m), receivedAt: T(m), boot: 1, seq: m, tq: 0 as const, delayS: 2,
    lat: -1.95, lon: 30.06, speed: 10, fuelRaw: 1500, fuelFilt: 1500, ign: 1, vbat: 12.6, mode: "drv", net: "cell", ...extra });
  const dbRow = (m: number) => ({ ts: T(m), lat: -1.95, lon: 30.06, speed: 10, sats: 9, fuel_raw: 1500, fuel_filt: 1500, ign: 1, vbat: 12.6, tq: 0, delay_s: 2 });
  it("adds rows that are not in the database yet, in time order, without duplicates", () => {
    const out = mergeHistory([dbRow(0), dbRow(1)], [rec(1), rec(2), rec(3)], T(0), T(10), 0);
    expect(out.map((r) => new Date(r.ts).getUTCMinutes())).toEqual([0, 1, 2, 3]);
    expect(out[3].fuel_filt).toBe(1500);
  });
  it("keeps the requested range and downsamples like the database", () => {
    const out = mergeHistory([], [rec(1), rec(2), rec(3), rec(4, { speed: 50 }), rec(20)], T(0), T(10), 300);
    expect(out).toHaveLength(1);                       // 20:00–20:05 bucket; 20:20 is outside the range
    expect(out[0].speed).toBe(50);
  });
  it("merges events newest first", () => {
    const db = [{ dev: "d", ts: T(1), kind: "ign_on" }];
    const out = mergeEvents(db, [{ dev: "d", ts: T(1), kind: "ign_on" }, { dev: "d", ts: T(5), kind: "fuel_jump", data: { d: -300 } }], T(0), T(10));
    expect(out.map((e) => e.kind)).toEqual(["fuel_jump", "ign_on"]);
  });
});

describe("fuel jump in litres", () => {
  const cal = { unit: "mv" as const, tank: 80, points: [[500, 0], [2500, 80]] as [number, number][] };
  const at = Date.UTC(2026, 11, 13, 20, 0);
  it("uses the level after the event and the reported change", () => {
    const rows = [{ ts: new Date(at - 60_000), fuel_filt: 2000 }, { ts: new Date(at + 2_000), fuel_filt: 1500 }];
    expect(jumpLitres(-500, at, rows, cal)).toEqual({ l: 40, dl: -20 });
  });
  it("gives nothing without calibration or a following record", () => {
    expect(jumpLitres(-500, at, [{ ts: new Date(at + 2_000), fuel_filt: 1500 }], null)).toBeNull();
    expect(jumpLitres(-500, at, [{ ts: new Date(at - 60_000), fuel_filt: 1500 }], cal)).toBeNull();
  });
});
