// 내장 프리셋 줄이기 — 같은 사진이 의원 · 인물 · 당대표 칸에 되풀이해 들어 있는 것을 한 번만 적는다 (사진 품질은 그대로).
//   node tools/pack-presets.js [이름 …]      이미 만든 presets/*.js를 다시 묶는다. 새 프리셋은 tools/make-preset.js가 알아서 묶는다
// 꼴: 상태 맨 앞에 "$same": [긴 글자 …], 쓰는 자리에는 "\u0001번호". 푸는 쪽은 js/presets.js의 unpack
const fs = require('fs'), path = require('path');
const MIN = 400, MARK = '\u0001';

function pack(state) {
    const seen = new Map();
    const walk = (v, f) => { if (typeof v === 'string') f(v); else if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v === 'object') Object.values(v).forEach(x => walk(x, f)); };
    walk(state, s => { if (s.length >= MIN) seen.set(s, (seen.get(s) || 0) + 1); });
    const same = [...seen].filter(([, n]) => n > 1).map(([s]) => s), at = new Map(same.map((s, i) => [s, MARK + i]));
    if (!same.length) return state;
    const swap = v => (typeof v === 'string' ? at.get(v) || v : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v);
    return { $same: same, ...swap(state) };
}
function unpack(state) {
    const same = state && state.$same; if (!Array.isArray(same)) return state;
    const back = v => { if (typeof v === 'string') return v.charCodeAt(0) === 1 ? same[Number(v.slice(1))] : v; if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = back(v[i]); return v; } if (v && typeof v === 'object') { for (const k in v) v[k] = back(v[k]); } return v; };
    delete state.$same; return back(state);
}
module.exports = { pack, unpack };

if (require.main === module) {
    const dir = path.join(__dirname, '..', 'presets'), want = process.argv.slice(2);
    fs.readdirSync(dir).filter(f => f.endsWith('.js') && !/^maps/.test(f) && (!want.length || want.includes(f.replace(/\.js$/, '')))).forEach(f => {
        const p = path.join(dir, f), text = fs.readFileSync(p, 'utf8'), m = /window\.HEMI_PRESET_DATA\['[^']+'\] = /.exec(text), i = m.index + m[0].length, j = text.lastIndexOf(';');
        const state = unpack(JSON.parse(text.slice(i, j))), before = JSON.stringify(state), packed = pack(JSON.parse(before));
        if (JSON.stringify(unpack(JSON.parse(JSON.stringify(packed)))) !== before) throw new Error(f + ': 풀었을 때 원본과 다릅니다');
        fs.writeFileSync(p, text.slice(0, i) + JSON.stringify(packed) + text.slice(j));
        console.log(`'presets/${f}': ${fs.statSync(p).size},  (${(text.length / 1e6).toFixed(1)} → ${(fs.statSync(p).size / 1e6).toFixed(1)} MB)`);
    });
}
