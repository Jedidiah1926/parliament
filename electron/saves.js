// ===== 데스크톱 앱 세이브 폴더 — 세이브를 앱 데이터(브라우저 저장소)가 아니라 정한 폴더의 파일로 =====
// 기본 위치: 문서\Hemicycle\Saves (설정 › 기타 설정 › 저장 위치에서 바꿈)
//   세이브 하나 = 폴더 하나 "<세이브 이름>" (모양은 electron/savedir.js)
//     save.json   글자 · 숫자 (사진 자리에는 파일 이름)      assets/   사진 · 로고 · 국기를 원래 그림 파일 그대로
//     scenario/   세이브에 든 시나리오 · 챌린지(.json)       scripts/  그 안의 스크립트(.js · .lua · .py)
//   save.json 안 __hemiSlot에 세이브 정보(id · 이름 · 만든/저장한 시각)를 넣어 두어, 다시 읽을 때 같은 세이브로 이어진다
//   예전 "<세이브 이름>.hemi"(한 파일에 압축)도 그대로 읽고, 그 세이브를 다음에 저장할 때 폴더로 바꾼다 (예전 파일은 휴지통으로)
//   본 게임은 폴더 바로 아래, 미리보기(티저)는 "Teaser 1.6.N", 로고 제작은 "로고" 하위 폴더
//   폴더가 원본이고 사본은 두지 않는다 (v1.7.8-obt.8) — 페이지는 목록(list: 이름 · 날짜 · 국기 · 의석)만 받고, 여는 세이브 하나만 load로 읽고,
//   저장할 때는 그 세이브 하나만 put으로 쓴다. 예전에는 화면을 옮길 때마다 모든 세이브를 통째로 페이지에 복사해서 세이브가 많을수록 느려졌다.
//   탐색기에서 넣은 세이브 폴더와 .hemi · .json 파일은 다음에 열 때 세이브로 보이고, 게임에서 지운 세이브는 휴지통으로 간다.
//   처음 쓰는 폴더(표시 파일 .hemicycle이 없음)는 그때까지 브라우저 저장소에 있던 세이브를 그대로 옮겨 담는다.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const savedir = require('./savedir');
const crypto = require('crypto');
const cardOf = require('../js/save-card');

const MARKER = '.hemicycle';
let base = null;            // 지금 저장 폴더
let defaultDir = () => '';  // 기본 저장 폴더 (init에서 받음)
let trash = p => { try { fs.rmSync(p, { recursive: true }); } catch (e) { /* 없음 */ } };
const cache = new Map();    // 저장 공간 → Map(세이브 id → { file, folder, name, meta, sig? })  sig: 파일 내용의 sha1 — 전체 쓰기(write)가 견줄 때만 센다

