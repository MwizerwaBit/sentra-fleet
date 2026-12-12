import type { DeviceHub, FleetHub } from "./do/hubs";

export interface Env {
  DEVICE_HUB: DurableObjectNamespace<DeviceHub>;
  FLEET_HUB: DurableObjectNamespace<FleetHub>;
  HYPERDRIVE: Hyperdrive;
  /** Not used yet (firmware images later). */
  FILES?: R2Bucket;
  FLUSH_SECONDS: string;
  RETENTION_DAYS: string;
  CORS_ORIGIN: string;
  JWT_SECRET: string;
  PROVISION_KEYS: string;
  BOOTSTRAP_ADMIN?: string;
  /** Nominatim-compatible server for place names; "off" disables new lookups. */
  GEOCODER_URL?: string;
  GEOCODER_PER_MIN?: string;
  /** Contact shown to the geocoder operator in the User-Agent (OSM policy). */
  GEOCODER_CONTACT?: string;
}
