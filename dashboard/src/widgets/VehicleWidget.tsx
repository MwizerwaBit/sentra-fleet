/** Selected vehicle at a glance: speed gauge, gear-style state, key numbers and status bars. */
import type { WidgetProps } from "./types";
import { SpeedGauge } from "../components/SpeedGauge";
import { Chip, Empty, PlaceLine, PlateTag, StatTile } from "../components/ui";
import { usePlaceAttribution } from "../lib/meta";
import { ago, batteryPct, fixed, litresText, signalPct } from "../lib/format";
import { vehicleState } from "../lib/text";
import { csqToDbm } from "@sentra/protocol";

export function VehicleWidget({ fleet, selected, openDevice }: WidgetProps) {
  const d = fleet.find((x) => x.id === selected);
  const credit = usePlaceAttribution();
  if (!d) return <Empty icon="car">Select a vehicle in the list or on the map.</Empty>;
  const s = d.live;
  const state = vehicleState(s);
  const fuelPct = s?.litres != null && d.calibration.tank ? (s.litres / d.calibration.tank) * 100 : null;
  const bat = batteryPct(s?.vb);
  const sig = signalPct(s?.h?.cell?.csq);
  const dbm = csqToDbm(s?.h?.cell?.csq);

  return (
    <div className="hero">
      <div className="hero-left">
        <div className="hero-id">
          <PlateTag plate={d.plate} fallback="No plate" size="lg" />
          <h3>{d.name || "Unnamed vehicle"}</h3>
          <Chip tone={state.tone}>{state.label}</Chip>
        </div>
        <PlaceLine place={d.place} prefix={state.gear === "D" ? "Near" : "At"} />
        <SpeedGauge value={state.tone === "bad" ? null : s?.sp ?? null}>
          <div className="hero-gear" aria-label={`State: ${state.label}`}>
            {["P", "N", "D"].map((g) => <span key={g} className={state.gear === g ? "on" : ""}>{g}</span>)}
          </div>
        </SpeedGauge>
        <div className="hero-meta">
          <div><b>{s?.sa ?? "—"}</b><span>Satellites</span></div>
          <div><b>{s?.net === "wifi" ? "WiFi" : s?.net === "cell" ? "4G" : "—"}</b><span>Network</span></div>
          <div><b>{ago(s?.at ?? d.lastSeen)}</b><span>Last contact</span></div>
        </div>
      </div>
      <div className="hero-right">
        <StatTile icon="fuel" label="Fuel" tone={fuelPct != null && fuelPct < 15 ? "bad" : "accent"}
          value={s?.litres != null ? litresText(s.litres) : s?.ff != null ? Math.round(s.ff) : "—"}
          unit={s?.litres != null ? `L of ${d.calibration.tank}` : s?.ff != null ? "mV (not calibrated)" : undefined}
          progress={fuelPct} />
        <StatTile icon="battery" label="Car battery" value={fixed(s?.vb, 1)} unit="V"
          tone={bat == null ? "muted" : bat < 20 ? "bad" : bat < 45 ? "warn" : "ok"} progress={bat} />
        <StatTile icon="signal" label="Mobile signal" value={dbm ?? "—"} unit={dbm != null ? "dBm" : undefined}
          tone={sig == null ? "muted" : sig < 25 ? "bad" : sig < 50 ? "warn" : "ok"} progress={sig} />
        <button className="btn ghost block" onClick={() => openDevice(d.id)}>Settings, calibration & commands</button>
        {d.place && credit && <div className="credit">{credit}</div>}
      </div>
    </div>
  );
}