// 저장 공간 이름(js/main.js LS_PREFIX) → 하위 폴더. 정해진 모양만 받는다 (경로 조작 방지)
function subdirOf(ns) {
    if (ns === '') return '';
    if (ns === 'hemicycleLogo:') return '로고';
    const m = /^hemicycleTeaserV2-(\d)(\d{1,2}):$/.exec(ns);
    if (m) return `Teaser 1.${m[1]}.${m[2]}`;
    return null;
}
// 페이지에 넘기는 오류는 code(번역 키 common.saveFolder.<code>) — 글자는 페이지가 고른 언어로 (js/desktopsaves.js · settings.html)
const failure = (code, detail) => Object.assign(new Error(detail || code), { saveCode: code });
function nsDir(ns) {
    const sub = subdirOf(ns);
    if (sub == null) throw failure('badSpace', 'unknown save space: ' + ns);
    return sub ? path.join(base, sub) : base;
}
const sha1 = s => crypto.createHash('sha1').update(s).digest('hex');
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
function safeName(name) {
    let s = String(name == null ? '' : name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 80);
    if (!s) s = '세이브';
    if (RESERVED.test(s)) s += '_';
    return s;
}
function uniqueStem(name, used) {
    let f = safeName(name);
    for (let i = 2; used.has(f.toLowerCase()); i++) f = `${safeName(name)} (${i})`;
    used.add(f.toLowerCase());
    return f;
}
const SUBDIR_RE = /^(Teaser 1\.\d\.\d{1,2}|로고)$/i; // 다른 저장 공간이 쓰는 하위 폴더 — 같은 이름의 세이브는 " (2)"로
// 세이브 → 파일 내용(JSON 글자). 세이브 정보는 state 안의 __hemiSlot에
function fileJson(slot) {
    const { state, ...meta } = slot;
    return JSON.stringify({ ...(state && typeof state === 'object' ? state : {}), __hemiSlot: meta });
}
// 세이브 폴더마다 마지막으로 부탁받은 쓰기 번호 — 늦게 끝난 예전 쓰기(비동기)가 새 내용을 덮지 않게 한다
let writeSeq = 0;
const latestWrite = new Map();
function writeFolder(dir, json) {
    latestWrite.set(dir, ++writeSeq);
    pendingJson.delete(dir);
    const plan = savedir.plan(dir, JSON.parse(json));
    savedir.commitSync(plan, writeSeq);
}
// 논블로킹 쓰기 (v1.7.2) — 파일 쓰기를 뒤에서 해서 메인 프로세스(모든 창)가 멈추지 않는다. 그림은 바뀐 것만 쓴다.
// 끝나기 전에 같은 세이브에 더 새 쓰기가 들어오면(동기든 비동기든) 이 쓰기는 버린다. save.json의 이름 바꾸기와 뒷정리만 동기로 —
// 확인과 바꾸기 사이에 다른 쓰기가 끼어들 수 없게.
const pending = new Set();
const pendingJson = new Map(); // 세이브 폴더 → 아직 다 못 쓴 내용
function writeFolderAsync(dir, json) {
    const seq = ++writeSeq, still = () => latestWrite.get(dir) === seq;
    latestWrite.set(dir, seq);
    pendingJson.set(dir, json);
    const job = (async () => savedir.commit(savedir.plan(dir, JSON.parse(json)), seq, still))();
    // 실패한 내용은 버리지 않는다 — 다음 화면이 폴더를 읽을 때나 앱을 끌 때(flushPending) 한 번 더 쓴다
    const done = job.then(() => { if (still()) pendingJson.delete(dir); }).finally(() => { pending.delete(done); });
    pending.add(done);
    return done;
}
// 뒤에서 쓰던 것을 그 자리에서 마저 쓴다 — 폴더를 읽거나(저장 직후 다른 화면으로 가면 예전 내용을 읽음) 파일을 지우고 이름을 바꾸기
// (지운 세이브가 늦게 끝난 쓰기로 되살아남) 전에. 뒤의 쓰기는 번호가 밀려 버려진다
function flushPending() {
    for (const [dir, json] of [...pendingJson]) { try { writeFolder(dir, json); } catch (e) { console.error('saves: could not finish', path.basename(dir), e && e.message); } }
}
// 끝나지 않은 비동기 쓰기를 모두 기다린다 — 앱을 끄기 전(electron/main.js before-quit)
const idle = () => Promise.allSettled([...pending]).then(flushPending);
const pendingCount = () => pending.size || pendingJson.size;
function readText(file) {
    const buf = fs.readFileSync(file);
    return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
}

