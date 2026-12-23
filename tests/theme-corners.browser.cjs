// 라이트 · 다크의 각진 모서리 (css/modern.css의 --m-radius*) — 값이 한곳에서만 정해지고, 네온은 그대로인지
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const base = process.env.BASE_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..');
// 새 화면을 만들 때 border-radius에 숫자를 바로 적지 않는다: var(--m-radius-sm | --m-radius | --m-radius-lg, 네온에서 쓸 값). 3px 이하와 50%는 괜찮다
const loose = [];
for (const dir of ['css', 'js', '.']) for (const f of fs.readdirSync(path.join(root, dir)).filter(f => /\.(css|js|html)$/.test(f))) {
    fs.readFileSync(path.join(root, dir, f), 'utf8').split('\n').forEach((line, i) => { for (const m of line.matchAll(/border-radius:\s*([^;!}"'`]*)/g)) if ([...m[1].replace(/var\([^)]*\)/g, '').matchAll(/(\d+(?:\.\d+)?)px/g)].some(x => +x[1] > 3)) loose.push(`${dir}/${f}:${i + 1} ${m[0]}`); });
}
assert.deepEqual(loose, []);
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
    try {
        const p = await b.newPage({ viewport: { width: 1400, height: 1000 } }); await p.goto(base + '/index.html');
        const look = async mode => { await p.evaluate(m => { localStorage.setItem('hemiThemeMode', m); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); }, mode);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item.active')); await p.evaluate(() => window.HemiTutorial && HemiTutorial.isActive() && HemiTutorial.stop()); await p.waitForTimeout(400);
            return p.evaluate(() => { const cs = s => getComputedStyle(document.querySelector(s)), t = cs('.disp-tab-btn.active'); return { max: Math.max(...[...document.querySelectorAll('.controls, .chamber-box, button, input, select')].filter(e => e.offsetWidth).map(e => getComputedStyle(e).borderTopLeftRadius).filter(r => r.endsWith('px')).map(parseFloat)), tab: [t.backgroundColor, t.color], nav: cs('#sideNav .mn-item.active').boxShadow, token: cs('html').getPropertyValue('--m-radius') }; }); };
        const light = await look('light'), dark = await look('dark'), neon = await look('tno');
        assert.ok(light.max <= 4 && dark.max <= 4, JSON.stringify([light.max, dark.max]));
        assert.deepEqual(light.tab, ['rgb(24, 24, 27)', 'rgb(255, 255, 255)']); assert.deepEqual(dark.tab, ['rgb(244, 244, 245)', 'rgb(24, 24, 27)']); // 선택한 탭은 진하게
        assert.match(light.nav, /3px 0px 0px 0px inset/); assert.match(dark.nav, /3px 0px 0px 0px inset/);
        assert.equal(neon.token, ''); console.log('각진 테마 통과');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
