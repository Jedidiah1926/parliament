// ===== Hemicycle — 테마 색 커서 모듈 =====
//  - 네온(네온 바탕 모드 테마 포함): 픽셀아트 커서(기본·손가락·텍스트·로딩)를 현재 강조색(--tno-neon)으로
//  - 라이트 · 다크: 모서리가 둥근 화살표 · 손가락. 라이트는 검정에 흰 테두리, 다크는 흰색에 검정 테두리.
//    글자 칸 · 기다림 · 끌기 등 나머지는 시스템 커서 그대로
// theme.js / thememode.js 다음에 head에서 로드한다.
// 테마 색이나 모드가 바뀌면 theme.js가 쏘는 'hemi-theme-color' 이벤트를 받아 다시 그린다.
// 각 페이지 CSS에 이미 적힌 cursor: pointer / text / wait / default 규칙도 찾아서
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
    const FALLBACK = { default: 'default', pointer: 'pointer', text: 'text', wait: 'wait' };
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

    // ---- 라이트 · 다크 커서 (24칸 그림) ----
    // 화살표: 세모에서 아래쪽을 파낸 네 꼭짓점을 둥글게
    function arrowPath() {
        const pts = [[2.2, 1.6], [18.3, 15.1], [8.3, 15.1], [2.2, 22.1]], r = [1.25, 1.25, 1.1, 1.25], p = new Path2D();
        p.moveTo(2.2, 12);
        pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; p.arcTo(a[0], a[1], b[0], b[1], r[i]); });
        p.closePath();
        return p;
    }
    // 손가락: 편 검지 · 접은 세 손가락 · 엄지
    function handPath() {
        const p = new Path2D(), PI = Math.PI;
        p.moveTo(8.2, 13.2); p.lineTo(8.2, 3.9); p.arc(9.9, 3.9, 1.7, PI, 0); p.lineTo(11.6, 8.9);
        p.arc(13.2, 9.1, 1.6, PI, 0); p.arc(16.4, 9.9, 1.6, PI * 1.02, 0); p.arc(19.5, 11, 1.5, PI * 1.05, 0);
        p.lineTo(21, 15.6); p.bezierCurveTo(21, 19.6, 18.6, 22, 14.9, 22); p.bezierCurveTo(11.6, 22, 10, 20.9, 8.4, 18.6);
        p.lineTo(4.6, 13.6); p.bezierCurveTo(3.4, 11.9, 5.4, 10.2, 6.9, 11.6); p.closePath();
        return p;
    }
    const MODERN = { default: { path: arrowPath, hot: [2, 2] }, pointer: { path: handPath, hot: [10, 2], lines: 'M14.8 10.6V13.4M18 11.6V13.8' } };
    const MODERN_COLORS = { light: ['#1b1b1b', '#ffffff'], dark: ['#f5f5f5', '#17181b'] }; // [속, 테두리]
    function renderModern(kind, mode, scale) {
        const m = MODERN[kind], [fill, line] = MODERN_COLORS[mode], cv = document.createElement('canvas');
        cv.width = cv.height = 24 * scale;
        const ctx = cv.getContext('2d'), path = m.path();
        ctx.scale(scale, scale); ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = line; ctx.lineWidth = 2.4; ctx.stroke(path);
        ctx.fillStyle = fill; ctx.fill(path);
        if (m.lines) { ctx.lineWidth = .9; ctx.stroke(new Path2D(m.lines)); }
        return { url: cv.toDataURL('image/png'), hx: m.hot[0], hy: m.hot[1] };
    }
    let modernText = '';
    function modernVars() {
        if (!modernText) modernText = Object.keys(MODERN_COLORS).map(mode => `:where(html[data-theme-family="modern"]${mode === 'dark' ? '[data-theme-mode="dark"]' : ''}) { ${Object.keys(MODERN).map(k => `--hemi-cursor-${k}: ${cursorText(k, renderModern(k, mode, 1), renderModern(k, mode, 2))};`).join(' ')} }`).join('\n');
        return modernText;
    }

    let supportsImageSet = null;
    const cursorValue = (kind, accent) => cursorText(kind, render(SHAPES[kind], accent, 2), render(SHAPES[kind], accent, 4));
    function cursorText(kind, one, two) {
        const tail = ` ${one.hx} ${one.hy}, ${FALLBACK[kind]}`;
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
    const baseRule = k => (k === 'default' ? 'html, body, :where(label, button:disabled, select:disabled, input:disabled, option)' : BASE[k].join(', ')) + ` { cursor: var(--hemi-cursor-${k}, ${FALLBACK[k]}); }`;
    // 태그에 바로 적힌 cursor: pointer
    const INLINE = '\n[style*="cursor:pointer"], [style*="cursor: pointer"] { cursor: var(--hemi-cursor-pointer, pointer) !important; }';
    let styleEl = null;

    // ---- 2) 기존 CSS의 cursor 키워드 규칙을 변수로 교체 ----
    // cursor: pointer → cursor: var(--hemi-cursor-pointer, pointer). 변수가 없는 테마(라이트 · 다크의 text · wait)에서는 저절로 원래 커서가 된다.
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
                if (!Object.hasOwn(SHAPES, kw)) return;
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

    let lastKey = '';
    // color가 없으면(라이트 · 다크) 네온 커서는 아직 그리지 않는다 — 그려 둔 것은 그대로 둔다
    function draw(color, force) {
        const accent = color ? toRgb(color) : null;
        const key = accent ? accent.join(',') : lastKey || 'modern';
        if (key === lastKey && !force) return;
        if (key !== lastKey) {
            lastKey = key;
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'hemi-cursor-style';
                (document.head || document.documentElement).appendChild(styleEl);
            }
            styleEl.textContent = modernVars() + '\n' + (accent ? `:where(html${NEON}) { ${Object.keys(SHAPES).map(k => `--hemi-cursor-${k}: ${cursorValue(k, accent)};`).join(' ')} }\n` : '') + Object.keys(BASE).map(baseRule).join('\n') + INLINE;
        }
        patchSheets();
    }
    function apply(force) { draw(isNeon() ? currentAccent() : null, force); }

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
    // 라이트 · 다크일 때 네온 커서를 미리 준비 — 설정 창을 열 때 (js/theme-show.js)
    window.HemiCursor = { prepare: () => { if (!lastKey || lastKey === 'modern') draw(window.getThemeColor ? window.getThemeColor() : '#00ffff'); } };
})();
