/** Data hooks shared by per-vehicle widgets. They refetch when the vehicle reports new data. */
import { useEffect, useState } from "react";
import { api, type DeviceSummary, type EventRow, type HistoryRow, type Outage, type TrackPoint } from "../lib/api";

export const RANGES = { "1h": 3600, "6h": 6 * 3600, "24h": 86400, "7d": 7 * 86400 } as const;
export type RangeKey = keyof typeof RANGES;
export const RANGE_KEYS = Object.keys(RANGES) as RangeKey[];

/**
 * Changes when the selected vehicle sends something new (at most every `everyMs`), so charts, route
 * and events stay in step with the live tiles (the box uploads every 30 s moving, 2 min stopped).
 */
export function useTick(fleet: DeviceSummary[], dev: string | null, everyMs = 30_000) {
  const at = fleet.find((d) => d.id === dev)?.live?.at ?? 0;
  return Math.floor(at / everyMs);
}

function useFetch<T>(dev: string | null, load: (dev: string) => Promise<T>, empty: T, deps: unknown[]) {
  const [data, setData] = useState<T>(empty);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!dev) return;
    let stop = false;
    load(dev).then((d) => { if (!stop) { setData(d); setError(null); } }).catch((e) => !stop && setError(e.message));
    return () => { stop = true; };
  }, [dev, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error };
}

export const useHistory = (dev: string | null, range: RangeKey, tick: number) =>
  useFetch<HistoryRow[]>(dev, (d) => api.history(d, new Date(Date.now() - RANGES[range] * 1000)).then((r) => r.rows), [], [range, tick]);

export const useOutages = (dev: string | null, seconds: number, tick: number) =>
  useFetch<Outage[]>(dev, (d) => api.outages(d, new Date(Date.now() - seconds * 1000)), [], [seconds, tick]);

/** Route trail; seconds = 0 turns it off. */
export const useTrack = (dev: string | null, seconds: number, tick: number) =>
  useFetch<TrackPoint[]>(seconds ? dev : null, (d) => api.track(d, new Date(Date.now() - seconds * 1000)), [], [seconds, tick]);

export const useEvents = (dev: string | null, seconds: number, tick: number) =>
  useFetch<EventRow[]>(dev, (d) => api.events(d, new Date(Date.now() - seconds * 1000)), [], [seconds, tick]);
