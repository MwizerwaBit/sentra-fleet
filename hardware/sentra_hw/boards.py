"""
Sentra boards. Each function builds one board from blocks. build.py turns each into a KiCad netlist + BOM.

  main     Sentra Box PCB rev A   ESP32 + modem/GPS sockets + SD + CAN + fuel/ignition inputs
  pm-a     Power module A          carrier for an off-the-shelf LM2596 board (12 V; LM2596HV for 24 V)
  pm-b     Power module B          LMR16030 buck on board, 4.3..60 V in (12 V and 24 V vehicles)
  bm-a     Backup battery module   LiFePO4 18650 + charger + boost (plug-and-play)

Interfaces between boards (keep in sync with README tables):
  Power module header J_PM (2x5, 2.54 mm). Pin-out is symmetric, so plugging it rotated 180 deg is harmless:
      1,2,9,10 = VIN_PROT   3,4,7,8 = GND   5,6 = V5_MAIN (5.4 V)
  Battery module connector J_BAT (JST-XH 4, polarised):
      1 = V5_MAIN   2 = GND   3 = V5_BACK   4 = VCELL
"""
from __future__ import annotations

from skidl import Net

from . import blocks as b
from .parts import HDR_2x5, SOCK_2x5, TB6, _template, part

JST_XH4 = _template("JST_XH_4", "J", "Connector_JST:JST_XH_B4B-XH-A_1x04_P2.50mm_Vertical",
                    [(i, str(i)) for i in range(1, 5)], "JST-XH 4-pin, polarised")
WIRE_2 = _template("Wire_Pads_2", "J", "Connector_PinHeader_2.54mm:PinHeader_1x02_P2.54mm_Vertical",
                   [(1, "1"), (2, "2")], "2 pads for wires to a converter board")

PM_PINS = {1: "VIN", 2: "VIN", 9: "VIN", 10: "VIN", 3: "GND", 4: "GND", 7: "GND", 8: "GND", 5: "V5", 6: "V5"}
BAT_PINS = {1: "V5_MAIN", 2: "GND", 3: "V5_BACK", 4: "VCELL"}

# Firmware pin map (firmware/include/board.h, SENTRA_HW_PCB_A) -> ESP32 module pin used on this board.
# build.py checks every entry against board.h, so the PCB and firmware cannot drift apart.
FIRMWARE_PINS = {
    "GPS_RX": "IO25", "GPS_TX": "IO26", "MODEM_RX": "IO16", "MODEM_TX": "IO17", "MODEM_PWRKEY": "IO4",
    "IGN_IN": "IO32", "FUEL_ADC": "IO34", "VBAT_ADC": "IO35", "SD_CS": "IO5",
    "LED_RED": "IO27", "LED_BLUE": "IO14", "LED_GREEN": "IO13", "BTN_WIFI": "IO33", "BTN_RESET": "IO12",
    "V5_ADC": "SENSOR_VP", "BATT_ADC": "SENSOR_VN", "FUEL_RANGE_A": "IO2", "FUEL_RANGE_B": "IO15",
    "CAN_TX": "IO21", "CAN_RX": "IO22", "GPS_PWR": "IO0",
}
GPIO_OF = {"SENSOR_VP": 36, "SENSOR_VN": 39, **{f"IO{n}": n for n in range(40)}}
VBAT_DIVIDER = ("100k", "10k")   # must match VBAT_R1 / VBAT_R2 in board.h


