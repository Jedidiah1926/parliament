// ===== 데스크톱 앱 세이브 폴더 — 세이브를 앱 데이터(브라우저 저장소)가 아니라 정한 폴더의 .hemi 파일로 =====
// 기본 위치: 문서\Hemicycle\Saves (설정 › 기타 설정 › 저장 위치에서 바꿈)
//   세이브 하나 = 파일 하나 "<세이브 이름>.hemi" (gzip으로 압축한 상태 JSON — "파일로 저장"과 같은 형식이라 불러오기로도 열림)
//   파일 안 __hemiSlot에 세이브 정보(id · 이름 · 만든/저장한 시각)를 넣어 두어, 다시 읽을 때 같은 세이브로 이어진다
//   본 게임은 폴더 바로 아래, 미리보기(티저)는 "Teaser 1.6.N", 로고 제작은 "로고" 하위 폴더
//   폴더가 원본 — 페이지를 열 때 폴더를 읽어 브라우저 저장소(작업용 사본)를 덮고, 저장할 때마다 바뀐 세이브만 파일로 쓴다.
//   탐색기에서 넣은 .hemi · .json 파일은 다음에 열 때 세이브로 보이고, 게임에서 지운 세이브는 휴지통으로 간다.
//   처음 쓰는 폴더(표시 파일 .hemicycle이 없음)는 그때까지 브라우저 저장소에 있던 세이브를 그대로 옮겨 담는다.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const MARKER = '.hemicycle';
const SAVE_EXT = '.hemi';
let base = null;            // 지금 저장 폴더
let defaultDir = () => '';  // 기본 저장 폴더 (init에서 받음)
let trash = p => { try { fs.unlinkSync(p); } catch (e) { /* 없음 */ } };
const cache = new Map();    // 저장 공간 → Map(세이브 id → { file, sig, name })
const BIG_SAVE_CHARS = 1024 * 1024;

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
function uniqueFile(name, used) {
    let f = safeName(name) + SAVE_EXT;
    for (let i = 2; used.has(f.toLowerCase()); i++) f = `${safeName(name)} (${i})${SAVE_EXT}`;
    used.add(f.toLowerCase());
    return f;
}
// 세이브 → 파일 내용(JSON 글자). 세이브 정보는 state 안의 __hemiSlot에
function fileJson(slot) {
    const { state, ...meta } = slot;
    return JSON.stringify({ ...(state && typeof state === 'object' ? state : {}), __hemiSlot: meta });
}
// 무손실. 작은 세이브는 가장 작게, 큰 세이브(대부분 사진 — 더 줄지 않음)는 빠르게: 6.7MB 세이브에서 9단계 450ms → 1단계 134ms, 파일은 3.6% 커짐 (v1.7.1 측정)
const gzipLevel = json => ({ level: json.length > BIG_SAVE_CHARS ? 1 : 9 });
// 파일마다 마지막으로 부탁받은 쓰기 번호 — 늦게 끝난 예전 쓰기(비동기)가 새 내용을 덮지 않게 한다
let writeSeq = 0;
const latestWrite = new Map();
function writeAtomic(file, json) {
    latestWrite.set(file, ++writeSeq);
    pendingJson.delete(file);
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, zlib.gzipSync(Buffer.from(json, 'utf8'), gzipLevel(json)));
    fs.renameSync(tmp, file);
}
// 논블로킹 쓰기 (v1.7.2) — 압축 · 파일 쓰기를 Node의 백그라운드 스레드에서 해서 메인 프로세스(모든 창)가 멈추지 않는다.
// 끝나기 전에 같은 파일에 더 새 쓰기가 들어오면(동기든 비동기든) 이 쓰기는 버린다. 마지막 이름 바꾸기만 동기로 —
// 확인과 바꾸기 사이에 다른 쓰기가 끼어들 수 없게.
const gzipAsync = (buf, opts) => new Promise((res, rej) => zlib.gzip(buf, opts, (e, out) => (e ? rej(e) : res(out))));
const pending = new Set();
const pendingJson = new Map(); // 파일 → 아직 다 못 쓴 내용
function writeAtomicAsync(file, json) {
    const seq = ++writeSeq;
    latestWrite.set(file, seq);
    pendingJson.set(file, json);
    const tmp = `${file}.${seq}.tmp`;
    const job = (async () => {
        const gz = await gzipAsync(Buffer.from(json, 'utf8'), gzipLevel(json));
        if (latestWrite.get(file) !== seq) return false; // 그사이 더 새 쓰기가 들어옴
        await fs.promises.writeFile(tmp, gz);
        if (latestWrite.get(file) !== seq) { fs.promises.unlink(tmp).catch(() => {}); return false; }
        fs.renameSync(tmp, file);
        return true;
    })();
    const done = job.catch(e => { fs.promises.unlink(tmp).catch(() => {}); throw e; }).finally(() => { pending.delete(done); if (latestWrite.get(file) === seq) pendingJson.delete(file); });
    pending.add(done);
    return done;
}
// 뒤에서 쓰던 것을 그 자리에서 마저 쓴다 — 폴더를 읽거나(저장 직후 다른 화면으로 가면 예전 내용을 읽음) 파일을 지우고 이름을 바꾸기
// (지운 세이브가 늦게 끝난 쓰기로 되살아남) 전에. 뒤의 쓰기는 번호가 밀려 버려진다
function flushPending() {
    for (const [file, json] of [...pendingJson]) writeAtomic(file, json);
}
// 끝나지 않은 비동기 쓰기를 모두 기다린다 — 앱을 끄기 전(electron/main.js before-quit)
const idle = () => Promise.allSettled([...pending]);
const pendingCount = () => pending.size;
function readText(file) {
    const buf = fs.readFileSync(file);
    return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
}

