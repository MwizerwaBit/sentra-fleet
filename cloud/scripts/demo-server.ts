/**
 * Demo API with sample vehicles, in memory (no database). For UI work and screenshots.
 *   npx tsx scripts/demo-server.ts      → http://localhost:8787   login: admin@sentra.rw / demo-password
 */
import { serve } from "@hono/node-server";
import { createApp } from "../src/app";
import { MemoryStore } from "../src/adapters/memory/MemoryStore";
import { MemoryLiveHub } from "../src/adapters/memory/MemoryLiveHub";
import { MemoryRateGate } from "../src/adapters/memory/MemoryRateGate";
import { KIGALI_PLACES, TableGeocoder } from "../src/adapters/memory/TableGeocoder";
import { hashPassword, sha256 } from "../src/domain/crypto";
import { DEFAULT_CONFIG } from "@sentra/protocol";

const store = new MemoryStore();
const hub = new MemoryLiveHub(store);
const now = Math.floor(Date.now() / 1000);

await store.create({ email: "admin@sentra.rw", name: "Fleet Admin", role: "admin", devices: [], active: true, passwordHash: await hashPassword("demo-password") });

const cal = { unit: "mv" as const, tank: 87, points: [[2900, 0], [2200, 22], [1500, 44], [900, 65], [300, 87]] as [number, number][] };
const mvFor = (l: number) => 2900 - (l / 87) * 2600;

interface Car { id: string; plate: string; name: string; lat: number; lon: number; litres: number; online: boolean; drive: boolean; csq: number }
const cars: Car[] = [
  { id: "sb-24a1609c3f10", plate: "RAD 123 A", name: "Prado TX-L", lat: -1.9441, lon: 30.0619, litres: 58, online: true, drive: true, csq: 22 },
  { id: "sb-24a1609c3f22", plate: "RAE 456 B", name: "Hilux", lat: -1.9706, lon: 30.1044, litres: 31, online: true, drive: false, csq: 17 },
  { id: "sb-24a1609c3f31", plate: "RAC 789 C", name: "Land Cruiser", lat: -1.9536, lon: 30.0606, litres: 72, online: false, drive: false, csq: 6 },
  { id: "sb-24a1609c3f47", plate: "RAF 210 D", name: "Coaster", lat: -1.9355, lon: 30.0928, litres: 12, online: true, drive: true, csq: 25 },
];

