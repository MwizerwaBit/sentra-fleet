# Sentra Dashboard

React + Vite. Widgets on a movable, resizable grid (react-grid-layout), charts (ECharts), map (MapLibre with free Esri tiles).

```bash
npm install            # at repo root
cd dashboard
cp .env.example .env   # VITE_API_URL = your API (empty in dev: /api is proxied to localhost:8787)
npm run dev
npm run build          # dist/ → Cloudflare Pages
```

## Board
- **Edit board** → drag title bars, resize from corners, ✕ to remove, **+ Add widget** from the catalogue. ▾ collapses any widget.
- Layout is saved per user in the browser.
- Add a widget type: write a component taking `WidgetProps` and add one line to `src/widgets/registry.ts`.

## Widgets
| Widget | Shows |
|---|---|
| Fleet summary | vehicles, online, moving, fuel in tanks, waiting approval |
| Live map | last position per vehicle (green driving, amber idle, maroon parked; faded = stale) |
| Vehicles | list, approve new boxes, why a vehicle is silent now |
| Fuel / Speed & battery | history; **amber line = data measured during an outage and uploaded late**; grey band = box not recording; amber band = offline but data kept |
| Box health | one line per circuit: GPS, cellular, WiFi, SD, fuel sender, car battery, 5 V rail, system |
| Offline periods | when, how long, probable reason, whether data was saved |
| Events | ignition, buttons, fuel jumps, faults |

## Device page
Calibration (add current reading + litres), remote settings (admin), commands, access (approve / revoke / reject).

## Roles
admin: everything · operator: view, commands, calibration, rename · viewer: assigned vehicles only.

## Try it without hardware or database
```bash
cd cloud && npm run demo        # sample fleet on :8787
cd dashboard && npm run dev     # http://localhost:5173  admin@sentra.rw / demo-password
```
