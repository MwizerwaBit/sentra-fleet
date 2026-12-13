"""SVG drawing library: realistic parts + schematic symbols for the Randa Car build book."""
import math

MAROON = "#800000"
# ---------------------------------------------------------------- basics
def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def txt(x, y, s, size=9, fill="#222", anchor="middle", weight="normal", family="Arial, Helvetica, sans-serif", rot=0, extra=""):
    tr = f' transform="rotate({rot} {x} {y})"' if rot else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{family}" font-size="{size}" fill="{fill}" '
            f'text-anchor="{anchor}" font-weight="{weight}"{tr} {extra}>{esc(s)}</text>')

def rect(x, y, w, h, fill, stroke="none", sw=1, rx=0, extra=""):
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'

def circ(x, y, r, fill, stroke="none", sw=1, extra=""):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" {extra}/>'

def line(x1, y1, x2, y2, stroke="#000", sw=1.5, extra=""):
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" {extra}/>'

def path(d, stroke="#000", sw=1.5, fill="none", extra=""):
    return f'<path d="{d}" stroke="{stroke}" stroke-width="{sw}" fill="{fill}" stroke-linejoin="round" stroke-linecap="round" {extra}/>'

def poly(pts, fill, stroke="none", sw=1):
    p = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return f'<polygon points="{p}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'

DEFS = """<defs>
<linearGradient id="gCan" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9ecef"/><stop offset="1" stop-color="#a9b0b7"/></linearGradient>
<linearGradient id="gGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d27a"/><stop offset="1" stop-color="#b8892a"/></linearGradient>
<linearGradient id="gCap" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1b2a55"/><stop offset=".45" stop-color="#3b4f8f"/><stop offset="1" stop-color="#14204a"/></linearGradient>
<linearGradient id="gRes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9cc4ea"/><stop offset=".5" stop-color="#6fa1d1"/><stop offset="1" stop-color="#4c7fb1"/></linearGradient>
<linearGradient id="gBlk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a3a"/><stop offset="1" stop-color="#111"/></linearGradient>
<linearGradient id="gYel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd84a"/><stop offset="1" stop-color="#e0a800"/></linearGradient>
<pattern id="holes" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="2.6" fill="#c98a3d"/><circle cx="5" cy="5" r="1.1" fill="#3b2b17"/></pattern>
<filter id="sh" x="-10%" y="-10%" width="130%" height="130%"><feDropShadow dx="1.5" dy="2" stdDeviation="1.5" flood-opacity=".28"/></filter>
</defs>"""

def svg_doc(w, h, body, bg="#f4f1ec", title=""):
    t = f"<title>{esc(title)}</title>" if title else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">{t}{DEFS}'
            f'{rect(0, 0, w, h, bg)}{body}</svg>')

# ---------------------------------------------------------------- wires (realistic)
WIRE = {"red": "#d32f2f", "black": "#1e1e1e", "yellow": "#f2c200", "green": "#2e9d3e", "blue": "#1f63c6",
        "white": "#f5f5f5", "orange": "#f07c16", "purple": "#7b3fb0", "brown": "#7a4a26", "grey": "#8a8f96",
        "pink": "#e86aa6", "lblue": "#3fb6e8"}

def wire(pts, color, sw=4, label=None, lpos=0.5, dash=None):
    """Draw a realistic insulated wire through points with rounded corners."""
    c = WIRE.get(color, color)
    d = _round_path(pts, 8)
    outline = "#555" if color in ("white", "yellow") else "rgba(0,0,0,.55)"
    da = f'stroke-dasharray="{dash}"' if dash else ""
    s = path(d, outline, sw + 1.6, extra=da) + path(d, c, sw, extra=da)
    s += path(d, "rgba(255,255,255,.35)", sw * 0.28, extra=f'transform="translate(-0.6,-0.8)" {da}')
    if label:
        x, y = _point_on(pts, lpos)
        s += tag(x, y, label)
    return s

