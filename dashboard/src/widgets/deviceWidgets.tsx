/** Widgets for the selected vehicle. */
import { useEffect, useMemo, useState } from "react";
import { api, type EventRow, type HistoryRow, type Outage } from "../lib/api";
import { csqToDbm } from "@sentra/protocol";
import { EChart, MAROON, SERIES } from "../components/EChart";
import type { WidgetProps } from "./types";
import { ago } from "./fleetWidgets";

const RANGES = { "1h": 3600, "6h": 6 * 3600, "24h": 86400, "7d": 7 * 86400 } as const;
type RangeKey = keyof typeof RANGES;

function useHistory(dev: string | null, range: RangeKey, tick: unknown) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!dev) return;
    let stop = false;
    api.history(dev, new Date(Date.now() - RANGES[range] * 1000))
      .then((r) => { if (!stop) { setRows(r.rows); setErr(null); } })
      .catch((e) => !stop && setErr(e.message));
    return () => { stop = true; };
  }, [dev, range, tick]);
  return { rows, err };
}

function useOutages(dev: string | null, seconds: number, tick: unknown, normal = false) {
  const [list, setList] = useState<Outage[]>([]);
  useEffect(() => {
    if (!dev) return;
    let stop = false;
    api.outages(dev, new Date(Date.now() - seconds * 1000), normal).then((o) => !stop && setList(o)).catch(() => !stop && setList([]));
    return () => { stop = true; };
  }, [dev, seconds, tick, normal]);
  return list;
}

/** Break the line where the box recorded nothing (instead of drawing a straight line across the gap). */
function withBreaks<T>(rows: HistoryRow[], pick: (r: HistoryRow) => T, gapS = 300): [string, T | null][] {
  const out: [string, T | null][] = [];
  for (let i = 0; i < rows.length; i++) {
    if (i > 0 && (Date.parse(rows[i].ts) - Date.parse(rows[i - 1].ts)) / 1000 > gapS)
      out.push([new Date(Date.parse(rows[i - 1].ts) + 1000).toISOString(), null]);
    out.push([rows[i].ts, pick(rows[i])]);
  }
  return out;
}

export const LATE_COLOR = "#D98E04";
const LATE_S = 120;
const isLate = (r: HistoryRow) => (r.delay_s ?? 0) > LATE_S;

/**
 * Two series from one: normal colour for data that arrived on time, amber for data that was kept
 * on the SD card during an outage and uploaded later. Boundary points are shared so the line is continuous.
 */
function splitLate<T>(rows: HistoryRow[], pick: (r: HistoryRow) => T, name: string, base: Record<string, unknown>): any[] {
  const pts = withBreaks(rows, pick);
  const byTs = new Map(rows.map((r) => [r.ts, r]));
  const late = pts.map(([ts]) => { const r = byTs.get(ts); return !!r && isLate(r); });
  if (!late.some(Boolean)) return [{ ...base, name, type: "line", showSymbol: false, data: pts }];
  // On-time line drops points that sit inside a late run; the late line keeps late points plus their neighbours.
  const onTime = pts.map((p, i) => (late[i] && late[i - 1] !== false && late[i + 1] !== false ? [p[0], null] : p));
  const lateData = pts.map((p, i) => (late[i] || late[i - 1] || late[i + 1] ? p : [p[0], null]));
  return [
    { ...base, name, type: "line", showSymbol: false, data: onTime },
    { ...base, name: `${name} — sent late`, type: "line", showSymbol: false, data: lateData, z: 3, areaStyle: undefined,
      lineStyle: { ...((base.lineStyle as object) ?? {}), color: LATE_COLOR, width: 2.5 }, itemStyle: { color: LATE_COLOR } },
  ];
}

/** Legend without the helper "Offline" series; adds the "sent late" entry only when there is late data. */
function legendFor(rows: HistoryRow[], main: string, others: string[]) {
  return [main, ...(rows.some(isLate) ? [`${main} — sent late`] : []), ...others];
}

/** Shaded bands on charts: grey = no data (box off/no power), amber = data kept on SD and sent late. */
function outageBands(list: Outage[]) {
  return {
    name: "Offline", type: "line", data: [], silent: true,
    markArea: {
      silent: false,
      label: { show: false },
      emphasis: { label: { show: true, position: "insideTop", fontSize: 10, color: "#5a1a1a" } },
      data: list.filter((o) => !o.normal).map((o) => [
        { xAxis: o.from, name: `${o.text}${o.dataKept ? " — data sent late" : ""}`, itemStyle: { color: o.dataKept ? "rgba(184,134,11,.12)" : "rgba(90,90,90,.14)" } },
        { xAxis: o.to },
      ]),
    },
  };
}

