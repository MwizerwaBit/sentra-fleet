/**
 * Fuel and Speed & battery charts. Shared rules, so every chart reads the same way:
 *  - a gap in the line = the box recorded nothing;
 *  - amber line = measured during an outage, kept on the SD card, sent late (nothing missing);
 *  - shaded band = offline period (grey: no data · amber: data kept). Hover a band for the reason.
 */
import { useMemo, useState } from "react";
import type { WidgetProps } from "./types";
import type { HistoryRow, Outage } from "../lib/api";
import { EChart } from "../components/EChart";
import { Empty, Segmented } from "../components/ui";
import { useTokens, type Tokens } from "../theme/ThemeProvider";
import { RANGES, RANGE_KEYS, useHistory, useOutages, useTick, type RangeKey } from "./data";

const LATE_S = 120;
const GAP_S = 300;
const isLate = (r: HistoryRow) => (r.delay_s ?? 0) > LATE_S;
type Point = [string, number | null];

/** Insert a null after a gap so the line breaks instead of drawing across missing time. */
function withBreaks(rows: HistoryRow[], pick: (r: HistoryRow) => number | null | undefined): Point[] {
  const out: Point[] = [];
  rows.forEach((r, i) => {
    if (i > 0 && (Date.parse(r.ts) - Date.parse(rows[i - 1].ts)) / 1000 > GAP_S) out.push([new Date(Date.parse(rows[i - 1].ts) + 1000).toISOString(), null]);
    out.push([r.ts, pick(r) ?? null]);
  });
  return out;
}

/** One series becomes two when some data arrived late: normal colour + amber, sharing boundary points. */
function seriesWithLate(rows: HistoryRow[], pick: (r: HistoryRow) => number | null | undefined, name: string, color: string, t: Tokens, extra: object = {}) {
  const pts = withBreaks(rows, pick);
  const byTs = new Map(rows.map((r) => [r.ts, r]));
  const late = pts.map(([ts]) => { const r = byTs.get(ts); return !!r && isLate(r); });
  const base = { type: "line", showSymbol: false, smooth: 0.2, ...extra };
  if (!late.some(Boolean)) return [{ ...base, name, data: pts, lineStyle: { width: 2.2, color }, itemStyle: { color } }];
  return [
    { ...base, name, itemStyle: { color }, lineStyle: { width: 2.2, color },
      data: pts.map((p, i) => (late[i] && late[i - 1] !== false && late[i + 1] !== false ? [p[0], null] : p)) },
    { ...base, name: `${name} (sent late)`, areaStyle: undefined, z: 3, itemStyle: { color: t.late }, lineStyle: { width: 3, color: t.late },
      data: pts.map((p, i) => (late[i] || late[i - 1] || late[i + 1] ? p : [p[0], null])) },
  ];
}

function outageBands(list: Outage[], t: Tokens) {
  const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;
  return {
    name: "Offline", type: "line", data: [], silent: true,
    markArea: {
      label: { show: false },
      emphasis: { label: { show: true, position: "insideTop", color: t.text, fontSize: 11 } },
      data: list.filter((o) => !o.normal).map((o) => [
        { xAxis: o.from, name: `${o.text}${o.dataKept ? " — data kept" : " — no data"}`, itemStyle: { color: o.dataKept ? alpha(t.late, 0.14) : alpha(t.muted, 0.16) } },
        { xAxis: o.to },
      ]),
    },
  };
}

const axisStyle = (t: Tokens) => ({ axisLine: { lineStyle: { color: t.grid } }, axisLabel: { color: t.muted, fontSize: 11 }, splitLine: { lineStyle: { color: t.grid } } });

