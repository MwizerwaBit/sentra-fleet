import { useCallback, useEffect, useState } from "react";
import { api, can, type Me } from "./lib/api";
import { useFleet } from "./lib/fleet";
import { Dashboard } from "./components/Dashboard";
import { DevicePage } from "./pages/DevicePage";
import { UsersPage } from "./pages/UsersPage";

type View = { page: "board" } | { page: "device"; id: string } | { page: "users" };

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!!api.token);

  useEffect(() => {
    api.onUnauthorized = () => setMe(null);
    if (api.token) api.me().then(setMe).catch(() => setMe(null)).finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="center">Loading…</div>;
  if (!me) return <Login onLogin={setMe} />;
  return <Shell me={me} onLogout={() => { api.setToken(null); setMe(null); }} />;
}

function Shell({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const { devices, error, connected } = useFleet();
  const [view, setView] = useState<View>(() => parseHash());
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    const on = () => setView(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => { if (!selected && devices.length) setSelected(devices.find((d) => d.status === "approved")?.id ?? null); }, [devices, selected]);

  const go = (v: View) => { location.hash = v.page === "device" ? `#/device/${v.id}` : v.page === "users" ? "#/users" : "#/"; };
  const openDevice = useCallback((id: string) => go({ page: "device", id }), []);
  const pending = devices.filter((d) => d.status === "pending").length;

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#/"><img src="/favicon.svg" alt="" /> Sentra Fleet</a>
        <span className={`conn ${connected ? "on" : ""}`} title={connected ? "Live updates connected" : "Live link down — refreshing every 20 s"}>{connected ? "● live" : "○ polling"}</span>
        {pending > 0 && can(me.role, "approve") && <span className="tag pending">{pending} box{pending > 1 ? "es" : ""} waiting approval</span>}
        <div className="spacer" />
        {view.page === "board" && <button className={`btn sm ${editing ? "" : "ghost"}`} onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit board"}</button>}
        {can(me.role, "users") && <button className="btn sm ghost" onClick={() => go({ page: "users" })}>Users</button>}
        <span className="who">{me.email} · {me.role}</span>
        <button className="btn sm ghost" onClick={onLogout}>Log out</button>
      </header>
      {error && <div className="note err">Cannot reach the server: {error}</div>}
      {view.page === "board" && <Dashboard fleet={devices} selected={selected} select={setSelected} me={me} openDevice={openDevice} editing={editing} />}
      {view.page === "device" && <DevicePage id={view.id} me={me} live={devices.find((d) => d.id === view.id)} onBack={() => go({ page: "board" })} />}
      {view.page === "users" && <UsersPage me={me} fleet={devices} onBack={() => go({ page: "board" })} />}
    </div>
  );
}

function parseHash(): View {
  const m = location.hash.match(/^#\/device\/([\w-]+)/);
  if (m) return { page: "device", id: m[1] };
  if (location.hash.startsWith("#/users")) return { page: "users" };
  return { page: "board" };
}

function Login({ onLogin }: { onLogin: (m: Me) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const r = await api.login(email, password);
      api.setToken(r.token);
      onLogin(await api.me());
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="login">
      <form onSubmit={submit}>
        <img src="/favicon.svg" alt="" width={48} />
        <h1>Sentra Fleet</h1>
        <label>Email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <div className="err">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
