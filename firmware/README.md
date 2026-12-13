# Sentra Box firmware

ESP32 firmware for the Sentra Box. PlatformIO, Arduino-ESP32 2.x, C++17. One class per module.

## Build and upload

```bash
pip install platformio
cd firmware
cp include/secrets.h.example include/secrets.h   # then edit server URL and provisioning key
pio run -e proto_a                # perfboard test unit
pio run -e proto_a -t upload      # hold BOOT if upload stops at "Connecting..."
pio device monitor                # 115200 baud
pio test -e native                # host unit tests (fuel filter)
```

`pcb_a` builds the same code for the first PCB (fuel range switch, 5 V sense, OBD-II CAN, battery sense).

## Module map

| Folder | Class | Job |
|---|---|---|
| `hal/` | `GpsModule` | NEO-6M on UART1, fix, time, health |
| | `ModemAir780` | AT driver: power key, network, HTTP(S) |
| | `AdcFuelSource` / `ObdFuelSource` | Fuel from the analog sender **or** OBD-II PID 0x2F (CAN) |
| | `IgnitionInput`, `PowerMonitor`, `Button` | Vehicle inputs and service buttons |
| | `StatusLeds` | 3 LEDs, off by default, service window |
| | `SdStore` | Offline queue + daily log on microSD (RAM fallback) |
| `net/` | `WifiTransport`, `CellTransport` | One HTTP request over WiFi or 4G |
| | `ConnectivityManager` | Setup window → 4G → WiFi fallback → offline back-off |
| `services/` | `ConfigStore`, `Config` | Remote settings in NVS |
| | `DeviceIdentity` | Device ID, token, boot counter (survive settings reset) |
| | `FuelFilter` | Speed-adaptive filter + jump detection (unit-tested) |
| | `Telemetry` | Records, events, batch JSON |
| | `CloudClient` | Register, ingest, config |
| | `OtaUpdater` | Firmware update (WiFi in v0.1) |
| `app/` | `SentraApp` | Wires modules together, schedule, sleep |

## Pins (proto-a)

| Function | GPIO | Function | GPIO |
|---|---|---|---|
| GPS RX / TX | 25 / 26 | LED red / blue / green | 27 / 14 / 13 |
| Modem RX / TX | 16 / 17 | WiFi button (to GND) | 33 |
| Modem power key (Q2) | 4 | Reset button (to GND, **ext. 10 k pull-up**) | 39 |
| Ignition (Q1, LOW = on) | 32 | SD CS / SCK / MISO / MOSI | 5 / 18 / 19 / 23 |
| Fuel ADC | 34 | CAN TX / RX (OBD-II, optional SN65HVD230) | 21 / 22 |
| Vehicle voltage ADC | 35 | | |

## Behaviour summary

| Situation | What the unit does |
|---|---|
| Power-on / WiFi button | Looks for the setup hotspot for 120 s (LEDs on). Found: stays on WiFi while connected. |
| WiFi drops or settings change | Goes back to 4G automatically. |
| 4G fails 3× | Tries known WiFi networks; checks 4G again every 10 min. |
| No network | Saves batches on SD; sends them oldest-first when back online. |
| Ignition off > `sleep_after_s` | Parked watch: deep sleep, wake every `park.sample_s` (60 s) for a record, upload every `park.upload_s`; fuel change or movement is sent at once. |
| Asleep | Wakes on ignition, WiFi button, or the parked-watch timer. |
| Reset button | 5 s: LEDs on · 8 s: warning flash · 10 s: settings reset (identity, token, SD data kept). Every press is reported. |

## To verify on hardware (v0.1)

- 4G HTTPS: TLS runs on the ESP32 (SSLClient / mbedTLS, with SNI) over the Air780 TCP socket (`AT+CIPSTART`, `CIPSEND`, `CIPRXGET`). The modem's own HTTPS sends no SNI and Cloudflare refuses it (status 605 on AirM2M_780EX_V1179).
- GPS draws power while the ESP32 sleeps: PCB rev A switches GPS power off during sleep.
- TLS certificate pinning and signed OTA images are open items (`docs/specs/security.md`).
