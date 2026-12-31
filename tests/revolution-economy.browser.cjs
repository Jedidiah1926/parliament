// 혁명이 성공하면 경제 체제가 저절로 바뀌는지, 체제에 따라 예산안을 내는지, 지출의 종류마다 물가가 다르게 움직이는지 (js/revolution.js · js/economy.js)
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
        run(async p => { await set(p, 0.9); assert.deepEqual(await revolt(p, 'communist', false), [0.9, false, []]); }),
        run(async p => {                         // 당-국가 체제는 세율이 바로 바뀌고, 평의회 체제(생디칼리슴)는 의회에 예산안을 낸다
            const F = '#contentEcoFiscal ', slide = async (id, v) => {
                await p.evaluate(() => { switchMainTab('economy'); switchSubTab('economy', 'fiscal'); HemiEconomy.refresh(); document.querySelectorAll('#contentEcoFiscal details').forEach(d => { d.open = true; }); });
                await p.locator(`${F}[data-path="${id}"]`).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); await p.waitForTimeout(150);
                return p.evaluate(() => [HemiEconomy.state.taxes.income, HemiEconomy.state.draft && HemiEconomy.state.draft.taxes.income]);
            };
            await p.evaluate(() => HemiEconomy.ensureInit()); await revolt(p, 'communist');
            assert.deepEqual(await slide('taxes.income', 31), [31, null]); assert.equal(await p.locator(F + '[data-act="submit"]').count(), 0);
            await p.evaluate(() => { HemiRevolution.partyState.mode = 'council'; });
            assert.deepEqual(await slide('taxes.income', 36), [31, 36], '가결되기 전에는 세율이 그대로');
            await p.click(F + '[data-act="submit"]'); assert.deepEqual(await p.evaluate(() => { const b = bills[bills.length - 1]; return [b.econBudget, HemiEconomy.state.budgetBill.status, HemiEconomy.state.taxes.income]; }), [true, 'pending', 31]);
            await p.evaluate(() => { const b = bills[bills.length - 1]; b.houseStatus = b.senateStatus = b.thirdStatus = 'pass'; b.vetoStatus = 'signed'; HemiEconomy.checkBudgetBill(); });
            assert.equal(await p.evaluate(() => HemiEconomy.state.taxes.income), 36);
        }),
        run(async p => {                         // 지출의 종류와 물가 — 복지는 한동안 누르고 투자는 올린다. 예전 세이브 · 프리셋의 물가는 그대로
            const r = await p.evaluate(() => {
                HemiEconomy.ensureInit(); const E = HemiEconomy.state, keys = HemiEconomy.districts();
                const go = (add, old) => { const s = JSON.parse(JSON.stringify({ ...E, hist: [], events: [], ui: null })); if (old) delete s.spendAvg; Object.keys(add).forEach(k => { s.spend[k] += add[k]; }); const o = []; for (let i = 0; i < 40; i++) { const x = HemiEconomy.step(s, null, { keys }); o.push([s.nat.infl, x.dec.p.mix]); s.turn++; } return o; };
                const base = go({}), old = go({}, true), at = (a, i) => a[i][0] - base[i][0];
                const w = go({ welfare: 1 }), h = go({ health: 1 }), inf = go({ infra: 1 }), army = go({ army: 1 }), big = go({ welfare: 12 });
                return { same: base.every((x, i) => x[1] === 0 && x[0] === old[i][0]), w: at(w, 3), h: at(h, 3), inf: at(inf, 3), army: at(army, 3), late: at(w, 39), big: at(big, 1), min: Math.min(...big.map(x => x[0])) };
            });
            assert.equal(r.same, true); assert.ok(r.w < -0.1 && r.h < -0.1, JSON.stringify(r)); assert.ok(r.inf > r.army + 0.2 && r.army > 0, JSON.stringify(r));
            assert.ok(Math.abs(r.late) < 0.15, '익숙해지면 사라진다 ' + r.late); assert.ok(r.big > 0.5, '한꺼번에 너무 늘리면 과열 ' + r.big); assert.ok(r.min > -2, '끝없는 디플레이션은 없다 ' + r.min);
            await p.evaluate(() => { HemiEconomy.state.spend.welfare += 1; HemiEconomy.runTurns(1); }); const a = await p.evaluate(() => HemiEconomy.state.spendAvg.welfare);
            assert.ok(a > 7 && a < 8); assert.ok(Math.abs(await p.evaluate(() => { setAppState(JSON.parse(JSON.stringify(getAppState()))); return HemiEconomy.state.spendAvg.welfare; }) - a) < 0.001, '세이브에 남는다');
            if (process.env.SHOT2) { await p.evaluate(() => { document.querySelectorAll('.hemi-dialog-btn').forEach(b => b.click()); switchMainTab('economy'); switchSubTab('economy', 'fiscal'); document.querySelectorAll('#contentEcoFiscal [data-fold="g:민간"], #contentEcoFiscal [data-fold="g:복지"]').forEach(d => { d.open = true; }); }); await p.waitForTimeout(300); await p.locator('[data-fold="g:복지"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT2 }); }
        })
    ]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('혁명과 경제 체제 통과');
})().catch(e => { console.error(e); process.exit(1); });
