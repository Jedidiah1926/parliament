// ===== Hemicycle — 테마 색 커서 모듈 =====
//  - 네온(네온 바탕 모드 테마 포함): 픽셀아트 커서(기본·손가락·텍스트·로딩)를 현재 강조색(--tno-neon)으로
//  - 라이트 · 다크: 모서리가 둥근 커서 한 벌(화살표 · 손 · 글자 · 십자 · 금지 · 크기 조절 등). 라이트는 검정에 흰 테두리, 다크는 흰색에 검정 테두리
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

    // ---- 라이트 · 다크 커서 (1칸 = 1px) ----
    // 모두 같은 모양새: 둥글게 채운 도형에 고른 테두리. solid = 채운 도형, wire = 굵기가 있는 선 (테두리를 먼저 깔고 위에 그린다)
    const EDGE = 1.2; // 테두리 굵기
    const P = d => new Path2D(d);
    function arrowPath() { // 네 꼭짓점을 둥글린, 꼬리 없는 화살표
        const pts = [[2.2, 1.6], [18.3, 15.1], [8.3, 15.1], [2.2, 22.1]], r = [1.25, 1.25, 1.1, 1.25], p = new Path2D();
        p.moveTo(2.2, 12);
        pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; p.arcTo(a[0], a[1], b[0], b[1], r[i]); });
        p.closePath();
        return p;
    }
    // 손: 손가락 네 개의 윗끝 높이(tops)만 바꿔 가리키기 · 펴기 · 쥐기를 함께 그린다
    function handPath(tops, thumb) {
        const xs = [8.2, 11.6, 14.8, 18], ws = [3.4, 3.2, 3.2, 3], p = new Path2D();
        p.moveTo(8.2, 13.2);
        xs.forEach((x, i) => { const r = ws[i] / 2; p.lineTo(x, tops[i] + r); p.arc(x + r, tops[i] + r, r, Math.PI, 0); if (i < 3) p.lineTo(x + ws[i], Math.max(tops[i], tops[i + 1]) + 1.6); });
        p.lineTo(21, 15.6); p.bezierCurveTo(21, 19.6, 18.6, 22, 14.9, 22); p.bezierCurveTo(11.6, 22, 10, 20.9, 8.4, 18.6);
        if (thumb) { p.lineTo(4.6, 13.6); p.bezierCurveTo(3.4, 11.9, 5.4, 10.2, 6.9, 11.6); } else { p.lineTo(6.6, 16.2); p.bezierCurveTo(5.4, 14.2, 6.6, 12.4, 8.2, 12.6); }
        p.closePath();
        return p;
    }
    const hand = (tops, thumb, lines) => g => { g.solid(handPath(tops, thumb)); g.line(P(lines), .9); };
    // 두 방향 화살표 (크기 조절) — 가운데에서 deg만큼 돌림
    const twoWay = (deg, bar) => g => g.turn(deg, 12, 12, () => g.wire(P('M9 12H2.6M5.4 9L2.4 12L5.4 15M15 12H21.4M18.6 9L21.6 12L18.6 15' + (bar ? 'M12 5.5V18.5' : '')), 1.9));
    const ring = (g, x, y, r, w) => { const p = new Path2D(); p.arc(x, y, r, -2.5, 1.9); g.plain(p, w, g.blue); }; // 진행 중 — 열린 고리
    const MODERN = {
        default: { hot: [2, 2], draw: g => g.solid(arrowPath()) },
        pointer: { hot: [10, 2], draw: hand([2.2, 7.5, 8.3, 9.5], true, 'M14.8 10.6V13.4M18 11.6V13.8') },
        grab: { hot: [13, 12], draw: hand([3.6, 2.2, 3, 5], true, 'M11.6 6V11.4M14.8 5.4V11.4M18 7V11.8') },
        grabbing: { hot: [13, 14], draw: hand([9, 8.2, 8.6, 9.6], false, 'M11.6 11V13.8M14.8 10.8V13.8M18 11.6V14') },
        text: { hot: [12, 12], draw: g => g.wire(P('M8.6 3.4C10.6 3.4 12 4.2 12 6V18C12 19.8 10.6 20.6 8.6 20.6M15.4 3.4C13.4 3.4 12 4.2 12 6M12 18C12 19.8 13.4 20.6 15.4 20.6'), 1.5) },
        crosshair: { hot: [12, 12], draw: g => { g.wire(P('M12 1.8V6.2M12 17.8V22.2M1.8 12H6.2M17.8 12H22.2M18.6 12A6.6 6.6 0 1 1 5.4 12A6.6 6.6 0 1 1 18.6 12'), 1.8); g.solid(P('M13.1 12A1.1 1.1 0 1 1 10.9 12A1.1 1.1 0 1 1 13.1 12')); } },
        help: { size: 32, hot: [2, 2], draw: g => { g.solid(arrowPath()); g.wire(P('M20.4 6.6C20.4 1.8 27.8 2 27.8 6.6C27.8 9.4 24.1 9.6 24.1 12.8M24.1 16.8V16.9'), 2.1); } },
        progress: { size: 32, hot: [2, 2], draw: g => { g.solid(arrowPath()); ring(g, 24, 8, 4.8, 2.8); } },
        wait: { hot: [12, 12], draw: g => ring(g, 12, 12, 8, 4.2) },
        'not-allowed': { hot: [12, 12], draw: g => { g.disc(12, 12, 10.6); g.plain(P('M19.6 12A7.6 7.6 0 1 1 4.4 12A7.6 7.6 0 1 1 19.6 12M6.8 6.8L17.2 17.2'), 2.7, g.red); } },
        move: { hot: [12, 12], draw: g => { twoWay(0)(g); twoWay(90)(g); } },
        'ew-resize': { hot: [12, 12], draw: twoWay(0) }, 'ns-resize': { hot: [12, 12], draw: twoWay(90) },
        'nwse-resize': { hot: [12, 12], draw: twoWay(45) }, 'nesw-resize': { hot: [12, 12], draw: twoWay(-45) },
        'col-resize': { hot: [12, 12], draw: twoWay(0, true) }, 'row-resize': { hot: [12, 12], draw: twoWay(90, true) }
    };
    MODERN.cell = MODERN.crosshair;
    // 라이트는 검정에 흰 테두리, 다크는 흰색에 검정 테두리
    const MODERN_COLORS = {
        light: { fill: '#1b1b1b', edge: '#ffffff', blue: '#0a63c9', red: '#e5484d' },
        dark: { fill: '#f5f5f5', edge: '#17181b', blue: '#4cc2ff', red: '#ff6b6b' }
    };
    function renderModern(kind, mode, scale) {
        const m = MODERN[kind], c = MODERN_COLORS[mode], cv = document.createElement('canvas');
        cv.width = cv.height = (m.size || 24) * scale;
        const ctx = cv.getContext('2d');
        ctx.scale(scale, scale); ctx.lineJoin = ctx.lineCap = 'round';
        const stroke = (p, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke(p); };
        const fill = (p, color) => { ctx.fillStyle = color; ctx.fill(p); };
        m.draw({
            blue: c.blue, red: c.red,
            solid: p => { stroke(p, EDGE * 2, c.edge); fill(p, c.fill); },
            wire: (p, w) => { stroke(p, w + EDGE * 2, c.edge); stroke(p, w, c.fill); },
            line: (p, w) => stroke(p, w, c.edge),
            plain: (p, w, color) => stroke(p, w, color),
            disc: (x, y, r) => { const p = new Path2D(); p.arc(x, y, r, 0, Math.PI * 2); fill(p, c.edge); },
            turn: (deg, x, y, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(deg * Math.PI / 180); ctx.translate(-x, -y); fn(); ctx.restore(); }
        });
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
    window.HemiCursor = { prepare: () => {
        const changed = [draw('light'), draw('dark'), !neonKey && draw('neon', window.getThemeColor ? window.getThemeColor() : '#00ffff')];
        if (changed.some(Boolean)) { write(); patchSheets(); }
    } };
})();
