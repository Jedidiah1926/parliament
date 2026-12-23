// ===== 모드(창작마당) 불러오기 — 언어 팩 · 테마 · 폰트 · 프리셋 · 스크립트 모드 =====
// 모드 하나 = 폴더 하나 (Steam 창작마당 아이템 하나와 같은 구조):
//   <폴더>/
//     hemicycle-item.json   (선택) { "type": "language" | "theme" | "font" | "preset" | "preset-language" | "script", "file": "...", "title", "description", "tags", ... }
//     <내용 파일>            언어 팩(.json) · 테마(.json) · 프리셋(세이브 파일 .hemi 또는 .json)
//     preview.png           (선택) 창작마당 미리보기 그림 — 올릴 때만 쓰임
// hemicycle-item.json이 없으면 폴더 안 파일을 보고 알아서 판단한다:
//   - "format": "hemicycle-lang@2"      → 언어 팩 (예전 @1도 읽음)
//   - "format": "hemicycle-theme@1"    → 테마
//   - "format": "hemicycle-script@1"   → 스크립트 모드 (이벤트 · 결정 · 변수 — js/scriptmods.js, docs/MODDING.md)
//   - .hemi 파일, 또는 세이브 형식(.json) → 프리셋 (제목은 폴더 이름)
//   - 그런 파일은 없고 폰트 파일(.ttf · .otf · .woff · .woff2)만 있으면 → 폰트 (electron/fonts.js)
//
// 언어별 프리셋 파일 (1.6.0) — 프리셋은 언어마다 따로 만든 파일을 쓴다 (그 언어 파일이 없으면 기본 파일 그대로)
//   - 프리셋 폴더에 usa.hemi(기본)와 usa.en.hemi(영어)처럼 "이름.언어코드.hemi"를 함께 두거나,
//     hemicycle-item.json에 "langs": { "en": { "file": "usa.en.hemi", "title": "...", "description": "..." } }
//   - 언어 팩 폴더의 hemicycle-item.json에 "presets": { "builtin:tutorial": "tutorial.fr.hemi" } — 그 언어로 내장 프리셋을 열 때 쓰임
//   - "type": "preset-language", "preset": "builtin:tutorial", "lang": "fr", "file": "tutorial.fr.hemi" — 다른 프리셋에 언어 파일만 더함
//
// 읽어 오는 곳
//   1) 모드 폴더: <사용자 데이터>/mods/<폴더>  — 직접 넣은 모드, 창작마당에 올리기 전 시험용
//   2) Steam 창작마당: 구독한 아이템의 설치 폴더 — electron/steam.json에 appId가 있고 steamworks.js가 설치돼 있을 때만
//      (Steam에 출시되기 전에는 appId가 비어 있어 이 부분은 조용히 건너뛴다)
const { app } = require('electron');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const fonts = require('./fonts');

const ITEM_MANIFEST = 'hemicycle-item.json';
const LANG_FORMAT = 'hemicycle-lang@2';
const LANG_FORMATS = ['dno-lang-pack@1', LANG_FORMAT]; // @1: 사전만 · @2: 키도 (js/lang.js)
const THEME_FORMAT = 'hemicycle-theme@1';
const SCRIPT_FORMAT = 'hemicycle-script@1';
const MAX_JSON_BYTES = 3000000;      // 언어 팩 · 테마
const MAX_PRESET_BYTES = 30000000;   // 프리셋(세이브) — 사진이 들어가면 커질 수 있음
const LANG_FILE_RE = /^(.+)\.([a-z]{2,3}(?:-[a-z0-9]+)?)\.(hemi|json)$/i; // 이름.언어코드.hemi

function modsDir() {
    const dir = path.join(app.getPath('userData'), 'mods');
    try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* 못 만들어도 계속 */ }
    return dir;
}

// ---- Steam (선택) ----
let steamClient = null;
let steamTried = false;
function steamConfig() {
    try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'steam.json'), 'utf8')) || {}; }
    catch (e) { return {}; }
}
function steam() {
    if (steamTried) return steamClient;
    steamTried = true;
    const appId = Number(process.env.HEMICYCLE_STEAM_APP_ID || steamConfig().appId) || 0;
    if (!appId) return null;
    try {
        // eslint-disable-next-line global-require
        const steamworks = require('steamworks.js');
        steamClient = steamworks.init(appId);
        if (typeof steamworks.electronEnableSteamOverlay === 'function') steamworks.electronEnableSteamOverlay();
    } catch (e) {
        console.warn('Steam 창작마당을 쓸 수 없습니다 (Steam 미실행 또는 steamworks.js 없음):', e && e.message);
        steamClient = null;
    }
    return steamClient;
}
function steamItemFolders() {
    const client = steam();
    if (!client || !client.workshop) return [];
    try {
        return (client.workshop.getSubscribedItems() || []).map(id => {
            const info = client.workshop.installInfo(id);
            return info && info.folder ? { itemId: String(id), folder: info.folder } : null;
        }).filter(Boolean);
    } catch (e) {
        console.warn('창작마당 구독 목록을 읽지 못했습니다:', e && e.message);
        return [];
    }
}

