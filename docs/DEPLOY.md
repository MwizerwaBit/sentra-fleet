# Deploy Sentra Fleet

From an empty laptop to a car on the map. Cloud on **Cloudflare** (API) + **Neon** (database), dashboard on **Cloudflare Pages**, firmware flashed with **PlatformIO**. All free tiers are enough for a small fleet.

| | First time | Later updates |
|---|---|---|
| Accounts + tools (steps 1–2) | 30–45 min | — |
| Database (step 3) | 10 min | new migration: 1 min |
| API (steps 4–5) | 20 min | `npm run deploy`: 1 min |
| Dashboard (steps 6–7) | 10 min | 2 min |
| First box (steps 8–10) | 20–30 min (first build downloads ~300 MB) | flash: 2 min |
| **Total** | **about 1.5–2.5 h** | **a few minutes** |

Calibrating the tank (step 11) is extra: one fill-up, about 30–60 min.

Commands are for a terminal (Windows: PowerShell or Git Bash). Replace everything in `<ANGLE BRACKETS>`.

---

## 1. Accounts (10–15 min)

1. **GitHub** — you have it. The code: `https://github.com/MwizerwaBit/sentra-fleet` (branch `feature/foundation` until merged).
2. **Cloudflare** — https://dash.cloudflare.com/sign-up. Free plan. No card needed (R2 is not used yet).
3. **Neon** — https://neon.tech, sign in with GitHub. Free plan.

## 2. Tools on your laptop (20–30 min)

| Tool | Get it | Check |
|---|---|---|
| Node.js 20 or newer | https://nodejs.org (LTS) | `node -v` → v20+ |
| Git | https://git-scm.com | `git --version` |
| VS Code + PlatformIO extension | https://code.visualstudio.com → Extensions → "PlatformIO IDE" | PlatformIO icon in the sidebar |
| USB driver for the ESP32 board (CP210x or CH340) | the board seller's page | the board shows up as a COM / tty port |

```bash
git clone https://github.com/MwizerwaBit/sentra-fleet.git
cd sentra-fleet
git checkout feature/foundation      # skip once merged into main
npm install                          # 2–4 min
```

## 3. Database — Neon (10 min)

1. Neon → **New project** → name `sentra`, region **AWS Europe (Frankfurt)** (closest to Rwanda), Postgres 16 or 17.
2. **Connect** → turn **Connection pooling OFF** → copy the string (`postgres://…?sslmode=require`). This is the *direct* string; use it in steps 3 and 4.
3. Create the tables:

```bash
cd cloud
# macOS / Linux / Git Bash:
DATABASE_URL="<NEON DIRECT STRING>" npm run db:migrate
# PowerShell:
$env:DATABASE_URL="<NEON DIRECT STRING>"; npm run db:migrate
```

Expected last line: `migrations up to date`.

## 4. API — Cloudflare Worker (10 min)

```bash
cd cloud
npx wrangler login                                   # opens the browser, click Allow
npx wrangler hyperdrive create sentra-db --connection-string="<NEON DIRECT STRING>"
```

Copy the `id` it prints into `cloud/wrangler.toml`:

```toml
[[hyperdrive]]
binding = "HYPERDRIVE"
id = "<THE ID>"
```

## 5. Secrets + first deploy (10 min)

Make two random values (run twice, keep both somewhere safe, e.g. a password manager):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

```bash
npx wrangler secret put JWT_SECRET          # paste random value #1 (signs logins)
npx wrangler secret put PROVISION_KEYS      # paste random value #2 (lets new boxes ask to join; goes into the firmware)
npx wrangler secret put BOOTSTRAP_ADMIN     # type: you@example.com:<a strong password>   (first login only)
npm run deploy
```

> The first `secret put` may ask to create the Worker — answer **yes**.

The deploy prints your API address, e.g. `https://sentra-api.<you>.workers.dev`. Open it in a browser:
`{"name":"sentra-api","protocol":1}` means it runs.

## 6. Dashboard — Cloudflare Pages (5 min)

```bash
cd ../dashboard
# macOS / Linux / Git Bash:
VITE_API_URL="https://sentra-api.<you>.workers.dev" npm run build
# PowerShell:
$env:VITE_API_URL="https://sentra-api.<you>.workers.dev"; npm run build

npx wrangler pages deploy dist --project-name sentra-dashboard
```

It prints the dashboard address, e.g. `https://sentra-dashboard.pages.dev`.

## 7. Lock the API to your dashboard + first login (5 min)

1. In `cloud/wrangler.toml` set `CORS_ORIGIN = "https://sentra-dashboard.pages.dev"`, then `cd ../cloud && npm run deploy`.
2. Open the dashboard → sign in with the email and password from `BOOTSTRAP_ADMIN`.
3. **Users** → change your password / add people. Roles: admin (everything), manager (settings, calibration), viewer (chosen vehicles only).

