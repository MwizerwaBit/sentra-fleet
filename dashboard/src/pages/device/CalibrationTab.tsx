import { useState } from "react";
import { api, can, type Calibration, type DeviceDetail, type DeviceSummary, type Me } from "../../lib/api";
import { litres } from "../../lib/fleet";
import { Empty, Panel } from "../../components/ui";
import { Icon } from "../../components/Icon";
import { useToast } from "../../components/Toasts";

export function CalibrationTab({ d, me, live, onSaved }: { d: DeviceDetail; me: Me; live?: DeviceSummary; onSaved: (c: Calibration) => void }) {
  const toast = useToast();
  const [cal, setCal] = useState<Calibration>(d.calibration);
  const [litresIn, setLitresIn] = useState("");
  const editable = can(me.role, "calibrate");
  const raw = live?.live?.ff ?? live?.live?.fr;
  const unit = cal.unit === "mv" ? "mV" : "‰";
  const pts = [...cal.points].sort((a, b) => a[0] - b[0]);
  const setPts = (p: [number, number][]) => setCal({ ...cal, points: p });
  const dirty = JSON.stringify(cal) !== JSON.stringify(d.calibration);

  const save = () => api.saveCalibration(d.id, cal)
    .then(() => { onSaved(cal); toast("Calibration saved. Litres update immediately — no visit to the box needed."); })
    .catch((e) => toast(e.message, "bad"));

  return (
    <Panel title="Fuel calibration" icon="fuel">
      <ol className="help" style={{ margin: 0, paddingLeft: 18 }}>
        <li>Park on level ground, engine off, wait 10 seconds.</li>
        <li>Type the litres now in the tank and press <b>Add current reading</b>.</li>
        <li>Repeat after adding fuel (for example empty, ¼, ½, ¾, full). Two points work; five or more is better.</li>
      </ol>
      <div className="form-row">
        <label className="field">Tank size (L)<input type="number" value={cal.tank} disabled={!editable} onChange={(e) => setCal({ ...cal, tank: Number(e.target.value) })} /></label>
        <label className="field">Reading type
          <select value={cal.unit} disabled={!editable} onChange={(e) => setCal({ ...cal, unit: e.target.value as Calibration["unit"] })}>
            <option value="mv">Fuel sender wire (mV)</option><option value="permille">OBD-II (‰)</option>
          </select>
        </label>
        <div className="live-box" aria-live="polite">Now: <b>{raw != null ? `${Math.round(raw)} ${unit}` : "—"}</b>
          {raw != null && <>→ <b>{litres(raw, cal)?.toFixed(1) ?? "?"} L</b></>}</div>
      </div>
      {editable && (
        <div className="form-row">
          <label className="field">Litres in tank now<input type="number" step="0.1" inputMode="decimal" value={litresIn} onChange={(e) => setLitresIn(e.target.value)} /></label>
          <button className="btn" disabled={raw == null || litresIn === ""} onClick={() => { setPts([...cal.points, [Math.round(raw!), Number(litresIn)]]); setLitresIn(""); }}>
            <Icon name="plus" size={16} />Add current reading
          </button>
        </div>
      )}
      {!pts.length ? <Empty icon="fuel">No points yet — charts show the raw reading until you add two.</Empty> : (
        <table className="table">
          <thead><tr><th>Reading ({unit})</th><th>Litres</th><th aria-label="Remove" /></tr></thead>
          <tbody>
            {pts.map((p, i) => (
              <tr key={i}>
                <td><input type="number" aria-label="Reading" value={p[0]} disabled={!editable} onChange={(e) => setPts(pts.map((q, j) => (j === i ? [Number(e.target.value), q[1]] : q)))} /></td>
                <td><input type="number" aria-label="Litres" value={p[1]} disabled={!editable} onChange={(e) => setPts(pts.map((q, j) => (j === i ? [q[0], Number(e.target.value)] : q)))} /></td>
                <td>{editable && <button className="icon-btn" aria-label="Remove point" onClick={() => setPts(pts.filter((_, j) => j !== i))}><Icon name="close" size={16} /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editable && (
        <div className="form-actions">
          <button className="btn ghost" disabled={!dirty} onClick={() => setCal(d.calibration)}>Undo changes</button>
          <button className="btn" disabled={!dirty} onClick={save}>Save calibration</button>
        </div>
      )}
    </Panel>
  );
}
