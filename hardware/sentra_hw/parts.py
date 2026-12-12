"""
Parts catalogue. Every part used on Sentra boards is defined once here: pins, footprint, part number.

Pins are copied from the official KiCad symbols (kicad-symbols, KiCad 5 .lib) or, for parts that are not
in the KiCad library, from the manufacturer datasheet (marked DATASHEET). Footprints are names from the
official KiCad footprint library and were checked to exist. No KiCad install is needed to build netlists.
"""
from __future__ import annotations

import warnings

warnings.filterwarnings("ignore")
from skidl import KICAD8, SKIDL, TEMPLATE, Part, Pin, set_default_tool  # noqa: E402

set_default_tool(KICAD8)

PASSIVE = Pin.types.PASSIVE


def _template(name: str, ref: str, footprint: str, pins: list[tuple[str | int, str]], desc: str = "", **fields):
    p = Part(
        tool=SKIDL, name=name, ref_prefix=ref, footprint=footprint, dest=TEMPLATE, description=desc,
        pins=[Pin(num=str(n), name=nm, func=PASSIVE) for n, nm in pins],
    )
    for k, v in fields.items():
        setattr(p, k, v)
    return p


def part(tmpl, value: str = "", mpn: str = "", note: str = "", **kw):
    """Instantiate a template with a value, part number and an optional assembly note (shown in the BOM)."""
    p = tmpl(value=value or tmpl.name, **kw)
    p.mpn = mpn
    p.note = note
    return p


# ---------------------------------------------------------------------------------- footprints
FP = {
    "R0805": "Resistor_SMD:R_0805_2012Metric",
    "C0805": "Capacitor_SMD:C_0805_2012Metric",
    "C1206": "Capacitor_SMD:C_1206_3216Metric",
    "C1210": "Capacitor_SMD:C_1210_3225Metric",
    "CP6": "Capacitor_SMD:CP_Elec_6.3x7.7",
    "CP8": "Capacitor_SMD:CP_Elec_8x10",
    "LED0805": "LED_SMD:LED_0805_2012Metric",
    "SMA": "Diode_SMD:D_SMA",
    "SMB": "Diode_SMD:D_SMB",
    "SMC": "Diode_SMD:D_SMC",
    "SOD123": "Diode_SMD:D_SOD-123",
    "PTC1812": "Fuse:Fuse_1812_4532Metric",
    "SOT23": "Package_TO_SOT_SMD:SOT-23",
    "SOT23_6": "Package_TO_SOT_SMD:SOT-23-6",
    "SOT223": "Package_TO_SOT_SMD:SOT-223-3_TabPin2",
    "SOIC8": "Package_SO:SOIC-8_3.9x4.9mm_P1.27mm",
    "SOIC8_EP": "Package_SO:SOIC-8-1EP_3.9x4.9mm_P1.27mm_EP2.29x3mm",
    "SOIC16": "Package_SO:SOIC-16_3.9x9.9mm_P1.27mm",
    "HSOIC8_TI": "Package_SO:TI_SO-PowerPAD-8_ThermalVias",
    "L_8x8": "Inductor_SMD:L_Bourns-SRN8040_8x8.15mm",
    "L_7x7": "Inductor_SMD:L_7.3x7.3_H4.5",
    "ESP32": "RF_Module:ESP32-WROOM-32",
    "USBC": "Connector_USB:USB_C_Receptacle_HRO_TYPE-C-31-M-12",
    "MICROSD": "Connector_Card:microSD_HC_Hirose_DM3AT-SF-PEJM5",
    "BTN": "Button_Switch_THT:SW_PUSH_6mm",
    "TP": "TestPoint:TestPoint_Pad_D1.5mm",
    "HOLE": "MountingHole:MountingHole_3.2mm_M3",
    "SJ": "Jumper:SolderJumper-2_P1.3mm_Open_RoundedPad1.0x1.5mm",
    "CELL18650": "Battery:BatteryHolder_Keystone_1042_1x18650",
    "TB6": "TerminalBlock_Phoenix:TerminalBlock_Phoenix_MKDS-1,5-6-5.08_1x06_P5.08mm_Horizontal",
    "SOCK_2x5": "Connector_PinSocket_2.54mm:PinSocket_2x05_P2.54mm_Vertical",
    "HDR_2x5": "Connector_PinHeader_2.54mm:PinHeader_2x05_P2.54mm_Vertical",
}


def socket_1xN(n: int) -> str:
    return f"Connector_PinSocket_2.54mm:PinSocket_1x{n:02d}_P2.54mm_Vertical"


def header_1xN(n: int) -> str:
    return f"Connector_PinHeader_2.54mm:PinHeader_1x{n:02d}_P2.54mm_Vertical"


