import { useState } from "react";
import { api, type Me } from "../lib/api";
import { Icon } from "../components/Icon";
import { ThemeSwitch } from "../components/Shell";

export function LoginPage({ onLogin }: { onLogin: (m: Me) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api.login(email, password);
      api.setToken(r.token);
      onLogin(await api.me());
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <section className="login-art" aria-hidden>
        <div className="brand-mark" style={{ background: "#fff", color: "#800000" }}>S</div>
        <div>
          <h1>Sentra Fleet</h1>
          <p>Fuel, location and ignition for every vehicle — live, with nothing lost when the network drops.</p>
        </div>
        <ul>
          <li><Icon name="fuel" /> Fuel level, refuels and theft alerts</li>
          <li><Icon name="map" /> Live map with plate numbers</li>
          <li><Icon name="chip" /> Health of every box, explained</li>
        </ul>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <ThemeSwitch />
          <h2>Sign in</h2>
          <label className="field">Email
            <input type="email" autoComplete="username" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {err && <div className="err" role="alert"><Icon name="alert" size={16} />{err}</div>}
          <button className="btn block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="muted small">Forgot your password? Ask your fleet administrator to set a new one.</p>
        </form>
      </section>
    </div>
  );
}
