// 1.7.9 미리보기 › 이슈 · 행동 연동 — 모든 행동에 정당 지지율이 반응하는지, 되돌리면 돌아오는지, 끄면 멈추는지, 이슈의 대처가 듣는지, 오래 돌려도 치닫지 않는지
//   python3 -m http.server 8000 & node tests/issues.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', CODE = '22zsze7nlqm';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async (preset, lazy = false) => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } }); await ctx.route('https://fonts.g*/**', r => r.abort()); await ctx.addInitScript(c => localStorage.setItem('hemicycleDevMode', c), CODE);
        const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(base + '/teaser79.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(lazy => { [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; }); updateDispInfoBar(); if (!lazy) { HemiEconomy.ensureInit(); HemiKit.mods.issues.D.freq = 0; HemiReaction.rebase(); }
            window.sup = () => Object.fromEntries(HemiReaction.live().map(p => [p.id, +HemiKit.probOf(p, 'house').toFixed(4)])); window.diff = (a, b) => Object.entries(b).filter(([k, v]) => Math.abs(v - a[k]) > .0005).map(([k, v]) => [k, +(v - a[k]).toFixed(3)]); window.total = o => Object.values(o).reduce((a, b) => a + b, 0); }, lazy);
        return { ctx, p };
    };
    const acts = async () => {
        const { ctx, p } = await open('builtin:korea');
        const r = await p.evaluate(() => {
            const K = HemiKit, M = K.mods.issues, R = HemiReaction, E = HemiEconomy.state, o = {}, A = M.api;
            // 이념에서 읽은 자리 — 더불어민주당이 국민의힘보다 왼쪽
            const dem = parties.find(p => /더불어민주당/.test(p.name)), ppp = parties.find(p => /국민의힘/.test(p.name)); o.lean = R.lean(dem).x < R.lean(ppp).x;
            // 세금 — 움직이고, 합은 그대로고, 같은 날 되돌리면 그대로 돌아온다
            const s0 = sup(); E.taxes.corp += 3; R.scan(); const s1 = sup(); o.tax = diff(s0, s1); o.sum = Math.abs(total(s0) - total(s1)) < .01; o.line = R.data.open.length; E.taxes.corp -= 3; R.scan(); o.back = diff(s0, sup()); o.empty = R.data.open.length;
            // 여러 번 다시 훑어도 한 번만
            E.spend.welfare = (E.spend.welfare || 5) + 1; R.scan(); const s2 = sup(); R.scan(); R.scan(); o.again = diff(s2, sup());
            // 저장했다 열어도 그대로
            const st = JSON.parse(JSON.stringify(getAppState())); setAppState(st); R.scan(); o.reload = diff(s2, sup()); o.same = JSON.stringify(getAppState().pvIssues) === JSON.stringify(st.pvIssues);
            // 끄면 멈추고, 다시 켜도 꺼 둔 동안의 일로 한꺼번에 움직이지 않는다. 이 게임에만
            const s3 = sup(); HemiPlay.setOwn('action', false); HemiEconomy.state.taxes.corp += 4; R.scan(); o.off = diff(s3, sup()); HemiPlay.setOwn('action', true); R.scan(); o.on = diff(s3, sup()); o.device = localStorage.getItem('hemiLinkOff'); o.own = HemiPlay.dump() || null;
            // 세기
            const size = i => { K.mods.issues.D.re.power = i; return Math.max(...Object.values(R.react({ by: 'gov', dir: [-.8, 0], pop: 0 }) || { x: [0] }).map(v => Math.abs(v[0]))); }; o.power = [size(0), size(1), size(2)]; K.mods.issues.D.re.power = 1; return o;
        });
        assert.ok(r.lean); assert.ok(r.tax.length >= 2, JSON.stringify(r.tax)); assert.ok(r.sum); assert.equal(r.line, 1); assert.deepEqual([r.back, r.empty, r.again, r.reload, r.off, r.on], [[], 0, [], [], [], []]); assert.ok(r.same); assert.deepEqual([r.device, r.own], [null, null]); assert.ok(r.power[0] < r.power[1] && r.power[1] < r.power[2], JSON.stringify(r.power));
        await ctx.close();
    };
    const issue = async () => {
        const { ctx, p } = await open('builtin:germany');
        // 이슈마다 — 글이 다 있고, 대처를 고르면 끝까지 간다
        const r = await p.evaluate(() => {
            const M = HemiKit.mods.issues, A = M.api, o = { bad: [], ids: JSON.stringify([...HemiIssueIds].sort()) === JSON.stringify(HemiIssueList.map(x => x.id).sort()), n: HemiIssueList.length };
            HemiIssueList.forEach(d => d.opts.forEach((_, i) => { const x = A.raise(d.id); if (!x) { o.bad.push(d.id + ' 안 생김'); return; } const t = [A.titleOf(x), ...x && d.opts.map((_, k) => A.optName(x, k))].join(' '); if (/pv\.|[{}]|undefined|NaN/.test(t)) o.bad.push(t); A.choose(x, i); if (x.st === 'open') o.bad.push(d.id + i + ' 안 골라짐'); if (M.D.live.includes(x)) A.finish(x, i % 2 ? 'bad' : 'good'); if (M.D.live.includes(x)) o.bad.push(d.id + i + ' 안 끝남'); }));
            o.sum = Math.round(total(sup())); o.past = M.D.past.length; return o;
        });
        assert.deepEqual(r.bad, []); assert.ok(r.ids && r.n >= 28 && r.past > 0);
        // 창으로 알리고, 고르면 그 대처로
        await p.evaluate(() => { document.querySelectorAll('.hemi-dialog-overlay button').forEach(b => b.click()); const A = HemiKit.mods.issues.api; window.iss = A.raise('housing'); A.popup(iss); }); const win = p.locator('.sm-overlay, .cp-overlay, .sc-overlay, .ca-overlay').last(); await win.getByRole('button').nth(1).click(); assert.equal(await p.evaluate(() => iss.pick), 1);
        // 직접 만든 이슈
        await p.evaluate(() => HemiKit.mods.issues.go('make')); const box = p.locator('#elecSubIssues'); await box.locator('[data-set="u/draft/title"]').fill('수도 이전 논란'); await box.locator('[data-set="u/draft/opts/0/t"]').fill('옮긴다'); await box.locator('[data-set="u/draft/opts/1/t"]').fill('그대로 둔다'); await box.locator('[data-a="ownSave"]').click(); await box.locator('[data-a="ownRaise"]').click();
        assert.deepEqual(await p.evaluate(() => { const M = HemiKit.mods.issues, x = M.D.live.find(x => x.st === 'open'); return [M.api.titleOf(x), M.api.optName(x, 1), M.ui.view]; }), ['수도 이전 논란', '그대로 둔다', 'now']);
        // 쓰는 도중에 화면이 다시 그려져도 글자 · 커서가 그대로고, 쓰고 바로 누른 버튼이 듣는다 (js/feature-kit.js)
        await p.evaluate(() => HemiKit.mods.issues.go('make')); const f = s => box.locator(`[data-set="u/draft/${s}"]`), again = () => p.evaluate(() => HemiKit.mods.issues.render()); await f('title').click(); await p.keyboard.type('수도'); await again(); await p.keyboard.type(' 논란'); await f('opts/0/t').click(); await p.keyboard.type('옮긴다'); await p.keyboard.press('Home'); await p.keyboard.type('꼭 '); await again(); await p.keyboard.type('다 '); await f('opts/1/t').click(); await p.keyboard.type('둔다'); await again(); await box.locator('[data-a="ownSave"]').click();
        await p.waitForFunction(() => HemiKit.mods.issues.D.own.length === 2); assert.deepEqual(await p.evaluate(() => { const o = HemiKit.mods.issues.D.own[1]; return [o.title, ...o.opts.map(x => x.t)]; }), ['수도 논란', '꼭 다 옮긴다', '둔다']);
        // 의회가 붙들고 있는 이슈는 새 이슈를 막지 않고, 여덟 달이 지나면 흐지부지된다. 이슈가 부른 시위는 둘까지, 두 달쯤이면 흩어진다
        const held = await p.evaluate(() => {
            const K = HemiKit, M = K.mods.issues, C = K.mods.civil, A = M.api, o = {}; M.D.live = []; M.D.past = []; M.D.freq = 1; M.D.popup = false;
            const d = HemiIssueList.find(d => d.opts.some(q => (q[6] || {}).bill)), x = A.raise(d.id); A.choose(x, d.opts.findIndex(q => (q[6] || {}).bill)); o.st = x.st; o.due = document.createElement('div'); M.go('now'); o.due = document.getElementById('elecSubIssues').innerText.includes(K.dateText(K.keyAdd(x.at, 240)));
            const rnd = Math.random, lucky = f => { let n = 0; Math.random = () => (n++ % 7) / 100 + .01; try { f(); } finally { Math.random = rnd; } }; // 꼭 일어나게
            lucky(() => advanceNationDate(10)); o.others = M.D.live.length + M.D.past.length - 1; for (let i = 0; i < 7; i++) advanceNationDate(30); o.still = M.D.live.includes(x); for (let i = 0; i < 2; i++) advanceNationDate(30); o.gone = [M.D.live.includes(x), (M.D.past.find(z => z.id === x.id) || {}).end];
            M.D.live = []; const hc = window.HemiCampaign; window.HemiCampaign = { state: {} }; const day = () => { lucky(() => M.api.step(K.nowKey(), 30)); return M.D.live.length; }; o.quiet = day(); window.HemiCampaign = hc; o.loud = day(); // 시나리오에서는 저절로 터지지 않는다
            M.D.freq = 0; M.D.live = []; lucky(() => { for (let i = 0; i < 5; i++) A.finish(A.raise(HemiIssueList.filter(z => !z.need)[i].id), 'ignored'); }); const mine = () => C.api.active().filter(q => q.iss != null).length; o.street = mine(); for (let i = 0; i < 8; i++) advanceNationDate(10); o.home = mine(); return o;
        });
        assert.deepEqual([held.st, held.due, held.still, held.gone, held.street, held.home, held.quiet, held.loud], ['bill', true, true, [false, 'bad'], 2, 0, 0, 1], JSON.stringify(held)); assert.ok(held.others > 0, JSON.stringify(held));
        // 시나리오 규칙 — 일으키고, 확인한다
        assert.deepEqual(await p.evaluate(() => { const M = HemiKit.mods.issues, R = HemiKit.ruleFns; M.D.live = []; M.D.past = []; const at = [R.cond.issue({ of: 'open', id: 'any', gte: 1 })]; R.eff.start_issue({ id: 'housing' }); at.push(R.cond.issue({ of: 'open', id: 'housing', gte: 1 }), R.cond.issue({ of: 'open', id: 'flood', gte: 1 }), R.cond.issue({ of: 'good', id: 'any', eq: 0 })); return at; }), [false, true, false, true]);
        assert.deepEqual(await p.evaluate(() => [HemiFeatureRules.list('cond').some(r => (r.type || r.id || r) === 'issue'), HemiFeatureRules.list('eff').some(r => (r.type || r.id || r) === 'start_issue')]), [true, true]);
        await ctx.close();
    };
    // 구경만 하면 세이브에 아무것도 남지 않고, 경제를 처음 연 날에 바꾼 세금에도 반응한다
    const first = async () => {
        const { ctx, p } = await open('builtin:germany', true);
        const r = await p.evaluate(() => { const has = () => 'pvIssues' in getAppState(), o = { ready: HemiEconomy.ready }; HemiReaction.scan(); o.none = has(); HemiEconomy.ensureInit(); o.opened = has(); const s0 = sup(); HemiEconomy.state.taxes.corp += 3; HemiReaction.scan(); o.tax = diff(s0, sup()).length; o.kept = has(); return o; });
        assert.equal(r.ready, false); assert.deepEqual([r.none, r.opened, r.kept], [false, false, true]); assert.ok(r.tax >= 2, JSON.stringify(r)); await ctx.close();
    };
    // 자주 · 강하게 · 정부가 알아서 — 8년. 지지율의 합이 지켜지고, 어느 정당도 사라지거나 휩쓸지 않으며, 기록이 끝없이 늘지 않는다
    const long = async preset => {
        const { ctx, p } = await open(preset), r = await p.evaluate(() => {
            const M = HemiKit.mods.issues, R = HemiReaction, s0 = sup(), top = Math.max(...Object.values(s0)); M.D.freq = 3; M.D.auto = true; M.D.re.power = 2; let hi = 0, lo = 100, bad = false; const big = Object.keys(s0).sort((a, b) => s0[b] - s0[a]).slice(0, 2);
            for (let i = 0; i < 104; i++) { const E = HemiEconomy.state; if (i % 6 === 0) E.taxes.corp += i % 12 ? -1 : 1; advanceNationDate(28); const s = sup(), v = Object.values(s); hi = Math.max(hi, ...v); lo = Math.min(lo, ...big.map(k => s[k] || 0)); bad = bad || v.some(x => !Number.isFinite(x) || x < 0); }
            return { hi, lo, bad, top, sum: total(sup()), sum0: total(s0), past: M.D.past.length, feed: M.D.re.feed.length, size: JSON.stringify(M.D).length };
        });
        console.log(preset, JSON.stringify(r)); assert.ok(!r.bad && r.hi < 75 && r.lo > 5, JSON.stringify(r)); assert.ok(r.past > 40 && r.feed <= 160 && r.size < 160000, JSON.stringify(r)); await ctx.close();
    };
    const res = await Promise.allSettled([acts(), issue(), first(), long('builtin:uk'), long('builtin:korea')]), bad = res.filter(r => r.status === 'rejected'); bad.forEach(r => console.error(r.reason));
    await browser.close(); assert.deepEqual(errors, []); if (bad.length) process.exit(1); console.log('이슈 · 행동 연동 통과');
})().catch(e => { console.error(e); process.exit(1); });