def tag(x, y, s, fill="#fff", stroke="#800000", color="#800000", size=8.5):
    w = len(str(s)) * size * 0.58 + 8
    return rect(x - w / 2, y - 7.5, w, 15, fill, stroke, 1, 3) + txt(x, y + 3.2, s, size, color, weight="bold")

def _round_path(pts, r):
    if len(pts) < 3:
        return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    d = f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(1, len(pts) - 1):
        x0, y0 = pts[i - 1]; x1, y1 = pts[i]; x2, y2 = pts[i + 1]
        l1 = math.hypot(x1 - x0, y1 - y0) or 1; l2 = math.hypot(x2 - x1, y2 - y1) or 1
        rr = min(r, l1 / 2, l2 / 2)
        ax, ay = x1 - (x1 - x0) / l1 * rr, y1 - (y1 - y0) / l1 * rr
        bx, by = x1 + (x2 - x1) / l2 * rr, y1 + (y2 - y1) / l2 * rr
        d += f" L{ax:.1f},{ay:.1f} Q{x1:.1f},{y1:.1f} {bx:.1f},{by:.1f}"
    d += f" L{pts[-1][0]:.1f},{pts[-1][1]:.1f}"
    return d

def _point_on(pts, f):
    segs = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    tot = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in segs)
    goal = tot * f
    for a, b in segs:
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        if goal <= l:
            t = goal / l if l else 0
            return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        goal -= l
    return pts[-1]

def callout(x, y, n):
    """Numbered maroon step marker."""
    return circ(x, y, 10, MAROON, "#fff", 2) + txt(x, y + 4, n, 11, "#fff", weight="bold")

def note(x, y, s, anchor="start", size=9, color="#333"):
    return txt(x, y, s, size, color, anchor)

# ---------------------------------------------------------------- realistic modules
def header_pin(x, y):
    return rect(x - 3, y - 3, 6, 6, "#222") + rect(x - 1.4, y - 1.4, 2.8, 2.8, "url(#gGold)")

ESP_LEFT = ["3V3", "EN", "VP", "VN", "34", "35", "32", "33", "25", "26", "27", "14", "12", "GND", "13", "D2", "D3", "CMD", "5V"]
ESP_RIGHT = ["GND", "23", "22", "TX", "RX", "21", "GND", "19", "18", "5", "17", "16", "4", "0", "2", "15", "D1", "D0", "CLK"]

def esp32(x, y, highlight=()):
    """ESP32 DevKitC 38-pin, antenna up, USB down. pins 'L:label' / 'R:label'."""
    W, H, P = 120, 330, 14.2
    s = '<g filter="url(#sh)">' + rect(x, y, W, H, "#1c1c1c", "#000", 1, 4)
    s += rect(x + 30, y + 6, 60, 26, "#0f3d2e")
    for i in range(5):
        s += path(f"M{x+36+i*10},{y+10} v16 h5 v-16", "#c9a227", 1.6)
    s += rect(x + 38, y + 34, 44, 92, "url(#gCan)", "#777", 1, 2)
    s += txt(x + 60, y + 76, "ESP32", 7.5, "#333", weight="bold") + txt(x + 60, y + 86, "WROOM", 6.5, "#333") + txt(x + 60, y + 96, "-32", 6.5, "#333")
    s += rect(x + 44, y + H - 18, 32, 22, "#b8bec6", "#666", 1, 2) + rect(x + 49, y + H - 12, 22, 9, "#333")
    s += txt(x + 60, y + H + 14, "USB", 7, "#555")
    s += rect(x + 12, y + H - 24, 12, 9, "#ddd", "#555") + rect(x + 96, y + H - 24, 12, 9, "#ddd", "#555")
    s += txt(x + 18, y + H - 4, "EN", 6, "#ddd") + txt(x + 102, y + H - 4, "BOOT", 6, "#ddd")
    s += "</g>"
    pins = {}
    top = y + 40
    for i, lab in enumerate(ESP_LEFT):
        py = top + i * P; px = x + 7
        hl = lab in highlight
        s += header_pin(px, py) + txt(px + 6, py + 2.6, lab, 6.6, "#ffd166" if hl else "#e8e8e8", "start", "bold" if hl else "normal")
        pins["L:" + lab] = (px, py)
    for i, lab in enumerate(ESP_RIGHT):
        py = top + i * P; px = x + W - 7
        hl = lab in highlight
        s += header_pin(px, py) + txt(px - 6, py + 2.6, lab, 6.6, "#ffd166" if hl else "#e8e8e8", "end", "bold" if hl else "normal")
        pins["R:" + lab] = (px, py)
    return s, pins

