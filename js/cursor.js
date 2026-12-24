// ===== Hemicycle — 테마 색 커서 모듈 =====
//  - 네온(네온 바탕 모드 테마 포함): 픽셀아트 커서(기본·손가락·텍스트·로딩)를 현재 강조색(--tno-neon)으로
//  - 라이트 · 다크: 직접 그린 둥근 커서 한 벌(화살표 · 글자 · 십자 · 금지 · 끌기 · 크기 조절 등, 손 모양 없음).
//    라이트는 흰색에 어두운 테두리, 다크는 검정에 밝은 테두리. 기다리는 동안의 파란 고리는 돈다 (spin)
// 테마 색이나 모드가 바뀌면 theme.js가 쏘는 'hemi-theme-color' 이벤트를 받아 다시 그린다.
// 각 페이지 CSS에 이미 적힌 cursor: pointer / text / not-allowed … 규칙도 찾아서
// 커스텀 커서로 바꿔 주므로, CSS 파일을 따로 고칠 필요가 없다.
(function () {
    'use strict';

    // 'X' 테두리, 'o' 강조색, 'g' 모래(골드), 'd' 유리 안쪽(반투명 어둠)
    const SHAPES = {
        default: { hot: [0, 0], rows: [
            'X..........', 'XX.........', 'XoX........', 'XooX.......', 'XoooX......', 'XooooX.....',
            'XoooooX....', 'XooooooX...', 'XoooooooX..', 'XooooXXXXX.', 'XooXoX.....', 'XoX.XoX....',
            'XX..XoX....', 'X....XoX...', '.....XoX...', '......XX...'] },
        pointer: { hot: [5, 0], rows: [
            '.....XX.........', '....XooX........', '....XooX........', '....XooX........',
            '....XooXXX......', '....XooXooXXX...', '....XooXooXooXX.', '.XX.XooXooXooXoX',
            'XooXoooooooooooX', 'XooooooooooooooX', '.XooooooooooooX.', '.XooooooooooooX.',
            '..XooooooooooX..', '..XooooooooooX..', '...XooooooooX...', '...XXXXXXXXXX...'] },
        text: { hot: [4, 8], center: true, rows: [
            '.XXX.XXX.', '.XooXooX.', '..XXoXX..', '...XoX...', '...XoX...', '...XoX...', '...XoX...',
            '...XoX...', '...XoX...', '...XoX...', '...XoX...', '...XoX...', '...XoX...', '..XXoXX..',
            '.XooXooX.', '.XXX.XXX.'] },
        wait: { hot: [5, 7], center: true, rows: [
            'XXXXXXXXXXX', 'XoooooooooX', 'XXXXXXXXXXX', '.XdddddddX.', '.XgggggggX.', '..XgggggX..',
            '...XgggX...', '....XgX....', '...XdgdX...', '..XddgddX..', '.XdddgdddX.', '.XddgggddX.',
            '.XgggggggX.', 'XXXXXXXXXXX', 'XoooooooooX', 'XXXXXXXXXXX'] }
    };
    const DARK = '#05070a', LIGHT = '#f2f2f2', SAND = '#ffd700', GLASS = 'rgba(5,7,10,.66)';

    // 채움색 대비가 더 큰 쪽(검정/흰색)을 테두리로 쓴다 (WCAG 상대 휘도 기준)
    function luminance([r, g, b]) {
        const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    }
    function outlineFor(accent) {
        const L = luminance(accent);
        return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? DARK : LIGHT;
    }

    // 아무 CSS 색 문자열을 [r,g,b]로
    function toRgb(color) {
        const c = document.createElement('canvas').getContext('2d');
        c.fillStyle = '#00ffff';
        c.fillStyle = color;
        const v = c.fillStyle;
        if (v[0] === '#') return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
        const m = v.match(/[\d.]+/g);
        return m ? m.slice(0, 3).map(Number) : [0, 255, 255];
    }

    function currentAccent() {
        let v = '';
        try { v = getComputedStyle(document.documentElement).getPropertyValue('--tno-neon').trim(); } catch (e) {}
        if (!v && window.getThemeColor) v = window.getThemeColor();
        return v || '#00ffff';
    }

    // scale배 크기 + 바깥 테두리(pad)까지 그린 data URL
    function render(shape, accent, scale) {
        const rows = shape.rows, w = Math.max(...rows.map(r => r.length));
        const ox = shape.center ? Math.floor((16 - w) / 2) : 0;
        const pad = scale / 2, size = 16 * scale + pad * 2;
        const cv = document.createElement('canvas'); cv.width = cv.height = size;
        const ctx = cv.getContext('2d');
        const [r, g, b] = accent;
        const acc = `rgb(${r},${g},${b})`;

        // 1) 바깥 글로우 테두리: 실루엣을 pad만큼 넓혀 한 번에 반투명으로 합성
        const ring = document.createElement('canvas'); ring.width = ring.height = size;
        const rc = ring.getContext('2d'); rc.fillStyle = acc;
        rows.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch !== '.') rc.fillRect((x + ox) * scale, y * scale, scale + pad * 2, scale + pad * 2);
        }));
        ctx.globalAlpha = 0.43; ctx.drawImage(ring, 0, 0); ctx.globalAlpha = 1;

        // 2) 본체 픽셀
        const col = { X: outlineFor(accent), o: acc, g: SAND, d: GLASS };
        rows.forEach((row, y) => [...row].forEach((ch, x) => {
            if (ch === '.') return;
            if (ch === 'd') ctx.clearRect(pad + (x + ox) * scale, pad + y * scale, scale, scale);
            ctx.fillStyle = col[ch];
            ctx.fillRect(pad + (x + ox) * scale, pad + y * scale, scale, scale);
        }));
        return { url: cv.toDataURL('image/png'), hx: (shape.hot[0] + ox) * scale + pad, hy: shape.hot[1] * scale + pad };
    }

    // ---- 라이트 · 다크 커서 (1칸 = 1px) — 직접 그린 Hemicycle 한 벌 ----
    // 남의 커서 파일이나 그림을 가져오거나 본뜨지 않는다 (이 게임은 판매한다). 손 모양은 쓰지 않는다: 누를 수 있는 곳도 화살표, 끌기는 네 방향
    // solid = 채운 도형, wire = 굵기가 있는 선. 둘 다 고른 테두리가 붙는다
    const EDGE = 1.3; // 테두리 굵기
    const P = d => new Path2D(d);
    // 꼭짓점을 둥글린 다각형 — [x, y, 둥글기]
    function poly(pts) {
        const p = new Path2D(), n = pts.length;
        p.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
        pts.forEach((a, i) => { const b = pts[(i + 1) % n]; p.arcTo(a[0], a[1], b[0], b[1], a[2]); });
        p.closePath();
        return p;
    }
    const arrow = g => g.solid(poly([[1.7, 1.7, 1.5], [20.6, 8.5, 1.6], [12, 12, 1.7], [8.5, 20.6, 1.6]])); // 대각선으로 좌우가 같은 종이비행기 꼴
    const head = (g, deg, c, d) => g.turn(deg, c, c, () => g.solid(poly([[c + d, c, .7], [c + d - 4.6, c - 3.7, .8], [c + d - 4.6, c + 3.7, .8]]))); // 세모 화살촉
    const shaft = (g, deg, c, d) => g.turn(deg, c, c, () => g.wire(P(`M${c - d} ${c}H${c + d}`), 2));
    const twoWay = (deg, bar) => g => {
        if (bar) g.turn(deg, 12, 12, () => { g.wire(P('M12 6V18'), 2); head(g, 0, 12, 10.4); head(g, 180, 12, 10.4); });
        else g.join(() => { shaft(g, deg, 12, 7); head(g, deg, 12, 10.4); head(g, deg + 180, 12, 10.4); });
    };
    const fourWay = dot => g => {
        g.join(() => { [0, 90].forEach(a => shaft(g, a, 12, 7)); [0, 90, 180, 270].forEach(a => head(g, a, 12, 10.6)); });
        if (dot) g.disc(12, 12, 3, g.blue);
    };
    const SPIN = 12; // 도는 고리의 장면 수
    const spinner = (g, x, y, r, w, t) => { // 옅은 고리 위를 도는 파란 줄
        const arc = (a, b) => { const p = new Path2D(); p.arc(x, y, r, a, b); return p; }, a = t / SPIN * Math.PI * 2 - Math.PI / 2;
        g.plain(arc(0, Math.PI * 2), w, g.track); g.plain(arc(a, a + 1.9), w, g.blue);
    };
    const MODERN = {
        default: { hot: [2, 2], draw: arrow }, pointer: { hot: [2, 2], draw: arrow },
        grab: { hot: [12, 12], draw: fourWay(false) }, move: { hot: [12, 12], draw: fourWay(false) }, grabbing: { hot: [12, 12], draw: fourWay(true) },
        text: { hot: [12, 12], draw: g => g.wire(P('M12 4V20M9.2 4H14.8M9.2 20H14.8'), 1.2) },
        crosshair: { hot: [12, 12], draw: g => { g.wire(P('M12 2.5V8.5M12 15.5V21.5M2.5 12H8.5M15.5 12H21.5'), 1.8); g.disc(12, 12, 1.2, g.fill); } },
        help: { size: 32, hot: [2, 2], draw: g => { arrow(g); g.disc(23, 22.5, 7.4, g.edge); g.disc(23, 22.5, 6.2, g.blue); g.plain(P('M21 20.9C21 18.3 25.1 18.4 25.1 20.9C25.1 22.5 23 22.4 23 24M23 26V26.05'), 1.5, g.on); } },
        progress: { size: 32, hot: [2, 2], draw: (g, t) => { arrow(g); spinner(g, 23, 22.5, 4.8, 2.6, t); } },
        wait: { hot: [12, 12], draw: (g, t) => spinner(g, 12, 12, 8, 3.8, t) },
        'not-allowed': { hot: [12, 12], draw: g => { g.disc(12, 12, 10.2, g.edge); g.disc(12, 12, 9, g.red); g.plain(P('M8.2 8.2L15.8 15.8M15.8 8.2L8.2 15.8'), 2.4, '#fff'); } },
        'ew-resize': { hot: [12, 12], draw: twoWay(0) }, 'ns-resize': { hot: [12, 12], draw: twoWay(90) },
        'nwse-resize': { hot: [12, 12], draw: twoWay(45) }, 'nesw-resize': { hot: [12, 12], draw: twoWay(-45) },
        'col-resize': { hot: [12, 12], draw: twoWay(0, true) }, 'row-resize': { hot: [12, 12], draw: twoWay(90, true) }
    };
    MODERN.cell = MODERN.crosshair;
    // 테두리가 있는 커서: 라이트는 어두운 테두리(속은 흰색), 다크는 밝은 테두리(속은 검정). 테두리가 없는 고리: 라이트는 어두운 색, 다크는 밝은 색
    const MODERN_COLORS = {
        light: { fill: '#ffffff', edge: '#17181b', blue: '#0a63c9', on: '#ffffff', track: 'rgba(10,99,201,.25)', red: '#dc3a40' },
        dark: { fill: '#141518', edge: '#ffffff', blue: '#4cc2ff', on: '#08202e', track: 'rgba(76,194,255,.28)', red: '#e5484d' }
    };
    function renderModern(kind, mode, scale, t = 0) {
        const m = MODERN[kind], c = MODERN_COLORS[mode], cv = document.createElement('canvas');
        cv.width = cv.height = (m.size || 24) * scale;
        const ctx = cv.getContext('2d');
        ctx.scale(scale, scale); ctx.lineJoin = ctx.lineCap = 'round';
        const stroke = (p, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(p); };
        const fill = (p, color) => { ctx.fillStyle = color; ctx.fill(p); };
        let pass = '';
        m.draw({
            ...c,
            solid: p => { if (pass !== 'fill') stroke(p, EDGE * 2, c.edge); if (pass !== 'edge') fill(p, c.fill); },
            wire: (p, w) => { if (pass !== 'fill') stroke(p, w + EDGE * 2, c.edge); if (pass !== 'edge') stroke(p, w, c.fill); },
            join: fn => { pass = 'edge'; fn(); pass = 'fill'; fn(); pass = ''; }, // 테두리를 모두 깐 뒤 속을 칠해 하나로 잇는다
            plain: (p, w, color) => stroke(p, w, color),
            disc: (x, y, r, color) => { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); fill(p, color); },
            turn: (deg, x, y, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(deg * Math.PI / 180); ctx.translate(-x, -y); fn(); ctx.restore(); }
        }, t);
        return { url: cv.toDataURL('image/png'), hx: m.hot[0], hy: m.hot[1] };
    }
    const modernRule = mode => `:where(html[data-theme-family="modern"]${mode === 'dark' ? '[data-theme-mode="dark"]' : ''}) { ${Object.keys(MODERN).map(k => `--hemi-cursor-${k}: ${cursorText(k, renderModern(k, mode, 1), renderModern(k, mode, 2))};`).join(' ')} }`;

    let supportsImageSet = null;
    const cursorValue = (kind, accent) => cursorText(kind, render(SHAPES[kind], accent, 2), render(SHAPES[kind], accent, 4));
    function cursorText(kind, one, two) {
        const tail = ` ${one.hx} ${one.hy}, ${kind}`;
        const set = `image-set(url("${one.url}") 1x, url("${two.url}") 2x)${tail}`;
        if (supportsImageSet === null) {
            try { supportsImageSet = CSS.supports('cursor', 'image-set(url("a.png") 1x) 0 0, auto'); } catch (e) { supportsImageSet = false; }
        }
        return supportsImageSet ? set : `url("${one.url}")${tail}`;
    }

    // ---- 1) 기본 규칙 (태그 단위). :where()라 우선순위는 태그 하나 그대로. 그 테마에 그린 커서가 없으면 원래 커서 ----
    const NEON = '[data-theme-family="tno"]';
    const BASE = {
        default: [''],
        pointer: ['a[href]', 'button:not(:disabled)', 'select', 'summary', 'label[for]', '[role="button"]', '[onclick]', '.clickable', 'input[type="checkbox"]', 'input[type="radio"]', 'input[type="color"]', 'input[type="range"]', 'input[type="button"]', 'input[type="submit"]'],
        text: ['input[type="text"]', 'input[type="search"]', 'input[type="number"]', 'input[type="email"]', 'input[type="password"]', 'input:not([type])', 'textarea', '[contenteditable="true"]'],
        wait: ['[aria-busy="true"]', '.is-loading']
    };
    // 라벨 · 못 누르는 단추는 브라우저가 시스템 화살표를 따로 정해 두므로 함께 적는다 (CSS에 적힌 not-allowed 등은 그대로 이긴다)
    const baseRule = k => (k === 'default' ? 'html, body, :where(label, button:disabled, select:disabled, input:disabled, option)' : BASE[k].join(', ')) + ` { cursor: var(--hemi-cursor-${k}, ${k}); }`;
    // 태그에 바로 적힌 커서 (cursor:grab은 cursor:grabbing에도 걸리므로 grabbing을 뒤에)
    const INLINE = ['default', 'pointer', 'not-allowed', 'crosshair', 'cell', 'grab', 'grabbing'].map(k => `\n[style*="cursor:${k}"], [style*="cursor: ${k}"] { cursor: var(--hemi-cursor-${k}, ${k}) !important; }`).join('');
    let styleEl = null;

    // ---- 2) 기존 CSS의 cursor 키워드 규칙을 변수로 교체 ----
    // cursor: pointer → cursor: var(--hemi-cursor-pointer, pointer). 변수가 없는 테마(네온의 grab · help 등)에서는 저절로 원래 커서가 된다.
    // 규칙은 한 번만 고친다 — 테마를 바꿀 때마다 수백 개를 고쳤다 되돌리면 그때마다 화면 전체의 스타일을 다시 계산했다
    const patched = new WeakSet();
    function eachRule(list, fn) {
        for (const rule of Array.from(list || [])) {
            if (rule.style && rule.style.cursor !== undefined) fn(rule);
            if (rule.cssRules) eachRule(rule.cssRules, fn);
        }
    }
    function patchSheets() {
        for (const sheet of Array.from(document.styleSheets)) {
            if (sheet.ownerNode === styleEl) continue;
            let rules; try { rules = sheet.cssRules; } catch (e) { continue; } // 다른 출처 시트는 건너뜀
            eachRule(rules, rule => {
                if (patched.has(rule)) return;
                patched.add(rule);
                const kw = rule.style.cursor.trim();
                if (!Object.hasOwn(MODERN, kw)) return;
                rule.style.setProperty('cursor', `var(--hemi-cursor-${kw}, ${kw})`, rule.style.getPropertyPriority('cursor'));
            });
        }
    }

    // 네온 모드인지 — thememode.js가 <html data-theme-family="tno">로 표시 (네온 바탕 모드 테마도 tno)
    function isNeon() {
        const root = document.documentElement;
        const fam = root.getAttribute('data-theme-family');
        if (fam) return fam === 'tno';
        return root.getAttribute('data-theme-mode') === 'tno';
    }

    // 그려 둔 커서 — 지금 테마 것만 그리고, 나머지는 설정 창을 열 때(prepare) 그린다. light가 dark보다 앞이어야 dark가 이긴다
    const made = { light: '', dark: '', neon: '' };
    let neonKey = '';
    function draw(mode, color) {
        if (mode !== 'neon') { if (made[mode]) return false; made[mode] = modernRule(mode); return true; }
        const accent = toRgb(color), key = accent.join(',');
        if (key === neonKey) return false;
        neonKey = key;
        made.neon = `:where(html${NEON}) { ${Object.keys(SHAPES).map(k => `--hemi-cursor-${k}: ${cursorValue(k, accent)};`).join(' ')} }`;
        return true;
    }
    function write() {
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'hemi-cursor-style';
            (document.head || document.documentElement).appendChild(styleEl);
        }
        styleEl.textContent = Object.values(made).join('\n') + '\n' + Object.keys(BASE).map(baseRule).join('\n') + INLINE;
    }
    const modernMode = () => document.documentElement.getAttribute('data-theme-mode') === 'dark' ? 'dark' : 'light';
    function apply(force) {
        const changed = isNeon() ? draw('neon', currentAccent()) : draw(modernMode());
        if (changed) write();
        if (changed || force) patchSheets();
    }

    // CSS 변수가 바뀐 직후 계산값을 읽도록 한 프레임 미룸
    function later(force) { requestAnimationFrame(() => apply(force)); }

    apply();
    document.addEventListener('DOMContentLoaded', () => apply(true));
    window.addEventListener('load', () => apply(true));
    window.addEventListener('hemi-theme-color', () => later(false));
    window.addEventListener('pageshow', e => { if (e.persisted) later(true); });
    // 모드 전환이 data-theme-mode 속성만 바꾸는 경우에도 따라가도록
    try {
        new MutationObserver(() => later(false)).observe(document.documentElement,
            { attributes: true, attributeFilter: ['data-theme-mode', 'data-theme-family', 'data-theme-mod', 'style', 'class'] });
    } catch (e) {}

    window.refreshHemiCursors = () => apply(true);
    // 다른 테마의 커서를 미리 준비 — 설정 창을 열 때 (js/theme-show.js)
    function prepare() {
        const changed = [draw('light'), draw('dark'), !neonKey && draw('neon', window.getThemeColor ? window.getThemeColor() : '#00ffff')];
        if (changed.some(Boolean)) { write(); patchSheets(); }
    }
    // 기다리는 커서를 돌린다 — 로딩 막대(progress) · 바쁜 화면(wait)이 뜰 때 부른다. 장면은 처음 부를 때 한 번만 그린다.
    // 브라우저는 움직이는 커서 파일을 쓰지 못해 CSS로 그림을 바꾼다. 화면이 계산으로 멈춰 있는 동안에는 함께 멈춘다
    const SPIN_ON = { progress: '#hemiLoad', wait: '[aria-busy="true"]' }, spun = new Set();
    function spin(kind) {
        const mode = modernMode(), name = `hemi-cursor-${kind}-${mode}`;
        if (isNeon() || spun.has(name)) return;
        spun.add(name);
        const frames = Array.from({ length: SPIN }, (_, t) => `${(t / SPIN * 100).toFixed(3)}% { cursor: ${cursorText(kind, renderModern(kind, mode, 1, t), renderModern(kind, mode, 2, t))}; }`);
        const el = document.createElement('style');
        el.textContent = `@keyframes ${name} { ${frames.join(' ')} }\nhtml[data-theme-family="modern"]${mode === 'dark' ? '[data-theme-mode="dark"]' : ':not([data-theme-mode="dark"])'} ${SPIN_ON[kind]} { animation: ${name} .9s step-end infinite; }`;
        (document.head || document.documentElement).appendChild(el);
    }
    window.HemiCursor = { prepare, spin };
})();
