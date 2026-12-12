import { useEffect, useState } from "react";
import { api, type DeviceSummary, type Me, type Role, type UserRow } from "../lib/api";

const ROLE_HELP: Record<Role, string> = {
  admin: "Everything: settings, approvals, users",
  operator: "View all, send commands, calibrate, rename",
  viewer: "View only the vehicles assigned below",
};

export function UsersPage({ me, fleet, onBack }: { me: Me; fleet: DeviceSummary[]; onBack: () => void }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ email: "", name: "", role: "viewer" as Role, password: "", devices: [] as string[] });
  const load = () => api.users().then(setUsers).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    api.createUser(form).then(() => { setMsg(`Created ${form.email}.`); setForm({ ...form, email: "", name: "", password: "", devices: [] }); load(); })
      .catch((er) => setMsg(er.message));
  };
  const patch = (u: UserRow, p: Partial<UserRow> & { password?: string }) => api.updateUser(u.id, p).then(load).catch((er) => setMsg(er.message));

  return (
    <div className="page">
      <div className="pagehead"><button className="btn ghost" onClick={onBack}>← Board</button><h2>Users</h2></div>
      {msg && <div className="note">{msg}</div>}
      <div className="card">
        <table className="tbl">
          <thead><tr><th>User</th><th>Role</th><th>Vehicles</th><th>Active</th><th /></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name || u.email}<div className="sub">{u.email}</div></td>
                <td>
                  <select value={u.role} disabled={u.id === me.id} onChange={(e) => patch(u, { role: e.target.value as Role })}>
                    {(["admin", "operator", "viewer"] as Role[]).map((r) => <option key={r}>{r}</option>)}
                  </select>
                </td>
                <td>{u.role === "viewer" ? <DevicePicker fleet={fleet} value={u.devices} onChange={(devices) => patch(u, { devices })} /> : "all"}</td>
                <td><input type="checkbox" checked={u.active} disabled={u.id === me.id} onChange={(e) => patch(u, { active: e.target.checked })} /></td>
                <td><button className="btn sm ghost" onClick={() => { const p = prompt(`New password for ${u.email} (10+ characters)`); if (p) patch(u, { password: p }); }}>Set password</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="card" onSubmit={create}>
        <h3>Add user</h3>
        <div className="fields">
          <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {(["admin", "operator", "viewer"] as Role[]).map((r) => <option key={r}>{r}</option>)}
            </select>
            <small>{ROLE_HELP[form.role]}</small>
          </label>
          <label>First password<input type="password" minLength={10} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        </div>
        {form.role === "viewer" && <DevicePicker fleet={fleet} value={form.devices} onChange={(devices) => setForm({ ...form, devices })} />}
        <button className="btn">Create user</button>
      </form>
    </div>
  );
}

function DevicePicker({ fleet, value, onChange }: { fleet: DeviceSummary[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="picker">
      {fleet.filter((d) => d.status === "approved").map((d) => (
        <label key={d.id} className="chk">
          <input type="checkbox" checked={value.includes(d.id)} onChange={(e) => onChange(e.target.checked ? [...value, d.id] : value.filter((x) => x !== d.id))} />
          {d.name}
        </label>
      ))}
    </div>
  );
}
