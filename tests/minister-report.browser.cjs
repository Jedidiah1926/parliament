// 장관 보고 — 능력에 따라 보이는 경제와 "지금 할 일"이 달라지고, 실제 경제는 그대로인지 (js/minister-report.js · js/economy.js)
//   python3 -m http.server 8000 & node tests/minister-report.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', ov = '#contentEcoOverview ';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async preset => {
        const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } }); await ctx.route('https://fonts.g*/**', r => r.abort()); const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) errors.push(m.text()); });
        await p.goto(base + '/index.html'); await p.evaluate(i => sessionStorage.setItem('hemiBootPresetId', i), preset); await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => { [['nationDateYear', 2026], ['nationDateMonth', 3], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; }); updateDispInfoBar(); switchMainTab('economy'); switchSubTab('economy', 'overview'); HemiEconomy.ensureInit();
            // 깊은 불황 · skill을 바꾸고 다시 그리기
            window.slump = n => { const E = HemiEconomy.state; E.settings.cycle = 0; for (let i = 0; i < n; i++) { E.wave = -11; HemiEconomy.runTurns(1); } HemiEconomy.refresh(); }; window.skill = v => { HemiAide.setSkill(HemiEconomy.state, v); HemiEconomy.refresh(); }; });
        return { ctx, p };
    };
    const calm = async p => { await p.waitForTimeout(150); await p.evaluate(() => document.querySelectorAll('.hemi-dialog-overlay button').forEach(b => b.click())); await p.waitForFunction(s => { const e = document.querySelector(s + '[data-todo]'); return e && e.textContent && !/살펴보는/.test(e.textContent); }, ov); };
    const shown = (p, k) => p.locator(`${ov}[data-why="${k}"] b`).textContent().then(parseFloat);

    const report = async () => {
        const { ctx, p } = await open('builtin:germany'); await p.evaluate(() => slump(6)); await calm(p);
        // 정하지 않은 장관은 정확하다 — 예전과 같은 화면
        assert.match(await p.locator(ov + '.econ-aide').first().innerText(), /재무부 장관[\s\S]*유능 65/); const real = await p.evaluate(() => ({ ...HemiEconomy.state.nat })); assert.ok(real.growth < -3, String(real.growth)); assert.ok(Math.abs(await shown(p, 'growth') - real.growth) < 0.06); assert.equal(await p.locator(ov + '.econ-do').count(), 3); assert.equal(await p.locator(ov + '[data-act="audit"]').count(), 0);
        // 유능할수록 많이, 무능하면 없다고 한다
        const n = {}; for (const v of [90, 45, 25, 5]) { await p.evaluate(v => skill(v), v); await calm(p); n[v] = await p.locator(ov + '.econ-do').count(); n['g' + v] = await shown(p, 'growth'); }
        assert.deepEqual([n[90], n[45] <= 2, n[25] <= 1, n[5]], [4, true, true, 0], JSON.stringify(n)); assert.ok(n.g90 < n.g45 && n.g45 < n.g25 && n.g25 < n.g5 && n.g5 > -0.5, JSON.stringify(n));
        assert.match(await p.locator(ov + '.econ-verdict').innerText(), /안정적입니다[\s\S]*모든 것이 계획대로입니다/); assert.match(await p.locator(ov + '.econ-todo').innerText(), /바꿀 것이 없습니다|바꾸지 마십시오|저절로 좋아집니다|언론이 부풀린/);
        // 오른쪽 계기 · 예측도 보고한 값 (예측이 실제 불황으로 떨어지지 않는다). 실제 경제는 하나도 바뀌지 않는다
        assert.match(await p.locator('#econDisp .econ-reported').innerText(), /실제와 다를 수/); const fc = await p.locator('#econDisp .econ-fc-r').first().locator('.econ-fc-v').innerText(); assert.ok(fc.split('→').map(parseFloat).every(v => v > -1.5), fc);
        assert.deepEqual(await p.evaluate(() => ({ ...HemiEconomy.state.nat })), real);
        // 감사 — 이 날짜에만 실제 값과 보고한 값을 함께
        await p.click(ov + '[data-act="audit"]'); await calm(p); assert.ok(Math.abs(await shown(p, 'growth') - real.growth) < 0.06); assert.match(await p.locator(ov + '[data-why="growth"]').innerText(), /보고/); assert.match(await p.locator(ov + '.econ-verdict').innerText(), /위기입니다|위험합니다/); assert.equal(await p.locator('#econDisp .econ-reported').count(), 0);
        await p.evaluate(() => HemiEconomy.runTurns(1)); await calm(p); assert.equal(await p.locator(ov + '[data-act="audit"]').count(), 1);
        // 저장하고 다시 열어도 같은 보고
        const g = await shown(p, 'growth'); await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); HemiEconomy.refresh(); }); await calm(p); assert.equal(await shown(p, 'growth'), g);
        // 나은 장관이 오면 지난 통계를 바로잡고 기록에 남긴다
        await p.evaluate(() => { HemiAide.staff().find(m => /재무/.test(m.position)).name = '새 장관'; HemiEconomy.runTurns(1); }); await calm(p);
        const f = await p.evaluate(() => ({ rep: HemiEconomy.state.hist.some(h => h.rep), ev: HemiEconomy.state.events.filter(e => e.key === 'econ.aide.fixed').map(e => i18n(e.key, e.vars)) })); assert.equal(f.rep, false); assert.equal(f.ev.length, 1); assert.match(f.ev[0], /^새 장관, 지난 통계를 바로잡음 — 성장 -?[\d.]+ → -[\d.]+%/);
        await ctx.close();
    };
    const controls = async () => {
        const { ctx, p } = await open('builtin:usa'); await p.evaluate(() => slump(5)); await calm(p);
        // 카드에서 바꾸기 — 슬라이더, 보고하는 사람 고르기 (사람마다 능력이 따로)
        await p.click(ov + '[data-act="aide"]'); const s = p.locator(ov + '[data-path="aide.skill"]'); await s.focus(); await s.press('Home'); await calm(p); assert.equal(await p.evaluate(() => HemiAide.skill(HemiEconomy.state)), 0); assert.equal(await p.locator(ov + '.econ-do').count(), 0);
        const other = await p.locator(ov + '[data-path="root.aideId"] option').nth(3).getAttribute('value'); await p.locator(ov + '[data-path="root.aideId"]').selectOption(other); await calm(p); assert.deepEqual(await p.evaluate(() => [HemiAide.skill(HemiEconomy.state), Object.values(HemiEconomy.state.aides)]), [65, [0]]); assert.ok(await p.locator(ov + '.econ-do').count() >= 2);
        await p.locator(ov + '[data-path="root.aideId"]').selectOption(''); await calm(p); assert.equal(await p.locator(ov + '.econ-do').count(), 0);
        // 버튼은 보고가 아니라 실제 경제를 고친다
        await p.evaluate(() => skill(45)); await calm(p); const before = await p.evaluate(() => [HemiEconomy.state.nat.growth, HemiEconomy.state.nat.rate]); const now = p.locator(ov + '[data-do]', { hasText: '바로 하기' }); if (await now.count()) { await now.first().click(); const after = await p.evaluate(() => [HemiEconomy.state.nat.growth, HemiEconomy.state.nat.rate]); assert.equal(after[0], before[0]); assert.notEqual(after[1], before[1]); }
        // 재무부에 맡겨도 무능하면 예산안을 내지 않는다
        await p.evaluate(() => { const E = HemiEconomy.state; E.draft = null; E.settings.treasury = true; skill(0); }); const bills0 = await p.evaluate(() => bills.length); await p.evaluate(() => slump(5)); await calm(p); assert.equal(await p.evaluate(() => bills.length), bills0); await p.evaluate(() => { skill(65); slump(5); }); await calm(p); assert.ok(await p.evaluate(() => bills.length) > bills0);
        // 설정에서 끄면 늘 정확하다
        await p.evaluate(() => { skill(0); HemiPlay.setOwn('aide', false); HemiEconomy.refresh(); }); await calm(p); assert.ok(Math.abs(await shown(p, 'growth') - await p.evaluate(() => HemiEconomy.state.nat.growth)) < 0.06); assert.equal(await p.locator(ov + '.econ-aide').count(), 0); await p.evaluate(() => { HemiPlay.setOwn('aide', null); });
        // 국가 › 정치인에 있는 사람이면 그 평가와 하나로 이어진다
        const e = await p.evaluate(() => { const n = HemiAide.who().name; HemiPeople.people.push({ id: 'fin', name: n, partyId: null }); HemiAide.setSkill(HemiEconomy.state, 30); return [HemiKit.mods.politicians.D.ex.fin.skill, HemiAide.skillOf(n)]; }); assert.deepEqual(e, [30, 30]);
        await p.evaluate(() => { HemiKit.mods.politicians.ui.id = 'fin'; HemiKit.mods.politicians.go('person'); }); const sl = p.locator('#contentPoliticians [data-set="d/ex/fin/skill"]'); await sl.focus(); await sl.press('End'); assert.equal(await p.evaluate(() => HemiAide.skill(HemiEconomy.state)), 100); await ctx.close();
    };
    // 내각이 비어 있어도, 여러 해를 돌려도 깨지지 않는다
    const long = async () => {
        const { ctx, p } = await open('builtin:korea'), r = await p.evaluate(() => { skill(0); HemiEconomy.runTurns(60); HemiEconomy.refresh(); const E = HemiEconomy.state, v = HemiAide.view(E), bad = v.hist.some(h => ['growth', 'infl', 'unemp', 'mood'].some(k => !Number.isFinite(h.n[k]))); cabinetMembers.length = 0; deputyPms.length = 0; pm.name = ''; president.name = ''; const w = HemiAide.who(); HemiEconomy.refresh(); return { bad, w, sk: HemiAide.skill(E), text: document.querySelector('#contentEcoOverview').innerText.length > 200 }; });
        assert.deepEqual(r, { bad: false, w: { id: '', name: '', post: '' }, sk: 65, text: true }); await ctx.close();
    };
    const res = await Promise.allSettled([report(), controls(), long()]), bad = res.filter(r => r.status === 'rejected'); bad.forEach(r => console.error(r.reason));
    await browser.close(); assert.deepEqual(errors, []); if (bad.length) process.exit(1); console.log('장관 보고 통과');
})().catch(e => { console.error(e); process.exit(1); });
