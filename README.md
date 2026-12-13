# Sentra Fleet

Vehicle telemetry for fleets: **position, fuel level, ignition, cabin occupancy (later) and device health**,
sent over 4G (WiFi fallback) to a cloud platform with a live dashboard.

```
┌───────────── Sentra Box (vehicle) ─────────────┐        ┌──────────── Sentra Cloud ────────────┐      ┌─ Sentra Dashboard ─┐
│ ESP32 · NEO-6M GPS · Air780 4G · microSD        │ HTTPS  │ Cloudflare Workers (Hono)            │      │ React · movable    │
│ Fuel (analog sender  OR  OBD-II / CAN)          │──────▶ │ Durable Object per device (live)     │◀────▶│ widgets · map ·    │
│ Ignition · power monitor · 3 LEDs · 2 buttons   │ batch  │ Neon Postgres + TimescaleDB (history)│  WS  │ charts · health ·  │
│ SD offline queue · remote config · OTA          │        │ R2 (firmware, archive, map tiles)    │      │ settings · roles   │
└─────────────────────────────────────────────────┘        └──────────────────────────────────────┘      └────────────────────┘
```

## Repository layout

| Folder | What | Language / tools |
|---|---|---|
| [`firmware/`](firmware) | Device firmware. One class per hardware module or service. | C++17, PlatformIO, Arduino-ESP32 |
| [`shared/protocol/`](shared/protocol) | Device ↔ cloud message format (single source of truth). | JSON Schema, TypeScript, C++ header |
| [`cloud/`](cloud) | Ingest + API Worker, Durable Objects, database migrations, adapters. | TypeScript, Hono, Cloudflare Workers |
| [`dashboard/`](dashboard) | Web dashboard. | TypeScript, React, Vite, ECharts, MapLibre |
| [`hardware/`](hardware) | Schematic as code → KiCad netlist. Main board, power modules, OBD-II option. | Python, SKiDL, KiCad 8 |
| [`docs/`](docs) | Specifications, decisions (ADR), manuals. | Markdown / Word |

## Design rules

1. **Modules are independent.** Each firmware module, Worker route and dashboard widget can change without touching the others.
2. **Business logic never calls a vendor directly.** Cloudflare/Neon are reached only through adapter interfaces (`cloud/src/adapters`), so the same code can move to a VPS.
3. **The protocol is versioned** (`v` field). Old devices keep working when the cloud is updated.
4. **Raw data is kept.** The device sends raw and filtered fuel values; calibration and re-filtering happen in the cloud.
5. **Devices are untrusted until approved.** Each device has its own token; unknown devices stay *pending*.

## Status

| Part | State |
|---|---|
| Test board (perfboard) | Built, on bench |
| Firmware v0.1 | This repository |
| Cloud v0.1 | This repository (deploy with `wrangler`) |
| Dashboard v0.1 | This repository |
| PCB rev A | Netlist from `hardware/` → KiCad layout (next) |

**Deploy:** step-by-step guide with times → [`docs/DEPLOY.md`](docs/DEPLOY.md) (first time about 1.5–2.5 h, updates a few minutes).

See [`docs/README.md`](docs/README.md) for the document plan.