def lm2596(x, y, show_screw_arrow=False):
    W, H = 150, 76
    s = '<g filter="url(#sh)">' + rect(x, y, W, H, "#1d5fa8", "#123d70", 1, 3)
    # inductor
    s += rect(x + 46, y + 14, 46, 46, "#2b2b2b", "#111", 1, 4) + circ(x + 69, y + 37, 15, "#3a3a3a", "#111")
    s += txt(x + 69, y + 40, "33", 8, "#bbb")
    # caps
    s += circ(x + 124, y + 22, 11, "#1a1a1a", "#555") + path(f"M{x+117},{y+15} L{x+131},{y+29}", "#888", 1)
    # chip
    s += rect(x + 98, y + 44, 30, 22, "#222", "#000", 1, 1) + txt(x + 113, y + 58, "LM2596", 5.5, "#ccc")
    # trimmer
    s += rect(x + 14, y + 30, 22, 22, "#2a64c5", "#0d2f6b", 1, 2) + circ(x + 25, y + 41, 4.5, "url(#gGold)", "#7a5a12")
    s += line(x + 22, y + 38, x + 28, y + 44, "#7a5a12", 1.2)
    s += txt(x + 75, y + H - 4, "LM2596 DC-DC", 7, "#e6eefb", weight="bold")
    s += "</g>"
    pins = {"IN+": (x + 6, y + 12), "IN-": (x + 6, y + H - 12), "OUT+": (x + W - 6, y + 12), "OUT-": (x + W - 6, y + H - 12)}
    for k, (px, py) in pins.items():
        s += circ(px, py, 4.5, "#d7d7d7", "#888") + circ(px, py, 2, "#555")
    s += txt(x + 13, y + 9 + 0, "IN+", 6.5, "#fff", "start") + txt(x + 13, y + H - 15, "IN-", 6.5, "#fff", "start")
    s += txt(x + W - 13, y + 9, "OUT+", 6.5, "#fff", "end") + txt(x + W - 13, y + H - 15, "OUT-", 6.5, "#fff", "end")
    pins["SCREW"] = (x + 25, y + 41)
    return s, pins

def neo6m(x, y, right=False):
    W, H = 100, 70
    cx = x + 40 if not right else x + 16
    ix = x + 86 if not right else x + 64
    s = '<g filter="url(#sh)">' + rect(x, y, W, H, "#1f56a8", "#123d70", 1, 3)
    s += rect(cx, y + 12, 40, 38, "url(#gCan)", "#777", 1, 2) + txt(cx + 20, y + 29, "u-blox", 6.5, "#333", weight="bold")
    s += txt(cx + 20, y + 40, "NEO-6M", 7, "#333", weight="bold")
    s += circ(ix, y + 16, 5, "url(#gGold)", "#7a5a12") + circ(ix, y + 16, 1.6, "#333") + txt(ix, y + 29, "IPEX", 5.5, "#dde")
    s += circ(ix, y + 44, 6, "#cfcfcf", "#666")
    s += txt(x + W / 2, y + H - 5, "GY-GPS6MV2", 6.5, "#e6eefb", weight="bold") + "</g>"
    pins = {}
    for i, lab in enumerate(["VCC", "RX", "TX", "GND"]):
        py = y + 12 + i * 14
        if right:
            px = x + W - 6
            s += header_pin(px, py) + txt(px - 6, py + 2.5, lab, 6.5, "#fff", "end")
        else:
            px = x + 6
            s += header_pin(px, py) + txt(px + 6, py + 2.5, lab, 6.5, "#fff", "start")
        pins[lab] = (px, py)
    pins["IPEX"] = (ix, y + 16)
    return s, pins

