import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from svglib import *
import schlib as S

OUT = os.path.join(os.path.dirname(__file__), "..", "site", "diagrams")
os.makedirs(OUT, exist_ok=True)
FILES = {}

def save(name, svg):
    p = os.path.join(OUT, name + ".svg")
    open(p, "w").write(svg)
    FILES[name] = p

def board_grid(ox, oy):
    def H(c, r):
        return (ox + 5 + c * 10, oy + 5 + r * 10)
    return H

def pad_label(x, y, s, side="right"):
    if side == "right":
        return tag(x + 8 + len(s) * 3.0, y, s)
    return tag(x - 8 - len(s) * 3.0, y, s)

def term_board(H, c, rows, labels, title):
    """Screw terminal on board holes at col c, given rows (pitch 2 holes)."""
    x, y0 = H(c, rows[0]); _, y1 = H(c, rows[-1])
    s = rect(x - 12, y0 - 10, 18, y1 - y0 + 20, "#2a6fd6", "#123", 1, 2)
    for r, lab in zip(rows, labels):
        cx, cy = H(c, r)
        s += circ(cx - 3, cy, 5.5, "url(#gCan)", "#555") + line(cx - 7, cy, cx + 1, cy, "#555", 1.3)
        s += tag(cx - 40, cy, lab)
    s += txt(x - 3, y0 - 15, title, 8, MAROON, weight="bold")
    return s

def legend(x, y, items):
    s = ""
    for i, (color, lab) in enumerate(items):
        yy = y + i * 16
        s += wire([(x, yy), (x + 26, yy)], color, 3.5) + txt(x + 34, yy + 3, lab, 8.5, "#333", "start")
    return s

def heading(x, y, s, sub=None):
    out = txt(x, y, s, 13, MAROON, "start", "bold")
    if sub:
        out += txt(x, y + 16, sub, 9, "#555", "start")
    return out

# =====================================================================================
# BENCH
# =====================================================================================
def b1_lm2596():
    b = heading(20, 30, "B1 · Set the LM2596 output to 5.0 V", "Nothing is connected to the output yet.")
    ad, ap = adapter12v(30, 110)
    lm, lp = lm2596(250, 100)
    mm, mp = multimeter(520, 70, "5.02", "V DC")
    b += ad + lm + mm
    b += wire([ap["+"], (180, ap["+"][1]), (180, lp["IN+"][1]), lp["IN+"]], "red", label="+12 V", lpos=0.3)
    b += wire([ap["-"], (200, ap["-"][1]), (200, lp["IN-"][1]), lp["IN-"]], "black", label="GND", lpos=0.3)
    b += wire([mp["V"], (mp["V"][0], 260), (440, 260), (440, lp["OUT+"][1]), lp["OUT+"]], "red", 3)
    b += wire([mp["COM"], (mp["COM"][0], 275), (455, 275), (455, lp["OUT-"][1]), lp["OUT-"]], "black", 3)
    sx, sy = lp["SCREW"]
    b += callout(80, 95, 1) + callout(sx - 2, sy + 34, 2) + callout(640, 70, 3)
    b += path(f"M{sx+14},{sy+18} a14,14 0 1 0 -8,-24", MAROON, 2) + poly([(sx + 4, sy - 7), (sx + 12, sy - 4), (sx + 6, sy - 12)], MAROON)
    b += note(sx - 30, sy + 56, "Turn the brass screw. Many turns are necessary.", size=8.5)
    b += note(520, 245, "Read 5.0 – 5.1 V", size=9, color=MAROON) if False else ""
    save("b1_lm2596_set", svg_doc(680, 300, b, title="Set LM2596 to 5 V"))

def b2_usb():
    b = heading(20, 30, "B2 · Connect the ESP32 to the computer", "Use a USB data cable (not a charge-only cable).")
    lt, lp = laptop(40, 110)
    es, ep = esp32(330, 50)
    b += lt + es
    usb = (390, 352)
    b += wire([lp["USB"], (230, 196), (230, 380), (390, 380), usb], "black", 6)
    b += callout(220, 170, 1) + callout(470, 70, 2)
    b += note(470, 100, "Red power LED comes on", size=8.5) if False else ""
    save("b2_esp32_usb", svg_doc(620, 400, b, title="ESP32 USB"))

def b3_gps():
    b = heading(20, 30, "B3 · Connect the GPS module", "4 jumper wires. Put the antenna near a window.")
    ex, ey = 360, 60
    es, ep = esp32(ex, ey, highlight=("5V", "GND", "25", "26"))
    gx, gy = 110, ep["L:25"][1] - 40
    gp, gpp = neo6m(gx, gy, right=True)
    b += es + gp
    tx, txy = gpp["TX"]; rx, rxy = gpp["RX"]; vx, vy = gpp["VCC"]; gx2, gyy = gpp["GND"]
    b += wire([gpp["TX"], ep["L:25"]], "yellow", 3.5, "TX → 25", 0.55)
    b += wire([gpp["RX"], (300, rxy), (300, ep["L:26"][1]), ep["L:26"]], "green", 3.5, "RX ← 26", 0.25)
    b += wire([gpp["GND"], (288, gyy), (288, ep["L:GND"][1]), ep["L:GND"]], "black", 3.5, "GND", 0.8)
    b += wire([gpp["VCC"], (vx + 12, vy), (vx + 12, gy - 22), (40, gy - 22), (40, 420), (340, 420), (340, ep["L:5V"][1]), ep["L:5V"]], "red", 3.5, "5V", 0.62)
    ax, ay = gpp["IPEX"]
    b += wire([(ax, ay), (ax, 89), (110, 89)], "#333", 2.2) + rect(60, 74, 50, 30, "#1a1a1a", "#000", 1, 8) + txt(85, 93, "GPS ant.", 8, "#ddd", weight="bold")
    b += note(40, 122, "GPS antenna + IPEX→SMA pigtail", size=8)
    save("b3_gps", svg_doc(620, 440, b, title="GPS bench wiring"))
    s, gpin = S.module(80, 60, 110, "GPS  NEO-6M", left=(), right=("VCC", "RX", "TX", "GND"))
    e, epin = S.module(400, 60, 130, "ESP32 DevKit", left=("5V", "GPIO26 (TX1)", "GPIO25 (RX1)", "GND"))
    body = s + e
    body += S.W(gpin["VCC"], epin["5V"]) + S.W(gpin["GND"], epin["GND"])
    body += S.W(gpin["RX"], epin["GPIO26 (TX1)"]) + S.W(gpin["TX"], epin["GPIO25 (RX1)"])
    save("b3_gps_sch", S.sch_doc(620, 220, body, "GPS module to ESP32", "Bench B3"))

def b4_modem():
    b = heading(20, 30, "B4 · Connect the 4G modem (Air780EX)", "Modem power comes from the LM2596 (step B1). Connect the grounds together.")
    ex, ey = 400, 60
    es, ep = esp32(ex, ey, highlight=("16", "17", "GND"))
    my = ep["R:16"][1] - 40
    md, mp = air780(610, my)
    lm, lp = lm2596(600, 54)
    b += es + md + lm
    b += wire([lp["OUT+"], (775, lp["OUT+"][1]), (775, 190), (585, 190), (585, mp["5V"][1]), mp["5V"]], "red", 3.5, "5V", 0.62)
    b += wire([lp["OUT-"], (795, lp["OUT-"][1]), (795, 205), (597, 205), (597, mp["GND"][1]), mp["GND"]], "black", 3.5, "GND", 0.18)
    b += wire([ep["R:GND"], (560, ep["R:GND"][1]), (560, 205), (597, 205)], "black", 3.5) + solder_dot(597, 205)
    b += wire([mp["TX"], ep["R:16"]], "white", 3.5, "TX → 16", 0.45)
    b += wire([mp["RX"], (572, mp["RX"][1]), (572, ep["R:17"][1]), ep["R:17"]], "blue", 3.5, "RX ← 17", 0.88)
    b += wire([lp["IN+"], (575, lp["IN+"][1])], "red", 3.5) + tag(552, lp["IN+"][1], "+12V")
    b += wire([lp["IN-"], (575, lp["IN-"][1])], "black", 3.5) + tag(552, lp["IN-"][1], "GND")
    ax, ay = mp["IPEX"]
    b += wire([(ax, ay), (ax + 40, ay + 70), (ax + 40, 420)], "#333", 2.2) + rect(ax + 20, 420, 60, 16, "#222", "#000", 1, 6) + txt(ax + 50, 431, "GSM ant.", 7, "#ddd")
    b += callout(50, 110, 1) + note(66, 114, "Insert the SIM before power-on.", size=9)
    b += note(40, 136, "Modem PWR pin: not connected in this test.", size=8.5)
    save("b4_modem", svg_doc(840, 450, b, title="Modem bench wiring"))
    e, epin = S.module(90, 60, 130, "ESP32 DevKit", right=("GND", "GPIO17 (TX2)", "GPIO16 (RX2)"))
    m, mpin = S.module(430, 60, 120, "Air780EX mini", left=("5V", "GND", "RX", "TX", "PWR"))
    l, lpin = S.module(260, 230, 110, "LM2596 (5.0 V)", left=("IN+", "IN−"), right=("OUT+", "OUT−"))
    body = m + e + l
    body += S.W(epin["GPIO17 (TX2)"], (300, epin["GPIO17 (TX2)"][1]), (300, mpin["RX"][1]), mpin["RX"])
    body += S.W(epin["GPIO16 (RX2)"], (285, epin["GPIO16 (RX2)"][1]), (285, mpin["TX"][1]), mpin["TX"])
    body += S.W(epin["GND"], (330, epin["GND"][1]), (330, mpin["GND"][1]), mpin["GND"])
    body += S.W(lpin["OUT+"], (395, lpin["OUT+"][1]), (395, mpin["5V"][1]), mpin["5V"])
    body += S.W(lpin["OUT−"], (430, lpin["OUT−"][1])) + S.netlabel(430, lpin["OUT−"][1], "GND")
    body += S.netlabel(lpin["IN+"][0], lpin["IN+"][1], "+12V", "left") + S.netlabel(lpin["IN−"][0], lpin["IN−"][1], "GND", "left")
    body += txt(560, mpin["PWR"][1] + 4, "PWR: n.c. (bench)", 8, "#777", "start")
    save("b4_modem_sch", S.sch_doc(700, 360, body, "4G modem to ESP32 (bench)", "Bench B4"))

