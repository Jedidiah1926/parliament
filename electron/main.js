const { app, BrowserWindow, Menu, ipcMain, screen, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const mods = require('./mods');
const updater = require('./updater');
const saves = require('./saves');
const projects = require('./projects');
// Steam 판(electron/steam.json의 appId)이면 창을 만들기 전에 Steam에 연결한다 — Steam 오버레이는 앱이 준비되기 전에 켜야 하고,
// 창작마당 구독 목록도 이 연결을 쓴다. GitHub 릴리스 판(appId 없음)은 아무것도 하지 않는다
mods.steam();

// 데이터 폴더(세이브·설정이 든 브라우저 저장소)는 앱 이름 "Hemicycle"을 따른다.
// 예전 이름(DATANET Parliament Simulation) 시절의 폴더가 있고 새 폴더가 아직 없으면, 처음 켤 때 한 번 통째로 옮겨 와
// 기존 세이브가 그대로 이어지게 한다 (예전 폴더는 지우지 않고 남겨 둠 — 되돌릴 수 있게)
const DATA_DIR = 'Hemicycle';
const LEGACY_DATA_DIRS = ['DATANET Parliament Simulation', 'datanet-parliament-simulation'];
function migrateLegacyUserData() {
    const appData = app.getPath('appData');
    const target = path.join(appData, DATA_DIR);
    if (fs.existsSync(path.join(target, 'Local Storage'))) return; // 이미 새 폴더에 데이터가 있음
    const legacy = LEGACY_DATA_DIRS.map(d => path.join(appData, d)).find(d => fs.existsSync(path.join(d, 'Local Storage')));
    if (!legacy) return;
    try {
        fs.cpSync(legacy, target, { recursive: true, force: false, errorOnExist: false });
    } catch (e) {
        console.error('legacy user data migration failed:', e);
    }
}
app.setPath('userData', path.join(app.getPath('appData'), DATA_DIR));
migrateLegacyUserData();

// ===== 창 상태 기억 (크기 · 위치 · 최대화 · 화면 표시 방식 · 확대 배율 · 마지막 테마) =====
// userData/window-state.json에 저장하고, 다음에 켤 때 그대로 연다. 모니터 구성이 바뀌어 저장된 위치가
// 화면 밖이면 기본 위치로 되돌린다.
const DEFAULT_BOUNDS = { width: 1280, height: 820 };
const MIN_SIZE = { width: 960, height: 640 };
const statePath = () => path.join(app.getPath('userData'), 'window-state.json');
function loadWindowState() {
    try {
        const st = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
        return st && typeof st === 'object' ? st : {};
    } catch (e) { return {}; }
}
function saveWindowState(st) {
    try { fs.writeFileSync(statePath(), JSON.stringify(st)); } catch (e) { /* 저장 못 해도 앱은 계속 */ }
}
function onScreen(b) {
    if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return false;
    // 창 머리(위쪽 40px)가 어느 모니터 작업 영역과 조금이라도 겹치면 화면 안으로 본다
    return screen.getAllDisplays().some(d => {
        const a = d.workArea;
        return b.x + b.width > a.x + 40 && b.x < a.x + a.width - 40 && b.y >= a.y - 10 && b.y < a.y + a.height - 40;
    });
}
// 켤 때 번쩍이는 배경색 — 마지막으로 쓰던 테마에 맞춘다 (라이트 · 다크 · 네온)
const THEME_BG = { light: '#f4f4f5', dark: '#0c0c0e', tno: '#05070a' };


// ===== 화면 표시 방식 =====
//   windowed   창 모드 — 제목 표시줄이 있는 보통 창 (최대화 여부는 따로 기억)
//   fullscreen 전체 화면 — 운영체제의 전체 화면 (F11)
//   borderless 테두리 없는 전체 화면 — 제목 표시줄 없는 창을 모니터 크기에 딱 맞춰 띄움
//              (다른 창으로 전환하기 쉽고, 창 틀은 켠 뒤에 바꿀 수 없어 창을 새로 만들어 옮겨 간다)
const DISPLAY_MODES = ['windowed', 'fullscreen', 'borderless'];
const saved = loadWindowState();
if (!DISPLAY_MODES.includes(saved.displayMode)) saved.displayMode = saved.fullscreen ? 'fullscreen' : 'windowed';
let mainWin = null;

function notifyDisplayMode(win) {
    if (win && !win.isDestroyed()) win.webContents.send('display-mode:changed', saved.displayMode);
}

function createWindow(url) {
    const borderless = saved.displayMode === 'borderless';
    if (!borderless) delete saved.pendingResolution; // 테두리 없는 창 → 창 모드: 고른 해상도는 이미 saved 크기에 들어가 있음
    const bounds = {
        width: Math.max(MIN_SIZE.width, saved.width || DEFAULT_BOUNDS.width),
        height: Math.max(MIN_SIZE.height, saved.height || DEFAULT_BOUNDS.height),
    };
    if (onScreen({ ...bounds, x: saved.x, y: saved.y })) { bounds.x = saved.x; bounds.y = saved.y; }
    // 테두리 없는 전체 화면: 창이 있던(없으면 주 모니터) 모니터 전체를 덮는다
    const display = bounds.x !== undefined ? screen.getDisplayMatching({ ...bounds }) : screen.getPrimaryDisplay();
    const winBounds = borderless ? { ...display.bounds } : bounds;

    const win = new BrowserWindow({
        ...winBounds,
        minWidth: borderless ? undefined : MIN_SIZE.width,
        minHeight: borderless ? undefined : MIN_SIZE.height,
        frame: !borderless,
        resizable: !borderless,
        maximizable: !borderless,
        show: false, // 첫 화면이 다 그려진 뒤에 보여줘서 빈 창이 번쩍이지 않게
        backgroundColor: THEME_BG[saved.theme] || THEME_BG.light,
        autoHideMenuBar: true,
        // 창 · 작업 표시줄 아이콘은 네온 반원 로고를 꽉 차게 자른 것 (실행 파일 · 설치 파일 아이콘은 여백까지 그대로 — icons/icon.ico)
        icon: path.join(__dirname, '..', 'icons', process.platform === 'win32' ? 'window.ico' : 'window.png'),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            preload: path.join(__dirname, 'preload.js')
        }
    });
    mainWin = win;

    Menu.setApplicationMenu(null);
    // 바깥 링크(유튜브 채널 등)는 앱 창 안이 아니라 기본 브라우저로 연다
    const isExternal = url => /^https?:\/\//i.test(url);
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (isExternal(url)) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
        if (isExternal(url)) { e.preventDefault(); shell.openExternal(url); }
    });
    win.once('ready-to-show', () => {
        if (borderless) {
            win.setBounds(display.bounds);
        } else {
            if (saved.maximized) win.maximize();
            if (saved.displayMode === 'fullscreen') win.setFullScreen(true);
        }
        win.show();
        win.focus();
    });
    // 화면(렌더러)이 메모리 부족 등으로 꺼지면 까만 창만 남는다 — 알리고 다시 연다 (마지막으로 저장한 세이브가 이어서 열림)
    let lastGone = 0;
    win.webContents.on('render-process-gone', (e, details) => {
        if (win.isDestroyed() || details.reason === 'clean-exit') return;
        console.error('render process gone:', details.reason, details.exitCode);
        const again = Date.now() - lastGone < 60000; // 1분 안에 또 꺼졌으면 같은 세이브를 다시 열지 않고 시작 화면으로
        lastGone = Date.now();
        const ko = saved.lang ? saved.lang === 'kr' : /^ko/i.test(app.getLocale());
        dialog.showMessageBox(win, {
            type: 'warning', title: 'Hemicycle', buttons: [ko ? '다시 열기' : 'Reopen'],
            message: ko ? '화면이 갑자기 꺼졌습니다.' : 'The game screen stopped unexpectedly.',
            detail: (ko ? '마지막으로 저장된 상태에서 다시 엽니다.' : 'It will reopen from your last save.') + ` (${details.reason})`
        }).then(() => {
            if (win.isDestroyed()) return;
            if (again) win.loadFile(path.join(__dirname, '..', 'index.html')); else win.webContents.reload();
        });
    });
    // 확대 배율은 페이지를 옮겨도(메인 → 시뮬레이터 → 설정) 유지
    win.webContents.on('did-finish-load', () => {
        if (Number.isFinite(saved.zoom)) win.webContents.setZoomLevel(saved.zoom);
        win.webContents.executeJavaScript("typeof getLang === 'function' ? getLang() : ''", true).then(l => { if (l) saved.lang = String(l); }).catch(() => { /* 다음 화면에서 다시 */ });
    });
    // 운영체제 쪽에서 전체 화면을 끄고 켜도(초록 단추 등) 설정 화면 표시가 따라가게
    win.on('enter-full-screen', () => {
        if (win !== mainWin || saved.displayMode === 'borderless') return;
        saved.displayMode = 'fullscreen';
        notifyDisplayMode(win);
    });
    win.on('leave-full-screen', () => {
        if (win !== mainWin || saved.displayMode === 'borderless') return;
        saved.displayMode = 'windowed';
        // 전체 화면 동안 고른 해상도가 있으면 창 모드로 돌아오면서 적용
        if (saved.pendingResolution && saved.resolution) {
            delete saved.pendingResolution;
            setTimeout(() => { if (!win.isDestroyed()) setResolution(saved.resolution.width, saved.resolution.height); }, 50);
        }
        notifyDisplayMode(win);
    });

    // ===== 단축키: 메뉴를 없애면서 사라진 기본 단축키를 되살린다 =====
    //   Ctrl/⌘ + (=)  확대 · Ctrl/⌘ −  축소 · Ctrl/⌘ 0  원래 크기 · Ctrl/⌘ R  새로고침
    //   F11  전체 화면 ↔ 창 모드 (테두리 없는 전체 화면에서는 창 모드로)
    const ZOOM_STEP = 0.5;
    const setZoom = z => {
        const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z * 2) / 2));
        win.webContents.setZoomLevel(zoom);
        saved.zoom = zoom;
    };
    win.webContents.on('before-input-event', (event, input) => {
        if (input.type !== 'keyDown') return;
        const mod = process.platform === 'darwin' ? input.meta : input.control;
        const key = input.key;
        if (key === 'F11' || (process.platform === 'darwin' && input.meta && input.control && key.toLowerCase() === 'f')) {
            setDisplayMode(saved.displayMode === 'windowed' ? 'fullscreen' : 'windowed');
            event.preventDefault();
        } else if (mod && !input.alt && (key === '=' || key === '+' || input.code === 'NumpadAdd')) {
            setZoom(win.webContents.getZoomLevel() + ZOOM_STEP);
            event.preventDefault();
        } else if (mod && !input.alt && (key === '-' || key === '_' || input.code === 'NumpadSubtract')) {
            setZoom(win.webContents.getZoomLevel() - ZOOM_STEP);
            event.preventDefault();
        } else if (mod && !input.alt && (key === '0' || input.code === 'Numpad0')) {
            setZoom(0);
            event.preventDefault();
        } else if (mod && !input.alt && !input.shift && key.toLowerCase() === 'r') {
            win.webContents.reload();
            event.preventDefault();
        }
    });
    // Ctrl/⌘ + 휠 확대/축소도 저장해 두기 위해 배율 변경을 따라간다
    win.webContents.on('zoom-changed', (event, dir) => {
        setZoom(win.webContents.getZoomLevel() + (dir === 'in' ? ZOOM_STEP : -ZOOM_STEP));
    });

    // 창 모드일 때의 크기·위치만 기억한다 (최대화 · 전체 화면 · 테두리 없는 창의 크기는 저장하지 않음)
    const trackNormal = () => {
        if (win !== mainWin || saved.displayMode !== 'windowed' || win.isMaximized() || win.isFullScreen()) return;
        const b = win.getBounds(), cb = win.getContentBounds();
        Object.assign(saved, b);
        saved.frame = { w: b.width - cb.width, h: b.height - cb.height }; // 창 틀 크기 — 해상도를 나중에 적용할 때 씀
    };
    win.on('resize', trackNormal);
    win.on('move', trackNormal);
    win.on('maximize', () => { if (win === mainWin && saved.displayMode === 'windowed') saved.maximized = true; });
    win.on('unmaximize', () => { if (win === mainWin && saved.displayMode === 'windowed') saved.maximized = false; });

    // 닫을 때 창 상태와 마지막 테마를 기록 (표시 방식을 바꾸느라 창을 갈아 끼울 때는 그냥 닫음)
    let closing = false;
    win.on('close', event => {
        if (closing || win !== mainWin) return;
        trackNormal();
        // 테마는 페이지 저장소에 있으므로 닫기 전에 한 번 읽어 온다 (못 읽어도 그대로 닫힘)
        event.preventDefault();
        closing = true;
        const finish = theme => {
            if (theme) saved.theme = theme;
            saved.fullscreen = saved.displayMode === 'fullscreen'; // 예전 버전과의 호환용
            saveWindowState(saved);
            win.destroy();
        };
        const timer = setTimeout(() => finish(null), 500);
        win.webContents.executeJavaScript("localStorage.getItem('hemiThemeMode') || localStorage.getItem('dnoThemeMode')", true)
            .then(theme => { clearTimeout(timer); finish(THEME_BG[theme] ? theme : null); })
            .catch(() => { clearTimeout(timer); finish(null); });
    });

    if (url) win.loadURL(url);
    else win.loadFile(path.join(__dirname, '..', 'index.html'));
    return win;
}

