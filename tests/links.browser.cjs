// 1.7.9 미리보기 › 연결 — 사건이 어디로 번지는지, 되풀이되면 약해지는지, 오래 돌려도 한쪽으로 치닫지 않는지
//   python3 -m http.server 8000 & node tests/links.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', CODE = '22zsze7nlqm';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async preset => {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } }); await ctx.route('https://fonts.g*/**', r => r.abort()); await ctx.addInitScript(c => localStorage.setItem('hemicycleDevMode', c), CODE);
        const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(base + '/teaser79.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
        await p.evaluate(() => { [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; }); updateDispInfoBar(); const K = HemiKit, M = K.mods; HemiEconomy.ensureInit(); M.politicians.D.on = true; M.civil.def.on.seedOrg(); K.areas().forEach(a => M.localgov.api.make(a)); M.court.def.on.fill(); K.realParties().forEach(x => HemiPartyPolitics.own(x)); });
        return { ctx, p };
    };
    const events = async () => {
        const { ctx, p } = await open('builtin:germany');
        const r = await p.evaluate(() => {
            const K = HemiKit, M = K.mods, X = M.links, o = {}, [a, b] = K.rulers(), last = () => X.D.feed[0], ids = n => n.kids.map(k => k.link).sort();
            M.compact.def.on.new('coalition'); const t = M.compact.D.talks[0]; [a, b].forEach(x => M.compact.api.join(t, String(x.id))); t.lead = String(a.id); t.items.push({ id: 'i1', text: '약속', kind: 'policy', by: t.lead, pos: {}, status: 'agreed', due: null, billId: 'law1' }); M.compact.api.settle(t); const pact = M.compact.D.pacts[0];
            const boss = { id: 'boss', name: '시험 총리', partyId: a.id }; HemiPeople.people.push(boss); pm.name = boss.name; a.leaderName = boss.name; const trust = Object.values(pact.trust)[0], coh = HemiPartyPolitics.state.parties[a.id].cohesion;
            // 의혹 → 연정 · 당내 정치, 유죄 → 퇴진 시위
            const c = M.politicians.api.newCase('boss', { title: '의혹', sev: 4 }); o.rumour = ids(last()); o.trust = Object.values(pact.trust)[0] < trust; o.coh = HemiPartyPolitics.state.parties[a.id].cohesion < coh;
            K.addAppr(-20); M.politicians.api.move('boss', c, 'guilty'); o.guilty = ids(last()); o.resign = M.civil.api.active().filter(x => x.goal === 'resign').length;
            // 위헌 → 연정의 어긴 약속 → 당대표 신뢰 (두 단계)
            M.review.D.cases.unshift({ id: 'rc', kind: 'law', ref: 'law1', title: '법', votes: {}, status: 'done', result: 'struck' }); M.review.log('case', '법 위헌', '', { how: 'struck', cid: 'rc' }); const s = last(); o.voided = s.kids.map(k => [k.link, k.kids.map(x => x.link).sort()]); o.broken = pact.items[0].status;
            // 되풀이되면 한 줄로 모이고 덜 흔들린다
            const pr = M.civil.api.start({ name: '시위', force: 2 }), n = X.D.feed.length; for (let i = 0; i < 3; i++) M.civil.log('clash', '시위에서 충돌', '', { pid: pr.id, hard: 1 }); o.lines = X.D.feed.length - n; o.times = last().n; o.sum = last().kids.find(k => k.link === 'clashPact').v;
            // 끈 연결은 번지지 않는다
            X.D.off.fallEcon = true; const mood = K.econ().mood; M.compact.api.end(pact, 'collapsed'); o.fall = ids(last()); o.mood = K.econ().mood === mood; X.D.on = false; const len = X.D.feed.length; M.politicians.api.newCase('boss', { title: '또', sev: 3 }); o.off = X.D.feed.length === len; X.D.on = true;
            const st = JSON.parse(JSON.stringify(getAppState())); setAppState(st); o.keep = JSON.stringify(X.D) === JSON.stringify(st.pvLinks); return o;
        });
        assert.deepEqual(r.rumour, ['caseInner', 'caseTrust']); assert.ok(r.trust && r.coh); assert.ok(r.guilty.includes('caseFed')); assert.equal(r.resign, 1);
        assert.deepEqual(r.voided, [['voidPact', ['wordMan', 'wordParty']]]); assert.equal(r.broken, 'broken'); assert.equal(r.lines, 1); assert.equal(r.times, 3); assert.ok(r.sum > -9 && r.sum < -3, String(r.sum));
        assert.ok(!r.fall.includes('fallEcon') && r.fall.includes('fallInner')); assert.ok(r.mood && r.off && r.keep);
        // 그림 — 분야를 누르면 그곳만, 키보드로도
        await p.evaluate(() => { document.querySelectorAll('.hemi-dialog-overlay button').forEach(b => b.click()); HemiKit.mods.links.go('now'); }); await p.locator('#contentLinks [data-a="disp"]').click(); await p.locator('#pvDispLinks .lk-n[data-v="pact"]').focus(); await p.keyboard.press('Enter');
        assert.deepEqual(await p.evaluate(() => [HemiKit.mods.links.ui.node, document.activeElement.dataset.v, document.querySelector('.lk-svg').getBoundingClientRect().height > 200, document.querySelectorAll('#pvDispLinks .lk-row').length > 8]), ['pact', 'pact', true, true]);
        await p.evaluate(() => HemiKit.mods.links.go('all')); await p.locator('#contentLinks details').first().locator('summary').click(); await p.locator('#contentLinks [data-link="pain"]').click(); assert.equal(await p.evaluate(() => HemiKit.mods.links.D.off.pain), true); await ctx.close();
    };
    // 강하게 두고 8년 — 지지율이 0이나 100에 붙지 않고, 기록이 끝없이 늘지 않는다
    const long = async preset => {
        const { ctx, p } = await open(preset), r = await p.evaluate(() => { const K = HemiKit, X = K.mods.links, a = []; X.D.power = 2; for (let i = 0; i < 104; i++) { advanceNationDate(28); a.push(K.appr()); } return { lo: Math.min(...a), hi: Math.max(...a), bad: a.some(v => !Number.isFinite(v)), feed: X.D.feed.length, size: JSON.stringify(X.D).length, mood: K.econ().mood }; });
        assert.ok(!r.bad && r.lo > 5 && r.hi < 95, preset + JSON.stringify(r)); assert.ok(r.feed <= 160 && r.size < 120000); assert.ok(r.mood > 5 && r.mood < 95); await ctx.close();
    };
    await Promise.all([events(), long('builtin:uk'), long('builtin:korea')]);
    assert.deepEqual(errors, []); await browser.close(); console.log('연결 통과');
})().catch(e => { console.error(e); process.exit(1); });
