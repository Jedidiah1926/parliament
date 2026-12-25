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
