import type { ComponentType } from "react";
import type { DeviceSummary, Me } from "../lib/api";
import type { IconName } from "../components/Icon";

export interface WidgetProps {
  fleet: DeviceSummary[];
  selected: string | null;
  select: (id: string) => void;
  me: Me;
  /** Open the vehicle page (settings, calibration, commands). */
  openDevice: (id: string) => void;
  /** Load the fleet list again now (after approve, rename, …) instead of at the next refresh. */
  reload: () => void;
  /** A moment picked on a chart or on the route trail; the other widgets show the same moment. */
  focus: Focus | null;
  setFocus: (f: Focus | null) => void;
}

export interface Focus { dev: string; ts: string; from: "map" | "chart" }

export interface WidgetDef {
  type: string;
  title: string;
  description: string;
  icon: IconName;
  w: number; h: number; minW?: number; minH?: number;
  /** Height on phones (one column), where content stacks and needs more rows. Default: h. */
  hPhone?: number;
  /** Shows data for the selected vehicle (its plate is shown in the widget title). */
  perDevice?: boolean;
  component: ComponentType<WidgetProps>;
}