// 폴더의 세이브 읽기 → { initialized, slots }
function read(ns) {
    flushPending();
    const dir = nsDir(ns);
    const c = new Map();
    cache.set(ns, c);
    if (!fs.existsSync(path.join(dir, MARKER))) return { initialized: false, slots: [], dir };
    const slots = [], ids = new Set();
    for (const f of fs.readdirSync(dir)) {
        if (!/\.(hemi|json)$/i.test(f)) continue;
        const full = path.join(dir, f);
        let obj, st;
        try { st = fs.statSync(full); if (!st.isFile()) continue; obj = JSON.parse(readText(full)); }
        catch (e) { continue; } // 세이브가 아닌 파일 · 깨진 파일은 건너뜀
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
        const { __hemiSlot: meta0, ...state } = obj;
        const meta = meta0 && typeof meta0 === 'object' ? { ...meta0 } : {};
        const stem = f.replace(/\.(hemi|json)$/i, '');
        // 탐색기에서 파일 이름을 바꿨으면 그 이름으로
        const name = meta.name != null && safeName(meta.name) === stem ? meta.name : stem;
        let id = typeof meta.id === 'string' && meta.id ? meta.id : 'file_' + sha1(f).slice(0, 12);
        while (ids.has(id)) id = 'file_' + sha1(id + f).slice(0, 12); // 파일을 복사해 둔 경우
        ids.add(id);
        const mtime = st.mtime.toISOString();
        const slot = { ...meta, id, name, createdAt: meta.createdAt || mtime, savedAt: meta.savedAt || mtime, state };
        delete slot.isAutosave;
        slots.push(slot);
        c.set(id, { file: f, sig: /\.hemi$/i.test(f) ? sha1(fileJson(slot)) : '', name });
    }
    slots.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return { initialized: true, slots, dir };
}

// 페이지가 세이브 목록(JSON 글자)을 저장할 때 — 바뀐 세이브만 파일로 쓰고, 이름이 바뀌면 파일 이름도, 없어진 세이브는 휴지통으로
function write(ns, text) {
    flushPending();
    const slots = JSON.parse(text || '[]');
    if (!Array.isArray(slots)) throw failure('badList', 'not a save list');
    const dir = nsDir(ns);
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(path.join(dir, MARKER))) fs.writeFileSync(path.join(dir, MARKER), JSON.stringify({ app: 'Hemicycle', v: 1 }));
    if (!cache.has(ns)) read(ns);
    const c = cache.get(ns);
    const used = new Set(), plan = [];
    for (const slot of slots) {
        if (!slot || typeof slot !== 'object' || !slot.id || !slot.state) continue;
        plan.push({ slot, file: uniqueFile(slot.name, used) });
    }
    const claimed = new Set(plan.map(p => p.file.toLowerCase()));
    let written = 0;
    for (const { slot, file } of plan) {
        const json = fileJson(slot), sig = sha1(json), prev = c.get(slot.id);
        if (prev && prev.file === file && prev.sig === sig) { prev.name = slot.name; continue; }
        writeAtomic(path.join(dir, file), json);
        written++;
        if (prev && prev.file !== file && !claimed.has(prev.file.toLowerCase())) trash(path.join(dir, prev.file));
        c.set(slot.id, { file, sig, name: slot.name });
    }
    const keep = new Set(plan.map(p => p.slot.id));
    for (const [id, ent] of [...c]) {
        if (keep.has(id)) continue;
        if (!claimed.has(ent.file.toLowerCase())) trash(path.join(dir, ent.file));
        c.delete(id);
    }
    return { ok: true, written };
}

