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
}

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
