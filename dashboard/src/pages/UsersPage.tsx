import { useEffect, useState } from "react";
import { api, type DeviceSummary, type Me, type Role, type UserRow } from "../lib/api";
import { Chip, Panel, PlateTag } from "../components/ui";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toasts";

const ROLES: Role[] = ["admin", "operator", "viewer"];
const ROLE_HELP: Record<Role, string> = {
  admin: "Everything: settings, approvals, users",
  operator: "See all vehicles, send commands, calibrate, edit plates",
  viewer: "See only the vehicles ticked below",
};

export function UsersPage({ me, fleet }: { me: Me; fleet: DeviceSummary[] }) {
  const toast = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [form, setForm] = useState({ email: "", name: "", role: "viewer" as Role, password: "", devices: [] as string[] });
  const [pwFor, setPwFor] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const load = () => api.users().then(setUsers).catch((e) => toast(e.message, "bad"));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const patch = (u: UserRow, p: Partial<UserRow> & { password?: string }, done = "Saved.") =>
    api.updateUser(u.id, p).then(() => { toast(done); load(); }).catch((e) => toast(e.message, "bad"));

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    api.createUser(form)
      .then(() => { toast(`User ${form.email} created.`); setForm({ ...form, email: "", name: "", password: "", devices: [] }); load(); })
      .catch((er) => toast(er.message, "bad"));
  };

  return (
    <div className="page">
      <Panel title="Users" icon="users">
        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead><tr><th>User</th><th>Role</th><th>Vehicles</th><th>Status</th><th aria-label="Actions" /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.name || u.email}</b><div className="muted small">{u.email}</div></td>
                  <td>
                    <select aria-label={`Role of ${u.email}`} value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value as Role }, "Role changed.")}>
                      {ROLES.map((r) => <option key={r}>{r}</option>)}
                    </select>
                  </td>
                  <td>{u.role === "viewer" ? <DevicePicker fleet={fleet} value={u.devices} onChange={(devices) => patch(u, { devices }, "Vehicles updated.")} /> : <span className="muted">All</span>}</td>
                  <td>
                    <label className="wrow small"><input type="checkbox" checked={u.active} disabled={u.id === me.id} onChange={(e) => patch(u, { active: e.target.checked }, e.target.checked ? "User enabled." : "User disabled.")} />
                      <Chip tone={u.active ? "ok" : "muted"}>{u.active ? "Active" : "Disabled"}</Chip></label>
                  </td>
                  <td className="nowrap">
                    {pwFor === u.id ? (
                      <form className="wrow" onSubmit={(e) => { e.preventDefault(); patch(u, { password: pw }, "Password changed.").then(() => { setPwFor(null); setPw(""); }); }}>
                        <input type="password" aria-label="New password" placeholder="New password (10+)" minLength={10} required value={pw} onChange={(e) => setPw(e.target.value)} />
                        <button className="btn sm">Set</button>
                        <button type="button" className="icon-btn" aria-label="Cancel" onClick={() => setPwFor(null)}><Icon name="close" size={16} /></button>
                      </form>
                    ) : <button className="btn sm ghost" onClick={() => { setPwFor(u.id); setPw(""); }}>Set password</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="Add a user" icon="plus">
        <form className="page" style={{ gap: 14 }} onSubmit={create}>
          <div className="fields">
            <label className="field">Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label className="field">Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="field">Role
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
              <small>{ROLE_HELP[form.role]}</small>
            </label>
            <label className="field">First password<input type="password" minLength={10} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><small>At least 10 characters</small></label>
          </div>
          {form.role === "viewer" && <DevicePicker fleet={fleet} value={form.devices} onChange={(devices) => setForm({ ...form, devices })} />}
          <div className="form-actions"><button className="btn"><Icon name="plus" size={16} />Create user</button></div>
        </form>
      </Panel>
    </div>
  );
}

function DevicePicker({ fleet, value, onChange }: { fleet: DeviceSummary[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="picker">
      {fleet.filter((d) => d.status === "approved").map((d) => (
        <label key={d.id} className="pick">
          <input type="checkbox" checked={value.includes(d.id)} onChange={(e) => onChange(e.target.checked ? [...value, d.id] : value.filter((x) => x !== d.id))} />
          <PlateTag plate={d.plate} fallback={d.name || d.id} size="sm" />
        </label>
      ))}
    </div>
  );
}