*(Optional: your own domain — Cloudflare → Workers & Pages → the project → Custom domains.)*

## 8. Firmware settings (5 min)

```bash
cd ../firmware
cp include/secrets.h.example include/secrets.h      # secrets.h is never committed
```

Edit `include/secrets.h`:

```c
#define SENTRA_SERVER_URL    "https://sentra-api.<you>.workers.dev"
#define SENTRA_PROVISION_KEY "<random value #2 from step 5>"
#define SENTRA_DEFAULT_APN   "internet"        // MTN and Airtel Rwanda
#define SENTRA_SETUP_PASS    "<hotspot password for setup>"
```

## 9. Flash the box (10–20 min the first time)

1. Plug the ESP32 by USB. In VS Code open the `firmware` folder.
2. PlatformIO → **Project Tasks** → environment:
   - `proto_a` = perfboard test box · `pcb_a` = PCB rev A.
3. **Upload and Monitor**. The first build downloads the ESP32 toolchain (~300 MB, 5–15 min). Later uploads take ~1 min.

Command-line equivalent: `pio run -e proto_a -t upload -t monitor`.
In the monitor you should see `Sentra Box 0.1.0`, then the 4G connection and `pending approval`.

## 10. Approve the box and name it (2 min)

Dashboard → the new box appears as **Waiting approval** → **Approve** → open the vehicle (**Settings, calibration & commands**) → set the **plate** (e.g. `RAD 123 A`) and name at the top.
Within a minute the car shows on the map.

## 11. Calibrate the tank (30–60 min, once per vehicle)

Vehicle page → **Calibration**: start nearly empty; after each fuel step (e.g. 10 L) wait ~1 min, type **Litres in tank now**, press **Add current reading**; at the end **Save calibration**. Full guide: SF-DOC-12 (docs/word).

---

## Alternative: deploy from GitHub (Cloudflare builds on every push)

Instead of `npm run deploy` / `pages deploy` from your laptop, Cloudflare can build from the repo. Do steps 1–5 first (database, Hyperdrive, secrets), then:

1. **Commit the Hyperdrive id**: put the id from step 4 in `cloud/wrangler.toml` on `main` (it is not a secret).
2. **API** — Workers & Pages → Create → **Import a repository** → `sentra-fleet`. Project name **`sentra-api`** (must match `name` in `wrangler.toml`).
   - **Root directory: `cloud`** ← without it the build fails with *"detection logic has been run in the root of a workspace"*.
   - Build command: *(empty)* · Deploy command: `npx wrangler deploy`.
3. **Dashboard** — Workers & Pages → Create → **Pages** → Import `sentra-fleet`:
   - Root directory: `dashboard` · Build command: `npm run build` · Output directory: `dist`.
   - Environment variable: `VITE_API_URL` = your API address.
4. Then step 7 (CORS) — commit `CORS_ORIGIN`, the push redeploys.

---

## Updating later

| What changed | Run | Time |
|---|---|---|
| Cloud code | `cd cloud && npm run deploy` | ~1 min |
| New file in `cloud/migrations/` | `DATABASE_URL=… npm run db:migrate`, then deploy | ~1 min |
| Dashboard | build with `VITE_API_URL` (step 6) + `pages deploy` | ~2 min |
| Firmware | PlatformIO **Upload** with the box on USB (over-the-air from the dashboard: planned) | ~1 min |

## Free-tier limits (enough for ~20–30 vehicles)

- Workers: 100 000 requests/day. One car ≈ 150 uploads/day parked + 60/h driving.
- Hyperdrive: 100 000 database queries/day. Each vehicle writes in batches every 15 min.
- Neon: 0.5 GB storage. Detailed records are kept 30 days (`RETENTION_DAYS`).
- Larger fleet: Workers Paid ($5/month) and a Neon paid plan; no code change.

## If something fails

| Symptom | Fix |
|---|---|
| `db:migrate` → connection error | Use the **direct** (non-pooled) Neon string, with `?sslmode=require`. |
| Deploy → "Hyperdrive id not found" | The `id` in `wrangler.toml` must be the one from step 4. |
| Dashboard → "Cannot reach the server" | `VITE_API_URL` wrong at build time, or `CORS_ORIGIN` ≠ the dashboard address. Rebuild/redeploy. |
| Login fails the first time | `BOOTSTRAP_ADMIN` must be `email:password`, set **before** the first login. |
| Box monitor shows `rejected` | `SENTRA_PROVISION_KEY` ≠ `PROVISION_KEYS` (or the box was rejected in the dashboard). Fix, flash again. |
| Box never connects | SIM data bundle, APN `internet`, antenna. Leaflet SF-QG-02 (Troubleshooting). |
