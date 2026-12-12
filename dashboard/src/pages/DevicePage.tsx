/** One vehicle: name, remote settings, fuel calibration, commands, access. */
import { useEffect, useState } from "react";
import type { DeviceConfig } from "@sentra/protocol";
import { api, can, type Calibration, type DeviceDetail, type DeviceSummary, type Me } from "../lib/api";
import { litres } from "../lib/fleet";
import { ago } from "../widgets/fleetWidgets";

type Tab = "settings" | "calibration" | "commands" | "access";

export function DevicePage({ id, me, live, onBack }: { id: string; me: Me; live?: DeviceSummary; onBack: () => void }) {
  const [d, setD] = useState<DeviceDetail | null>(null);
  const [tab, setTab] = useState<Tab>("calibration");
  const [msg, setMsg] = useState<string | null>(null);
  const reload = () => api.device(id).then(setD).catch((e) => setMsg(e.message));
  useEffect(() => { reload(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const flash = (m: string) => { setMsg(m); window.setTimeout(() => setMsg(null), 5000); };
  if (!d) return <div className="page"><button className="btn ghost" onClick={onBack}>← Back</button><p>{msg ?? "Loading…"}</p></div>;

  return (
    <div className="page">
      <div className="pagehead">
        <button className="btn ghost" onClick={onBack}>← Board</button>
        <NameEditor d={d} me={me} onSaved={(n) => { setD({ ...d, name: n }); flash("Name saved."); }} />
        <span className="sub">{d.id} · fw {d.fw} · hw {d.hw} · <span className={`tag ${d.status}`}>{d.status}</span> · seen {ago(live?.live?.at ?? d.lastSeen)}</span>
      </div>
      <div className="tabs">
        {(["calibration", "settings", "commands", "access"] as Tab[]).map((t) => <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
      </div>
      {msg && <div className="note">{msg}</div>}
      {tab === "calibration" && <CalibrationTab d={d} me={me} live={live} onSaved={(c) => { setD({ ...d, calibration: c }); flash("Calibration saved. Litres update immediately — no firmware change."); }} />}
      {tab === "settings" && <SettingsTab d={d} me={me} onSaved={(c) => { setD({ ...d, config: c }); flash(`Settings v${c.cfgv} saved. The box applies them on its next upload.`); }} onError={flash} />}
      {tab === "commands" && <CommandsTab d={d} me={me} flash={flash} />}
      {tab === "access" && <AccessTab d={d} me={me} flash={flash} reload={reload} />}
    </div>
  );
}

function NameEditor({ d, me, onSaved }: { d: DeviceDetail; me: Me; onSaved: (n: string) => void }) {
  const [name, setName] = useState(d.name);
  const editable = can(me.role, "command");
  return (
    <form className="namebox" onSubmit={(e) => { e.preventDefault(); api.rename(d.id, name).then(() => onSaved(name)); }}>
      <input value={name} placeholder="Name this vehicle (e.g. RAD 123 A — Prado)" disabled={!editable} onChange={(e) => setName(e.target.value)} />
      {editable && name !== d.name && <button className="btn sm">Save</button>}
    </form>
  );
}

// ------------------------------------------------------------------------------ calibration
function CalibrationTab({ d, me, live, onSaved }: { d: DeviceDetail; me: Me; live?: DeviceSummary; onSaved: (c: Calibration) => void }) {
  const [cal, setCal] = useState<Calibration>(d.calibration);
  const [litresIn, setLitresIn] = useState("");
  const editable = can(me.role, "calibrate");
  const raw = live?.live?.ff ?? live?.live?.fr;
  const unit = cal.unit === "mv" ? "mV" : "‰";
  const pts = [...cal.points].sort((a, b) => a[0] - b[0]);
  const setPts = (p: [number, number][]) => setCal({ ...cal, points: p });

  return (
    <div className="card">
      <p className="help">
        Fill the tank in steps (e.g. empty, ¼, ½, ¾, full). Park on flat ground with the engine off, wait 10 s,
        then type the litres in the tank and press <b>Add current reading</b>. Two points are enough to start; 5 or more is better.
      </p>
      <div className="row">
        <label>Tank size (L)<input type="number" value={cal.tank} disabled={!editable} onChange={(e) => setCal({ ...cal, tank: Number(e.target.value) })} /></label>
        <label>Reading type
          <select value={cal.unit} disabled={!editable} onChange={(e) => setCal({ ...cal, unit: e.target.value as Calibration["unit"] })}>
            <option value="mv">Analog sender (mV)</option><option value="permille">OBD-II (per-mille)</option>
          </select>
        </label>
        <div className="live">Now: <b>{raw != null ? `${Math.round(raw)} ${unit}` : "—"}</b>{raw != null && <> → <b>{litres(raw, cal)?.toFixed(1) ?? "?"} L</b></>}</div>
      </div>
      {editable && (
        <div className="row">
          <label>Litres in tank now<input type="number" step="0.1" value={litresIn} onChange={(e) => setLitresIn(e.target.value)} /></label>
          <button className="btn" disabled={raw == null || litresIn === ""} onClick={() => { setPts([...cal.points, [Math.round(raw!), Number(litresIn)]]); setLitresIn(""); }}>Add current reading</button>
        </div>
      )}
      <table className="tbl small">
        <thead><tr><th>Reading ({unit})</th><th>Litres</th><th /></tr></thead>
        <tbody>
          {pts.map((p, i) => (
            <tr key={i}>
              <td><input type="number" value={p[0]} disabled={!editable} onChange={(e) => setPts(pts.map((q, j) => (j === i ? [Number(e.target.value), q[1]] : q)))} /></td>
              <td><input type="number" value={p[1]} disabled={!editable} onChange={(e) => setPts(pts.map((q, j) => (j === i ? [q[0], Number(e.target.value)] : q)))} /></td>
              <td>{editable && <button className="ib" onClick={() => setPts(pts.filter((_, j) => j !== i))}>✕</button>}</td>
            </tr>
          ))}
          {!pts.length && <tr><td colSpan={3} className="empty">No points yet — charts show mV until you add 2.</td></tr>}
        </tbody>
      </table>
      {editable && <button className="btn" onClick={() => api.saveCalibration(d.id, cal).then(() => onSaved(cal))}>Save calibration</button>}
    </div>
  );
}

// ------------------------------------------------------------------------------ settings
type Path = [keyof DeviceConfig, string];
interface Field { p: Path; label: string; hint?: string; type?: "number" | "text" | "password"; options?: [string, string][] }
const SECTIONS: { title: string; fields: Field[] }[] = [
  { title: "Network", fields: [
    { p: ["net", "prefer"], label: "Preferred link", options: [["cell", "4G (default)"], ["wifi", "WiFi first"]] },
    { p: ["net", "apn"], label: "APN", hint: "MTN Rwanda: internet · Airtel: internet" },
    { p: ["net", "setup_ssid"], label: "Setup hotspot name", hint: "Box looks for it 2 min after power-on or WiFi button" },
    { p: ["net", "setup_pass"], label: "Setup hotspot password", type: "password" },
    { p: ["net", "setup_window_s"], label: "Setup search time (s)", type: "number" },
  ] },
  { title: "Reporting", fields: [
    { p: ["rate", "drive_s"], label: "Record every … s while driving", type: "number" },
    { p: ["rate", "stop_s"], label: "Record every … s while stopped", type: "number" },
    { p: ["rate", "batch_s"], label: "Upload every … s", type: "number" },
    { p: ["rate", "sleep_after_s"], label: "Sleep … s after ignition off", type: "number" },
    { p: ["rate", "heartbeat_s"], label: "Heartbeat while parked (s)", type: "number" },
  ] },
  { title: "Fuel input", fields: [
    { p: ["fuel", "src"], label: "Source", options: [["adc", "Analog sender wire"], ["obd", "OBD-II (CAN)"]] },
    { p: ["fuel", "range"], label: "Input range (PCB only)", hint: "Prototype board has a fixed divider", options: [["0", "0 – 10 V (low-voltage senders)"], ["1", "0 – 20 V (12 V cars)"], ["2", "0 – 43 V (24 V trucks)"], ["3", "0 – 50 V (max)"]] },
    { p: ["fuel", "r1"], label: "Divider R1 (Ω)", type: "number" },
    { p: ["fuel", "r2"], label: "Divider R2 (Ω)", type: "number" },
    { p: ["fuel", "stop_win_s"], label: "Stopped: median window (s)", type: "number" },
    { p: ["fuel", "drive_tau_s"], label: "Driving: smoothing (s)", type: "number" },
    { p: ["fuel", "jump_mv"], label: "Refuel/theft alert above (mV)", type: "number" },
  ] },
  { title: "LEDs", fields: [{ p: ["led", "on_min"], label: "LEDs stay on for (min)", type: "number" }] },
];

function SettingsTab({ d, me, onSaved, onError }: { d: DeviceDetail; me: Me; onSaved: (c: DeviceConfig) => void; onError: (m: string) => void }) {
  const [cfg, setCfg] = useState<DeviceConfig>(d.config);
  const editable = can(me.role, "configure");
  const get = ([a, b]: Path) => (cfg[a] as Record<string, unknown>)[b];
  const set = ([a, b]: Path, v: unknown) => setCfg({ ...cfg, [a]: { ...(cfg[a] as object), [b]: v } });
  const known = cfg.net.known;

  return (
    <div className="card">
      {!editable && <p className="help">Only admins can change settings.</p>}
      <p className="help">Saved settings get a new version (now v{d.config.cfgv}). The box downloads them on its next upload and confirms with a “New settings applied” event.</p>
      {SECTIONS.map((s) => (
        <fieldset key={s.title} disabled={!editable}>
          <legend>{s.title}</legend>
          <div className="fields">
            {s.fields.map((f) => (
              <label key={f.p.join(".")}>{f.label}
                {f.options ? (
                  <select value={String(get(f.p))} onChange={(e) => set(f.p, f.p[1] === "range" ? Number(e.target.value) : e.target.value)}>
                    {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                ) : (
                  <input type={f.type ?? "text"} value={String(get(f.p) ?? "")} onChange={(e) => set(f.p, f.type === "number" ? Number(e.target.value) : e.target.value)} />
                )}
                {f.hint && <small>{f.hint}</small>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <fieldset disabled={!editable}>
        <legend>Known WiFi networks (used when 4G fails, max 5)</legend>
        {known.map((k, i) => (
          <div className="row" key={i}>
            <input placeholder="SSID" value={k.ssid} onChange={(e) => setCfg({ ...cfg, net: { ...cfg.net, known: known.map((x, j) => (j === i ? { ...x, ssid: e.target.value } : x)) } })} />
            <input placeholder="Password" type="password" value={k.pass} onChange={(e) => setCfg({ ...cfg, net: { ...cfg.net, known: known.map((x, j) => (j === i ? { ...x, pass: e.target.value } : x)) } })} />
            <button type="button" className="ib" onClick={() => setCfg({ ...cfg, net: { ...cfg.net, known: known.filter((_, j) => j !== i) } })}>✕</button>
          </div>
        ))}
        {known.length < 5 && <button type="button" className="btn sm ghost" onClick={() => setCfg({ ...cfg, net: { ...cfg.net, known: [...known, { ssid: "", pass: "" }] } })}>+ Add network</button>}
      </fieldset>
      {editable && <button className="btn" onClick={() => { const { cfgv: _v, ...patch } = cfg; api.saveConfig(d.id, patch).then(onSaved).catch((e) => onError(e.message)); }}>Save settings</button>}
    </div>
  );
}

// ------------------------------------------------------------------------------ commands
const COMMANDS: [string, string, string][] = [
  ["leds_on", "Turn LEDs on", "For installers: LEDs show status for the set minutes."],
  ["leds_off", "Turn LEDs off", "Saves power."],
  ["wifi_window", "Open WiFi setup window", "Box looks for the setup hotspot for 2 minutes."],
  ["flush_queue", "Send stored data now", "Uploads everything waiting on the SD card."],
  ["reboot", "Restart box", "Data on the SD card is kept."],
];
function CommandsTab({ d, me, flash }: { d: DeviceDetail; me: Me; flash: (m: string) => void }) {
  if (!can(me.role, "command")) return <div className="card"><p className="help">Your role cannot send commands.</p></div>;
  return (
    <div className="card cmds">
      <p className="help">Commands wait in the cloud and reach the box on its next upload (while driving: within a minute; parked: at the next heartbeat).</p>
      {COMMANDS.map(([k, t, h]) => (
        <div className="row" key={k}>
          <button className="btn" onClick={() => (k !== "reboot" || confirm("Restart the box?")) && api.command(d.id, k).then((r) => flash(`Queued (${r.id}). ${r.note}`)).catch((e) => flash(e.message))}>{t}</button>
          <span className="help">{h}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------------------ access
function AccessTab({ d, me, flash, reload }: { d: DeviceDetail; me: Me; flash: (m: string) => void; reload: () => void }) {
  if (!can(me.role, "approve")) return <div className="card"><p className="help">Only admins manage box access.</p></div>;
  const act = (f: () => Promise<unknown>, m: string) => f().then(() => { flash(m); reload(); }).catch((e) => flash(e.message));
  return (
    <div className="card cmds">
      <p className="help">Status: <b>{d.status}</b> · token issued: <b>{d.hasToken ? "yes" : "no"}</b>. Only a hash of the token is stored.</p>
      {d.status !== "approved" && <div className="row"><button className="btn" onClick={() => act(() => api.approve(d.id), "Approved.")}>Approve box</button><span className="help">Box receives its token at its next register attempt.</span></div>}
      <div className="row"><button className="btn ghost" onClick={() => confirm("Revoke token? The box will register again and get a new one.") && act(() => api.revoke(d.id), "Token revoked.")}>Revoke token</button><span className="help">Use if a box or SIM is stolen, then reject.</span></div>
      {d.status !== "rejected" && <div className="row"><button className="btn danger" onClick={() => confirm("Reject this box? It will stop sending data.") && act(() => api.reject(d.id), "Rejected.")}>Reject box</button></div>}
    </div>
  );
}
