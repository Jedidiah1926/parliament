// ===== 폰트 모드 — 폴더 하나에 폰트 파일(.ttf · .otf · .woff · .woff2)을 넣은 것 (굵기마다 파일 하나씩이어도 됨) =====
// 설정 › 폰트의 "폰트 파일 넣기"도 여기로 모드 폴더에 폴더를 만들어 넣는다 — 그 폴더가 그대로 창작마당 아이템이 된다.
//   hemicycle-item.json (선택): { "type": "font", "title": "…", "author": "…", "sizeAdjust": 100,
//                                 "files": ["Regular.ttf", { "file": "Bold.ttf", "weight": 700, "style": "normal" }] }
// 적지 않은 굵기 · 기울임은 폰트 파일 안의 정보로, 그것도 없으면 파일 이름으로 정한다.
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const FONT_FILE_RE = /\.(ttf|otf|woff2?)$/i;
const MAX_FONT_BYTES = 60000000; // 한중일 글자가 다 든 폰트는 20~40MB까지 간다
const MAX_FACES = 24;
const NAME_WEIGHTS = [[/thin|hairline/i, 100], [/(extra|ultra)[ _-]?light/i, 200], [/(demi|semi)[ _-]?light/i, 350], [/light/i, 300], [/(semi|demi)[ _-]?bold/i, 600],
    [/(extra|ultra)[ _-]?bold/i, 800], [/black|heavy/i, 900], [/bold/i, 700], [/medium/i, 500]];

// woff2는 표를 모두 이어 붙여 한 번에 압축한다 — 목차의 길이를 더해 가며 자리를 찾는다 (번호로 적힌 표 이름: 5 name · 6 OS/2 · 47 fvar)
const WOFF2_TAGS = { 5: 'name', 6: 'OS/2', 10: 'glyf', 11: 'loca', 47: 'fvar' };
function readWoff2(buf, wanted) {
    let p = 48, at = 0; const where = [], out = {};
    const num = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = buf[p++]; v = v * 128 + (b & 127); if (!(b & 128)) break; } return v; };
    for (let i = 0, n = buf.readUInt16BE(12); i < n; i++) {
        const flag = buf[p++], id = flag & 63, version = flag >> 6;
        let tag = WOFF2_TAGS[id] || '';
        if (id === 63) { tag = buf.toString('latin1', p, p + 4); p += 4; }
        let len = num();
        if (tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0) len = num();
        where.push([tag, at, len]); at += len;
    }
    const all = zlib.brotliDecompressSync(buf.subarray(p, p + buf.readUInt32BE(20)), { maxOutputLength: 200000000 });
    where.forEach(([tag, off, len]) => { if (wanted.includes(tag)) out[tag] = all.subarray(off, off + len); });
    return out;
}
// 폰트 파일의 표 가운데 필요한 것만 꺼낸다
function readTables(buf, wanted) {
    const sig = buf.toString('latin1', 0, 4), out = {};
    if (sig === 'wOF2') return readWoff2(buf, wanted);
    const woff = sig === 'wOFF';
    if (!woff && !['\0\x01\0\0', 'OTTO', 'true'].includes(sig)) return out;
    const n = buf.readUInt16BE(woff ? 12 : 4), start = woff ? 44 : 12, step = woff ? 20 : 16;
    for (let i = 0; i < n; i++) {
        const p = start + i * step, tag = buf.toString('latin1', p, p + 4);
        if (!wanted.includes(tag)) continue;
        const off = buf.readUInt32BE(p + (woff ? 4 : 8)), len = buf.readUInt32BE(p + (woff ? 8 : 12));
        let data = buf.subarray(off, off + len);
        if (woff && len < buf.readUInt32BE(p + 12)) data = zlib.inflateSync(data, { maxOutputLength: 4000000 });
        out[tag] = data;
    }
    return out;
}
function familyName(t) {
    if (!t) return '';
    const count = t.readUInt16BE(2), base = t.readUInt16BE(4), found = [];
    for (let i = 0; i < count; i++) {
        const p = 6 + i * 12, platform = t.readUInt16BE(p), lang = t.readUInt16BE(p + 4), id = t.readUInt16BE(p + 6);
        if (platform !== 3 || (id !== 1 && id !== 16)) continue;
        const raw = Buffer.from(t.subarray(base + t.readUInt16BE(p + 10), base + t.readUInt16BE(p + 10) + t.readUInt16BE(p + 8)));
        if (raw.length % 2) continue;
        // 굵기를 뺀 묶음 이름(16)이 먼저, 그다음 한국어 이름, 그다음 영어 이름
        found.push({ text: raw.swap16().toString('utf16le').trim(), rank: (id === 16 ? 10 : 0) + (lang === 0x412 ? 2 : lang === 0x409 ? 1 : 0) });
    }
    found.sort((a, b) => b.rank - a.rank);
    return found.length ? found[0].text : '';
}
// 폰트 파일 하나 → { family, weight, style } (폰트 파일이 아니면 null) — 같은 파일은 다시 읽지 않는다
const inspected = new Map();
function inspect(file) {
    const stat = fs.statSync(file), key = `${file}|${stat.size}|${stat.mtimeMs}`;
    if (!inspected.has(key)) inspected.set(key, inspectFile(file, stat));
    return inspected.get(key);
}
function inspectFile(file, stat) {
    if (!stat.isFile() || stat.size > MAX_FONT_BYTES || stat.size < 100) return null;
    const buf = fs.readFileSync(file), sig = buf.toString('latin1', 0, 4);
    if (!['\0\x01\0\0', 'OTTO', 'true', 'wOFF', 'wOF2'].includes(sig)) return null;
    const stem = path.basename(file).replace(FONT_FILE_RE, '');
    const guess = NAME_WEIGHTS.find(([re]) => re.test(stem));
    const info = { family: '', weight: String(guess ? guess[1] : 400), style: /italic|oblique/i.test(stem) ? 'italic' : 'normal' };
    try {
        const t = readTables(buf, ['name', 'OS/2', 'fvar']);
        info.family = familyName(t.name).slice(0, 60);
        if (t['OS/2']) {
            const w = t['OS/2'].readUInt16BE(4);
            if (w >= 1 && w <= 1000) info.weight = String(w < 10 ? w * 100 : w);
            if (t['OS/2'].length > 63) info.style = t['OS/2'].readUInt16BE(62) & 0x201 ? 'italic' : 'normal';
        }
        if (t.fvar) { // 굵기가 이어지는 가변 폰트
            const at = t.fvar.readUInt16BE(4), n = t.fvar.readUInt16BE(8), size = t.fvar.readUInt16BE(10);
            for (let i = 0; i < n; i++) {
                const p = at + i * size;
                if (t.fvar.toString('latin1', p, p + 4) !== 'wght') continue;
                const lo = Math.round(t.fvar.readInt32BE(p + 4) / 65536), hi = Math.round(t.fvar.readInt32BE(p + 12) / 65536);
                if (lo >= 1 && hi <= 1000 && lo < hi) info.weight = `${lo} ${hi}`;
            }
        }
    } catch (e) { /* 표가 이상하면 파일 이름으로 정한 값 그대로 */ }
    if (!info.family) info.family = stem.replace(/[-_ ]*(variable(font)?|vf|regular|normal|thin|hairline|(extra|ultra|semi|demi)?[-_ ]?(light|bold)|medium|black|heavy|italic|oblique|\[.*\])+$/i, '').replace(/[_-]+/g, ' ').trim() || stem;
    return info;
}

