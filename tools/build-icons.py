#!/usr/bin/env python3
"""tools/icons.txt → fonts/hemi-icons/HemiIcons.woff2 + style.css

이모지 · 기호 글자를 직접 그린 아이콘으로 보이게 하는 글꼴. 화면 글꼴 두 개(네온 'NeoDunggeunmo' · 라이트/다크 'Pretendard Variable')와
같은 이름의 @font-face를 unicode-range로 하나씩 더해, 문구와 언어 팩을 고치지 않아도 그 글자만 이 글꼴에서 나온다.
필요: pip install fonttools brotli picosvg   실행: python3 tools/build-icons.py
"""
import pathlib, re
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

order = ['.notdef', 'vs'] + list(glyphs)
empty = TTGlyphPen(None).glyph()
fb = FontBuilder(UPM, isTTF=True)
fb.setupGlyphOrder(order)
fb.setupCharacterMap(cmap, uvs=[(cp, vs, None) for cp in cmap for vs in (0xFE0E, 0xFE0F)])
fb.setupGlyf({'.notdef': empty, 'vs': empty, **glyphs})
# 왼쪽 여백(lsb)은 그림의 진짜 왼쪽 끝이어야 한다 — 0으로 적으면 브라우저가 아이콘을 그만큼 왼쪽으로 당겨 그려 가운데가 어긋난다
def lsb(g):
    if not g.numberOfContours: return 0
    g.recalcBounds(None); return g.xMin
fb.setupHorizontalMetrics({'.notdef': (ADV, 0), 'vs': (0, 0), **{n: (ADV, lsb(g)) for n, g in glyphs.items()}})
fb.setupHorizontalHeader(ascent=880, descent=-120)
fb.setupNameTable({'familyName': 'Hemicycle Icons', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=880, sTypoDescender=-120, sTypoLineGap=0, usWinAscent=1000, usWinDescent=250)
fb.setupPost()
fb.font.flavor = 'woff2'
OUT.mkdir(parents=True, exist_ok=True)
fb.save(OUT / 'HemiIcons.woff2')

# 네온 테마용 픽셀 아이콘 (tools/pixel_icons.py · tools/icons-pixel.txt) — 네오둥근모와 같은 16칸 눈금 · 같은 높이라 글자와 굵기 · 가운데가 맞는다
import pixel_icons as px
hand = px.load(ROOT / 'tools' / 'icons-pixel.txt')
drawn = {name: px.raster(body) for name, body in source.items()}
drawn.update({name: v[2] for name, v in hand.items() if v[0] is not None})
unknown = [n for n, v in hand.items() if v[0] == '' and n not in source]
assert not unknown, f'icons.txt에 없는 이름: {unknown}'
pmap = {**cmap, **{ord(c): n for n, v in hand.items() for c in v[0] or ''}}
pglyphs, metrics = {}, {}
for name, cells in drawn.items():
    dx, top, adv = px.place(cells, hand[name][1] if name in hand else 0)
    pen = TTGlyphPen(None); px.outline(cells, pen, 64, dx, top); pglyphs[name] = pen.glyph(); metrics[name] = (adv * 64, lsb(pglyphs[name]))
porder = ['.notdef', 'vs'] + list(pglyphs)
fb = FontBuilder(1024, isTTF=True)
fb.setupGlyphOrder(porder)
fb.setupCharacterMap(pmap, uvs=[(cp, vs, None) for cp in pmap for vs in (0xFE0E, 0xFE0F)])
fb.setupGlyf({'.notdef': empty, 'vs': empty, **pglyphs})
fb.setupHorizontalMetrics({'.notdef': (960, 0), 'vs': (0, 0), **metrics})
fb.setupHorizontalHeader(ascent=768, descent=-256)
fb.setupNameTable({'familyName': 'Hemicycle Icons Pixel', 'styleName': 'Regular'})
fb.setupOS2(sTypoAscender=768, sTypoDescender=-256, sTypoLineGap=0, usWinAscent=768, usWinDescent=256)
fb.setupPost()
fb.font.flavor = 'woff2'
fb.save(OUT / 'HemiIconsPixel.woff2')

css = '/* tools/build-icons.py가 만든 파일 — 직접 고치지 말고 tools/icons.txt를 고친 뒤 다시 만드세요 */\n'
# 굵기 범위가 원래 @font-face와 똑같아야 브라우저가 한 글꼴로 묶는다 (fonts/neodgm/style.css · css/modern.css)
for fam, weight, file, table in (('NeoDunggeunmo', 'normal', 'HemiIconsPixel', pmap), ('Pretendard Variable', '45 920', 'HemiIcons', cmap), ('Hemicycle Icons', '1 1000', 'HemiIcons', cmap)):
    rng = ', '.join(f'U+{c:X}' for c in sorted(table))
    css += f"@font-face {{ font-family: '{fam}'; font-weight: {weight}; font-style: normal; font-display: block; src: url('{file}.woff2') format('woff2'); unicode-range: {rng}; }}\n"
# 화면에 바로 넣은 그림(<svg data-px="이름">)도 네온에서는 같은 픽셀 그림으로 — 1칸 = 1px(--px로 키움)이라 번지지 않는다
used = sorted({n for f in [*ROOT.glob('*.html'), *ROOT.glob('js/*.js')] if not f.name.startswith('teaser') for n in re.findall(r'data-px="([a-z-]+)"', f.read_text('utf8'))})
neon = 'html:not([data-theme-family="modern"]) '
css += f'{neon}svg[data-px] > * {{ display: none; }}\n{neon}svg[data-px] {{ background: currentColor; flex: none; }}\n'
for n in used:
    url, size = px.mask(hand[n][2] if n in hand else drawn[n])
    css += f'{neon}svg[data-px="{n}"] {{ width: calc({size}px * var(--px, 1)); height: calc({size}px * var(--px, 1)); -webkit-mask: {url} center / 100% 100% no-repeat; mask: {url} center / 100% 100% no-repeat; }}\n'
(OUT / 'style.css').write_text(css, 'utf8')
print(len(glyphs), '아이콘 ·', len(cmap), '글자 ·', (OUT / 'HemiIcons.woff2').stat().st_size, 'bytes · 픽셀', len(pglyphs), '개 ·', (OUT / 'HemiIconsPixel.woff2').stat().st_size, 'bytes')