def air780(x, y, right=False):
    W, H = 116, 84
    cx = x + 36 if not right else x + 14
    ix = x + 101 if not right else x + 72
    s = '<g filter="url(#sh)">' + rect(x, y, W, H, "#14532d", "#0b2e19", 1, 3)
    s += rect(cx, y + 10, 46, 40, "url(#gCan)", "#777", 1, 2) + txt(cx + 23, y + 28, "Air780EX", 6.5, "#333", weight="bold")
    s += txt(cx + 23, y + 38, "LTE Cat.1", 5.5, "#555")
    s += rect(cx, y + 54, 46, 24, "#c9c9c9", "#777", 1, 2) + txt(cx + 23, y + 69, "nano SIM", 6, "#333")
    s += circ(ix, y + 14, 5, "url(#gGold)", "#7a5a12") + circ(ix, y + 14, 1.6, "#333") + txt(ix, y + 27, "IPEX", 5.5, "#dfe")
    s += circ(ix, y + 62, 3, "#ff4d4d") + txt(ix, y + 74, "LED", 5.5, "#dfe") + "</g>"
    pins = {}
    for i, lab in enumerate(["5V", "GND", "TX", "RX", "PWR"]):
        py = y + 12 + i * 14
        if right:
            px = x + W - 7
            s += header_pin(px, py) + txt(px - 6, py + 2.5, lab, 6.5, "#fff", "end")
        else:
            px = x + 7
            s += header_pin(px, py) + txt(px + 6, py + 2.5, lab, 6.5, "#fff", "start")
        pins[lab] = (px, py)
    pins["IPEX"] = (ix, y + 14)
    return s, pins

def sdmod(x, y, right=False):
    W, H = 110, 66
    cx = x + 40 if not right else x + 8
    s = '<g filter="url(#sh)">' + rect(x, y, W, H, "#1f56a8", "#123d70", 1, 3)
    s += rect(cx, y + 8, 62, 50, "url(#gCan)", "#777", 1, 2) + rect(cx + 12, y + 16, 40, 32, "#222", "#000", 1, 2)
    s += txt(cx + 32, y + 36, "microSD", 6.5, "#ddd") + "</g>"
    pins = {}
    for i, lab in enumerate(["GND", "VCC", "MISO", "MOSI", "SCK", "CS"]):
        py = y + 9 + i * 9.6
        if right:
            px = x + W - 7
            s += header_pin(px, py) + txt(px - 6, py + 2.5, lab, 6, "#fff", "end")
        else:
            px = x + 7
            s += header_pin(px, py) + txt(px + 6, py + 2.5, lab, 6, "#fff", "start")
        pins[lab] = (px, py)
    return s, pins

def multimeter(x, y, reading="5.02", unit="V DC"):
    s = '<g filter="url(#sh)">' + rect(x, y, 96, 150, "url(#gYel)", "#9a7400", 1.5, 10)
    s += rect(x + 10, y + 10, 76, 38, "#b7c6a5", "#555", 1, 3) + txt(x + 82, y + 38, reading, 20, "#1b1b1b", "end", "bold", "Courier New, monospace")
    s += txt(x + 14, y + 22, unit, 6.5, "#333", "start")
    s += circ(x + 48, y + 88, 22, "#333", "#111") + line(x + 48, y + 88, x + 48 + 15, y + 88 - 12, "#ddd", 3)
    s += txt(x + 48, y + 60, "V⎓", 7, "#333")
    for i, c in enumerate(["#111", "#d32f2f"]):
        s += circ(x + 30 + i * 36, y + 132, 6, c, "#000")
    s += txt(x + 30, y + 146, "COM", 6, "#333") + txt(x + 66, y + 146, "V", 6, "#333") + "</g>"
    return s, {"COM": (x + 30, y + 132), "V": (x + 66, y + 132)}