def main_board():
    gnd, v3v3, v5_bus = Net("GND"), Net("+3V3"), Net("V5_BUS")
    batt_raw, batt_f, vin_prot = Net("BATT_RAW"), Net("BATT_FUSED"), Net("VIN_PROT")
    v5_main, v5_back, vbus, vcell = Net("V5_MAIN"), Net("V5_BACK"), Net("VBUS_USB"), Net("VCELL")
    ign_raw, sender, can_h, can_l = Net("IGN_RAW"), Net("FUEL_SENDER"), Net("CAN_H"), Net("CAN_L")

    # ESP32 signal nets, named after the firmware constants
    sig = {k: Net(k) for k in FIRMWARE_PINS}
    sd_mosi, sd_sck, sd_miso = Net("SD_MOSI"), Net("SD_SCK"), Net("SD_MISO")
    en, rxd0, txd0 = Net("EN"), Net("RXD0"), Net("TXD0")
    esp_pins = {FIRMWARE_PINS[k]: n for k, n in sig.items()}
    esp_pins.update({"IO23": sd_mosi, "IO18": sd_sck, "IO19": sd_miso, "EN": en, "RXD0": rxd0, "TXD0": txd0})
    b.esp32_core(esp_pins, v3v3, gnd)

    # Vehicle connector J1
    j1 = part(TB6, "VEHICLE", note="1 +BATT (permanent, 2 A car fuse) · 2 GND · 3 IGN · 4 FUEL sender · 5 CAN-H · 6 CAN-L")
    for i, net in enumerate((batt_raw, gnd, ign_raw, sender, can_h, can_l), start=1):
        net += j1[i]

    # Power: entry -> power module (plug-in) -> 5 V OR -> 3.3 V
    b.vehicle_power_entry(batt_raw, gnd, vin_prot, batt_f)
    jpm = part(SOCK_2x5, "POWER_MODULE", note="Plug PM-A or PM-B here. Symmetric pin-out (safe if rotated)")
    for pin, name in PM_PINS.items():
        {"VIN": vin_prot, "GND": gnd, "V5": v5_main}[name] += jpm[pin]
    jbat = part(JST_XH4, "BATTERY", note="Optional backup battery module BM-A")
    for pin, name in BAT_PINS.items():
        {"V5_MAIN": v5_main, "GND": gnd, "V5_BACK": v5_back, "VCELL": vcell}[name] += jbat[pin]
    b.logic_power(v5_main, v5_back, vbus, v5_bus, v3v3, gnd)

    # Measurements
    b.voltage_sense(batt_f, sig["VBAT_ADC"], gnd, *VBAT_DIVIDER, "Vehicle battery (0..36 V)")
    b.voltage_sense(v5_main, sig["V5_ADC"], gnd, "10k", "10k", "Main 5 V (power module present/OK)")
    b.voltage_sense(vcell, sig["BATT_ADC"], gnd, "100k", "100k", "Backup cell (0 V = no battery module)")

    # Vehicle inputs
    b.ignition_input(ign_raw, sig["IGN_IN"], v3v3, gnd)
    b.fuel_analog_input(sender, sig["FUEL_ADC"], sig["FUEL_RANGE_A"], sig["FUEL_RANGE_B"], v3v3, gnd)
    sw3v3 = Net("3V3_SW")                     # off in deep sleep (GPIO0 HIGH)
    b.switched_3v3(v3v3, sw3v3, sig["GPS_PWR"], gnd)
    b.can_transceiver(sig["CAN_TX"], sig["CAN_RX"], can_h, can_l, sw3v3, gnd)

    # Peripherals
    b.gps_socket(sig["GPS_RX"], sig["GPS_TX"], sw3v3, gnd)
    b.modem_socket(sig["MODEM_RX"], sig["MODEM_TX"], sig["MODEM_PWRKEY"], v5_bus, gnd)
    b.microsd(sig["SD_CS"], sd_mosi, sd_sck, sd_miso, v3v3, gnd)
    b.status_leds(sig["LED_RED"], sig["LED_BLUE"], sig["LED_GREEN"], gnd)
    b.service_buttons(sig["BTN_WIFI"], sig["BTN_RESET"], v3v3, gnd)
    b.usb_uart(rxd0, txd0, en, sig["GPS_PWR"], vbus, v3v3, gnd)

    b.testpoints(TP_VIN=vin_prot, TP_5V=v5_bus, TP_5V_MAIN=v5_main, TP_3V3=v3v3, TP_GND=gnd, TP_CANH=can_h, TP_CANL=can_l)
    b.mounting_holes(4)


def _pm_header(vin: Net, v5: Net, gnd: Net):
    j = part(HDR_2x5, "TO_MAIN", note="Male 2x5 on the bottom side, plugs into J_PM of the main board")
    for pin, name in PM_PINS.items():
        {"VIN": vin, "GND": gnd, "V5": v5}[name] += j[pin]


def power_module_a():
    """Carrier for a ready-made LM2596 buck board (the one used on the prototype)."""
    vin, v5, gnd = Net("VIN_PROT"), Net("V5_MAIN"), Net("GND")
    _pm_header(vin, v5, gnd)
    jin = part(WIRE_2, "LM2596_IN", note="To LM2596 board IN+ (1) / IN- (2). 12 V cars: LM2596. 24 V: LM2596HV (60 V)")
    vin += jin[1]
    gnd += jin[2]
    jout = part(WIRE_2, "LM2596_OUT", note="From LM2596 board OUT+ (1) / OUT- (2). SET TRIMMER TO 5.40 V before plugging in")
    v5 += jout[1]
    gnd += jout[2]
    b.cap(vin, gnd, "100uF/50V", b.CP8)
    b.cap(v5, gnd, "470uF/10V", b.CP8)
    tvs = part(b.TVS_SMA, "SMAJ5.0A", "SMAJ5.0A", "Clamps if the converter fails high")
    v5 += tvs["K"]
    gnd += tvs["A"]
    b.power_led(v5, gnd)
    b.mounting_holes(2)


def power_module_b():
    """Production module: LMR16030 on board, 4.3..60 V input (12 V and 24 V vehicles)."""
    vin, v5, gnd = Net("VIN_PROT"), Net("V5_MAIN"), Net("GND")
    _pm_header(vin, v5, gnd)
    b.buck_lmr16030(vin, v5, gnd)
    tvs = part(b.TVS_SMA, "SMAJ5.0A", "SMAJ5.0A")
    v5 += tvs["K"]
    gnd += tvs["A"]
    b.power_led(v5, gnd)
    b.testpoints(TP_VIN=vin, TP_5V=v5, TP_GND=gnd)
    b.mounting_holes(2)


def battery_module_a():
    """Plug-and-play backup: keeps the box (and modem) running and reports 'power cut' when car power is lost."""
    v5_main, v5_back, vcell, gnd = Net("V5_MAIN"), Net("V5_BACK"), Net("VCELL"), Net("GND")
    j = part(JST_XH4, "TO_MAIN", note="Cable to J_BAT on the main board (pin 1 to pin 1)")
    for pin, name in BAT_PINS.items():
        {"V5_MAIN": v5_main, "GND": gnd, "V5_BACK": v5_back, "VCELL": vcell}[name] += j[pin]
    b.lifepo4_backup(v5_main, v5_back, vcell, gnd)
    b.testpoints(TP_CELL=vcell, TP_5V_BACK=v5_back, TP_GND=gnd)
    b.mounting_holes(2)


BOARDS = {
    "main": ("Sentra Box main board rev A", main_board),
    "pm-a": ("Power module A (LM2596 carrier)", power_module_a),
    "pm-b": ("Power module B (LMR16030, 4.3-60 V)", power_module_b),
    "bm-a": ("Backup battery module A (LiFePO4)", battery_module_a),
}
