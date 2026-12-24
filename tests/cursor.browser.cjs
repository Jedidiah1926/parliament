// 커서 (js/cursor.js) — 라이트 · 다크는 직접 그린 한 벌, 손 모양은 없고, 기다리는 고리는 돈다
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/cursor.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    const run = async mode => {
        const p = await (await browser.newContext()).newPage();
        p.on('pageerror', e => errors.push(mode + ': ' + e.message));
        await p.addInitScript(m => { if (!localStorage.getItem('hemiThemeMode')) localStorage.setItem('hemiThemeMode', m); }, mode);
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => window.HemiLoad && !document.getElementById('hemiLoad'));
        const cur = kind => p.evaluate(k => { const e = document.createElement('div'); e.style.cursor = k; document.body.appendChild(e); const c = getComputedStyle(e).cursor; e.remove(); return c; }, kind);
        const [arrow, pointer, no] = [await cur('default'), await cur('pointer'), await cur('not-allowed')];
        assert.match(arrow, /image-set|url\(/, mode + ' 화살표');
        const picture = c => c.replace(/,[^,]*$/, ''); // 끝의 기본 커서 이름을 뗀 그림
        if (mode === 'tno') assert.notEqual(picture(pointer), picture(arrow), '네온은 픽셀 손가락 그대로');
        else { assert.equal(picture(pointer), picture(arrow), mode + ' 손 모양 없음'); assert.match(no, /image-set|url\(/, mode + ' 금지'); }

        // 속과 테두리의 밝기: 라이트는 어두운 테두리, 다크는 밝은 테두리
        if (mode !== 'tno') {
            const [edge, fill] = await p.evaluate(async c => {
                const im = new Image(); im.src = c.match(/url\("([^"]+)"\)/)[1]; await im.decode();
                const v = document.createElement('canvas'); v.width = im.width; v.height = im.height; const g = v.getContext('2d'); g.drawImage(im, 0, 0);
                const row = [...Array(im.width).keys()].map(x => g.getImageData(x, 7, 1, 1).data).filter(d => d[3] > 200).map(d => d[0]);
                return [row[0], row[Math.floor(row.length / 2)]];
            }, arrow);
            assert.ok(mode === 'light' ? edge < 90 && fill > 200 : edge > 165 && fill < 60, `${mode} 테두리 ${edge} · 속 ${fill}`);
        }
        // 로딩 막대 위의 고리는 돈다
        const frames = await p.evaluate(async () => {
            HemiLoad.begin('x'); const seen = new Set(), el = document.getElementById('hemiLoad');
            for (let i = 0; i < 40; i++) { seen.add(getComputedStyle(el).cursor); await new Promise(r => setTimeout(r, 40)); }
            HemiLoad.done(); return seen.size;
        });
        if (mode === 'tno') assert.equal(frames, 1); else assert.ok(frames >= 10, `${mode} 고리 장면 ${frames}`);
    };
    await Promise.all(['light', 'dark', 'tno'].map(run));
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('cursor: 모두 통과');
})().catch(e => { console.error(e); process.exit(1); });
