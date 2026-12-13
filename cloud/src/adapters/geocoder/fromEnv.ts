import type { Geocoder } from "../../ports";
import { NominatimGeocoder } from "./NominatimGeocoder";

/** Geocoder from settings. Default: public OpenStreetMap Nominatim (small fleets only). "off" = cached names only. */
export function geocoderFrom(env: { GEOCODER_URL?: string; GEOCODER_CONTACT?: string }): Geocoder | null {
  const url = env.GEOCODER_URL || "https://nominatim.openstreetmap.org";
  if (url === "off") return null;
  const contact = env.GEOCODER_CONTACT || "https://github.com/MwizerwaBit/sentra-fleet";
  return new NominatimGeocoder(url, `SentraFleet/0.1 (${contact})`);
}
