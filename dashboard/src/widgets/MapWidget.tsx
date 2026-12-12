import { useEffect, useRef } from "react";
import maplibregl, { type Map as MlMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WidgetProps } from "./types";
import { freshness } from "../lib/fleet";

/** Free raster tiles that work without an API key (Esri World Street Map). */
const STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    esri: {
      type: "raster", tileSize: 256, maxzoom: 19,
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"],
      attribution: "Tiles © Esri",
    },
  },
  layers: [{ id: "esri", type: "raster", source: "esri" }],
};
const KIGALI: [number, number] = [30.06, -1.95];

export function MapWidget({ fleet, selected, select }: WidgetProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const fleetRef = useRef(fleet);
  fleetRef.current = fleet;

  /** Markers are positioned in map pixels; re-place them after the grid resizes the map. */
  function placeMarkers() { for (const mk of markers.current.values()) mk.setLngLat(mk.getLngLat()); }

  /** Zoom so every vehicle is visible. */
  function fitAll(animate: boolean) {
    const m = map.current, c = el.current;
    if (!m || !c || c.clientWidth < 50 || c.clientHeight < 50) return;
    const b = new maplibregl.LngLatBounds();
    for (const d of fleetRef.current) if (d.live?.la != null && d.live.lo != null) b.extend([d.live.lo, d.live.la]);
    if (b.isEmpty()) return;
    m.fitBounds(b, { padding: 50, maxZoom: 15, duration: animate ? 600 : 0 });
    fitted.current = true;
    if (!animate) placeMarkers();
  }

  useEffect(() => {
    if (!el.current) return;
    map.current = new maplibregl.Map({ container: el.current, style: STYLE, center: KIGALI, zoom: 11, attributionControl: { compact: true } });
    map.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.current.addControl(new FitControl(() => fitAll(true)), "top-right");
    const ro = new ResizeObserver(() => { map.current?.resize(); if (!fitted.current) fitAll(false); placeMarkers(); });
    map.current.on("resize", placeMarkers);
    map.current.on("load", () => { fitAll(false); placeMarkers(); });
    ro.observe(el.current);
    return () => { ro.disconnect(); map.current?.remove(); markers.current.clear(); };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    const bounds = new maplibregl.LngLatBounds();
    for (const d of fleet) {
      const s = d.live;
      if (s?.la == null || s.lo == null) continue;
      seen.add(d.id);
      bounds.extend([s.lo, s.la]);
      let mk = markers.current.get(d.id);
      if (!mk) {
        // Outer element is positioned by MapLibre; the inner pin carries the shape and colour.
        const node = document.createElement("div");
        node.className = "vehm";
        node.appendChild(document.createElement("div")).className = "veh";
        node.onclick = () => select(d.id);
        mk = new maplibregl.Marker({ element: node, rotationAlignment: "map" }).setLngLat([s.lo, s.la]).addTo(m);
        markers.current.set(d.id, mk);
      }
      mk.setLngLat([s.lo, s.la]).setRotation(s.hd ?? 0);
      const node = mk.getElement().firstElementChild as HTMLElement;
      node.dataset.state = s.ig ? ((s.sp ?? 0) > 3 ? "drv" : "idle") : "off";
      node.dataset.fresh = freshness(s.at);
      node.classList.toggle("sel", d.id === selected);
      mk.getElement().title = `${d.name}\n${s.sp ?? 0} km/h · ${s.litres != null ? s.litres.toFixed(0) + " L" : "fuel n/a"}`;
    }
    for (const [id, mk] of markers.current) if (!seen.has(id)) { mk.remove(); markers.current.delete(id); }
    if (!fitted.current) fitAll(false);
  }, [fleet, selected, select]);

  useEffect(() => {
    const s = fleet.find((d) => d.id === selected)?.live;
    if (s?.la != null && s.lo != null) map.current?.easeTo({ center: [s.lo, s.la], duration: 600 });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="map" />;
}

/** Map button: zoom to show all vehicles. */
class FitControl implements maplibregl.IControl {
  constructor(private onFit: () => void) {}
  private el?: HTMLDivElement;
  onAdd() {
    this.el = document.createElement("div");
    this.el.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const b = document.createElement("button");
    b.type = "button"; b.title = "Show all vehicles"; b.textContent = "⤢"; b.style.fontSize = "16px";
    b.onclick = this.onFit;
    this.el.appendChild(b);
    return this.el;
  }
  onRemove() { this.el?.remove(); }
}
