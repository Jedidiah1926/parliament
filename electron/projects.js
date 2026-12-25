// ===== 메이커 제작물 하나 = 폴더 하나 (페이지 쪽은 js/maker-store.js) =====
//   <저장 폴더>/메이커/시나리오/<제목>/scenario.json   · 챌린지는 <저장 폴더>/메이커/챌린지/<제목>/challenge.json
//     assets/   그림 · scripts/  스크립트 (.js · .lua · .py) · start/  직접 넣은 시작 세이브 (.json)
// 세이브 폴더(savedir.js)와 같은 방식이고, 다른 점은 이름이 고정이라는 것 — 메이커는 고칠 때마다 저장하므로
// 스크립트와 json은 같은 파일에 덮어쓴다. 그 파일을 다른 편집기에서 고쳤으면:
//   - 메이커에서 고치지 않은 파일은 그대로 두고, 화면으로 돌아오면 다시 읽는다 (changed)
//   - 양쪽에서 고쳤으면 바깥에서 고친 것을 "(바깥에서 고침)"으로 남긴 뒤 쓴다
const fs = require('fs');
const path = require('path');
const savedir = require('./savedir');
const saves = require('./saves');

const { FLAG, REF, MIME, SCRIPT, sha1, clean } = savedir;
const KINDS = {
    campaign: { dir: '시나리오', main: 'scenario.json', id: 'cmp', formats: ['hemicycle-campaign@1'] },
    challenge: { dir: '챌린지', main: 'challenge.json', id: 'scn', formats: ['hemicycle-challenge@1', 'hemicycle-scenario@1'] },
};
const FILE = /^(assets|scripts|start)\/[^/\\:*?"<>|\x00-\x1f]{1,120}$/;
const kindOf = kind => { if (!Object.hasOwn(KINDS, kind)) throw new Error('unknown project kind'); return KINDS[kind]; };
const stampOf = file => { try { const st = fs.lstatSync(file); return st.isFile() ? `${st.size}:${st.mtimeMs}` : ''; } catch (e) { return ''; } };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const text = file => fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '');

// "메이커"라는 이름의 세이브가 이미 있으면 그 폴더에 섞지 않는다
function rootOf(base) {
    const alt = path.join(base, '메이커 파일'), dir = path.join(base, '메이커');
    return (fs.existsSync(alt) && !savedir.is(alt)) || savedir.is(dir) ? alt : dir;
}
const dirOf = kind => path.join(rootOf(saves.getDir()), kindOf(kind).dir);
const known = t => t.known || (t.known = new Map()); // 파일 → { stamp, hash } 우리가 마지막으로 읽거나 쓴 모습

// ---- 목록 ----
const heads = new Map(); // json 파일 → { stamp, data } 바뀌지 않은 파일은 다시 읽지 않는다
const indexes = new Map(); // 종류 → Map(id → { folder, title })
function scan(kind) {
    const K = kindOf(kind), dir = dirOf(kind), before = indexes.get(kind) || new Map(), index = new Map(), rows = [], broken = [];
    const names = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name) : [];
    const found = [];
    for (const folder of names) {
        const file = path.join(dir, folder, K.main), stamp = stampOf(file); if (!stamp) continue;
        let h = heads.get(file);
        if (!h || h.stamp !== stamp) {
            h = { stamp, data: null };
            try { const d = JSON.parse(text(file)); if (isObj(d) && K.formats.includes(d.format)) { delete d[FLAG]; h.data = d; } } catch (e) { /* 아래 broken */ }
            heads.set(file, h);
        }
        if (!h.data) { broken.push(folder); for (const [id, e] of before) if (e.folder === folder) index.set(id, e); continue; }
        const own = typeof h.data.id === 'string' ? h.data.id : '', was = own && before.get(own);
        found.push({ folder, own, data: h.data, at: Number(stamp.split(':')[1]), rank: was && was.folder === folder ? 0 : folder === saves.safeName(h.data.title) ? 1 : 2 });
    }
    // 폴더를 복사해 두면 id가 겹친다 — 원래 것이 id를 갖고, 나머지는 폴더 이름으로 새 id를 만든다
    found.sort((a, b) => a.rank - b.rank || (a.folder < b.folder ? -1 : 1));
    const bad = new Set(index.keys());
    for (const f of found) {
        if (bad.has(f.own)) { index.delete(f.own); bad.delete(f.own); }
        const id = f.own && !index.has(f.own) ? f.own : `${K.id}_${sha1(f.folder).slice(0, 12)}`; if (index.has(id)) continue;
        const title = typeof f.data.title === 'string' ? f.data.title : f.folder;
        index.set(id, { folder: f.folder, title });
        rows.push({ id, title, updatedAt: f.at, data: { ...f.data, id } });
    }
    indexes.set(kind, index);
    return { rows, broken };
}
const entry = (kind, id) => (indexes.get(kind) || (scan(kind), indexes.get(kind))).get(id);