function setDisplayMode(mode) {
    const win = mainWin;
    if (!DISPLAY_MODES.includes(mode) || !win || win.isDestroyed()) return saved.displayMode;
    const prev = saved.displayMode;
    if (mode === prev) return prev;
    saved.displayMode = mode;
    if (mode === 'borderless' || prev === 'borderless') {
        // 창 틀은 만든 뒤에 붙였다 뗄 수 없으므로 같은 페이지를 새 창에 열고 옛 창은 닫는다
        if (prev === 'windowed' && !win.isMaximized() && !win.isFullScreen()) Object.assign(saved, win.getBounds());
        else if (prev === 'borderless') {
            // 예전 창 자리가 지금 모니터 위에 있으면 그대로, 아니면 이 모니터 가운데에 창을 띄운다
            const area = screen.getDisplayMatching(win.getBounds()).workArea;
            const w = Math.min(area.width, Math.max(MIN_SIZE.width, saved.width || DEFAULT_BOUNDS.width));
            const h = Math.min(area.height, Math.max(MIN_SIZE.height, saved.height || DEFAULT_BOUNDS.height));
            const inside = Number.isFinite(saved.x) && Number.isFinite(saved.y) &&
                saved.x >= area.x && saved.y >= area.y && saved.x + w <= area.x + area.width && saved.y + h <= area.y + area.height;
            if (!inside) Object.assign(saved, { x: area.x + Math.round((area.width - w) / 2), y: area.y + Math.round((area.height - h) / 2) });
        }
        const url = win.webContents.getURL();
        win.webContents.executeJavaScript("localStorage.getItem('hemiThemeMode') || localStorage.getItem('dnoThemeMode')", true)
            .catch(() => null)
            .then(theme => {
                if (THEME_BG[theme]) saved.theme = theme;
                createWindow(url);
                win.destroy();
            });
    } else {
        win.setFullScreen(mode === 'fullscreen');
    }
    saveWindowState(saved);
    return mode;
}

