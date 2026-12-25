// ===== 세이브 하나 = 폴더 하나 (electron/saves.js가 쓴다) =====
//   <세이브 이름>/
//     save.json   상태 JSON. 그림 자리에는 "hemi-asset:assets/홍길동.webp"처럼 파일 이름만 적힌다
//     assets/     사진 · 로고 · 국기 — 원래 그림 파일 그대로. 같은 그림은 한 번만. 파일을 바꿔치기하면 다음에 열 때 그 그림이 보인다
//     scenario/   세이브에 든 시나리오 · 챌린지 (campaign.data · challenge.data) — 읽기 좋게 줄을 나눈 .json
//     scripts/    시나리오 · 챌린지의 스크립트 코드 (.js · .lua · .py)
// 읽으면 파일 내용을 다시 제자리에 넣어 예전과 똑같은 상태 JSON이 된다 — 게임 코드는 폴더인지 모른다.
// 쓸 때는 바뀐 파일만 쓰고, save.json을 맨 마지막에 이름 바꾸기로 갈아 끼운다 (도중에 꺼져도 예전 세이브가 남는다).
// 우리가 쓴 파일만 지운다 — 사용자가 폴더에 따로 넣은 파일은 그대로 둔다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAIN = 'save.json';
const FLAG = '__hemiFiles'; // save.json에 이 칸이 있으면 파일 이름을 내용으로 바꿔 읽는다
const REF = /^hemi-(asset|text|json|raw):/;
const FILE = /^(assets|scenario|scripts)\/[^/\\:*?"<>|\x00-\x1f]{1,120}$/; // 남이 준 세이브가 폴더 밖의 파일을 가리키지 못하게
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'image/bmp': 'bmp' };
const MIME = { ...Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m])), jpeg: 'image/jpeg' };
const SCRIPT = { js: 'js', lua: 'lua', python: 'py' };
const MAX_FILE = 64 * 1024 * 1024;
const sha1 = s => crypto.createHash('sha1').update(s).digest('hex');
const is = dir => { try { return fs.statSync(path.join(dir, MAIN)).isFile(); } catch (e) { return false; } };

// 세이브 폴더마다: 내용(sha1) → 파일. 한 번 정한 이름은 그대로 쓴다 (정당 이름을 바꿔도 그림을 다시 쓰지 않게)
const tables = new Map();
const tableOf = dir => { let t = tables.get(dir); if (!t) tables.set(dir, t = { byHash: new Map(), files: new Map(), disk: new Set() }); return t; }; // files: 소문자 이름 → 파일 · disk: 이미 써 둔 파일
const forget = dir => { tables.delete(dir); };

// ---- 파일 이름 ---- 누구의 무엇인지 알아볼 수 있게: "홍길동.webp" · "보수당 logo.png"
const clean = s => String(s == null ? '' : s).replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50).replace(/[. ]+$/, '');
function labelOf(owner, key, trail) {
    const m = /^(.*?)_?(?:photo|image|img)$/i.exec(key), what = m ? m[1] : key; // leaderPhoto → leader, photo → ''
    const person = what && owner && typeof owner[what + 'Name'] === 'string' && owner[what + 'Name'];
    if (person && clean(person)) return clean(person);
    const own = owner && [owner.name, owner.title, owner.label, owner.abbr].find(v => typeof v === 'string' && clean(v));
    const named = what && !/^\d+$/.test(what) ? what : '';
    if (own) return clean([clean(own), named].filter(Boolean).join(' '));
    return clean(named || ([...trail].reverse().find(k => !/^\d*$/.test(k)) || '').split(':').pop()) || 'image'; // "district:house:충청북도" → 충청북도
}
function reserve(dir, t, kind, hash, folder, label, ext) {
    const id = kind + hash, had = t.byHash.get(id);
    if (had) return had;
    let rel = `${folder}/${label}.${ext}`;
    // Windows가 쓰지 못하는 이름(con · nul …)은 뒤에 _를 붙인다
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(label.split('.')[0])) rel = `${folder}/${label}_.${ext}`;
    for (let i = 2; t.files.has(rel.toLowerCase()) || fs.existsSync(path.join(dir, rel)); i++) rel = `${folder}/${label} (${i}).${ext}`;
    t.byHash.set(id, rel); t.files.set(rel.toLowerCase(), rel);
    return rel;
}

// 글자 하나 → 그림이면 파일로 빼고(put) 그 이름을, 아니면 그대로
function image(dir, t, s, owner, key, trail, put) {
    if (s.startsWith('data:image/')) {
        const m = /^data:(image\/[a-z+]+);base64,/.exec(s), ext = m && EXT[m[1]];
        if (ext) {
            const b64 = s.slice(m[0].length), hash = sha1(s), had = t.byHash.get('a' + hash);
            if (had) { put(had, () => Buffer.from(b64, 'base64')); return 'hemi-asset:' + had; } // 아는 그림은 풀어 보지 않는다
            const data = Buffer.from(b64, 'base64');
            if (data.length && data.toString('base64') === b64) { const rel = reserve(dir, t, 'a', hash, 'assets', labelOf(owner, key, trail), ext); put(rel, () => data); return 'hemi-asset:' + rel; }
        }
    }
    return REF.test(s) ? 'hemi-raw:' + s : s; // 우연히 같은 모양의 글
}

