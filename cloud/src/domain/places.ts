/**
 * Place names for positions ("KN 5 Rd, Kimihurura").
 * Every name is cached per ~110 m grid cell forever, and new lookups go through a system-wide rate gate,
 * so a public geocoder (OpenStreetMap Nominatim: max 1 request/s, no regular bulk use) is respected.
 * Names that are not known yet come back as null and appear on a later refresh.
 */
import type { Geocoder, LatLon, Place, PlaceStore, RateGate } from "../ports";

/** Grid cell of ~110 m (3 decimals). Positions closer than that share one name. */
export function placeKey(p: LatLon): string {
  return `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
}

/** Short, readable name from a Nominatim `address` object: road, area, town. */
export function shortAddress(a: Record<string, string | undefined>): string | null {
  const road = a.road ?? a.pedestrian ?? a.footway ?? a.path;
  const area = a.neighbourhood ?? a.suburb ?? a.quarter ?? a.hamlet ?? a.village;
  const town = a.city ?? a.town ?? a.municipality ?? a.city_district ?? a.county ?? a.state_district;
  const parts = [road, area, area && area === town ? undefined : town].filter((x): x is string => !!x);
  return parts.length ? [...new Set(parts)].slice(0, 3).join(", ") : null;
}

export interface PlaceOptions { maxLookupsPerCall: number; perMinute: number }

export class PlaceService {
  constructor(
    private store: PlaceStore,
    private geocoder: Geocoder | null,
    private gate: RateGate | null,
    private opts: PlaceOptions = { maxLookupsPerCall: 2, perMinute: 4 },
  ) {}

  get attribution(): string | null { return this.geocoder?.attribution ?? null; }

  /** Names for many positions at once (same order). Unknown cells are looked up within the limits. */
  async names(points: (LatLon | null | undefined)[]): Promise<(string | null)[]> {
    const keys = points.map((p) => (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? placeKey(p) : null));
    const unique = [...new Set(keys.filter((k): k is string => !!k))];
    if (!unique.length) return keys.map(() => null);
    const known = await this.store.getPlaces(unique);

    if (this.geocoder && this.gate) {
      const fresh: Place[] = [];
      const missing = unique.filter((k) => !known.has(k)).slice(0, this.opts.maxLookupsPerCall);
      for (const key of missing) {
        if (!(await this.gate.take(`geocode:${this.geocoder.source}`, this.opts.perMinute))) break;
        const [lat, lon] = key.split(",").map(Number);
        try {
          const r = await this.geocoder.reverse({ lat, lon });
          if (r) {
            const place = { key, short: r.short, full: r.full, source: this.geocoder.source };
            known.set(key, place);
            fresh.push(place);
          }
        } catch (e) {
          console.warn("geocoder failed", (e as Error).message);
          break;   // service down: stop for this call, try again later
        }
      }
      if (fresh.length) await this.store.putPlaces(fresh);
    }
    return keys.map((k) => (k ? known.get(k)?.short ?? null : null));
  }
}
