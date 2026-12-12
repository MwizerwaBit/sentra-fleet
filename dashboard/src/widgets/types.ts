import type { ComponentType } from "react";
import type { DeviceSummary, Me } from "../lib/api";

export interface WidgetProps {
  fleet: DeviceSummary[];
  selected: string | null;
  select: (id: string) => void;
  me: Me;
  /** Open the device page (settings, calibration, commands). */
  openDevice: (id: string) => void;
}

export interface WidgetDef {
  type: string;
  title: string;
  description: string;
  w: number; h: number; minW?: number; minH?: number;
  /** Shows data for the selected vehicle. */
  perDevice?: boolean;
  component: ComponentType<WidgetProps>;
}
