/** One vehicle: plate and name, then tabs for calibration, settings, commands and access. */
import { useEffect, useState } from "react";
import { api, can, type DeviceDetail, type DeviceSummary, type Me } from "../../lib/api";
import { ago } from "../../lib/format";
import { vehicleState } from "../../lib/text";
import { Chip, Empty, PlateTag } from "../../components/ui";
import { Icon, type IconName } from "../../components/Icon";
import { useToast } from "../../components/Toasts";
import { CalibrationTab } from "./CalibrationTab";
import { SettingsTab } from "./SettingsTab";
import { AccessTab, CommandsTab } from "./ControlTabs";

type Tab = "calibration" | "settings" | "commands" | "access";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "calibration", label: "Calibration", icon: "fuel" },
  { id: "settings", label: "Settings", icon: "settings" },
  { id: "commands", label: "Commands", icon: "key" },
  { id: "access", label: "Access", icon: "users" },
];

export function DevicePage({ id, me, live, onBack }: { id: string; me: Me; live?: DeviceSummary; onBack: () => void }) {
  const [d, setD] = useState<DeviceDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("calibration");
  const reload = () => api.device(id).then(setD).catch((e) => setError(e.message));
  useEffect(() => { reload(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d) return <div className="page">{error ? <Empty icon="alert">{error}</Empty> : <Empty icon="car">Loading vehicle…</Empty>}</div>;
  const state = vehicleState(live?.live);

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn ghost sm" onClick={onBack}><Icon name="back" size={16} />Board</button>
        <PlateTag plate={d.plate} fallback="No plate" size="lg" />
        <h1>{d.name || "Unnamed vehicle"}</h1>
        <Chip tone={state.tone}>{state.label}</Chip>
      </div>
      <div className="meta-line">
        <span>Box {d.id}</span><span>Firmware {d.fw}</span><span>Hardware {d.hw}</span><span>Last contact {ago(live?.live?.at ?? d.lastSeen)}</span>
      </div>
      <LabelsEditor d={d} me={me} onSaved={(l) => setD({ ...d, ...l })} />
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "on" : ""} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} size={16} />{t.label}
          </button>
        ))}
      </div>
      {tab === "calibration" && <CalibrationTab d={d} me={me} live={live} onSaved={(c) => setD({ ...d, calibration: c })} />}
      {tab === "settings" && <SettingsTab d={d} me={me} onSaved={(c) => setD({ ...d, config: c })} />}
      {tab === "commands" && <CommandsTab d={d} me={me} />}
      {tab === "access" && <AccessTab d={d} me={me} reload={reload} />}
    </div>
  );
}

/** Plate number (the vehicle's tag on the map) and a name/model. */
function LabelsEditor({ d, me, onSaved }: { d: DeviceDetail; me: Me; onSaved: (l: { plate: string; name: string }) => void }) {
  const toast = useToast();
  const [plate, setPlate] = useState(d.plate);
  const [name, setName] = useState(d.name);
  if (!can(me.role, "command")) return null;
  const dirty = plate !== d.plate || name !== d.name;
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    api.updateDevice(d.id, { plate, name })
      .then(() => api.device(d.id))
      .then((fresh) => { setPlate(fresh.plate); setName(fresh.name); onSaved({ plate: fresh.plate, name: fresh.name }); toast("Vehicle details saved."); })
      .catch((err) => toast(err.message, "bad"));
  };
  return (
    <form className="form-row" onSubmit={save}>
      <label className="field">Plate number<input value={plate} placeholder="RAD 123 A" maxLength={16} autoCapitalize="characters" onChange={(e) => setPlate(e.target.value)} /></label>
      <label className="field" style={{ flex: 1, minWidth: 200 }}>Name or model<input value={name} placeholder="Prado TX-L" maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
      <button className="btn" disabled={!dirty}>Save</button>
    </form>
  );
}