def b5_sd():
    b = heading(20, 30, "B5 · Connect the microSD module", "6 jumper wires. Format the card FAT32 first.")
    ex, ey = 330, 60
    es, ep = esp32(ex, ey, highlight=("23", "19", "18", "5", "GND", "5V"))
    sy = ep["R:19"][1] - 28.2
    sd, sp = sdmod(560, sy)
    b += es + sd
    b += wire([sp["GND"], (520, sp["GND"][1]), (520, ep["R:GND"][1]), ep["R:GND"]], "black", 3.2)
    b += wire([sp["MISO"], ep["R:19"]], "green", 3.2)
    b += wire([sp["SCK"], (505, sp["SCK"][1]), (505, ep["R:18"][1]), ep["R:18"]], "yellow", 3.2)
    b += wire([sp["CS"], ep["R:5"]], "orange", 3.2)
    b += wire([sp["MOSI"], (535, sp["MOSI"][1]), (535, ep["R:23"][1]), ep["R:23"]], "blue", 3.2)
    b += wire([sp["VCC"], (548, sp["VCC"][1]), (548, 430), (300, 430), (300, ep["L:5V"][1]), ep["L:5V"]], "red", 3.2, "VCC → 5V", 0.45)
    b += legend(60, 120, [("black", "GND → GND"), ("red", "VCC → 5V"), ("green", "MISO → 19"), ("blue", "MOSI → 23"), ("yellow", "SCK → 18"), ("orange", "CS → 5")])
    save("b5_sd", svg_doc(700, 450, b, title="SD bench wiring"))
    m, mpin = S.module(90, 60, 110, "microSD module", right=("GND", "VCC", "MISO", "MOSI", "SCK", "CS"))
    e, epin = S.module(440, 60, 130, "ESP32 DevKit", left=("GND", "5V", "GPIO19", "GPIO23", "GPIO18", "GPIO5"))
    body = m + e
    for a, c in [("GND", "GND"), ("VCC", "5V"), ("MISO", "GPIO19"), ("MOSI", "GPIO23"), ("SCK", "GPIO18"), ("CS", "GPIO5")]:
        body += S.W(mpin[a], epin[c])
    save("b5_sd_sch", S.sch_doc(660, 260, body, "microSD to ESP32 (SPI)", "Bench B5"))

def d1_power():
    ox, oy = 80, 70
    H = board_grid(ox, oy)
    b = heading(20, 30, "D1 · Power section", "Top view. Grey lines = tinned wire links on the solder side.")
    b += perfboard(ox, oy, 400, 150)
    b += term_board(H, 0, [2, 4], ["+12V", "GND"], "J1")
    b += trace([H(0, 2), H(2, 2)]) + trace([H(8, 2), H(20, 2)])
    b += trace([H(0, 4), H(1, 4), H(1, 13), H(20, 13)])
    b += trace([H(10, 2), H(10, 3)]) + trace([H(10, 7), H(10, 8)]) + trace([H(10, 12), H(10, 13)])
    b += trace([H(14, 3), H(14, 2)]) + trace([H(14, 9), H(14, 13)])
    b += trace([H(17, 3), H(17, 2)]) + trace([H(17, 8), H(17, 13)])
    lm, lp = lm2596(H(21, 2)[0] - 6, H(21, 2)[1] - 12)
    b += trace([H(20, 2), lp["IN+"]]) + trace([H(20, 13), (lp["IN-"][0], H(20, 13)[1]), lp["IN-"]])
    b += diode(*H(2, 2), *H(8, 2), "1N5822")
    b += txt(H(5, 0)[0], H(5, 0)[1] + 2, "D1 1N5822", 7.5, "#111", weight="bold")
    b += diode(*H(14, 9), *H(14, 3), "TVS")
    b += txt(H(14, 0)[0], H(14, 0)[1] + 2, "D2 1.5KE18A", 7.5, "#111", weight="bold")
    b += electrolytic(H(17, 5.5)[0], H(17, 5.5)[1], 13, H(17, 3), H(17, 8))
    b += txt(H(17, 10)[0], H(17, 10)[1] + 4, "C1 1000µF", 7.5, "#111", weight="bold")
    b += resistor(*H(10, 3), *H(10, 7), "10k") + resistor(*H(10, 8), *H(10, 12), "2.2k")
    b += txt(H(11, 5)[0] - 2, H(11, 5)[1] + 3, "R7 10k", 7.5, "#111", "start", "bold") + txt(H(11, 10)[0] - 2, H(11, 10)[1] + 3, "R8 2.2k", 7.5, "#111", "start", "bold")
    b += lm
    hp, _ = male_header(H(37, 1)[0], H(37, 1)[1], 4, ["5V"] * 4)
    hg, _ = male_header(H(37, 9)[0], H(37, 9)[1], 4, ["GND"] * 4)
    b += trace([lp["OUT+"], (H(36, 1)[0], lp["OUT+"][1]), H(36, 1), H(37, 1)]) + trace([H(37, 1), H(37, 4)])
    b += trace([lp["OUT-"], (H(36, 9)[0], lp["OUT-"][1]), H(36, 9), H(37, 9)]) + trace([H(37, 9), H(37, 12)])
    b += hp + hg
    nx, ny = H(10, 7.5)
    b += wire([(nx, ny), (H(8, 7)[0], ny), (H(8, 7)[0], oy + 175)], "purple", 3) + tag(H(8, 7)[0], oy + 182, "to GPIO35")
    for p in [H(2, 2), H(8, 2), H(10, 2), H(14, 2), H(17, 2), H(20, 2), H(1, 13), H(10, 13), H(14, 13), H(17, 13), H(20, 13)]:
        b += solder_dot(*p)
    b += callout(H(5, 0)[0] - 40, oy - 14, 1) + callout(H(10, 0)[0], oy - 14, 2) + callout(H(14, 0)[0] + 38, oy - 14, 3) + callout(H(28, 0)[0], oy - 14, 4) + callout(H(37, 0)[0], oy - 14, 5)
    save("d1_power", svg_doc(560, 280, b, title="Power section board"))

    j, jp = S.terminal(40, 80, ["+12V", "GND"], "J1")
    body = j + txt(40, 60, "from fuse F1 (in the vehicle)", 8, "#555", "start")
    d1, a, c = S.diode(jp["+12V"][0] + 16, jp["+12V"][1], "right", "D1", "1N5822", "schottky", lab_dy=20)
    y12 = jp["+12V"][1]; yg = 300
    body += S.W(jp["+12V"], a) + d1 + S.W(c, (480, y12))
    d2, a2, c2 = S.diode(200, y12 + 40, "up", "D2", "1.5KE18A", "tvs")
    body += d2 + S.W((200, y12), c2) + S.W(a2, (200, yg)) + S.dot(200, y12)
    cc, p1, p2 = S.cap(270, y12 + 40, True, "C1", "1000µF 35V", True)
    body += cc + S.W((270, y12), p1) + S.W(p2, (270, yg)) + S.dot(270, y12)
    r7, ra, rb = S.res(360, y12 + 30, True, "R7", "10k")
    r8, rc, rd = S.res(360, y12 + 120, True, "R8", "2.2k")
    mid = rb[1] + 15
    body += r7 + r8 + S.W((360, y12), ra) + S.W(rb, rc) + S.W(rd, (360, yg)) + S.dot(360, y12) + S.dot(360, mid)
    body += S.W((360, mid), (400, mid)) + S.netlabel(400, mid, "BAT_SENSE → GPIO35")
    lm, lmp = S.module(560, y12 - 20, 120, "U2  LM2596 module", left=("IN+", "IN−"), right=("OUT+", "OUT−"), pitch=60, sub="set to 5.0 V")
    body += lm + S.W((480, y12), lmp["IN+"])
    body += S.W(lmp["IN−"], (520, lmp["IN−"][1]), (520, yg))
    body += S.W(jp["GND"], (70, jp["GND"][1]), (70, yg), (760, yg)) + S.gnd(150, yg) + S.dot(150, yg)
    for xx in (200, 270, 360, 520):
        body += S.dot(xx, yg)
    body += S.W(lmp["OUT+"], (760, lmp["OUT+"][1])) + S.netlabel(760, lmp["OUT+"][1], "+5V")
    body += S.W(lmp["OUT−"], (740, lmp["OUT−"][1]), (740, yg)) + S.dot(740, yg)
    save("d1_power_sch", S.sch_doc(880, 380, body, "Power input and 5 V supply", "Sheet 1/4"))

