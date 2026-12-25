// 설정 화면에서 창 표시 방식(창 모드 · 전체 화면 · 테두리 없는 전체 화면)을 바꿀 수 있게
// 페이지에 꼭 필요한 기능만 내어 준다. (앱 안에서만 존재 — 웹 버전에서는 window.hemicycleDesktop이 없음)
const { contextBridge, ipcRenderer } = require('electron');

// 모드 폴더 · Steam 창작마당에서 찾은 모드 — 언어 엔진(lang.js) · 테마(thememode.js)가 페이지 시작 때 바로 읽는다
let modList = { languages: [], themes: [], presets: [], presetLangs: [], scripts: [], fonts: [] };
try { modList = ipcRenderer.sendSync('mods:list') || modList; } catch (e) { /* 모드 없이 계속 */ }
let steamBuild = false;
try { steamBuild = !!ipcRenderer.sendSync('app:is-steam'); } catch (e) { /* 아님 */ }

contextBridge.exposeInMainWorld('hemicycleDesktop', {
    isSteamBuild: steamBuild, // Steam 판 — 정식 출시(js/official.js) 뒤에도 플레이를 막지 않음
    modLanguagePacks: modList.languages || [],
    modThemes: modList.themes || [],
    modPresets: modList.presets || [],       // 목록(제목 · 설명 등)만 — 상태는 loadModPreset(key)로
    modPresetLangs: modList.presetLangs || [], // 다른 프리셋(내장 프리셋 등)에 더하는 언어별 파일 — { target, lang, key, title }
    modScripts: modList.scripts || [],         // 스크립트 모드(이벤트 · 결정 · 변수 JSON) — { source, folder, title, data } (js/scriptmods.js)
    modFonts: modList.fonts || [],             // 폰트 모드 — { id, source, title, author, adjust, faces:[{ url, weight, style }] } (js/fonts.js)
    listFonts: () => ipcRenderer.invoke('fonts:list'),
    importFonts: title => ipcRenderer.invoke('fonts:import', String(title || '')),
    removeFont: id => ipcRenderer.invoke('fonts:remove', String(id || '')),
    getZoom: () => ipcRenderer.invoke('zoom:get'),
    setZoom: level => ipcRenderer.invoke('zoom:set', Number(level) || 0),
    loadModPreset: key => ipcRenderer.invoke('mods:preset', key),
    openModsFolder: () => ipcRenderer.invoke('mods:open-folder'),
    getDisplayMode: () => ipcRenderer.invoke('display-mode:get'),
    setDisplayMode: mode => ipcRenderer.invoke('display-mode:set', mode),
    // 해상도 (창 모드 크기) — { mode, maximized, scale, monitor, current, chosen, options:[{width,height,fits}] }
    getResolution: () => ipcRenderer.invoke('resolution:get'),
    setResolution: (w, h) => ipcRenderer.invoke('resolution:set', w, h),
    onDisplayModeChange: callback => {
        if (typeof callback !== 'function') return;
        ipcRenderer.on('display-mode:changed', (event, mode) => callback(mode));
    },
    // 자동 업데이트 — 상태 { status: idle|checking|none|downloading|downloaded|available|error|off, version, latest, percent, mode: auto|notify|steam|off, autoUpdate }
    getUpdateState: () => ipcRenderer.invoke('update:get'),
    checkForUpdates: () => ipcRenderer.invoke('update:check'),
    installUpdate: () => ipcRenderer.invoke('update:install'),
    setAutoUpdate: on => ipcRenderer.invoke('update:set-auto', !!on),
    openReleases: () => ipcRenderer.invoke('update:open-releases'),
    quitApp: () => ipcRenderer.invoke('update:quit'),
    onUpdateStatus: callback => {
        if (typeof callback !== 'function') return;
        ipcRenderer.on('update:status', (event, st) => callback(st));
    },
    // 메이커 제작물 폴더 (electron/projects.js) — js/maker-store.js가 쓴다
    projects: {
        call: (what, kind, arg) => ipcRenderer.invoke('projects:call', String(what), String(kind), arg),
        openDir: () => ipcRenderer.invoke('projects:open-dir'),
    },
    // 세이브 폴더 (electron/saves.js) — js/desktopsaves.js가 페이지의 세이브 목록을 폴더의 .hemi 파일과 맞춘다
    saves: {
        read: ns => ipcRenderer.sendSync('saves:read', String(ns || '')),
        write: (ns, text) => ipcRenderer.sendSync('saves:write', String(ns || ''), String(text || '[]')),
        writeSlot: (ns, meta, state) => ipcRenderer.sendSync('saves:write-slot', String(ns || ''), String(meta || ''), String(state || '')),
        writeSlotAsync: (ns, meta, state) => ipcRenderer.invoke('saves:write-slot-async', String(ns || ''), String(meta || ''), String(state || '')),
        dir: () => ipcRenderer.sendSync('saves:dir-sync'),
        info: () => ipcRenderer.invoke('saves:info'),
        openDir: () => ipcRenderer.invoke('saves:open-dir'),
        chooseDir: title => ipcRenderer.invoke('saves:choose-dir', String(title || '')),
        resetDir: () => ipcRenderer.invoke('saves:reset-dir'),
    },
});

