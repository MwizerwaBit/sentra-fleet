/**
 * Live map. Every vehicle is a coloured pin (state) with its plate number as a tag, so many vehicles
 * can be told apart at a glance. Tiles follow the light/dark theme (Esri Canvas, no API key).
 */
import { useEffect, useRef } from "react";
import maplibregl, { type Map as MlMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WidgetProps } from "./types";
import type { DeviceSummary } from "../lib/api";
import { freshness } from "../lib/fleet";
import { vehicleState } from "../lib/text";
import { vehicleLabel } from "../components/ui";
import { useTheme, type ThemeName } from "../theme/ThemeProvider";

const KIGALI: [number, number] = [30.06, -1.95];
const esri = (layer: string) => `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${layer}/MapServer/tile/{z}/{y}/{x}`;

function style(theme: ThemeName): maplibregl.StyleSpecification {
  const t = theme === "dark" ? "Dark" : "Light";
  return {
    version: 8,
    sources: {
      base: { type: "raster", tileSize: 256, maxzoom: 16, tiles: [esri(`World_${t}_Gray_Base`)], attribution: "Tiles © Esri" },
      labels: { type: "raster", tileSize: 256, maxzoom: 16, tiles: [esri(`World_${t}_Gray_Reference`)] },
    },
    layers: [{ id: "base", type: "raster", source: "base" }, { id: "labels", type: "raster", source: "labels" }],
  };
}

/** Pin + plate tag. Built once per vehicle, then only updated. */
function markerElement(onClick: () => void) {
  const root = document.createElement("div");
  root.className = "vmarker";
  root.innerHTML = `<div class="vmarker-pin"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 4 21l8-4 8 4z"/></svg></div><span class="plate plate-sm"></span>`;
  root.onclick = onClick;
  return root;
}

function updateMarker(el: HTMLElement, d: DeviceSummary, selected: boolean) {
  const s = d.live!;
  const state = vehicleState(s);
  const pin = el.firstElementChild as HTMLElement;
  pin.className = `vmarker-pin tone-${state.tone}`;
  // The arrow follows the heading while driving; otherwise it points north.
  (pin.firstElementChild as SVGElement).style.transform = `rotate(${state.gear === "D" ? s.hd ?? 0 : 0}deg)`;
  const tag = el.lastElementChild as HTMLElement;
  tag.textContent = vehicleLabel(d);
  tag.classList.toggle("plate-missing", !d.plate);
  el.classList.toggle("sel", selected);
  el.classList.toggle("stale", freshness(s.at) === "stale");
  el.title = `${vehicleLabel(d)}${d.name && d.plate ? ` · ${d.name}` : ""} — ${state.label}${d.place ? `\n${d.place}` : ""}`;
  el.setAttribute("aria-label", el.title);
  el.style.zIndex = selected ? "3" : state.gear === "D" ? "2" : "1";
}

class FitControl implements maplibregl.IControl {
  private el?: HTMLDivElement;
  constructor(private onFit: () => void) {}
  onAdd() {
    this.el = document.createElement("div");
    this.el.className = "maplibregl-ctrl maplibregl-ctrl-group";
    this.el.innerHTML = `<button type="button" class="fit-btn" title="Show all vehicles" aria-label="Show all vehicles">⤢</button>`;
    this.el.querySelector("button")!.onclick = this.onFit;
    return this.el;
  }
  onRemove() { this.el?.remove(); }
}

export function MapWidget({ fleet, selected, select }: WidgetProps) {
  const { theme } = useTheme();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const fleetRef = useRef(fleet);
  fleetRef.current = fleet;

  // Markers are positioned in map pixels; re-place them after the grid resizes the map.
  const placeMarkers = () => { for (const mk of markers.current.values()) mk.setLngLat(mk.getLngLat()); };
  const fitAll = (animate: boolean) => {
    const m = map.current, c = el.current;
    if (!m || !c || c.clientWidth < 50 || c.clientHeight < 50) return;
    const b = new maplibregl.LngLatBounds();
    for (const d of fleetRef.current) if (d.live?.la != null && d.live.lo != null) b.extend([d.live.lo, d.live.la]);
    if (b.isEmpty()) return;
    m.fitBounds(b, { padding: { top: 50, bottom: 80, left: 80, right: 80 }, maxZoom: 15, duration: animate ? 600 : 0 });
    fitted.current = true;
    if (!animate) placeMarkers();
  };

  useEffect(() => {
    if (!el.current) return;
    const m = new maplibregl.Map({ container: el.current, style: style(theme), center: KIGALI, zoom: 11, attributionControl: { compact: true } });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.addControl(new FitControl(() => fitAll(true)), "top-right");
    m.on("resize", placeMarkers);
    m.on("load", () => { fitAll(false); placeMarkers(); });
    const ro = new ResizeObserver(() => { m.resize(); if (!fitted.current) fitAll(false); placeMarkers(); });
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); markers.current.clear(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { map.current?.setStyle(style(theme)); }, [theme]);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const d of fleet) {
      const s = d.live;
      if (d.status !== "approved" || s?.la == null || s.lo == null) continue;
      seen.add(d.id);
      let mk = markers.current.get(d.id);
      if (!mk) {
        mk = new maplibregl.Marker({ element: markerElement(() => select(d.id)), anchor: "top", offset: [0, -15] }).setLngLat([s.lo, s.la]).addTo(m);
        markers.current.set(d.id, mk);
      }
      mk.setLngLat([s.lo, s.la]);
      updateMarker(mk.getElement(), d, d.id === selected);
    }
    for (const [id, mk] of markers.current) if (!seen.has(id)) { mk.remove(); markers.current.delete(id); }
    if (!fitted.current) fitAll(false);
  }, [fleet, selected, select]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = fleet.find((d) => d.id === selected)?.live;
    if (s?.la != null && s.lo != null) map.current?.easeTo({ center: [s.lo, s.la], duration: 600 });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="map" role="application" aria-label="Map of vehicles" />;
}
