import type { WidgetProps } from "./types";
import { freshness } from "../lib/fleet";
import { StatTile } from "../components/ui";

export function FleetSummary({ fleet }: WidgetProps) {
  const approved = fleet.filter((d) => d.status === "approved");
  const online = approved.filter((d) => freshness(d.live?.at) === "live").length;
  const moving = approved.filter((d) => d.live?.ig && (d.live.sp ?? 0) > 3 && freshness(d.live.at) !== "stale").length;
  const silent = approved.filter((d) => freshness(d.live?.at) === "stale").length;
  const pending = fleet.filter((d) => d.status === "pending").length;
  const litres = approved.reduce((t, d) => t + (d.live?.litres ?? 0), 0);
  return (
    <div className="kpis">
      <StatTile icon="car" label="Vehicles" value={approved.length} tone="accent" />
      <StatTile icon="signal" label="Online now" value={online} unit={`/ ${approved.length}`} tone="ok" />
      <StatTile icon="route" label="Moving" value={moving} tone="info" />
      <StatTile icon="fuel" label="Fuel in tanks" value={litres.toFixed(0)} unit="L" tone="accent" />
      <StatTile icon="offline" label="No contact" value={silent} tone={silent ? "bad" : "muted"} />
      <StatTile icon="key" label="Waiting approval" value={pending} tone={pending ? "warn" : "muted"} />
    </div>
  );
}
