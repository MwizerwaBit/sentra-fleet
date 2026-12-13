/**
 * Speedometer drawn in SVG (240° arc, ticks, glowing value arc). Theme colours come from CSS variables,
 * so it follows dark/light mode without code. Styling: styles/ui.css (.gauge).
 */
import { useId, type ReactNode } from "react";

const START = 150, SWEEP = 240;                 // degrees, clockwise from 3 o'clock
const R = 100, CX = 120, CY = 120;

function point(angleDeg: number, r: number) {
  const a = (angleDeg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
}

function arc(from: number, to: number, r: number) {
  const [x1, y1] = point(from, r);
  const [x2, y2] = point(to, r);
  const large = to - from > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function SpeedGauge({ value, max = 160, unit = "km/h", redFrom = 120, children }: {
  value: number | null; max?: number; unit?: string; redFrom?: number; children?: ReactNode;
}) {
  const id = useId().replace(/:/g, "");
  const v = Math.max(0, Math.min(max, value ?? 0));
  const end = START + (SWEEP * v) / max;
  const majors = Array.from({ length: max / 20 + 1 }, (_, i) => i * 20);
  const minors = Array.from({ length: max / 5 + 1 }, (_, i) => i * 5).filter((m) => m % 20 !== 0);

  return (
    <div className="gauge">
      <svg viewBox="0 0 240 205" role="img" aria-label={`Speed ${Math.round(v)} ${unit}`}>
        <defs>
          <linearGradient id={`g${id}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.55" />
            <stop offset="100%" stopColor="var(--accent-strong)" />
          </linearGradient>
          <filter id={`f${id}`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" /></filter>
        </defs>
        <path d={arc(START, START + SWEEP, R)} className="gauge-track" />
        <path d={arc(START + (SWEEP * redFrom) / max, START + SWEEP, R + 9)} className="gauge-red" />
        {minors.map((m) => {
          const a = START + (SWEEP * m) / max;
          const [x1, y1] = point(a, R - 12), [x2, y2] = point(a, R - 7);
          return <line key={m} x1={x1} y1={y1} x2={x2} y2={y2} className="gauge-tick" />;
        })}
        {majors.map((m) => {
          const a = START + (SWEEP * m) / max;
          const [x1, y1] = point(a, R - 15), [x2, y2] = point(a, R - 6);
          const [tx, ty] = point(a, R - 28);
          return (
            <g key={m}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="gauge-tick major" />
              <text x={tx} y={ty} className="gauge-num" textAnchor="middle" dominantBaseline="middle">{m}</text>
            </g>
          );
        })}
        {v > 0 && <path d={arc(START, end, R)} className="gauge-value-glow" stroke={`url(#g${id})`} filter={`url(#f${id})`} />}
        {v > 0 && <path d={arc(START, end, R)} className="gauge-value" stroke={`url(#g${id})`} />}
      </svg>
      <div className="gauge-center">
        <div className="gauge-big">{value == null ? "—" : Math.round(v)}</div>
        <div className="gauge-unit">{unit}</div>
        {children}
      </div>
    </div>
  );
}
