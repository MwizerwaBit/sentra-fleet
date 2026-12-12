"""
Circuit blocks. Each function builds one functional block and connects it to the nets it is given.
Boards (boards/*.py) are just a list of blocks wired together, so a block can be improved or swapped
without touching the others.
"""
from __future__ import annotations

from skidl import Net

from .parts import (
    AMS1117, BAT54S, BUTTON, C, C1206, C1210, CH340C, CN3058E, CP6, CP8, D_SMA, D_SMC, D_SOD123, ESP32,
    HOLE, JUMPER, L_7x7, L_8x8, LED, LMR16030S, MICROSD, MT3608, NMOS, NPN, NTC, PESD1CAN, PMOS, PTC, R,
    SN65HVD230, TESTPOINT, TVS_SMA, TVS_SMB, USBC, USBLC6, part,
)


# ------------------------------------------------------------------------------------- tiny helpers
def res(a: Net, b: Net, value: str, mpn: str = "", note: str = ""):
    r = part(R, value, mpn, note)
    a += r[1]
    b += r[2]
    return r


def cap(a: Net, b: Net, value: str, tmpl=C, mpn: str = "", note: str = ""):
    c = part(tmpl, value, mpn, note)
    a += c[1]
    b += c[2]
    return c


def decouple(rail: Net, gnd: Net, *values: str):
    for v in values:
        cap(rail, gnd, v, C1206 if v.startswith(("10u", "22u", "47u")) else C)


def testpoints(**nets: Net):
    for name, net in nets.items():
        tp = part(TESTPOINT, name)
        net += tp[1]


def mounting_holes(n: int = 4):
    for _ in range(n):
        part(HOLE, "M3")


# ------------------------------------------------------------------------------------- power entry
def vehicle_power_entry(batt_raw: Net, gnd: Net, vin_prot: Net, batt_fused: Net):
    """
    Car battery (permanent +) -> resettable fuse -> reverse-polarity Schottky -> TVS + bulk -> VIN_PROT.
    Works for 12 V and 24 V vehicles (all parts rated >= 60 V except the 33 V TVS that clamps load dump).
    """
    f = part(PTC, "1.1A/33V", "Bourns MF-MSMF110/33X-2 (or 1812L110/33MR)", "Hold 1.1 A, 33 V. Car fuse 2 A upstream.")
    batt_raw += f[1]
    batt_fused += f[2]
    d = part(D_SMA, "SS26", "SS26 60 V 2 A", "Reverse polarity protection")
    batt_fused += d["A"]
    vin_prot += d["K"]
    tvs = part(TVS_SMB, "SMBJ33A", "SMBJ33A", "Clamps load dump / spikes")
    vin_prot += tvs["K"]
    gnd += tvs["A"]
    cap(vin_prot, gnd, "100uF/50V", CP8, "Panasonic EEE-FK1H101P or equal")
    cap(vin_prot, gnd, "100nF/100V", C)


def logic_power(v5_main: Net, v5_back: Net, vbus_usb: Net, v5_bus: Net, v3v3: Net, gnd: Net):
    """
    Diode-OR of 5 V sources (power module, backup battery module, USB for the bench) -> V5_BUS -> 3.3 V LDO.
    Power modules are set to 5.4 V so V5_BUS is ~5.0 V after the diode.
    """
    for src, note in ((v5_main, "From power module"), (v5_back, "From backup battery module"), (vbus_usb, "USB bench power")):
        d = part(D_SMA, "SS34", "SS34 40 V 3 A", note)
        src += d["A"]
        v5_bus += d["K"]
    tvs = part(TVS_SMA, "SMAJ5.0A", "SMAJ5.0A", "Protects 5 V rail if a power module fails")
    v5_bus += tvs["K"]
    gnd += tvs["A"]
    cap(v5_bus, gnd, "470uF/10V", CP8, note="Modem TX bursts (2 A peaks)")
    decouple(v5_bus, gnd, "10uF", "100nF")
    ldo = part(AMS1117, "AMS1117-3.3", "AMS1117-3.3")
    v5_bus += ldo["VI"]
    v3v3 += ldo["VO"]
    gnd += ldo["GND"]
    decouple(v3v3, gnd, "22uF", "100nF")