function baseOption(t: Tokens, legend: string[]) {
  return {
    textStyle: { fontFamily: "Inter, Segoe UI, system-ui, sans-serif" },
    grid: { left: 48, right: 48, top: 36, bottom: 50 },
    legend: { top: 0, right: 0, data: legend, textStyle: { color: t.muted, fontSize: 11.5 }, itemWidth: 16, itemHeight: 8 },
    tooltip: { trigger: "axis", backgroundColor: t.surface, borderColor: t.border, textStyle: { color: t.text, fontSize: 12 } },
    dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8, borderColor: t.grid, textStyle: { color: t.muted }, fillerColor: `${t.accent}22`, handleStyle: { color: t.accent } }],
    xAxis: { type: "time", ...axisStyle(t), splitLine: { show: false } },
  };
}

const legendFor = (rows: HistoryRow[], main: string, others: string[]) => [main, ...(rows.some(isLate) ? [`${main} (sent late)`] : []), ...others];

function useChartData(props: WidgetProps, range: RangeKey) {
  const tick = useTick(props.fleet, props.selected);
  const { data: rows, error } = useHistory(props.selected, range, tick);
  const { data: outages } = useOutages(props.selected, RANGES[range], tick);
  return { rows, outages, error };
}

function ChartFrame({ range, setRange, error, children }: { range: RangeKey; setRange: (r: RangeKey) => void; error: string | null; children: React.ReactNode }) {
  return (
    <div className="wcol">
      <div className="wrow"><Segmented value={range} options={RANGE_KEYS} onChange={setRange} /></div>
      {error ? <Empty icon="alert">{error}</Empty> : <div className="grow">{children}</div>}
    </div>
  );
}

export function FuelChart(props: WidgetProps) {
  const t = useTokens();
  const [range, setRange] = useState<RangeKey>("24h");
  const { rows, outages, error } = useChartData(props, range);
  const litres = rows.some((r) => r.litres != null);
  const main = litres ? "Fuel (L)" : "Fuel sender (mV)";
  const option = useMemo(() => {
    const b = baseOption(t, legendFor(rows, main, ["Engine on"]));
    return {
      ...b,
      yAxis: [{ type: "value", name: litres ? "L" : "mV", scale: true, nameTextStyle: { color: t.muted }, ...axisStyle(t) }, { type: "value", min: 0, max: 1, show: false }],
      series: [
        ...seriesWithLate(rows, (r) => (litres ? r.litres : r.fuel_filt), main, t.accent, t, { areaStyle: { opacity: 0.08, color: t.accent } }),
        { name: "Engine on", type: "line", step: "end", yAxisIndex: 1, showSymbol: false, data: withBreaks(rows, (r) => r.ign),
          lineStyle: { width: 0 }, itemStyle: { color: t.faint }, areaStyle: { color: t.grid } },
        outageBands(outages, t),
      ],
    };
  }, [rows, outages, litres, main, t]);
  if (!props.selected) return <Empty icon="fuel">Select a vehicle.</Empty>;
  return <ChartFrame range={range} setRange={setRange} error={error}><EChart option={option} label="Fuel level over time" /></ChartFrame>;
}

export function SpeedChart(props: WidgetProps) {
  const t = useTokens();
  const [range, setRange] = useState<RangeKey>("6h");
  const { rows, outages, error } = useChartData(props, range);
  const option = useMemo(() => {
    const b = baseOption(t, legendFor(rows, "Speed", ["Battery"]));
    return {
      ...b,
      yAxis: [
        { type: "value", name: "km/h", min: 0, nameTextStyle: { color: t.muted }, ...axisStyle(t) },
        { type: "value", name: "V", scale: true, nameTextStyle: { color: t.muted }, ...axisStyle(t), splitLine: { show: false } },
      ],
      series: [
        ...seriesWithLate(rows, (r) => r.speed, "Speed", t.accent, t),
        { name: "Battery", type: "line", yAxisIndex: 1, showSymbol: false, data: withBreaks(rows, (r) => r.vbat), lineStyle: { width: 1.5, color: t.info }, itemStyle: { color: t.info } },
        outageBands(outages, t),
      ],
    };
  }, [rows, outages, t]);
  if (!props.selected) return <Empty icon="route">Select a vehicle.</Empty>;
  return <ChartFrame range={range} setRange={setRange} error={error}><EChart option={option} label="Speed and battery over time" /></ChartFrame>;
}