ipcMain.handle('display-mode:get', () => saved.displayMode);

// ===== 해상도 (창 모드의 화면 크기) =====
// 게임처럼 실제 픽셀(예: 1920×1080)로 고르고, 모니터 배율(Windows 125% · 150% …)로 나눠 창 안쪽(내용) 크기를 맞춘다.
// 지금 모니터 작업 영역에 들어가는 크기만 고를 수 있고, 전체 화면 · 테두리 없는 전체 화면은 모니터 해상도를 그대로 쓴다
// (그때 고른 해상도는 기억해 두었다가 창 모드로 돌아갈 때 적용).
const RESOLUTIONS = [[1280, 720], [1366, 768], [1440, 900], [1600, 900], [1680, 1050], [1920, 1080], [1920, 1200], [2560, 1080], [2560, 1440], [3440, 1440], [3840, 2160]];
function resolutionInfo() {
    const win = mainWin;
    if (!win || win.isDestroyed()) return null;
    const d = screen.getDisplayMatching(win.getBounds());
    const sf = d.scaleFactor || 1;
    const frame = { w: win.getBounds().width - win.getContentBounds().width, h: win.getBounds().height - win.getContentBounds().height };
    const cb = win.getContentBounds();
    const fits = (w, h) => {
        const cw = Math.round(w / sf), ch = Math.round(h / sf);
        return cw + frame.w <= d.workArea.width && ch + frame.h <= d.workArea.height && cw + frame.w >= MIN_SIZE.width && ch + frame.h >= MIN_SIZE.height;
    };
    return {
        mode: saved.displayMode,
        maximized: win.isMaximized(),
        scale: sf,
        monitor: { width: Math.round(d.size.width * sf), height: Math.round(d.size.height * sf) },
        current: { width: Math.round(cb.width * sf), height: Math.round(cb.height * sf) },
        chosen: saved.resolution || null,
        options: RESOLUTIONS.map(([w, h]) => ({ width: w, height: h, fits: fits(w, h) })),
    };
}
function setResolution(width, height) {
    const win = mainWin;
    const w = Math.round(Number(width)), h = Math.round(Number(height));
    if (!win || win.isDestroyed() || !(w > 0 && h > 0)) return resolutionInfo();
    saved.resolution = { width: w, height: h };
    if (saved.displayMode === 'windowed' && !win.isFullScreen()) {
        const sf = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
        if (win.isMaximized()) win.unmaximize();
        saved.maximized = false;
        win.setContentSize(Math.round(w / sf), Math.round(h / sf));
        win.center();
        Object.assign(saved, win.getBounds());
    } else {
        // 전체 화면 · 테두리 없는 전체 화면: 창 모드로 돌아갈 때의 크기로 기억 (창 틀은 마지막 창 모드 때 잰 크기)
        const sf = screen.getDisplayMatching(win.getBounds()).scaleFactor || 1;
        const fr = saved.frame || { w: 16, h: 39 };
        Object.assign(saved, { width: Math.round(w / sf) + fr.w, height: Math.round(h / sf) + fr.h, maximized: false });
        delete saved.x; delete saved.y; // 가운데에 다시 띄움
        saved.pendingResolution = true;
    }
    saveWindowState(saved);
    return resolutionInfo();
}
// 화면 배율 (Ctrl + 와 같은 값) — 설정 › 창 · 해상도에서 단계로 고른다
const ZOOM_MIN = -3, ZOOM_MAX = 4;
ipcMain.handle('zoom:get', event => event.sender.getZoomLevel());
ipcMain.handle('zoom:set', (event, level) => {
    const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round((Number(level) || 0) * 2) / 2));
    event.sender.setZoomLevel(zoom);
    saved.zoom = zoom;
    return zoom;
});
ipcMain.handle('resolution:get', () => resolutionInfo());
ipcMain.handle('resolution:set', (event, w, h) => setResolution(w, h));
// ===== 세이브 폴더 (electron/saves.js) — 페이지의 세이브 목록을 폴더의 .hemi 파일과 맞춘다 =====
// 읽기 · 쓰기는 동기 — 저장 직후 앱이 꺼져도(업데이트 설치 등) 파일에 남아 있게
ipcMain.on('saves:read', (event, ns) => {
    try { event.returnValue = saves.read(String(ns || '')); }
    catch (e) { console.error('saves read failed:', e); event.returnValue = { initialized: true, slots: null, code: saves.codeOf(e), error: String(e && e.message || e) }; }
});
ipcMain.on('saves:write', (event, ns, text) => {
    try { event.returnValue = saves.write(String(ns || ''), String(text || '[]')); }
    catch (e) { console.error('saves write failed:', e); event.returnValue = { ok: false, code: saves.codeOf(e), error: String(e && e.message || e) }; }
});
// 세이브 하나의 상태만 바뀐 저장 — 그 파일 하나만 (안 되는 경우는 { fallback: true }로 답해 페이지가 saves:write로 다시 보낸다)
ipcMain.on('saves:write-slot', (event, ns, meta, state) => {
    try { event.returnValue = saves.writeSlot(String(ns || ''), String(meta || ''), String(state || '')); }
    catch (e) { console.error('saves write-slot failed:', e); event.returnValue = { ok: false, fallback: true, code: saves.codeOf(e), error: String(e && e.message || e) }; }
});
// 같은 일을 논블로킹으로 (v1.7.2) — 압축 · 쓰기를 뒤에서 해서 저장하는 동안 창이 멈추지 않는다. 앱을 끌 때는 아래 before-quit가 끝나기를 기다린다
ipcMain.handle('saves:write-slot-async', async (event, ns, meta, state) => {
    try { return await saves.writeSlotAsync(String(ns || ''), String(meta || ''), String(state || '')); }
    catch (e) { console.error('saves write-slot (async) failed:', e); return { ok: false, fallback: true, code: saves.codeOf(e), error: String(e && e.message || e) }; }
});
ipcMain.on('saves:dir-sync', event => { event.returnValue = saves.getDir(); });
const savesInfo = () => ({ dir: saves.getDir(), isDefault: saves.isDefault(), defaultDir: saves.defaultDir() });
// 저장 위치를 바꾸면 세이브를 새 폴더로 옮기고, 열린 화면을 다시 불러와 새 폴더를 읽게 한다
async function switchSaveDir(dir) {
    await saves.idle(); // 뒤에서 쓰던 세이브가 예전 폴더에 다 써진 뒤에 옮긴다
    let r, left = null;
    const from = saves.getDir();
    try { r = saves.moveTo(dir); }
    catch (e) { console.error('saves move failed:', e); return { ...savesInfo(), ok: false, code: 'moveFailed', cause: saves.codeOf(e), error: String(e && e.message || e) }; }
    if (!r.ok) return { ...savesInfo(), ok: false, code: r.code, error: r.error };
    try { projects.moveTo(from, saves.getDir()); } catch (e) { console.error('projects move failed:', e); left = e; }
    saved.saveDir = saves.isDefault() ? undefined : saves.getDir();
    saveWindowState(saved);
    if (left) return { ...savesInfo(), ok: false, code: 'moveFailed', cause: saves.codeOf(left), error: String(left.message || left) };
    BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.webContents.reload(); });
    return { ...savesInfo(), ok: true };
}
// ===== 메이커 제작물 폴더 (electron/projects.js ↔ js/maker-store.js) ===== 큰 값은 JSON 글자로 주고받는다
const removeFolder = async p => { if (!fs.existsSync(p)) return; try { await shell.trashItem(p); } catch (e) { fs.rmSync(p, { recursive: true }); } };
const PROJECT = {
    list: (kind, light) => projects.list(kind, !!light), titles: kind => projects.titles(kind), get: (kind, id) => projects.get(kind, String(id)),
    put: (kind, item) => projects.put(kind, JSON.parse(item)), remove: (kind, id) => projects.remove(kind, String(id), removeFolder), changed: (kind, id) => projects.changed(kind, String(id)),
};
ipcMain.handle('projects:call', async (event, what, kind, arg) => {
    try { if (!Object.hasOwn(PROJECT, what)) throw new Error('unknown call'); return JSON.stringify({ ok: true, value: await PROJECT[what](String(kind), arg) }); }
    catch (e) { console.error('projects', what, 'failed:', e); return JSON.stringify({ ok: false, code: saves.codeOf(e), error: String(e && e.message || e) }); }
});
ipcMain.handle('projects:open-dir', () => shell.openPath(projects.openDir()));
ipcMain.handle('saves:info', () => savesInfo());
ipcMain.handle('saves:open-dir', () => { fs.mkdirSync(saves.getDir(), { recursive: true }); return shell.openPath(saves.getDir()); });
// 창 제목은 페이지가 고른 언어로 넘겨 준다 (없으면 예전 화면 — 한국어)
ipcMain.handle('saves:choose-dir', async (event, title) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const r = await dialog.showOpenDialog(win, { title: String(title || '').slice(0, 120) || '세이브를 둘 폴더 고르기', defaultPath: saves.getDir(), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ...savesInfo(), ok: false, canceled: true };
    return switchSaveDir(r.filePaths[0]);
});
ipcMain.handle('saves:reset-dir', () => switchSaveDir(saves.defaultDir()));
// 모드(창작마당) — 언어 팩 · 테마는 페이지가 뜰 때 바로 적용해야 해서 목록을 동기로 돌려준다 (프리셋은 목록만)
ipcMain.on('mods:list', event => {
    try { event.returnValue = mods.listMods(); }
    catch (e) { console.error('mods scan failed:', e); event.returnValue = { languages: [], themes: [], presets: [], scripts: [], fonts: [] }; }
});
// 설정 › 폰트 — 폰트 파일을 모드 폴더에 넣고 · 지운다 (electron/fonts.js)
ipcMain.handle('fonts:list', () => mods.listFonts());
ipcMain.handle('fonts:import', async (event, title) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const r = await dialog.showOpenDialog(win, { title: String(title || '').slice(0, 120) || undefined, properties: ['openFile', 'multiSelections'], filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
    if (r.canceled || !r.filePaths.length) return { canceled: true };
    try { return mods.importFonts(r.filePaths); }
    catch (e) { console.error('font import failed:', e); return { ids: [], skipped: r.filePaths.length, fonts: mods.listFonts(), failed: true }; }
});
ipcMain.handle('fonts:remove', async (event, id) => {
    const dir = mods.fontFolder(id);
    if (dir) { try { await shell.trashItem(dir); } catch (e) { console.warn('font remove failed:', e && e.message); return { failed: true, fonts: mods.listFonts() }; } }
    return { fonts: mods.listFonts() };
});
ipcMain.handle('mods:preset', (event, key) => mods.loadPreset(key));
ipcMain.handle('mods:open-folder', () => shell.openPath(mods.modsDir()));
ipcMain.handle('display-mode:set', (event, mode) => setDisplayMode(mode));
// 자동 업데이트 (electron/updater.js) — 설정 화면의 "업데이트" 칸이 쓴다
ipcMain.handle('update:get', () => updater.getState());
ipcMain.handle('update:check', () => updater.check());
ipcMain.handle('update:install', () => updater.install());
ipcMain.handle('update:set-auto', (event, on) => updater.setAuto(on));
ipcMain.handle('update:open-releases', () => updater.openReleases());
ipcMain.handle('update:quit', () => app.quit());
// Steam 판인지 (electron/steam.json에 appId) — js/official.js가 정식 출시 뒤에도 Steam 판은 막지 않게
ipcMain.on('app:is-steam', event => {
    try { event.returnValue = !!(process.env.HEMICYCLE_STEAM_APP_ID || JSON.parse(fs.readFileSync(path.join(__dirname, 'steam.json'), 'utf8')).appId); }
    catch (e) { event.returnValue = false; }
});

app.whenReady().then(() => {
    saves.init({
        dir: saved.saveDir,
        defaultDir: () => path.join(app.getPath('documents'), 'Hemicycle', 'Saves'),
        trash: p => { if (fs.existsSync(p)) shell.trashItem(p).catch(() => { try { fs.rmSync(p, { recursive: true }); } catch (e) { /* 없음 */ } }); },
    });
    createWindow();
    updater.init({
        send: st => BrowserWindow.getAllWindows().forEach(w => { if (!w.isDestroyed()) w.webContents.send('update:status', updater.getState()); }),
        getWin: () => (mainWin && !mainWin.isDestroyed() ? mainWin : BrowserWindow.getAllWindows()[0] || null),
        settings: { autoUpdate: saved.autoUpdate !== false },
        save: st => { saved.autoUpdate = !!st.autoUpdate; saveWindowState(saved); },
        // 설치하려고 다시 시작하기 전에 열린 화면마다 지금 세이브를 저장하고, "저장하지 않은 변경" 확인 창이 끄기를 막지 않게 한다
        beforeInstall: () => Promise.all(BrowserWindow.getAllWindows().map(w => w.isDestroyed() ? null : w.webContents.executeJavaScript(
            "try { if (typeof saveActiveNow === 'function') saveActiveNow(true); } catch (e) {} try { suppressAutosaveOnUnload = true; } catch (e) {} true;", true
        ).catch(() => null))).then(() => saves.idle()), // 뒤에서 쓰는 세이브까지 다 쓴 뒤에
    });
    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// 끄기 전에 뒤에서 쓰던 세이브(saves:write-slot-async)를 마저 쓴다 — 창을 닫자마자 앱이 꺼져도 마지막 저장이 남게
let quitAfterSaves = false;
app.on('before-quit', e => {
    if (quitAfterSaves || !saves.pendingCount()) return;
    e.preventDefault();
    quitAfterSaves = true;
    saves.idle().finally(() => app.quit());
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
