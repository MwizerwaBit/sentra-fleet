# Sentra Box hardware (KiCad, as code)

The circuits are Python ([SKiDL](https://github.com/devbisme/skidl)). `build.py` turns them into **KiCad netlists**
that you open in KiCad's PCB editor to place and route the boards. Every block is a function you can change on its own.

```
hardware/
  build.py              build all boards + run checks  ->  out/
  sentra_hw/parts.py    every part: pins, footprint, part number (checked against the KiCad library)
  sentra_hw/blocks.py   circuit blocks: power entry, fuel input, ignition, CAN, ESP32, USB, GPS, modem, SD, LEDs…
  sentra_hw/boards.py   the 4 boards, wired from blocks; firmware pin map
  out/                  generated: *.net (KiCad), *-bom.csv, *-connections.md (readable netlist)
```

## Boards

| Board | What it is | Parts |
|---|---|---|
| **main** — Sentra Box rev A | ESP32-WROOM-32E, Air780 + NEO-6M sockets, microSD, CAN (OBD-II), fuel + ignition inputs, USB-C programming, 3 LEDs, buttons | 112 |
| **pm-a** — Power module A | Carrier for the ready-made LM2596 board you use now (12 V; LM2596**HV** board for 24 V) | 10 |
| **pm-b** — Power module B | LMR16030 on board, 4.3–60 V in → 5.4 V 3 A (12 V and 24 V vehicles) | 24 |
| **bm-a** — Backup battery (optional) | LiFePO4 18650, CN3058E charger with temperature sensor, MT3608 boost. Plug in = backup works | 29 |

```mermaid
flowchart LR
  CAR["Car: +BATT · GND · IGN · FUEL · CAN-H/L"] --> J1[J1 screw terminal]
  J1 --> PROT["Fuse 1.1 A · reverse diode · TVS 33 V"]
  PROT -->|VIN_PROT| PM["Power module (plug-in)<br/>PM-A LM2596 / PM-B LMR16030"]
  PM -->|V5_MAIN 5.4 V| OR["Diode OR"]
  BM["Battery module (optional)<br/>LiFePO4 + boost"] -->|V5_BACK| OR
  USB["USB-C (bench)"] --> OR
  OR -->|V5_BUS ~5 V| MODEM["Air780 socket"]
  OR --> LDO["AMS1117 3.3 V"] --> ESP["ESP32"]
  ESP --- GPS["NEO-6M socket<br/>(power switch)"]
  ESP --- SD["microSD"]
  ESP --- CAN["SN65HVD230 → OBD-II"]
  J1 -->|FUEL| FUEL["Fuel divider<br/>4 ranges (MOSFETs)"] --> ESP
  J1 -->|IGN| IGN["Ignition → NPN"] --> ESP
```

## Connectors

**J1 — vehicle** (screw terminal, 5.08 mm, 6 pos)

| Pin | Signal | Notes |
|---|---|---|
| 1 | +BATT | Permanent + through a **2 A car fuse**. 12 V or 24 V |
| 2 | GND | Chassis / battery − |
| 3 | IGN | Ignition ON = battery voltage (switches above 3.4 V) |
| 4 | FUEL | Fuel sender signal wire (analog option) |
| 5 | CAN-H | OBD-II pin 6 (OBD option) |
| 6 | CAN-L | OBD-II pin 14 (OBD option) |

Both fuel options are always on the board. Pick one in the dashboard (Settings → Fuel input → Source); no hardware change.

**J_PM — power module** (2×5, 2.54 mm). Pin-out is symmetric, so a module plugged in rotated 180° is still correct.

| Pins | Signal |
|---|---|
| 1, 2, 9, 10 | VIN_PROT (protected car voltage) |
| 3, 4, 7, 8 | GND |
| 5, 6 | V5_MAIN (module output, **5.4 V**) |

**J_BAT — battery module** (JST-XH 4, polarised): 1 V5_MAIN · 2 GND · 3 V5_BACK · 4 VCELL

**Sockets for the boards you already have** — check the order on your boards before soldering:
GPS (1×4): 1 VCC · 2 GND · 3 TX · 4 RX  ·  Air780 (1×6): 1 VIN 5 V · 2 GND · 3 TXD · 4 RXD · 5 PWRKEY · 6 GND

## ESP32 pin map (checked against the firmware on every build)

| GPIO | Use | GPIO | Use |
|---|---|---|---|
| 25 / 26 | GPS TX→ / →RX | 21 / 22 | CAN TX / RX |
| 16 / 17 | Modem TX→ / →RX | 34 | Fuel ADC |
| 4 | Modem PWRKEY (via NPN) | 35 | Car battery ADC (100k/10k, up to 36 V) |
| 32 | Ignition (LOW = ON, wakes from sleep) | 36 | Main 5 V ADC (10k/10k) |
| 33 | WiFi button (wakes from sleep) | 39 | Backup cell ADC (100k/100k, 0 V = no module) |
| 12 | Reset-settings button (to 3.3 V) | 2 / 15 | Fuel range bits A / B |
| 27 / 14 / 13 | LED red / blue / green | 0 | GPS + CAN power, rail 3V3_SW (LOW = on) + BOOT |
| 5, 18, 19, 23 | microSD CS, SCK, MISO, MOSI | 1 / 3 | USB serial (CH340C) |

`build.py` fails if `firmware/include/board.h` (PCB rev A) and this board disagree on any pin or the car-voltage divider.

## Fuel input ranges (main board)

| `fuel.range` | Divider | Full scale | Use |
|---|---|---|---|
| 0 | 100k / 47k | 0–10 V | 5 V / low-voltage senders |
| 1 | 100k / (47k‖33k) | 0–20 V | 12 V cars (Prado) |
| 2 | 100k / (47k‖10k) | 0–43 V | 24 V trucks |
| 3 | 100k / (47k‖33k‖10k) | 0–50 V | maximum |

Input impedance is at least 107 kΩ, so the dashboard gauge reads the same with the box connected. The ADC pin is clamped (BAT54S) and filtered.

## Build

```bash
cd hardware
pip install -r requirements.txt      # SKiDL only — KiCad is not needed to build
python build.py                      # all boards
python build.py main                 # one board
```

## Make the PCB in KiCad (8 or 9)
1. New project → open the **PCB Editor**.
2. **File → Import → Netlist…** → choose `out/sentra-main.net` → *Update PCB*. All footprints come from KiCad's standard libraries.
3. Draw the board outline, place parts (keep the buck, diodes and modem capacitors close; GPS socket and antenna away from the modem), route, run DRC.
4. When you change the Python code: rebuild, then import the netlist again (KiCad keeps your placement).

There is no drawn schematic (`.kicad_sch`). The Python blocks **are** the schematic; `out/*-connections.md` lists every connection for review.

## Verify before ordering

| Item | Why |
|---|---|
| Air780 and NEO-6M socket pin order | Breakout boards differ. Edit `modem_socket` / `gps_socket` in `blocks.py` to match yours |
| Air780 UART level | Must be 3.3 V. Some boards are 1.8 V and need a level shifter |
| PM-A trimmer | Set the LM2596 board to **5.40 V** before plugging it in (the diode OR drops ~0.4 V) |
| PM-B layout | Follow TI SNVSAH9 layout rules: input caps at VIN, short SW loop, thermal vias under the pad |
| BM-A cell | LiFePO4 only (charger stops at 3.6 V). Rev A has no under-voltage cut-off: use a protected cell |
| BM-A modem on battery | MT3608 is limited to 4 A switch current. Test that the modem can send a "power cut" message on battery |
| GPIO12 button | Holding RESET while powering on stops the ESP32 from starting (strapping pin). Release and press RST. Or burn the flash-voltage eFuse to free GPIO12 |
| Footprints | Checked against the official KiCad library (2020 snapshot). Re-check the USB-C and microSD parts you buy match HRO TYPE-C-31-M-12 and Hirose DM3AT |

## Firmware changes that came with this board
- `GPS_PWR = 0`: switches the 3V3_SW rail (GPS + CAN transceiver) off in deep sleep (saves ~55 mA while parked).
- `VBAT_R1/R2 = 100k/10k` on the PCB: reads up to 36 V, so 24 V vehicles are supported.
