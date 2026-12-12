import type { DeviceHub, FleetHub } from "./do/hubs";

export interface Env {
  DEVICE_HUB: DurableObjectNamespace<DeviceHub>;
  FLEET_HUB: DurableObjectNamespace<FleetHub>;
  HYPERDRIVE: Hyperdrive;
  FILES: R2Bucket;
  FLUSH_SECONDS: string;
  RETENTION_DAYS: string;
  CORS_ORIGIN: string;
  JWT_SECRET: string;
  PROVISION_KEYS: string;
  BOOTSTRAP_ADMIN?: string;
}