function RangePicker({ value, onChange }: { value: RangeKey; onChange: (r: RangeKey) => void }) {
  return (
    <div className="seg">
      {(Object.keys(RANGES) as RangeKey[]).map((k) => <button key={k} className={k === value ? "on" : ""} onClick={() => onChange(k)}>{k}</button>)}
    </div>
  );
}

const NoDevice = () => <div className="empty">Select a vehicle in the list or on the map.</div>;

export function FuelChartWidget({ selected, fleet }: WidgetProps) {
  const [range, setRange] = useState<RangeKey>("24h");
  const tick = fleet.find((d) => d.id === selected)?.live?.at;
  const { rows, err } = useHistory(selected, range, Math.floor((tick ?? 0) / 300_000));
  const outages = useOutages(selected, RANGES[range], Math.floor((tick ?? 0) / 300_000));
  const hasLitres = rows.some((r) => r.litres != null);
  const option = useMemo(() => ({
    color: SERIES,
    grid: { left: 48, right: 48, top: 28, bottom: 48 },
    tooltip: { trigger: "axis" },
    legend: { top: 0, right: 0, textStyle: { fontSize: 11 }, data: legendFor(rows, hasLitres ? "Fuel (L)" : "Filtered (mV)", hasLitres ? ["Engine on"] : ["Raw (mV)", "Engine on"]) },
    dataZoom: [{ type: "inside" }, { type: "slider", height: 16, bottom: 8 }],
    xAxis: { type: "time" },
    yAxis: [
      { type: "value", name: hasLitres ? "L" : "mV", scale: true },
      { type: "value", name: "ign", min: 0, max: 1, show: false },
    ],
    series: [
      ...(hasLitres
        ? splitLate(rows, (r) => r.litres, "Fuel (L)", { lineStyle: { width: 2 }, areaStyle: { opacity: 0.08 } })
        : splitLate(rows, (r) => r.fuel_filt, "Filtered (mV)", {})),
      ...(hasLitres ? [] : [{ name: "Raw (mV)", type: "line", showSymbol: false, data: withBreaks(rows, (r) => r.fuel_raw), lineStyle: { width: 1, opacity: 0.5 } }]),
      { name: "Engine on", type: "line", step: "end", yAxisIndex: 1, showSymbol: false, data: withBreaks(rows, (r) => r.ign), lineStyle: { width: 0 }, itemStyle: { color: "#9aa3ad" }, areaStyle: { color: "rgba(60,70,80,.05)" } },
      outageBands(outages),
    ],
  }), [rows, hasLitres, outages]);
  if (!selected) return <NoDevice />;
  return (
    <div className="wcol">
      <RangePicker value={range} onChange={setRange} />
      {err ? <div className="err">{err}</div> : <div className="grow"><EChart option={option} /></div>}
    </div>
  );
}

export function SpeedChartWidget({ selected, fleet }: WidgetProps) {
  const [range, setRange] = useState<RangeKey>("6h");
  const tick = fleet.find((d) => d.id === selected)?.live?.at;
  const { rows, err } = useHistory(selected, range, Math.floor((tick ?? 0) / 300_000));
  const outages = useOutages(selected, RANGES[range], Math.floor((tick ?? 0) / 300_000));
  const option = useMemo(() => ({
    color: [MAROON, "#3B6EA8"],
    grid: { left: 44, right: 44, top: 28, bottom: 48 },
    tooltip: { trigger: "axis" },
    legend: { top: 0, right: 0, textStyle: { fontSize: 11 }, data: legendFor(rows, "Speed", ["Battery"]) },
    dataZoom: [{ type: "inside" }, { type: "slider", height: 16, bottom: 8 }],
    xAxis: { type: "time" },
    yAxis: [{ type: "value", name: "km/h", min: 0 }, { type: "value", name: "V", scale: true }],
    series: [
      ...splitLate(rows, (r) => r.speed, "Speed", {}),
      { name: "Battery", type: "line", yAxisIndex: 1, showSymbol: false, data: withBreaks(rows, (r) => r.vbat), lineStyle: { width: 1 } },
      outageBands(outages),
    ],
  }), [rows, outages]);
  if (!selected) return <NoDevice />;
  return (
    <div className="wcol">
      <RangePicker value={range} onChange={setRange} />
      {err ? <div className="err">{err}</div> : <div className="grow"><EChart option={option} /></div>}
    </div>
  );
}

type Level = "ok" | "warn" | "bad" | "na";
const Row = ({ name, level, value }: { name: string; level: Level; value: string }) => (
  <div className="hrow"><span className={`hl ${level}`} /> <b>{name}</b><span>{value}</span></div>
);

