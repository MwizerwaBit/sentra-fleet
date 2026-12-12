# Sentra Dashboard

React + Vite. Widget board (react-grid-layout), charts (ECharts), map (MapLibre, Esri Canvas tiles, no key).

```bash
npm install            # at repo root
cd dashboard
cp .env.example .env   # VITE_API_URL = your API (empty in dev: /api is proxied to localhost:8787)
npm run dev
npm run build          # dist/ → Cloudflare Pages
```

Try it without hardware: `cd cloud && npm run demo`, then `npm run dev` here — sign in as `admin@sentra.rw` / `demo-password`.

## Structure
```
src/
  theme/       tokens.css (all colours, both themes) · ThemeProvider (light / dark / match device)
  styles/      base · ui · shell · board · widgets · pages  (one file per area, tokens only — no hard-coded colours)
  components/  Shell (sidebar, top bar) · Board (widget grid) · ui (PlateTag, StatTile, Chip, Panel…) · SpeedGauge · Icon · Toasts · EChart
  widgets/     one file per widget + registry.ts (catalogue) + data.ts (shared data hooks)
  pages/       LoginPage · UsersPage · device/ (DevicePage + one file per tab)
  lib/         api (typed client) · fleet (live state) · format (numbers, time) · text (all wording for box codes)
```
Add a widget: one file in `widgets/`, one line in `widgets/registry.ts`.

## Design rules (HCI)
- **Primary colour maroon** (`--accent`): actions, selection, focus. Errors use an orange-red (`--bad`) so they are never confused with the brand.
- **Light and dark themes are equal**; default follows the device. Dark is a warm slate, not black.
- **Contrast WCAG AA**: text ≥ 4.5:1 in both themes (values in `theme/tokens.css`). `--faint` is for decoration only.
- **Never colour alone**: every status has a word and/or icon (chips, health rows, map pins + plate tags).
- **Plate number is the vehicle's identity** everywhere: map tag, lists, widget titles. Missing plates show dashed "No plate".
- **Feedback for every action**: toasts, not browser alerts; buttons disabled until there is something to save; undo before save.
- **Progressive disclosure**: expert settings under "Advanced"; editing the board only in Edit mode.
- **Touch**: 44 px targets on touch screens; phone layout is one column with a bottom navigation bar.
- **Keyboard**: visible focus ring; list rows open with Enter. **Motion** off when the system asks for reduced motion.

## Widgets
| Widget | Shows |
|---|---|
| Fleet summary | vehicles, online, moving, fuel in tanks, no contact, waiting approval |
| Vehicle | speed gauge with P/N/D state, fuel, battery, signal for the selected vehicle |
| Live map | every vehicle as a pin (colour = state) with its **plate number tag**; zoom-to-fit button |
| Vehicles | plate, state, fuel, last contact, why a vehicle is silent; approve new boxes |
| Fuel / Speed & battery | history; gaps = no recording; **amber = sent late**; shaded = offline periods |
| Box health | GPS, network, WiFi, memory card, fuel input, battery, 5 V, system |
| Offline periods / Events | what happened, when, and the probable cause, in plain words |