// ---- 목록 ---- 세이브 파일마다 { meta, raw(목록에 보일 것) } — 바뀌지 않은 파일은 다시 읽지 않는다
const heads = new Map();
function headOf(full, folder, st) {
    const key = `${st.size}:${st.mtimeMs}`, had = heads.get(full);
    if (had && had.key === key) return had;
    const obj = folder ? savedir.readMain(full) : JSON.parse(readText(full));
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    const m = obj.__hemiSlot, now = { key, meta: m && typeof m === 'object' ? m : {}, raw: cardOf(obj) };
    heads.set(full, now);
    return now;
}
// 폴더의 세이브 목록 → { initialized, dir, slots: [{ meta, card }] }  상태는 load로 하나씩
function list(ns) {
    flushPending();
    const dir = nsDir(ns), c = new Map();
    cache.set(ns, c);
    if (!fs.existsSync(path.join(dir, MARKER))) return { initialized: false, slots: [], dir };
    const slots = [], ids = new Set(), names = fs.readdirSync(dir);
    // 세이브가 하나도 없는 미리보기 · 로고 폴더는 치운다 (예전에는 앱을 열 때마다 빈 폴더를 버전마다 만들었다)
    if (ns && names.length === 1) { try { fs.unlinkSync(path.join(dir, MARKER)); fs.rmdirSync(dir); } catch (e) { /* 그대로 둔다 */ } return { initialized: true, slots, dir }; }
    for (const f of names) {
        const full = path.join(dir, f);
        let st, head, folder = false;
        try {
            st = fs.statSync(full);
            if (st.isDirectory()) { if (!savedir.is(full)) continue; folder = true; st = fs.statSync(path.join(full, savedir.MAIN)); }
            else if (!/\.(hemi|json)$/i.test(f)) continue;
            head = headOf(full, folder, st);
        }
        catch (e) { if (folder) console.warn('save folder skipped:', f, e && e.message); continue; } // 세이브가 아닌 파일 · 깨진 파일은 건너뜀
        if (!head) continue;
        const stem = folder ? f : f.replace(/\.(hemi|json)$/i, '');
        // 탐색기에서 파일(폴더) 이름을 바꿨으면 그 이름으로
        const name = head.meta.name != null && safeName(head.meta.name) === stem ? head.meta.name : stem;
        let id = typeof head.meta.id === 'string' && head.meta.id ? head.meta.id : 'file_' + sha1(f).slice(0, 12);
        while (ids.has(id)) id = 'file_' + sha1(id + f).slice(0, 12); // 파일을 복사해 둔 경우
        ids.add(id);
        const mtime = st.mtime.toISOString(), meta = { ...head.meta, id, name, createdAt: head.meta.createdAt || mtime, savedAt: head.meta.savedAt || mtime };
        delete meta.isAutosave; delete meta.state;
        slots.push({ meta, card: folder ? cardOf(head.raw, v => savedir.textOf(full, v)) : head.raw });
        // .json(예전에 내보낸 파일)은 다음 전체 쓰기 때 폴더로 바꾼다
        c.set(id, { file: f, folder, name, meta, ...(folder || /\.hemi$/i.test(f) ? null : { sig: '' }) });
    }
    slots.sort((a, b) => String(a.meta.createdAt).localeCompare(String(b.meta.createdAt)));
    return { initialized: true, slots, dir };
}
const entries = ns => { if (!cache.has(ns)) list(ns); return cache.get(ns); };
// 세이브 하나의 상태 (객체)
function stateOf(ns, e) {
    const full = path.join(nsDir(ns), e.file), { __hemiSlot, ...state } = e.folder ? savedir.read(full) : JSON.parse(readText(full));
    return state;
}
// 세이브 하나의 상태 JSON 글자 — 여는 세이브만 읽는다. 없는 세이브면 null, 읽지 못하면 오류
function load(ns, id) {
    flushPending();
    const e = entries(ns).get(id);
    return e ? JSON.stringify(stateOf(ns, e)) : null;
}
// 전체 쓰기에서 "그대로인 세이브"를 가리려고 — 지금 파일 내용의 sha1
function sigOf(ns, e) {
    if (e.sig === undefined) { try { e.sig = sha1(fileJson({ ...e.meta, state: stateOf(ns, e) })); } catch (err) { e.sig = ''; } }
    return e.sig;
}