def probe(x, y, color, ang=0):
    c = WIRE[color]
    return (f'<g transform="rotate({ang} {x} {y})">' + rect(x - 4, y - 46, 8, 34, c, "#000", 1, 3) +
            line(x, y - 12, x, y, "#bbb", 2) + "</g>")

def adapter12v(x, y):
    s = '<g filter="url(#sh)">' + rect(x, y, 90, 60, "url(#gBlk)", "#000", 1, 6) + txt(x + 45, y + 28, "12 V DC", 9, "#ddd", weight="bold")
    s += txt(x + 45, y + 42, "≥ 2 A adapter", 7, "#aaa") + "</g>"
    return s, {"+": (x + 90, y + 22), "-": (x + 90, y + 40)}

def screw_terminal(x, y, labels, color="#2a6fd6", vertical=True):
    n = len(labels); p = 16
    w, h = (18, n * p) if vertical else (n * p, 18)
    s = rect(x, y, w, h, color, "#123", 1, 2)
    pins = {}
    for i, lab in enumerate(labels):
        cx, cy = (x + 9, y + p / 2 + i * p) if vertical else (x + p / 2 + i * p, y + 9)
        s += circ(cx, cy, 5, "url(#gCan)", "#555") + line(cx - 3.5, cy, cx + 3.5, cy, "#555", 1.3)
        s += txt(cx - 14 if vertical else cx, cy + 3 if vertical else cy - 12, lab, 7, "#222", "end" if vertical else "middle", "bold")
        pins[lab] = (cx - 9, cy) if vertical else (cx, cy - 9)
    return s, pins

def fuse_holder(x1, y, x2, label="F1  F3A 5×20"):
    mid = (x1 + x2) / 2
    s = rect(mid - 30, y - 9, 60, 18, "url(#gBlk)", "#000", 1, 8) + rect(mid - 4, y - 10, 8, 20, "#444")
    s += txt(mid, y - 14, label, 7.5, "#222", weight="bold")
    return s, {"A": (mid - 30, y), "B": (mid + 30, y)}

def laptop(x, y):
    s = rect(x, y, 120, 76, "#2b2f36", "#111", 1, 6) + rect(x + 8, y + 8, 104, 60, "#0e1726") + txt(x + 60, y + 34, "Arduino IDE", 8, "#7fd1ff")
    s += txt(x + 60, y + 48, "Serial Monitor", 7, "#9ab")
    s += poly([(x - 12, y + 76), (x + 132, y + 76), (x + 140, y + 86), (x - 20, y + 86)], "#3a3f47", "#111")
    return s, {"USB": (x + 132, y + 80)}

# ---------------------------------------------------------------- perfboard & through-hole parts (top view)
def perfboard(x, y, w, h):
    return ('<g filter="url(#sh)">' + rect(x, y, w, h, "#d8b77a", "#a98445", 1.5, 3) +
            rect(x + 4, y + 4, w - 8, h - 8, "url(#holes)") + "</g>")

BANDS = {0: "#111", 1: "#7a4a26", 2: "#d32f2f", 3: "#f07c16", 4: "#f2c200", 5: "#2e9d3e", 6: "#1f63c6", 7: "#7b3fb0", 8: "#8a8f96", 9: "#fff"}
RCODE = {"100k": (1, 0, 0, 3), "22k": (2, 2, 0, 2), "10k": (1, 0, 0, 2), "2.2k": (2, 2, 0, 1), "1k": (1, 0, 0, 1)}

def resistor(x1, y1, x2, y2, val, label=None):
    """Axial resistor between two holes, 5-band blue metal film."""
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1)); L = math.hypot(x2 - x1, y2 - y1)
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    s = line(x1, y1, x2, y2, "#aab0b6", 2)
    g = f'<g transform="translate({cx},{cy}) rotate({ang})">' + rect(-17, -6, 34, 12, "url(#gRes)", "#3d6c9a", 1, 5)
    d1, d2, d3, m = RCODE[val]
    for i, b in enumerate([d1, d2, d3, m]):
        g += rect(-12 + i * 5.5, -6, 3, 12, BANDS[b])
    g += rect(9, -6, 3, 12, BANDS[1]) + "</g>"
    s += g + circ(x1, y1, 2.6, "#c0c0c0", "#777") + circ(x2, y2, 2.6, "#c0c0c0", "#777")
    if label:
        s += _lbl(cx, cy, ang, label)
    return s

