/**
 * ThingsBoard-style board: drag by the title bar, resize from the corner,
 * collapse, remove, add from the catalogue. Layout is saved per user in this browser.
 */
import { useEffect, useMemo, useState } from "react";
import { Responsive, WidthProvider, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import { WIDGETS, byType } from "../widgets/registry";
import type { WidgetProps } from "../widgets/types";

const Grid = WidthProvider(Responsive);
const ROW = 40;

interface Item { i: string; type: string; x: number; y: number; w: number; h: number; collapsed?: boolean; fullH?: number }

const DEFAULT: Item[] = [
  { i: "kpi", type: "kpi", x: 0, y: 0, w: 12, h: 3 },
  { i: "map", type: "map", x: 0, y: 2, w: 7, h: 9 },
  { i: "fleet", type: "fleet", x: 7, y: 2, w: 5, h: 9 },
  { i: "fuel", type: "fuel", x: 0, y: 11, w: 7, h: 7 },
  { i: "health", type: "health", x: 7, y: 11, w: 5, h: 7 },
  { i: "speed", type: "speed", x: 0, y: 18, w: 7, h: 7 },
  { i: "outages", type: "outages", x: 7, y: 18, w: 5, h: 7 },
  { i: "events", type: "events", x: 0, y: 25, w: 12, h: 6 },
];

function load(key: string): Item[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(v) && v.every((x) => byType.has(x.type))) return v;
  } catch { /* ignore */ }
  return DEFAULT;
}

export function Dashboard(props: WidgetProps & { editing: boolean }) {
  const key = `sentra.layout.${props.me.id}`;
  const [items, setItems] = useState<Item[]>(() => load(key));
  const [adding, setAdding] = useState(false);

  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(items)); } catch { /* ignore */ } }, [items, key]);

  const layout: Layout[] = useMemo(() => items.map((it) => {
    const d = byType.get(it.type)!;
    return { i: it.i, x: it.x, y: it.y, w: it.w, h: it.collapsed ? 1 : it.h, minW: d.minW, minH: it.collapsed ? 1 : d.minH, isResizable: props.editing && !it.collapsed };
  }), [items, props.editing]);

  const onLayout = (l: Layout[]) => setItems((prev) => prev.map((it) => {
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

  const selectedName = props.fleet.find((d) => d.id === props.selected)?.name;

  return (
    <>
      {props.editing && (
        <div className="editbar">
          <span>Edit mode: drag a title bar to move, drag the corner to resize.</span>
          <button className="btn sm" onClick={() => setAdding(!adding)}>+ Add widget</button>
          <button className="btn sm ghost" onClick={() => confirm("Reset this board to the default layout?") && setItems(DEFAULT)}>Reset layout</button>
        </div>
      )}
      {adding && (
        <div className="catalog">
          {WIDGETS.map((w) => (
            <button key={w.type} onClick={() => add(w.type)}><b>{w.title}</b><span>{w.description}</span></button>
          ))}
        </div>
      )}
      <Grid
        className="grid"
        layouts={{ lg: layout, md: layout, sm: layout }}
        breakpoints={{ lg: 1200, md: 900, sm: 0 }}
        cols={{ lg: 12, md: 12, sm: 1 }}
        rowHeight={ROW}
        margin={[12, 12]}
        draggableHandle=".wh"
        isDraggable={props.editing}
        onLayoutChange={(l, all) => (all.lg ?? all.md) && onLayout(l)}
        compactType="vertical"
      >
        {items.map((it) => {
          const d = byType.get(it.type)!;
          const C = d.component;
          return (
            <div key={it.i} className={`widget ${it.collapsed ? "collapsed" : ""}`}>
              <div className="wh">
                <span className="wt">{d.title}{d.perDevice && selectedName ? <em> · {selectedName}</em> : null}</span>
                <button className="ib" title={it.collapsed ? "Expand" : "Collapse"} onMouseDown={(e) => e.stopPropagation()} onClick={() => toggle(it.i)}>{it.collapsed ? "▸" : "▾"}</button>
                {props.editing && <button className="ib" title="Remove" onMouseDown={(e) => e.stopPropagation()} onClick={() => remove(it.i)}>✕</button>}
              </div>
              {!it.collapsed && <div className="wb"><C {...props} /></div>}
            </div>
          );
        })}
      </Grid>
    </>
  );
}
