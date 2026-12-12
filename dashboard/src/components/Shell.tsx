/** App frame: icon sidebar (bottom bar on phones) and top bar with clock, live status, theme and user. */
import { useEffect, useState, type ReactNode } from "react";
import { can, type Me } from "../lib/api";
import { useTheme, type ThemeChoice } from "../theme/ThemeProvider";
import { Icon, type IconName } from "./Icon";
import { Dot } from "./ui";

export type Route = { page: "board" } | { page: "device"; id: string } | { page: "users" };

export function Shell({ me, route, connected, pending, title, onLogout, actions, children }: {
  me: Me; route: Route; connected: boolean; pending: number; title: string;
  onLogout: () => void; actions?: ReactNode; children: ReactNode;
}) {
  const nav: { to: string; icon: IconName; label: string; on: boolean; badge?: number; show: boolean }[] = [
    { to: "#/", icon: "board", label: "Board", on: route.page === "board", badge: can(me.role, "approve") ? pending : 0, show: true },
    { to: "#/users", icon: "users", label: "Users", on: route.page === "users", show: can(me.role, "users") },
  ];
  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <a className="brand-mark" href="#/" aria-label="Sentra Fleet home">S</a>
        {nav.filter((n) => n.show).map((n) => (
          <a key={n.to} href={n.to} className={`nav-item ${n.on ? "on" : ""}`} aria-current={n.on ? "page" : undefined}>
            <Icon name={n.icon} size={22} />
            {n.label}
            {!!n.badge && <span className="nav-badge" aria-label={`${n.badge} waiting approval`}>{n.badge}</span>}
          </a>
        ))}
        <div className="spacer" />
        <button className="nav-item" onClick={onLogout}><Icon name="logout" size={22} />Log out</button>
      </nav>
      <div className="main">
        <header className="topbar">
          <Clock />
          <div className="page-title">{title}</div>
          <div className="spacer" />
          {actions}
          <span className="conn" title={connected ? "Live updates connected" : "Live link down: refreshing every 20 s"}>
            <Dot tone={connected ? "ok" : "warn"} /><span className="conn-text">{connected ? "Live" : "Auto-refresh 20 s"}</span>
          </span>
          <ThemeSwitch />
          <div className="user-chip">
            <span className="avatar" aria-hidden>{initials(me.email)}</span>
            <span className="user-meta"><b>{me.email}</b><span>{me.role}</span></span>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 15_000); return () => window.clearInterval(t); }, []);
  return (
    <div className="clock" aria-label="Current time">
      <b>{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</b>
      <span>{now.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" })}</span>
    </div>
  );
}

const CHOICES: { v: ThemeChoice; icon: IconName; label: string }[] = [
  { v: "light", icon: "sun", label: "Light" }, { v: "dark", icon: "moon", label: "Dark" }, { v: "system", icon: "chip", label: "Match device" },
];

export function ThemeSwitch() {
  const { choice, setChoice } = useTheme();
  return (
    <div className="seg theme-switch" role="radiogroup" aria-label="Colour theme">
      {CHOICES.map((c) => (
        <button key={c.v} role="radio" aria-checked={choice === c.v} className={choice === c.v ? "on" : ""} title={c.label} aria-label={c.label} onClick={() => setChoice(c.v)}>
          <Icon name={c.icon} size={15} />
        </button>
      ))}
    </div>
  );
}

const initials = (email: string) => email.split("@")[0].split(/[._-]/).map((p) => p[0] ?? "").join("").slice(0, 2).toUpperCase();
