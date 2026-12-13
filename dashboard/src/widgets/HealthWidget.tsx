/** One row per circuit of the box, from the health block it sends with every upload. */
import { csqToDbm, type Health } from "@sentra/protocol";
import type { WidgetProps } from "./types";
import type { Live } from "../lib/api";
import { ago } from "../lib/format";
import { RESET_TEXT } from "../lib/text";
import { Chip, Empty, type Tone } from "../components/ui";
import { Icon, type IconName } from "../components/Icon";

interface Row { name: string; icon: IconName; tone: Tone; status: string; detail: string }
const WORD: Record<Tone, string> = { ok: "OK", warn: "Check", bad: "Fault", info: "Info", muted: "—", accent: "" };

const FUEL_TEXT = { ok: "OK", open: "open circuit", over: "over range", noisy: "noisy signal", obd_none: "no OBD reply" } as const;

function rows(h: Health, s: Live): Row[] {
  const dbm = csqToDbm(h.cell?.csq);
  const fuel = h.fuel?.st;
  return [
    { name: "GPS", icon: "gps",
      tone: !h.gps ? "muted" : h.gps.ok ? ((h.gps.fa ?? 0) < 10 ? "ok" : "warn") : (h.gps.ch ?? 0) > 0 ? "warn" : "bad",
      status: "", detail: !h.gps ? "—" : !h.gps.ok && !(h.gps.ch ?? 0) ? "no data from module — check wiring" : `${h.gps.sa ?? s.sa ?? 0} satellites · fix ${h.gps.fa ?? "?"} s old` },
    { name: "Mobile network", icon: "signal",
      tone: !h.cell ? "muted" : !h.cell.sim ? "bad" : !h.cell.reg ? "warn" : (dbm ?? -200) > -95 ? "ok" : "warn",
      status: "", detail: !h.cell ? "—" : !h.cell.sim ? "no SIM" : `${h.cell.reg ? "registered" : "searching"} · ${dbm ?? "?"} dBm · ${h.cell.fl ?? 0} failures` },
    { name: "WiFi", icon: "wifi", tone: h.wifi?.on ? "ok" : "muted", status: h.wifi?.on ? "" : "Off", detail: h.wifi?.on ? `connected · ${h.wifi.rssi ?? "?"} dBm` : "not used (normal)" },
    { name: "Memory card", icon: "sd",
      tone: !h.sd ? "muted" : !h.sd.ok ? "bad" : (h.sd.qd ?? 0) > 50 ? "warn" : "ok",
      status: "", detail: !h.sd ? "—" : !h.sd.ok ? "missing or failed" : `${h.sd.fmb ?? "?"} MB free · ${h.sd.qd ?? 0} batches waiting` },
    { name: "Fuel input", icon: "fuel",
      tone: !fuel ? "muted" : fuel === "ok" ? "ok" : fuel === "noisy" ? "warn" : "bad",
      status: "", detail: !fuel ? "—" : `${h.fuel?.src === "obd" ? "OBD-II" : "sender wire"} · ${FUEL_TEXT[fuel]}` },
    { name: "Car battery", icon: "battery",
      tone: h.pwr?.vb == null ? "muted" : h.pwr.vb < 11.8 ? "bad" : h.pwr.vb < 12.2 ? "warn" : "ok",
      status: "", detail: h.pwr?.vb != null ? `${h.pwr.vb.toFixed(1)} V` : "—" },
    { name: "5 V supply", icon: "power",
      tone: h.pwr?.v5 == null ? "muted" : Math.abs(h.pwr.v5 - 5) > 0.35 ? "bad" : "ok",
      status: h.pwr?.v5 == null ? "n/a" : "", detail: h.pwr?.v5 != null ? `${h.pwr.v5.toFixed(2)} V` : "measured on PCB boxes only" },
    { name: "System", icon: "chip",
      tone: !h.sys ? "muted" : ["panic", "watchdog", "brownout"].includes(h.sys.rr ?? "") || (h.sys.hp ?? 1e9) < 30_000 ? "warn" : "ok",
      status: "", detail: h.sys ? `up ${Math.round((h.sys.up ?? 0) / 60)} min · last restart: ${RESET_TEXT[h.sys.rr ?? ""] ?? h.sys.rr ?? "?"}${h.sys.led ? " · lights on" : ""}` : "—" },
  ];
}

export function HealthWidget({ selected, fleet }: WidgetProps) {
  const d = fleet.find((x) => x.id === selected);
  if (!d) return <Empty icon="chip">Select a vehicle.</Empty>;
  const s = d.live;
  if (!s?.h) return <Empty icon="chip">No health report yet{s ? ` (last data ${ago(s.at)})` : ""}.</Empty>;
  return (
    <div className="health">
      {rows(s.h, s).map((r) => (
        <div key={r.name} className={`hrow tone-${r.tone}`}>
          <span className="hrow-icon"><Icon name={r.icon} /></span>
          <b>{r.name}</b>
          <span>{r.detail}</span>
          <Chip tone={r.tone}>{r.status || WORD[r.tone]}</Chip>
        </div>
      ))}
      <div className="muted small">Reported {ago(s.at)} · firmware {s.fw ?? d.fw} · via {s.net === "wifi" ? "WiFi" : "4G"}</div>
    </div>
  );
}