# ---------------------------------------------------------------------------------- passives
R = _template("R", "R", FP["R0805"], [(1, "~"), (2, "~")], "Resistor 0805 1%")
C = _template("C", "C", FP["C0805"], [(1, "~"), (2, "~")], "Ceramic capacitor 0805 X7R")
C1206 = _template("C", "C", FP["C1206"], [(1, "~"), (2, "~")], "Ceramic capacitor 1206 X7R")
C1210 = _template("C", "C", FP["C1210"], [(1, "~"), (2, "~")], "Ceramic capacitor 1210 X7R")
CP6 = _template("CP", "C", FP["CP6"], [(1, "+"), (2, "-")], "Aluminium electrolytic 6.3x7.7")
CP8 = _template("CP", "C", FP["CP8"], [(1, "+"), (2, "-")], "Aluminium electrolytic 8x10")
L_8x8 = _template("L", "L", FP["L_8x8"], [(1, "1"), (2, "2")], "Power inductor 8x8")
L_7x7 = _template("L", "L", FP["L_7x7"], [(1, "1"), (2, "2")], "Power inductor 7x7")
NTC = _template("NTC", "TH", FP["R0805"], [(1, "~"), (2, "~")], "NTC thermistor 10k B3950")
PTC = _template("PTC", "F", FP["PTC1812"], [(1, "~"), (2, "~")], "Resettable fuse 1812")
LED = _template("LED", "D", FP["LED0805"], [(1, "K"), (2, "A")], "LED 0805")

# ---------------------------------------------------------------------------------- diodes
D_SMA = _template("D_Schottky", "D", FP["SMA"], [(1, "K"), (2, "A")], "Schottky diode SMA")
D_SMC = _template("D_Schottky", "D", FP["SMC"], [(1, "K"), (2, "A")], "Schottky diode SMC")
D_SOD123 = _template("D", "D", FP["SOD123"], [(1, "K"), (2, "A")], "Diode SOD-123")
TVS_SMB = _template("D_TVS", "D", FP["SMB"], [(1, "K"), (2, "A")], "Unidirectional TVS SMB")
TVS_SMA = _template("D_TVS", "D", FP["SMA"], [(1, "K"), (2, "A")], "Unidirectional TVS SMA")
# BAT54S: pin1 = anode D1, pin2 = cathode D2, pin3 = common (cathode D1 / anode D2)   DATASHEET
BAT54S = _template("BAT54S", "D", FP["SOT23"], [(1, "A1"), (2, "K2"), (3, "COM")], "Dual Schottky, series")
# PESD1CAN: pins 1 and 2 to the CAN lines, pin 3 to GND                                 DATASHEET
PESD1CAN = _template("PESD1CAN", "D", FP["SOT23"], [(1, "L1"), (2, "L2"), (3, "GND")], "CAN bus ESD protection")

# ---------------------------------------------------------------------------------- transistors (SOT-23: 1 G/B, 2 S/E, 3 D/C)
NMOS = _template("NMOS", "Q", FP["SOT23"], [(1, "G"), (2, "S"), (3, "D")], "N-MOSFET SOT-23 logic level")
PMOS = _template("PMOS", "Q", FP["SOT23"], [(1, "G"), (2, "S"), (3, "D")], "P-MOSFET SOT-23 logic level")
NPN = _template("NPN", "Q", FP["SOT23"], [(1, "B"), (2, "E"), (3, "C")], "NPN transistor SOT-23")

