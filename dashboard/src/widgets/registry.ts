/**
 * Widget catalogue. To add a widget: write a component that takes WidgetProps, add one entry here.
 * It then appears in "Add widget" automatically.
 */
import type { WidgetDef } from "./types";
import { MapWidget } from "./MapWidget";
import { FleetListWidget, KpiWidget } from "./fleetWidgets";
import { EventsWidget, FuelChartWidget, HealthWidget, OutagesWidget, SpeedChartWidget } from "./deviceWidgets";

export const WIDGETS: WidgetDef[] = [
  { type: "kpi", title: "Fleet summary", description: "Counts: vehicles, online, moving, fuel, approvals", w: 12, h: 3, minH: 3, component: KpiWidget },
  { type: "map", title: "Live map", description: "Every vehicle's last position", w: 7, h: 9, minW: 3, minH: 4, component: MapWidget },
  { type: "fleet", title: "Vehicles", description: "List with state, speed, fuel; approve new boxes", w: 5, h: 9, minW: 4, minH: 3, component: FleetListWidget },
  { type: "fuel", title: "Fuel", description: "Fuel level over time (litres after calibration)", w: 6, h: 7, minW: 4, minH: 4, perDevice: true, component: FuelChartWidget },
  { type: "speed", title: "Speed & battery", description: "Speed and car battery voltage", w: 6, h: 7, minW: 4, minH: 4, perDevice: true, component: SpeedChartWidget },
  { type: "health", title: "Box health", description: "GPS, cellular, SD, fuel sender, power per circuit", w: 5, h: 8, minW: 3, minH: 5, perDevice: true, component: HealthWidget },
  { type: "outages", title: "Offline periods", description: "When the vehicle was offline, why, and whether data was saved", w: 5, h: 8, minW: 3, minH: 4, perDevice: true, component: OutagesWidget },
  { type: "events", title: "Events", description: "Ignition, buttons, fuel jumps, faults", w: 7, h: 8, minW: 3, minH: 3, perDevice: true, component: EventsWidget },
];

export const byType = new Map(WIDGETS.map((w) => [w.type, w]));
