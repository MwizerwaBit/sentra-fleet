"""Professional schematic symbols (black on white, maroon title block)."""
from svglib import txt, rect, circ, line, path, poly, esc, MAROON

K = "#111"; SW = 1.6

def W(*pts, c=K):
    d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)
    return path(d, c, SW)

def dot(x, y):
    return circ(x, y, 3, K)

def ref(x, y, r, v, anchor="start"):
    return txt(x, y, r, 9, K, anchor, "bold") + txt(x, y + 11, v, 8.5, "#333", anchor)

def res(x, y, vertical=True, r="R1", v="10k", lab_side=1):
    """Pins at (x,y) and (x,y+60) if vertical else (x+60,y)."""
    zz = []
    n = 6
    for i in range(n + 1):
        t = 12 + i * 36 / n
        off = 0 if i in (0, n) else (6 if i % 2 else -6)
        zz.append((x + off, y + t) if vertical else (x + t, y + off))
    pts = [(x, y)] + zz + ([(x, y + 60)] if vertical else [(x + 60, y)])
    s = W(*pts)
    if vertical:
        s += ref(x + 11 * lab_side, y + 28, r, v, "start" if lab_side > 0 else "end")
        return s, (x, y), (x, y + 60)
    s += ref(x + 30, y - 18, r, v, "middle")
    return s, (x, y), (x + 60, y)

def cap(x, y, vertical=True, r="C1", v="100nF", pol=False, lab_side=1):
    """Pins at (x,y) top/left and (x,y+40). For pol, top/left is +."""
    if vertical:
        s = W((x, y), (x, y + 17)) + W((x - 12, y + 17), (x + 12, y + 17))
        if pol:
            s += path(f"M{x-12},{y+26} Q{x},{y+20} {x+12},{y+26}", K, SW) + W((x, y + 23), (x, y + 40))
            s += txt(x - 14, y + 14, "+", 10, K, "end", "bold")
        else:
            s += W((x - 12, y + 23), (x + 12, y + 23)) + W((x, y + 23), (x, y + 40))
        s += ref(x + 16 * lab_side, y + 15, r, v, "start" if lab_side > 0 else "end")
        return s, (x, y), (x, y + 40)
    s = W((x, y), (x + 17, y)) + W((x + 17, y - 12), (x + 17, y + 12)) + W((x + 23, y - 12), (x + 23, y + 12)) + W((x + 23, y), (x + 40, y))
    s += ref(x + 20, y - 20, r, v, "middle")
    return s, (x, y), (x + 40, y)

def diode(x, y, direction="right", r="D1", v="1N5822", kind="std", lab_dy=-18):
    """Anode at start. direction right: anode (x,y) -> cathode (x+50,y). down: anode (x,y) -> cathode (x,y+50). up: anode (x,y+50) -> cathode (x,y)."""
    if direction == "right":
        a, c = (x, y), (x + 50, y)
        tri = [(x + 17, y - 9), (x + 17, y + 9), (x + 33, y)]
        bar = (x + 33, y - 9, x + 33, y + 9)
        lx, ly, an = x + 25, y + lab_dy, "middle"
    elif direction == "down":
        a, c = (x, y), (x, y + 50)
        tri = [(x - 9, y + 17), (x + 9, y + 17), (x, y + 33)]
        bar = (x - 9, y + 33, x + 9, y + 33)
        lx, ly, an = x + 14, y + 22, "start"
    else:  # up: cathode top
        a, c = (x, y + 50), (x, y)
        tri = [(x - 9, y + 33), (x + 9, y + 33), (x, y + 17)]
        bar = (x - 9, y + 17, x + 9, y + 17)
        lx, ly, an = x + 14, y + 22, "start"
    s = W(a, c) + poly(tri, "#fff", K, SW) + line(*bar, K, SW)
    bx1, by1, bx2, by2 = bar
    if kind == "schottky":
        if direction == "right":
            s += W((bx1 - 4, by1 + 3), (bx1 - 4, by1), (bx1, by1)) + W((bx2, by2), (bx2 + 4, by2), (bx2 + 4, by2 - 3))
        else:
            s += W((bx1, by1 + 4), (bx1, by1 + (4 if direction == 'down' else -4)), (bx1, by1)) if False else ""
            s += W((bx1 + 3, by1 - 4 if direction == "down" else by1 + 4), (bx1, by1 - 4 if direction == "down" else by1 + 4), (bx1, by1))
            s += W((bx2, by2), (bx2, by2 + 4 if direction == "down" else by2 - 4), (bx2 - 3, by2 + 4 if direction == "down" else by2 - 4))
    if kind == "tvs":
        if direction in ("down", "up"):
            s += W((bx1, by1), (bx1 - 4, by1 + (-4 if direction == 'up' else 4)))
            s += W((bx2, by2), (bx2 + 4, by2 + (4 if direction == 'up' else -4)))
    s += ref(lx, ly, r, v, an)
    return s, a, c

