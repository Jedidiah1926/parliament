// ===== 폰트 설정 — 직접 넣은 폰트 · 창작마당 폰트 · PC에 깔린 폰트로 화면 글꼴을 바꾼다 (설정 › 폰트) =====
// 라이트 · 다크와 네온의 글꼴을 따로 고른다. 저장: localStorage hemiFont = { modern: 폰트 | null, neon: 폰트 | null }
//   폰트 = { id, source: 'builtin'(게임에 든 것) | 'local'(모드 폴더) | 'workshop' | 'system'(PC), title, adjust(글자 크기 %), faces: [{ url | local, weight, style }] }
// - 게임에 든 폰트는 어느 테마 · 어느 언어에서나 고를 수 있다. null = 그 테마 · 언어의 기본 폰트,
//   { id: 'default', adjust } = 기본 폰트에 글자 크기만 바꾼 것 (언어를 바꾸면 기본 폰트와 함께 따라간다)
// - 라이트 · 다크: --m-font 맨 앞에 끼운다. 이 폰트에 없는 글자는 Pretendard로 나온다
// - 네온: 화면 곳곳이 'NeoDunggeunmo' 이름을 직접 쓰므로 같은 이름의 @font-face를 하나 더 넣는다. 없는 글자는 네오둥근모로 나온다
// - 아이콘 글자는 언제나 우리 것(fonts/hemi-icons)이 먼저. 폰트마다 다른 글자 높이에 맞춘 파일을 여기서 고른다
// 이 파일은 <head>에서 css/modern.css 뒤, fonts/hemi-icons/style.css 앞에 둔다
(function () {
    'use strict';
    const KEY = 'hemiFont', USER = 'Hemicycle User Font';
    const BASE = '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; // css/modern.css --m-font와 같게
    const FAMILIES = ['modern', 'neon'];
    const ICON_CHARS = { modern: 'U+21A9, U+21B6, U+21B7, U+21BA, U+21BB, U+21C4, U+21E9, U+2302, U+2316, U+23E9, U+23F3, U+23F8, U+2691, U+2694, U+2696, U+2699, U+26A0, U+26B1, U+26D4, U+26D9, U+26F6, U+2702, U+270A, U+270B, U+270D, U+270E, U+270F, U+2713, U+2714, U+2715, U+2716, U+2717, U+2718, U+2726, U+2795, U+2796, U+27F2, U+29C9, U+2B06, U+2B07, U+1F195, U+1F305, U+1F30B, U+1F310, U+1F396, U+1F39A, U+1F3A8, U+1F3AC, U+1F3AF, U+1F3C1, U+1F3C6, U+1F3D7, U+1F3DB, U+1F3E6, U+1F3ED, U+1F3F3, U+1F441, U+1F451, U+1F464, U+1F4A5, U+1F4B8, U+1F4B9, U+1F4BC, U+1F4BE, U+1F4C1, U+1F4C2, U+1F4C5, U+1F4C8, U+1F4C9, U+1F4CA, U+1F4CB, U+1F4DC, U+1F4DD, U+1F4E6, U+1F4F7, U+1F4F8, U+1F501, U+1F504, U+1F50D, U+1F510, U+1F512, U+1F513, U+1F517, U+1F528, U+1F52C, U+1F54A, U+1F552, U+1F58C, U+1F5A5, U+1F5B1, U+1F5BC, U+1F5D1, U+1F5F3, U+1F5FA, U+1F680, U+1F6A7, U+1F6AA, U+1F6D1, U+1F6E1, U+1F6E2, U+1F91D, U+1F9C5, U+1F9E9, U+1F9EA, U+1FA79, U+1FA91, U+1FA96', neon: 'U+2030, U+2039, U+203A, U+203B, U+2161, U+2190, U+2191, U+2192, U+2193, U+2194, U+2197, U+21A9, U+21B3, U+21B6, U+21B7, U+21BA, U+21BB, U+21C4, U+21E9, U+2212, U+221E, U+2260, U+2261, U+2264, U+2265, U+2298, U+22A1, U+22EE, U+2302, U+2316, U+23CE, U+23E9, U+23F3, U+23F8, U+2442, U+2605, U+2606, U+262D, U+2665, U+2666, U+2691, U+2692, U+2694, U+2696, U+2699, U+26A0, U+26B1, U+26D4, U+26D9, U+26F6, U+2702, U+270A, U+270B, U+270D, U+270E, U+270F, U+2713, U+2714, U+2715, U+2716, U+2717, U+2718, U+2726, U+2795, U+2796, U+27F2, U+2921, U+29C9, U+2B06, U+2B07, U+1F195, U+1F305, U+1F30B, U+1F310, U+1F396, U+1F39A, U+1F3A8, U+1F3AC, U+1F3AF, U+1F3C1, U+1F3C6, U+1F3D7, U+1F3DB, U+1F3E6, U+1F3ED, U+1F3F3, U+1F441, U+1F451, U+1F464, U+1F4A5, U+1F4B8, U+1F4B9, U+1F4BC, U+1F4BE, U+1F4C1, U+1F4C2, U+1F4C5, U+1F4C8, U+1F4C9, U+1F4CA, U+1F4CB, U+1F4DC, U+1F4DD, U+1F4E6, U+1F4F7, U+1F4F8, U+1F501, U+1F504, U+1F50D, U+1F510, U+1F512, U+1F513, U+1F517, U+1F528, U+1F52C, U+1F54A, U+1F552, U+1F58C, U+1F5A5, U+1F5B1, U+1F5BC, U+1F5D1, U+1F5F3, U+1F5FA, U+1F680, U+1F6A7, U+1F6AA, U+1F6D1, U+1F6E1, U+1F6E2, U+1F91D, U+1F9C5, U+1F9E9, U+1F9EA, U+1FA79, U+1FA91, U+1FA96' }; // tools/build-icons.py가 채운다
    // 아이콘 글꼴(fonts/hemi-icons)의 높이 — 기준선에서 줄 상자 가운데까지의 거리(em)가 폰트마다 달라, 그만큼 올리거나 내린 파일을 골라 쓴다 (1/16em 단위)
    const ICONS = { modern: { family: 'Hemicycle Icons', file: 'HemiIcons', weight: '1 1000', mid: 0.3555, min: -2, max: 2 }, neon: { family: 'NeoDunggeunmo', file: 'HemiIconsPixel', weight: 'normal', mid: 0.25, min: 0, max: 4 } };
    const MID_KEY = 'hemiFontMid'; // 게임에 없는 폰트는 처음 쓸 때 재서 적어 둔다 { 폰트 id: em }
    const desktop = () => { try { return window.hemicycleDesktop || (window.parent !== window && window.parent.hemicycleDesktop) || null; } catch (e) { return null; } };
    let mods = (desktop() && desktop().modFonts) || [];

    // 게임에 든 폰트 — 이름은 설정 화면이 번역해서 보인다 (settings.font.name.*)
    const BUILTIN = {
        'builtin:pretendard': { mid: 0.3555, faces: [['fonts/pretendard/PretendardVariable.woff2', '45 920']] },
        // 나눔스퀘어 네오는 Pretendard보다 글자가 10%쯤 넓고 굵은 글씨가 가늘다 — 크기를 92%로 맞추고 700부터는 한 단계 굵은 파일로
        'builtin:nanumneo': { mid: 0.2975, adjust: 92, faces: [['bRg', '1 550'], ['cBd', '551 650'], ['dEb', '651 750'], ['eHv', '751 1000']].map(([w, r]) => [`fonts/nanumsquareneo/NanumSquareNeoTTF-${w}.woff2`, r]) },
        // 프리젠테이션은 글자가 좁아 작아 보인다 — 조금 키운다. 굵기는 Regular 하나 (굵은 글자는 브라우저가 두껍게 그림)
        'builtin:freesentation': { mid: 0.3535, adjust: 106, faces: [['fonts/freesentation/Freesentation-4Regular.woff2', '400']] },
        'builtin:neodgm': { mid: 0.25, faces: [['fonts/neodgm/neodgm.woff2', '400']] },
        'builtin:maruminya': { mid: 0.5, faces: [['fonts/maruminya/x12y12pxMaruMinyaHangul.woff2', '400']] },
    };
    const builtin = (id, adjust) => ({ id, source: 'builtin', title: '', author: '', adjust: clampAdjust(adjust || BUILTIN[id].adjust), faces: BUILTIN[id].faces.map(([url, weight]) => ({ url, weight, style: 'normal' })) });
    // 네온의 기본 폰트는 언어를 따른다 (일본어는 마루미냐 — js/lang.js)
    const defaultId = family => (family === 'modern' ? 'builtin:pretendard' : document.documentElement.getAttribute('data-neon-font') === 'maruminya' ? 'builtin:maruminya' : 'builtin:neodgm');

    const okWeight = w => (/^\d{1,4}( \d{1,4})?$/.test(String(w)) ? String(w) : '400');
    const cssText = s => String(s).replace(/["\\\n\r<>]/g, '');
    const clampAdjust = n => Math.max(50, Math.min(200, Math.round(Number(n) || 100)));
    function clean(f) {
        if (f && f.id === 'default') return { id: 'default', source: 'builtin', title: '', author: '', adjust: clampAdjust(f.adjust), faces: [] };
        if (f && Object.hasOwn(BUILTIN, f.id)) return builtin(f.id, f.adjust);
        if (!f || typeof f !== 'object' || !f.id || !Array.isArray(f.faces)) return null;
        const faces = f.faces.slice(0, 24).map(x => {
            const face = { weight: okWeight(x && x.weight), style: x && x.style === 'italic' ? 'italic' : 'normal' };
            if (x && typeof x.url === 'string' && /^file:\/\/\/[^"\\\s]+$/.test(x.url)) face.url = x.url;
            else if (x && typeof x.local === 'string' && x.local) face.local = cssText(x.local).slice(0, 120);
            else return null;
            return face;
        }).filter(Boolean);
        return faces.length ? { id: String(f.id), source: String(f.source || ''), title: String(f.title || '').slice(0, 80), author: String(f.author || ''), adjust: clampAdjust(f.adjust), faces } : null;
    }
    function read() {
        let raw = {};
        try { raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { raw = {}; }
        return Object.fromEntries(FAMILIES.map(k => [k, clean(raw[k])]));
    }
    // 폴더의 폰트는 지금 있는 파일로 (주소가 바뀌었을 수 있음). 지웠거나 구독을 끊었으면 기본 폰트로 보인다
    function resolve(f, family) {
        if (f && f.id === 'default') return f.adjust === 100 ? null : builtin(defaultId(family), f.adjust);
        if (!f || f.source === 'system' || f.source === 'builtin') return f;
        const now = mods.find(m => m.id === f.id);
        return now ? { ...clean(now), adjust: f.adjust } : null;
    }
    const src = face => (face.url ? `url("${face.url}")` : `local("${face.local}")`);
    const rule = (family, face, weight, style, adjust) => `@font-face { font-family: '${family}'; font-weight: ${weight}; font-style: ${style}; font-display: block; ${adjust !== 100 ? `size-adjust: ${adjust}%; ` : ''}src: ${src(face)}; }`;
    // 보통 굵기에 가장 가까운 파일 — 네온은 이 하나만 쓴다 (굵은 글자는 브라우저가 두껍게 그림)
    const regular = f => f.faces.slice().sort((a, b) => score(a) - score(b))[0];
    function score(face) {
        const [lo, hi] = (face.weight + ' ' + face.weight).split(' ').map(Number);
        const top = face.weight.includes(' ') ? hi : lo;
        return (face.style === 'italic' ? 1000 : 0) + (lo <= 400 && top >= 400 ? 0 : Math.min(Math.abs(lo - 400), Math.abs(top - 400)));
    }
    const mids = (() => { try { return JSON.parse(localStorage.getItem(MID_KEY) || '{}') || {}; } catch (e) { return {}; } })();
    function iconRule(k, f) {
        const o = ICONS[k], id = f ? f.id : defaultId(k), mid = Object.hasOwn(BUILTIN, id) ? BUILTIN[id].mid : Number(mids[id]) || o.mid;
        const up = Math.max(o.min, Math.min(o.max, Math.round((mid * (f ? f.adjust : 100) / 100 - o.mid) * 16)));
        return `@font-face { font-family: '${o.family}'; font-weight: ${o.weight}; font-style: normal; font-display: block; src: url("fonts/hemi-icons/${o.file}${up || ''}.woff2") format('woff2'); unicode-range: ${ICON_CHARS[k]}; }\n`;
    }
    // 게임에 없는 폰트의 높이 재기 — 읽어 온 뒤 한 번
    function measureMid(k, f) {
        const g = document.createElement('canvas').getContext('2d'); g.font = `100px "${k === 'neon' ? 'NeoDunggeunmo' : USER}"`;
        const m = g.measureText('가'), mid = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 / f.adjust;
        if (!Number.isFinite(mid) || Math.abs((Number(mids[f.id]) || 0) - mid) < 0.005) return;
        mids[f.id] = Math.round(mid * 1000) / 1000;
        try { localStorage.setItem(MID_KEY, JSON.stringify(mids)); } catch (e) { /* 저장 불가 */ }
        apply();
    }
    function css(sel) {
        let out = '';
        if (sel.modern) out += iconRule('modern', sel.modern) + sel.modern.faces.map(x => rule(USER, x, x.weight, x.style, sel.modern.adjust)).join('\n')
            + `\nhtml[data-theme-family="modern"][data-theme-mode] { --m-font: 'Hemicycle Icons', '${USER}', ${BASE}; }\n`;
        if (sel.neon) out += rule('NeoDunggeunmo', regular(sel.neon), 'normal', 'normal', sel.neon.adjust) + '\n';
        return out + iconRule('neon', sel.neon); // 같은 이름은 뒤에 적은 것이 먼저 쓰인다 — 아이콘이 맨 뒤
    }

    // <style> 자리 — 이 스크립트가 있는 곳 (아이콘 글꼴 앞)
    const style = document.createElement('style');
    style.id = 'hemiUserFont';
    if (document.currentScript) document.currentScript.after(style); else document.head.appendChild(style);
    let applied = '';
    function apply() {
        const sel = read();
        FAMILIES.forEach(k => { sel[k] = resolve(sel[k], k); });
        const text = css(sel);
        if (text === applied) return;
        applied = text;
        style.textContent = text;
        // 캔버스(반원 · 그래프)는 글꼴을 기다려 주지 않으므로, 다 읽은 뒤 한 번 다시 그리게 알린다 (js/main.js)
        const neon = document.documentElement.getAttribute('data-theme-family') === 'tno';
        const fam = neon ? 'NeoDunggeunmo' : sel.modern ? USER : 'Pretendard Variable';
        if (!document.fonts || !document.fonts.load) return;
        Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 16px "${fam}"`, '가A1'))).catch(() => {})
            .then(() => { const k = neon ? 'neon' : 'modern'; if (applied === text && sel[k] && !Object.hasOwn(BUILTIN, sel[k].id)) measureMid(k, sel[k]); })
            .then(() => { if (applied === text && document.readyState !== 'loading') window.dispatchEvent(new Event('hemi-font-changed')); });
    }
    function set(family, font) {
        if (!FAMILIES.includes(family)) return false;
        const sel = read();
        sel[family] = font ? clean(font) : null;
        try { localStorage.setItem(KEY, JSON.stringify(sel)); } catch (e) { return false; }
        apply();
        return true;
    }
    window.HemiFont = {
        KEY, get: family => resolve(read()[family], family), set, apply, css: f => { const c = clean(f); return c ? c.faces.map(x => rule('Hemi Preview ' + cssText(c.id).replace(/'/g, ''), x, x.weight, x.style, 100)).join('\n') : ''; },
        previewFamily: f => `'Hemi Preview ${cssText(f.id).replace(/'/g, '')}'`,
        list: () => mods.map(clean).filter(Boolean),
        // 그 테마의 글꼴을 다 읽었는지 — 테마를 바꾸기 전에 기다린다 (js/settings-page.js)
        ready: family => (document.fonts && document.fonts.load ? Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 16px "${family === 'neon' ? 'NeoDunggeunmo' : resolve(read().modern, 'modern') ? USER : 'Pretendard Variable'}"`, '가A1'))).catch(() => {}) : Promise.resolve()),
        builtins: () => Object.keys(BUILTIN).map(id => builtin(id)), defaultId,
        setList: list => { mods = Array.isArray(list) ? list : []; apply(); },
    };
    apply();
    // 언어가 네온 기본 폰트를 바꾸면(js/lang.js) 아이콘 높이도
    new MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['data-neon-font'] });
    // 설정 창에서 바꾸면 뒤의 화면도 바로 — 방금 넣은 폰트는 목록부터 새로 읽는다
    window.addEventListener('storage', async e => {
        if (e.key !== KEY && e.key !== null) return;
        const api = desktop(), sel = read();
        if (api && api.listFonts && FAMILIES.some(k => sel[k] && !['system', 'builtin'].includes(sel[k].source) && !mods.some(m => m.id === sel[k].id))) {
            try { mods = await api.listFonts(); } catch (err) { /* 그대로 */ }
        }
        apply();
    });
})();