def d2_fuel():
    ox, oy = 90, 92
    H = board_grid(ox, oy)
    b = heading(20, 30, "D2 · Fuel input section", "Top view. The notch of U1 points RIGHT. Pin 1 = top right.")
    b += perfboard(ox, oy, 350, 140)
    b += term_board(H, 0, [3, 5], ["FUEL", "SGND"], "J2")
    b += trace([H(0, 3), H(2, 3)]) + trace([H(8, 3), H(16, 3), H(16, 4)])
    b += trace([H(10, 3), H(10, 4)]) + trace([H(10, 10), H(10, 12)])
    b += trace([H(12, 3), H(12, 4)]) + trace([H(12, 8), H(12, 12)])
    b += trace([H(0, 5), H(1, 5), H(1, 12), H(33, 12)])
    b += trace([H(17, 4), H(17, 3), H(18, 3), H(18, 4)])
    b += trace([H(18, 3), H(20, 3)]) + trace([H(26, 3), H(27, 3), H(27, 6), H(33, 6)])
    b += trace([H(15, 4), H(14, 4), H(14, 12)]) + trace([H(15, 7), H(14, 7)])
    b += trace([H(16, 7), H(16, 8), H(17, 8), H(17, 7)])
    b += trace([H(18, 7), H(19, 7), H(19, 8)]) + trace([H(19, 11), H(19, 12)])
    b += trace([H(28, 6), H(28, 7)]) + trace([H(28, 11), H(28, 12)])
    b += trace([H(30, 5), H(30, 6)]) + trace([H(30, 2), H(30, 1), H(33, 1)])
    b += trace([H(31, 6), H(31, 7)]) + trace([H(31, 11), H(31, 12)])
    b += resistor(*H(2, 3), *H(8, 3), "100k", "R1 100k")
    b += resistor(*H(10, 4), *H(10, 10), "22k") + txt(H(10, 7)[0] - 12, H(10, 7)[1] + 3, "R2 22k", 7.5, "#111", "end", "bold")
    b += ceramic(*H(12, 4), *H(12, 8)) + txt(H(13, 6)[0] - 2, H(13, 6)[1] + 3, "C2", 7.5, "#111", "start", "bold")
    ux, uy = H(15, 4)
    b += rect(ux - 4, uy + 5, 38, 20, "url(#gBlk)", "#000", 1, 2) + path(f"M{ux+34},{uy+11} A4,4 0 0 0 {ux+34},{uy+19}", "#555", 1, "#444")
    b += circ(ux + 28, uy + 9, 1.8, "#888")
    for i, pn in enumerate([4, 3, 2, 1]):
        px, py = H(15 + i, 4)
        b += rect(px - 1.8, py - 1, 3.6, 6, "#c0c0c0") + txt(px, py + 13, str(pn), 6, "#eee", weight="bold")
    for i, pn in enumerate([5, 6, 7, 8]):
        px, py = H(15 + i, 7)
        b += rect(px - 1.8, py - 5, 3.6, 6, "#c0c0c0") + txt(px, py - 6, str(pn), 6, "#eee", weight="bold")
    b += txt(H(16.5, 1)[0], H(16.5, 1)[1] + 3, "U1 MCP6002", 7.5, "#111", weight="bold")
    b += ceramic(*H(19, 8), *H(19, 11)) + txt(H(20, 10)[0] - 2, H(20, 10)[1] + 3, "C3", 7.5, "#111", "start", "bold")
    b += resistor(*H(20, 3), *H(26, 3), "1k")
    b += txt(H(23, 5)[0], H(23, 5)[1] + 3, "R3 1k", 7.5, "#111", weight="bold")
    b += ceramic(*H(28, 7), *H(28, 11)) + txt(H(28, 9)[0] - 12, H(28, 9)[1] + 3, "C4", 7.5, "#111", "end", "bold")
    b += diode(*H(30, 5), *H(30, 2), "1N5819") + txt(H(29, 3)[0] - 2, H(29, 3)[1] + 8, "D4", 7.5, "#111", "end", "bold")
    b += diode(*H(31, 11), *H(31, 7), "1N5819") + txt(H(32, 9)[0] + 2, H(32, 9)[1] + 3, "D3", 7.5, "#111", "start", "bold")
    for lab, (c, r), col in [("to GPIO34", (33, 6), "white"), ("to 3V3", (33, 1), "purple"), ("to GND", (33, 12), "black")]:
        x, y = H(c, r)
        b += solder_dot(x, y) + wire([(x, y), (x + 40, y)], col, 3) + tag(x + 76, y, lab)
    x19, y7 = H(19, 7); _, y05 = H(0, -0.6)
    b += wire([(x19, y7), (x19 + 5, y7), (x19 + 5, y05), (H(32, 0)[0], y05), H(32, 1)], "purple", 2.6)
    for p in [H(10, 3), H(12, 3), H(16, 3), H(18, 3), H(27, 6), H(28, 6), H(30, 6), H(31, 6), H(1, 12), H(10, 12), H(12, 12), H(14, 12), H(19, 12), H(28, 12), H(31, 12), H(14, 7), H(32, 1)]:
        b += solder_dot(*p)
    b += callout(H(5, 0)[0], oy - 22, 1) + callout(H(11, 0)[0], oy - 22, 2) + callout(H(15, 0)[0] - 20, oy - 22, 3) + callout(H(23, 0)[0] - 12, oy - 22, 4) + callout(H(30, 0)[0] + 40, oy - 22, 5)
    b += note(ox, oy + 168, "Purple wire: insulated link from U1 pin 8 to the 3V3 pad. It goes over the other links.", size=8.5)
    save("d2_fuel", svg_doc(600, 285, b, title="Fuel input board"))

    j, jp = S.terminal(40, 90, ["FUEL", "SGND"], "J2")
    body = j
    y = jp["FUEL"][1]; yg = 330
    r1, a, c = S.res(jp["FUEL"][0] + 6, y, False, "R1", "100k")
    body += r1 + S.W(jp["FUEL"], a) + S.W(c, (190, y))
    r2, ra, rb = S.res(190, y + 20, True, "R2", "22k")
    body += S.W((190, y), ra) + r2 + S.W(rb, (190, yg)) + S.dot(190, y)
    c2, ca, cb = S.cap(240, y + 30, True, "C2", "100nF")
    body += S.W((240, y), ca) + c2 + S.W(cb, (240, yg)) + S.dot(240, y)
    oa, op = S.opamp(330, y + 15, "U1A", "MCP6002")
    body += oa + S.W((190, y), (op["+"][0], y))
    body += S.W(op["-"], (op["-"][0] - 10, op["-"][1]), (op["-"][0] - 10, y + 80), (op["OUT"][0] + 10, y + 80), (op["OUT"][0] + 10, op["OUT"][1])) + S.dot(op["OUT"][0] + 10, op["OUT"][1])
    r3, r3a, r3b = S.res(op["OUT"][0] + 20, op["OUT"][1], False, "R3", "1k")
    body += S.W(op["OUT"], r3a) + r3
    nB = (560, op["OUT"][1])
    body += S.W(r3b, nB) + S.W(nB, (720, nB[1])) + S.netlabel(720, nB[1], "FUEL_ADC → GPIO34")
    c4, c4a, c4b = S.cap(560, nB[1] + 50, True, "C4", "100nF")
    body += S.W(nB, c4a) + c4 + S.W(c4b, (560, yg)) + S.dot(*nB)
    d3, d3a, d3c = S.diode(630, nB[1] + 60, "up", "D3", "1N5819", "schottky")
    body += d3 + S.W((630, nB[1]), d3c) + S.W(d3a, (630, yg)) + S.dot(630, nB[1])
    d4, d4a, d4c = S.diode(680, nB[1] - 70, "up", "D4", "1N5819", "schottky")
    body += d4 + S.W((680, nB[1]), d4a) + S.dot(680, nB[1]) + S.rail(680, d4c[1], "+3V3")
    body += S.W(jp["SGND"], (90, jp["SGND"][1]), (90, yg), (630, yg)) + S.gnd(120, yg) + S.dot(120, yg)
    for xx in (190, 240, 560):
        body += S.dot(xx, yg)
    body += txt(60, yg + 40, "U1 pin 8 = +3V3, pin 4 = GND. C3 100nF from pin 8 to GND, close to U1.", 8.5, "#333", "start")
    body += txt(60, yg + 54, "Unused half U1B: pin 5 to GND, pin 6 to pin 7.", 8.5, "#333", "start")
    save("d2_fuel_sch", S.sch_doc(860, 440, body, "Fuel level input (divider, buffer, clamp)", "Sheet 2/4"))