def npn(x, y, r="Q1", v="2N3904"):
    """Base pin at (x,y). Collector pin (x+40, y-40), emitter (x+40, y+40)."""
    s = circ(x + 30, y, 20, "none", K, SW) + W((x, y), (x + 20, y)) + W((x + 20, y - 13), (x + 20, y + 13))
    s += W((x + 20, y - 6), (x + 40, y - 22), (x + 40, y - 40)) + W((x + 20, y + 6), (x + 40, y + 22), (x + 40, y + 40))
    s += poly([(x + 40, y + 22), (x + 31, y + 20.5), (x + 35.5, y + 14)], K)
    s += ref(x + 56, y - 4, r, v)
    return s, {"B": (x, y), "C": (x + 40, y - 40), "E": (x + 40, y + 40)}

def opamp(x, y, r="U1A", v="MCP6002"):
    """Triangle. + input (x, y-15), - input (x, y+15), output (x+90, y)."""
    s = poly([(x + 15, y - 35), (x + 15, y + 35), (x + 75, y)], "#fff", K, SW)
    s += W((x, y - 15), (x + 15, y - 15)) + W((x, y + 15), (x + 15, y + 15)) + W((x + 75, y), (x + 90, y))
    s += txt(x + 22, y - 11, "+", 12, K, "middle", "bold") + txt(x + 22, y + 19, "−", 12, K, "middle", "bold")
    s += ref(x + 40, y - 42, r, v, "middle")
    s += txt(x + 6, y - 19, "3", 7.5, "#555") + txt(x + 6, y + 11, "2", 7.5, "#555") + txt(x + 84, y - 4, "1", 7.5, "#555")
    return s, {"+": (x, y - 15), "-": (x, y + 15), "OUT": (x + 90, y)}

def gnd(x, y):
    return W((x, y), (x, y + 8)) + W((x - 10, y + 8), (x + 10, y + 8)) + W((x - 6, y + 12), (x + 6, y + 12)) + W((x - 2, y + 16), (x + 2, y + 16))

def rail(x, y, label, up=True):
    if up:
        return W((x, y), (x, y - 10)) + W((x - 9, y - 10), (x + 9, y - 10)) + txt(x, y - 15, label, 8.5, K, "middle", "bold")
    return W((x, y), (x, y + 10)) + W((x - 9, y + 10), (x + 9, y + 10)) + txt(x, y + 22, label, 8.5, K, "middle", "bold")

def fuse(x, y, r="F1", v="F3A 5×20"):
    s = W((x, y), (x + 12, y)) + rect(x + 12, y - 7, 36, 14, "#fff", K, SW) + W((x + 12, y), (x + 48, y)) + W((x + 48, y), (x + 60, y))
    s += ref(x + 30, y - 18, r, v, "middle")
    return s, (x, y), (x + 60, y)

def netlabel(x, y, s, direction="right"):
    w = len(s) * 6.2 + 12
    if direction == "right":
        pts = [(x, y), (x + 8, y - 8), (x + 8 + w, y - 8), (x + 8 + w, y + 8), (x + 8, y + 8)]
        tx = x + 8 + w / 2
    else:
        pts = [(x, y), (x - 8, y - 8), (x - 8 - w, y - 8), (x - 8 - w, y + 8), (x - 8, y + 8)]
        tx = x - 8 - w / 2
    return poly(pts, "#fff4f4", MAROON, 1.2) + txt(tx, y + 3.5, s, 8.5, MAROON, "middle", "bold")

