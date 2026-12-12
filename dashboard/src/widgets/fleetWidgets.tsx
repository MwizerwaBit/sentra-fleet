/** Widgets that show the whole fleet. */
import type { WidgetProps } from "./types";
import { freshness } from "../lib/fleet";
import { api, can } from "../lib/api";

export function ago(iso: string | number | null | undefined): string {
  if (!iso) return "never";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.round(s)} s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function FleetListWidget({ fleet, selected, select, me, openDevice }: WidgetProps) {
  const rows = [...fleet].sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || a.name.localeCompare(b.name));
  return (
    <table className="tbl">
      <thead><tr><th>Vehicle</th><th>State</th><th>Speed</th><th>Fuel</th><th>Seen</th><th /></tr></thead>
      <tbody>
        {rows.map((d) => {
          const s = d.live;
          const f = freshness(s?.at);
          return (
            <tr key={d.id} className={d.id === selected ? "sel" : ""} onClick={() => select(d.id)}>
              <td><span className={`dot ${f}`} /> {d.name === d.id ? "New box" : d.name}<div className="sub">{d.id}</div></td>
              <td className="nw">{d.status !== "approved" ? <span className={`tag ${d.status}`}>{d.status}</span>
                : !s ? "—" : f === "stale" ? <span className="tag stale">No contact</span>
                : s.ig ? ((s.sp ?? 0) > 3 ? "Driving" : "Idle") : "Parked"}</td>
              <td className="nw num">{s?.sp != null && f !== "stale" ? `${Math.round(s.sp)} km/h` : "—"}</td>
              <td className="nw num">{s?.litres != null ? `${s.litres.toFixed(0)} L` : s?.ff != null ? `${Math.round(s.ff)} mV` : "—"}</td>
              <td title={d.silentReason ?? ""}>{ago(s?.at ?? d.lastSeen)}{d.silentReason && <div className="sub why">{d.silentReason}</div>}</td>
              <td className="act">
                {d.status === "pending" && can(me.role, "approve") && (
                  <button className="btn sm" onClick={(e) => { e.stopPropagation(); api.approve(d.id).then(() => alert("Approved. The box gets its token on its next try (within 5 min).")); }}>Approve</button>
                )}
                <button className="btn sm ghost" title="Open vehicle page" onClick={(e) => { e.stopPropagation(); openDevice(d.id); }}><span className="full">Open</span><span className="short">›</span></button>
              </td>
            </tr>
          );
        })}
        {!rows.length && <tr><td colSpan={6} className="empty">No vehicles yet. Power on a Sentra Box with the provision key set.</td></tr>}
      </tbody>
    </table>
  );
}

export function KpiWidget({ fleet }: WidgetProps) {
  const ok = fleet.filter((d) => d.status === "approved");
  const live = ok.filter((d) => freshness(d.live?.at) === "live");
  const moving = ok.filter((d) => d.live?.ig && (d.live.sp ?? 0) > 3);
  const pending = fleet.filter((d) => d.status === "pending");
  const fuel = ok.reduce((t, d) => t + (d.live?.litres ?? 0), 0);
  const k = [
    ["Vehicles", ok.length], ["Online", live.length], ["Moving", moving.length],
    ["Fuel in tanks", `${fuel.toFixed(0)} L`], ["Waiting approval", pending.length],
  ] as const;
  return <div className="kpis">{k.map(([l, v]) => <div key={l} className="kpi"><b>{v}</b><span>{l}</span></div>)}</div>;
}
