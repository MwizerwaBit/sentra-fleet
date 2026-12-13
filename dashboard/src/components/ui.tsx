/** Small shared UI pieces used by widgets and pages. Styling: styles/ui.css. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

export type Tone = "ok" | "warn" | "bad" | "info" | "muted" | "accent";

/** Vehicle plate, styled like a number plate. Falls back to the vehicle name or a short device ID. */
export function PlateTag({ plate, fallback, size = "md" }: { plate?: string; fallback?: string; size?: "sm" | "md" | "lg" }) {
  const text = plate || fallback || "—";
  return <span className={`plate plate-${size} ${plate ? "" : "plate-missing"}`} title={plate ? "Plate number" : "No plate set"}>{text}</span>;
}

/** Label for a vehicle wherever space is short: plate, else name, else the last 4 characters of the ID. */
export function vehicleLabel(d: { plate?: string; name?: string; id: string }): string {
  return d.plate || d.name || `…${d.id.slice(-4)}`;
}

export function Progress({ value, tone = "accent" }: { value: number | null; tone?: Tone }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value));
  return <div className="progress" role="progressbar" aria-valuenow={Math.round(pct)}><div className={`progress-bar tone-${tone}`} style={{ width: `${pct}%` }} /></div>;
}

/** Icon + label + big value, optionally with a progress bar (vehicle status cards). */
export function StatTile({ icon, label, value, unit, tone = "accent", progress, sub }: {
  icon: IconName; label: string; value: ReactNode; unit?: string; tone?: Tone; progress?: number | null; sub?: ReactNode;
}) {
  return (
    <div className="stat">
      <div className={`stat-icon tone-${tone}`}><Icon name={icon} size={20} /></div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}{unit && <span className="stat-unit">{unit}</span>}</div>
        {progress !== undefined && <Progress value={progress} tone={tone} />}
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

/** Place name with a pin icon. Shows nothing while the name is not known yet. */
export function PlaceLine({ place, prefix }: { place?: string | null; prefix?: string }) {
  if (!place) return null;
  return <span className="place-line" title={place}><Icon name="gps" size={14} /><span>{prefix ? `${prefix} ` : ""}{place}</span></span>;
}

export function Chip({ tone = "muted", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`chip tone-${tone}`}>{children}</span>;
}

export function Dot({ tone }: { tone: Tone }) {
  return <span className={`dot tone-${tone}`} />;
}

/** Card used on pages (the board has its own widget frame). */
export function Panel({ title, icon, actions, children, className = "" }: {
  title?: string; icon?: IconName; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          {icon && <Icon name={icon} />}
          {title && <h3>{title}</h3>}
          <div className="spacer" />
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon = "events", children }: { icon?: IconName; children: ReactNode }) {
  return <div className="empty"><Icon name={icon} size={28} /><div>{children}</div></div>;
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => <button key={o} role="tab" aria-selected={o === value} className={o === value ? "on" : ""} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}
