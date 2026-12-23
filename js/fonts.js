// ===== 폰트 설정 — 직접 넣은 폰트 · 창작마당 폰트 · PC에 깔린 폰트로 화면 글꼴을 바꾼다 (설정 › 폰트) =====
// 라이트 · 다크와 네온의 글꼴을 따로 고른다. 저장: localStorage hemiFont = { modern: 폰트 | null, neon: 폰트 | null }
//   폰트 = { id, source: 'builtin'(게임에 든 것) | 'local'(모드 폴더) | 'workshop' | 'system'(PC), title, adjust(글자 크기 %), faces: [{ url | local, weight, style }] }
// - 게임에 든 폰트는 어느 테마 · 어느 언어에서나 고를 수 있다. null = 그 테마 · 언어의 기본 폰트
// - 라이트 · 다크: --m-font 맨 앞에 끼운다. 이 폰트에 없는 글자는 Pretendard로 나온다
// - 네온: 화면 곳곳이 'NeoDunggeunmo' 이름을 직접 쓰므로 같은 이름의 @font-face를 하나 더 넣는다. 없는 글자는 네오둥근모로 나온다
// 이 파일은 <head>에서 css/modern.css 뒤, fonts/hemi-icons/style.css 앞에 둔다 — 아이콘은 언제나 우리 것이 먼저
(function () {
    'use strict';
    const KEY = 'hemiFont', USER = 'Hemicycle User Font';
    const BASE = '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; // css/modern.css --m-font와 같게
    const FAMILIES = ['modern', 'neon'];
    const desktop = () => { try { return window.hemicycleDesktop || (window.parent !== window && window.parent.hemicycleDesktop) || null; } catch (e) { return null; } };
    let mods = (desktop() && desktop().modFonts) || [];

    // 게임에 든 폰트 — 이름은 설정 화면이 번역해서 보인다 (settings.font.name.*)
    const BUILTIN = {
        'builtin:pretendard': { faces: [['fonts/pretendard/PretendardVariable.woff2', '45 920']] },
        // 나눔스퀘어 네오는 Pretendard보다 글자가 10%쯤 넓고 굵은 글씨가 가늘다 — 크기를 92%로 맞추고 700부터는 한 단계 굵은 파일로
        'builtin:nanumneo': { adjust: 92, faces: [['bRg', '1 550'], ['cBd', '551 650'], ['dEb', '651 750'], ['eHv', '751 1000']].map(([w, r]) => [`fonts/nanumsquareneo/NanumSquareNeoTTF-${w}.woff2`, r]) },
        // 프리젠테이션은 글자가 좁아 작아 보인다 — 조금 키운다. 굵기는 Regular 하나 (굵은 글자는 브라우저가 두껍게 그림)
        'builtin:freesentation': { adjust: 106, faces: [['fonts/freesentation/Freesentation-4Regular.woff2', '400']] },
        'builtin:neodgm': { faces: [['fonts/neodgm/neodgm.woff2', '400']] },
        'builtin:maruminya': { faces: [['fonts/maruminya/x12y12pxMaruMinyaHangul.woff2', '400']] },
    };
    const builtin = (id, adjust) => ({ id, source: 'builtin', title: '', author: '', adjust: clampAdjust(adjust || BUILTIN[id].adjust), faces: BUILTIN[id].faces.map(([url, weight]) => ({ url, weight, style: 'normal' })) });
    // 네온의 기본 폰트는 언어를 따른다 (일본어는 마루미냐 — js/lang.js)
    const defaultId = family => (family === 'modern' ? 'builtin:pretendard' : document.documentElement.getAttribute('data-neon-font') === 'maruminya' ? 'builtin:maruminya' : 'builtin:neodgm');

    const okWeight = w => (/^\d{1,4}( \d{1,4})?$/.test(String(w)) ? String(w) : '400');
    const cssText = s => String(s).replace(/["\\\n\r<>]/g, '');
    const clampAdjust = n => Math.max(50, Math.min(200, Math.round(Number(n) || 100)));
    function clean(f) {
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
    function resolve(f) {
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
    function css(sel) {
        let out = '';
        if (sel.modern) out += sel.modern.faces.map(x => rule(USER, x, x.weight, x.style, sel.modern.adjust)).join('\n')
            + `\nhtml[data-theme-family="modern"][data-theme-mode] { --m-font: 'Hemicycle Icons', '${USER}', ${BASE}; }\n`;
        if (sel.neon) out += rule('NeoDunggeunmo', regular(sel.neon), 'normal', 'normal', sel.neon.adjust) + '\n';
        return out;
    }

    // <style> 자리 — 이 스크립트가 있는 곳 (아이콘 글꼴 앞)
    const style = document.createElement('style');
    style.id = 'hemiUserFont';
    if (document.currentScript) document.currentScript.after(style); else document.head.appendChild(style);
    let applied = '';
    function apply() {
        const sel = read();
        FAMILIES.forEach(k => { sel[k] = resolve(sel[k]); });
        const text = css(sel);
        if (text === applied) return;
        applied = text;
        style.textContent = text;
        // 캔버스(반원 · 그래프)는 글꼴을 기다려 주지 않으므로, 다 읽은 뒤 한 번 다시 그리게 알린다 (js/main.js)
        const neon = document.documentElement.getAttribute('data-theme-family') === 'tno';
        const fam = neon ? 'NeoDunggeunmo' : sel.modern ? USER : 'Pretendard Variable';
        if (!document.fonts || !document.fonts.load) return;
        Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 16px "${fam}"`, '가A1'))).catch(() => {})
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
        KEY, get: family => resolve(read()[family]), set, apply, css: f => { const c = clean(f); return c ? c.faces.map(x => rule('Hemi Preview ' + cssText(c.id).replace(/'/g, ''), x, x.weight, x.style, 100)).join('\n') : ''; },
        previewFamily: f => `'Hemi Preview ${cssText(f.id).replace(/'/g, '')}'`,
        list: () => mods.map(clean).filter(Boolean),
        // 그 테마의 글꼴을 다 읽었는지 — 테마를 바꾸기 전에 기다린다 (js/settings-page.js)
        ready: family => (document.fonts && document.fonts.load ? Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 16px "${family === 'neon' ? 'NeoDunggeunmo' : resolve(read().modern) ? USER : 'Pretendard Variable'}"`, '가A1'))).catch(() => {}) : Promise.resolve()),
        builtins: () => Object.keys(BUILTIN).map(id => builtin(id)), defaultId,
        setList: list => { mods = Array.isArray(list) ? list : []; apply(); },
    };
    apply();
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
