/**
 * Reverse geocoding with any Nominatim-compatible server:
 *  - public OpenStreetMap (https://nominatim.openstreetmap.org) — small fleets / test phase only:
 *    max 1 request/s, identify the app, cache results, show "© OpenStreetMap contributors";
 *  - your own Nominatim with the Rwanda extract (VPS) — no limits;
 *  - LocationIQ or similar (Nominatim-compatible, with an API key in the URL query).
 */
import type { Geocoder, LatLon } from "../../ports";
import { shortAddress } from "../../domain/places";

export class NominatimGeocoder implements Geocoder {
  readonly source: string;
  readonly attribution = "Place names © OpenStreetMap contributors";

  constructor(private baseUrl: string, private userAgent: string, private language = "en") {
    this.source = new URL(baseUrl).host;
  }

  async reverse({ lat, lon }: LatLon) {
    const url = new URL("/reverse", this.baseUrl);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", lat.toFixed(5));
    url.searchParams.set("lon", lon.toFixed(5));
    url.searchParams.set("zoom", "17");          // street level
    url.searchParams.set("addressdetails", "1");
    const res = await fetch(url, { headers: { "User-Agent": this.userAgent, "Accept-Language": this.language } });
    if (!res.ok) throw new Error(`geocoder HTTP ${res.status}`);
    const j = (await res.json()) as { display_name?: string; address?: Record<string, string> };
    const short = j.address ? shortAddress(j.address) : null;
    if (!short || !j.display_name) return null;
    return { short, full: j.display_name };
  }
}
