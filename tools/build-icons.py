#!/usr/bin/env python3
"""tools/icons.txt → fonts/hemi-icons/HemiIcons.woff2 + style.css

이모지 · 기호 글자를 직접 그린 아이콘으로 보이게 하는 글꼴. 화면 글꼴 두 개(네온 'NeoDunggeunmo' · 라이트/다크 'Pretendard Variable')와
같은 이름의 @font-face를 unicode-range로 하나씩 더해, 문구와 언어 팩을 고치지 않아도 그 글자만 이 글꼴에서 나온다.
필요: pip install fonttools brotli picosvg   실행: python3 tools/build-icons.py
"""
import copy, pathlib, re
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from picosvg.svg import SVG

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'fonts' / 'hemi-icons'
UPM, SIZE, LEFT, BASE = 1000, 1060, 20, 890   # 24칸 = 1060, 위끝이 글자 위(890) — 한글 가운데 높이에 맞춤
ADV = SIZE + LEFT * 2

glyphs, cmap, source = {}, {}, {}
for line in (ROOT / 'tools' / 'icons.txt').read_text('utf8').splitlines():
    if not line.strip() or line.startswith('#'):
        continue
    chars, name, body = (x.strip() for x in line.split('|', 2))
    source[name] = body
    svg = SVG.fromstring(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="#000" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">{body}</g></svg>').topicosvg()
    pen = TTGlyphPen(None)
    k = SIZE / 24
    flip = TransformPen(Cu2QuPen(pen, 0.8), (k, 0, 0, -k, LEFT, BASE))
    for shape in svg.shapes():
        parse_path(shape.as_path().d, flip)
    glyphs[name] = pen.glyph()
    for c in chars:
        cmap[ord(c)] = name

# 왼쪽 여백(lsb)은 그림의 진짜 왼쪽 끝이어야 한다 — 0으로 적으면 브라우저가 아이콘을 그만큼 왼쪽으로 당겨 그려 가운데가 어긋난다
def lsb(g):
    if not g.numberOfContours: return 0
    g.recalcBounds(None); return g.xMin


def save(file, family, upm, table, shapes, asc, desc, dy):
    """shapes = {이름: (글리프, 폭)}를 dy만큼 올린 글꼴 하나로"""
    moved = {}
    for n, (g, adv) in shapes.items():
        g = copy.deepcopy(g); g.coordinates.translate((0, dy)); moved[n] = (g, adv)
    empty = TTGlyphPen(None).glyph(); fb = FontBuilder(upm, isTTF=True)
    fb.setupGlyphOrder(['.notdef', 'vs'] + list(moved))
    fb.setupCharacterMap(table, uvs=[(cp, vs, None) for cp in table for vs in (0xFE0E, 0xFE0F)])
    fb.setupGlyf({'.notdef': empty, 'vs': empty, **{n: g for n, (g, _) in moved.items()}})
    fb.setupHorizontalMetrics({'.notdef': (upm, 0), 'vs': (0, 0), **{n: (adv, lsb(g)) for n, (g, adv) in moved.items()}})
    fb.setupHorizontalHeader(ascent=asc + dy, descent=desc + dy)
    fb.setupNameTable({'familyName': family, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=asc + dy, sTypoDescender=desc + dy, sTypoLineGap=0, usWinAscent=asc + dy, usWinDescent=max(0, -desc - dy))
    fb.setupPost(); fb.font.flavor = 'woff2'; fb.save(OUT / file)


# 화면 글꼴마다 글자가 놓이는 높이(기준선에서 줄 상자 가운데까지)가 다르다 — 네오둥근모 0.25em, Pretendard 0.36em, 마루미냐 0.5em.
# 같은 그림을 1/16em씩 올리고 내린 글꼴을 함께 만들어 두고, 고른 폰트에 맞는 것을 js/fonts.js가 쓴다 (이름 끝 숫자 = 올린 칸 수)
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.woff2'): old.unlink()
for n in range(-2, 3): save(f'HemiIcons{n or ""}.woff2', 'Hemicycle Icons', UPM, cmap, {k: (g, ADV) for k, g in glyphs.items()}, 880, -120, round(n * UPM / 16))

# 네온 테마용 픽셀 아이콘 (tools/pixel_icons.py · tools/icons-pixel.txt) — 네오둥근모와 같은 16칸 눈금 · 같은 높이라 글자와 굵기 · 가운데가 맞는다
import pixel_icons as px
hand = px.load(ROOT / 'tools' / 'icons-pixel.txt')
drawn = {name: px.raster(body) for name, body in source.items()}
drawn.update({name: v[2] for name, v in hand.items() if v[0] is not None})
unknown = [n for n, v in hand.items() if v[0] == '' and n not in source]
assert not unknown, f'icons.txt에 없는 이름: {unknown}'
pmap = {**cmap, **{ord(c): n for n, v in hand.items() for c in v[0] or ''}}
pglyphs = {}
for name, cells in drawn.items():
    dx, top, adv = px.place(cells, hand[name][1] if name in hand else 0)
    pen = TTGlyphPen(None); px.outline(cells, pen, 64, dx, top); pglyphs[name] = (pen.glyph(), adv * 64)
for n in range(5): save(f'HemiIconsPixel{n or ""}.woff2', 'Hemicycle Icons Pixel', 1024, pmap, pglyphs, 768, -256, n * 64)

css = '/* tools/build-icons.py가 만든 파일 — 직접 고치지 말고 tools/icons.txt를 고친 뒤 다시 만드세요 */\n'
# 굵기 범위가 원래 @font-face와 똑같아야 브라우저가 한 글꼴로 묶는다 (css/modern.css). 네온과 직접 고른 폰트의 아이콘은 js/fonts.js가 높이를 맞춰 넣는다
rng = lambda table: ', '.join(f'U+{c:X}' for c in sorted(table))
css += f"@font-face {{ font-family: 'Pretendard Variable'; font-weight: 45 920; font-style: normal; font-display: block; src: url('HemiIcons.woff2') format('woff2'); unicode-range: {rng(cmap)}; }}\n"
js = ROOT / 'js' / 'fonts.js'; text = js.read_text('utf8')
text, hits = re.subn(r"(const ICON_CHARS = ).*", lambda m: m[1] + f"{{ modern: '{rng(cmap)}', neon: '{rng(pmap)}' }}; // tools/build-icons.py가 채운다", text)
assert hits == 1; js.write_text(text, 'utf8')
# 화면에 바로 넣은 그림(<svg data-px="이름">)도 네온에서는 같은 픽셀 그림으로 — 1칸 = 1px(--px로 키움)이라 번지지 않는다
used = sorted({n for f in [*ROOT.glob('*.html'), *ROOT.glob('js/*.js')] if not f.name.startswith('teaser') for n in re.findall(r'data-px="([a-z-]+)"', f.read_text('utf8'))})
neon = 'html:not([data-theme-family="modern"]) '
css += f'{neon}svg[data-px] > * {{ display: none; }}\n{neon}svg[data-px] {{ background: currentColor; flex: none; }}\n'
for n in used:
    url, size = px.mask(hand[n][2] if n in hand else drawn[n])
    css += f'{neon}svg[data-px="{n}"] {{ width: calc({size}px * var(--px, 1)); height: calc({size}px * var(--px, 1)); -webkit-mask: {url} center / 100% 100% no-repeat; mask: {url} center / 100% 100% no-repeat; }}\n'
(OUT / 'style.css').write_text(css, 'utf8')
print(len(glyphs), '아이콘 ·', len(cmap), '글자 ·', (OUT / 'HemiIcons.woff2').stat().st_size, 'bytes · 픽셀', len(pglyphs), '개 ·', (OUT / 'HemiIconsPixel.woff2').stat().st_size, 'bytes')
