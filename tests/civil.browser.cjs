// 여론 › 시민사회 (js/civil.js, 1.7.4)와 경제 예측 막대 — 예전 미리보기 세이브 옮기기, 집회 → 대응 → 양보, 집회법 법안, 저장 왕복, 시나리오 · 챌린지 규칙, 직접 수정 잠금, 간단 메뉴, 영어
//   python3 -m http.server 8000 & node tests/civil.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        const ready = () => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}-${n}.png` }); };
        const box = '#elecSubCivil ', view = v => p.locator(`#sideNav [data-side-view="elecSubTabCivil/${v}"]`).evaluate(e => e.click());

        // ---- 예전 미리보기(teaser74) 세이브는 시작 화면이 본 게임 목록으로 옮긴다 ----
        await p.goto(base + '/index.html'); await p.evaluate(() => localStorage.setItem('hemicycleTeaserV2-74:hemiParliamentSaveSlots', JSON.stringify([{ id: 'cv-old', name: '미리보기 세이브', updatedAt: 1, state: {} }])));
        await p.reload(); await p.waitForFunction(() => !localStorage.getItem('hemicycleTeaserV2-74:hemiParliamentSaveSlots'));
        assert.ok(await p.evaluate(() => (localStorage.getItem('hemiParliamentSaveSlots') || '').includes('cv-old'))); await p.evaluate(() => localStorage.clear());

        // ---- 본 게임, 개발자 모드 없이 ----
        await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany')); await p.goto(base + '/main.html'); await ready();
        assert.equal(await p.evaluate(() => HemiDev.isOn()), false); assert.equal(await p.evaluate(() => 'pvCivil' in getAppState()), false); // 쓰지 않으면 세이브에 칸이 없다
        await p.evaluate(() => { for (const [k, v] of [['nationDateEra', ''], ['nationDateYear', 2026], ['nationDateMonth', 3], ['nationDateDay', 1]]) document.getElementById(k).value = v; HemiKit.mods.civil.go('now'); });
        assert.deepEqual(await p.locator('#sideNav [data-side-view^="elecSubTabCivil/"]').evaluateAll(l => l.map(e => e.dataset.sideView.split('/')[1])), ['now', 'orgs', 'law', 'log']);
        assert.equal(await p.locator('#sideNav [data-locked-id="elecSubTabCivil"]').count(), 0); assert.equal(await p.locator(box + '.sub-tab-container, ' + box + '.nw-views').count(), 0); // 화면은 사이드바에서만 고른다
        for (const v of ['orgs', 'law', 'log', 'now']) { await view(v); const t = await p.locator('#elecSubCivil').evaluate(b => ({ text: b.innerText, wide: b.scrollWidth - b.clientWidth })); assert.doesNotMatch(t.text, /sim\.civil|pv\.|undefined|NaN|미리보기/, v); assert.ok(t.wide <= 1, `${v} 넘침 ${t.wide}`); }

        // ---- 단체 → 집회 → 날짜 → 대응 ----
        await view('orgs'); await p.locator(box + '[data-a="seedOrg"]').click(); assert.equal(await p.evaluate(() => HemiKit.mods.civil.D.orgs.length), 4); await shot('orgs');
        await view('now'); await p.locator(box + '[data-a="new"]').click(); const n0 = await p.evaluate(() => HemiKit.mods.civil.api.total()); assert.ok(n0 > 0, '참가자 ' + n0);
        const appr0 = await p.evaluate(() => HemiKit.appr()); await p.evaluate(() => { const c = HemiKit.mods.civil; c.D.protests[0].mood = 100; c.D.protests[0].kind = 'general'; advanceNationDate(20); });
        const s1 = await p.evaluate(() => { const q = HemiKit.mods.civil.D.protests[0]; return { days: q.hist.length, appr: HemiKit.appr() }; }); assert.ok(s1.days >= 20); assert.ok(s1.appr < appr0, `지지율 ${appr0} → ${s1.appr}`);
        await p.locator(box + '[data-a="stance"][data-v$="|disperse"]').first().click(); const s2 = await p.evaluate(() => { const c = HemiKit.mods.civil.D; return [c.protests[0].stance, c.protests[0].hurt > 0, c.tension > 0, c.log.some(l => l.kind === 'clash')]; }); assert.deepEqual(s2, ['disperse', true, true, true]); await shot('now');
        await p.locator(box + '[data-a="disp"]').click(); await p.waitForFunction(() => document.getElementById('dispPanelPvCivil').classList.contains('active') && document.querySelectorAll('#pvDispCivil .pp-table tr').length > 1); await shot('map');
        // 저장 왕복 · 실행 취소
        const round = await p.evaluate(() => { const a = JSON.parse(JSON.stringify(getAppState())), c = HemiKit.mods.civil, sort = o => (Array.isArray(o) ? o.map(sort) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sort(o[k])])) : o), was = JSON.stringify(sort(c.D)); setAppState(a); return [was, JSON.stringify(sort(c.D))]; }); assert.equal(round[1], round[0], "저장 왕복");
        // 요구를 들어주면 법안이 나온다
        const nb = await p.evaluate(() => bills.length); await p.evaluate(() => { HemiKit.mods.civil.D.protests[0].goal = 'policy'; HemiKit.mods.civil.D.protests[0].demand = '최저임금 인상법'; HemiKit.mods.civil.render(); });
        await p.locator(box + '[data-a="yield"]').first().click(); await p.locator('.hemi-dialog-btn:not(.cancel)').first().click(); await p.waitForFunction(n => bills.length === n + 1, nb);
        assert.deepEqual(await p.evaluate(() => [bills[bills.length - 1].title, HemiKit.mods.civil.D.protests[0].status, HemiKit.mods.civil.D.protests[0].why]), ['최저임금 인상법', 'ended', 'won']);
        // 집회법 — 법안이 통과돼야 바뀐다
        await view('law'); await p.locator(box + '[data-a="law"][data-v="assembly|3"]').click(); assert.equal(await p.evaluate(() => HemiKit.mods.civil.D.law.assembly), 1); await shot('law');
        await p.evaluate(() => { const b = bills[bills.length - 1]; ['house', ...(hasSenateChamber() ? ['senate'] : []), ...(hasThirdChamber() ? ['third'] : [])].forEach(c => { b[c + 'Status'] = 'pass'; }); b.vetoStatus = 'signed'; refreshUI(); }); assert.equal(await p.evaluate(() => getBillOverallStatus(bills[bills.length - 1])), 'passed'); assert.equal(await p.evaluate(() => HemiKit.mods.civil.D.law.assembly), 3);

        // ---- 시나리오 조건 · 효과가 실제로 돈다 ----
        assert.deepEqual(await p.evaluate(() => [...HemiFeatureRules.list('cond').filter(k => !HemiKit.ruleFns.cond[k]), ...HemiFeatureRules.list('eff').filter(k => !HemiKit.ruleFns.eff[k])]), []);
        assert.deepEqual(await p.evaluate(() => { const T = c => HemiScriptMods.test(c), a = T({ protest: { of: 'count', gte: 1 } }); HemiKit.ruleFns.eff.start_protest({ name: '물가 시위', kind: 'march', goal: 'resign', value: 80 }); const b = T({ protest: { of: 'count', gte: 1 } }), l = T({ civil_law: { of: 'assembly', gte: 3 } }); HemiKit.ruleFns.eff.end_protest({}); return [a, b, l, T({ protest: { of: 'count', gte: 1 } })]; }), [false, true, true, false]);

        // ---- 여론 직접 수정을 잠근 시나리오: 만들고 끝내는 것은 막고, 대응은 된다 ----
        await p.evaluate(() => { HemiKit.ruleFns.eff.start_protest({ name: '잠금 시험', value: 50 }); window._lr = HemiCampaign.lockReason; HemiCampaign.lockReason = k => (k === 'opinion' ? '잠겼습니다' : null); }); await view('now');
        const cnt = () => p.evaluate(() => HemiKit.mods.civil.api.active().length); assert.equal(await cnt(), 1); await p.locator(box + '[data-a="new"]').click(); await p.locator(box + '[data-a="stop"]').first().click(); assert.equal(await cnt(), 1);
        await p.locator(box + '[data-a="stance"][data-v$="|talk"]').first().click(); assert.equal(await p.evaluate(() => HemiKit.mods.civil.api.active()[0].stance), 'talk');
        await p.evaluate(() => { HemiCampaign.lockReason = window._lr; }); await p.locator(box + '[data-a="stop"]').first().click(); assert.equal(await cnt(), 0);

        // ---- 경제 예측 막대 ----
        await p.evaluate(() => { HemiEconomy.ensureInit(); switchSubTab('economy', 'monetary'); }); await p.waitForSelector('#mainContentEconomy .econ-fc-r'); assert.equal(await p.locator('#mainContentEconomy .econ-pv-r').count(), 0);
        const fc = await p.evaluate(() => [...document.querySelectorAll('#mainContentEconomy .econ-fc')].filter(e => e.getClientRects().length).map(e => ({ rows: e.querySelectorAll('.econ-fc-r').length, wide: e.scrollWidth - e.clientWidth, text: e.innerText }))); assert.ok(fc.length >= 1); fc.forEach(f => { assert.equal(f.rows, 5); assert.ok(f.wide <= 1); assert.doesNotMatch(f.text, /econ\.|NaN|undefined/); }); await shot('econ');

        // ---- 간단 메뉴에서는 숨기고, 도움말에는 있다 ----
        await p.evaluate(() => changeSaveView({ menuMode: 'simple' })); await p.waitForFunction(() => !document.querySelector('#sideNav [data-side-view="elecSubTabCivil/now"]').getClientRects().length); await p.evaluate(() => changeSaveView({ menuMode: 'full' }));
        // ---- 챌린지 편집기: 개발자 모드 없이 고르고, 본편에서 연다 ----
        await p.goto(base + '/challenge.html'); await p.waitForFunction(() => !!window.HemiChallengeEditor); await p.locator('[data-f="title"]').fill('시위 시험'); while (await p.locator('[data-list="goals"] [data-del]').count()) await p.locator('[data-list="goals"] [data-del]').first().click();
        await p.locator('[data-add="goals"]').click(); const row = p.locator('[data-list="goals"]').first(); await row.locator('[data-kind]').selectOption('pv:protest'); await row.locator('[data-p="of"]').selectOption('count'); await row.locator('[data-p="n"]').fill('1'); assert.match(await row.locator('[data-text]').getAttribute('placeholder'), /집회 · 파업 \(열린 수\) 1/); assert.doesNotMatch(await row.innerText(), /미리보기|1\.7\.4/); await shot('chl');
        await p.locator('#scnPlay').click(); await p.waitForURL(/main\.html/); await p.waitForFunction(() => window.HemiChallenge && HemiChallenge.state && !document.getElementById('hemiLoad')); assert.equal(await p.evaluate(() => HemiScriptMods.test({ protest: { of: 'count', gte: 1 } })), false);
        // ---- 시나리오 편집기 ----
        await p.goto(base + '/scenario.html'); await p.waitForSelector('[data-starter]'); await p.locator('[data-starter]').click(); await p.locator('[data-node="dialogue"]').click(); const r = p.locator('[data-guide="focus.1.effects"] [data-gr="0"]');
        await r.locator('[data-gf="type"]').selectOption('start_protest'); await r.locator('[data-gf="pf:name"]').fill('물가 시위'); await r.locator('[data-gf="pf:kind"]').selectOption('march'); assert.deepEqual(await p.evaluate(() => HemiCampaignEditor.data.focus[1].effects[0]), { start_protest: { name: '물가 시위', kind: 'march', goal: 'policy', value: 60 } });
        assert.doesNotMatch(await p.locator('[data-guide="focus.1.effects"]').innerText(), /미리보기/); assert.equal(await p.evaluate(() => HemiCampaignTools.validate(HemiCampaignEditor.data).filter(x => /start_protest/.test(x.path + x.message)).length), 0);

        // ---- 영어 ----
        const en = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); await en.route('https://fonts.googleapis.com/**', r => r.abort()); await en.addInitScript(() => localStorage.setItem('hemiLang', 'en')); const q = await en.newPage(); q.on('pageerror', e => errors.push('en ' + e.message)); q.setDefaultTimeout(20000);
        await q.goto(base + '/index.html'); await q.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany')); await q.goto(base + '/main.html'); await q.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        for (const v of ['now', 'orgs', 'law', 'log']) { const t = await q.evaluate(v => { const c = HemiKit.mods.civil; if (v === 'now') c.api.start({}); c.go(v); return document.getElementById('elecSubCivil').innerText; }, v); const ko = t.split('\n').filter(l => /[가-힣]/.test(l)); assert.deepEqual(ko, [], 'en ' + v); }
        if (SHOT) await q.screenshot({ path: SHOT + '-en.png' });
        // ---- 지지율이 낮을 때 퇴진 행진이 오래 이어져도 굳은 지지층은 남는다 (한 번에 1년을 넘겨도, 한 달씩 넘겨도). 높을 때는 그대로 다 깎인다 ----
        const worn = await q.evaluate(() => {
            const K = HemiKit, c = K.mods.civil, to = v => K.NW.targets().forEach(t => K.NW.setApproval(t.key, v)), out = {}; for (const [k, v] of [['nationDateYear', 2026], ['nationDateMonth', 3], ['nationDateDay', 1]]) document.getElementById(k).value = v; c.api.active().forEach(x => c.api.end(x, 'faded')); c.def.on.seedOrg();
            to(50); K.wearAppr(-3); out.high = K.appr(); to(8); out.floor = [K.wearAppr(-5), K.appr()];
            to(20); const x = c.api.start({ kind: 'march', goal: 'resign', rulers: K.rulers().map(r => r.id).sort().join(','), mood: 100, force: 3 }); advanceNationDate(365); out.year = K.appr(); for (let i = 0; i < 12; i++) { x.mood = 100; x.force = 3; advanceNationDate(30); } out.long = K.appr(); return out;
        });
        assert.deepEqual([worn.high, worn.floor], [47, [false, 8]]); assert.ok(worn.year < 20 && worn.year >= 7.9 && worn.long >= 7.9 && worn.long <= worn.year, JSON.stringify(worn));
        assert.deepEqual(errors, []); console.log('시민사회 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