def voltage_sense(src: Net, adc: Net, gnd: Net, r_top: str, r_bot: str, label: str):
    """Resistor divider + filter cap into an ADC pin."""
    mid = adc
    res(src, mid, r_top, note=f"{label} divider top")
    res(mid, gnd, r_bot, note=f"{label} divider bottom")
    cap(mid, gnd, "100nF")


# ------------------------------------------------------------------------------------- vehicle inputs
def ignition_input(ign_raw: Net, ign_n: Net, v3v3: Net, gnd: Net):
    """IGN (3.4 V .. 36 V) -> NPN -> IGN_N low when ignition is ON. Wakes the ESP32 from deep sleep (ext0)."""
    base = Net("IGN_BASE")
    res(ign_raw, base, "47k", note="0.5 mA at 24 V")
    res(base, gnd, "10k")
    cap(base, gnd, "10nF", note="Filters spikes")
    d = part(D_SOD123, "1N4148W", "1N4148W", "Protects base from negative spikes")
    base += d["K"]
    gnd += d["A"]
    q = part(NPN, "MMBT2222A", "MMBT2222A")
    base += q["B"]
    gnd += q["E"]
    ign_n += q["C"]
    res(ign_n, v3v3, "47k", note="Pull-up (internal RTC pull-up also enabled)")


def fuel_analog_input(sender: Net, adc: Net, range_a: Net, range_b: Net, v3v3: Net, gnd: Net):
    """
    Fuel sender voltage -> switchable divider -> clamp -> ADC (GPIO34).
    Range bits (firmware cfg fuel.range): 0 = 0..10 V, 1 = 0..20 V, 2 = 0..43 V, 3 = 0..50 V.
    R2 = 47k, + 33k in parallel when Q_A is on, + 10k in parallel when Q_B is on.
    """
    node = Net("FUEL_DIV")
    res(sender, node, "100k", note="Divider R1 (input impedance >= 107 kOhm: does not load the gauge)")
    res(node, gnd, "47k", note="Divider R2 (range 0)")
    for gate, r_par in ((range_a, "33k"), (range_b, "10k")):
        drain = Net(f"FUEL_R2_{r_par}")
        res(node, drain, r_par, note=f"Range resistor ({gate.name})")
        q = part(NMOS, "2N7002", "2N7002")
        drain += q["D"]
        gnd += q["S"]
        gate += q["G"]
        res(gate, gnd, "100k", note="Keeps range 0 at boot (GPIO2/15 strapping: must be low)")
    res(node, adc, "1k", note="Series resistor before clamp")
    clamp = part(BAT54S, "BAT54S", "BAT54S", "Clamps ADC pin to 0..3.3 V")
    gnd += clamp["A1"]
    v3v3 += clamp["K2"]
    adc += clamp["COM"]
    cap(adc, gnd, "100nF")


def can_transceiver(tx: Net, rx: Net, can_h: Net, can_l: Net, v3v3: Net, gnd: Net):
    """OBD-II CAN (ISO 15765, 500 kbit/s) with SN65HVD230. Termination OFF by default (the car has it)."""
    u = part(SN65HVD230, "SN65HVD230", "SN65HVD230DR")
    tx += u["D"]
    rx += u["R"]
    v3v3 += u["VCC"]
    gnd += u["GND"]
    res(u["Rs"], gnd, "0R", note="Rs to GND = high-speed mode")
    can_h += u["CANH"]
    can_l += u["CANL"]
    decouple(v3v3, gnd, "100nF")
    esd = part(PESD1CAN, "PESD1CAN", "PESD1CAN,215")
    can_h += esd["L1"]
    can_l += esd["L2"]
    gnd += esd["GND"]
    jp_net = Net("CAN_TERM")
    res(can_h, jp_net, "120R", note="Termination, only for bench tests")
    jp = part(JUMPER, "TERM", note="Leave OPEN in a car (OBD-II bus is already terminated)")
    jp_net += jp["A"]
    can_l += jp["B"]


