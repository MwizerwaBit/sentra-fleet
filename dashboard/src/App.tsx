import { useCallback, useEffect, useState } from "react";
import { api, type Me } from "./lib/api";
import { useFleet } from "./lib/fleet";
import { Shell, type Route } from "./components/Shell";
import { Board } from "./components/Board";
import type { Focus } from "./widgets/types";
import { Icon } from "./components/Icon";
import { vehicleLabel } from "./components/ui";
import { DevicePage } from "./pages/device/DevicePage";
import { UsersPage } from "./pages/UsersPage";
import { LoginPage } from "./pages/LoginPage";

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(!!api.token);

  useEffect(() => {
    api.onUnauthorized = () => setMe(null);
    if (api.token) api.me().then(setMe).catch(() => setMe(null)).finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="empty" style={{ minHeight: "100vh", alignContent: "center" }}>Loading…</div>;
  if (!me) return <LoginPage onLogin={setMe} />;
  return <Signed me={me} onLogout={() => { api.setToken(null); setMe(null); }} />;
}

function Signed({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const { devices, error, connected, reload } = useFleet();
  const [route, setRoute] = useState<Route>(parseHash);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);

  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    if (!selected && devices.length) setSelected(devices.find((d) => d.status === "approved")?.id ?? null);
  }, [devices, selected]);

  const openDevice = useCallback((id: string) => { location.hash = `#/device/${id}`; }, []);
  const back = () => { location.hash = "#/"; };
  const pending = devices.filter((d) => d.status === "pending").length;
  const current = route.page === "device" ? devices.find((d) => d.id === route.id) : undefined;
  const title = route.page === "board" ? "Fleet board" : route.page === "users" ? "Users" : current ? vehicleLabel(current) : "Vehicle";

  return (
    <Shell me={me} route={route} connected={connected} pending={pending} title={title} onLogout={onLogout}
      actions={route.page === "board" && (
        <button className={`btn sm ${editing ? "" : "ghost"}`} onClick={() => setEditing(!editing)}>
          <Icon name={editing ? "check" : "edit"} size={16} /><span className="btn-text">{editing ? "Done" : "Edit board"}</span>
        </button>
      )}>
      {error && <div className="notice tone-bad" role="alert"><Icon name="alert" />Cannot reach the server: {error}. Showing the last data received.</div>}
      <main className="content">
        {route.page === "board" && <Board fleet={devices} selected={selected} select={setSelected} me={me} openDevice={openDevice} editing={editing} focus={focus} setFocus={setFocus} reload={reload} />}
        {route.page === "device" && <DevicePage id={route.id} me={me} live={current} onBack={back} />}
        {route.page === "users" && <UsersPage me={me} fleet={devices} />}
      </main>
    </Shell>
  );
}

function parseHash(): Route {
  const m = location.hash.match(/^#\/device\/([\w-]+)/);
  if (m) return { page: "device", id: m[1] };
  if (location.hash.startsWith("#/users")) return { page: "users" };
  return { page: "board" };
}