for (const c of cars) {
  await store.upsertPending(c.id, "0.1.0", "proto-a");
  await store.setStatus(c.id, "approved");
  await store.setLabels(c.id, { name: c.name, plate: c.plate });
  await store.setCalibration(c.id, cal);
  const token = `${c.id}.demo`;
  const hash = await sha256(token);
  await store.setTokenHash(c.id, hash);
  await hub.provision(c.id, { tokenHash: hash, config: { ...DEFAULT_CONFIG, cfgv: 2 } });

  // 24 h of history every minute (parked too: parked watch). The Prado has a power cut ~2 h ago and an outage ~1 h ago
  // (data kept, sent late); the Hilux loses 15 L while parked at night (theft); the Coaster refuels.
  const end = c.online ? now - 30 : now - 4 * 3600;
  let litres = c.litres + 9, lat = c.lat - 0.03, lon = c.lon - 0.02;
  const recs = [];
  let theftT = 0;
  for (let t = end - 86400; t <= end; t += 60) {
    const h = new Date(t * 1000).getUTCHours() + 2;              // Kigali time
    const driving = (h >= 7 && h <= 19 && Math.sin(t / 2400) > -0.2) || (c.id.endsWith("10") && t > now - 2.5 * 3600);
    if (c.id.endsWith("10") && t > now - 2.3 * 3600 && t < now - 1.9 * 3600) continue;   // power cut: no data
    const sp = driving ? 25 + 30 * Math.abs(Math.sin(t / 700)) : 0;
    if (driving) { lat += Math.sin(t / 900) * 0.0009; lon += Math.cos(t / 1100) * 0.0009; litres = Math.max(5, litres - 0.012 * sp / 30); }
    if (c.id.endsWith("47") && Math.abs(t - (now - 6 * 3600)) < 30) litres += 45;   // refuel
    if (c.id.endsWith("22") && h === 2 && !theftT) { litres -= 15; theftT = t; }   // drained while parked, 02:00
    const late = c.id.endsWith("10") && t > now - 1.0 * 3600 && t < now - 0.6 * 3600;
    const ig = driving || (h >= 7 && h <= 20) ? 1 : 0;
    const delay = late ? now - 0.6 * 3600 + 60 - t : ig ? 3 : 600 - (t % 600) + 20;   // parked: sent every 10 min
    recs.push({ t, sp, la: lat, lo: lon, ig, fr: mvFor(litres) + (Math.random() - 0.5) * 60, ff: mvFor(litres), delay });
  }
  const tail = recs[recs.length - 1];
  const dLa = c.lat - tail.la, dLo = c.lon - tail.lo;   // shift the walk so it ends where the vehicle is now
  for (const r of recs) { r.la += dLa; r.lo += dLo; } tail.sp = c.drive ? 42 : 0; tail.ig = c.online ? 1 : 0;
  // last records = current state
  const mk = (r: typeof recs[number], q: number) => ({ t: r.t, u: r.t - (now - 86400), q, la: +r.la.toFixed(6), lo: +r.lo.toFixed(6), sp: +r.sp.toFixed(1), hd: 90, sa: 9, hp: 0.9, fr: Math.round(r.fr), ff: Math.round(r.ff), ig: r.ig as 0 | 1, vb: r.ig ? 13.9 : 12.5, m: (r.sp > 3 ? "drv" : r.ig ? "stp" : "off") as any });
  await store.insertRecords(recs.map((r, i) => ({
    dev: c.id, ts: new Date(r.t * 1000), receivedAt: new Date((r.t + r.delay) * 1000),
    tq: 0, delayS: r.delay, boot: 5, seq: i,
    lat: r.la, lon: r.lo, speed: r.sp, heading: 90, sats: 9, hdop: 0.9, fuelRaw: r.fr, fuelFilt: r.ff, ign: r.ig, vbat: r.ig ? 13.9 : 12.5,
    mode: r.sp > 3 ? "drv" : r.ig ? "stp" : "prk", net: "cell",
  })));
  const ev = [
    { dev: c.id, ts: new Date((now - 20 * 3600) * 1000), kind: "ign_on" },
    { dev: c.id, ts: new Date((now - 12 * 3600) * 1000), kind: "ign_off" },
  ];
  if (c.id.endsWith("10")) ev.push(
    { dev: c.id, ts: new Date((now - 1.9 * 3600) * 1000), kind: "boot", data: { rr: "poweron", wake: 0 } } as any,
    { dev: c.id, ts: new Date((now - 1.0 * 3600) * 1000), kind: "offline", data: { to: now - 0.6 * 3600, dur: 1440, why: "no_coverage", n: 17, csq: 99, http: 0 } } as any,
  );
  if (theftT) ev.push({ dev: c.id, ts: new Date(theftT * 1000), kind: "fuel_jump", data: { d: 450, src: "adc", parked: 1 } } as any);
  if (c.id.endsWith("47")) ev.push({ dev: c.id, ts: new Date((now - 6 * 3600) * 1000), kind: "fuel_jump", data: { d: -1340, src: "adc" } } as any);
  await store.insertEvents(ev);

  await hub.ingest({
    v: 1, dev: c.id, fw: "0.1.0", cfgv: 2, boot: 5, net: "cell",
    recs: [mk(tail, 99999)],
    h: {
      gps: { ok: 1, ch: 812345, fa: 1, sa: 9 }, cell: { ok: 1, sim: 1, reg: 1, csq: c.csq, fl: c.csq < 8 ? 6 : 0 },
      wifi: { on: 0, rssi: 0 }, sd: { ok: 1, fmb: 3712, qd: c.online ? 0 : 14 }, fuel: { src: "adc", st: "ok", nz: 6 },
      pwr: { vb: c.online ? 13.9 : 12.4, v5: 5.04 }, sys: { up: 23000, hp: 182000, rr: "poweron", led: 0 },
    },
  }, await sha256(`${c.id}.demo`));
}
// make the offline car look silent for 4 h
const snap = await hub.fleetSnapshot();
for (const s of snap) if (s.dev.endsWith("31")) { s.at = Date.now() - 4 * 3600e3; s.ig = 1; }
await hub.flush();
for (const s of snap) if (s.dev.endsWith("31")) await store.saveLastState(s.dev, s);

await store.upsertPending("sb-24a1609c3f58", "0.1.0", "proto-a");   // a new box waiting approval

const app = createApp(() => ({ store, hub, jwtSecret: "demo-secret-demo-secret-demo-secret-0000", provisionKeys: ["demo"], corsOrigin: "*",
  geocoder: new TableGeocoder(KIGALI_PLACES), gate: new MemoryRateGate(), geocodePerMinute: 600 }));
serve({ fetch: app.fetch, port: 8787 });
console.log("demo API on :8787 — admin@sentra.rw / demo-password");