def d3_ignition():
    ox, oy = 90, 70
    H = board_grid(ox, oy)
    b = heading(20, 30, "D3 · Ignition input and modem power key", "Top view. Flat face of each 2N3904 points DOWN. Legs: E B C.")
    b += perfboard(ox, oy, 300, 170)
    b += term_board(H, 0, [3, 5], ["ACC", "SPARE"], "J3")
    b += trace([H(0, 3), H(2, 3)]) + trace([H(8, 3), H(12, 3), H(12, 5)])
    b += trace([H(9, 3), H(9, 4)]) + trace([H(9, 8), H(9, 15)])
    b += trace([H(11, 5), H(11, 15)])
    b += trace([H(13, 5), H(13, 6), H(28, 6)])
    b += trace([H(28, 10), H(26, 10)]) + trace([H(20, 10), H(18, 10), H(18, 13)])
    b += trace([H(17, 13), H(17, 15)]) + trace([H(19, 13), H(20, 13), H(20, 12), H(28, 12)])
    b += trace([H(9, 15), H(28, 15)])
    b += resistor(*H(2, 3), *H(8, 3), "10k", "R4 10k")
    b += resistor(*H(9, 4), *H(9, 8), "10k") + txt(H(8, 6)[0] - 4, H(8, 6)[1] + 3, "R5 10k", 7.5, "#111", "end", "bold")
    q1, _ = to92(H(12, 5)[0], H(12, 5)[1] - 12, "Q1 2N3904")
    q2, _ = to92(H(18, 13)[0], H(18, 13)[1] - 12, "Q2 2N3904", label_side="left")
    b += q1 + q2
    b += resistor(*H(20, 10), *H(26, 10), "10k") + txt(H(23, 8)[0], H(23, 8)[1] + 5, "R6 10k", 7.5, "#111", weight="bold")
    for lab, (c, r), col in [("to GPIO32", (28, 6), "pink"), ("from GPIO4", (28, 10), "lblue"), ("to modem PWR", (28, 12), "orange"), ("to GND", (28, 15), "black")]:
        x, y = H(c, r)
        b += solder_dot(x, y) + wire([(x, y), (x + 36, y)], col, 3) + tag(x + 36 + 8 + len(lab) * 3.1, y, lab)
    for p in [H(9, 3), H(12, 3), H(9, 15), H(11, 15), H(17, 15), H(18, 10)]:
        b += solder_dot(*p)
    b += callout(H(5, 0)[0], oy - 14, 1) + callout(H(12, 0)[0], oy - 14, 2) + callout(H(23, 0)[0], oy - 14, 3)
    save("d3_ignition", svg_doc(560, 280, b, title="Ignition + PWRKEY board"))

    j, jp = S.terminal(40, 80, ["ACC", "SPARE"], "J3")
    body = j
    y = jp["ACC"][1]; yg = 300
    r4, a, c = S.res(jp["ACC"][0] + 6, y, False, "R4", "10k")
    body += S.W(jp["ACC"], a) + r4
    q1, qp = S.npn(230, y + 40, "Q1", "2N3904")
    body += S.W(c, (200, y), (200, y + 40), qp["B"]) + q1
    r5, r5a, r5b = S.res(200, y + 60, True, "R5", "10k", -1)
    body += S.W((200, y + 40), r5a) + r5 + S.W(r5b, (200, yg)) + S.dot(200, y + 40)
    body += S.W(qp["E"], (qp["E"][0], yg)) + S.W(qp["C"], (qp["C"][0], y - 20), (360, y - 20)) + S.netlabel(360, y - 20, "IGN → GPIO32 (pull-up ON)")
    q2, q2p = S.npn(560, y + 60, "Q2", "2N3904")
    r6, r6a, r6b = S.res(470, y + 60, False, "R6", "10k")
    body += S.netlabel(470, y + 60, "GPIO4", "left") + r6 + S.W(r6b, q2p["B"]) + q2
    body += S.W(q2p["E"], (q2p["E"][0], yg)) + S.W(q2p["C"], (q2p["C"][0], y), (680, y)) + S.netlabel(680, y, "MODEM PWR")
    body += S.W((150, yg), (q2p["E"][0], yg))
    body += S.gnd(150, yg) + S.dot(200, yg) + S.dot(qp["E"][0], yg)
    body += txt(40, yg + 50, "Key ON → ACC = 12 V → Q1 ON → GPIO32 = LOW.", 8.5, "#333", "start")
    body += txt(40, yg + 64, "GPIO4 HIGH → Q2 ON → modem PWR pulled LOW.", 8.5, "#333", "start")
    save("d3_ignition_sch", S.sch_doc(800, 420, body, "Ignition sense and modem power key", "Sheet 3/4"))

def d4_leds():
    ox, oy = 150, 92
    H = board_grid(ox, oy)
    b = heading(20, 30, "D4 · Status LEDs and service buttons", "Top view. LED: long leg (+) to the resistor, flat side (−) to GND. Button: use two DIAGONAL legs.")
    b += perfboard(ox, oy, 300, 205)
    b += trace([H(13, 2), H(13, 18), H(28, 18)])
    for r, col, lab, gpio, wc in [(3, "#e53935", "D5 red", "GPIO27", "yellow"), (8, "#1e88e5", "D6 blue", "GPIO14", "orange"), (13, "#43a047", "D7 green", "GPIO13", "lblue")]:
        b += trace([H(0, r), H(1, r)]) + trace([H(11, r), H(13, r)])
        b += resistor(*H(1, r), *H(7, r), "1k") + txt(H(4, r)[0], H(4, r)[1] - 10, "1k", 7.5, "#111", weight="bold")
        b += trace([H(7, r), H(9, r)]) + led_top(*H(9, r), H(11, r)[0], col, lab)
        x, y = H(0, r)
        b += solder_dot(x, y) + wire([(x, y), (ox - 46, y)], wc, 3) + tag(ox - 54 - len(gpio) * 3.1, y, "from " + gpio)
        b += solder_dot(*H(13, r))
    b += txt(H(4, 15)[0], H(4, 15)[1] + 12, "R10 · R11 · R12 = 1 kΩ", 7.5, MAROON, weight="bold")
    # SW1 WIFI (GPIO33, internal pull-up)
    b += tact(*H(16, 3), "SW1 WIFI")
    b += trace([H(19, 3), H(28, 3)]) + trace([H(16, 5), H(14, 5), H(13, 5)]) + solder_dot(*H(13, 5))
    # SW2 RESET (GPIO39 = VN, external pull-up R9)
    b += tact(*H(16, 10), "SW2 RESET")
    b += trace([H(19, 10), H(28, 10)]) + trace([H(16, 12), H(13, 12)]) + solder_dot(*H(13, 12))
    b += resistor(*H(24, 10), *H(24, 16), "10k") + txt(H(25, 13)[0] + 2, H(25, 13)[1] + 3, "R9 10k", 7.5, "#111", "start", "bold")
    b += trace([H(24, 16), H(28, 16)]) + solder_dot(*H(24, 10))
    for lab, (c, r), wc in [("to GPIO33", (28, 3), "pink"), ("to VN (GPIO39)", (28, 10), "green"), ("to 3V3", (28, 16), "purple"), ("to GND", (28, 18), "black")]:
        x, y = H(c, r)
        b += solder_dot(x, y) + wire([(x, y), (x + 36, y)], wc, 3) + tag(x + 44 + len(lab) * 3.1, y, lab)
    b += callout(H(4, 0)[0], oy - 14, 1) + callout(H(10, 0)[0], oy - 14, 2) + callout(H(17, 0)[0], oy - 14, 3) + callout(H(24, 0)[0], oy - 14, 4)
    save("d4_leds", svg_doc(640, 330, b, title="Status LEDs and buttons board"))

    body = ""
    yt, yg = 70, 300
    for i, (gpio, rr, dd, colname) in enumerate([("GPIO27", "R10", "D5", "red"), ("GPIO14", "R11", "D6", "blue"), ("GPIO13", "R12", "D7", "green")]):
        x = 90 + i * 130
        body += S.netlabel(x, yt, gpio, "right") + S.W((x, yt), (x, yt + 20))
        r, ra, rb = S.res(x, yt + 20, True, rr, "1k")
        l, la, lc = S.led(x, rb[1], dd, "LED " + colname)
        body += r + l + S.W(lc, (x, yg)) + S.gnd(x, yg)
    body += txt(90, yg + 40, "GPIO HIGH = LED on (about 1.3 mA). LEDs are off by default; they turn on for set-up and service.", 8.5, "#333", "start")
    x = 520
    body += S.netlabel(x, yt, "GPIO33 (internal pull-up)", "right") + S.W((x, yt), (x, yt + 60))
    sw, sa, sb = S.switch(x, yt + 60, "SW1", "WIFI button")
    body += sw + S.W(sb, (x, yg)) + S.gnd(x, yg)
    x = 740
    body += S.rail(x, yt - 10, "3V3") + S.W((x, yt - 10), (x, yt))
    r9, a9, b9 = S.res(x, yt, True, "R9", "10k")
    body += r9 + S.W(b9, (x, yt + 90)) + S.dot(x, yt + 90) + S.W((x, yt + 90), (x + 40, yt + 90)) + S.netlabel(x + 40, yt + 90, "GPIO39 (VN)")
    sw2, s2a, s2b = S.switch(x, yt + 110, "SW2", "RESET button")
    body += S.W((x, yt + 90), s2a) + sw2 + S.W(s2b, (x, yg)) + S.gnd(x, yg)
    body += txt(520, yg + 40, "Button pressed = LOW. GPIO39 has no internal pull-up: R9 is necessary, also without SW2.", 8.5, "#333", "start")
    save("d4_leds_sch", S.sch_doc(1000, 400, body, "Status LEDs and service buttons", "Sheet 4/4"))