# ------------------------------------------------------------------------------------- MCU and USB
def esp32_core(p: dict[str, Net], v3v3: Net, gnd: Net):
    """ESP32-WROOM-32E with supply decoupling, EN/BOOT circuits and buttons. p maps ESP32 pin names to nets."""
    u = part(ESP32, "ESP32-WROOM-32E", "ESP32-WROOM-32E-N4")
    v3v3 += u["VDD"]
    for pin in u.pins:
        if pin.name == "GND":
            gnd += pin
    decouple(v3v3, gnd, "22uF", "10uF", "100nF")
    for name, net in p.items():
        net += u[name]
    # EN: RC power-on reset + RESET button
    en = p["EN"]
    res(en, v3v3, "10k")
    cap(en, gnd, "1uF")
    sw = part(BUTTON, "RST", note="Restart (EN)")
    en += sw[1]
    gnd += sw[2]
    # IO0: pull-up (also keeps the GPS switch off at boot) + BOOT button
    res(p["IO0"], v3v3, "10k", note="IO0 pull-up = GPS power off by default")
    sw = part(BUTTON, "BOOT", note="Hold while pressing RST to flash manually")
    p["IO0"] += sw[1]
    gnd += sw[2]
    return u


def usb_uart(rxd0: Net, txd0: Net, en: Net, io0: Net, vbus: Net, v3v3: Net, gnd: Net):
    """USB-C -> CH340C -> ESP32 UART0 with automatic reset/boot (flash with one click)."""
    j = part(USBC, "USB-C", "HRO TYPE-C-31-M-12")
    vbus_raw = Net("VBUS_RAW")
    for pin in j.pins:
        if pin.name == "VBUS":
            vbus_raw += pin
        elif pin.name in ("GND", "SHIELD"):
            gnd += pin
    for cc in ("CC1", "CC2"):
        res(j[cc], gnd, "5.1k", note="USB-C sink: asks the charger for 5 V")
    dp, dm = Net("USB_DP"), Net("USB_DM")
    dp += j["A6"], j["B6"]
    dm += j["A7"], j["B7"]
    esd = part(USBLC6, "USBLC6-2SC6", "USBLC6-2SC6")
    dp += esd["IO1"], esd["IO1b"]
    dm += esd["IO2"], esd["IO2b"]
    vbus_raw += esd["VBUS"]
    gnd += esd["GND"]
    f = part(PTC, "0.5A", "Bourns MF-MSMF050-2", "USB current limit")
    vbus_raw += f[1]
    vbus += f[2]
    u = part(CH340C, "CH340C", "CH340C")
    v3v3 += u["VCC"], u["V3"]
    gnd += u["GND"]
    decouple(v3v3, gnd, "100nF")
    dp += u["UD+"]
    dm += u["UD-"]
    res(txd0, u["RXD"], "470R")
    rxd0 += u["TXD"]
    # Auto-reset: DTR/RTS -> two NPN -> EN / IO0 (standard ESP32 circuit)
    dtr, rts = Net("DTR"), Net("RTS")
    dtr += u["DTR"]
    rts += u["RTS"]
    for b_src, e_src, out in ((dtr, rts, en), (rts, dtr, io0)):
        q = part(NPN, "MMBT3904", "MMBT3904")
        res(b_src, q["B"], "10k")
        e_src += q["E"]
        out += q["C"]


# ------------------------------------------------------------------------------------- peripherals
def switched_3v3(v3v3: Net, sw3v3: Net, gps_pwr_n: Net, gnd: Net):
    """
    Switched 3.3 V rail (P-MOSFET, gate LOW = on) for parts that are only needed while awake:
    GPS (~45 mA) and CAN transceiver (~10 mA in high-speed mode). Off in deep sleep.
    """
    q = part(PMOS, "AO3401A", "AO3401A", "3V3_SW switch: GPS + CAN off in deep sleep")
    v3v3 += q["S"]
    sw3v3 += q["D"]
    gps_pwr_n += q["G"]
    decouple(sw3v3, gnd, "10uF")


def gps_socket(gps_txd: Net, gps_rxd: Net, vgps: Net, gnd: Net):
    """NEO-6M board socket, powered from the switched 3.3 V rail."""
    from .parts import SOCKET
    j = part(SOCKET(4), "GPS", note="NEO-6M board: 1 VCC, 2 GND, 3 TX, 4 RX (check your board's order)")
    vgps += j[1]
    gnd += j[2]
    gps_txd += j[3]
    gps_rxd += j[4]