// ---- 읽기 ----
function read(dir, K) {
    savedir.forget(dir); const t = savedir.tableOf(dir), k = known(t), file = path.join(dir, K.main), at = stampOf(file), src = fs.readFileSync(file), raw = JSON.parse(src.toString('utf8').replace(/^\ufeff/, ''));
    const keep = (rel, stamp, hash) => { k.set(rel, { stamp, hash }); if (rel !== K.main) { t.files.set(rel.toLowerCase(), rel); t.disk.add(rel); } };
    keep(K.main, at, sha1(src));
    if (!isObj(raw) || !raw[FLAG]) return raw; // 손으로 쓴 json — 파일 이름을 따로 풀지 않는다
    delete raw[FLAG];
    function back(v) {
        if (typeof v === 'string') {
            const m = REF.exec(v); if (!m) return v;
            const rel = v.slice(m[0].length); if (m[1] === 'raw') return rel;
            const f = savedir.find(dir, rel, FILE); if (!f) return m[1] === 'json' ? undefined : ''; // 지운 파일은 빈칸으로
            const stamp = `${f.st.size}:${f.st.mtimeMs}`;
            if (m[1] === 'asset') { const ext = f.rel.split('.').pop().toLowerCase(); if (!MIME[ext]) return ''; const a = savedir.assetOf(f.file, f.st, ext); t.byHash.set('a' + a.hash, f.rel); keep(f.rel, stamp, a.hash); return a.url; }
            const buf = fs.readFileSync(f.file), s = buf.toString('utf8').replace(/^\ufeff/, ''); keep(f.rel, stamp, sha1(buf));
            return m[1] === 'json' ? back(JSON.parse(s)) : s;
        }
        if (Array.isArray(v)) return v.map(back);
        if (!v || typeof v !== 'object') return v;
        for (const key of Object.keys(v)) { const x = v[key], y = back(x); if (y === undefined && x !== undefined) delete v[key]; else if (y !== x) v[key] = y; }
        return v;
    }
    return back(raw);
}