def d0_board():
    """Whole main board: where each section goes and which way each polarized part faces (not to scale)."""
    def ot(x, y, t):   # orientation note
        return tag(x, y, t, fill="#fff7d6", stroke="#9a5b00", color="#7a4a00", size=7.5)
    def zone(x, y, w, h, t):
        return rect(x, y, w, h, "rgba(128,0,0,.07)", MAROON, 1.4, 8, 'stroke-dasharray="6 3"') + txt(x + 10, y + 16, t, 9.5, MAROON, "start", "bold")
    def pad(x, y, lab):
        return solder_dot(x, y) + tag(x + 10 + len(lab) * 3.2, y, lab)
    b = heading(20, 30, "Complete board · orientation (top view, part side up, not to scale)",
                "Vehicle wires enter at the LEFT edge. LEDs and buttons at the BOTTOM edge. ESP32 antenna to the TOP edge. Yellow tags = which way the part faces.")
    b += perfboard(40, 76, 820, 610)
    # ---- D1 power
    b += zone(70, 92, 600, 160, "D1 POWER")
    j, jp = screw_terminal(46, 130, ["+12V", "GND"])
    b += j + txt(56, 122, "J1", 8, MAROON, weight="bold")
    b += trace([(64, 138), (100, 138)]) + diode(100, 138, 160, 138, "1N5822") + trace([(160, 138), (372, 138)])
    b += txt(130, 124, "D1", 7.5, "#111", weight="bold") + ot(130, 160, "band → LM2596")
    b += trace([(64, 154), (82, 154), (82, 232), (520, 232)])
    b += diode(210, 225, 210, 150, "TVS") + txt(226, 192, "D2", 7.5, "#111", "start", "bold") + ot(210, 112, "band ↑ to +12 V")
    b += trace([(210, 138), (210, 150)]) + trace([(210, 225), (210, 232)])
    b += electrolytic(268, 186, 14, (268, 150), (268, 222)) + trace([(268, 138), (268, 150)]) + trace([(268, 222), (268, 232)])
    b += txt(290, 180, "C1", 7.5, "#111", "start", "bold") + ot(300, 246, "stripe (−) ↓ GND")
    b += trace([(330, 138), (330, 148)]) + resistor(330, 148, 330, 182, "10k") + resistor(330, 188, 330, 222, "2.2k") + trace([(330, 222), (330, 232)])
    b += txt(344, 166, "R7", 7.5, "#111", "start", "bold") + txt(344, 208, "R8", 7.5, "#111", "start", "bold")
    b += trace([(330, 182), (330, 188)])
    lm, lp = lm2596(430, 126)
    b += lm + trace([(372, 138), lp["IN+"]]) + trace([(520, 232), (418, 232), (418, lp["IN-"][1]), lp["IN-"]])
    b += ot(505, 112, "IN ← J1 side · OUT → header pins")
    hp, _ = male_header(604, 120, 4, ["5V"] * 4)
    hg, _ = male_header(604, 180, 4, ["GND"] * 4)
    b += hp + hg + trace([lp["OUT+"], (592, lp["OUT+"][1]), (592, 120), (604, 120)]) + trace([lp["OUT-"], (592, lp["OUT-"][1]), (592, 180), (604, 180)])
    b += solder_dot(330, 185) + wire([(330, 185), (352, 185)], "brown", 2.5) + tag(390, 185, "→ GPIO35")
    # ---- D2 fuel
    b += zone(70, 270, 430, 150, "D2 FUEL INPUT")
    j, jp = screw_terminal(46, 300, ["FUEL", "SGND"])
    b += j + txt(56, 292, "J2", 8, MAROON, weight="bold")
    b += trace([(64, 308), (100, 308)]) + resistor(100, 308, 160, 308, "100k") + txt(130, 296, "R1", 7.5, "#111", weight="bold")
    b += trace([(160, 308), (200, 308)]) + resistor(180, 318, 180, 378, "22k") + trace([(180, 308), (180, 318)]) + txt(194, 352, "R2", 7.5, "#111", "start", "bold")
    b += trace([(64, 324), (76, 324), (76, 400), (470, 400)]) + trace([(180, 378), (180, 400)])
    ux, uy = 263, 341   # DIP-8, notch RIGHT: pin 1 top right, 1-4 along the top (right to left), 5-8 along the bottom (left to right)
    b += rect(ux, uy, 46, 26, "url(#gBlk)", "#000", 1, 2) + path(f"M{ux+46},{uy+9} A4,4 0 0 0 {ux+46},{uy+17}", "#555", 1, "#444")
    b += circ(ux + 40, uy + 6, 2, "#555") + txt(ux + 21, uy + 16, "MCP6002", 6, "#ddd")
    for i in range(4):
        px = ux + 38 - i * 10
        b += rect(px - 2, uy - 6, 4, 6, "#c0c0c0") + txt(px, uy - 9, str(i + 1), 6.5, "#111")
        qx = ux + 8 + i * 10
        b += rect(qx - 2, uy + 26, 4, 6, "#c0c0c0") + txt(qx, uy + 41, str(5 + i), 6.5, "#111")
    b += ot(286, 316, "notch / dot (pin 1) → RIGHT") + txt(286, 394, "U1 MCP6002", 7.5, "#111", weight="bold")
    b += trace([(200, 308), (230, 308), (230, 340), (256, 340)])
    b += trace([(309, 354), (340, 354)]) + resistor(340, 354, 392, 354, "1k") + txt(366, 342, "R3", 7.5, "#111", weight="bold")
    b += diode(410, 392, 410, 362, "1N5819") + diode(440, 362, 440, 300, "1N5819") + trace([(392, 354), (440, 354)])
    b += txt(398, 380, "D3", 7.5, "#111", "end", "bold") + txt(452, 330, "D4", 7.5, "#111", "start", "bold")
    b += ot(395, 418, "D3 band ↑ to B") + ot(452, 288, "D4 band ↑ to 3V3")
    b += solder_dot(440, 354) + wire([(440, 354), (520, 354)], "white", 2.5) + tag(560, 354, "→ GPIO34")
    b += solder_dot(440, 300) + wire([(440, 300), (520, 300)], "purple", 2.5) + tag(560, 300, "3V3 pad")
    # ---- D3 ignition
    b += zone(70, 438, 430, 120, "D3 IGNITION + POWER KEY")
    j, jp = screw_terminal(46, 470, ["ACC", "SPARE"])
    b += j + txt(56, 462, "J3", 8, MAROON, weight="bold")
    b += trace([(64, 478), (100, 478)]) + resistor(100, 478, 160, 478, "10k") + txt(130, 466, "R4", 7.5, "#111", weight="bold")
    b += resistor(180, 486, 180, 540, "10k") + trace([(160, 478), (210, 478)]) + trace([(180, 478), (180, 486)]) + txt(194, 520, "R5", 7.5, "#111", "start", "bold")
    q1, q1p = to92(230, 474, "Q1")
    q2, q2p = to92(360, 474, "Q2")
    b += q1 + q2 + ot(295, 512, "flat face ↓ · legs E B C")
    b += trace([(210, 478), (210, 486), q1p["B"]])
    b += solder_dot(*q1p["C"]) + wire([q1p["C"], (q1p["C"][0], 455), (520, 455)], "pink", 2.5) + tag(560, 455, "→ GPIO32")
    b += resistor(400, 520, 460, 520, "10k") + txt(430, 508, "R6", 7.5, "#111", weight="bold") + trace([q2p["B"], (q2p["B"][0], 520), (400, 520)])
    b += solder_dot(460, 520) + wire([(460, 520), (520, 520)], "lblue", 2.5) + tag(560, 520, "→ GPIO4")
    b += solder_dot(*q2p["C"]) + wire([q2p["C"], (q2p["C"][0] + 10, 495), (520, 495)], "orange", 2.5) + tag(568, 495, "→ modem PWR")
    # ---- D4 LEDs and buttons (bottom edge)
    b += zone(70, 576, 760, 100, "D4 LEDs + BUTTONS (bottom edge, visible)")
    for i, (col, lab, gpio) in enumerate([("#e53935", "D5", "GPIO27"), ("#1e88e5", "D6", "GPIO14"), ("#43a047", "D7", "GPIO13")]):
        x = 100 + i * 150
        b += tag(x + 10, 606, gpio) + resistor(x - 10, 630, x + 40, 630, "1k") + led_top(x + 50, 630, x + 70, col, lab)
    b += ot(250, 664, "LED long leg (+) ← resistor · flat side (−) → GND")
    b += tact(540, 616, "SW1 WIFI → GPIO33") + tact(640, 616, "SW2 RESET → VN")
    b += resistor(740, 600, 740, 656, "10k") + txt(754, 630, "R9 VN → 3V3", 7.5, "#111", "start", "bold")
    b += ot(620, 664, "use DIAGONAL legs")
    # ---- ESP32
    es, ep = esp32(700, 120, highlight=("3V3", "VN", "34", "35", "32", "33", "27", "14", "13", "GND", "5V", "4", "25", "26", "16", "17", "23", "19", "18", "5"))
    b += es + ot(760, 100, "antenna ↑ (top edge)") + ot(760, 476, "USB ↓ · 3V3 pin top-left")
    b += wire([(626, 120), (676, 120), (676, ep["L:5V"][1]), ep["L:5V"]], "red", 2.5)
    b += wire([(632, 180), (686, 180), (686, ep["L:GND"][1]), ep["L:GND"]], "black", 2.5)
    b += legend(560, 700, [("red", "+5 V"), ("black", "GND"), ("purple", "3.3 V")]) if False else ""
    b += note(60, 705, "Signal pads (white tags) go to the ESP32 pins with the same name. 5V / GND: header pins next to the LM2596. Detail of each section: steps D1 – D4.", size=8.5)
    # ---- modules outside the board
    m1, _ = neo6m(900, 120)
    m2, _ = air780(892, 245)
    m3, _ = sdmod(900, 400)
    b += m1 + m2 + m3
    for y, t in [(200, "GPS: TX→25 · RX→26 · VCC 5V"), (342, "Modem: TX→16 · RX→17 · PWR→Q2"), (355, "5V from LM2596 · C5 + C6 at its pins"), (480, "SD: MOSI 23 · MISO 19 · SCK 18 · CS 5")]:
        b += txt(950, y, t, 7.5, "#333", weight="bold")
    b += txt(950, 100, "In the box, next to the board", 8.5, MAROON, weight="bold")
    save("d0_board", svg_doc(1060, 720, b, title="Complete board orientation"))

