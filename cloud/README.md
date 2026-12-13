# Sentra Cloud (API)

One codebase, two ways to run it:

| | Cloudflare (now, free) | VPS (later) |
|---|---|---|
| Entry | `src/worker.ts` | `src/server-node.ts` |
| Live state per box | `DeviceHub` Durable Object | `MemoryLiveHub` (one process) |
| Fleet live feed | `FleetHub` Durable Object (WebSocket) | polling `/api/live` |
| Database | Neon Postgres via Hyperdrive | any Postgres 14+ (TimescaleDB optional) |
| Files | R2 | MinIO / disk |

Routes (`src/app.ts`) only talk to the **ports** in `src/ports/index.ts`. Moving to a VPS changes adapters, not routes.

## Layout
```
src/
  app.ts                 all HTTP routes (device /v1, dashboard /api)
  worker.ts              Cloudflare entry + daily retention cron
  server-node.ts         Node entry for a VPS
  ports/                 interfaces: Store, LiveHub
  domain/                pure logic: fuel calibration, RBAC, crypto, ingest mapping
  auth/session.ts        JWT login sessions, permission middleware
  do/hubs.ts             DeviceHub + FleetHub Durable Objects
  adapters/postgres/     PgStore (postgres.js)
  adapters/cloudflare/   DurableLiveHub
  adapters/memory/       MemoryLiveHub, MemoryStore (tests/demo)
migrations/0001_init.sql
test/                    vitest: domain + full API flow
```

## Why the database stays inside the free plan
Each box's records wait in its Durable Object (SQLite) and are written to Postgres **once every `FLUSH_SECONDS` (900 s = 15 min)** in one insert, or sooner when 400 rows pile up. The live map never reads Postgres — it reads `FleetHub`. So Neon's compute wakes ~4 times an hour, not on every upload.

## Place names
Positions are turned into names ("KN 5 Rd, Kimihurura, Kigali") by a Nominatim-compatible geocoder, cached forever per ~110 m in the `places` table.
Default: public OpenStreetMap Nominatim, limited to `GEOCODER_PER_MIN` (4) new lookups per minute across the whole system (FleetHub rate gate) — fine for the test phase and small fleets.
Their policy discourages regular use by apps, so for a growing fleet set `GEOCODER_URL` to your own Nominatim with the Rwanda extract (small, runs on the VPS) or a provider. `off` = cached names only.

## Security
- Box tokens: `<deviceId>.<32 random bytes>`; only the SHA-256 is stored. New token on every approved register; old one stops working. Admin can revoke.
- New boxes need a provision key **and** admin approval.
- Users: PBKDF2-SHA256 passwords, 12 h JWT, roles `admin` / `operator` / `viewer` (see `domain/rbac.ts`). Viewers only see assigned vehicles.
- Every admin action and login is written to `audit_log`; WiFi passwords are masked.

## Deploy on Cloudflare
```bash
npm install                                  # at repo root
cd cloud
# 1. Neon: create project (region near Europe), copy the DIRECT connection string
DATABASE_URL='postgres://...' npm run db:migrate
# 2. Hyperdrive + R2
npx wrangler hyperdrive create sentra-db --connection-string='postgres://...'   # put id in wrangler.toml
npx wrangler r2 bucket create sentra-files
# 3. Secrets
npx wrangler secret put JWT_SECRET           # 40+ random chars
npx wrangler secret put PROVISION_KEYS       # same value as SENTRA_PROVISION_KEY in firmware secrets.h
npx wrangler secret put BOOTSTRAP_ADMIN      # you@example.com:a-long-password (used only while no users exist)
npm run deploy
```
Local: copy `.dev.vars.example` to `.dev.vars`, then `npm run dev`.

## Run on a VPS
```bash
DATABASE_URL=postgres://... JWT_SECRET=... PROVISION_KEYS=... BOOTSTRAP_ADMIN=... npm run start:node
```

## Tests
`npm test` · `npm run typecheck`