// ---- 쓰기 ----
function build(dir, K, data) {
    const t = savedir.tableOf(dir), images = new Map(), texts = new Map(), used = new Set();
    const put = (rel, d) => { if (!images.has(rel)) images.set(rel, d); };
    const file = (folder, label, ext, body) => { // 그대로 되살릴 수 있을 때만 파일로 뺀다
        const buf = Buffer.from(body, 'utf8'); if (body[0] === '\ufeff' || buf.toString('utf8') !== body) return null;
        const stem = saves.safeName(clean(label) || folder); let rel = `${folder}/${stem}.${ext}`;
        for (let i = 2; used.has(rel.toLowerCase()); i++) rel = `${folder}/${stem} (${i}).${ext}`;
        used.add(rel.toLowerCase()); texts.set(rel, buf); return rel;
    };
    function walk(v, owner, key, trail, inSave) {
        if (typeof v === 'string') return savedir.image(dir, t, v, owner, key, trail, put);
        if (!v || typeof v !== 'object') return v;
        const next = trail.concat(key), out = Array.isArray(v) ? [] : {};
        for (const k of Object.keys(v)) {
            const x = v[k]; let y;
            if (!inSave && k === 'code' && typeof x === 'string' && x && SCRIPT[v.lang]) { const rel = file('scripts', v.name || v.id || 'script', SCRIPT[v.lang], x); if (rel) y = 'hemi-text:' + rel; }
            else if (!inSave && k === 'state' && isObj(x) && (key === 'start' || trail[trail.length - 1] === 'starts')) { const rel = file('start', v.name || v.id || 'start', 'json', JSON.stringify(walk(x, v, k, next, true))); if (rel) y = 'hemi-json:' + rel; }
            if (y === undefined) y = walk(x, v, k, next, inSave);
            if (k === '__proto__') Object.defineProperty(out, k, { value: y, enumerable: true, configurable: true, writable: true }); else out[k] = y;
        }
        return out;
    }
    const main = { [FLAG]: 1, ...walk(data, null, '', [], false) };
    texts.set(K.main, Buffer.from(JSON.stringify(main, null, 2) + '\n', 'utf8'));
    return { t, images, texts };
}
let seq = 0;
function swap(file, buf) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.p${++seq}.tmp`;
    try { fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file); } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* 없음 */ } throw e; }
}
function aside(file) {
    const ext = path.extname(file), stem = file.slice(0, file.length - ext.length);
    let to = `${stem} (바깥에서 고침)${ext}`; for (let i = 2; fs.existsSync(to); i++) to = `${stem} (바깥에서 고침 ${i})${ext}`;
    fs.renameSync(file, to);
}
function write(dir, K, data) {
    fs.mkdirSync(dir, { recursive: true });
    let t = savedir.tableOf(dir);
    if (!known(t).size && stampOf(path.join(dir, K.main))) { try { read(dir, K); } catch (e) { /* 깨진 파일 — 아래에서 따로 남긴다 */ } }
    const p = build(dir, K, data); t = p.t; const k = known(t);
    for (const [rel, body] of p.images) {
        const file = path.join(dir, rel); if (t.disk.has(rel) && fs.existsSync(file)) continue; // 바꿔 넣은 그림을 덮지 않는다
        swap(file, body()); t.disk.add(rel); k.set(rel, { stamp: stampOf(file), hash: '' });
    }
    for (const [rel, buf] of p.texts) { // json은 맨 마지막
        const file = path.join(dir, rel), h = sha1(buf), was = k.get(rel), now = stampOf(file);
        if (now && was && was.hash === h) continue;
        if (now && (!was || was.stamp !== now) && sha1(fs.readFileSync(file)) !== h) aside(file);
        swap(file, buf); k.set(rel, { stamp: stampOf(file), hash: h });
        if (rel !== K.main) { t.files.set(rel.toLowerCase(), rel); t.disk.add(rel); }
    }
    // 아무도 쓰지 않게 된 우리 파일을 지운다 (바깥에서 고친 것은 남긴다)
    for (const [low, rel] of [...t.files]) {
        if (p.images.has(rel) || p.texts.has(rel)) continue;
        const file = path.join(dir, rel), was = k.get(rel); if (was && was.stamp === stampOf(file)) { try { fs.unlinkSync(file); } catch (e) { continue; } }
        t.files.delete(low); t.disk.delete(rel); k.delete(rel);
    }
    for (const [id, rel] of [...t.byHash]) if (!p.images.has(rel)) t.byHash.delete(id);
    for (const sub of ['assets', 'scripts', 'start']) { try { fs.rmdirSync(path.join(dir, sub)); } catch (e) { /* 안에 파일이 있음 */ } }
}

// ---- 페이지가 부르는 것 ----
function list(kind, light) {
    const K = kindOf(kind), { rows, broken } = scan(kind); if (light) return { rows, broken };
    return { rows: rows.flatMap(r => { try { return [{ ...r, data: { ...read(path.join(dirOf(kind), entry(kind, r.id).folder), K), id: r.id } }]; } catch (e) { broken.push(entry(kind, r.id).folder); return []; } }), broken };
}
const titles = kind => scan(kind).rows.map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
function get(kind, id) {
    const K = kindOf(kind), r = scan(kind).rows.find(x => x.id === id); if (!r) return null;
    return { ...r, data: { ...read(path.join(dirOf(kind), entry(kind, id).folder), K), id } };
}
function put(kind, item) {
    const K = kindOf(kind); if (!isObj(item) || typeof item.id !== 'string' || !item.id || !isObj(item.data)) throw new Error('bad project');
    const dir = dirOf(kind), data = { ...item.data, id: item.id }, title = String(data.title || item.title || ''); if (!K.formats.includes(data.format)) data.format = K.formats[0];
    fs.mkdirSync(dir, { recursive: true });
    const had = entry(kind, item.id), free = mine => { const used = new Set(fs.readdirSync(dir).map(f => f.toLowerCase())); if (mine) used.delete(mine.toLowerCase()); const base = saves.safeName(title || K.dir); let f = base; for (let i = 2; used.has(f.toLowerCase()); i++) f = `${base} (${i})`; return f; };
    const ent = had ? { ...had } : { folder: free(), title };
    if (had && had.title !== title) { // 제목이 바뀌었을 때만 — 탐색기에서 직접 바꾼 폴더 이름은 그대로 둔다
        const to = free(had.folder);
        if (to === had.folder || !fs.existsSync(path.join(dir, had.folder)) || savedir.rename(path.join(dir, had.folder), path.join(dir, to))) { ent.folder = to; ent.title = title; } // 못 옮기면(탐색기가 열어 둠) 다음 저장 때 다시
    }
    const full = path.join(dir, ent.folder); write(full, K, data);
    if (Number(item.updatedAt) > 0) { // 목록의 "언제 고쳤나"는 json의 시각 — 옮겨 온 제작물도 원래 시각대로
        const file = path.join(full, K.main), when = new Date(Number(item.updatedAt)); try { fs.utimesSync(file, when, when); known(savedir.tableOf(full)).get(K.main).stamp = stampOf(file); } catch (e) { /* 시각만 다르다 */ }
    }
    indexes.get(kind).set(item.id, ent);
    return true;
}
async function remove(kind, id, trash) {
    const ent = (scan(kind), entry(kind, id)); if (!ent) return true;
    const full = path.join(dirOf(kind), ent.folder); await trash(full); savedir.forget(full); indexes.get(kind).delete(id);
    return true;
}
// 연 뒤로 다른 편집기에서 고쳤는지
function changed(kind, id) {
    const ent = entry(kind, id); if (!ent) return false;
    const dir = path.join(dirOf(kind), ent.folder), k = known(savedir.tableOf(dir));
    return [...k].some(([rel, f]) => f.stamp !== stampOf(path.join(dir, rel)));
}
function openDir() { Object.keys(KINDS).forEach(k => fs.mkdirSync(dirOf(k), { recursive: true })); return rootOf(saves.getDir()); }
// 저장 위치를 바꿀 때 — 제작물 폴더도 새 위치로 (이름이 겹치면 " (2)")
function moveTo(from, to) {
    if (path.resolve(from) === path.resolve(to)) return;
    const a = rootOf(from), b = rootOf(to);
    try {
        for (const K of Object.values(KINDS)) {
            const src = path.join(a, K.dir), dst = path.join(b, K.dir); if (!fs.existsSync(src)) continue;
            fs.mkdirSync(dst, { recursive: true }); const used = new Set(fs.readdirSync(dst).map(f => f.toLowerCase()));
            for (const f of fs.readdirSync(src)) {
                let g = f; for (let i = 2; used.has(g.toLowerCase()); i++) g = `${f} (${i})`; used.add(g.toLowerCase());
                try { fs.renameSync(path.join(src, f), path.join(dst, g)); }
                catch (e) { fs.cpSync(path.join(src, f), path.join(dst, g), { recursive: true, preserveTimestamps: true }); fs.rmSync(path.join(src, f), { recursive: true }); }
            }
            fs.rmdirSync(src);
        }
        if (fs.existsSync(a) && !fs.readdirSync(a).length) fs.rmdirSync(a);
    } finally { indexes.clear(); heads.clear(); savedir.clear(); }
}
module.exports = { list, titles, get, put, remove, changed, openDir, moveTo };