/** One line per circuit/sensor, from the health block each box sends. */
export function HealthWidget({ selected, fleet }: WidgetProps) {
  const d = fleet.find((x) => x.id === selected);
  if (!selected || !d) return <NoDevice />;
  const s = d.live, h = s?.h;
  if (!h) return <div className="empty">No health report yet{s ? ` (last data ${ago(s.at)})` : ""}.</div>;
  const dbm = csqToDbm(h.cell?.csq);
  const fuelSt = h.fuel?.st;
  const rows: [string, Level, string][] = [
    ["GPS", !h.gps ? "na" : h.gps.ok ? "ok" : (h.gps.ch ?? 0) > 0 ? "warn" : "bad",
      !h.gps ? "—" : h.gps.ok ? `fix · ${h.gps.sa ?? s?.sa ?? "?"} sats · ${h.gps.fa ?? 0}s old` : (h.gps.ch ?? 0) > 0 ? "no fix (data OK)" : "no data — check wiring"],
    ["Cellular", !h.cell ? "na" : !h.cell.sim ? "bad" : h.cell.reg ? ((dbm ?? -200) > -95 ? "ok" : "warn") : "warn",
      !h.cell ? "—" : !h.cell.sim ? "no SIM" : `${h.cell.reg ? "registered" : "searching"} · ${dbm ?? "?"} dBm · ${h.cell.fl ?? 0} fails`],
    ["WiFi", h.wifi?.on ? "ok" : "na", h.wifi?.on ? `connected · ${h.wifi.rssi ?? "?"} dBm` : "off (normal)"],
    ["SD card", !h.sd ? "na" : h.sd.ok ? ((h.sd.qd ?? 0) > 50 ? "warn" : "ok") : "bad",
      !h.sd ? "—" : h.sd.ok ? `${h.sd.fmb ?? "?"} MB free · ${h.sd.qd ?? 0} batches queued` : "missing or failed"],
    ["Fuel sender", !fuelSt ? "na" : fuelSt === "ok" ? "ok" : fuelSt === "noisy" ? "warn" : "bad",
      !fuelSt ? "—" : `${h.fuel?.src?.toUpperCase()} · ${({ ok: "OK", open: "open circuit", over: "over range", noisy: "noisy signal", obd_none: "no OBD reply" } as const)[fuelSt]}`],
    ["Car battery", h.pwr?.vb == null ? "na" : h.pwr.vb < 11.8 ? "bad" : h.pwr.vb < 12.2 ? "warn" : "ok", h.pwr?.vb != null ? `${h.pwr.vb.toFixed(1)} V` : "—"],
    ["5 V rail", h.pwr?.v5 == null ? "na" : Math.abs(h.pwr.v5 - 5) > 0.35 ? "bad" : "ok", h.pwr?.v5 != null ? `${h.pwr.v5.toFixed(2)} V` : "not measured"],
    ["System", h.sys ? ((h.sys.hp ?? 1e9) < 30_000 ? "warn" : ["panic", "watchdog", "brownout"].includes(h.sys.rr ?? "") ? "warn" : "ok") : "na",
      h.sys ? `up ${Math.round((h.sys.up ?? 0) / 60)} min · free memory ${Math.round((h.sys.hp ?? 0) / 1024)} KB · last restart: ${RESET_TEXT[h.sys.rr ?? ""] ?? h.sys.rr ?? "?"}${h.sys.led ? " · LEDs on" : ""}` : "—"],
  ];
  return <div className="health">{rows.map(([n, l, v]) => <Row key={n} name={n} level={l} value={v} />)}<div className="sub">Reported {ago(s!.at)} · fw {s?.fw ?? d.fw} · {s?.net ?? "?"}</div></div>;
}

const RESET_TEXT: Record<string, string> = {
  poweron: "power applied", brownout: "supply dipped", panic: "firmware crash", watchdog: "watchdog (hang)",
  software: "planned", deepsleep: "wake from sleep", external: "reset pin", other: "other",
};

const EVENT_TEXT: Record<string, string> = {
  offline: "Was offline",
  boot: "Box started", ign_on: "Ignition ON", ign_off: "Ignition OFF", fuel_jump: "Fuel level jump",
  btn_wifi: "WiFi button pressed", btn_led: "LED button (5 s)", btn_reset: "Settings reset (10 s)", cfg_applied: "New settings applied",
  net_change: "Network changed", sd_fail: "SD card failure", low_volt: "Low battery voltage", ota_ok: "Firmware updated",
  ota_fail: "Firmware update failed", cmd_done: "Command done",
};