// 세이브 하나의 상태만 바뀌었을 때 — 그 파일 하나만 쓴다 (v1.7.1).
// write()는 저장할 때마다 목록 전체를 읽고 모든 세이브를 다시 글자로 만들어 견줘서, 세이브가 크거나 많으면 저장마다 그만큼 멈췄다.
// 여기서는 페이지가 준 글자(세이브 정보 JSON · 상태 JSON)를 그대로 이어 붙여 쓴다 — write()가 만드는 파일 내용과 글자까지 같다.
// 이름이 바뀌었거나 처음 보는 세이브 · 폴더처럼 파일 이름을 새로 정해야 하는 경우는 하지 않고 { fallback: true } — 부르는 쪽이 write()로.
function writeSlot(ns, metaJson, stateJson) {
    const meta = JSON.parse(metaJson);
    if (!meta || typeof meta !== 'object' || Array.isArray(meta) || !meta.id) return { ok: false, fallback: true };
    if (typeof stateJson !== 'string' || stateJson.length < 3 || stateJson[0] !== '{' || stateJson[stateJson.length - 1] !== '}') return { ok: false, fallback: true };
    if ('state' in meta || stateJson.includes('"__hemiSlot":')) return { ok: false, fallback: true };
    const c = cache.get(ns), prev = c && c.get(meta.id);
    if (!prev || prev.name !== meta.name || !prev.file.endsWith(SAVE_EXT)) return { ok: false, fallback: true };
    const dir = nsDir(ns);
    if (!fs.existsSync(path.join(dir, MARKER))) return { ok: false, fallback: true };
    const json = `${stateJson.slice(0, -1)},"__hemiSlot":${JSON.stringify(meta)}}`;
    writeAtomic(path.join(dir, prev.file), json);
    c.set(meta.id, { file: prev.file, sig: sha1(json), name: meta.name });
    return { ok: true, written: 1 };
}
// writeSlot의 논블로킹 판 — 확인은 그 자리에서, 압축 · 쓰기는 뒤에서. 쓰기가 실패하면 기억해 둔 내용(sig)을 지워
// 다음 전체 쓰기(write)가 이 파일을 다시 쓰게 한다
async function writeSlotAsync(ns, metaJson, stateJson) {
    const meta = JSON.parse(metaJson);
    if (!meta || typeof meta !== 'object' || Array.isArray(meta) || !meta.id) return { ok: false, fallback: true };
    if (typeof stateJson !== 'string' || stateJson.length < 3 || stateJson[0] !== '{' || stateJson[stateJson.length - 1] !== '}') return { ok: false, fallback: true };
    if ('state' in meta || stateJson.includes('"__hemiSlot":')) return { ok: false, fallback: true };
    const c = cache.get(ns), prev = c && c.get(meta.id);
    if (!prev || prev.name !== meta.name || !prev.file.endsWith(SAVE_EXT)) return { ok: false, fallback: true };
    const dir = nsDir(ns);
    if (!fs.existsSync(path.join(dir, MARKER))) return { ok: false, fallback: true };
    const json = `${stateJson.slice(0, -1)},"__hemiSlot":${JSON.stringify(meta)}}`;
    const entry = { file: prev.file, sig: sha1(json), name: meta.name };
    c.set(meta.id, entry);
    try { await writeAtomicAsync(path.join(dir, prev.file), json); }
    catch (e) { if (c.get(meta.id) === entry) c.set(meta.id, { ...entry, sig: '' }); throw e; }
    return { ok: true, written: 1 };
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
        const subs = [''].concat(fs.readdirSync(prev).filter(d => /^(Teaser 1\.\d\.\d{1,2}|로고)$/.test(d) && fs.statSync(path.join(prev, d)).isDirectory()));
        for (const sub of subs) {
            const from = sub ? path.join(prev, sub) : prev, to = sub ? path.join(next, sub) : next;
            if (!fs.existsSync(path.join(from, MARKER))) continue;
            fs.mkdirSync(to, { recursive: true });
            const used = new Set(fs.readdirSync(to).map(f => f.toLowerCase()));
            for (const f of fs.readdirSync(from)) {
                if (!/\.(hemi|json)$/i.test(f)) continue;
                const stem = f.replace(/\.(hemi|json)$/i, ''), ext = f.slice(stem.length);
                let g = f;
                for (let i = 2; used.has(g.toLowerCase()); i++) g = `${stem} (${i})${ext}`;
                used.add(g.toLowerCase());
                try { fs.renameSync(path.join(from, f), path.join(to, g)); }
                catch (e) { fs.copyFileSync(path.join(from, f), path.join(to, g)); fs.unlinkSync(path.join(from, f)); }
            }
            if (!fs.existsSync(path.join(to, MARKER))) fs.copyFileSync(path.join(from, MARKER), path.join(to, MARKER));
            try { fs.unlinkSync(path.join(from, MARKER)); } catch (e) { /* 없음 */ }
        }
    }
    base = next;
    cache.clear();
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

module.exports = { codeOf, init, read, write, writeSlot, writeSlotAsync, idle, pendingCount, moveTo, getDir, isDefault, defaultDir: () => defaultDir(), subdirOf };
