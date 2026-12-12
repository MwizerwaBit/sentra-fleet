/** Fleet state: initial load + WebSocket live updates (falls back to polling every 20 s). */
import { useEffect, useRef, useState, useCallback } from "react";
import { api, type DeviceSummary, type Live, type Calibration } from "./api";

export function litres(raw: number | undefined | null, cal: Calibration | undefined): number | null {
  if (raw == null || !cal) return null;
  if (cal.unit === "permille" && cal.points.length < 2) return (raw / 1000) * cal.tank;
  const p = [...cal.points].sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return null;
  if (raw <= p[0][0]) return p[0][1];
  if (raw >= p[p.length - 1][0]) return p[p.length - 1][1];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, la] = p[i], [b, lb] = p[i + 1];
    if (raw >= a && raw <= b) return b === a ? la : la + ((raw - a) / (b - a)) * (lb - la);
  }
  return null;
}

export type Freshness = "live" | "recent" | "stale" | "never";
export function freshness(at: number | undefined): Freshness {
  if (!at) return "never";
  const age = (Date.now() - at) / 1000;
  return age < 180 ? "live" : age < 3600 ? "recent" : "stale";
}

export function useFleet() {
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const reload = useCallback(async () => {
    try { setDevices(await api.devices()); setError(null); }
    catch (e) { setError((e as Error).message); }
  }, []);

  useEffect(() => {
    reload();
    let poll: number | undefined;
    let retry: number | undefined;
    let closed = false;

    const applyLive = (s: Live) => setDevices((ds) => ds.map((d) =>
      d.id === s.dev ? { ...d, lastSeen: new Date(s.at).toISOString(), live: { ...s, litres: litres(s.ff ?? s.fr, d.calibration) } } : d));

    const open = () => {
      const url = api.liveSocketUrl();
      if (!url) return;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      ws.onopen = () => { setConnected(true); window.clearInterval(poll); poll = undefined; };
      ws.onmessage = (m) => {
        if (m.data === "pong") return;
        try { const msg = JSON.parse(m.data); if (msg.type === "summary") applyLive(msg.data); } catch { /* ignore */ }
      };
      ws.onclose = () => {
        setConnected(false);
        if (closed) return;
        if (!poll) poll = window.setInterval(reload, 20_000);
        retry = window.setTimeout(open, 15_000);
      };
    };
    open();
    const ping = window.setInterval(() => wsRef.current?.readyState === 1 && wsRef.current.send("ping"), 30_000);
    return () => { closed = true; wsRef.current?.close(); window.clearInterval(poll); window.clearTimeout(retry); window.clearInterval(ping); };
  }, [reload]);

  return { devices, error, connected, reload };
}
