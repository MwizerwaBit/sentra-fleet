/** Offline geocoder for tests and the demo: the nearest name from a fixed list (no network). */
import type { Geocoder, LatLon } from "../../ports";

export class TableGeocoder implements Geocoder {
  readonly source = "table";
  readonly attribution = "Demo place names";
  calls = 0;
  constructor(private places: { lat: number; lon: number; name: string }[]) {}

  async reverse({ lat, lon }: LatLon) {
    this.calls++;
    let best = this.places[0], bestD = Infinity;
    for (const p of this.places) {
      const d = (p.lat - lat) ** 2 + (p.lon - lon) ** 2;
      if (d < bestD) { best = p; bestD = d; }
    }
    return best ? { short: best.name, full: `${best.name}, Rwanda` } : null;
  }
}

/** Kigali neighbourhood centres (approximate), for demo data. */
export const KIGALI_PLACES = [
  { lat: -1.9441, lon: 30.0619, name: "KN 4 Ave, Nyarugenge, Kigali" },
  { lat: -1.9536, lon: 30.0606, name: "KN 2 Ave, Kiyovu, Kigali" },
  { lat: -1.9706, lon: 30.1044, name: "KK 15 Rd, Kicukiro, Kigali" },
  { lat: -1.9355, lon: 30.0928, name: "KG 7 Ave, Kimihurura, Kigali" },
  { lat: -1.9578, lon: 30.1127, name: "KG 11 Ave, Remera, Kigali" },
  { lat: -1.9300, lon: 30.0600, name: "KN 8 Ave, Gisozi, Kigali" },
  { lat: -1.9800, lon: 30.0450, name: "KN 3 Rd, Nyamirambo, Kigali" },
];