def _lbl(cx, cy, ang, label, off=14):
    a = math.radians(ang - 90)
    return txt(cx + math.cos(a) * off, cy + math.sin(a) * off + 3, label, 7.5, "#111", weight="bold")

def diode(x1, y1, x2, y2, kind="1N5822", label=None):
    """Axial diode; band at (x2,y2) end = cathode."""
    ang = math.degrees(math.atan2(y2 - y1, x2 - x1)); cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    body, band, w, h = {"1N5822": ("#1c1c1c", "#cfd3d8", 30, 13), "1N5819": ("#1c1c1c", "#cfd3d8", 20, 8),
                        "TVS": ("#1c1c1c", "#cfd3d8", 32, 14), "1N4148": ("#e9893a", "#111", 14, 6)}[kind]
    s = line(x1, y1, x2, y2, "#aab0b6", 2)
    s += f'<g transform="translate({cx},{cy}) rotate({ang})">' + rect(-w / 2, -h / 2, w, h, body, "#000", 0.8, 2)
    s += rect(w / 2 - 6, -h / 2, 3.5, h, band) + "</g>"
    s += circ(x1, y1, 2.6, "#c0c0c0", "#777") + circ(x2, y2, 2.6, "#c0c0c0", "#777")
    if label:
        s += _lbl(cx, cy, ang, label, 15)
    return s

def ceramic(x1, y1, x2, y2, label=None):
    cx, cy = (x1 + x2) / 2, (y1 + y2) / 2
    s = line(x1, y1, cx, cy, "#aab0b6", 1.8) + line(x2, y2, cx, cy, "#aab0b6", 1.8)
    s += f'<ellipse cx="{cx}" cy="{cy}" rx="9" ry="7" fill="#e3a64a" stroke="#8a5a14"/>' + txt(cx, cy + 2.5, "104", 6, "#3a2400", weight="bold")
    s += circ(x1, y1, 2.4, "#c0c0c0", "#777") + circ(x2, y2, 2.4, "#c0c0c0", "#777")
    if label:
        s += txt(cx, cy - 11, label, 7.5, "#111", weight="bold")
    return s

def electrolytic(cx, cy, r, plus_xy, minus_xy, label=None):
    """Radial electrolytic, top view. Stripe faces minus lead."""
    s = line(cx, cy, *plus_xy, "#aab0b6", 2) + line(cx, cy, *minus_xy, "#aab0b6", 2)
    s += circ(cx, cy, r, "url(#gCap)", "#0c1430", 1)
    ang = math.atan2(minus_xy[1] - cy, minus_xy[0] - cx)
    # stripe arc toward minus
    a1, a2 = ang - 0.6, ang + 0.6
    s += path(f"M{cx+r*math.cos(a1):.1f},{cy+r*math.sin(a1):.1f} A{r},{r} 0 0 1 {cx+r*math.cos(a2):.1f},{cy+r*math.sin(a2):.1f} "
              f"L{cx+(r-4)*math.cos(a2):.1f},{cy+(r-4)*math.sin(a2):.1f} A{r-4},{r-4} 0 0 0 {cx+(r-4)*math.cos(a1):.1f},{cy+(r-4)*math.sin(a1):.1f} Z",
              "none", 0, "#c9d1e0")
    s += txt(cx + (r - 2) * math.cos(ang), cy + (r - 2) * math.sin(ang) + 3, "−", 9, "#1b2a55", weight="bold")
    s += path(f"M{cx-r*0.45},{cy} h{r*0.9} M{cx},{cy-r*0.45} v{r*0.9}", "#8592b8", 1)
    s += circ(*plus_xy, 2.6, "#c0c0c0", "#777") + circ(*minus_xy, 2.6, "#c0c0c0", "#777")
    if label:
        s += txt(cx, cy - r - 5, label, 7.5, "#111", weight="bold")
    return s

