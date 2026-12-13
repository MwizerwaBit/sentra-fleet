/**
 * Node.js entry point for a VPS (no Cloudflare). Same routes, same database schema.
 *   DATABASE_URL=postgres://... JWT_SECRET=... PROVISION_KEYS=... node dist/server-node.js
 * Live state lives in this process (MemoryLiveHub); run ONE instance, or swap in a Redis-backed hub.
 */
import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { PgStore, connect } from "./adapters/postgres/PgStore";
import { MemoryLiveHub } from "./adapters/memory/MemoryLiveHub";
import { MemoryRateGate } from "./adapters/memory/MemoryRateGate";
import { geocoderFrom } from "./adapters/geocoder/fromEnv";

const env = process.env;
const sql = connect(env.DATABASE_URL ?? "postgres://localhost/sentra");
const store = new PgStore(sql);
const hub = new MemoryLiveHub(store);

// Rebuild hub state (tokens + configs) from the database at start.
for (const d of await store.listDevices()) await hub.provision(d.id, { tokenHash: d.tokenHash, config: d.config });

const flushS = Number(env.FLUSH_SECONDS ?? "60");
setInterval(() => hub.flush().catch((e) => console.error("flush failed", e)), flushS * 1000);
setInterval(() => store.purgeOlderThan(Number(env.RETENTION_DAYS ?? "30")).catch(console.error), 24 * 3600 * 1000);

const deps = {
  store, hub,
  jwtSecret: env.JWT_SECRET ?? "",
  provisionKeys: (env.PROVISION_KEYS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
  bootstrapAdmin: env.BOOTSTRAP_ADMIN,
  corsOrigin: env.CORS_ORIGIN ?? "*",
  geocoder: geocoderFrom(env),
  gate: new MemoryRateGate(),
  geocodePerMinute: Number(env.GEOCODER_PER_MIN ?? "4"),
};
if (deps.jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");

const app = createApp(() => deps);
const port = Number(env.PORT ?? "8787");
serve({ fetch: app.fetch, port });
console.log(`sentra-api listening on :${port}`);

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { await hub.flush().catch(() => {}); await sql.end(); process.exit(0); });