// ---- 나누기 ---- 상태 → { main: save.json 글자, files: [{ rel, data }] }
function plan(dir, state) {
    // 목록만 보고 아직 열지 않은 세이브 폴더 — 있는 그림 파일부터 알아 둔다 (같은 그림을 "로고 (2)"로 또 쓰지 않게)
    if (!tables.has(dir) && is(dir)) { try { read(dir); } catch (e) { /* 깨진 폴더 — 새로 쓴다 */ } }
    const t = tableOf(dir), files = new Map();
    const put = (rel, data) => { if (!files.has(rel)) files.set(rel, data); };
    // 그대로 되살릴 수 있을 때만 파일로 뺀다
    const text = s => { const b = Buffer.from(s, 'utf8'); return s[0] !== '\ufeff' && b.toString('utf8') === s ? b : null; };
    const str = (s, owner, key, trail) => image(dir, t, s, owner, key, trail, put);
    function walk(v, owner, key, trail) {
        if (typeof v === 'string') return str(v, owner, key, trail);
        if (!v || typeof v !== 'object') return v;
        const next = trail.concat(key);
        if (Array.isArray(v)) return v.map((x, i) => walk(x, v, String(i), next));
        const out = {};
        for (const k of Object.keys(v)) {
            const x = v[k];
            let y;
            if (k === 'code' && typeof x === 'string' && x && SCRIPT[v.lang] && (trail[1] === 'campaign' || trail[1] === 'challenge') && trail[2] === 'data') {
                const b = text(x);
                if (b) { const rel = reserve(dir, t, 't', sha1(v.lang + x), 'scripts', clean(v.name) || clean(v.id) || 'script', SCRIPT[v.lang]); put(rel, () => b); y = 'hemi-text:' + rel; }
            }
            if (y === undefined) y = walk(x, v, k, next);
            // 시나리오 · 챌린지 원본 — 스크립트와 그림을 뺀 나머지를 파일 하나로
            if (k === 'data' && (key === 'campaign' || key === 'challenge') && trail.length === 1 && y && typeof y === 'object' && !Array.isArray(y)) {
                const json = JSON.stringify(y, null, 2) + '\n', b = text(json);
                if (b) { const rel = reserve(dir, t, 'j', sha1(json), 'scenario', clean(x.title || x.name || x.id) || key, 'json'); put(rel, () => b); y = 'hemi-json:' + rel; }
            }
            if (k === '__proto__') Object.defineProperty(out, k, { value: y, enumerable: true, configurable: true, writable: true }); else out[k] = y;
        }
        return out;
    }
    const main = walk(state, null, '', []);
    main[FLAG] = 1;
    return { dir, table: t, main: JSON.stringify(main), files: [...files].map(([rel, data]) => ({ rel, data })) };
}