// ===== 필수 업데이트 — 새 버전이 확인되면 설치할 때까지 모든 화면을 덮어 앱을 쓸 수 없게 한다 (electron/updater.js가 block을 정함) =====
(function updateGate() {
    let box = null, st = null;
    const T = {
        downloading: s => `새 버전 ${s.latest || ''}을(를) 받는 중입니다… ${s.percent || 0}%`,
        downloaded: s => `새 버전 ${s.latest || ''}을(를) 받았습니다. 지금 세이브를 저장하고 다시 시작해 설치합니다…`,
        installing: s => `새 버전 ${s.latest || ''}을(를) 설치하려고 다시 시작합니다…`,
        available: s => `새 버전 ${s.latest || ''}이(가) 나왔습니다. 이 앱은 압축 파일로 실행 중이라 직접 바꿀 수 없으니, 다운로드 페이지에서 새 설치 프로그램(Setup)을 받아 설치해 주세요. 설치 프로그램으로 깔면 다음부터는 자동으로 업데이트됩니다.`,
        error: s => `새 버전 ${s.latest || ''}을(를) 받지 못했습니다 (${s.error || '알 수 없는 오류'}). 인터넷 연결을 확인하고 다시 시도해 주세요.`,
    };
    // 게임의 다른 알림 창(js/dialogs.js)과 같은 모양 — 색 변수는 페이지의 테마 것을 그대로 쓴다
    const M = 'html[data-theme-family="modern"] #hemiUpdateGate';
    const CSS_TEXT = `
#hemiUpdateGate { position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0, 0, 0, .8); }
#hemiUpdateGate .hug-box { box-sizing: border-box; width: 440px; max-width: 100%; padding: 22px; background: #0a0c10; color: #ddd; border: 1px solid var(--tno-neon, #0ff); box-shadow: 0 0 18px color-mix(in srgb, var(--tno-neon, #0ff) 30%, transparent); font-family: 'NeoDunggeunmo', 'VT323', monospace; }
#hemiUpdateGate .hug-title { color: var(--tno-neon, #0ff); font-size: 18px; letter-spacing: 1px; margin-bottom: 6px; }
#hemiUpdateGate .hug-ver { font-size: 13px; color: #8a94a3; margin-bottom: 14px; }
#hemiUpdateGate .hug-msg { font-size: 15px; line-height: 1.6; word-break: keep-all; overflow-wrap: anywhere; }
#hemiUpdateGate .hug-bar { height: 10px; margin-top: 14px; border: 1px solid var(--tno-neon, #0ff); overflow: hidden; }
#hemiUpdateGate .hug-bar > div { height: 100%; width: 0; background: var(--tno-neon, #0ff); transition: width .2s; }
#hemiUpdateGate .hug-btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; } #hemiUpdateGate .hug-btns:empty { display: none; }
#hemiUpdateGate .hug-btns button { flex: 1 1 auto; padding: 9px 14px; cursor: pointer; font: inherit; font-size: 15px; background: transparent; color: #aaa; border: 1px solid #444; }
#hemiUpdateGate .hug-btns button:is(:hover, :focus-visible) { color: #fff; border-color: #777; outline: none; }
#hemiUpdateGate .hug-btns button.on { background: color-mix(in srgb, var(--tno-neon, #0ff) 12%, transparent); color: var(--tno-neon, #0ff); border-color: var(--tno-neon, #0ff); }
#hemiUpdateGate .hug-btns button.on:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--tno-neon, #0ff) 24%, transparent); }
${M} { background: rgba(0, 0, 0, .5); }
${M} .hug-box { background: var(--m-surface, #fff); color: var(--m-text, #18181b); border-color: var(--m-border, #e4e4e7); border-radius: var(--m-radius-lg, 16px); box-shadow: 0 20px 50px rgba(0, 0, 0, .25); font-family: var(--m-font, system-ui, sans-serif); }
${M} .hug-title { color: var(--m-text, #18181b); font-weight: 700; letter-spacing: 0; }
${M} .hug-ver { color: var(--m-text-3, #71717a); } ${M} .hug-msg { font-size: 14px; color: var(--m-text-2, #52525b); }
${M} .hug-bar { height: 8px; border: none; border-radius: 999px; background: var(--m-border, #e4e4e7); } ${M} .hug-bar > div { background: var(--m-accent, #18181b); }
${M} .hug-btns button { border: none; border-radius: var(--m-radius, 10px); font-size: 14px; font-weight: 600; background: var(--m-surface-2, #f4f4f5); color: var(--m-text, #18181b); }
${M} .hug-btns button:is(:hover, :focus-visible) { background: var(--m-surface-3, #e4e4e7); color: var(--m-text, #18181b); }
${M} .hug-btns button.on, ${M} .hug-btns button.on:is(:hover, :focus-visible) { background: var(--m-accent, #18181b); color: var(--m-on-accent, #fff); }
${M} .hug-btns button:focus-visible { box-shadow: var(--m-ring, 0 0 0 2px currentColor); }
`;
    const block = e => { if (st && st.block) { e.stopImmediatePropagation(); if (e.type === 'keydown' && !(e.key === 'F11')) e.preventDefault(); } };
    function render() {
        if (!document.body) return;
        if (!st || !st.block) { if (box) { box.remove(); box = null; } return; }
        if (!box) {
            box = document.createElement('div');
            box.id = 'hemiUpdateGate';
            box.setAttribute('role', 'alertdialog');
            if (!document.getElementById('hemiUpdateGateStyle')) { const css = document.createElement('style'); css.id = 'hemiUpdateGateStyle'; css.textContent = CSS_TEXT; document.head.appendChild(css); }
            box.innerHTML = '<div class="hug-box"><div class="hug-title">업데이트가 필요합니다</div><div class="hug-ver" data-g="ver"></div><div class="hug-msg" data-g="msg"></div><div class="hug-bar" data-g="bar"><div data-g="fill"></div></div><div class="hug-btns" data-g="btns"></div></div>';
            document.body.appendChild(box);
        }
        const api = window.hemicycleDesktop;
        box.querySelector('[data-g="ver"]').textContent = `지금 버전 ${st.version} → 새 버전 ${st.latest || '?'}`;
        box.querySelector('[data-g="msg"]').textContent = (T[st.status] || T.downloading)(st);
        box.querySelector('[data-g="bar"]').style.display = ['downloading', 'downloaded', 'installing'].includes(st.status) ? '' : 'none';
        box.querySelector('[data-g="fill"]').style.width = (st.status === 'downloading' ? st.percent || 0 : 100) + '%';
        const btns = box.querySelector('[data-g="btns"]');
        btns.innerHTML = '';
        const btn = (label, fn, primary) => {
            const b = document.createElement('button');
            b.type = 'button'; b.textContent = label;
            if (primary) b.className = 'on';
            b.addEventListener('click', e => { e.stopPropagation(); fn(); });
            btns.appendChild(b);
        };
        if (st.status === 'available') { btn('다운로드 페이지 열기', () => ipcRenderer.invoke('update:open-releases'), true); btn('종료', () => ipcRenderer.invoke('update:quit')); }
        else if (st.status === 'error') { btn('다시 시도', () => ipcRenderer.invoke('update:check'), true); btn('다운로드 페이지', () => ipcRenderer.invoke('update:open-releases')); btn('종료', () => ipcRenderer.invoke('update:quit')); }
        void api;
    }
    ipcRenderer.on('update:status', (event, s) => { st = s; render(); });
    ['keydown', 'keyup', 'keypress', 'wheel'].forEach(t => window.addEventListener(t, block, true));
    window.addEventListener('DOMContentLoaded', () => {
        ipcRenderer.invoke('update:get').then(s => { st = s; render(); }).catch(() => {});
    });
})();
