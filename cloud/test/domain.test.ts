import { describe, expect, it } from "vitest";
import { rawToLitres } from "../src/domain/fuel";
import { can, canSeeDevice } from "../src/domain/rbac";
import { hashPassword, verifyPassword, sha256 } from "../src/domain/crypto";
import { batchKey, batchToRows, deviceFromToken, summarize } from "../src/domain/ingest";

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
    const s = summarize(batch as any, null, 1);
    expect(s.la).toBe(-1.95);
    expect(s.sp).toBe(12);
    expect(s.ff).toBe(1495);
  });
});