def modem_socket(modem_txd: Net, modem_rxd: Net, pwrkey_drive: Net, v5_bus: Net, gnd: Net):
    """Air780 core-board socket: 5 V supply, UART, PWRKEY via NPN (GPIO HIGH = key pressed)."""
    from .parts import SOCKET
    j = part(SOCKET(6), "AIR780", note="1 VIN 5V, 2 GND, 3 TXD (modem out), 4 RXD (modem in), 5 PWRKEY, 6 GND. Match your Air780 board; UART must be 3.3 V")
    v5_bus += j[1]
    gnd += j[2], j[6]
    modem_txd += j[3]
    modem_rxd += j[4]
    key = Net("PWRKEY_TO_MODEM")
    key += j[5]
    q = part(NPN, "MMBT3904", "MMBT3904", "Pulls PWRKEY low")
    res(pwrkey_drive, q["B"], "4.7k")
    res(q["B"], gnd, "100k")
    gnd += q["E"]
    key += q["C"]
    cap(v5_bus, gnd, "470uF/10V", CP8, note="Place right at the modem socket")
    decouple(v5_bus, gnd, "100nF")


def microsd(cs: Net, mosi: Net, sck: Net, miso: Net, v3v3: Net, gnd: Net):
    """microSD in SPI mode (VSPI: SCK 18, MISO 19, MOSI 23, CS 5)."""
    j = part(MICROSD, "microSD", "Hirose DM3AT-SF-PEJM5")
    v3v3 += j["VDD"]
    gnd += j["VSS"], j["SHELL1"], j["SHELL2"]
    cs += j["DAT3_CS"]
    mosi += j["CMD"]
    sck += j["CLK"]
    miso += j["DAT0"]
    for sig in (j["DAT3_CS"], j["CMD"], j["DAT0"], j["DAT1"], j["DAT2"]):
        res(sig, v3v3, "10k")
    decouple(v3v3, gnd, "10uF", "100nF")


def status_leds(red: Net, blue: Net, green: Net, gnd: Net):
    """Three LEDs, off by default (firmware turns them on for 5 min after a 5 s press of the reset button)."""
    for gpio, colour, r in ((red, "red", "470R"), (blue, "blue", "100R"), (green, "green", "330R")):
        a = Net(f"LED_{colour.upper()}_A")
        res(gpio, a, r)
        d = part(LED, colour, note=f"{colour} status LED")
        a += d["A"]
        gnd += d["K"]


def service_buttons(btn_wifi: Net, btn_reset: Net, v3v3: Net, gnd: Net):
    """WiFi-setup button (to GND) and settings-reset button (to 3.3 V, GPIO12 must be low at boot)."""
    res(btn_wifi, v3v3, "10k")
    cap(btn_wifi, gnd, "100nF")
    sw = part(BUTTON, "WIFI", note="WiFi setup window (also wakes from sleep)")
    btn_wifi += sw[1]
    gnd += sw[2]
    res(btn_reset, gnd, "10k", note="GPIO12 strapping: must stay LOW at power-on")
    cap(btn_reset, gnd, "100nF")
    mid = Net("BTN_RESET_SW")
    res(mid, btn_reset, "1k")
    sw = part(BUTTON, "RESET", note="5 s LEDs on · 10 s reset settings (keeps data, ID, token)")
    v3v3 += sw[1]
    mid += sw[2]


# ------------------------------------------------------------------------------------- power modules
def buck_lmr16030(vin: Net, vout: Net, gnd: Net):
    """
    LMR16030S, 4.3..60 V in, 5.4 V / 3 A out, 500 kHz. Values from TI SNVSAH9 design example (5 V, 500 kHz),
    feedback changed to 100k/16.2k for 5.4 V (0.75 V reference).
    """
    u = part(LMR16030S, "LMR16030SDDA", "LMR16030SDDAR")
    vin += u["VIN"]
    gnd += u["GND"], u["PAD"]
    for v in ("2.2uF/100V", "2.2uF/100V"):
        cap(vin, gnd, v, C1210, note="X7R 100 V, next to VIN pin")
    cap(vin, gnd, "100nF/100V", note="Closest to VIN pin")
    cap(vin, gnd, "47uF/63V", CP8, note="Input damping (long car wires)")
    res(u["EN"], vin, "100k", note="Enable (EN is 60 V tolerant)")
    res(u["RT"], gnd, "49.9k", note="500 kHz (TI table 7-1)")
    cap(u["SS"], gnd, "22nF", note="Soft start ~5.5 ms")
    sw = Net("SW")
    sw += u["SW"]
    cap(u["BOOT"], sw, "100nF", note="BOOT to SW")
    d = part(D_SMC, "SS510", "SS510 100 V 5 A", "Catch diode, rated above 60 V")
    sw += d["K"]
    gnd += d["A"]
    lx = part(L_8x8, "8.2uH", "Bourns SRN8040-8R2Y", "Isat >= 4 A")
    sw += lx[1]
    vout += lx[2]
    for _ in range(2):
        cap(vout, gnd, "47uF/16V", C1210, note="X7R")
    fb = Net("FB")
    fb += u["FB"]
    res(vout, fb, "100k", note="5.4 V: 0.75 * (1 + 100/16.2)")
    res(fb, gnd, "16.2k")


