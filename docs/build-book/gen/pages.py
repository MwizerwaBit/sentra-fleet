"""Build the Randa Car build-book pages (ASD-STE100 style)."""
import os, html
ROOT = os.path.join(os.path.dirname(__file__), "..", "site")

PAGES = [("index.html", "Start"), ("bench.html", "1 · Bench test"), ("build.html", "2 · Board build"),
         ("vehicle.html", "3 · Vehicle"), ("troubleshoot.html", "4 · Troubleshooting"), ("code.html", "Code")]

def layout(fname, title, body):
    nav = "".join(f'<a href="{f}" class="{"on" if f == fname else ""}">{t}</a>' for f, t in PAGES)
    idx = [p[0] for p in PAGES].index(fname)
    prev = f'<a href="{PAGES[idx-1][0]}">← {PAGES[idx-1][1]}</a>' if idx > 0 else "<span></span>"
    nxt = f'<a href="{PAGES[idx+1][0]}">{PAGES[idx+1][1]} →</a>' if idx < len(PAGES) - 1 else "<span></span>"
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)} · Randa Car Build Book</title><link rel="stylesheet" href="assets/style.css"></head>
<body data-page="{fname}">
<header class="top"><div class="bar"><a class="brand" href="index.html">RANDA CAR</a><nav class="sections">{nav}</nav></div></header>
<main>{body}<div class="pager">{prev}{nxt}</div></main>
<footer>Randa Car telemetry unit · Build book rev B · December 2026 · Written in ASD-STE100 style</footer>
<script src="assets/app.js"></script></body></html>"""

def fig(real=None, sch=None, cap=""):
    tabs, views = "", ""
    items = [(real, "Real view"), (sch, "Schematic")]
    items = [(f, n) for f, n in items if f]
    for i, (f, n) in enumerate(items):
        on = " on" if i == 0 else ""
        tabs += f'<button class="{on.strip()}">{n}</button>'
        views += f'<div class="view{on}"><a href="diagrams/{f}.svg" target="_blank"><img src="diagrams/{f}.svg" alt="{n}: {html.escape(cap)}" loading="lazy"></a></div>'
    tabbar = f'<div class="tabs">{tabs}</div>' if len(items) > 1 else ""
    return f'<figure class="fig">{tabbar}{views}<figcaption><span>{cap}</span><span>Tap the drawing to open it full size.</span></figcaption></figure>'

def box(kind, text):
    return f'<div class="box {kind}"><b>{kind.upper()}</b>{text}</div>'

def steps(items):
    return "<ol class='do'>" + "".join(f"<li>{s}</li>" for s in items) + "</ol>"

def step(sid, title, content):
    return (f'<section class="step" id="{sid}"><h3><span class="id">{sid}</span>{title}'
            f'<label class="done"><input type="checkbox" id="cb-{sid}"> Done</label></h3>{content}</section>')

def table(head, rows):
    h = "".join(f"<th>{c}</th>" for c in head)
    r = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in row) + "</tr>" for row in rows)
    return f'<div class="tw"><table><tr>{h}</tr>{r}</table></div>'

def sw(c):
    return f'<span class="sw" style="background:{c}"></span>'

def cmd(*lines):
    return "<pre>" + "\n".join(html.escape(l) for l in lines) + "</pre>"

def page_head(h, lead, toc):
    t = "".join(f'<a href="#{a}">{b}</a>' for a, b in toc)
    return f'<h1>{h}</h1><p class="lead">{lead}</p><div class="progress"><i></i></div><div class="toc">{t}</div>'

# =====================================================================
REPO = "https://github.com/MwizerwaBit/sentra-fleet"

def index():
    b = '<h1>Randa Car telemetry unit</h1><p class="lead">Build book for the test vehicle (Toyota Land Cruiser Prado TX-L). The unit sends position, fuel level and ignition state through 4G to the Sentra Fleet dashboard. It also records every minute when the vehicle is parked.</p>'
    b += '<div class="cards">'
    for f, t, d in [("bench.html", "1 · Bench test", "Test each module on the desk before you solder."),
                    ("build.html", "2 · Board build", "Solder the power, fuel, ignition, LED and button circuits. Connect the modules."),
                    ("vehicle.html", "3 · Vehicle", "Find the wires, install the box, connect it to the dashboard, calibrate the fuel level."),
                    ("troubleshoot.html", "4 · Troubleshooting", "Symptom → cause → repair. LED meanings."),
                    ("code.html", "Code", "Where the firmware is, test programs, settings.")]:
        b += f'<a class="card" href="{f}"><b>{t}</b><span>{d}</span></a>'
    b += "</div>"
    b += "<h2 id='new'>Changes in rev B</h2>" + table(["Change", "Where"], [
        ("PlatformIO replaces Arduino IDE. You do not need Arduino IDE.", "B0, B2"),
        ("Test programs are in the project on GitHub: <code>firmware/bench</code>.", "B2 – B5, D7"),
        ("New circuit: 3 status LEDs, WIFI button, RESET button. <b>R9 (10 kΩ) on GPIO39 is necessary</b>, also without the RESET button.", "D4"),
        ("Complete board drawing with the direction of each part, and an orientation checklist.", "D0, D5"),
        ("The firmware is Sentra Box (GitHub). Settings in <code>secrets.h</code>. The box joins the dashboard after you approve it.", "C7, C8"),
        ("Fuel calibration is in the dashboard. No upload is necessary.", "C9"),
        ("When parked, the box records every minute and sends every 10 minutes. Fuel loss or movement is sent at once.", "C10")])
    b += "<h2 id='use'>How to use this book</h2>" + steps([
        "Do the sections in sequence: 1, 2, 3.",
        "Do each step fully before you start the next step.",
        "Tick <b>Done</b> when a step is complete. The bar at the top shows your progress.",
        "Each drawing has a <b>Real view</b> (what you see) and a <b>Schematic</b> (the circuit). Tap a drawing to open it full size.",
        "Read each WARNING and CAUTION before you do the step."])
    b += "<h2 id='safety'>Safety</h2>"
    b += box("warning", "Do not cut, splice or measure airbag (SRS) wires. SRS wires and connectors are usually yellow. Incorrect work can cause the airbag to inflate.")
    b += box("warning", "Do not solder or use a flame near the fuel tank or fuel lines. Fuel vapour can catch fire.")
    b += box("caution", "Disconnect the battery negative (−) terminal before you splice power wires. Then wait 90 seconds before you work near the dashboard.")
    b += box("caution", "Install the fuse F1 as the first part after the splice. Without F1, a short circuit can melt the wires.")
    b += "<h2 id='parts'>Parts list (final)</h2>"
    rows = [
        ("ESP32 DevKit (38-pin)", "U3", "have"), ("LM2596 DC-DC module", "U2, set to 5.0 V", "have"), ("NEO-6M GPS (GY-GPS6MV2)", "U4", "have"),
        ("Air780EX mini 4G board", "U5", "have"), ("microSD module", "U6", "have"), ("MCP6002 op-amp", "U1", "have"),
        ("2N3904 NPN transistor ×3", "Q1, Q2, spare", "have"), ("1N5822 Schottky diode", "D1", "have"), ("1N5819 Schottky diode ×2", "D3, D4", "have"),
        ("100 kΩ 1 W", "R1", "have"), ("22 kΩ 1 W ×3", "R2 (1 to 3 in series, step C3)", "have"), ("1 kΩ 1 W", "R3", "have"),
        ("10 kΩ 1 W ×3", "R4, R5, R6", "have"), ("10 kΩ + 2.2 kΩ", "R7, R8 (battery voltage)", "have"),
        ("1000 µF 35 V electrolytic", "C1", "have"), ("470 µF 10 V electrolytic", "C5", "have"), ("100 nF ceramic (104) ×4–6", "C2, C3, C4, C6", "have"),
        ("10 kΩ potentiometer", "Bench fuel simulator", "have"), ("Perfboard 8 × 12 cm", "Main board", "have"),
        ("Car GPS antenna + GSM antenna", "", "have"), ("IPEX → RP-SMA pigtail", "Modem antenna", "have"),
        ("Solder, heat-shrink, Kapton tape, double-sided tape, jumper wires", "", "have"), ("Multimeter, soldering iron", "Tools", "have"),
        ("10 kΩ resistor (¼ W is OK)", "R9: GPIO39 pull-up (step D4). Necessary.", "buy"),
        ("1 kΩ resistor ×3 (¼ W is OK)", "R10, R11, R12: LED resistors", "buy"),
        ("5 mm LED: red, blue, green", "D5, D6, D7: status LEDs", "buy"),
        ("6 mm push button ×2", "SW1 WIFI, SW2 RESET", "buy"),
        ("TVS diode 1.5KE18A", "D2", "buy"), ("Inline fuse holder 5×20 mm + fuses F3A or T2A ×4", "F1", "buy"),
        ("Flexible cable 2 × 1.0 mm², 2 m", "+12 V and GND", "buy"), ("4-core alarm cable, 3 m", "ACC, FUEL, SGND", "buy"),
        ("IPEX → SMA pigtail (pin/hole to match GPS antenna)", "GPS antenna", "buy"), ("microSD card 16–32 GB", "", "buy"),
        ("Nano SIM + data bundle", "", "buy"), ("Screw terminals 2-pin ×5", "J1, J2, J3", "buy"), ("Waterproof box + cable glands", "", "buy"),
        ("Cable ties", "", "buy"), ("Female header strips 2 × 19 pins + male header pins", "ESP32 socket, 5 V / GND pins", "buy")]
    b += table(["Part", "Use", "Status"], [(a, c, f'<span class="pill {s}">{"have" if s=="have" else "to buy"}</span>') for a, c, s in rows])
    b += box("note", "Status shows the list from rev A. Change it for your stock. R9 to R12, the LEDs and the buttons are new in rev B.")
    b += "<h2 id='colours'>Wire colours used in this book</h2>"
    b += table(["Colour", "Signal"], [
        (sw("#7a4a26") + "Brown", "+12 V after fuse F1 (2 × 1.0 mm² cable)"), (sw("#1f63c6") + "Blue", "GND (2 × 1.0 mm² cable)"),
        (sw("#2e9d3e") + "Green", "ACC (ignition) – alarm cable"), (sw("#f5f5f5") + "White", "FUEL signal – alarm cable"),
        (sw("#1e1e1e") + "Black", "SGND / GND"), (sw("#d32f2f") + "Red", "+5 V"), (sw("#7b3fb0") + "Purple", "+3.3 V")])
    b += box("note", "Jumper wires have random colours. Use the pin names, not the colours, when you connect modules.")
    return layout("index.html", "Start", b)

# =====================================================================
def bench():
    b = page_head("1 · Bench test", "Test each module on the desk. Use jumper wires. Do not solder yet.",
                  [("B0", "B0 Software"), ("B1", "B1 LM2596"), ("B2", "B2 ESP32"), ("B3", "B3 GPS"), ("B4", "B4 4G modem"), ("B5", "B5 SD card"), ("B6", "B6 Result")])
    b += step("B0", "Install the software", steps([
        "Install <b>VS Code</b>. Open <i>Extensions</i>. Install <b>PlatformIO IDE</b>. It installs its own Python. You do not need Arduino IDE.",
        f"Get the project: on <a href='{REPO}'>GitHub</a> click <b>Code → Download ZIP</b> and unzip it, or use <code>git clone</code>.",
        "In VS Code, open <i>PlatformIO → New Terminal</i> (in the PlatformIO sidebar). In this terminal the command <code>pio</code> works."]) +
        box("note", "Command line only (no VS Code): <code>pip install platformio</code>. On Windows, if <i>pio is not recognized</i>, see <a href='troubleshoot.html#t-pc'>Troubleshooting</a>.") +
        box("note", "The first build downloads the ESP32 tools (about 300 MB, 5 – 60 minutes). Do not change the network during the download. After that, a build takes about 1 minute."))
    b += step("B1", "Set the LM2596 output to 5.0 V", box("caution", "Do not connect a module before the output is 5.0 V. The output can go up to 35 V and can destroy the ESP32.") + steps([
        "Connect the 12 V adapter + to <b>IN+</b> and − to <b>IN−</b>.",
        "Set the multimeter to V DC. Put the probes on <b>OUT+</b> and <b>OUT−</b>.",
        "Turn the brass screw of the blue trimmer. Stop when the multimeter shows <b>5.0 – 5.1 V</b>.",
        "Disconnect the 12 V adapter."]) + fig("b1_lm2596_set", None, "LM2596 set-up") +
        box("note", "Many turns of the screw can be necessary before the voltage changes. Turn clockwise to increase on most modules."))
    b += step("B2", "Connect the ESP32 to the computer", steps([
        "Connect the ESP32 to the computer with a USB <b>data</b> cable.",
        "In the PlatformIO terminal, go to the test programs and upload the GPS test:" +
        cmd("cd sentra-fleet/firmware/bench", "pio run -e gps -t upload -t monitor"),
        "PlatformIO finds the port. If you have more than one port, add <code>--upload-port COM5</code> (your port).",
        "If the upload stops at <i>Connecting…</i>, push and hold <b>BOOT</b> until the upload starts.",
        "To stop the monitor, push <kbd>Ctrl</kbd> + <kbd>C</kbd>."]) + fig("b2_esp32_usb", None, "ESP32 on USB") +
        box("pass", "The upload ends with <i>Hard resetting via RTS pin</i> and <i>SUCCESS</i>."))
    b += step("B3", "Test the GPS module", steps([
        "Disconnect the USB cable.",
        "Connect GPS <b>VCC → 5V</b>, <b>GND → GND</b>, <b>TX → GPIO25</b>, <b>RX → GPIO26</b>.",
        "Connect the GPS antenna with the IPEX → SMA pigtail. Put the antenna near a window or outdoors.",
        "Connect the USB cable. Run:" + cmd("pio run -e gps -t upload -t monitor"),
        "Wait 1 to 3 minutes for the first fix."]) + fig("b3_gps", "b3_gps_sch", "GPS bench wiring") +
        box("pass", "The monitor shows <i>RESULT : PASS</i>, 6 or more satellites and HDOP less than 2.0."))
    b += step("B4", "Test the 4G modem", box("caution", "Do not supply the modem from the ESP32 5V pin. The modem can draw 1 A or more when it transmits. Use the LM2596.") + steps([
        "Put the nano SIM in the modem. Use a SIM without a PIN code.",
        "Connect the antenna. Make sure that one connector has a <b>pin</b> and the other has a <b>hole</b>.",
        "Connect LM2596 <b>OUT+ → modem 5V</b> and <b>OUT− → modem GND</b>.",
        "Connect <b>modem GND → ESP32 GND</b>.",
        "Connect <b>modem TX → GPIO16</b> and <b>modem RX → GPIO17</b>.",
        "Supply 12 V to the LM2596. Run:" + cmd("pio run -e modem -t upload -t monitor"),
        "After the automatic checks, you can type AT commands and push Enter."]) +
        fig("b4_modem", "b4_modem_sch", "4G modem bench wiring") +
        table(["Command", "Good answer", "Meaning"], [("AT+CPIN?", "+CPIN: READY", "SIM is OK"), ("AT+CSQ", "+CSQ: 10 … 31", "Signal level (99 = no signal)"),
                                                    ("AT+CEREG?", "+CEREG: 0,1 or 0,5", "Registered on the network"), ("AT+CGATT?", "+CGATT: 1", "Data is available")]) +
        box("note", "The modem pin names on your board can be different (for example VIN, VCC, TXD, RXD, PWRKEY). Compare with the labels on the board. If the modem does not answer, push its PWR button for 1 second."))
    b += step("B5", "Test the microSD module", steps([
        "Format the card as <b>FAT32</b> on the computer.",
        "Connect <b>GND → GND, VCC → 5V, MISO → GPIO19, MOSI → GPIO23, SCK → GPIO18, CS → GPIO5</b>.",
        "Put the card in the module. Run:" + cmd("pio run -e sd -t upload -t monitor")]) + fig("b5_sd", "b5_sd_sch", "microSD bench wiring") +
        box("pass", "The monitor shows <i>Read back : Randa Car SD test line</i> and <i>RESULT: PASS</i>."))
    b += step("B6", "Record the bench result", table(["Module", "Test", "Result"], [
        ("LM2596", "Output 5.0 – 5.1 V", "☐ pass"), ("GPS", "Fix, ≥ 6 satellites", "☐ pass"), ("Modem", "CEREG 0,1 and CGATT 1", "☐ pass"), ("SD card", "Write and read", "☐ pass")]) +
        box("note", "Go to section 2 only when all 4 modules pass."))
    return layout("bench.html", "Bench test", b)

# =====================================================================
def build():
    b = page_head("2 · Board build", "Solder the circuits on the 8 × 12 cm perfboard. Do one section at a time. Test each section.",
                  [("D0", "D0 Plan"), ("D1", "D1 Power"), ("D2", "D2 Fuel"), ("D3", "D3 Ignition"), ("D4", "D4 LEDs + buttons"), ("D5", "D5 Inspect"),
                   ("D6", "D6 ESP32"), ("D7", "D7 Test"), ("sch", "Schematic")])
    b += box("caution", "Disconnect all power before you solder. Let each joint cool before you move the board.")
    b += step("D0", "Plan the board", steps([
        "Put the parts on the board before you solder. Use the zones in the drawing.",
        "Solder two 19-pin female header strips for the ESP32. Measure the distance between the ESP32 pin rows first (often 10 holes).",
        "Keep a free area near the board edge for the 3 LEDs and 2 buttons (step D4). The LEDs must be visible when the box is open.",
        "Fix the GPS, modem and SD modules in the box with double-sided tape. Do not tape over the antenna or the SIM slot.",
        "Put the cable glands on the bottom side of the box."]) + fig("d4_layout", None, "Placement in the box") +
        "<h4>Complete board: orientation</h4><p>Use this drawing to see where each section goes and which way each part faces. Steps D1 – D4 show each section in detail.</p>" +
        fig("d0_board", None, "Complete board, orientation of each part") +
        "<h4>Orientation checklist</h4><p>Examine each part before you solder it. A reversed part can damage the board at power-on.</p>" +
        table(["Part", "Correct direction", "If reversed"], [
            ("J1, J2, J3 screw terminals", "Wire openings point to the LEFT board edge (to the cable glands)", "Wires are difficult to connect"),
            ("D1 1N5822", "Band points to the LM2596 (away from J1)", "No power to the board"),
            ("D2 1.5KE18A (TVS)", "Band points to the +12 V line", "<b>Fuse F1 blows</b> at power-on"),
            ("C1 1000 µF, C5 470 µF", "Stripe (−) to GND", "<b>Capacitor can burst</b>"),
            ("LM2596 module", "IN+ / IN− to the J1 side, OUT+ / OUT− to the header pins", "<b>Module and ESP32 damaged</b>"),
            ("U1 MCP6002", "Notch and dot (pin 1) point to the RIGHT", "U1 gets hot, fuel reading wrong"),
            ("D3 1N5819", "Band to junction B (the GPIO34 line)", "Fuel reading always about 0"),
            ("D4 1N5819", "Band to the 3V3 pad", "Fuel reading always about 0"),
            ("Q1, Q2 2N3904", "Flat face to you: legs E, B, C from left to right", "Ignition or modem power key does not work"),
            ("LEDs D5, D6, D7", "Long leg (+) to the resistor, flat side (−) to GND", "LED stays off (no damage)"),
            ("Buttons SW1, SW2", "Use two DIAGONAL legs", "Button always pushed, or never"),
            ("ESP32", "Antenna to the top edge, USB to the bottom. 3V3 pin = top left (antenna up)", "<b>5 V on the wrong pins: ESP32 damaged</b>"),
            ("Modules (GPS, modem, SD)", "VCC / 5V to the 5V header, GND to GND", "<b>Module damaged</b>")]))
    b += step("D1", "Solder the power section", box("caution", "Install D1 and D2 in the correct direction. The band is the cathode. If D2 is reversed, the fuse blows at power-on.") + steps([
        "Solder terminal block J1 (+12V, GND) at the board edge.",
        "Solder D1 (1N5822). The band points to the LM2596 (away from J1).",
        "Solder D2 (1.5KE18A) from the +12 V line to GND. The band points to the +12 V line.",
        "Solder C1 (1000 µF). The stripe (−) goes to GND.",
        "Solder R7 (10 kΩ) and R8 (2.2 kΩ). Connect a wire from the R7/R8 junction for GPIO35.",
        "Solder the LM2596 module on the board with 4 pins (IN+, IN−, OUT+, OUT−).",
        "Solder 4 male pins for 5 V and 4 male pins for GND next to the LM2596 output."]) +
        fig("d1_power", "d1_power_sch", "Power section") +
        box("pass", "Supply 12 V to J1. The 5V pins show 5.0 – 5.1 V. The R7/R8 junction shows about 2.1 V."))
    b += step("D2", "Solder the fuel input section", box("caution", "U1 pin 1 is next to the dot/notch. In this layout the notch points to the right. Make sure of the direction before you solder.") + steps([
        "Solder terminal block J2 (FUEL, SGND).",
        "Solder R1 (100 kΩ) from FUEL to junction A.",
        "Solder R2 (22 kΩ) and C2 (100 nF) from junction A to GND. See step C3: R2 can change after you measure the vehicle.",
        "Solder U1 (MCP6002). Connect pin 3 to junction A. Connect pin 2 to pin 1.",
        "Connect pin 4 and pin 5 to GND. Connect pin 6 to pin 7.",
        "Connect pin 8 to the 3V3 pad with an insulated wire. Solder C3 (100 nF) from pin 8 to GND.",
        "Solder R3 (1 kΩ) from pin 1 to junction B.",
        "Solder C4 (100 nF) and D3 (1N5819) from junction B to GND. The D3 band goes to junction B.",
        "Solder D4 (1N5819) from junction B to 3V3. The D4 band goes to 3V3."]) +
        fig("d2_fuel", "d2_fuel_sch", "Fuel input section"))
    b += step("D3", "Solder the ignition and power-key section", box("caution", "The 2N3904 legs are E, B, C when the flat face points to you. Do not connect 12 V to the base without R4.") + steps([
        "Solder terminal block J3 (ACC, SPARE).",
        "Solder R4 (10 kΩ) from ACC to the base of Q1. Solder R5 (10 kΩ) from the base of Q1 to GND.",
        "Connect the emitter of Q1 to GND. Connect the collector of Q1 to the GPIO32 pad.",
        "Solder R6 (10 kΩ) from the GPIO4 pad to the base of Q2.",
        "Connect the emitter of Q2 to GND. Connect the collector of Q2 to the modem PWR pad."]) +
        fig("d3_ignition", "d3_ignition_sch", "Ignition and power key"))
    b += step("D4", "Solder the status LEDs and the service buttons",
        box("caution", "Install R9 (10 kΩ from GPIO39 to 3V3) also if you do not install the RESET button. Without R9, GPIO39 floats. The box can then see a long button push and reset its settings.") + steps([
        "Solder R10, R11 and R12 (1 kΩ) in a row. One end of each goes to a signal pad: GPIO27, GPIO14, GPIO13.",
        "Solder the LEDs: red D5 after R10, blue D6 after R11, green D7 after R12. The long leg (+) goes to the resistor. The flat side (−) goes to the GND line.",
        "Solder SW1 (WIFI button). Use two <b>diagonal</b> legs: one to the GPIO33 pad, one to the GND line.",
        "Solder SW2 (RESET button). Use two diagonal legs: one to the GPIO39 pad, one to the GND line.",
        "Solder R9 (10 kΩ) from the GPIO39 pad to the 3V3 pad.",
        "Connect the GND line to a GND header pin."]) +
        fig("d4_leds", "d4_leds_sch", "Status LEDs and service buttons") +
        table(["Part", "ESP32 pin", "Function"], [
            ("D5 red + R10", "GPIO27", "Power and system"), ("D6 blue + R11", "GPIO14", "Network (4G / WiFi)"), ("D7 green + R12", "GPIO13", "GPS"),
            ("SW1 WIFI", "GPIO33 (internal pull-up)", "Short push: WiFi set-up window, LEDs on for 3 min"),
            ("SW2 RESET + R9", "GPIO39 = VN (R9 pull-up)", "Hold 5 s: LEDs on · 8 s: all LEDs flash · 10 s: settings reset")]) +
        box("note", "On most ESP32 boards GPIO39 has the label <b>VN</b> (or SVN, SN). It is the 4th pin on the 3V3 side. Do not use VP (GPIO36) or EN.") +
        box("note", "The LEDs are off in normal operation. This saves power and keeps the box discreet. See <a href='troubleshoot.html#t-led'>LED meanings</a>."))
    b += step("D5", "Inspect the board before power-on", steps([
        "Examine each joint with a light. Remove solder bridges.",
        "Compare each part with the <a href='#D0'>orientation checklist</a> (step D0).",
        "Set the multimeter to Ω. Do the measurements in the table with no power on the board."]) +
        table(["Measure between", "Correct value", "If incorrect"], [
            ("J1 +12V and GND", "More than 1 kΩ (C1 charges, value increases)", "Short circuit: examine D2 direction and solder bridges"),
            ("5V pins and GND pins", "More than 1 kΩ", "Solder bridge near the LM2596"),
            ("J2 FUEL and GND", "About 122 kΩ (R1 + R2)", "R1 or R2 not soldered"),
            ("J3 ACC and GND", "About 20 kΩ (R4 + R5)", "R4 or R5 not soldered"),
            ("3V3 pad and GND", "More than 1 kΩ", "D4 reversed or bridge"),
            ("GPIO39 pad and 3V3 pad", "About 10 kΩ (R9)", "R9 not soldered"),
            ("GPIO33 pad and GND, SW1 pushed", "Less than 1 Ω", "SW1 legs not diagonal")]))
    b += step("D6", "Connect the ESP32 and the modules", steps([
        "Put the ESP32 in the female headers. The USB connector points to the board edge.",
        "Connect the board pads to the ESP32 pins as in the drawing and the table.",
        "Connect the GPS, modem and SD module to the ESP32 with the same pins as in B3, B4 and B5.",
        "Supply the modules from the 5V and GND pins next to the LM2596.",
        "Connect the modem PWR pin to the modem PWR pad (Q2).",
        "Solder C5 (470 µF) and C6 (100 nF) at the modem 5V and GND pins. The stripe (−) goes to GND."]) +
        fig("d5_wiring", None, "Main board to ESP32") +
        table(["ESP32 pin", "Connects to", "From step"], [
            ("5V", "5V header pin", "D1"), ("GND", "GND header pin", "D1"), ("3V3", "3V3 pad", "D2, D4"), ("GPIO34", "Fuel output (junction B)", "D2"),
            ("GPIO35", "R7/R8 junction", "D1"), ("GPIO32", "Q1 collector", "D3"), ("GPIO4", "R6 (Q2 base)", "D3"),
            ("GPIO27 / 14 / 13", "R10 / R11 / R12 (red / blue / green LED)", "D4"), ("GPIO33", "SW1 WIFI", "D4"), ("GPIO39 (VN)", "SW2 RESET + R9", "D4"),
            ("GPIO25 / GPIO26", "GPS TX / RX", "B3"), ("GPIO16 / GPIO17", "Modem TX / RX", "B4"), ("GPIO23 / 19 / 18 / 5", "SD MOSI / MISO / SCK / CS", "B5")]))
    b += step("D7", "Test the inputs, LEDs and buttons on the bench", steps([
        "Connect the 12 V adapter to J1.",
        "Connect the potentiometer: one end to +12 V, the other end to GND, the wiper to J2 FUEL. Connect J2 SGND to GND.",
        "Run:" + cmd("pio run -e inputs -t upload -t monitor"),
        "At the start, the red, blue and green LEDs come on one after the other.",
        "Turn the potentiometer from one end to the other.",
        "Touch the green wire to J3 ACC. Then remove it.",
        "Push SW1, then SW2.",
        "Type <kbd>p</kbd> and push Enter. Look at the modem LED."]) + fig("d6_test", None, "Bench input test") +
        table(["Action", "Correct result"], [("Turn potentiometer", "pin34 mV changes smoothly from about 0 to about 2100 mV (with a 12 V adapter)"),
                                             ("Potentiometer at maximum", "Fuel input V shows the adapter voltage (about 12 V). pin34 is never above 3000 mV"),
                                             ("No wire on ACC", "key off"), ("Wire on ACC", "KEY ON"),
                                             ("No button pushed", "WIFI btn and RESET btn both show <b>-</b>. If RESET shows PRESSED: R9 is missing"),
                                             ("Push SW1 / SW2", "PRESSED. The blue / green LED comes on"),
                                             ("Type p", "Modem LED changes (modem turns on or off)"), ("Battery V", "Shows the adapter voltage ± 0.3 V")]))
    b += '<h2 id="sch">Complete schematic</h2>' + fig(None, "full_schematic", "System overview") + fig(None, "d1_power_sch", "Sheet 1") + fig(None, "d2_fuel_sch", "Sheet 2") + fig(None, "d3_ignition_sch", "Sheet 3") + fig(None, "d4_leds_sch", "Sheet 4")
    return layout("build.html", "Board build", b)

# =====================================================================
def vehicle():
    b = page_head("3 · Vehicle measurement and installation", "Toyota Land Cruiser Prado TX-L. Measure first. Then install. Then connect to the dashboard and calibrate.",
                  [("C0", "C0 Prepare"), ("C1", "C1 Radio wires"), ("C2", "C2 Fuel wire"), ("C3", "C3 Set R2"), ("C4", "C4 Splice"), ("C5", "C5 Install"),
                   ("C6", "C6 Connect"), ("C7", "C7 Cloud"), ("C8", "C8 Firmware"), ("C9", "C9 Calibrate"), ("C10", "C10 Final check")])
    b += box("warning", "Do not cut, splice or measure yellow SRS (airbag) wires or connectors.")
    b += step("C0", "Prepare the vehicle", steps([
        "Park on level ground. Apply the parking brake.",
        "Get: multimeter, plastic trim tools, soldering iron, solder, heat-shrink, Kapton tape, cable ties.",
        "Make a note of the radio code (if the radio has one).",
        "Do not disconnect the battery yet. You need power for the measurements in C1 and C2."]))
    b += step("C1", "Find the 3 power wires at the radio", steps([
        "Remove the centre trim panel with the plastic trim tools.",
        "Remove the screws of the radio (head unit). Pull it forward. Do not disconnect the connectors.",
        "Set the multimeter to V DC. Put the black probe on bare metal of the vehicle.",
        "Turn the key OFF. Touch each wire with the red probe (from the back of the connector).",
        "Turn the key ON (engine OFF). Touch each wire again.",
        "Find wire A, wire B and wire C as in the table. Put a piece of tape with the letter on each wire."]) +
        fig("c1_radio", None, "Radio connector measurement") +
        table(["Wire", "Key OFF", "Key ON", "Use"], [("A", "12 V", "12 V", "+12 V supply (to fuse F1)"), ("B", "0 V", "12 V", "ACC → J3 ACC"), ("C", "0 Ω to metal (Ω range, key OFF)", "—", "GND → J1 GND")]) +
        box("caution", "If no wire shows 12 V with the key OFF, do not continue. Speak to the mechanic about a fused supply from the fuse box. The box needs a constant 12 V to record when the vehicle is parked."))
    b += step("C2", "Find the fuel-level wire at the instrument cluster", steps([
        "Remove the cluster surround panel with the trim tools.",
        "Remove the cluster screws. Pull the cluster forward. Do not disconnect the connector.",
        "Turn the key ON (engine OFF).",
        "Measure each wire to vehicle metal (V DC). Push a thin pin next to the wire into the back of the connector.",
        "Find the wire with a voltage that is not 0 V and not battery voltage.",
        "Write the voltage and the fuel gauge position. Example: <i>3.1 V at ¼ tank</i>.",
        "Add 10 L of fuel. Measure again. The voltage must change. This is the FUEL wire.",
        "Find the sender ground wire (0 V) near the FUEL wire. This is SGND."]) +
        fig("c2_meter", None, "Fuel wire measurement") +
        box("note", "On some vehicles the cluster gets the fuel level as data (CAN bus) and no voltage changes. Then speak to the mechanic about the OBD-II port (PID 0x2F). Do not continue with C3.") +
        table(["Measurement", "Your value"], [("Fuel wire voltage, near empty", "______ V"), ("Fuel wire voltage, full", "______ V"), ("Highest value (Vmax)", "______ V")]))
    b += step("C3", "Set R2 for your fuel voltage", steps([
        "Find your highest fuel voltage (Vmax) in the table from C2.",
        "Select R2 from this table. Use the 22 kΩ resistors in series.",
        "Write the R2 value. In step C8 you enter it in the dashboard (<i>Settings → Divider R2</i>, for information only)."]) +
        table(["Vmax", "R2", "How", "Voltage at GPIO34 at Vmax"], [
            ("7.5 – 14.5 V", "22 kΩ", "1 × 22 kΩ (as built)", "1.3 – 2.6 V"),
            ("4.5 – 7.5 V", "44 kΩ", "2 × 22 kΩ in series", "1.4 – 2.3 V"),
            ("up to 4.5 V", "66 kΩ", "3 × 22 kΩ in series", "up to 1.8 V")]) +
        '<p>Formula: V<sub>pin</sub> = V<sub>fuel</sub> × R2 ÷ (R1 + R2). Keep V<sub>pin</sub> between 0.2 V and 2.9 V.</p>' +
        box("note", "The calibration (C9) uses the voltage at GPIO34. A different R2 does not need a firmware change. If you use the D7 test again, change <code>FUEL_R2</code> in <code>firmware/bench/src/inputs_test.cpp</code>."))
    b += step("C4", "Make the splices", box("caution", "Disconnect the battery negative (−) terminal now. Wait 90 seconds.") + steps([
        "Remove 10 mm of insulation from the car wire. Do not cut the copper.",
        "Wrap the new wire around the bare copper 3 times.",
        "Solder the joint. Let it cool.",
        "Wrap the joint with Kapton tape, then with insulation tape. Fix it to the harness with a cable tie.",
        "Do this for wire A (to the fuse holder F1), wire B (ACC), wire C (GND), the FUEL wire and the SGND wire."]) +
        fig("c3_splice", None, "Solder splice") +
        box("caution", "Install the fuse holder F1 directly at the wire A splice (less than 20 cm). Put the fuse in only at step C6."))
    b += step("C5", "Install the box and the antennas", steps([
        "Install the box behind the glovebox (passenger side). Fix it with cable ties. Glands point down.",
        "Install the GPS antenna on the top of the dashboard, below the windscreen. The flat side points down.",
        "Install the 4G antenna in a top corner of the windscreen. Keep 20 cm or more from the GPS antenna.",
        "Put the cables behind the trim panels. Do not put cables near the pedals or the steering column.",
        "Attach the cables every 20 – 30 cm with cable ties."]) + fig("c4_route", None, "Positions in the vehicle") +
        box("note", "Put the box where you can open it. You need the USB port, the LEDs and the buttons for service."))
    b += step("C6", "Connect and supply power", steps([
        "Connect the 2 × 1.0 mm² cable: brown from F1 to J1 +12V, blue from wire C to J1 GND.",
        "Connect the alarm cable: wire B to J3 ACC, FUEL to J2 FUEL, SGND to J2 SGND.",
        "Connect the GPS and 4G antenna cables to the box.",
        "Connect the battery negative (−) terminal.",
        "Put the fuse in F1.",
        "Measure J1: 12 – 14.5 V. Measure the 5V pins: 5.0 – 5.1 V."]) + fig("c5_final", None, "Final connection") +
        box("pass", "Key OFF: J3 ACC = 0 V. Key ON: J3 ACC = 12 V. Fuse F1 is intact."))
    b += step("C7", "Make sure that the cloud and the dashboard work", steps([
        f"Do this one time for all vehicles. Follow <a href='{REPO}/blob/main/docs/DEPLOY.md'>docs/DEPLOY.md</a> on GitHub (about 1.5 – 2.5 hours the first time).",
        "Write down: the <b>API address</b> (for example <code>https://sentra-api.&lt;name&gt;.workers.dev</code>) and the <b>provision key</b> (the <code>PROVISION_KEYS</code> secret).",
        "Log in to the dashboard."]) +
        box("pass", "You can log in to the dashboard. If the cloud is already in use for other vehicles, this step is done."))
    b += step("C8", "Install the firmware and connect the box to the dashboard", steps([
        "In the project, copy <code>firmware/include/secrets.h.example</code> to <code>firmware/include/secrets.h</code>.",
        "In <code>secrets.h</code>, write the API address in <code>SENTRA_SERVER_URL</code> (no <code>/</code> at the end) and the provision key in <code>SENTRA_PROVISION_KEY</code>. Keep <code>SENTRA_DEFAULT_APN</code> empty, or write <code>internet</code> (MTN and Airtel Rwanda).",
        "Connect the laptop to the ESP32 with the USB cable. Turn the key ON.",
        "Run:" + cmd("cd sentra-fleet/firmware", "pio run -e proto_a -t upload -t monitor"),
        "In the monitor, look for <i>Sentra Box 0.1.0 (proto-a)</i>, then <i>MODEM data UP</i>, then <i>CLOUD pending approval</i>.",
        "In the dashboard, the box shows <b>Waiting approval</b>. Click <b>Approve</b>.",
        "In about 1 minute, the monitor shows <i>CLOUD approved, token stored</i>.",
        "In the dashboard, open the vehicle (<b>Settings, calibration &amp; commands</b>). Write the plate (for example <code>RAD 123 A</code>) and the name. In <i>Settings</i>, write the R2 value from C3."]) +
        box("caution", "<code>secrets.h</code> contains the provision key. Do not share it and do not put it on GitHub. It is excluded from Git.") +
        box("pass", "The vehicle shows on the dashboard map with its plate. Speed, fuel (raw value) and battery voltage change."))
    b += step("C9", "Calibrate the fuel level in the dashboard", steps([
        "Drive until the low-fuel light comes on.",
        "Park on level ground. Turn the key ON, engine OFF. Wait 60 seconds.",
        "In the dashboard, open the vehicle → <b>Calibration</b>. Type the litres in the tank in <b>Litres in tank now</b>. Click <b>Add current reading</b>.",
        "Add 10 L at the fuel station. Do steps 2 and 3 again.",
        "Do step 4 again until the tank is full.",
        "Click <b>Save calibration</b>. The litres change at once. You do not upload the firmware again."]) +
        table(["Fuel added (L)", "Litres in tank", "Reading (mV)"], [("0 (low-fuel light)", "≈ 10", ""), ("10", "", ""), ("20", "", ""), ("30", "", ""), ("40", "", ""), ("50", "", ""), ("60", "", ""), ("Full", "", "")]) +
        box("pass", "After a full fill-up, the litres on the dashboard are within 5 % of the litres on the fuel station receipt."))
    b += step("C10", "Do the final check", steps([
        "Drive for 10 minutes. On the dashboard, select the vehicle. The route shows on the map. Point to the route: time, speed and fuel show.",
        "Park. Turn the key OFF. Wait 10 minutes. The box goes into the <b>parked watch</b>: it records every minute and sends every 10 minutes.",
        "After 30 minutes, look at the fuel chart. The line has no gap while the vehicle was parked.",
        "Close the box. Put the trim panels back."]) +
        table(["When parked, this is sent at once", "Event on the dashboard"], [
            ("Fuel level changes (theft or refuel)", "Fuel jump (while parked)"), ("Vehicle moves more than 50 m, or faster than 8 km/h, with the key OFF", "Moved with ignition off"),
            ("Key ON", "Ignition on"), ("Car battery below 11.8 V", "Low voltage (while parked)")]) +
        box("note", "Parked current is about 15 – 20 mA (estimate). This uses 20 % of a good 60 Ah battery in about 3 – 4 weeks. Below 11.8 V the box records every 4 minutes to save the battery."))
    return layout("vehicle.html", "Vehicle", b)

# =====================================================================
def trouble():
    b = page_head("4 · Troubleshooting", "Find the symptom. Do the repairs in sequence. Stop when the fault is repaired.",
                  [("t-pc", "Computer"), ("t-led", "LEDs"), ("t-gps", "GPS"), ("t-modem", "Modem"), ("t-cloud", "Dashboard"), ("t-power", "Power"),
                   ("t-fuel", "Fuel"), ("t-ign", "Ignition"), ("t-btn", "Buttons"), ("t-sd", "SD")])
    sections = [
        ("t-pc", "Computer and upload", [
            ("<i>pio is not recognized</i> (Windows)", "pip put pio.exe in a folder that is not in PATH.", "Use the PlatformIO terminal in VS Code, or run <code>python -m platformio …</code>, or add the Python <i>Scripts</i> folder to PATH and open a new terminal."),
            ("Download stops (0 % or no progress)", "Network changed during the download.", "Close the terminal. Delete <code>%USERPROFILE%\\.platformio\\.cache\\downloads</code>. Run the command again on one network."),
            ("Build error: <i>secrets.h: No such file</i>", "secrets.h not made.", "Do step C8, item 1."),
            ("No port found", "USB cable is charge-only. USB driver missing.", "Use a data cable. Install the CP210x or CH340 driver (see the chip on the ESP32 board)."),
            ("Upload stops at Connecting…", "ESP32 does not enter upload mode.", "Push and hold BOOT until the upload starts."),
            ("Random text in the monitor", "Incorrect baud rate.", "Use <code>pio device monitor -b 115200</code>.")]),
        ("t-gps", "GPS", [
            ("NO DATA", "TX/RX wires swapped. No power.", "GPS TX goes to GPIO25. Measure 5 V at GPS VCC."),
            ("Data but no fix", "Antenna indoors or not connected. Metal above the antenna.", "Put the antenna outdoors. Wait 3 minutes. Examine the IPEX connector."),
            ("No fix in the vehicle only", "Windscreen has a metal (heat-reflective) layer.", "Move the antenna to the black dot area of the windscreen or to the roof.")]),
        ("t-modem", "4G modem", [
            ("(no answer)", "TX/RX swapped. No common GND. No power.", "Modem TX → GPIO16, RX → GPIO17. Connect GNDs. Supply 5 V from the LM2596."),
            ("ESP32 resets when the modem starts", "Supply voltage falls during transmission.", "Install C5 470 µF at the modem. Use short power wires. Make sure LM2596 = 5.0 V."),
            ("+CPIN: SIM PIN or ERROR", "SIM has a PIN code or is not inserted correctly.", "Remove the PIN in a phone. Insert the SIM again (examine the direction)."),
            ("+CSQ: 99,99", "No antenna signal.", "Examine the antenna connector: pin must meet hole (SMA vs RP-SMA)."),
            ("+CEREG: 0,2 for a long time", "Searching. Network band not supported or SIM not active.", "Test the SIM in a phone. Ask the operator which LTE bands are used."),
            ("+CEREG: 0,3", "Network denies the SIM.", "Register or activate the SIM with the operator."),
            ("MODEM data FAIL", "Incorrect APN. No data bundle.", "Write <code>internet</code> in the APN (dashboard Settings or secrets.h). Buy a data bundle.")]),
        ("t-cloud", "Dashboard and cloud", [
            ("Monitor: <i>CLOUD pending approval</i>", "Normal for a new box.", "In the dashboard, click <b>Approve</b> on the box."),
            ("Monitor: <i>CLOUD rejected</i>", "Provision key in secrets.h is not in PROVISION_KEYS, or the box was rejected.", "Correct <code>SENTRA_PROVISION_KEY</code> and upload again."),
            ("Monitor: <i>register failed http …</i>", "Incorrect API address. No internet.", "Open the API address in a phone browser: it must show <code>{\"name\":\"sentra-api\"…}</code>."),
            ("Monitor: <i>token rejected -&gt; register again</i>", "The box was revoked in the dashboard.", "Approve the box again."),
            ("Vehicle not on the map", "No GPS fix yet.", "Wait 3 minutes outdoors. See GPS above."),
            ("<i>Parked — no upload</i> on the dashboard", "No coverage where parked, box unplugged, or car battery disconnected.", "Data is kept on the SD card and sent later. Examine fuse F1 and J1.")]),
        ("t-power", "Power", [
            ("Fuse F1 blows at power-on", "D2 (TVS) reversed. Short circuit. Quick 2 A fuse too small.", "D2 band to +12 V. Measure J1 in Ω (step D5). Use F3A or T2A."),
            ("LM2596 output not 5 V", "Trimmer not set. Input lower than 7 V.", "Do step B1 again. Measure J1."),
            ("LM2596 hot", "Short circuit on 5 V. Too much load.", "Disconnect the modules. Measure 5 V pins to GND in Ω."),
            ("Vehicle battery flat after some days", "Weak battery. Box does not sleep (key input). LEDs left on.", "Make sure GPIO32 = HIGH with key OFF. In the dashboard, set <i>Upload while parked</i> to 1800 s. Send <i>Turn lights off</i>.")]),
        ("t-fuel", "Fuel level", [
            ("Reading always about 0 mV", "Incorrect wire. SGND not connected. R1 open.", "Do step C2 again. Connect SGND. Measure R1."),
            ("Reading above 3000 mV", "R2 too large for your voltage.", "Do step C3 again with a smaller R2."),
            ("Value changes when driving", "Fuel moves in the tank.", "Normal. The firmware smooths the value when driving (90 s) and uses a 5 s median when stopped."),
            ("Litres incorrect or not shown", "Calibration not done or incorrect.", "Do step C9 in the dashboard.")]),
        ("t-ign", "Ignition input", [
            ("Always KEY ON", "Q1 legs incorrect. ACC wire is a constant 12 V wire.", "Legs E-B-C with the flat face to you. Do step C1 again."),
            ("Always key off", "R4 not connected. ACC wire incorrect.", "Measure 12 V at J3 with key ON. Measure 0.6 V at Q1 base.")]),
        ("t-btn", "Buttons", [
            ("Settings go back to default by themselves. All LEDs flash fast.", "R9 missing: GPIO39 floats and looks like a long RESET push.", "Install R9 (10 kΩ from GPIO39 to 3V3). Step D4."),
            ("WIFI button does nothing", "Legs not diagonal. Box asleep and button not on GPIO33.", "Do the D7 test. SW1 must show PRESSED.")]),
        ("t-sd", "SD card", [
            ("Card not found (red LED: two blinks)", "Card not FAT32. Card larger than 32 GB (exFAT). Wiring.", "Format FAT32. Use 16–32 GB. Examine the 6 wires."),
            ("Data missing after an outage", "Card full or removed.", "Insert the card fully. Copy and delete old files in <code>/log</code>.")]),
    ]
    for sid, t, rows in sections:
        b += f'<h2 id="{sid}">{t}</h2>' + table(["Symptom", "Possible cause", "Repair"], rows)
        if sid == "t-pc":
            b += '<h2 id="t-led">Status LEDs</h2>'
            b += '<p>The LEDs are off in normal operation. To turn them on: push the WIFI button, or hold RESET for 5 seconds, or use <i>Turn lights on</i> in the dashboard.</p>'
            b += table(["LED", "Pattern", "Meaning"], [
                ("Red", "Steady", "Running normally"), ("Red", "Two blinks", "SD card missing or failed"), ("Red", "Fast", "Vehicle battery low (below 11.8 V)"),
                ("Blue", "Slow", "Connected over 4G"), ("Blue", "Fast", "Searching (4G), or WiFi set-up window open"), ("Blue", "Double", "Connected over WiFi"),
                ("Blue", "Off", "Offline. Data is kept on the SD card"), ("Green", "Steady", "GPS position fix"), ("Green", "Slow", "GPS data, no fix yet"),
                ("Green", "Off", "No data from the GPS module"), ("All", "Very fast flash", "RESET held 8 s: release now to cancel the settings reset")])
    return layout("troubleshoot.html", "Troubleshooting", b)

# =====================================================================
def code():
    b = page_head("Code", f"All code is in the project on <a href='{REPO}'>GitHub</a>. Build and upload it with PlatformIO.",
                  [("files", "Folders"), ("bench", "Test programs"), ("secrets", "secrets.h"), ("settings", "Dashboard settings"), ("data", "Data")])
    b += '<h2 id="files">Folders in the project</h2>'
    b += table(["Folder", "Content"], [
        ("<code>firmware/</code>", "Sentra Box firmware for the ESP32. Environment <code>proto_a</code> = this perfboard unit."),
        ("<code>firmware/bench/</code>", "Test programs for sections 1 and 2."),
        ("<code>firmware/include/board.h</code>", "All pin numbers. The test programs use the same file."),
        ("<code>cloud/</code>, <code>dashboard/</code>", "Server and dashboard (see docs/DEPLOY.md)."),
        ("<code>docs/DEPLOY.md</code>", "How to put the cloud and the dashboard on the internet (step C7).")])
    b += box("note", "This zip also has a copy of the test programs in <code>code/bench</code> (with <code>code/include/board.h</code>). Use the GitHub version when you can.")
    b += '<h2 id="bench">Test programs</h2>' + cmd("cd sentra-fleet/firmware/bench", "pio run -e <test> -t upload -t monitor")
    b += table(["&lt;test&gt;", "Step", "Function"], [
        (f'<a href="{REPO}/blob/main/firmware/bench/src/gps_test.cpp">gps</a>', "B3", "Shows raw GPS data, satellites, HDOP and position."),
        (f'<a href="{REPO}/blob/main/firmware/bench/src/modem_test.cpp">modem</a>', "B4", "Sends the basic AT commands. Then you can type AT commands."),
        (f'<a href="{REPO}/blob/main/firmware/bench/src/sd_test.cpp">sd</a>', "B5", "Writes and reads a test file."),
        (f'<a href="{REPO}/blob/main/firmware/bench/src/inputs_test.cpp">inputs</a>', "D7", "Fuel input, battery voltage, ignition, LEDs, buttons. Type p for a modem power-key pulse.")])
    b += '<h2 id="secrets">Settings in secrets.h (step C8)</h2>'
    b += table(["Setting", "Example", "Use"], [
        ("SENTRA_SERVER_URL", "https://sentra-api.&lt;name&gt;.workers.dev", "API address. No / at the end."),
        ("SENTRA_PROVISION_KEY", "(long random text)", "Same value as the PROVISION_KEYS secret. Lets a new box ask to join."),
        ("SENTRA_DEFAULT_APN", "\"\" or \"internet\"", "Empty = modem selects the APN."),
        ("SENTRA_SETUP_SSID / _PASS", "SENTRA / (8 or more characters)", "Phone hotspot that the box looks for during the 2-minute set-up window.")])
    b += box("note", "Each box gets its own access token when you approve it. The provision key is the same for all boxes. You can revoke one box in the dashboard.")
    b += '<h2 id="settings">Settings in the dashboard (no upload)</h2>'
    b += table(["Group", "Examples", "Default"], [
        ("Recording", "Record by speed (< 40 km/h / ≥ 80 km/h), stopped; upload moving / stopped", "15 s / 5 s, 60 s; 30 s / 120 s"),
        ("Parked watch", "Record while parked, upload while parked, check position, movement alert above, save car battery below", "60 s, 600 s, 300 s, 50 m, 11.8 V"),
        ("Fuel", "Fuel source (sender wire or OBD-II), refuel / theft alert above, divider R1 / R2 (information)", "sender wire, 150 mV, 100 k / 22 k"),
        ("Network", "APN, setup hotspot, known WiFi networks", "—"), ("Lights", "Lights stay on for", "5 min")])
    b += '<h2 id="data">Data</h2>' + steps([
        "The box sends batches of records. Each record has: time, position, speed, fuel (raw and filtered mV), ignition, battery voltage and mode (<code>drv</code> driving, <code>stp</code> stopped, <code>off</code> key off, <code>prk</code> parked).",
        "The cloud converts the fuel reading to litres with the calibration (C9).",
        "If there is no network, batches are kept on the SD card in <code>/q/</code> and sent later, oldest first. A copy of each batch is in <code>/log/&lt;day&gt;.jsonl</code>.",
        "Records sent late are shown in amber on the charts and on the route. Nothing is lost."])
    b += box("note", "Full protocol: SF-DOC-03 Interface Control (docs/word in the project).")
    return layout("code.html", "Code", b)

if __name__ == "__main__":
    for name, fn in [("index.html", index), ("bench.html", bench), ("build.html", build), ("vehicle.html", vehicle), ("troubleshoot.html", trouble), ("code.html", code)]:
        open(os.path.join(ROOT, name), "w").write(fn())
        print(name)