const discard = p => { savedir.forget(p); heads.delete(p); trash(p); };
// 처음 쓰는 폴더면 표시 파일과 함께 만든다
function ready(dir) {
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(path.join(dir, MARKER))) fs.writeFileSync(path.join(dir, MARKER), JSON.stringify({ app: 'Hemicycle', v: 1 }));
}
// 우리 것이 아닌 폴더(다른 저장 공간 · 읽지 못한 세이브 · 사용자가 만든 폴더)의 이름 — 덮지 않는다
function foreign(dir, c) {
    const mine = new Set([...c.values()].map(e => e.file.toLowerCase()));
    return new Set(fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !mine.has(e.name.toLowerCase())).map(e => e.name.toLowerCase()));
}
// 페이지가 세이브 목록(JSON 글자)을 통째로 저장할 때 (브라우저 저장소에 있던 세이브를 옮겨 담기 등) — 바뀐 세이브만 파일로 쓰고, 이름이 바뀌면 파일 이름도, 없어진 세이브는 휴지통으로
function write(ns, text) {
    flushPending();
    const slots = JSON.parse(text || '[]');
    if (!Array.isArray(slots)) throw failure('badList', 'not a save list');
    const dir = nsDir(ns);
    if (ns && !slots.length && !fs.existsSync(path.join(dir, MARKER))) return { ok: true, written: 0 }; // 세이브가 없는 저장 공간의 폴더는 만들지 않는다
    ready(dir);
    const c = entries(ns), used = foreign(dir, c), plan = [];
    // 목록에는 있는데 내용이 없는 세이브(읽지 못한 것)는 지운 것이 아니다 — 파일을 그대로 둔다
    const unread = slots.filter(s => s && typeof s === 'object' && s.id && !s.state).map(s => s.id);
    unread.forEach(id => { if (c.has(id)) used.add(c.get(id).file.replace(/\.(hemi|json)$/i, '').toLowerCase()); });
    for (const slot of slots) {
        if (!slot || typeof slot !== 'object' || !slot.id || !slot.state) continue;
        let file = uniqueStem(slot.name, used);
        if (!ns && SUBDIR_RE.test(file)) file = uniqueStem(slot.name, used);
        const json = fileJson(slot), sig = sha1(json), prev = c.get(slot.id);
        // 내용이 그대로인 예전 .hemi는 그대로 둔다 — 다음에 저장할 때 폴더로 바뀐다
        const same = !!prev && sigOf(ns, prev) === sig && (prev.folder ? prev.file === file : prev.file.replace(/\.(hemi|json)$/i, '') === file);
        plan.push({ slot, file: same ? prev.file : file, json, sig, prev, same });
    }
    const metaOf = ({ state, ...meta }) => meta;
    const claimed = new Set(plan.map(p => p.file.toLowerCase()));
    let written = 0;
    for (const { slot, file, json, sig, prev, same } of plan) {
        if (same) { prev.name = slot.name; prev.meta = metaOf(slot); continue; }
        const to = path.join(dir, file), moved = prev && prev.file !== file && !claimed.has(prev.file.toLowerCase());
        // 이름만 바뀐 세이브는 폴더째 옮긴다 (안에 따로 넣어 둔 파일도 함께). 안 되면 새로 쓰고 예전 것은 휴지통으로
        const carried = moved && prev.folder && !fs.existsSync(to) && savedir.rename(path.join(dir, prev.file), to);
        writeFolder(to, json);
        written++;
        if (moved && !carried) discard(path.join(dir, prev.file));
        c.set(slot.id, { file, sig, name: slot.name, meta: metaOf(slot), folder: true });
    }
    const keep = new Set(plan.map(p => p.slot.id).concat(unread));
    for (const [id, ent] of [...c]) {
        if (keep.has(id)) continue;
        if (!claimed.has(ent.file.toLowerCase())) discard(path.join(dir, ent.file));
        c.delete(id);
    }
    return { ok: true, written };
}

// ---- 세이브 하나 ---- 그 세이브의 폴더 하나만 쓴다: 저장 · 새 세이브 · 이름 바꾸기 · 예전 .hemi를 폴더로 바꾸기
// 페이지가 준 글자(세이브 정보 JSON · 상태 JSON)를 그대로 이어 붙인다 — write()가 만드는 내용과 글자까지 같다.
// later: 늘 하는 저장(이름 · 폴더가 그대로)은 뒤에서 쓰고 약속(Promise)을 돌려준다. 폴더를 새로 만들거나 옮겨야 하면 그 자리에서
function put(ns, metaJson, stateJson, later) {
    const meta = JSON.parse(metaJson);
    if (!meta || typeof meta !== 'object' || Array.isArray(meta) || typeof meta.id !== 'string' || !meta.id || 'state' in meta) throw failure('badList', 'not a save');
    if (typeof stateJson !== 'string' || stateJson[0] !== '{' || stateJson[stateJson.length - 1] !== '}') throw failure('badList', 'not a save state');
    const dir = nsDir(ns);
    ready(dir);
    const c = entries(ns), prev = c.get(meta.id), slot = JSON.stringify(meta);
    const json = stateJson.includes('"__hemiSlot":') ? JSON.stringify({ ...JSON.parse(stateJson), __hemiSlot: meta }) : `${stateJson.slice(0, -1)}${stateJson.length > 2 ? ',' : ''}"__hemiSlot":${slot}}`;
    const done = { ok: true, written: 1 };
    if (prev && prev.folder && prev.name === meta.name) {
        const to = path.join(dir, prev.file);
        Object.assign(prev, { meta, sig: undefined });
        if (later) return writeFolderAsync(to, json).then(() => done);
        writeFolder(to, json);
        return done;
    }
    flushPending();
    const used = foreign(dir, c);
    c.forEach((e, id) => { if (id !== meta.id) used.add((e.folder ? e.file : e.file.replace(/\.(hemi|json)$/i, '')).toLowerCase()); });
    let file = uniqueStem(meta.name, used);
    if (!ns && SUBDIR_RE.test(file)) file = uniqueStem(meta.name, used);
    const to = path.join(dir, file), from = prev && path.join(dir, prev.file), moved = prev && prev.file !== file, onlyCase = moved && prev.file.toLowerCase() === file.toLowerCase();
    // 이름만 바뀐 세이브는 폴더째 옮긴다 (안에 따로 넣어 둔 파일도 함께). 안 되면 새로 쓰고 예전 것은 휴지통으로
    const carried = moved && prev.folder && (onlyCase || !fs.existsSync(to)) && savedir.rename(from, to);
    if (carried) prev.file = file;
    writeFolder(to, json);
    if (moved && !carried && !onlyCase) discard(from);
    c.set(meta.id, { file, folder: true, name: meta.name, meta });
    return done;
}
function rename(ns, id, name) {
    const text = load(ns, id);
    if (text == null) throw failure('missing', 'no such save');
    return put(ns, JSON.stringify({ ...entries(ns).get(id).meta, name: String(name) }), text);
}
// 지우기 — 휴지통으로
function remove(ns, ids) {
    flushPending();
    const c = entries(ns), dir = nsDir(ns);
    let removed = 0;
    for (const id of ids) { const e = c.get(id); if (!e) continue; discard(path.join(dir, e.file)); c.delete(id); removed++; }
    return { ok: true, removed };
}

