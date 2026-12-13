/** All vehicles: plate, state, fuel, last contact, and why a vehicle is silent. New boxes first. */
import { useState } from "react";
import type { WidgetProps } from "./types";
import { api, can, type DeviceSummary } from "../lib/api";
import { freshness } from "../lib/fleet";
import { ago, litresText } from "../lib/format";
import { FRESH_TEXT, FRESH_TONE, vehicleState } from "../lib/text";
import { Chip, Dot, Empty, PlaceLine, PlateTag } from "../components/ui";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toasts";

const order = (d: DeviceSummary) => (d.status === "pending" ? 0 : freshness(d.live?.at) === "stale" ? 1 : 2);

export function VehicleList({ fleet, selected, select, me, openDevice, reload }: WidgetProps) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);   // box being approved: one click only
  const rows = [...fleet].filter((d) => d.status !== "rejected")
    .sort((a, b) => order(a) - order(b) || (a.plate || a.name || a.id).localeCompare(b.plate || b.name || b.id));
  if (!rows.length) return <Empty icon="car">No vehicles yet. Power on a Sentra Box with the provision key set.</Empty>;

  const approve = (d: DeviceSummary) => {
    setBusy(d.id);
    api.approve(d.id)
      .then(() => { toast("Approved. The box connects within a minute."); reload(); })
      .catch((e) => toast(e.message, "bad"))
      .finally(() => setBusy(null));
  };

  return (
    <ul className="vlist">
      {rows.map((d) => {
        const s = d.live, f = freshness(s?.at);
        const state = vehicleState(s);
        return (
          <li key={d.id} className={`vitem ${d.id === selected ? "sel" : ""}`} onClick={() => select(d.id)}
            onKeyDown={(e) => e.key === "Enter" && select(d.id)} tabIndex={0} aria-selected={d.id === selected}>
            <PlateTag plate={d.plate} fallback="No plate" />
            <div className="vitem-main">
              <div className="vitem-name">{d.name || (d.status === "pending" ? `New box ${d.id}` : d.id)}</div>
              {d.status === "pending" ? (
                <div className="vitem-line"><Chip tone="warn">Waiting approval</Chip></div>
              ) : d.status === "approved" && d.hasToken === false ? (
                <div className="vitem-line"><Chip tone="info">Approved · box connects within a minute</Chip></div>
              ) : (
                <div className="vitem-line">
                  <Chip tone={state.tone}>{state.label}</Chip>
                  {s?.sp != null && state.gear === "D" && <b>{Math.round(s.sp)} km/h</b>}
                  {s?.litres != null && <span><Icon name="fuel" size={13} /> <b>{litresText(s.litres)} L</b></span>}
                  <span title={FRESH_TEXT[f]}><Dot tone={FRESH_TONE[f]} /> {ago(s?.at ?? d.lastSeen)}</span>
                </div>
              )}
              {d.status === "approved" && <PlaceLine place={d.place} />}
              {d.silentReason && <div className="vitem-why">{d.silentReason}</div>}
            </div>
            <div className="vitem-act">
              {d.status === "pending" && can(me.role, "approve") && (
                <button className="btn sm" disabled={busy === d.id} onClick={(e) => { e.stopPropagation(); approve(d); }}>
                  {busy === d.id ? "Approving…" : "Approve"}
                </button>
              )}
              <button className="icon-btn" aria-label={`Open ${d.plate || d.name || d.id}`} onClick={(e) => { e.stopPropagation(); openDevice(d.id); }}>
                <Icon name="chevron" />
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