def to92(x, y, label="Q1 2N3904", rot=0, label_side="right"):
    """TO-92 top view; legs E,B,C left to right (flat face toward bottom). Returns svg, pins."""
    s = f'<g transform="rotate({rot} {x} {y})">' + path(f"M{x-11},{y+5} L{x+11},{y+5} A12,12 0 0 0 {x-11},{y+5} Z", "#111", 1, "url(#gBlk)")
    s += txt(x, y + 1, "3904", 5.5, "#ccc") + "</g>"
    pins = {}
    for i, lab in enumerate(["E", "B", "C"]):
        px = x - 10 + i * 10; py = y + 12
        s += circ(px, py, 2.6, "#c0c0c0", "#777") + txt(px, py + 11, lab, 7, "#111", weight="bold")
        pins[lab] = (px, py)
    if label_side == "right":
        s += txt(x + 15, y - 1, label, 7.5, "#111", "start", "bold")
    else:
        s += txt(x - 15, y - 1, label, 7.5, "#111", "end", "bold")
    return s, pins

def dip8(x, y, label="U1 MCP6002"):
    """DIP-8 top view, notch left. pins 1-4 bottom row L->R, 5-8 top row R->L."""
    s = rect(x, y, 46, 26, "url(#gBlk)", "#000", 1, 2) + path(f"M{x},{y+9} A4,4 0 0 1 {x},{y+17}", "#555", 1, "#444")
    s += circ(x + 6, y + 20, 2, "#555") + txt(x + 25, y + 16, "MCP6002", 6, "#ddd")
    pins = {}
    for i in range(4):
        px = x + 8 + i * 10
        s += rect(px - 2, y + 26, 4, 6, "#c0c0c0") + rect(px - 2, y - 6, 4, 6, "#c0c0c0")
        pins[i + 1] = (px, y + 32)
        pins[8 - i] = (px, y - 6)
        s += txt(px, y + 41, str(i + 1), 6.5, "#111") + txt(px, y - 9, str(8 - i), 6.5, "#111")
    s += txt(x + 23, y - 19, label, 7.5, "#111", weight="bold")
    return s, pins

def pot(x, y, label="RV1 10k"):
    s = circ(x, y, 16, "#1f56a8", "#0d2f6b") + circ(x, y, 9, "#ddd", "#888") + line(x, y - 8, x, y + 2, "#555", 2)
    pins = {}
    for i, lab in enumerate(["1", "W", "3"]):
        px = x - 10 + i * 10
        s += line(px, y + 14, px, y + 26, "#aab0b6", 2) + circ(px, y + 26, 2.6, "#c0c0c0", "#777")
        pins[lab] = (px, y + 26)
    s += txt(x, y - 21, label, 7.5, "#111", weight="bold")
    return s, pins

def solder_dot(x, y):
    return circ(x, y, 3.2, "#cfd3d8", "#8a8f96", 1)

def trace(pts, color="#9aa0a6"):
    """Wire link on the board (drawn as tinned copper)."""
    d = _round_path(pts, 4)
    return path(d, "#6b7076", 3.6) + path(d, color, 2.2)

def male_header(x, y, n, labels=None, vertical=True, title=None):
    s = ""; pins = {}
    for i in range(n):
        px, py = (x, y + i * 10) if vertical else (x + i * 10, y)
        s += rect(px - 4, py - 4, 8, 8, "#1a1a1a") + rect(px - 1.5, py - 1.5, 3, 3, "url(#gGold)")
        lab = labels[i] if labels else str(i + 1)
        s += txt(px + (9 if vertical else 0), py + (3 if vertical else 14), lab, 6.5, "#111", "start" if vertical else "middle", "bold")
        pins[lab] = (px, py)
    if title:
        s += txt(x + (0 if not vertical else 0), y - 9 if vertical else y - 9, title, 7.5, MAROON, "middle" if not vertical else "start", "bold")
    return s, pins