// 저장 폴더를 쓸 수 있는지 (Program Files처럼 관리자 권한이 필요한 곳은 보통 안 됨)
function writable(dir) {
    try {
        fs.mkdirSync(dir, { recursive: true });
        const t = path.join(dir, `.hemicycle-test-${process.pid}`);
        fs.writeFileSync(t, 'ok'); fs.unlinkSync(t);
        return true;
    } catch (e) { return false; }
}
// 저장 폴더 바꾸기 — 지금 폴더의 세이브(본 게임 · 하위 폴더)를 새 폴더로 옮긴다 (이름이 겹치면 " (2)")
function moveTo(next) {
    flushPending();
    next = path.resolve(next);
    if (!writable(next)) return { ok: false, code: 'notWritable', error: 'folder is not writable: ' + next };
    const prev = base;
    if (prev && path.resolve(prev) !== next && fs.existsSync(prev)) {
        const subs = [''].concat(fs.readdirSync(prev).filter(d => SUBDIR_RE.test(d) && !savedir.is(path.join(prev, d)) && fs.statSync(path.join(prev, d)).isDirectory()));
        for (const sub of subs) {
            const from = sub ? path.join(prev, sub) : prev, to = sub ? path.join(next, sub) : next;
            if (!fs.existsSync(path.join(from, MARKER))) continue;
            fs.mkdirSync(to, { recursive: true });
            const used = new Set(fs.readdirSync(to).map(f => f.toLowerCase()));
            for (const f of fs.readdirSync(from)) {
                const isDir = savedir.is(path.join(from, f));
                if (!isDir && !/\.(hemi|json)$/i.test(f)) continue;
                const stem = isDir ? f : f.replace(/\.(hemi|json)$/i, ''), ext = f.slice(stem.length);
                let g = f;
                for (let i = 2; used.has(g.toLowerCase()); i++) g = `${stem} (${i})${ext}`;
                used.add(g.toLowerCase());
                try { fs.renameSync(path.join(from, f), path.join(to, g)); }
                catch (e) { fs.cpSync(path.join(from, f), path.join(to, g), { recursive: true }); fs.rmSync(path.join(from, f), { recursive: true }); }
            }
            if (!fs.existsSync(path.join(to, MARKER))) fs.copyFileSync(path.join(from, MARKER), path.join(to, MARKER));
            try { fs.unlinkSync(path.join(from, MARKER)); } catch (e) { /* 없음 */ }
        }
    }
    base = next;
    cache.clear(); heads.clear(); savedir.clear();
    return { ok: true, dir: base };
}

function init(opts) {
    defaultDir = opts.defaultDir;
    if (opts.trash) trash = opts.trash;
    base = opts.dir && writable(opts.dir) ? path.resolve(opts.dir) : defaultDir();
}
const getDir = () => base;
const isDefault = () => path.resolve(base) === path.resolve(defaultDir());

// 오류 → 페이지에 넘길 code (fs 오류는 원인별로)
function codeOf(e) {
    if (e && e.saveCode) return e.saveCode;
    const c = e && e.code;
    if (c === 'EACCES' || c === 'EPERM' || c === 'EROFS') return 'noPermission';
    if (c === 'ENOSPC' || c === 'EDQUOT') return 'diskFull';
    if (c === 'EBUSY') return 'busy';
    if (c === 'ENOENT' || c === 'ENOTDIR') return 'missing';
    return 'failed';
}

module.exports = { safeName, codeOf, init, list, load, put, rename, remove, write, idle, pendingCount, moveTo, getDir, isDefault, defaultDir: () => defaultDir(), subdirOf };
