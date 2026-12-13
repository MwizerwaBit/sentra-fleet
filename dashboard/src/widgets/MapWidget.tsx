/**
 * Live map. Every vehicle is a coloured pin (state) with its plate number as a tag, so many vehicles
 * can be told apart at a glance. Tiles follow the light/dark theme (Esri Canvas, no API key).
 * The selected vehicle's route trail shows where it passed (also while offline: data kept on the card);
 * hover or click any point of it for time, speed, fuel and battery there.
 * Clicking a vehicle shows its latest reading (the same values as the vehicle tiles); the trail ends at
 * the last GPS position, which can be older (GPS checked every 5 min while parked, none indoors).
 */
import { useEffect, useRef, useState } from "react";
import maplibregl, { type Map as MlMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WidgetProps } from "./types";
import { api, type DeviceSummary, type TrackPoint } from "../lib/api";
import { freshness } from "../lib/fleet";
import { vehicleState } from "../lib/text";
import { Segmented, vehicleLabel } from "../components/ui";
import { useTheme, useTokens, type ThemeName } from "../theme/ThemeProvider";
import { drawTrail, markTrailPoint, pointNear } from "./routeTrail";
import { RANGES, useTick, useTrack } from "./data";
import { nearestIndex, pointInfoHtml } from "../lib/pointInfo";

const TRAILS = ["Off", "1h", "6h", "24h", "7d"] as const;
type Trail = (typeof TRAILS)[number];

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
  root.onclick = (e) => { e.stopPropagation(); onClick(); };   // not also a click on the trail below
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

