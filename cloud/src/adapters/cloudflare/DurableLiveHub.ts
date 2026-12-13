import type { Command, DeviceConfig, IngestBatch } from "@sentra/protocol";
import type { Env } from "../../env";
import type { EventRow, IngestOutcome, LiveHub, LiveSummary, RateGate, TelemetryRow } from "../../ports";
import type { IngestMeta } from "../../domain/ingest";

/** LiveHub on Cloudflare Durable Objects. */
export class DurableLiveHub implements LiveHub {
  constructor(private env: Env) {}
  private device(dev: string) { return this.env.DEVICE_HUB.get(this.env.DEVICE_HUB.idFromName(dev)); }
  private fleet() { return this.env.FLEET_HUB.get(this.env.FLEET_HUB.idFromName("fleet")); }

  ingest(batch: IngestBatch, tokenHash: string, meta?: IngestMeta): Promise<IngestOutcome> {
    return this.device(batch.dev).ingest(batch, tokenHash, meta) as Promise<IngestOutcome>;
  }
  deviceConfig(dev: string, tokenHash: string): Promise<DeviceConfig | null> {
    return this.device(dev).deviceConfig(tokenHash) as Promise<DeviceConfig | null>;
  }
  async provision(dev: string, p: { tokenHash?: string | null; config?: DeviceConfig }): Promise<void> {
    await this.device(dev).provision(dev, p);
  }
  async queueCommand(dev: string, cmd: Command): Promise<void> {
    await this.device(dev).queueCommand(cmd);
  }
  fleetSnapshot(): Promise<LiveSummary[]> {
    return this.fleet().snapshot() as Promise<LiveSummary[]>;
  }
  async unsaved(dev: string): Promise<{ records: TelemetryRow[]; events: EventRow[] }> {
    const u = (await this.device(dev).unsaved()) as { records: any[]; events: any[] };
    const date = <T extends { ts: unknown }>(o: T) => ({ ...o, ts: new Date(o.ts as string) });
    return { records: u.records.map((r) => ({ ...date(r), receivedAt: new Date(r.receivedAt) })), events: u.events.map(date) };
  }
  /** Forward an authenticated WebSocket upgrade to the FleetHub. */
  connectLive(req: Request, allowed: string[] | null): Promise<Response> {
    const h = new Headers(req.headers);
    if (allowed) h.set("X-Allowed-Devices", JSON.stringify(allowed));
    return this.fleet().fetch(new Request(req.url, { headers: h }));
  }
}

/** RateGate shared by every Worker instance, kept in the FleetHub Durable Object. */
export class DurableRateGate implements RateGate {
  constructor(private env: Env) {}
  take(name: string, perMinute: number): Promise<boolean> {
    return this.env.FLEET_HUB.get(this.env.FLEET_HUB.idFromName("fleet")).take(name, perMinute) as Promise<boolean>;
  }
}
