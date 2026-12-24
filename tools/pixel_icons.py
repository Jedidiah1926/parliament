"""네온 테마용 픽셀 아이콘 — 네오둥근모와 같은 16칸 눈금에 1칸 굵기로 찍는다 (tools/build-icons.py가 불러 쓴다)

기본은 tools/icons.txt의 선 그림을 눈금에 맞춰 옮긴 것이고, 옮기면 뭉개지는 아이콘과 네오둥근모에 없는 기호는
tools/icons-pixel.txt에 직접 찍어 둔 그림을 쓴다.
"""
import math, xml.etree.ElementTree as ET
from fontTools.pens.recordingPen import RecordingPen
from fontTools.svgLib.path import parse_path

N, K = 15, .64   # 15칸, 24칸 그림의 한가운데(12)가 한가운데 칸(7)


def rnd(v):
    return int(math.copysign(math.floor(abs(v) + .5 - 1e-6), v))


def flatten(d):
    """경로 → [(점들, 닫힘)]"""
    pen = RecordingPen(); parse_path(d, pen); out, cur = [], []
    for op, a in pen.value:
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op in ('curveTo', 'qCurveTo'):
            p = [cur[-1], *a]
            for i in range(1, 25):
                t = i / 24; q = p
                while len(q) > 1: q = [((1 - t) * x0 + t * x1, (1 - t) * y0 + t * y1) for (x0, y0), (x1, y1) in zip(q, q[1:])]
                cur.append(q[0])
        elif op == 'closePath': out.append((cur, True)); cur = cur[:1]
        elif op == 'endPath': out.append((cur, False)); cur = cur[:1]
    if len(cur) > 1: out.append((cur, False))
    return out


def seg(a, b):
    (x0, y0), (x1, y1) = a, b; n = max(abs(x1 - x0), abs(y1 - y0))
    return [a] if not n else [(x0 + rnd((x1 - x0) * i / n), y0 + rnd((y1 - y0) * i / n)) for i in range(n + 1)]


def raster(body):
    cells = set(); g = lambda p: (rnd((p[0] - 12) * K) + 7, rnd((p[1] - 12) * K) + 7)
    for e in ET.fromstring(f'<g>{body}</g>').iter():
        if e.tag == 'circle':
            cx, cy, r = (float(e.get(k)) for k in ('cx', 'cy', 'r'))
            if e.get('stroke') == 'none' and r < 2: cells.add(g((cx, cy))); continue
            paths = [([(cx + r * math.cos(t * math.pi / 48), cy + r * math.sin(t * math.pi / 48)) for t in range(97)], True)]
        elif e.tag == 'path': paths = flatten(e.get('d'))
        else: continue
        thick = float(e.get('stroke-width', 1.9)) > 2.5
        for pts, closed in paths:
            q = [g(p) for p in pts] + ([g(pts[0])] if closed else []); line = []
            for a, b in zip(q, q[1:] or q): line += [c for c in seg(a, b) if not line or c != line[-1]]
            # 꺾인 모서리에 덧찍힌 칸을 뺀다 — 비스듬한 선이 1칸 굵기로 남게
            i = 1
            while i < len(line) - 1:
                (ax, ay), (bx, by), (cx_, cy_) = line[i - 1:i + 2]
                if abs(ax - cx_) == 1 and abs(ay - cy_) == 1 and (bx, by) in ((ax, cy_), (cx_, ay)) and len(pts) > 12: line.pop(i)
                else: i += 1
            cells |= set(line)
            if thick: cells |= {(x + 1, y) for x, y in line}
            if e.get('fill') == '#000':
                for y in range(N):
                    for x in range(N):
                        X, Y = (x - 7) / K + 12, (y - 7) / K + 12; inside = False
                        for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
                            if (y0 > Y) != (y1 > Y) and X < (x1 - x0) * (Y - y0) / (y1 - y0) + x0: inside = not inside
                        if inside: cells.add((x, y))
    return cells


def art(rows):
    return {(x, y) for y, r in enumerate(rows) for x, c in enumerate(r) if c == '#'}


def outline(cells, pen, unit, dx, top):
    """칸 → 가로로 이은 네모들. 가운데 맞춤은 부르는 쪽이 dx · top으로 정한다"""
    for y in sorted({y for _, y in cells}):
        xs = sorted(x for x, yy in cells if yy == y); i = 0
        while i < len(xs):
            j = i
            while j + 1 < len(xs) and xs[j + 1] == xs[j] + 1: j += 1
            x0, x1, y1 = (xs[i] + dx) * unit, (xs[j] + 1 + dx) * unit, (top - y) * unit
            pen.moveTo((x0, y1 - unit)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y1 - unit)); pen.closePath(); i = j + 1


def load(path):
    """tools/icons-pixel.txt → {이름: (글자들, 폭, 칸들)}"""
    out, cur = {}, None
    for l in path.read_text('utf8').splitlines():
        if l.startswith('# ') or not l.strip(): continue
        if l.startswith('= '):
            p = l[2:].split(); w = 8 if 'w8' in p else 0; svg = 'svg' in p; p = [x for x in p if x not in ('w8', 'svg')]; cur = [None if svg else p[1] if len(p) > 1 else '', w, []]; out[p[0]] = cur
        else: cur[2].append(l)
    return {k: (c, w, art(r)) for k, (c, w, r) in out.items()}


def mask(cells):
    """칸 → CSS mask로 쓸 그림 주소와 한 변의 칸 수 (정사각형, 가운데 맞춤)"""
    x0, y0 = min(x for x, _ in cells), min(y for _, y in cells); w, h = max(x for x, _ in cells) - x0 + 1, max(y for _, y in cells) - y0 + 1
    n = max(w, h); d = ''
    for y in range(h):
        x = 0
        while x < w:
            r = x
            while (r + x0, y + y0) in cells: r += 1
            if r > x: d += f'M{x} {y}h{r - x}v1h-{r - x}z'
            x = max(r, x + 1)
    return f"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='{(w - n) / 2:g} {(h - n) / 2:g} {n} {n}' shape-rendering='crispEdges'%3E%3Cpath d='{d}'/%3E%3C/svg%3E\")", n


def place(cells, wide):
    """가운데 맞춤 → (dx, top, 폭). 세로는 네오둥근모의 ▶ ● 같은 기호와 같은 높이(-3 ~ 10칸) — 줄 상자의 가운데, 폭은 아이콘 15 · 반각 8 (짝수 폭이면 1칸 늘려 정확히 가운데)"""
    x0, x1 = min(x for x, _ in cells), max(x for x, _ in cells) + 1; y0, y1 = min(y for _, y in cells), max(y for _, y in cells) + 1
    adv = wide or 15; w, h = x1 - x0, y1 - y0
    if not wide and (adv - w) % 2: adv += 1
    return (adv - w) // 2 - x0, 10 - (13 - h) // 2 + y0, adv