const inside = (folder, file) => { const rel = path.relative(folder, file); return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel); };
const okWeight = w => /^\d{1,4}( \d{1,4})?$/.test(String(w || '')) && String(w).split(' ').every(n => +n >= 1 && +n <= 1000);

// 폴더 → 폰트 하나 { id, source, itemId, folder, title, author, adjust, faces:[{ url, weight, style }] } (폰트가 없으면 null)
function readFontFolder(folder, base, manifest) {
    let list = Array.isArray(manifest.files) ? manifest.files : manifest.file ? [manifest.file] : null;
    if (!list) { try { list = fs.readdirSync(folder).filter(f => FONT_FILE_RE.test(f)).sort(); } catch (e) { list = []; } }
    const faces = []; let family = '';
    list.slice(0, MAX_FACES).forEach(entry => {
        const spec = entry && typeof entry === 'object' ? entry : { file: entry };
        const name = String(spec.file || ''), file = path.join(folder, name);
        if (!FONT_FILE_RE.test(name) || !inside(folder, file) || !fs.existsSync(file)) return; // 폴더 밖 파일은 읽지 않음
        try {
            const info = inspect(file);
            if (!info) return;
            family = family || info.family;
            faces.push({ url: pathToFileURL(file).href, weight: okWeight(spec.weight) ? String(spec.weight) : info.weight, style: ['normal', 'italic'].includes(spec.style) ? spec.style : info.style });
        } catch (e) { console.warn('폰트 파일을 읽지 못했습니다:', file, e && e.message); }
    });
    if (!faces.length) return null;
    const adjust = Number(manifest.sizeAdjust);
    return { ...base, id: `${base.source}:${base.itemId || base.folder}`, title: String(manifest.title || family || base.folder).slice(0, 80), author: String(manifest.author || '').slice(0, 60),
        adjust: adjust >= 50 && adjust <= 200 ? Math.round(adjust) : 100, faces };
}

// 고른 폰트 파일들을 모드 폴더에 복사한다 — 같은 묶음(가족) 이름끼리 폴더 하나. 넣은 폰트의 id를 돌려준다
function importFiles(files, modsDir, manifestName) {
    const groups = new Map(); let skipped = 0;
    files.forEach(file => {
        let info = null;
        try { info = FONT_FILE_RE.test(file) ? inspect(file) : null; } catch (e) { info = null; }
        if (!info) { skipped++; return; }
        if (!groups.has(info.family)) groups.set(info.family, []);
        groups.get(info.family).push(file);
    });
    const ids = [];
    groups.forEach((list, family) => {
        const safe = 'font-' + (family.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 50) || 'custom');
        let dir = path.join(modsDir, safe), title = family;
        // 같은 이름의 폴더가 이미 있으면 거기에 굵기를 더한다. 폰트가 아닌 폴더면 이름 뒤에 번호를 붙인다
        for (let n = 2; fs.existsSync(dir); n++) {
            let m = null;
            try { m = JSON.parse(fs.readFileSync(path.join(dir, manifestName), 'utf8')); } catch (e) { m = null; }
            if (m && m.type === 'font') { title = m.title || title; break; }
            dir = path.join(modsDir, `${safe} ${n}`);
        }
        fs.mkdirSync(dir, { recursive: true });
        list.forEach(f => fs.copyFileSync(f, path.join(dir, path.basename(f))));
        const manifestFile = path.join(dir, manifestName);
        if (!fs.existsSync(manifestFile)) fs.writeFileSync(manifestFile, JSON.stringify({ type: 'font', title }, null, 2) + '\n');
        ids.push('local:' + path.basename(dir));
    });
    return { ids, skipped };
}

module.exports = { FONT_FILE_RE, inspect, readFontFolder, importFiles };