def module(x, y, w, title, left=(), right=(), pitch=20, sub=""):
    """Box with pin labels. Returns svg, pins {name:(x,y)}; left pins stub left, right pins stub right."""
    n = max(len(left), len(right))
    h = n * pitch + 20
    s = rect(x, y, w, h, "#fbf7f2", K, SW, 3) + txt(x + w / 2, y - 7, title, 9.5, MAROON, "middle", "bold")
    if sub:
        s += txt(x + w / 2, y + h + 12, sub, 7.5, "#555", "middle")
    pins = {}
    for i, p in enumerate(left):
        py = y + 20 + i * pitch
        s += W((x - 20, py), (x, py)) + txt(x + 5, py + 3, p, 8, K, "start")
        pins[p] = (x - 20, py)
    for i, p in enumerate(right):
        py = y + 20 + i * pitch
        s += W((x + w, py), (x + w + 20, py)) + txt(x + w - 5, py + 3, p, 8, K, "end")
        pins[p] = (x + w + 20, py)
    return s, pins

def terminal(x, y, labels, r="J1", pitch=20, side="left"):
    """Screw terminal symbol; pins stub outward on side."""
    n = len(labels)
    s = rect(x, y, 22, n * pitch + 4, "#fff", K, SW, 2) + txt(x + 11, y - 6, r, 9, K, "middle", "bold")
    pins = {}
    for i, lab in enumerate(labels):
        py = y + 12 + i * pitch
        s += circ(x + 11, py, 5, "#fff", K, 1.3) + line(x + 7, py + 3, x + 15, py - 3, K, 1.2)
        if side == "left":
            s += W((x + 22, py), (x + 34, py)) + txt(x - 4, py + 3, lab, 8.5, K, "end", "bold")
            pins[lab] = (x + 34, py)
        else:
            s += W((x - 12, py), (x, py)) + txt(x + 26, py + 3, lab, 8.5, K, "start", "bold")
            pins[lab] = (x - 12, py)
    return s, pins

def titleblock(w, h, title, sheet="", rev="Rev B · 2026-12"):
    s = rect(w - 300, h - 46, 292, 38, "#fff", K, 1.2)
    s += rect(w - 300, h - 46, 6, 38, MAROON)
    s += txt(w - 288, h - 29, "RANDA CAR · Telemetry Unit", 8, "#555", "start")
    s += txt(w - 288, h - 15, title, 10, K, "start", "bold")
    s += txt(w - 14, h - 29, sheet, 8, "#555", "end") + txt(w - 14, h - 15, rev, 8, "#555", "end")
    return s

def sch_doc(w, h, body, title, sheet=""):
    grid = ('<defs><pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse">'
            '<path d="M20 0 H0 V20" fill="none" stroke="#eef0f2" stroke-width="1"/></pattern></defs>')
    frame = rect(4, 4, w - 8, h - 8, "none", "#999", 1)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f'<title>{esc(title)}</title>{grid}{rect(0, 0, w, h, "#fff")}{rect(0, 0, w, h, "url(#g)")}{frame}{body}{titleblock(w, h, title, sheet)}</svg>')


def led(x, y, r="D5", v="red"):
    """LED pointing down: anode (x,y), cathode (x,y+50)."""
    s, a, c = diode(x, y, "down", r, v)
    for dy in (18, 28):
        s += W((x - 12, y + dy), (x - 22, y + dy - 8)) + poly([(x - 22, y + dy - 8), (x - 16, y + dy - 7), (x - 20, y + dy - 3)], K)
    return s, a, c

def switch(x, y, r="SW1", v="push button"):
    """Push button, vertical: pins (x,y) top and (x,y+50) bottom."""
    s = W((x, y), (x, y + 17)) + circ(x, y + 17, 2.5, "#fff", K, SW) + circ(x, y + 33, 2.5, "#fff", K, SW) + W((x, y + 33), (x, y + 50))
    s += W((x - 6, y + 14), (x - 6, y + 36)) + W((x - 6, y + 25), (x - 16, y + 25)) + W((x - 16, y + 20), (x - 16, y + 30))
    s += ref(x + 10, y + 22, r, v)
    return s, (x, y), (x, y + 50)
