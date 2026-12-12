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

  useEffect(() => {
    if (!el.current) return;
    map.current = new maplibregl.Map({ container: el.current, style: STYLE, center: KIGALI, zoom: 11, attributionControl: { compact: true } });
    map.current.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    const ro = new ResizeObserver(() => map.current?.resize());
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
        const node = document.createElement("div");
        node.className = "veh";
        node.onclick = () => select(d.id);
        mk = new maplibregl.Marker({ element: node, rotationAlignment: "map" }).setLngLat([s.lo, s.la]).addTo(m);
        markers.current.set(d.id, mk);
      }
      mk.setLngLat([s.lo, s.la]).setRotation(s.hd ?? 0);
      const node = mk.getElement();
      node.dataset.state = s.ig ? ((s.sp ?? 0) > 3 ? "drv" : "idle") : "off";
      node.dataset.fresh = freshness(s.at);
      node.classList.toggle("sel", d.id === selected);
      node.title = `${d.name}\n${s.sp ?? 0} km/h · ${s.litres != null ? s.litres.toFixed(0) + " L" : "fuel n/a"}`;
    }
    for (const [id, mk] of markers.current) if (!seen.has(id)) { mk.remove(); markers.current.delete(id); }
    if (!fitted.current && !bounds.isEmpty()) {
      m.fitBounds(bounds, { padding: 60, maxZoom: 15, duration: 0 });
      fitted.current = true;
    }
  }, [fleet, selected, select]);

  useEffect(() => {
    const s = fleet.find((d) => d.id === selected)?.live;
    if (s?.la != null && s.lo != null) map.current?.easeTo({ center: [s.lo, s.la], duration: 600 });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={el} className="map" />;
}
