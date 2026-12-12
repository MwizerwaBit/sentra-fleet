import { useState } from "react";
import type { DeviceConfig } from "@sentra/protocol";
import { api, can, type DeviceDetail, type Me } from "../../lib/api";
import { Panel } from "../../components/ui";
import { Icon } from "../../components/Icon";
import { useToast } from "../../components/Toasts";
import { SECTIONS, type Field, type Path } from "./settingsFields";

export function SettingsTab({ d, me, onSaved }: { d: DeviceDetail; me: Me; onSaved: (c: DeviceConfig) => void }) {
  const toast = useToast();
  const [cfg, setCfg] = useState<DeviceConfig>(d.config);
  const [saving, setSaving] = useState(false);
  const editable = can(me.role, "configure");
  const dirty = JSON.stringify(cfg) !== JSON.stringify(d.config);
  const get = ([a, b]: Path) => (cfg[a] as Record<string, unknown> | undefined)?.[b];
  const set = ([a, b]: Path, v: unknown) => setCfg({ ...cfg, [a]: { ...(cfg[a] as object), [b]: v } });
  const known = cfg.net.known;
  const setKnown = (k: typeof known) => setCfg({ ...cfg, net: { ...cfg.net, known: k } });

  const save = async () => {
    setSaving(true);
    try {
      const { cfgv: _v, ...patch } = cfg;
      const saved = await api.saveConfig(d.id, patch);
      onSaved(saved);
      setCfg(saved);
      toast(`Settings v${saved.cfgv} saved. The box applies them on its next upload.`);
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setSaving(false);
    }
  };

  const input = (f: Field) => f.options ? (
    <select value={String(get(f.p))} onChange={(e) => set(f.p, f.p[1] === "range" ? Number(e.target.value) : e.target.value)}>
      {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  ) : (
    <input type={f.type ?? "text"} inputMode={f.type === "number" ? "numeric" : undefined} value={String(get(f.p) ?? "")}
      onChange={(e) => set(f.p, f.type === "number" ? Number(e.target.value) : e.target.value)} />
  );

  return (
    <Panel title="Remote settings" icon="settings">
      <p className="help">
        {editable ? "Saved settings get a new version number" : "Only administrators can change settings"} (now v{d.config.cfgv}).
        The box downloads them on its next upload and confirms with the event "New settings applied".
      </p>
      {SECTIONS.map((s) => {
        const body = (
          <div className="fields">
            {s.fields.map((f) => (
              <label key={f.p.join(".")} className="field">{f.label}{f.unit ? ` (${f.unit})` : ""}{input(f)}{f.hint && <small>{f.hint}</small>}</label>
            ))}
          </div>
        );
        return s.advanced ? (
          <details key={s.title}><summary className="muted" style={{ cursor: "pointer", padding: "6px 0" }}>Advanced settings</summary>
            <fieldset disabled={!editable}>{body}</fieldset></details>
        ) : (
          <fieldset key={s.title} disabled={!editable}><legend>{s.title}</legend>{body}</fieldset>
        );
      })}
      <fieldset disabled={!editable}>
        <legend>Known WiFi networks</legend>
        <p className="help">Used automatically when 4G fails. Up to 5.</p>
        {known.map((k, i) => (
          <div className="form-row" key={i}>
            <label className="field">Network name<input value={k.ssid} onChange={(e) => setKnown(known.map((x, j) => (j === i ? { ...x, ssid: e.target.value } : x)))} /></label>
            <label className="field">Password<input type="password" value={k.pass} onChange={(e) => setKnown(known.map((x, j) => (j === i ? { ...x, pass: e.target.value } : x)))} /></label>
            <button type="button" className="icon-btn" aria-label={`Remove network ${k.ssid || i + 1}`} onClick={() => setKnown(known.filter((_, j) => j !== i))}><Icon name="close" /></button>
          </div>
        ))}
        {known.length < 5 && <div><button type="button" className="btn sm ghost" onClick={() => setKnown([...known, { ssid: "", pass: "" }])}><Icon name="plus" size={15} />Add network</button></div>}
      </fieldset>
      {editable && (
        <div className="form-actions">
          <button className="btn ghost" disabled={!dirty || saving} onClick={() => setCfg(d.config)}>Undo changes</button>
          <button className="btn" disabled={!dirty || saving} onClick={save}>{saving ? "Saving…" : "Save settings"}</button>
        </div>
      )}
    </Panel>
  );
}
