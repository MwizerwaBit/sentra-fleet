/**
 * Route trail of the selected vehicle on the map, coloured like the charts:
 *   accent line = recorded and sent normally · amber = kept on the card during an outage and sent late ·
 *   grey dashed = no data between two points (the box recorded nothing).
 * Map layers only; the widget decides what to show and when.
 */
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import type { TrackPoint } from "../lib/api";
import type { Tokens } from "../theme/ThemeProvider";

type Kind = "ok" | "late" | "gap";
const SRC = "trail", FOCUS = "trail-focus";

/** Lines split where the colour changes; neighbouring pieces share their boundary point so the line is unbroken. */
export function trailGeoJson(pts: TrackPoint[]): FeatureCollection {
  const features: Feature[] = [];
  const line = (kind: Kind, coords: [number, number][]) =>
    coords.length > 1 && features.push({ type: "Feature", properties: { kind }, geometry: { type: "LineString", coordinates: coords } });
  let kind: Kind | null = null;
  let run: [number, number][] = [];
  pts.forEach((p, i) => {
    const c: [number, number] = [p.lon, p.lat];
    if (i && p.gap) {
      line(kind!, run);
      line("gap", [run[run.length - 1], c]);
      kind = p.late ? "late" : "ok";
      run = [c];
      return;
    }
    const k: Kind = p.late ? "late" : "ok";
    if (kind && k !== kind) { line(kind, run); run = [run[run.length - 1]]; }
    kind = k;
    run.push(c);
  });
  if (kind) line(kind, run);
  if (pts.length) features.push({ type: "Feature", properties: { kind: "start" }, geometry: { type: "Point", coordinates: [pts[0].lon, pts[0].lat] } });
  return { type: "FeatureCollection", features };
}

/** Add (or refresh) the trail layers. Safe to call again after a style change, which removes custom layers. */
export function drawTrail(m: MlMap, pts: TrackPoint[], t: Tokens) {
  try { addTrail(m, pts, t); } catch { /* style still loading: the "style.load" handler draws it */ }
}

function addTrail(m: MlMap, pts: TrackPoint[], t: Tokens) {
  const data = trailGeoJson(pts);
  const src = m.getSource(SRC) as GeoJSONSource | undefined;
  if (src) src.setData(data);
  else {
    m.addSource(SRC, { type: "geojson", data });
    m.addSource(FOCUS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const lineKinds = ["match", ["get", "kind"], "late", t.late, "gap", t.muted, t.accent] as any;
    m.addLayer({ id: "trail-casing", type: "line", source: SRC, filter: ["in", ["get", "kind"], ["literal", ["ok", "late"]]],
      layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": t.surface, "line-width": 7, "line-opacity": 0.9 } });
    m.addLayer({ id: "trail-line", type: "line", source: SRC, filter: ["in", ["get", "kind"], ["literal", ["ok", "late"]]],
      layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": lineKinds, "line-width": 4 } });
    m.addLayer({ id: "trail-gap", type: "line", source: SRC, filter: ["==", ["get", "kind"], "gap"],
      paint: { "line-color": t.muted, "line-width": 2.5, "line-dasharray": [1.5, 2] } });
    m.addLayer({ id: "trail-start", type: "circle", source: SRC, filter: ["==", ["get", "kind"], "start"],
      paint: { "circle-radius": 5, "circle-color": t.surface, "circle-stroke-color": t.accent, "circle-stroke-width": 3 } });
    m.addLayer({ id: "trail-focus", type: "circle", source: FOCUS,
      paint: { "circle-radius": 7, "circle-color": t.accent, "circle-stroke-color": t.surface, "circle-stroke-width": 3 } });
  }
}

/** Highlight one point (hovered, clicked or picked on a chart); null clears it. */
export function markTrailPoint(m: MlMap, p: TrackPoint | null) {
  const src = m.getSource(FOCUS) as GeoJSONSource | undefined;
  src?.setData({ type: "FeatureCollection", features: p ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [p.lon, p.lat] } }] : [] });
}

/** Trail point nearest to a screen position, if within maxPx. */
export function pointNear(m: MlMap, pts: TrackPoint[], x: number, y: number, maxPx = 14): number {
  let best = -1, bestD = maxPx * maxPx;
  for (let i = 0; i < pts.length; i++) {
    const s = m.project([pts[i].lon, pts[i].lat]);
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d <= bestD) { best = i; bestD = d; }   // "<=": the latest point wins where the car stood still
  }
  return best;
}