export function MapWidget({ fleet, selected, select, focus, setFocus }: WidgetProps) {
  const { theme } = useTheme();
  const t = useTokens();
  const [trail, setTrail] = useState<Trail>("24h");
  const { data: track } = useTrack(selected, trail === "Off" ? 0 : RANGES[trail], useTick(fleet, selected));
  const trackRef = useRef<TrackPoint[]>([]);
  trackRef.current = selected && trail !== "Off" ? track : [];
  const tokensRef = useRef(t);
  tokensRef.current = t;
  const popup = useRef<maplibregl.Popup | null>(null);
  const pinned = useRef<number>(-1);          // index of the clicked point (popup stays open), -1 = none
  const fitTrail = useRef(true);              // fit the view to the next trail that arrives
  const lastTrack = useRef(track);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const fleetRef = useRef(fleet);
  fleetRef.current = fleet;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const showRef = useRef<(i: number) => void>(() => {});
  const unpinRef = useRef<() => void>(() => {});
  const liveShown = useRef<string | null>(null);   // vehicle whose latest reading is in the popup
  const showLiveRef = useRef<(id: string) => void>(() => {});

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
    m.on("style.load", () => drawTrail(m, trackRef.current, tokensRef.current));   // theme change removes custom layers
    popup.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "trail-popup", offset: 12, maxWidth: "260px" });
    const show = (i: number, place?: string | null) => {
      const p = trackRef.current[i];
      if (!p) return;
      liveShown.current = null;
      markTrailPoint(m, p);
      const live = fleetRef.current.find((d) => d.id === selectedRef.current)?.live;
      const older = i === trackRef.current.length - 1 && live?.t != null && live.t * 1000 - Date.parse(p.ts) > 120_000;
      const hint = older ? "Last GPS position. Tap the vehicle for its latest reading."
        : pinned.current === i ? undefined : "Click to keep open and see the place";
      popup.current!.setLngLat([p.lon, p.lat]).setHTML(pointInfoHtml({ ...p, place }, { hint })).addTo(m);
    };
    const unpin = () => { pinned.current = -1; liveShown.current = null; popup.current!.remove(); markTrailPoint(m, null); };
    showLiveRef.current = (id) => {
      const d = fleetRef.current.find((x) => x.id === id), s = d?.live;
      if (!d || !s || s.la == null || s.lo == null) return;
      pinned.current = -1;
      liveShown.current = id;
      markTrailPoint(m, null);
      popup.current!.setLngLat([s.lo, s.la]).setHTML(pointInfoHtml({
        title: `Latest reading · ${vehicleLabel(d)}`, ts: new Date((s.t ?? s.at / 1000) * 1000).toISOString(),
        speed: s.sp, litres: s.litres, raw: s.ff ?? s.fr, ign: s.ig, vbat: s.vb, place: d.place,
      })).addTo(m);
    };
    m.getCanvas().addEventListener("mouseleave", () => { if (pinned.current < 0 && !liveShown.current) { popup.current!.remove(); markTrailPoint(m, null); } });
    m.on("mousemove", (e) => {
      if (pinned.current >= 0 || liveShown.current) return;
      const i = pointNear(m, trackRef.current, e.point.x, e.point.y);
      m.getCanvas().style.cursor = i >= 0 ? "pointer" : "";
      if (i >= 0) show(i); else { popup.current!.remove(); markTrailPoint(m, null); }
    });
    m.on("click", (e) => {
      const i = pointNear(m, trackRef.current, e.point.x, e.point.y);
      if (i < 0) return unpin();
      const p = trackRef.current[i];
      pinned.current = i;
      show(i);
      setFocus({ dev: selectedRef.current!, ts: p.ts, from: "map" });
      api.place(p.lat, p.lon).then((r) => pinned.current === i && show(i, r.place)).catch(() => {});
    });
    showRef.current = (i) => { pinned.current = i; show(i); };
    unpinRef.current = unpin;
    const ro = new ResizeObserver(() => { m.resize(); if (!fitted.current) fitAll(false); placeMarkers(); });
    ro.observe(el.current);
    return () => { ro.disconnect(); m.remove(); markers.current.clear(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const styledAs = useRef(theme);
  useEffect(() => {
    if (styledAs.current === theme) return;   // the map was created with this theme
    styledAs.current = theme;
    map.current?.setStyle(style(theme));
  }, [theme]);

  // Trail: redraw when it changes; fit the view to it when it arrives for a newly picked vehicle or range.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (pinned.current >= trackRef.current.length) unpinRef.current();
    drawTrail(m, trackRef.current, t);
    const fresh = lastTrack.current !== track;
    lastTrack.current = track;
    if (fresh && fitTrail.current && trackRef.current.length > 1) {
      fitTrail.current = false;
      const b = new maplibregl.LngLatBounds();
      for (const p of trackRef.current) b.extend([p.lon, p.lat]);
      m.fitBounds(b, { padding: { top: 100, bottom: 40, left: 40, right: 70 }, maxZoom: 16, duration: 600 });
    }
  }, [track, trail, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  // A moment picked on a chart: show it on the trail.
  useEffect(() => {
    const m = map.current, pts = trackRef.current;
    if (!m || !focus || focus.from !== "chart" || focus.dev !== selected || !pts.length) return;
    const i = nearestIndex(pts, Date.parse(focus.ts));
    if (Math.abs(Date.parse(pts[i].ts) - Date.parse(focus.ts)) > 10 * 60_000) return;
    showRef.current(i);
    m.easeTo({ center: [pts[i].lon, pts[i].lat], zoom: Math.max(m.getZoom(), 14), duration: 600 });
  }, [focus, track]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (liveShown.current !== selected) unpinRef.current(); fitTrail.current = true; }, [selected]);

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
        const id = d.id;
        mk = new maplibregl.Marker({ element: markerElement(() => { select(id); showLiveRef.current(id); }), anchor: "top", offset: [0, -15] }).setLngLat([s.lo, s.la]).addTo(m);
        markers.current.set(d.id, mk);
      }
      mk.setLngLat([s.lo, s.la]);
      updateMarker(mk.getElement(), d, d.id === selected);
      if (liveShown.current === d.id) showLiveRef.current(d.id);   // keep the open popup current
    }
    for (const [id, mk] of markers.current) if (!seen.has(id)) { mk.remove(); markers.current.delete(id); }
    if (!fitted.current) fitAll(false);
  }, [fleet, selected, select]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = fleet.find((d) => d.id === selected)?.live;
    if (s?.la != null && s.lo != null) map.current?.easeTo({ center: [s.lo, s.la], duration: 600 });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const label = fleet.find((d) => d.id === selected);
  return (
    <div className="map-wrap">
      <div ref={el} className="map" role="application" aria-label="Map of vehicles and route trail" />
      {selected && (
        <div className="map-overlay">
          <span className="small muted">Route{label ? ` · ${vehicleLabel(label)}` : ""}</span>
          <Segmented value={trail} options={TRAILS} onChange={(v) => { fitTrail.current = v !== "Off"; setTrail(v); }} />
          {trail !== "Off" && (
            <span className="map-legend small">
              <i className="lg lg-ok" />Sent live <i className="lg lg-late" />Sent late <i className="lg lg-gap" />No data
            </span>
          )}
        </div>
      )}
    </div>
  );
}
