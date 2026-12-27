// 혁명이 성공하면 경제 체제가 저절로 바뀌는지 (js/revolution.js · js/economy.js)
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/revolution-economy.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    const run = async (steps) => {
        const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
        p.on('pageerror', e => errors.push(e.message)); await p.route('https://fonts.g*/**', r => r.abort());
        await p.addInitScript(() => { if (!sessionStorage.seen) { sessionStorage.seen = '1'; localStorage.setItem('hemiMenuMode', 'full'); sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'); } });
        await p.goto(base + '/main.html'); await p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));
        await p.evaluate(() => { window.realRandom = Math.random; });
        await steps(p); await p.context().close();
    };
    // 화면에서 직접 일으킨다 (win: 성공 · 실패를 정한다)
    const revolt = async (p, kind, win = true) => {
        await p.evaluate(() => { switchMainTab('cabinet'); switchSubTab('cabinet', 'revolution'); });
        await p.locator(`[data-kind="${kind}"]`).click();
        await p.evaluate(w => { Math.random = () => (w ? 0 : 0.9999); }, win);
        await p.locator('.rev-go').click(); await p.locator('.hemi-dialog-btn:not(.cancel)').click();
        await p.waitForFunction(() => HemiRevolution.log.length && HemiRevolution.log[0].at > Date.now() - 5000);
        await p.evaluate(() => { Math.random = realRandom; });
        return p.evaluate(() => [HemiEconomy.state.sys, HemiRevolution.log[0].success, HemiRevolution.log[0].effects.filter(t => /경제 체제/.test(t))]);
    };
    const set = (p, v) => p.evaluate(v => { HemiEconomy.ensureInit(); HemiEconomy.setValue('sys', v); }, v);
    await Promise.all([
        run(async p => {                         // 경제를 한 번도 열지 않은 세이브
            assert.equal(await p.evaluate(() => HemiEconomy.ready), false);
            const [sys, ok, fx] = await revolt(p, 'communist');
            assert.equal(ok, true); assert.equal(sys, 0.35); assert.equal(fx.length, 1); assert.match(fx[0], /→ 혼합\(계획 쪽\)$/);
            // 저장하고 다시 열어도 그대로
            assert.equal(await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); return HemiEconomy.state.sys; }), 0.35);
            // 계획경제까지 간 나라의 민주 혁명
            await set(p, 0.1); const d = await revolt(p, 'democratic');
            assert.deepEqual(d, [0.6, true, ['경제 체제: 계획경제 → 혼합(시장 쪽)']]);
            if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
        }),
        run(async p => {                         // 이미 더 계획 · 시장 쪽이면 그대로, 실패하면 그대로
            await set(p, 0.9); assert.deepEqual(await revolt(p, 'democratic'), [0.9, true, []]);
            await set(p, 0.1); assert.deepEqual(await revolt(p, 'communist'), [0.1, true, []]);
        }),
        run(async p => { await set(p, 0.9); assert.deepEqual(await revolt(p, 'communist', false), [0.9, false, []]); })
    ]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('혁명과 경제 체제 통과');
})().catch(e => { console.error(e); process.exit(1); });