// ---- 쓰기 ----
const tmpOf = (file, seq) => `${file}.${seq}.tmp`;
// 이미 쓴 파일은 있기만 하면 그대로 둔다 — 하는 동안 탐색기에서 바꿔 넣은 그림을 덮지 않게 (지웠으면 다시 쓴다)
const lack = (p, f) => !p.table.disk.has(f.rel) || !fs.existsSync(path.join(p.dir, f.rel));
// save.json까지 쓴 뒤 — 이제 아무도 쓰지 않는 우리 파일을 지운다
function sweep({ dir, table, files }) {
    const live = new Set(files.map(f => f.rel));
    for (const [low, rel] of [...table.files]) { if (live.has(rel)) continue; try { fs.unlinkSync(path.join(dir, rel)); } catch (e) { /* 이미 없음 */ } table.files.delete(low); table.disk.delete(rel); }
    for (const [id, rel] of [...table.byHash]) if (!live.has(rel)) table.byHash.delete(id);
    for (const sub of ['assets', 'scenario', 'scripts']) { try { fs.rmdirSync(path.join(dir, sub)); } catch (e) { /* 안에 파일이 있음 */ } }
}
function commitSync(p, seq) {
    fs.mkdirSync(p.dir, { recursive: true });
    const put = (rel, data) => { const f = path.join(p.dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(tmpOf(f, seq), data); fs.renameSync(tmpOf(f, seq), f); };
    p.files.forEach(f => { if (lack(p, f)) { put(f.rel, f.data()); p.table.disk.add(f.rel); } });
    put(MAIN, p.main);
    sweep(p);
}
// still(): 이 쓰기가 아직 가장 새것인지. 아니면 버리고 false
async function commit(p, seq, still) {
    await null;
    if (!still()) return false;
    const F = fs.promises, tmps = [], main = path.join(p.dir, MAIN);
    try {
        const need = p.files.filter(f => lack(p, f));
        for (const d of new Set(need.map(f => path.dirname(path.join(p.dir, f.rel))))) if (still()) await F.mkdir(d, { recursive: true });
        const one = async f => { const file = path.join(p.dir, f.rel), tmp = tmpOf(file, seq); tmps.push(tmp); await F.writeFile(tmp, f.data()); if (still()) { fs.renameSync(tmp, file); p.table.disk.add(f.rel); } };
        for (let i = 0; i < need.length && still(); i += 8) await Promise.all(need.slice(i, i + 8).map(one));
        if (still()) { fs.mkdirSync(p.dir, { recursive: true }); const tmp = tmpOf(main, seq); tmps.push(tmp); await F.writeFile(tmp, p.main); if (still()) { fs.renameSync(tmp, main); sweep(p); return true; } }
        return false;
    } finally { tmps.forEach(t => { try { if (fs.existsSync(t)) fs.unlinkSync(t); } catch (e) { /* 다음에 */ } }); }
}

// ---- 읽기 ---- 게임 화면을 옮길 때마다 모든 세이브를 읽으므로, 바뀌지 않은 그림은 기억해 둔 것을 쓴다
const MEMO_MAX = 192 * 1024 * 1024;
const memo = new Map(); let memoSize = 0;
function assetOf(file, st, ext) {
    const key = `${st.size}:${st.mtimeMs}`, had = memo.get(file);
    if (had && had.key === key) return had;
    const url = `data:${MIME[ext]};base64,${fs.readFileSync(file).toString('base64')}`, now = { key, url, hash: sha1(url) };
    if (had) memoSize -= had.url.length;
    if (memoSize + url.length > MEMO_MAX) { memo.clear(); memoSize = 0; }
    memo.set(file, now); memoSize += url.length;
    return now;
}
// 폴더 안의 파일 하나. 같은 이름의 다른 그림 형식(로고.png → 로고.webp)으로 바꿔 넣었으면 그것을 쓴다
function find(dir, rel, shape = FILE) {
    if (!shape.test(rel) || rel.includes('..')) return null;
    const ok = r => { try { const st = fs.lstatSync(path.join(dir, r)); return st.isFile() && st.size <= MAX_FILE ? { rel: r, file: path.join(dir, r), st } : null; } catch (e) { return null; } };
    const hit = ok(rel); if (hit || !rel.startsWith('assets/')) return hit;
    const stem = rel.replace(/\.[^.]+$/, '');
    for (const e of Object.keys(MIME)) { const x = ok(`${stem}.${e}`); if (x) return x; }
    return null;
}
const readMain = dir => JSON.parse(fs.readFileSync(path.join(dir, MAIN), 'utf8').replace(/^\ufeff/, '')); // 그림 자리에 파일 이름이 든 그대로
// 파일 이름이 든 글자 하나를 그 그림(내용)으로 — 세이브 목록의 국기. 폴더 전체를 읽지 않는다
function textOf(dir, v) {
    const m = REF.exec(v), rel = m && v.slice(m[0].length);
    if (!m || m[1] === 'raw') return m ? rel : v;
    const f = m[1] === 'asset' ? find(dir, rel) : null, ext = f && f.rel.split('.').pop().toLowerCase();
    return f && MIME[ext] ? assetOf(f.file, f.st, ext).url : '';
}
function read(dir) {
    const raw = readMain(dir);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !raw[FLAG]) return raw;
    delete raw[FLAG];
    forget(dir); const t = tableOf(dir);
    const keep = (id, rel) => { t.byHash.set(id, rel); t.files.set(rel.toLowerCase(), rel); t.disk.add(rel); };
    const readText = f => fs.readFileSync(f.file, 'utf8').replace(/^\ufeff/, '');
    function back(v, owner) {
        if (typeof v === 'string') {
            const m = REF.exec(v); if (!m) return v;
            const rel = v.slice(m[0].length);
            if (m[1] === 'raw') return rel;
            const f = find(dir, rel);
            if (m[1] === 'json') { if (!f) throw new Error('missing ' + rel); const s = readText(f), o = JSON.parse(s); keep('j' + sha1(s), f.rel); return back(o, null); }
            if (!f) return ''; // 지운 그림 · 스크립트는 빈칸으로
            if (m[1] === 'text') { const s = readText(f); keep('t' + sha1(((owner && owner.lang) || '') + s), f.rel); return s; }
            const ext = f.rel.split('.').pop().toLowerCase(); if (!MIME[ext]) return '';
            const a = assetOf(f.file, f.st, ext); keep('a' + a.hash, f.rel); return a.url;
        }
        if (!v || typeof v !== 'object') return v;
        if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = back(v[i], v); return v; }
        for (const k of Object.keys(v)) { const x = v[k]; if (x && (typeof x === 'object' || typeof x === 'string')) { const y = back(x, v); if (y !== x) v[k] = y; } }
        return v;
    }
    return back(raw, null);
}

function rename(from, to) {
    try { fs.renameSync(from, to); } catch (e) { return false; } // 탐색기 · 백신이 열어 둔 경우
    const t = tables.get(from); if (t) { tables.set(to, t); tables.delete(from); }
    return true;
}
module.exports = { FLAG, REF, MIME, SCRIPT, sha1, clean, tableOf, image, assetOf, find, MAIN, is, plan, commit, commitSync, read, readMain, textOf, rename, forget, clear: () => tables.clear() };
