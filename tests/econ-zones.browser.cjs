// 경제권 ↔ 국가 경제 (v1.7.2 업데이트 4) — 지역 자료 · 정책 · 투자 · 물류가 경제 계산에 들어가고, 쓰지 않으면 그대로인지.
//   python3 -m http.server 8000 & node tests/econ-zones.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const F = require('./fixtures/border-agreement.cjs');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', near = (a, b, d, m) => assert.ok(Math.abs(a - b) < d, `${m || ''} ${a} ≉ ${b}`);
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        const settle = () => p.evaluate(() => new Promise(r => setTimeout(r, 150)));
        const shot = async n => { if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/ez-${n}.png` }); };
        // 같은 상태에서 흔들림 없이 1년 — 경제권을 넣기 전 · 후 비교
        const sim = () => p.evaluate(() => { const E = JSON.parse(JSON.stringify(HemiEconomy.state)); E.unit = 'quarter'; for (let i = 0; i < 4; i++) HemiEconomy.step(E, null); return { gdp: E.nat.gdp, infl: E.nat.infl, unemp: E.nat.unemp, mood: E.nat.mood, balance: E.nat.balance }; });
        const fx = () => p.evaluate(() => { const f = HemiEconZones.effects(); return JSON.parse(JSON.stringify({ nat: f.nat, infl: f.infl, cost: f.cost, all: f.all, by: f.by, zone: f.zone })); });

        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
        await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3 && !!window.HemiEconZones); await p.waitForTimeout(600);
        await p.evaluate(({ map, wm }) => HemiWorldMap.importData({ ...map, worldMap: { owners: wm.owners, colors: wm.colors, countries: wm.countries } }), { map: F.map(), wm: F.worldMap() });
        // 수도는 우리나라로
        await p.evaluate(() => { const me = String(HemiHistory.ranking.rows.find(r => r.self).id); HemiWorldMap.state.owners.capital = me; switchSubTab('world', 'econblocs'); });
        await p.locator('#weNewName').fill('공업권'); await p.locator('#weAdd').click(); await settle();
        await p.evaluate(() => HemiEconomy.ensureInit());
        assert.equal(await p.evaluate(() => 'zoneEconomy' in getAppState()), false); // 쓰지 않으면 칸을 만들지 않는다
        assert.equal(await p.evaluate(() => HemiEconZones.active()), false);
        const plain = await sim();
        await p.locator('[data-wm-key="capital"]').click(); await p.locator('[data-wm-key="riverbank"]').click(); await settle();
        assert.deepEqual(await sim(), plain); // 배정만 해서는 경제가 그대로
        assert.match(await p.locator('#ezPanel').innerText(), /지역 자료[\s\S]*2개 구역 중 0개에 자료가 있습니다[\s\S]*생산 자료가 없습니다/);
        assert.equal(await p.locator('[data-z="policy"]').isDisabled(), true);

        // 직접 적기 — 우리 구역만 국가 경제에 들어간다
        const G = await p.evaluate(() => HemiEconomy.state.nat.gdp);
        await p.locator('[data-k="riverbank"] summary').click(); await p.locator('[data-k="riverbank"] [data-d="gdp"]').fill('5000'); await p.keyboard.press('Tab'); await settle();
        assert.equal(await p.locator('[data-z="policy"]').isDisabled(), true); // 남의 땅 자료뿐이면 정책을 못 정한다
        assert.deepEqual(await sim(), plain);
        await p.locator('[data-k="capital"] summary').click(); await p.locator('[data-k="capital"] [data-d="gdp"]').fill(String(Math.round(G / 2))); await p.keyboard.press('Tab'); await settle();
        await p.locator('[data-k="capital"] [data-i="1"]').fill('60'); await p.keyboard.press('Tab'); await settle();
        const ind = await p.evaluate(() => HemiEconZones.state.data.capital.ind); near(ind[1], .6, 1e-9); near(ind[0] + ind[1] + ind[2], 1, 1e-9);
        near((await fx()).zone.zone1.share, .5, .001, '몫'); near((await fx()).nat, 0, 1e-9, '정책이 없으면 성장 효과 0');
        assert.deepEqual(await sim(), plain);

        assert.match(await p.locator('#weStats').innerText(), /2개 구역 중 2개에 자료가 있습니다/);
        // 정책 → 투자 → 물류
        await p.locator('[data-z="policy"]').selectOption('industry'); await settle();
        let f = await fx(); near(f.nat, .5 * (.6 * .8 + ind[2] * .1), .002, '산업 육성'); near(f.cost, .15, .001); near(f.all, f.nat, 1e-9);
        let now = await sim(); assert.ok(now.gdp > plain.gdp, 'GDP가 는다'); assert.ok(now.balance < plain.balance - .1, '비용이 재정에서 나간다');
        near(Math.log(now.gdp / plain.gdp) * 100, f.nat, .15, '1년 성장 차이');
        await p.locator('[data-z="invest"]').fill('1'); await p.keyboard.press('Tab'); await p.locator('[data-z="target"]').selectOption('industry'); await settle();
        const f2 = await fx(); assert.ok(f2.nat > f.nat); near(f2.cost, 1.15, .001);
        await p.locator('[data-z="target"]').selectOption('living'); await settle(); assert.ok((await sim()).mood > now.mood);
        await p.locator('[data-z="target"]').selectOption('logistics'); await settle(); await shot('zone');
        await p.locator('#weNewName').fill('항만권'); await p.locator('#weAdd').click(); await settle(); await p.locator('[data-we-zone="zone1"]').click(); await settle();
        const before = await fx();
        await p.locator('[data-ez="addRoute"]').click(); await settle(); await p.locator('[data-rf="mode"]').selectOption('rail'); await p.locator('[data-rf="lv"]').selectOption('3'); await settle();
        const linked = await fx(); near(linked.zone.zone1.logi, 68, .01); assert.ok(linked.nat > before.nat && linked.infl < before.infl && linked.cost > before.cost);
        await p.locator('[data-rf="open"]').uncheck(); await settle(); const shut = await fx(); near(shut.zone.zone1.logi, 41, .01); assert.ok(shut.nat < before.nat && shut.infl > before.infl);
        await p.locator('[data-rf="open"]').check(); await settle();

        // 한 턴 — 물류 기반이 쌓이고 적은 자료도 함께 자란다
        await p.evaluate(() => { HemiEconomy.state.unit = 'year'; HemiEconomy.runTurns(1); }); await settle();
        const d = await p.evaluate(() => HemiEconZones.state.data); assert.ok(d.capital.infra > 50); assert.equal(d.riverbank.infra, 50); assert.ok(d.riverbank.gdp > 5000);
        assert.ok(await p.evaluate(() => HemiEconomy.budget().mand.zones > 1));
        await p.evaluate(() => { switchMainTab('economy'); switchSubTab('economy', 'fiscal'); }); await settle();
        assert.match(await p.locator('#contentEcoFiscal').textContent(), /경제권 정책 · 투자 · 물류/);
        await p.evaluate(() => switchSubTab('economy', 'region')); await settle(); assert.match(await p.locator('#contentEcoRegion').innerText(), /경제권 1개가 국가 경제에 반영됩니다/); await shot('region');

        // 지역구와 잇기 — 그 지역구에만 효과가 들어가고, 같은 지역구는 한 번만
        await p.evaluate(() => { switchMainTab('world'); switchSubTab('world', 'econblocs'); }); await settle();
        const dk = await p.evaluate(() => HemiEconomy.districts()[0]);
        await p.locator('[data-k="capital"]').evaluate(e => { if (!e.open) e.querySelector('summary').click(); }); await settle();
        await p.locator('[data-k="capital"] [data-link]').selectOption(dk); await settle();
        f = await fx(); assert.deepEqual(Object.keys(f.by), [dk]); assert.equal(f.all, 0);
        near(f.zone.zone1.share, await p.evaluate(k => HemiEconomy.state.dist[k].gdp / HemiEconomy.state.nat.gdp, dk), 1e-6);
        assert.equal(await p.locator('[data-k="capital"] [data-d="gdp"]').isDisabled(), true); await shot('linked');

        // 저장 왕복 · ID 바꾸기 · 삭제
        const st = await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); setAppState(s); return [s.zoneEconomy, getAppState().zoneEconomy].map(x => JSON.stringify(x)); }); assert.equal(st[0], st[1]);
        await p.evaluate(() => switchSubTab('world', 'econblocs')); await settle();
        await p.locator('#weId').fill('north'); await p.keyboard.press('Tab'); await settle();
        assert.deepEqual(await p.evaluate(() => [HemiEconZones.state.zones.north.policy, HemiEconZones.state.zones.zone1 === undefined, HemiEconZones.state.routes[0].a]), ['industry', true, 'north']);
        await p.locator('#weDelete').click(); await p.locator('.hemi-dialog-btn:not(.cancel)').click(); await settle();
        assert.deepEqual(await p.evaluate(() => [Object.keys(HemiEconZones.state.zones), HemiEconZones.state.routes.length, HemiEconZones.effects().cost]), [[], 0, 0]);
        // 망가진 자료 · 옛 세이브
        await p.evaluate(() => { const s = getAppState(); s.zoneEconomy = { data: { capital: { gdp: 'x', ind: [1], infra: 999 }, a: null }, zones: { q: { policy: 'constructor', invest: 99 } }, routes: [null, { a: 'q', b: 'q' }] }; setAppState(s); });
        assert.deepEqual(await p.evaluate(() => [HemiEconZones.state.data.capital, HemiEconZones.state.zones.q, HemiEconZones.state.routes.length]), [{ pop: null, gdp: null, ind: null, infra: 100, link: '', est: false }, { policy: 'none', invest: 5, target: 'logistics' }, 0]);
        await p.evaluate(() => { const s = getAppState(); delete s.zoneEconomy; setAppState(s); }); assert.equal(await p.evaluate(() => 'zoneEconomy' in getAppState()), false);
        assert.deepEqual(errors, []); console.log('econ-zones ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