def female_header(x, y, n, vertical=True):
    w, h = (9, n * 10) if vertical else (n * 10, 9)
    s = rect(x - 4.5, y - 5, w, h, "#111", "#000", 1, 1)
    for i in range(n):
        px, py = (x, y + i * 10) if vertical else (x + i * 10, y)
        s += rect(px - 1.5, py - 1.5, 3, 3, "#444")
    return s

# ---------------------------------------------------------------- car parts (realistic)
def car_connector(x, y, wires, title="Radio connector (back side)"):
    """wires: list of (color, tag)"""
    n = len(wires)
    s = '<g filter="url(#sh)">' + rect(x, y, 30 + n * 16, 46, "#cfd2d6", "#7b8087", 1.5, 6) + "</g>"
    s += rect(x + 8, y + 8, 14 + n * 16, 30, "#e7e9ec", "#9aa0a6", 1, 3)
    pins = {}
    for i, (c, t) in enumerate(wires):
        px = x + 22 + i * 16
        s += rect(px - 5, y + 14, 10, 18, "#9aa0a6")
        pins[t] = (px, y + 46)
    s += txt(x + (30 + n * 16) / 2, y - 6, title, 8, "#333", weight="bold")
    return s, pins

def car_outline(x, y, w, h):
    s = rect(x, y, w, h, "#e9e9e9", "#555", 2, 60)
    s += rect(x + w * 0.22, y + 14, w * 0.18, h - 28, "#cfe6f5", "#556", 1.2, 12)  # windscreen
    s += rect(x + w * 0.80, y + 18, w * 0.08, h - 36, "#cfe6f5", "#556", 1.2, 10)  # rear window
    s += rect(x + w * 0.42, y + 20, w * 0.36, h - 40, "#f6f6f6", "#999", 1, 8)  # cabin
    for fx in (0.16, 0.70):
        s += rect(x + w * fx, y - 8, 46, 12, "#222", rx=4) + rect(x + w * fx, y + h - 4, 46, 12, "#222", rx=4)
    s += txt(x + w * 0.08, y + h / 2 + 4, "FRONT", 10, "#666", weight="bold", rot=-90)
    return s


def led_top(x1, y, x2, color, label=None):
    """5 mm LED, top view, legs in holes (x1,y) anode (+, long leg) and (x2,y) cathode (-, flat side)."""
    cx = (x1 + x2) / 2
    s = line(x1, y, x2, y, "#aab0b6", 2)
    s += circ(cx, y, 9, color, "#333", 1) + circ(cx - 3, y - 3, 2.6, "#ffffff", extra='opacity="0.55"')
    s += rect(x2 - 2.5, y - 9, 3, 18, "#f4f1ec") + line(x2 - 2.5, y - 8, x2 - 2.5, y + 8, "#333", 1.2)
    s += circ(x1, y, 2.6, "#c0c0c0", "#777") + circ(x2, y, 2.6, "#c0c0c0", "#777")
    s += txt(x1 - 1, y - 12, "+", 9, "#111", weight="bold") + txt(x2 + 1, y - 12, "−", 9, "#111", weight="bold")
    if label:
        s += txt(cx, y + 21, label, 7.5, "#111", weight="bold")
    return s

def tact(x, y, label=None, pitch=10):
    """6 mm push button, top view. Legs at (x,y) (x+3p,y) (x,y+2p) (x+3p,y+2p). Diagonal legs are always on different sides."""
    w, h = 3 * pitch, 2 * pitch
    s = rect(x - 3, y - 3, w + 6, h + 6, "#2b2b2b", "#000", 1, 2) + circ(x + w / 2, y + h / 2, 7, "#555", "#111", 1.2)
    for px, py in [(x, y), (x + w, y), (x, y + h), (x + w, y + h)]:
        s += circ(px, py, 2.6, "#c0c0c0", "#777")
    if label:
        s += txt(x + w / 2, y - 8, label, 7.5, "#111", weight="bold")
    return s
