/**
 * Widget catalogue. To add a widget: write a component that takes WidgetProps (one file in this folder)
 * and add one entry here. It then appears in "Add widget" automatically.
 */
import type { WidgetDef } from "./types";
import { FleetSummary } from "./FleetSummary";
import { VehicleWidget } from "./VehicleWidget";
import { MapWidget } from "./MapWidget";
import { VehicleList } from "./VehicleList";
import { FuelChart, SpeedChart } from "./Charts";
import { HealthWidget } from "./HealthWidget";
import { OutagesWidget } from "./OutagesWidget";
import { EventsWidget } from "./EventsWidget";

export const WIDGETS: WidgetDef[] = [
  { type: "kpi", title: "Fleet summary", icon: "board", description: "Vehicles, online, moving, fuel, approvals", w: 12, h: 3, minH: 3, hPhone: 3, component: FleetSummary },
  { type: "vehicle", title: "Vehicle", icon: "gauge", description: "Speed gauge and status of the selected vehicle", w: 6, h: 10, minW: 4, minH: 8, hPhone: 17, perDevice: true, component: VehicleWidget },
  { type: "map", title: "Live map", icon: "map", description: "Every vehicle with its plate number", w: 6, h: 10, minW: 3, minH: 5, hPhone: 9, component: MapWidget },
  { type: "fleet", title: "Vehicles", icon: "car", description: "State, fuel, last contact; approve new boxes", w: 5, h: 9, minW: 3, minH: 4, hPhone: 11, component: VehicleList },
  { type: "fuel", title: "Fuel", icon: "fuel", description: "Fuel over time (litres after calibration)", w: 7, h: 9, minW: 4, minH: 5, perDevice: true, component: FuelChart },
  { type: "speed", title: "Speed & battery", icon: "route", description: "Speed and car battery voltage", w: 7, h: 9, minW: 4, minH: 5, perDevice: true, component: SpeedChart },
  { type: "health", title: "Box health", icon: "chip", description: "GPS, network, SD, fuel input, power", w: 5, h: 9, minW: 3, minH: 6, hPhone: 12, perDevice: true, component: HealthWidget },
  { type: "outages", title: "Offline periods", icon: "offline", description: "When the vehicle was offline and why", w: 5, h: 7, minW: 3, minH: 4, perDevice: true, component: OutagesWidget },
  { type: "events", title: "Events", icon: "events", description: "Ignition, buttons, fuel jumps, faults", w: 7, h: 7, minW: 3, minH: 4, perDevice: true, component: EventsWidget },
];

export const byType = new Map(WIDGETS.map((w) => [w.type, w]));