// ---- 파일 읽기 ----
function readText(file, maxBytes) {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > maxBytes) return null;
    let buf = fs.readFileSync(file);
    if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf); // .hemi (gzip)
    return buf.toString('utf8').replace(/^﻿/, '');
}
function readJson(file, maxBytes = MAX_JSON_BYTES) {
    const text = readText(file, maxBytes);
    return text == null ? null : JSON.parse(text);
}
function isSaveState(obj) {
    const parl = obj && (obj.parliament || obj.data);
    return !!(parl && Array.isArray(parl.parties));
}
function inside(folder, file) {
    const rel = path.relative(folder, file);
    return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// 프리셋은 목록(제목 등)만 먼저 넘기고, 실제 상태는 고를 때 key로 읽는다
const presetFiles = new Map(); // key → 파일 경로

// ---- 폴더 하나 읽기 → { languages, themes, presets } ----
function readItemFolder(folder, source, itemId) {
    const out = { languages: [], themes: [], presets: [], presetLangs: [], scripts: [], fonts: [] };
    const base = { source, itemId: itemId || null, folder: path.basename(folder) };
    let manifest = null;
    try { manifest = readJson(path.join(folder, ITEM_MANIFEST)); } catch (e) { manifest = null; }
    manifest = manifest && typeof manifest === 'object' ? manifest : {};
    const type = manifest.type ? String(manifest.type) : '';
    if (type && !['language', 'theme', 'font', 'preset', 'preset-language', 'script'].includes(type)) return out; // 모르는 종류(나중에 생길 다른 모드)
    // 다른 프리셋에 더하는 언어 파일
    const addPresetLang = (target, lang, f, title, description) => {
        const file = path.join(folder, String(f || ''));
        if (!target || !lang || !f || !inside(folder, file) || !fs.existsSync(file)) return;
        try { if (!isSaveState(readJson(file, MAX_PRESET_BYTES))) return; } catch (e) { return; }
        const key = `${source}:${itemId || base.folder}:${f}`;
        presetFiles.set(key, file);
        out.presetLangs.push({ ...base, target: String(target), lang: String(lang), key, title: String(title || ''), description: String(description || '') });
    };
    const addFont = () => { const f = fonts.readFontFolder(folder, base, manifest); if (f) out.fonts.push(f); };
    if (type === 'font') { addFont(); return out; }
    if (type === 'preset-language') {
        addPresetLang(manifest.preset, manifest.lang, manifest.file, manifest.title, manifest.description);
        return out;
    }

    const variants = []; // 언어 파일 (이름.언어코드.hemi)
    let files;
    if (manifest.file) files = [String(manifest.file)];
    else {
        try { files = fs.readdirSync(folder).filter(f => /\.(json|hemi)$/i.test(f) && f !== ITEM_MANIFEST); }
        catch (e) { files = []; }
    }
    files.forEach(f => {
        const file = path.join(folder, f);
        if (!inside(folder, file) || !fs.existsSync(file)) return; // 폴더 밖 파일은 읽지 않음
        try {
            const isHemi = /\.hemi$/i.test(f);
            if (!isHemi && type !== 'preset') {
                const obj = readJson(file, MAX_PRESET_BYTES);
                if (obj && LANG_FORMATS.includes(obj.format) && (!type || type === 'language')) {
                    out.languages.push({ ...base, pack: obj });
                    // 언어 팩과 함께 올린 프리셋 언어 파일
                    if (manifest.presets && typeof manifest.presets === 'object' && obj.code) {
                        Object.entries(manifest.presets).forEach(([target, pf]) => addPresetLang(target, obj.code, pf));
                    }
                    return;
                }
                if (obj && obj.format === THEME_FORMAT && (!type || type === 'theme')) { out.themes.push({ ...base, theme: obj }); return; }
                // 스크립트 모드 — JSON 데이터만 (코드는 담지 않으므로 그대로 페이지에 넘긴다)
                if (obj && obj.format === SCRIPT_FORMAT && (!type || type === 'script')) { out.scripts.push({ ...base, title: String(manifest.title || obj.name || base.folder).slice(0, 80), data: obj }); return; }
                if (type) return;
                if (!isSaveState(obj)) return;
            }
            if (type && type !== 'preset') return;
            // 프리셋: 목록에는 제목 등만 — 세이브 형식인지는 여기서 한 번 확인
            if (isHemi || type === 'preset') {
                const obj = readJson(file, MAX_PRESET_BYTES);
                if (!isSaveState(obj)) return;
            }
            const key = `${source}:${itemId || base.folder}:${f}`;
            presetFiles.set(key, file);
            // "이름.언어코드.hemi"는 같은 이름 프리셋의 언어 파일 — 아래에서 기본 파일에 붙인다
            const lm = LANG_FILE_RE.exec(f);
            if (lm && !(manifest.file && manifest.file === f)) { variants.push({ stem: lm[1].toLowerCase(), lang: lm[2].toLowerCase(), key }); return; }
            out.presets.push({
                stem: f.replace(/\.(hemi|json)$/i, '').toLowerCase(),
                ...base,
                key,
                title: String(manifest.title || base.folder).slice(0, 80),
                description: String(manifest.description || ''),
                date: String(manifest.date || ''),
                author: String(manifest.author || ''),
                langs: {},
            });
        } catch (e) {
            console.warn('모드 파일을 읽지 못했습니다:', file, e && e.message);
        }
    });
    // 언어 파일을 기본 프리셋에 붙인다 (기본 파일이 하나뿐이면 이름이 달라도 그 프리셋의 언어 파일로)
    variants.forEach(v => {
        const target = out.presets.find(p => p.stem === v.stem) || (out.presets.length === 1 ? out.presets[0] : null);
        if (target) target.langs[v.lang] = { key: v.key };
        else out.presets.push({ ...base, stem: v.stem, key: v.key, title: String(manifest.title || base.folder).slice(0, 80), description: String(manifest.description || ''), date: String(manifest.date || ''), author: String(manifest.author || ''), langs: {} });
    });
    // hemicycle-item.json의 "langs" — 언어별 파일 · 제목 · 설명 (프리셋이 하나일 때)
    if (manifest.langs && typeof manifest.langs === 'object' && out.presets.length === 1) {
        const target = out.presets[0];
        Object.entries(manifest.langs).forEach(([lang, v]) => {
            const spec = typeof v === 'string' ? { file: v } : (v || {});
            const entry = { ...(target.langs[lang] || {}) };
            if (spec.file) {
                const file = path.join(folder, String(spec.file));
                if (inside(folder, file) && fs.existsSync(file)) {
                    const key = `${source}:${itemId || base.folder}:${spec.file}`;
                    presetFiles.set(key, file);
                    entry.key = key;
                }
            }
            if (spec.title) entry.title = String(spec.title).slice(0, 80);
            if (spec.description) entry.description = String(spec.description);
            if (entry.key || entry.title || entry.description) target.langs[String(lang).toLowerCase()] = entry;
        });
    }
    out.presets.forEach(p => { delete p.stem; });
    if (!type && !Object.values(out).some(list => list.length)) addFont(); // 폰트 파일만 든 폴더
    return out;
}

// 폴더 구성 · 파일 수정 시각이 그대로면 지난번 결과를 다시 쓴다 (페이지를 옮길 때마다 불리므로)
function folderSignature(folders) {
    return folders.map(({ folder }) => {
        let files = [];
        try { files = fs.readdirSync(folder).map(f => { try { const st = fs.statSync(path.join(folder, f)); return `${f}:${st.size}:${st.mtimeMs}`; } catch (e) { return f; } }); }
        catch (e) { files = []; }
        return folder + '|' + files.sort().join(',');
    }).join('\n');
}
let cache = null;

// 모드 폴더 + 창작마당에서 찾은 모드 전부 (같은 코드/아이디가 여러 개면 페이지 쪽에서 먼저 온 것을 씀)
function listMods() {
    const base = modsDir();
    let dirs = [];
    try { dirs = fs.readdirSync(base, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => ({ source: 'local', folder: path.join(base, d.name) })); }
    catch (e) { dirs = []; }
    const folders = dirs.concat(steamItemFolders().map(({ itemId, folder }) => ({ source: 'workshop', itemId, folder })));
    const sig = folderSignature(folders);
    if (cache && cache.sig === sig) return cache.result;
    const all = { languages: [], themes: [], presets: [], presetLangs: [], scripts: [], fonts: [] };
    presetFiles.clear();
    const add = r => { all.languages.push(...r.languages); all.themes.push(...r.themes); all.presets.push(...r.presets); all.presetLangs.push(...(r.presetLangs || [])); all.scripts.push(...(r.scripts || [])); all.fonts.push(...(r.fonts || [])); };
    folders.forEach(({ source, itemId, folder }) => add(readItemFolder(folder, source, itemId)));
    cache = { sig, result: all };
    return all;
}

function loadPreset(key) {
    const file = presetFiles.get(String(key));
    if (!file) throw new Error('preset not found: ' + key);
    const obj = readJson(file, MAX_PRESET_BYTES);
    if (!isSaveState(obj)) throw new Error('not a save file: ' + key);
    return obj;
}

// ---- 설정 › 폰트 ----
const listFonts = () => listMods().fonts;
function importFonts(files) {
    const r = fonts.importFiles(files.map(String), modsDir(), ITEM_MANIFEST);
    return { ...r, fonts: listFonts() };
}
// 직접 넣은 폰트의 폴더 (지우기용) — 창작마당 것이나 폰트가 아닌 모드는 돌려주지 않는다
function fontFolder(id) {
    const f = listFonts().find(x => x.id === String(id) && x.source === 'local');
    const dir = f && path.join(modsDir(), f.folder);
    return dir && inside(modsDir(), dir) && fs.existsSync(dir) ? dir : null;
}

module.exports = { listFonts, importFonts, fontFolder, modsDir, listMods, loadPreset, steam, ITEM_MANIFEST, LANG_FORMAT, LANG_FORMATS, THEME_FORMAT, SCRIPT_FORMAT };
