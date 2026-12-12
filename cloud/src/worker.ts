/** Cloudflare Workers entry point. */
import type { Env } from "./env";
import { createApp, type Deps } from "./app";
import { PgStore, connect } from "./adapters/postgres/PgStore";
import { DurableLiveHub, DurableRateGate } from "./adapters/cloudflare/DurableLiveHub";
import { geocoderFrom } from "./adapters/geocoder/fromEnv";

export { DeviceHub, FleetHub } from "./do/hubs";

function makeDeps(env: Env): Deps {
  const sql = connect(env.HYPERDRIVE.connectionString);
  const hub = new DurableLiveHub(env);
  return {
    store: new PgStore(sql),
    hub,
    jwtSecret: env.JWT_SECRET,
    provisionKeys: (env.PROVISION_KEYS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    bootstrapAdmin: env.BOOTSTRAP_ADMIN,
    corsOrigin: env.CORS_ORIGIN || "*",
    connectLive: (req, allowed) => hub.connectLive(req, allowed),
    geocoder: geocoderFrom(env),
    gate: new DurableRateGate(env),
    geocodePerMinute: Number(env.GEOCODER_PER_MIN || "4"),
    close: () => sql.end({ timeout: 2 }),
  };
}

const app = createApp((c) => makeDeps(c.env as unknown as Env));

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) => app.fetch(req, env, ctx),

  /** Daily: delete telemetry older than RETENTION_DAYS. */
  async scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
    const sql = connect(env.HYPERDRIVE.connectionString);
    ctx.waitUntil((async () => {
      try {
        const n = await new PgStore(sql).purgeOlderThan(Number(env.RETENTION_DAYS || "30"));
        console.log(`retention: deleted ${n} rows`);
      } finally { await sql.end({ timeout: 5 }); }
    })());
  },
} satisfies ExportedHandler<Env>;