def power_led(rail: Net, gnd: Net, r: str = "2.2k"):
    a = Net(f"{rail.name}_LED")
    res(rail, a, r)
    d = part(LED, "green", note="Power on")
    a += d["A"]
    gnd += d["K"]


# ------------------------------------------------------------------------------------- backup battery module
def lifepo4_backup(v5_main: Net, v5_back: Net, vcell: Net, gnd: Net):
    """
    1S LiFePO4 18650: CN3058E charger (3.6 V, 500 mA, NTC) + MT3608 boost to 5.4 V.
    The boost runs ONLY when the main 5 V is gone (Q1 holds EN low while V5_MAIN is present).
    """
    # charger
    u = part(CN3058E, "CN3058E", "CN3058E")
    v5_main += u["VIN"]
    gnd += u["GND"], u["PAD"]
    decouple(v5_main, gnd, "10uF")
    vcell += u["BAT"], u["FB"]
    res(u["ISET"], gnd, "2.4k", note="Charge current = 1.205 V x 1011 / R = 508 mA")
    temp = Net("NTC_TEMP")
    temp += u["TEMP"]
    res(v5_main, temp, "6.2k", note="NTC window: pauses below ~3 C and above ~45 C")
    th = part(NTC, "10k B3950", "NCP18XH103F03RB (0603) or 0805 equal", "Glue against the cell")
    temp += th[1]
    gnd += th[2]
    for pin, colour in (("CHRG", "red"), ("DONE", "green")):
        a = Net(f"CHG_{pin}")
        res(v5_main, a, "1k")
        d = part(LED, colour, note=f"{pin.lower()} indicator")
        a += d["A"]
        u[pin] += d["K"]
    bt = part(CELL_TMPL(), "IFR18650", "LiFePO4 IFR18650 1500 mAh",
              "LiFePO4 (3.2 V) ONLY - charger stops at 3.6 V. No under-voltage cut-off on rev A: use a cell with protection")
    vcell += bt["+"]
    gnd += bt["-"]
    decouple(vcell, gnd, "10uF")
    # boost
    b = part(MT3608, "MT3608", "MT3608")
    vcell += b["IN"]
    gnd += b["GND"]
    decouple(vcell, gnd, "22uF")
    sw = Net("BOOST_SW")
    sw += b["SW"]
    lx = part(L_7x7, "4.7uH", "4.7 uH, Isat >= 4 A")
    vcell += lx[1]
    sw += lx[2]
    d = part(D_SMA, "SS34", "SS34")
    sw += d["A"]
    v5_back += d["K"]
    decouple(v5_back, gnd, "22uF", "22uF")
    fb = Net("BOOST_FB")
    fb += b["FB"]
    res(v5_back, fb, "120k", note="5.4 V: 0.6 * (1 + 120/15)")
    res(fb, gnd, "15k")
    en = Net("BOOST_EN")
    en += b["EN"]
    res(vcell, en, "100k", note="Boost on by default…")
    q = part(NMOS, "AO3400A", "AO3400A", "…held off while main 5 V is present")
    en += q["D"]
    gnd += q["S"]
    g = Net("BOOST_INHIBIT")
    g += q["G"]
    res(v5_main, g, "10k")
    res(g, gnd, "100k")


def CELL_TMPL():
    from .parts import CELL
    return CELL