def d4_layout():
    """Board placement overview on the 8x12 cm board + modules in the box."""
    b = heading(20, 30, "D0 · Placement in the box", "Main board 8 × 12 cm. Modules fixed with double-sided tape.")
    # enclosure
    b += rect(30, 60, 760, 470, "#e8e4dc", "#777", 2, 14) + txt(410, 80, "IP67 box (top cover removed)", 9, "#555", weight="bold")
    # main board
    bx, by = 60, 100
    b += perfboard(bx, by, 480, 320)
    zones = [(bx + 10, by + 10, 220, 120, "D1 POWER", "J1 · D1 · D2 · C1 · R7/R8 · LM2596"),
             (bx + 10, by + 140, 220, 100, "D2 FUEL INPUT", "J2 · R1 R2 · U1 · R3 · C2–C4 · D3 D4"),
             (bx + 10, by + 250, 220, 60, "D3 IGNITION + PWR KEY", "J3 · R4–R6 · Q1 · Q2"),
             (bx + 236, by + 170, 68, 140, "D4", "LEDs · buttons"),
             ]
    for x, y, w, h, t, s in zones:
        b += rect(x, y, w, h, "rgba(128,0,0,.10)", MAROON, 1.5, 6, 'stroke-dasharray="5 3"')
        b += txt(x + w / 2, y + h / 2 - 2, t, 10, MAROON, weight="bold") + txt(x + w / 2, y + h / 2 + 12, s, 7.5, "#333")
    es, ep = esp32(bx + 310, by + 10)
    b += es + txt(bx + 370, by + 318, "ESP32 on female headers", 8, "#333", weight="bold") if False else es
    b += txt(bx + 240, by + 316, "ESP32 on 2 × 19 female headers", 8, "#333", "start", "bold")
    # modules on the right
    m1, _ = neo6m(580, 110)
    m2, _ = air780(570, 230)
    m3, _ = sdmod(580, 350)
    b += m1 + m2 + m3
    # glands
    for i, lab in enumerate(["Power", "Signals", "GPS ant.", "4G ant."]):
        gx = 120 + i * 160
        b += rect(gx - 12, 520, 24, 16, "#333", rx=3) + txt(gx, 552, lab, 8, "#333", weight="bold")
    b += txt(410, 575, "Cable glands at the BOTTOM side of the box (water runs off).", 8.5, MAROON, weight="bold")
    save("d4_layout", svg_doc(820, 590, b, title="Box layout"))

def d5_wiring():
    b = heading(20, 30, "D5 · Connect the main board to the ESP32", "The ESP32 sits on the main board. Modules: same wires as B3, B4, B5 + modem PWR.")
    ex, ey = 420, 60
    es, ep = esp32(ex, ey, highlight=("3V3", "34", "35", "32", "GND", "5V", "4", "25", "26", "16", "17", "23", "19", "18", "27", "14", "13", "33", "VN"))
    b += es
    pb = 170
    top = ep["L:3V3"][1] - 16; bot = ep["L:32"][1] + 16
    b += rect(pb, top, 150, bot - top, "#d8b77a", "#a98445", 1.5, 4) + txt(pb + 75, top - 8, "Main board signal pads", 8.5, MAROON, weight="bold")
    for k, lab, col in [("L:3V3", "3V3 pad (D2)", "purple"), ("L:34", "GPIO34 pad (D2)", "white"), ("L:35", "GPIO35 pad (D1)", "brown"), ("L:32", "GPIO32 pad (D3)", "pink")]:
        x, y = ep[k]
        b += circ(pb + 140, y, 4.5, "#cfd3d8", "#8a8f96") + txt(pb + 130, y + 3, lab, 7.5, "#111", "end", "bold")
        b += wire([(pb + 140, y), (x, y)], col, 2.8)
    hy1, hy2 = ep["L:GND"][1], ep["L:5V"][1]
    b += rect(pb, hy1 - 16, 150, hy2 - hy1 + 32, "#d8b77a", "#a98445", 1.5, 4) + txt(pb + 75, hy2 + 30, "LM2596 header pins (D1)", 8.5, MAROON, weight="bold")
    for k, lab, col in [("L:GND", "GND header", "black"), ("L:5V", "5V header", "red")]:
        x, y = ep[k]
        b += circ(pb + 140, y, 4.5, "#222", "#000") + txt(pb + 130, y + 3, lab, 7.5, "#111", "end", "bold")
        b += wire([(pb + 140, y), (x, y)], col, 2.8)
    x4, y4 = ep["R:4"]
    b += rect(640, y4 - 16, 150, 32, "#d8b77a", "#a98445", 1.5, 4) + circ(650, y4, 4.5, "#cfd3d8", "#8a8f96") + txt(662, y4 + 3, "GPIO4 pad (D3)", 7.5, "#111", "start", "bold")
    b += wire([ep["R:4"], (650, y4)], "lblue", 2.8)
    py = y4 + 60
    b += rect(640, py - 16, 150, 32, "#14532d", "#0b2e19", 1.5, 4) + txt(715, py + 3, "Air780EX  PWR pin", 7.5, "#fff", weight="bold")
    b += rect(640, py + 34, 150, 32, "#d8b77a", "#a98445", 1.5, 4) + txt(715, py + 53, "modem PWR pad (D3)", 7.5, "#111", weight="bold")
    b += wire([(620, py), (620, py + 50), (640, py + 50)], "orange", 2.8) + wire([(620, py), (640, py)], "orange", 2.8)
    rows = [("GPIO25 / 26", "GPS TX / RX (B3)"), ("GPIO16 / 17", "Modem TX / RX (B4)"), ("GPIO23 19 18 5", "SD MOSI MISO SCK CS (B5)"),
            ("GPIO27 14 13", "LEDs red / blue / green (D4)"), ("GPIO33 / VN", "WIFI / RESET buttons (D4)")]
    for i, (a, c) in enumerate(rows):
        yy = 90 + i * 18
        b += txt(620, yy, a, 8, MAROON, "start", "bold") + txt(705, yy, c, 8, "#333", "start")
    b += note(40, 480, "Module power (GPS VCC, SD VCC, modem 5V and all module GND): use the 5V / GND header pins next to the LM2596.", size=8.5)
    save("d5_wiring", svg_doc(860, 500, b, title="Main board to ESP32"))

def full_schematic():
    W_, H_ = 1320, 720
    body = ""
    e, ep = S.module(650, 80, 150, "U3  ESP32 DevKit", left=("+5V (5V)", "GND", "3V3", "GPIO34", "GPIO35", "GPIO32", "GPIO4", "GPIO27", "GPIO14", "GPIO13", "GPIO33", "GPIO39 (VN)"),
                     right=("GPIO25 RX1", "GPIO26 TX1", "GPIO16 RX2", "GPIO17 TX2", "GPIO23 MOSI", "GPIO19 MISO", "GPIO18 SCK", "GPIO5 CS"), pitch=26)
    body += e
    labels_l = {"+5V (5V)": "+5V", "GND": "GND", "3V3": "+3V3", "GPIO34": "FUEL_ADC", "GPIO35": "BAT_SENSE", "GPIO32": "IGN", "GPIO4": "PWRKEY_DRV",
                "GPIO27": "LED_RED", "GPIO14": "LED_BLUE", "GPIO13": "LED_GREEN", "GPIO33": "BTN_WIFI", "GPIO39 (VN)": "BTN_RESET"}
    for k, v in labels_l.items():
        x, y = ep[k]
        body += S.W((x, y), (x - 30, y)) + S.netlabel(x - 30, y, v, "left")
    g, gpp = S.module(1080, 70, 110, "U4  GPS NEO-6M", left=("TX", "RX", "VCC", "GND"), pitch=24)
    m, mpp = S.module(1080, 230, 110, "U5  Air780EX", left=("TX", "RX", "5V", "GND", "PWR"), pitch=24)
    sdm, sdp = S.module(1080, 420, 110, "U6  microSD", left=("MOSI", "MISO", "SCK", "CS", "VCC", "GND"), pitch=24)
    body += g + m + sdm
    body += S.W(ep["GPIO25 RX1"], (930, ep["GPIO25 RX1"][1]), (930, gpp["TX"][1]), gpp["TX"])
    body += S.W(ep["GPIO26 TX1"], (945, ep["GPIO26 TX1"][1]), (945, gpp["RX"][1]), gpp["RX"])
    body += S.W(ep["GPIO16 RX2"], (960, ep["GPIO16 RX2"][1]), (960, mpp["TX"][1]), mpp["TX"])
    body += S.W(ep["GPIO17 TX2"], (975, ep["GPIO17 TX2"][1]), (975, mpp["RX"][1]), mpp["RX"])
    for k, sk, lane in [("GPIO23 MOSI", "MOSI", 990), ("GPIO19 MISO", "MISO", 1000), ("GPIO18 SCK", "SCK", 1010), ("GPIO5 CS", "CS", 1020)]:
        body += S.W(ep[k], (lane, ep[k][1]), (lane, sdp[sk][1]), sdp[sk])
    for pins in (gpp, mpp, sdp):
        for k in ("VCC", "5V"):
            if k in pins:
                body += S.W(pins[k], (pins[k][0] - 15, pins[k][1])) + S.netlabel(pins[k][0] - 15, pins[k][1], "+5V", "left")
        body += S.W(pins["GND"], (pins["GND"][0] - 15, pins["GND"][1])) + S.netlabel(pins["GND"][0] - 15, pins["GND"][1], "GND", "left")
    body += S.W(mpp["PWR"], (mpp["PWR"][0] - 15, mpp["PWR"][1])) + S.netlabel(mpp["PWR"][0] - 15, mpp["PWR"][1], "MODEM_PWR", "left")
    c5, a5, b5 = S.cap(720, 490, True, "C5", "470µF 10V", True)
    c6, a6, b6 = S.cap(820, 490, True, "C6", "100nF")
    body += c5 + c6 + S.rail(720, 490, "+5V") + S.rail(820, 490, "+5V") + S.gnd(720, b5[1]) + S.gnd(820, b6[1])
    body += txt(770, 570, "C5, C6: at the modem 5V / GND pins", 8, "#555")
    blocks = [(40, 80, "Sheet 1 · Power input", ["F1 F3A → D1 1N5822 → D2 1.5KE18A", "C1 1000µF 35V → U2 LM2596 (5.0 V)", "R7 10k / R8 2.2k → BAT_SENSE"], ["+5V", "BAT_SENSE"]),
              (40, 250, "Sheet 2 · Fuel input", ["R1 100k / R2 22k, C2", "U1A MCP6002 buffer, R3 1k, C4", "D3/D4 1N5819 clamp to GND / 3V3"], ["FUEL_ADC"]),
              (40, 420, "Sheet 3 · Ignition + power key", ["R4 10k, R5 10k, Q1 2N3904 → IGN", "PWRKEY_DRV → R6 10k, Q2 → MODEM_PWR"], ["IGN", "MODEM_PWR"]),
              (40, 530, "Sheet 4 · LEDs + buttons", ["LED_x → R10/R11/R12 1k → D5/D6/D7 → GND", "BTN_WIFI → SW1 → GND", "BTN_RESET: R9 10k to 3V3, SW2 → GND"], ["LED_RED · BLUE · GREEN", "BTN_WIFI · BTN_RESET"])]
    for x, y, t, lines_, outs in blocks:
        h = 40 + len(lines_) * 16
        body += rect(x, y, 300, h, "#fbf7f2", S.K, 1.4, 4) + txt(x + 10, y + 18, t, 9.5, MAROON, "start", "bold")
        for i, l in enumerate(lines_):
            body += txt(x + 12, y + 38 + i * 16, l, 8.5, "#222", "start")
        for i, o in enumerate(outs):
            yy = y + 20 + i * 26
            body += S.W((x + 300, yy), (x + 330, yy)) + S.netlabel(x + 330, yy, o)
    body += txt(40, 670, "Nets with the same label are connected. All GND symbols are one net.", 8.5, "#555", "start")
    save("full_schematic", S.sch_doc(W_, H_, body, "System overview – ESP32 connections", "Overview"))

