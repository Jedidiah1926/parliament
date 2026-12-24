// 경제 개요(진단 → 왜 → 할 일 → 방향 → 맡기기)와 경기 순환 — js/economy-advice.js · js/economy.js
//   python3 -m http.server 8000 &  NODE_PATH=… node tests/economy-desk.browser.cjs
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.HEMI_BASE || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    try {
        const p = await (await browser.newContext({ viewport: { width: 1500, height: 1000 } })).newPage(), errors = [];
        p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); });
        const boot = async id => {
            await p.goto(base + '/index.html'); await p.evaluate(i => sessionStorage.setItem('hemiBootPresetId', i), id);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
            await p.evaluate(() => { if (!document.getElementById('nationDateYear').value) for (const [k, v] of [['Year', 2026], ['Month', 3], ['Day', 1]]) document.getElementById('nationDate' + k).value = v; changeSaveView({ menuMode: 'full' }); switchMainTab('economy'); });
            await p.waitForTimeout(400);
        };
        const ov = '#contentEcoOverview ', st = f => p.evaluate(f), alertOff = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(150); };
        await boot('builtin:germany');
        // 메뉴 차례 · 오른쪽 화면에 탭 줄이 없다 (크게 볼 때만)
        assert.deepEqual(await st(() => [...document.querySelectorAll('#mainContentEconomy > .sub-tab-container .sub-tab-btn')].slice(0, 5).map(b => b.textContent)), ['개요', '재정', '통화', '지역', '분석']);
        assert.equal(await p.locator('#econToolbar [data-view]').count(), 0); await st(() => HemiEconomy.toggleFull(true)); await p.waitForTimeout(200); assert.equal(await p.locator('#econToolbar [data-view]').count(), 3); await st(() => HemiEconomy.toggleFull(false)); await p.waitForTimeout(150);
        // 진단 — 날짜를 넘기기 전에는 까닭이 없고, 넘기면 있다
        assert.match(await p.locator(ov + '.econ-verdict').innerText(), /경제가 안정적입니다|조심해야 할 곳이 있습니다/); assert.equal(await p.locator(ov + '.econ-ind').count(), 5);
        await p.click(ov + '[data-why="growth"]'); assert.match(await p.locator(ov + '.econ-ind-b').innerText(), /날짜를 한 번 넘기면/);
        await p.click(ov + '[data-act="next"]'); await p.waitForTimeout(300); await alertOff();
        assert.ok(await p.locator(ov + '.econ-why-r').count() >= 1, '열어 둔 "왜"는 날짜가 넘어가도 열려 있다');
        for (const k of ['infl', 'unemp', 'balance', 'mood']) { await p.click(`${ov}[data-why="${k}"]`); assert.equal(await p.locator(ov + '.econ-ind-b').count(), 1, `${k}: 한 번에 하나만`); }
        // 요인의 합 ≈ 실제 성장 (분해가 맞는지)
        const g = await st(() => { const E = HemiEconomy.state, h = E.hist[E.hist.length - 1], d = h.dec.g; return { sum: Object.values(d).reduce((a, b) => a + b, 0), q: h.n.gq }; });
        assert.ok(Math.abs(g.sum - g.q) < 1.2, `성장 분해 ${JSON.stringify(g)}`);

        // 불황 — 위험하다고 말하고, 할 일을 셋까지 낸다. 하고 나면 1년 뒤가 정말 나아진다
        await st(() => { const E = HemiEconomy.state; E.settings.cycle = 0; for (let i = 0; i < 4; i++) { E.wave = -9; HemiEconomy.runTurns(1); } HemiEconomy.refresh(); }); await p.waitForTimeout(400); await alertOff();
        assert.match(await p.locator(ov + '.econ-verdict').innerText(), /위험합니다|위기입니다/); await p.waitForSelector(ov + '[data-do]');
        const todo = await p.locator(ov + '.econ-do').allInnerTexts(); assert.ok(todo.length >= 2 && todo.length <= 3, todo.join('|')); assert.match(todo[0], /기준금리를 [\d.]+%로 내리기/);
        const gain = await st(() => { const E = HemiEconomy.state, keys = HemiEconomy.districts(), run = f => { const s = JSON.parse(JSON.stringify({ ...E, hist: [], events: [], ui: null })); if (f) f(s); for (let i = 0; i < 4; i++) { HemiEconomy.step(s, null, { keys }); s.turn++; } return s.nat.growth; }; const r = E.nat.rate; return { base: run(), cut: run(s => { s.nat.rate = Math.max(0, r - 2); }) }; });
        assert.ok(gain.cut > gain.base + 0.3, JSON.stringify(gain));
        const rate0 = await st(() => HemiEconomy.state.nat.rate); await p.locator(ov + '[data-do]').first().click(); await p.waitForTimeout(300); assert.ok(await st(() => HemiEconomy.state.nat.rate) < rate0);
        // 지출은 예산안에 담기고, 의회에서 가결돼야 바뀐다
        await p.waitForSelector(ov + '[data-do]'); await p.locator(ov + '[data-do]', { hasText: '예산안에 담기' }).first().click(); await p.waitForTimeout(300);
        assert.match(await p.locator(ov + '.econ-plan').innerText(), /바뀌는 것 1가지[\s\S]*예상 표결/); await p.click(ov + '[data-act="dropplan"]'); assert.equal(await st(() => HemiEconomy.state.draft), null);

        // 방향 — 고르면 초안, 세기를 바꾸면 폭이 달라지고, 다시 누르면 없던 일
        await p.click(ov + '[data-dir="jobs"]'); const infra = () => st(() => HemiEconomy.state.draft && HemiEconomy.state.draft.spend.infra), i1 = await infra(), was = await st(() => HemiEconomy.state.spend.infra);
        assert.ok(i1 > was); await p.click(ov + '[data-power="2"]'); assert.ok(await infra() > i1); await p.click(ov + '[data-dir="jobs"]'); assert.equal(await infra(), null);
        await p.click(ov + '[data-dir="growth"]'); await p.click(ov + '[data-act="submit"]'); await p.waitForTimeout(300); await alertOff();
        const bill = await st(() => { const b = bills[bills.length - 1]; return { econ: b.econBudget, id: b.id, spend: HemiEconomy.state.spend.infra }; }); assert.equal(bill.econ, true); assert.equal(bill.spend, was, '가결 전에는 그대로');
        assert.equal(await p.locator(ov + '[data-dir]').count(), 0); assert.equal(await p.locator(ov + '[data-act="govote"]').count(), 1);
        await p.evaluate(id => { const b = bills.find(x => x.id === id); b.houseStatus = b.senateStatus = b.thirdStatus = 'pass'; b.vetoStatus = 'signed'; HemiEconomy.checkBudgetBill(); }, bill.id); await p.waitForTimeout(200);
        assert.ok(await st(() => HemiEconomy.state.spend.infra) > was, '가결되면 반영');

        // 맡기기 — 금리는 바로 막대가 잠기고, 예산은 해가 바뀔 때 의회로
        await p.evaluate(() => switchSubTab('economy', 'monetary')); await p.locator('#contentEcoMonetary [data-path="settings.indep"]').click(); await p.waitForTimeout(200); assert.equal(await p.locator('#contentEcoMonetary [data-path="nat.rate"]').isDisabled(), true);
        await p.evaluate(() => { switchSubTab('economy', 'overview'); HemiEconomy.state.wave = -9; }); await p.locator(ov + '[data-path="settings.treasury"]').click(); const n0 = await st(() => bills.length);
        await p.evaluate(() => { HemiEconomy.state.nat.unemp = 9; HemiEconomy.districts().forEach(k => { HemiEconomy.state.dist[k].unemp = 11; }); HemiEconomy.runTurns(4); }); await p.waitForTimeout(300); await alertOff();
        assert.equal(await st(() => bills.length), n0 + 1, '한 해에 예산안 하나'); assert.equal(await st(() => HemiEconomy.state.budgetBill.status), 'pending');

        // 재정 — 묶음은 접혀 있고, 연 것은 막대를 움직여도 열린 채
        await p.evaluate(() => { const E = HemiEconomy.state; E.budgetBill = null; E.settings.treasury = false; switchSubTab('economy', 'fiscal'); }); const F = '#contentEcoFiscal ';
        assert.equal(await p.locator(F + '.econ-fold[open]').count(), 0); await p.locator(F + '[data-fold="g:민간"] > summary').click(); await p.waitForTimeout(100);
        await p.locator(F + '[data-path="spend.infra"]').evaluate(e => { e.value = 5; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
        assert.equal(await p.locator(F + '[data-fold="g:민간"][open]').count(), 1); assert.match(await p.locator(F + '[data-fold="g:민간"] > summary').innerText(), /\+[\d.]+%p/);

        // 경기 순환 — 잔잔하게는 불황이 거의 없고, 보통이면 있다. 세이브에 남는다
        const cyc = await st(() => { const E = HemiEconomy.state, keys = HemiEconomy.districts(), rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
            const lows = lvl => { let n = 0; for (let s = 1; s <= 12; s++) { const S2 = JSON.parse(JSON.stringify({ ...E, hist: [], events: [], ui: null, wave: 0, cost: 0, gbuf: null, draft: null })); S2.settings.cycle = lvl; S2.settings.indep = false; const r = rng(s * 101); for (let i = 0; i < 60; i++) { HemiEconomy.step(S2, r, { keys }); S2.turn++; if (i > 8 && S2.nat.growth < 0) n++; } } return n; }; return [lows(0), lows(1)]; });
        assert.ok(cyc[1] > cyc[0] * 2 && cyc[1] > 10, `불황 분기 ${cyc}`);
        await p.evaluate(() => { HemiEconomy.state.wave = -1.5; HemiEconomy.state.settings.cycle = 2; const s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); }); assert.deepEqual(await st(() => [HemiEconomy.state.wave, HemiEconomy.state.settings.cycle]), [-1.5, 2]);

        // 일본국 프리셋 — 화폐 발행 21%/분기로 잘못 저장돼 1년 만에 물가가 300%가 되던 것
        await boot('builtin:japan'); const jp = await st(() => { HemiEconomy.ensureInit(); const E = HemiEconomy.state, keys = HemiEconomy.districts(), S2 = JSON.parse(JSON.stringify({ ...E, hist: [], events: [], ui: null })); for (let i = 0; i < 20; i++) { HemiEconomy.step(S2, null, { keys }); S2.turn++; } return S2.nat.infl; });
        assert.ok(jp > 0 && jp < 8, `일본국 5년 뒤 물가 ${jp}`);
        assert.deepEqual(errors, []); console.log('economy-desk: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
