// js/presets.js의 SCRIPT_BYTES(로딩 막대가 쓰는 프리셋 크기)가 실제 파일과 맞는지
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
test('프리셋 파일 크기가 js/presets.js에 적힌 값과 같다', () => {
    const src = fs.readFileSync(path.join(root, 'js/presets.js'), 'utf8');
    const listed = Object.fromEntries([...src.matchAll(/^\s+'(presets\/[\w.]+\.js)': (\d+),$/gm)].map(m => [m[1], Number(m[2])]));
    const used = [...new Set([...src.matchAll(/script: '(presets\/[^']+)'/g)].map(m => m[1]))];
    assert.ok(used.length > 0);
    used.forEach(f => assert.equal(listed[f], fs.statSync(path.join(root, f)).size, f));
});

// 같은 사진이 두 번 적힌 프리셋이 없고(용량), 푼 뒤에는 표시가 남지 않는다 — tools/pack-presets.js
test('프리셋의 되풀이되는 사진은 한 번만 적혀 있고 온전히 풀린다', () => {
    const { pack, unpack } = require('../tools/pack-presets.js');
    fs.readdirSync(path.join(root, 'presets')).filter(f => f.endsWith('.js') && !/^maps/.test(f)).forEach(f => {
        const text = fs.readFileSync(path.join(root, 'presets', f), 'utf8'), m = /window\.HEMI_PRESET_DATA\['[^']+'\] = /.exec(text), raw = text.slice(m.index + m[0].length, text.lastIndexOf(';'));
        const state = unpack(JSON.parse(raw)), out = JSON.stringify(state);
        assert.ok(!out.includes('\\u0001'), f); assert.ok(state.parliament.parties.length > 0, f);
        assert.ok(JSON.stringify(pack(JSON.parse(out))).length >= raw.length - 2, `${f}: tools/pack-presets.js로 다시 묶으면 줄어든다`);
    });
});