def d6_test():
    b = heading(20, 30, "D6 · Test the inputs on the bench", "A 12 V adapter and the 10 k potentiometer act as the vehicle.")
    ad, ap = adapter12v(30, 120)
    b += ad
    pt, pp = pot(250, 140, "RV1 10k")
    b += pt + txt(250, 108, "fuel simulator", 8, "#555")
    bx, by = 440, 80
    b += perfboard(bx, by, 220, 200) + txt(bx + 140, by + 104, "Main board", 11, "#5a3e12", weight="bold")
    jt = {"+12V": (bx + 16, by + 30), "GND": (bx + 16, by + 50), "FUEL": (bx + 16, by + 100), "SGND": (bx + 16, by + 120), "ACC": (bx + 16, by + 170)}
    for k, (x, y) in jt.items():
        b += rect(x - 10, y - 9, 16, 18, "#2a6fd6", "#123", 1, 2) + circ(x - 2, y, 5, "url(#gCan)", "#555") + txt(x + 10, y + 3, k, 8, "#111", "start", "bold")
    L = lambda k: (jt[k][0] - 10, jt[k][1])
    b += wire([ap["+"], (190, ap["+"][1]), (190, 60), (400, 60), (400, jt["+12V"][1]), L("+12V")], "red", 3.5)
    b += wire([ap["-"], (205, ap["-"][1]), (205, 310), (410, 310), (410, jt["GND"][1]), L("GND")], "black", 3.5)
    b += wire([pp["1"], (pp["1"][0], 200), (190, 200)], "red", 2.6) + solder_dot(190, 200)
    b += wire([pp["3"], (pp["3"][0], 215), (205, 215)], "black", 2.6) + solder_dot(205, 215)
    b += wire([pp["W"], (pp["W"][0], 245), (380, 245), (380, jt["FUEL"][1]), L("FUEL")], "white", 2.6, "wiper → FUEL", 0.45)
    b += wire([(410, 310), (420, 310), (420, jt["SGND"][1]), L("SGND")], "black", 2.6) + solder_dot(410, 310)
    b += wire([(400, 60), (390, 60) if False else (360, 60), (360, jt["ACC"][1]), (jt["ACC"][0] - 52, jt["ACC"][1])], "green", 2.6) + solder_dot(360, 60)
    b += circ(jt["ACC"][0] - 52, jt["ACC"][1], 3, "#888") + circ(jt["ACC"][0] - 36, jt["ACC"][1], 3, "#888") + line(jt["ACC"][0] - 36, jt["ACC"][1], L("ACC")[0], jt["ACC"][1], "#2e9d3e", 2.6)
    b += tag(jt["ACC"][0] - 44, jt["ACC"][1] + 20, "touch = key ON")
    b += callout(300, 140, 1) + callout(jt["ACC"][0] - 44, jt["ACC"][1] - 22, 2)
    save("d6_test", svg_doc(690, 330, b, title="Bench input test"))

def c1_radio():
    b = heading(20, 30, "C1 · Find the 3 power wires at the radio", "Toyota Prado TX-L: remove the centre trim, pull the head unit forward.")
    cn, cp = car_connector(60, 80, [("y", "A"), ("r", "B"), ("k", "C"), ("o", "D"), ("g", "E"), ("w", "F")], "Head-unit connector (wire side)")
    b += cn
    cols = ["yellow", "red", "black", "orange", "green", "white"]
    for (k, (x, y)), col in zip(cp.items(), cols):
        b += wire([(x, y), (x, y + 120)], col, 4)
    mm, mp = multimeter(380, 70, "12.4", "V DC")
    b += mm
    ax, ay = cp["A"]
    b += wire([mp["V"], (mp["V"][0], 250), (ax + 6, 250), (ax + 6, 215)], "red", 2.4) + probe(ax + 6, 215, "red", 0)
    b += wire([mp["COM"], (mp["COM"][0], 262), (330, 262), (330, 300)], "black", 2.4) + rect(318, 300, 24, 10, "#888", rx=2) + txt(330, 324, "car metal", 8, "#333")
    rows = [("Wire", "Key OFF", "Key ON", "Use"), ("A", "12 V", "12 V", "Constant +12V"), ("B", "0 V", "12 V", "ACC (ignition)"), ("C", "Ω ≈ 0 to metal", "—", "GND")]
    tx, ty = 510, 90
    for i, r in enumerate(rows):
        for j, cell in enumerate(r):
            w_ = [36, 70, 50, 92][j]
            x = tx + sum([36, 70, 50, 92][:j])
            b += rect(x, ty + i * 22, w_, 22, MAROON if i == 0 else ("#fff" if i % 2 else "#f8eeee"), "#d9bcbc")
            b += txt(x + w_ / 2, ty + i * 22 + 15, cell, 8, "#fff" if i == 0 else "#222", weight="bold" if i == 0 or j == 0 else "normal")
    b += note(510, 200, "Colours are different on each car.", size=8.5, color=MAROON)
    b += note(510, 214, "Identify each wire by measurement only.", size=8.5, color=MAROON)
    save("c1_radio", svg_doc(770, 340, b, title="Find radio wires"))

def c2_meter():
    b = heading(20, 30, "C2 · Find the fuel-level wire at the instrument cluster", "Back-probe. Do not cut. Key ON, engine OFF.")
    b += rect(40, 80, 300, 170, "#2b2b2b", "#000", 2, 30) + circ(120, 165, 55, "#111", "#555", 3) + circ(260, 165, 55, "#111", "#555", 3)
    b += txt(120, 170, "km/h", 10, "#888") + txt(260, 170, "rpm", 10, "#888") + rect(165, 210, 50, 24, "#111", "#555") + txt(190, 226, "E ▮▮▯ F", 7, "#e8a33d")
    b += txt(190, 72, "Instrument cluster (rear view after removal)", 8.5, "#333", weight="bold")
    cn, cp = car_connector(400, 110, [("a", "1"), ("b", "2"), ("c", "3"), ("d", "4"), ("e", "5"), ("f", "6"), ("g", "7"), ("h", "8")], "Cluster connector (wire side)")
    b += cn
    cols = ["grey", "blue", "white", "green", "yellow", "brown", "black", "pink"]
    for (k, (x, y)), col in zip(cp.items(), cols):
        b += wire([(x, y), (x, y + 90)], col, 3.5)
    x3, y3 = cp["3"]
    b += probe(x3 + 5, y3 + 40, "red", -25)
    b += line(x3 + 20, y3 + 20, 600, 270, "#999", 1) + txt(604, 274, "probe pin beside the wire", 8, "#333", "start")
    b += note(40, 290, "1. Measure each pin to GND with the multimeter (V DC).", size=9)
    b += note(40, 306, "2. The fuel wire shows a voltage that is NOT 0 V and NOT battery voltage (often 0.5 – 8 V).", size=9)
    b += note(40, 322, "3. Record the value. Add 10 L of fuel: the value must change.", size=9)
    b += note(40, 338, "4. Find the sender ground (0 V, near the fuel wire). Use it for SGND.", size=9)
    save("c2_meter", svg_doc(760, 355, b, title="Find fuel wire"))