# ---------------------------------------------------------------------------------- ICs
# KiCad RF_Module:ESP32-WROOM-32 (pin 39 = exposed GND pad)
ESP32 = _template("ESP32-WROOM-32E", "U", FP["ESP32"], [
    (1, "GND"), (2, "VDD"), (3, "EN"), (4, "SENSOR_VP"), (5, "SENSOR_VN"), (6, "IO34"), (7, "IO35"), (8, "IO32"),
    (9, "IO33"), (10, "IO25"), (11, "IO26"), (12, "IO27"), (13, "IO14"), (14, "IO12"), (15, "GND"), (16, "IO13"),
    (17, "SD2"), (18, "SD3"), (19, "CMD"), (20, "CLK"), (21, "SD0"), (22, "SD1"), (23, "IO15"), (24, "IO2"),
    (25, "IO0"), (26, "IO4"), (27, "IO16"), (28, "IO17"), (29, "IO5"), (30, "IO18"), (31, "IO19"), (32, "NC"),
    (33, "IO21"), (34, "RXD0"), (35, "TXD0"), (36, "IO22"), (37, "IO23"), (38, "GND"), (39, "GND"),
], "ESP32 module, 4 MB flash")
# KiCad Interface_USB:CH340C
CH340C = _template("CH340C", "U", FP["SOIC16"], [
    (1, "GND"), (2, "TXD"), (3, "RXD"), (4, "V3"), (5, "UD+"), (6, "UD-"), (7, "NC"), (8, "NC"), (9, "CTS"),
    (10, "DSR"), (11, "RI"), (12, "DCD"), (13, "DTR"), (14, "RTS"), (15, "R232"), (16, "VCC"),
], "USB to UART, internal clock")
# KiCad Interface_CAN_LIN:SN65HVD230
SN65HVD230 = _template("SN65HVD230", "U", FP["SOIC8"], [
    (1, "D"), (2, "GND"), (3, "VCC"), (4, "R"), (5, "Vref"), (6, "CANL"), (7, "CANH"), (8, "Rs"),
], "3.3 V CAN transceiver")
# KiCad Power_Protection:USBLC6-2SC6
USBLC6 = _template("USBLC6-2SC6", "U", FP["SOT23_6"], [
    (1, "IO1"), (2, "GND"), (3, "IO2"), (4, "IO2b"), (5, "VBUS"), (6, "IO1b"),
], "USB ESD protection")
# KiCad Regulator_Linear:AMS1117-3.3 (1 GND, 2 VO, 3 VI; tab = VO)
AMS1117 = _template("AMS1117-3.3", "U", FP["SOT223"], [(1, "GND"), (2, "VO"), (3, "VI")], "3.3 V 1 A LDO")
# KiCad Connector:USB_C_Receptacle_USB2.0 (HRO TYPE-C-31-M-12 pads)
USBC = _template("USB_C_USB2", "J", FP["USBC"], [
    ("A1", "GND"), ("A4", "VBUS"), ("A5", "CC1"), ("A6", "D+"), ("A7", "D-"), ("A8", "SBU1"), ("A9", "VBUS"), ("A12", "GND"),
    ("B1", "GND"), ("B4", "VBUS"), ("B5", "CC2"), ("B6", "D+"), ("B7", "D-"), ("B8", "SBU2"), ("B9", "VBUS"), ("B12", "GND"),
    ("S1", "SHIELD"),
], "USB-C receptacle, USB 2.0")
# KiCad Connector:Micro_SD_Card on Hirose DM3AT (pads 9..11: card-detect / shell)
MICROSD = _template("MicroSD", "J", FP["MICROSD"], [
    (1, "DAT2"), (2, "DAT3_CS"), (3, "CMD"), (4, "VDD"), (5, "CLK"), (6, "VSS"), (7, "DAT0"), (8, "DAT1"),
    (9, "CD"), (10, "SHELL1"), (11, "SHELL2"),
], "microSD socket, push-push")
# DATASHEET TI SNVSAH9: 1 BOOT, 2 VIN, 3 EN, 4 RT/SYNC, 5 FB, 6 SS (S version), 7 GND, 8 SW, 9 thermal pad
LMR16030S = _template("LMR16030SDDA", "U", FP["HSOIC8_TI"], [
    (1, "BOOT"), (2, "VIN"), (3, "EN"), (4, "RT"), (5, "FB"), (6, "SS"), (7, "GND"), (8, "SW"), (9, "PAD"),
], "60 V 3 A buck regulator")
# DATASHEET Consonance CN3058E (eSOP-8): 1 TEMP, 2 ISET, 3 GND, 4 VIN, 5 BAT, 6 DONE, 7 CHRG, 8 FB, 9 exposed pad
CN3058E = _template("CN3058E", "U", FP["SOIC8_EP"], [
    (1, "TEMP"), (2, "ISET"), (3, "GND"), (4, "VIN"), (5, "BAT"), (6, "DONE"), (7, "CHRG"), (8, "FB"), (9, "PAD"),
], "LiFePO4 linear charger 3.6 V")
# DATASHEET Aerosemi MT3608: 1 SW, 2 GND, 3 FB, 4 EN, 5 IN, 6 NC
MT3608 = _template("MT3608", "U", FP["SOT23_6"], [
    (1, "SW"), (2, "GND"), (3, "FB"), (4, "EN"), (5, "IN"), (6, "NC"),
], "2 A boost converter, 1.2 MHz")

# ---------------------------------------------------------------------------------- electromechanical
BUTTON = _template("SW_Push", "SW", FP["BTN"], [(1, "1"), (2, "2")], "Tactile switch 6 mm")
TESTPOINT = _template("TestPoint", "TP", FP["TP"], [(1, "1")], "Test pad")
HOLE = _template("MountingHole", "H", FP["HOLE"], [], "M3 mounting hole")
JUMPER = _template("SolderJumper", "JP", FP["SJ"], [(1, "A"), (2, "B")], "Solder jumper, open")
CELL = _template("18650", "BT", FP["CELL18650"], [(1, "+"), (2, "-")], "18650 holder (LiFePO4 IFR18650)")
TB6 = _template("Screw_Terminal_6", "J", FP["TB6"], [(i, str(i)) for i in range(1, 7)], "Terminal block 5.08 mm, 6 pos")
SOCK_2x5 = _template("Socket_2x5", "J", FP["SOCK_2x5"], [(i, str(i)) for i in range(1, 11)], "Female header 2x5 2.54 mm")
HDR_2x5 = _template("Header_2x5", "J", FP["HDR_2x5"], [(i, str(i)) for i in range(1, 11)], "Male header 2x5 2.54 mm")


def SOCKET(n: int):
    return _template(f"Socket_1x{n}", "J", socket_1xN(n), [(i, str(i)) for i in range(1, n + 1)], f"Female header 1x{n} 2.54 mm")


def HEADER(n: int):
    return _template(f"Header_1x{n}", "J", header_1xN(n), [(i, str(i)) for i in range(1, n + 1)], f"Male header 1x{n} 2.54 mm")
