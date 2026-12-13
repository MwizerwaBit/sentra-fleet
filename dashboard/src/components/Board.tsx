/**
 * Widget board: drag by the title bar, resize from the corner, collapse, remove, add from the catalogue.
 * Layout is saved per user in this browser. Styling: styles/board.css.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Responsive, WidthProvider, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { WIDGETS, byType } from "../widgets/registry";
import type { WidgetProps } from "../widgets/types";
import { Icon } from "./Icon";
import { PlateTag } from "./ui";

const Grid = WidthProvider(Responsive);
const ROW = 40;
const LAYOUT_VERSION = 4;   // bump when the default layout changes so old saved layouts are replaced

interface Item { i: string; type: string; x: number; y: number; w: number; h: number; collapsed?: boolean }

const DEFAULT: Item[] = [
  { i: "kpi", type: "kpi", x: 0, y: 0, w: 12, h: 3 },
  { i: "vehicle", type: "vehicle", x: 0, y: 3, w: 6, h: 10 },
  { i: "map", type: "map", x: 6, y: 3, w: 6, h: 10 },
  { i: "fleet", type: "fleet", x: 0, y: 13, w: 5, h: 9 },
  { i: "fuel", type: "fuel", x: 5, y: 13, w: 7, h: 9 },
  { i: "health", type: "health", x: 0, y: 22, w: 5, h: 9 },
  { i: "speed", type: "speed", x: 5, y: 22, w: 7, h: 9 },
  { i: "outages", type: "outages", x: 0, y: 31, w: 5, h: 7 },
  { i: "events", type: "events", x: 5, y: 31, w: 7, h: 7 },
];

function load(key: string): Item[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    // A layout squeezed to phone width (every widget narrower than its minimum) is broken: use the default.
    if (Array.isArray(v) && v.length && v.every((x) => byType.has(x.type)) && v.some((x) => x.w >= (byType.get(x.type)!.minW ?? 2))) return v;
  } catch { /* ignore */ }
  return DEFAULT;
}

export function Board(props: WidgetProps & { editing: boolean }) {
  const key = `sentra.layout.v${LAYOUT_VERSION}.${props.me.id}`;
  const [items, setItems] = useState<Item[]>(() => load(key));
  const [adding, setAdding] = useState(false);
  const [breakpoint, setBreakpoint] = useState("lg");
  // The grid reports a breakpoint change and then, in the same call, the new layout: state would still hold the
  // old breakpoint, so the phone layout would be saved over the desktop one. The ref is up to date at once.
  const bp = useRef("lg");
  const onBreakpoint = (b: string) => { bp.current = b; setBreakpoint(b); };

  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* ignore */ } }, [items, key]);
  useEffect(() => { if (!props.editing) setAdding(false); }, [props.editing]);

  const layout: Layout[] = useMemo(() => items.map((it) => {
    const d = byType.get(it.type)!;
    return { i: it.i, x: it.x, y: it.y, w: it.w, h: it.collapsed ? 1 : it.h, minW: d.minW, minH: it.collapsed ? 1 : d.minH, isResizable: props.editing && !it.collapsed };
  }), [items, props.editing]);

  // Phones show one column in saved order, each widget at its phone height. Nothing is saved from there,
  // so the desktop layout is never overwritten by the phone layout.
  const phoneLayout: Layout[] = useMemo(() => [...items].sort((a, b) => a.y - b.y || a.x - b.x).map((it, i) => {
    const d = byType.get(it.type)!;
    return { i: it.i, x: 0, y: i * 100, w: 1, h: it.collapsed ? 1 : d.hPhone ?? it.h, isResizable: false };
  }), [items]);

  const onLayout = (l: Layout[]) => bp.current !== "sm" && setItems((prev) => prev.map((it) => {
    const n = l.find((x) => x.i === it.i);
    return n ? { ...it, x: n.x, y: n.y, w: n.w, h: it.collapsed ? it.h : n.h } : it;
  }));
  const add = (type: string) => {
    const d = byType.get(type)!;
    const y = Math.max(0, ...items.map((i) => i.y + (i.collapsed ? 1 : i.h)));
    setItems([...items, { i: `${type}-${Date.now().toString(36)}`, type, x: 0, y, w: d.w, h: d.h }]);
    setAdding(false);
  };
  const remove = (i: string) => setItems(items.filter((x) => x.i !== i));
  const toggle = (i: string) => setItems(items.map((x) => (x.i === i ? { ...x, collapsed: !x.collapsed } : x)));
  const sel = props.fleet.find((d) => d.id === props.selected);

  return (
    <>
      {props.editing && (
        <div className="editbar">
          <Icon name="edit" />
          <span>Drag a title bar to move a widget · drag its corner to resize · ✕ removes it.</span>
          <div className="spacer" />
          <button className="btn sm" onClick={() => setAdding(!adding)}><Icon name="plus" size={16} />Add widget</button>
          <button className="btn sm ghost" onClick={() => confirm("Reset this board to the default layout?") && setItems(DEFAULT)}>Reset layout</button>
        </div>
      )}
      {adding && (
        <div className="catalog">
          {WIDGETS.map((w) => (
            <button key={w.type} onClick={() => add(w.type)}>
              <Icon name={w.icon} size={20} />
              <span><b>{w.title}</b><span>{w.description}</span></span>
            </button>
          ))}
        </div>
      )}
      <Grid
        layouts={{ lg: layout, md: layout, sm: phoneLayout }}
        onBreakpointChange={onBreakpoint}
        breakpoints={{ lg: 1100, md: 760, sm: 0 }}
        cols={{ lg: 12, md: 12, sm: 1 }}
        rowHeight={ROW}
        margin={[14, 14]}
        draggableHandle=".widget-head"
        draggableCancel=".icon-btn"
        isDraggable={props.editing && breakpoint !== "sm"}
        onLayoutChange={(l) => onLayout(l)}
        compactType="vertical"
      >
        {items.map((it) => {
          const d = byType.get(it.type)!;
          const C = d.component;
          return (
            <section key={it.i} className={`widget ${it.collapsed ? "collapsed" : ""} ${props.editing ? "editing" : ""}`} aria-label={d.title}>
              <header className="widget-head">
                <Icon name={d.icon} className="w-icon" />
                <div className="widget-title">
                  <h2>{d.title}</h2>
                  {d.perDevice && sel && <PlateTag plate={sel.plate} fallback={sel.name} size="sm" />}
                </div>
                <button className="icon-btn" aria-label={it.collapsed ? `Expand ${d.title}` : `Collapse ${d.title}`} onClick={() => toggle(it.i)}>
                  <Icon name={it.collapsed ? "expand" : "collapse"} size={16} />
                </button>
                {props.editing && <button className="icon-btn" aria-label={`Remove ${d.title}`} onClick={() => remove(it.i)}><Icon name="close" size={16} /></button>}
              </header>
              <div className="widget-body"><C {...props} /></div>
            </section>
          );
        })}
      </Grid>
    </>
  );
}