def c3_splice():
    b = heading(20, 30, "C4 · Solder splice without cutting the car wire", "")
    steps = ["Strip a 10 mm window", "Wrap your wire 3 turns", "Solder. Let it cool", "Tape, then heat-shrink / Kapton"]
    for i, s in enumerate(steps):
        x = 30 + i * 180
        b += rect(x, 55, 165, 150, "#fff", "#ddd", 1, 8) + callout(x + 16, 72, i + 1) + txt(x + 82, 195, s, 8.5, "#222", weight="bold")
        y = 120
        if i == 0:
            b += wire([(x + 10, y), (x + 60, y)], "yellow", 7) + line(x + 60, y, x + 100, y, "#c77b30", 5) + wire([(x + 100, y), (x + 155, y)], "yellow", 7)
        elif i == 1:
            b += wire([(x + 10, y), (x + 60, y)], "yellow", 7) + line(x + 60, y, x + 100, y, "#c77b30", 5) + wire([(x + 100, y), (x + 155, y)], "yellow", 7)
            for k in range(4):
                b += path(f"M{x+66+k*9},{y-7} q4,7 0,14", "#c77b30", 2.4)
            b += wire([(x + 80, y + 8), (x + 80, y + 50)], "red", 4)
        elif i == 2:
            b += wire([(x + 10, y), (x + 60, y)], "yellow", 7) + rect(x + 58, y - 7, 44, 14, "#cfd3d8", "#8a8f96", 1, 7) + wire([(x + 100, y), (x + 155, y)], "yellow", 7)
            b += wire([(x + 80, y + 8), (x + 80, y + 50)], "red", 4) + line(x + 110, y - 40, x + 92, y - 10, "#777", 4) + txt(x + 120, y - 42, "iron", 7.5, "#555")
        else:
            b += wire([(x + 10, y), (x + 50, y)], "yellow", 7) + rect(x + 48, y - 9, 64, 18, "#222", "#000", 1, 6) + wire([(x + 110, y), (x + 155, y)], "yellow", 7)
            b += wire([(x + 80, y + 9), (x + 80, y + 50)], "red", 4)
    save("c3_splice", svg_doc(760, 220, b, title="Solder splice"))

def c4_route():
    b = heading(20, 30, "C5 · Positions in the vehicle (top view)", "Prado TX-L, left-hand drive. Front of the vehicle on the LEFT. Driver side at the BOTTOM.")
    cx, cy, cw, ch = 60, 80, 640, 300
    b += car_outline(cx, cy, cw, ch)
    dx = cx + cw * 0.40
    b += rect(dx, cy + 25, 26, ch - 50, "#bfb6a8", "#777", 1, 6) + txt(dx + 13, cy + ch / 2, "DASHBOARD", 8, "#555", rot=-90)
    mx = dx + 13
    pts = {"box": (mx, cy + 75), "radio": (mx, cy + 150), "meter": (mx, cy + 225), "gps": (cx + cw * 0.355, cy + 120), "lte": (cx + cw * 0.30, cy + 70)}
    b += rect(pts["box"][0] - 22, pts["box"][1] - 14, 44, 28, MAROON, "#fff", 1.5, 4) + txt(pts["box"][0], pts["box"][1] + 4, "BOX", 8.5, "#fff", weight="bold")
    b += rect(pts["meter"][0] - 20, pts["meter"][1] - 12, 40, 24, "#333", rx=6) + txt(pts["meter"][0], pts["meter"][1] + 3, "meter", 7.5, "#fff")
    b += rect(pts["radio"][0] - 18, pts["radio"][1] - 12, 36, 24, "#555", rx=3) + txt(pts["radio"][0], pts["radio"][1] + 3, "radio", 7.5, "#fff")
    b += circ(cx + cw * 0.50, cy + 225, 26, "none", "#444", 3) + txt(cx + cw * 0.50, cy + 262, "steering wheel", 7.5, "#555")
    b += rect(pts["gps"][0] - 10, pts["gps"][1] - 10, 20, 20, "#111", rx=5)
    b += rect(pts["lte"][0] - 24, pts["lte"][1] - 4, 48, 8, "#222", rx=3)
    b += wire([pts["radio"], (mx + 34, pts["radio"][1]), (mx + 34, pts["box"][1] + 6), (mx + 22, pts["box"][1] + 6)], "red", 3)
    b += wire([pts["meter"], (mx + 48, pts["meter"][1]), (mx + 48, pts["box"][1] - 6), (mx + 22, pts["box"][1] - 6)], "white", 3)
    b += wire([pts["gps"], (pts["gps"][0] + 20, pts["gps"][1] - 30), (mx - 22, pts["box"][1] + 4)], "#333", 2.2)
    b += wire([pts["lte"], (mx - 22, pts["box"][1] - 4)], "#333", 2.2)
    for n, k, dxy in [(1, "box", (30, -24)), (2, "gps", (-22, 22)), (3, "lte", (-34, -14)), (4, "radio", (34, 18)), (5, "meter", (-34, 0))]:
        b += callout(pts[k][0] + dxy[0], pts[k][1] + dxy[1], n)
    leg = ["1  Box: behind the glovebox (passenger side). Fix with cable ties.",
           "2  GPS antenna: top of the dash, under the windscreen, flat side down.",
           "3  4G antenna: top corner of the windscreen, ≥ 20 cm from the GPS antenna.",
           "4  Radio: power splice (wires A, B, C).   5  Meter: fuel signal splice.",
           "Red = power + ACC cable.  White = fuel signal cable.  Grey = antenna cables."]
    for i, l in enumerate(leg):
        b += note(60, 410 + i * 15, l, size=8.8)
    save("c4_route", svg_doc(760, 490, b, title="Positions in vehicle"))

def c5_final():
    b = heading(20, 30, "C6 · Final connection in the vehicle", "Fuse F1 is the FIRST part after the radio splice.")
    cn, cp = car_connector(40, 70, [("y", "A"), ("r", "B"), ("k", "C")], "Radio wires A · B · C")
    b += cn
    for (k, (x, y)), col in zip(cp.items(), ["yellow", "red", "black"]):
        b += wire([(x, y), (x, y + 40)], col, 4) + txt(x, y + 54, k, 8, "#111", weight="bold")
    ax, ay = cp["A"]; bxx, byy = cp["B"]; cxx, cyy = cp["C"]
    fh, fp = fuse_holder(140, 170, 240, "F1  F3A / T2A 5×20")
    b += wire([(ax, ay + 40), (ax, 170), fp["A"]], "red", 2.6) + fh
    b += solder_dot(ax, ay + 40) + solder_dot(bxx, byy + 40) + solder_dot(cxx, cyy + 40)
    bx, by = 430, 80
    b += rect(bx, by, 240, 220, "#e8e4dc", "#777", 2, 12) + txt(bx + 120, by + 20, "Tracker box", 10, MAROON, weight="bold")
    jt = {"+12V": (bx + 14, by + 50), "GND": (bx + 14, by + 70), "FUEL": (bx + 14, by + 120), "SGND": (bx + 14, by + 140), "ACC": (bx + 14, by + 190)}
    for k, (x, y) in jt.items():
        b += rect(x - 8, y - 9, 16, 18, "#2a6fd6", "#123", 1, 2) + circ(x, y, 5, "url(#gCan)", "#555") + txt(x + 14, y + 3, k, 8.5, "#111", "start", "bold")
    L = lambda k: (jt[k][0] - 8, jt[k][1])
    b += wire([fp["B"], (330, 170), (330, jt["+12V"][1]), L("+12V")], "brown", 4)
    b += wire([(cxx, cyy + 40), (cxx, 250), (345, 250), (345, jt["GND"][1]), L("GND")], "blue", 4)
    b += wire([(bxx, byy + 40), (bxx, 232), (360, 232), (360, jt["ACC"][1]), L("ACC")], "green", 3)
    b += rect(40, 300, 130, 40, "#2b2b2b", rx=8) + txt(105, 324, "meter: fuel + SGND", 8, "#eee")
    b += wire([(170, 312), (375, 312), (375, jt["FUEL"][1]), L("FUEL")], "white", 3)
    b += wire([(170, 328), (390, 328), (390, jt["SGND"][1]), L("SGND")], "black", 3)
    b += legend(470, 320, [("brown", "+12 V after F1 (2 × 1.0 mm² cable)"), ("blue", "GND (2 × 1.0 mm² cable)"), ("green", "ACC (alarm cable)"), ("white", "FUEL (alarm cable)"), ("black", "SGND (alarm cable)")])
    save("c5_final", svg_doc(720, 410, b, title="Final vehicle connection"))

def all_():
    b1_lm2596(); b2_usb(); b3_gps(); b4_modem(); b5_sd()
    d0_board(); d1_power(); d2_fuel(); d3_ignition(); d4_leds(); d4_layout(); d5_wiring(); full_schematic(); d6_test()
    c1_radio(); c2_meter(); c3_splice(); c4_route(); c5_final()
    return FILES

if __name__ == "__main__":
    for k, v in all_().items():
        print(k)
