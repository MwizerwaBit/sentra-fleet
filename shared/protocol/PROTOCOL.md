# Sentra protocol v1 (device ↔ cloud)

All traffic is HTTPS + JSON. Keys are short to save mobile data. Times are Unix seconds (UTC).
`src/index.ts` (zod) is the source of truth; `cpp/sentra_protocol.h` mirrors the names for the firmware.

## 1. Identity and approval

| Item | Value |
|---|---|
| Device ID (`dev`) | `sb-` + ESP32 base MAC in hex, e.g. `sb-24a1609c3f10`. Fixed for life. |
| Provision key | One per fleet account, compiled into the firmware (`X-Provision-Key`). Lets a device ask to join; it cannot send telemetry. |
| Device token | Issued by the cloud **after an admin approves** the device. Sent as `Authorization: Bearer <token>`. Kept in NVS; survives settings reset. |

### `POST /v1/register`
Request header `X-Provision-Key`. Body:
```json
{ "v": 1, "dev": "sb-24a1609c3f10", "fw": "0.1.0", "hw": "proto-a" }
```
Response:
| Status | Body | Device action |
|---|---|---|
| 202 | `{ "state": "pending", "retry": 300 }` | Wait `retry` s, ask again |
| 200 | `{ "state": "approved", "token": "…" }` | Store token, start telemetry |
| 403 | `{ "state": "rejected" }` | Stop, slow retry (1 h) |

## 2. Telemetry upload — `POST /v1/ingest`
Header `Authorization: Bearer <token>`. One request carries a **batch**.
```json
{
  "v": 1, "dev": "sb-24a1609c3f10", "fw": "0.1.0", "cfgv": 3, "boot": 17, "net": "cell",
  "recs": [
    { "t": 1765537000, "q": 1201, "la": -1.95865, "lo": 30.10243, "sp": 42.5, "hd": 110,
      "sa": 9, "hp": 0.9, "fr": 1842, "ff": 1836, "ig": 1, "vb": 13.92, "m": "drv" }
  ],
  "ev": [ { "t": 1765537010, "k": "ign_on" } ],
  "h":  { "...": "see Health" }
}
```

### Record (`recs[]`)
| Key | Meaning | Unit |
|---|---|---|
| `t` | Measured time, Unix s. From GPS (works before a position fix), kept running from `millis()` after that. 0 = no clock yet | s |
| `q` | Sequence number (never repeats within a boot; with `boot` = unique) | – |
| `u` | Seconds since boot when measured | s |
| `la` `lo` | Latitude, longitude (omitted when no fix) | ° |
| `sp` `hd` | Speed, heading | km/h, ° |
| `sa` `hp` | Satellites, HDOP | – |
| `fr` | Fuel raw: median of last 2.5 s at the ADC pin, or OBD % ×10 when `fsrc=obd` | mV or ‰ |
| `ff` | Fuel filtered (speed-adaptive filter) | same as `fr` |
| `ig` | Ignition 0/1 | – |
| `vb` | Vehicle voltage | V |
| `m` | Mode: `drv` driving · `stp` stopped · `off` key off · `prk` parking · `hb` parked heartbeat | – |

### Event (`ev[]`)
`k` values: `boot`, `ign_on`, `ign_off`, `fuel_jump` (`d.mv` change), `btn_wifi`, `btn_led`, `btn_reset`,
`cfg_applied`, `net_change`, `sd_fail`, `low_volt`, `ota_ok`, `ota_fail`, `cmd_done`, `offline`. Optional `d` object, optional `u` (uptime).
Events always trigger an immediate upload. The cloud accepts unknown kinds (stored as-is) so new firmware never loses data.

`offline` is sent when uploads work again after failing. `t` = when failures started.
`d`: `to` (Unix s), `dur` (s), `why` (`no_sim` · `no_coverage` · `weak_signal` · `no_data` · `wifi_lost` · `server_unreachable` · `server_error` · `unknown` — the most frequent cause during the outage), `n` failed attempts, `csq` lowest signal seen, `http` last HTTP status.

### Time of records (late data)
Data that could not be sent waits on the SD card and is sent later. **Charts always use the measured time `t`, never the arrival time.**
For records with `t = 0` the cloud works out the time: every ingest carries headers `X-Uptime` (box uptime now, s) and `X-Boot`.
When `X-Boot` equals the batch `boot`, `clock = arrival − X-Uptime`, and `t = clock + u`. Time quality is stored as `tq`: 0 measured · 1 reconstructed · 2 arrival time (last resort).

### Outages the cloud detects on its own (no data at all)
| Gap in records | Before | After | Reported as |
|---|---|---|---|
| > 5 min | ignition on | `boot` event, reset `poweron`/`brownout` | Power cut to the box while driving (fuse, wiring, tamper) |
| > 5 min | ignition on | `boot` event, other reset | Box crashed and restarted |
| > 5 min | ignition on | no reboot | Box stopped recording (hang) |
| > heartbeat × 1.5 | ignition off | – | No heartbeat while parked: box unpowered or battery disconnected |

### Health (`h`) — sent with every batch
```json
{ "gps":  { "ok": 1, "ch": 51234, "fa": 2, "sa": 9 },
  "cell": { "ok": 1, "sim": 1, "reg": 1, "csq": 21, "fl": 0 },
  "wifi": { "on": 0, "rssi": 0 },
  "sd":   { "ok": 1, "fmb": 3712, "qd": 0 },
  "fuel": { "src": "adc", "st": "ok", "nz": 4 },
  "pwr":  { "vb": 13.9, "v5": 5.03 },
  "sys":  { "up": 3600, "hp": 182000, "rr": "poweron", "led": 0 } }
```
`fuel.st`: `ok` · `open` (< 50 mV, wire open) · `over` (> 3000 mV, range too small) · `noisy` · `obd_none`.

### Response (200)
```json
{ "ok": true, "time": 1765537012, "cfgv": 4, "cmd": [ { "id": "c81", "k": "leds_on", "a": { "min": 5 } } ] }
```
If `cfgv` differs from the device's, the device calls `GET /v1/config`.
Commands: `leds_on`, `leds_off`, `wifi_window`, `reboot`, `flush_queue`, `ota` (`a.url`, `a.ver`, `a.sha256`).
The device reports each executed command as event `cmd_done` with `d.id`.

Errors: `401` bad token → device returns to registration. `409` duplicate batch (already stored) → treat as success. `429` → back off `Retry-After`.

## 3. Remote configuration — `GET /v1/config`
```json
{ "cfgv": 4,
  "net":  { "prefer": "cell", "apn": "internet", "setup_ssid": "SENTRA-SETUP", "setup_pass": "…",
            "known": [ { "ssid": "Depot", "pass": "…" } ], "setup_window_s": 120 },
  "rate": { "drive_s": 15, "stop_s": 60, "batch_s": 60, "heartbeat_s": 3600, "sleep_after_s": 600 },
  "fuel": { "src": "adc", "r1": 100000, "r2": 22000, "range": 0,
            "stop_win_s": 5, "drive_tau_s": 90, "jump_mv": 150 },
  "led":  { "on_min": 5 },
  "server": { "url": "https://api.example.com" } }
```
Unknown keys are ignored; missing keys keep their current value. The device stores the whole object in NVS.
Settings reset (button, 10 s) restores firmware defaults **but keeps `dev`, the token, and SD data**.