const WHY_TEXT: Record<string, string> = {
  no_sim: "no SIM", no_coverage: "no mobile network", weak_signal: "weak signal", no_data: "no internet (APN/airtime)",
  wifi_lost: "WiFi lost", server_unreachable: "server not reachable", server_error: "server error", unknown: "unknown",
};
function eventDetail(kind: string, d: Record<string, any>): string {
  switch (kind) {
    case "boot": return `restart cause: ${RESET_TEXT[d.rr] ?? d.rr ?? "?"}`;
    case "offline": return `${Math.round((d.dur ?? 0) / 60)} min, ${WHY_TEXT[d.why] ?? d.why}, ${d.n ?? 0} failed uploads, data kept`;
    // Sign depends on the sender (on many cars the voltage FALLS as the tank fills), so show the raw change;
    // the Fuel chart shows the direction in litres once calibrated.
    case "fuel_jump": return `sender changed ${d.d > 0 ? "+" : ""}${d.d} ${d.src === "obd" ? "‰" : "mV"}${d.parked ? " while parked" : ""} — check the Fuel chart`;
    case "cfg_applied": return `settings v${d.cfgv}`;
    case "low_volt": return `${d.v ?? "?"} V`;
    case "net_change": return `now ${({ cell: "4G", wifi: "WiFi", wifi_fb: "WiFi fallback", setup: "WiFi setup", offline: "offline" } as Record<string, string>)[d.to] ?? d.to}`;
    case "ota_fail": return `error: ${d.e ?? "?"}`;
    default: return Object.entries(d).map(([k, v]) => `${k}: ${v}`).join(", ");
  }
}

export function EventsWidget({ selected, fleet }: WidgetProps) {
  const [ev, setEv] = useState<EventRow[]>([]);
  const tick = fleet.find((d) => d.id === selected)?.live?.at;
  useEffect(() => {
    if (!selected) return;
    api.events(selected, new Date(Date.now() - 7 * 86400_000)).then(setEv).catch(() => setEv([]));
  }, [selected, Math.floor((tick ?? 0) / 120_000)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!selected) return <NoDevice />;
  return (
    <ul className="events">
      {ev.map((e, i) => (
        <li key={i} className={`ev-${e.kind}`}>
          <time>{new Date(e.ts).toLocaleString()}</time>
          <span>{EVENT_TEXT[e.kind] ?? e.kind}{e.data ? <small className="evd"> — {eventDetail(e.kind, e.data)}</small> : null}</span>
        </li>
      ))}
      {!ev.length && <li className="empty">No events in the last 7 days.</li>}
    </ul>
  );
}

const CAUSE_ICON: Record<string, string> = {
  power_cut: "⚡", crash_restart: "💥", box_hang: "⏸", parked_no_heartbeat: "🅿", parked_sleep: "💤",
  no_sim: "📵", no_coverage: "📶", weak_signal: "📶", no_data: "🌐", wifi_lost: "📡", server_unreachable: "🖥", server_error: "🖥", unknown: "?",
};
function dur(s: number) {
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${(s / 3600).toFixed(1)} h`;
  return `${(s / 86400).toFixed(1)} d`;
}

/** When the vehicle was offline, for how long, probable reason, and whether data was saved. */
export function OutagesWidget({ selected, fleet }: WidgetProps) {
  const [showNormal, setShowNormal] = useState(false);
  const d = fleet.find((x) => x.id === selected);
  const tick = d?.live?.at;
  const list = useOutages(selected, 7 * 86400, Math.floor((tick ?? 0) / 120_000), showNormal);
  if (!selected) return <NoDevice />;
  return (
    <div className="wcol">
      {d?.silentReason && <div className="note warn"><b>Silent now:</b> {d.silentReason}</div>}
      <label className="chk small"><input type="checkbox" checked={showNormal} onChange={(e) => setShowNormal(e.target.checked)} /> Show normal parking sleeps</label>
      <ul className="events outages grow">
        {list.map((o, i) => (
          <li key={i} className={o.normal ? "normal" : o.dataKept ? "kept" : "lost"}>
            <time>{new Date(o.from).toLocaleString()} · {dur(o.durS)}</time>
            <span>{CAUSE_ICON[o.cause] ?? "•"} {o.text}</span>
            <small>
              {o.dataKept ? "✔ Data kept on SD card and uploaded later — charts are complete" : o.normal ? "" : "✖ Box was not recording — no data for this period"}
              {o.detail?.attempts ? ` · ${o.detail.attempts} failed uploads` : ""}
              {o.detail?.lowestCsq != null && o.detail.lowestCsq !== 99 ? ` · weakest signal ${csqToDbm(o.detail.lowestCsq as number)} dBm` : ""}
              {o.detail?.resetReason ? ` · restart cause: ${RESET_TEXT[o.detail.resetReason as string] ?? o.detail.resetReason}` : ""}
            </small>
          </li>
        ))}
        {!list.length && <li className="empty">No offline periods in the last 7 days.</li>}
      </ul>
    </div>
  );
}
