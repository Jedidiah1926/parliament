// 미리보기 (js/preview, teaser74 ~ teaser79) — 개발자 모드가 꺼져 있으면 잠긴 메뉴 · 잠긴 과정 말고는 아무것도 없고, 켜면 버전마다 화면이 열린다
//   python3 -m http.server 8000 & node tests/preview.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT, CODE = '22zsze7nlqm';
const TABS = { 74: ['civil'], 75: ['localgov'], 76: ['compact'], 77: ['campaigning'], 78: ['politicians', 'court', 'review', 'impeach'], 79: ['annals'] }, LOCKED = { 74: ['elecSubTabCivil'], 75: ['subTabLocalgov'], 76: ['subTabCompact'], 77: ['elecSubTabCampaigning'], 78: ['subTabPoliticians', 'subTabSupreme', 'subTabReview', 'subTabImpeach'], 79: ['subTabAnnals'] };
const LESSONS = { civil: '1.7.4', localgov: '1.7.5', compact: '1.7.6', campaigning: '1.7.7', politicians: '1.7.8', judiciary: '1.7.8', annals: '1.7.9' }, pages = Object.keys(TABS);
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    const errors = [];
    const open = async dev => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }); await ctx.route('https://fonts.googleapis.com/**', r => r.abort()); if (dev) await ctx.addInitScript(c => localStorage.setItem('hemicycleDevMode', c), CODE); const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); return { ctx, p }; };
    const boot = async (p, page, preset = 'builtin:germany') => { await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(`${base}/${page}`); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad')); };
    const lockIds = p => p.evaluate(() => [...document.querySelectorAll('#sideNav [data-locked-id]')].map(e => e.dataset.lockedId).sort());

    // ---- 본편 파일에는 미리보기 코드가 없다 ----
    ['index.html', 'main.html'].forEach(f => assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /js\/preview\/|lang\/preview\.js/, f));

    const off = async () => {
        const { ctx, p } = await open(false), got = []; p.on('request', r => { if (/js\/preview\/|lang\/preview\.js/.test(r.url())) got.push(r.url()); });
        await boot(p, 'main.html'); assert.deepEqual(await lockIds(p), Object.values(LOCKED).flat().sort()); assert.equal(await p.evaluate(() => typeof window.HemiPreview), 'undefined');
        for (const id of ['subTabLocalgov', 'subTabReview']) { const it = p.locator(`#sideNav [data-locked-id="${id}"]`); await it.evaluate(e => e.click()); const d = p.locator('.hemi-dialog-overlay'); assert.match(await d.innerText(), /1\.7\.[58]/); assert.equal(await d.locator('button').count(), 1); await d.locator('button').click(); }
        const cat = await p.evaluate(() => HemiTutorial.catalog().filter(l => l.locked)); assert.deepEqual(Object.fromEntries(cat.map(l => [l.id, l.locked])), LESSONS); assert.ok(cat.every(l => !l.avail));
        await p.evaluate(() => HemiTutorial.start(0)); await p.locator('.tut-toc').click(); await p.locator('.tut-tab[data-tab="detail"]').click(); assert.match(await p.locator('.tut-folder-head[data-folder="next"] .tut-folder-count').innerText(), /🔒/); await p.locator('.tut-folder-head[data-folder="next"]').click();
        assert.equal(await p.locator('.tut-lesson-locked').count(), 7); if (SHOT) await p.screenshot({ path: SHOT + '-lock.png' });
        // 시작 화면의 튜토리얼 창
        await p.goto(base + '/index.html'); await p.evaluate(() => openSaveSelectModal('tutorial')); await p.locator('#tutDetailList [data-folder="next"]').click(); const cards = p.locator('#tutDetailList .tut-card'); assert.equal(await cards.count(), 7); assert.equal(await cards.first().isDisabled(), true); assert.match(await cards.first().innerText(), /1\.7\.4 업데이트에서 열립니다/); if (SHOT) await p.screenshot({ path: SHOT + '-lock-home.png' });
        // 미리보기 주소를 바로 열어도 들어가지 못한다
        for (const n of pages) { await p.goto(`${base}/teaser${n}.html`); await p.waitForURL(u => !/teaser/.test(u.href)); }
        await ctx.close();
    };
    // 화면마다: 그 버전까지의 탭만 열리고 나머지는 아직 잠겨 있다. 세이브에 담기고 되돌아온다
    const page = async n => {
        const { ctx, p } = await open(true); await boot(p, `teaser${n}.html`); const upto = pages.filter(x => x <= n), keys = upto.flatMap(x => TABS[x]);
        assert.deepEqual(await p.evaluate(() => HemiPreview.order.map(m => m.key).sort()), keys.slice().sort(), n); assert.deepEqual(await lockIds(p), pages.filter(x => x > n).flatMap(x => LOCKED[x]).sort(), n);
        for (const k of TABS[n]) for (const v of await p.evaluate(k => HemiPreview.mods[k].def.views, k)) { const t = await p.evaluate(([k, v]) => { const m = HemiPreview.mods[k]; m.go(v); const id = (m.def.main === 'election' ? 'elecSub' : 'content') + m.def.sub[0].toUpperCase() + m.def.sub.slice(1), b = document.getElementById(id); return { on: b.classList.contains('active'), text: b.innerText, wide: b.scrollWidth - b.clientWidth }; }, [k, v]); assert.ok(t.on, `${k} ${v}`); await p.waitForFunction(v => { const on = [...document.querySelectorAll('#sideNav .mn-item.active')]; return on.length === 1 && (on[0].dataset.sideView || '').split('/')[1] === v; }, v, { timeout: 5000 }).catch(() => assert.fail(`${k} ${v} 사이드바 하위 항목`)); assert.doesNotMatch(t.text, /pv\.\w|undefined|NaN|\[object/, `${k} ${v}`); assert.ok(t.wide <= 1, `${k} ${v} 넘침 ${t.wide}`); }
        const s = await p.evaluate(() => { const clean = Object.keys(getAppState()).filter(k => /^pv/.test(k)); return clean; }); assert.deepEqual(s, [], '쓰지 않은 미리보기는 세이브에 남지 않는다');
        // 고치면 남는다 — 아직 세이브에 없던 자리도
        if (n === '79') { await p.evaluate(() => { HemiPeople.people.push({ id: 'pv1', name: '시험 인물' }); HemiPreview.mods.politicians.set('d/ex/pv1/fame', 77); HemiPreview.mods.campaigning.set(`d/funds/${parties[0].id}/cash`, 1234); }); assert.deepEqual(await p.evaluate(() => { const a = JSON.parse(JSON.stringify(getAppState())); setAppState(a); const M = HemiPreview.mods; return [M.politicians.D.ex.pv1.fame, M.campaigning.D.funds[parties[0].id].cash, Object.keys(a).filter(k => /^pv/.test(k)).sort()]; }), [77, 1234, ['pvCampaigning', 'pvPoliticians']]); }
        assert.deepEqual(await p.evaluate(() => (HemiLang.missing ? [...HemiLang.missing()] : [])), []); await ctx.close();
    };
    // 본편의 잠긴 탭 · 잠긴 과정이 개발자 모드에서 그 미리보기로 이어진다
    const ACT = {
        civil: { 1: ['[data-a="new"]'] }, localgov: { 1: ['[data-a="makeAll"]'] }, compact: { 1: ['[data-a="new"]'], 2: [['[id^="cpItem_"]', '최저임금'], '[data-a="addItem"]'] }, campaigning: { 0: ['[data-a="new"]'], 1: ['[data-a="begin"]'], 2: ['[data-a="rally"]'] }, politicians: { 0: ['[data-a="begin"]', '확인'], 1: ['[data-a="open"]'] }, judiciary: { 0: ['[data-a="fill"]'] }, annals: { 0: ['[data-a="begin"]'] },
    };
    const lesson = async id => {
        const { ctx, p } = await open(true); await p.goto(base + '/index.html'); await p.evaluate(() => openSaveSelectModal('tutorial')); await p.locator('#tutDetailList [data-folder="next"]').click(); await p.locator(`#tutDetailList [data-lesson="${id}"]`).click(); await p.waitForURL(new RegExp(`teaser7${LESSONS[id].slice(-1)}`));
        await p.waitForFunction(() => window.HemiTutorial && HemiTutorial.isActive() && HemiTutorial.state().mode === 'step' && !document.getElementById('hemiLoad')); const nx = p.locator('.tut-next'), n = await p.evaluate(() => HemiTutorial.lessons[HemiTutorial.state().lesson].steps);
        for (let i = 0; i < n; i++) {
            const s = await p.evaluate(() => [HemiTutorial.catalog()[HemiTutorial.state().lesson].id, HemiTutorial.state().step]); assert.deepEqual(s, [id, i]); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => document.querySelector('.tut-layer').classList.contains('tut-no-target')), false, `${id} ${i}`);
            const acts = ACT[id][i]; if (acts) { assert.equal(await nx.isDisabled(), true, `${id} ${i} 실습 전에는 막힘`); const box = p.locator('.sub-content.active, .elec-sub-content.active, [id^="content"].active, [id^="elecSub"].active'); for (const a of acts) { if (a === '확인') await p.locator('.hemi-dialog-overlay button').first().click(); else if (Array.isArray(a)) await p.locator(a[0]).fill(a[1]); else await box.locator(a).first().click(); } }
            await p.waitForFunction(() => !document.querySelector('.tut-next').disabled); if (SHOT && i < 2) await p.screenshot({ path: `${SHOT}-${id}${i}.png` }); await nx.click(); await p.waitForTimeout(100);
        }
        assert.equal(await p.evaluate(() => HemiTutorial.state().mode), 'complete', id); await ctx.close();
    };
    const link = async () => { const { ctx, p } = await open(true); await boot(p, 'main.html'); assert.equal(await p.evaluate(() => typeof window.HemiPreview), 'undefined'); await p.locator('#sideNav [data-locked-id="subTabLocalgov"]').evaluate(e => e.click()); await p.locator('.hemi-dialog-overlay button').first().click(); await p.waitForURL(/teaser75/); await ready(p); await p.waitForFunction(() => document.getElementById('subTabLocalgov').classList.contains('active')); assert.deepEqual(await p.evaluate(() => [loadSaveMetas().length, parties.length > 3]), [1, true]); await ctx.close(); };
    // 처음 들어가는 사람 — 미리보기에는 세이브가 없다. 빈 화면에 막히지 않고 세이브를 고르는 창이 뜨며, 고르면 그 미리보기에서 시작한다
    const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
    const fresh = async () => {
        const { ctx, p } = await open(true); await p.goto(base + '/settings.html#etc'); await p.locator('#devTeaserList a').first().click(); await p.waitForURL(/index\.html\?teaser=74/); assert.match(await p.locator('#ssPreview').innerText(), /1\.7\.4/);
        await p.locator('#presetSelectList button').first().click(); await p.waitForURL(/teaser74/); await ready(p); assert.ok(await p.evaluate(() => parties.length > 3 && !!HemiPreview.mods.civil));
        await p.goto(base + '/settings.html#etc'); assert.equal(await p.locator('#devTeaserList a').first().getAttribute('href'), 'teaser74.html');
        // 창을 닫으면 본편으로 돌아온다
        await p.goto(base + '/teaser79.html'); await p.waitForURL(/teaser=79/); await p.locator('#saveSelectOverlay .save-select-close').click(); await p.evaluate(() => openSaveSelectModal('new')); assert.ok(await p.locator('#ssPreview').isHidden()); assert.doesNotMatch(p.url(), /teaser/); await ctx.close();
    };
    // 지도가 든 큰 본편 세이브도 복사본으로 열리고(저장할 자리가 없으면 저장 없이) 원본은 그대로
    const bigCopy = async () => {
        const { ctx, p } = await open(true); await p.goto(base + '/index.html'); const id = await p.evaluate(async () => (await HemiPresets.list()).filter(x => !x.comingSoon).sort((a, b) => HemiPresets.sizeOf(b) - HemiPresets.sizeOf(a))[0].id);
        await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), id); await p.goto(base + '/main.html'); await ready(p); const was = await p.evaluate(() => { saveActiveNow(); return [activeSlotId, parties.length, currentStateJSON().length]; }); assert.ok(was[2] > 3e6, '큰 세이브 ' + was[2]);
        await p.goto(base + '/teaser78.html'); await p.waitForURL(/teaser=78/); await p.evaluate(() => switchSaveSelectTab('continue')); await p.locator('.save-card-main').first().click(); await p.waitForURL(/teaser78/); await ready(p); assert.equal(await p.evaluate(() => parties.length), was[1]); assert.ok(await p.evaluate(() => !document.body.classList.contains('no-open-tab') && !!HemiPreview.mods.court)); await p.evaluate(() => advanceNationDate(1));
        await p.goto(base + '/main.html'); await ready(p); assert.deepEqual(await p.evaluate(() => [activeSlotId, parties.length, loadSaveMetas().length]), [was[0], was[1], 1]); await ctx.close();
    };
    // 시나리오 · 챌린지 편집기 — 개발자 모드에서만 다음 업데이트의 조건 · 효과를 고를 수 있고, 시험 플레이는 그 기능이 있는 미리보기로 간다
    const editorsOff = async () => {
        const { ctx, p } = await open(false); await p.goto(base + '/challenge.html'); await p.waitForFunction(() => !!window.HemiChallengeEditor); await p.locator('[data-add="goals"]').click(); assert.equal(await p.locator('optgroup').count(), 0); assert.equal(await p.evaluate(() => typeof window.HemiPreviewRules), 'undefined');
        assert.deepEqual(await p.evaluate(() => [HemiChallengeEditor.toCond('pv:protest', { of: 'count', op: 'gte', n: 1 }), HemiDev.playPage({ goals: [{ condition: { protest: { of: 'count', gte: 1 } } }] })]), [{ protest: { of: 'count', gte: 1 } }, 'main.html']);
        await p.goto(base + '/scenario.html'); await p.waitForSelector('[data-starter]'); await p.locator('[data-starter]').click(); await p.locator('[data-node="dialogue"]').click(); await p.waitForSelector('[data-guide]'); assert.equal(await p.locator('optgroup').count(), 0); await ctx.close();
    };
    const challenge = async () => {
        const { ctx, p } = await open(true); await p.goto(base + '/challenge.html'); await p.waitForFunction(() => !!window.HemiChallengeEditor); await p.locator('[data-f="title"]').fill('시위 시험'); while (await p.locator('[data-list="goals"] [data-del]').count()) await p.locator('[data-list="goals"] [data-del]').first().click();
        await p.locator('[data-add="goals"]').click(); const row = p.locator('[data-list="goals"]').first(); await row.locator('[data-kind]').selectOption('pv:protest'); await row.locator('[data-p="of"]').selectOption('count'); await row.locator('[data-p="n"]').fill('1'); assert.match(await row.locator('[data-text]').getAttribute('placeholder'), /집회 · 파업 \(열린 수\) 1/); assert.match(await row.innerText(), /1\.7\.4 미리보기 화면/); if (SHOT) await p.screenshot({ path: SHOT + '-chl.png' });
        assert.deepEqual(await p.evaluate(() => HemiChallengeEditor.data.goals[0].condition), { protest: { of: 'count', gte: 1 } });
        await p.locator('#scnPlay').click(); await p.waitForURL(/teaser74/); await p.waitForFunction(() => window.HemiChallenge && HemiChallenge.state && !document.getElementById('hemiLoad')); const met = () => p.evaluate(() => HemiScriptMods.test({ protest: { of: 'count', gte: 1 } }));
        const before = await met(); await p.evaluate(() => HemiPreview.mods.civil.api.start({ name: '시위', mood: 60 })); assert.deepEqual([before, await met()], [false, true]); await ctx.close();
    };
    const scenario = async () => {
        const { ctx, p } = await open(true); await p.goto(base + '/scenario.html'); await p.waitForSelector('[data-starter]'); await p.locator('[data-starter]').click(); await p.locator('[data-node="dialogue"]').click(); const eff = p.locator('[data-guide="focus.1.effects"]'), r = eff.locator('[data-gr="0"]'), at = () => p.evaluate(() => HemiCampaignEditor.data.focus[1].effects[0]);
        await r.locator('[data-gf="type"]').selectOption('politician'); await r.locator('[data-gf="pf:name"]').fill('홍길동'); await r.locator('[data-gf="pf:of"]').selectOption('trust'); await r.locator('[data-gf="pf:value"]').fill('-15'); assert.deepEqual(await at(), { politician: { name: '홍길동', of: 'trust', value: -15 } }); assert.match(await eff.innerText(), /1\.7\.8 미리보기 화면/); if (SHOT) await p.screenshot({ path: SHOT + '-scn.png' });
        assert.deepEqual(await p.evaluate(() => HemiCampaignTools.validate(HemiCampaignEditor.data).filter(x => /politician/.test(x.path + x.message)).length), 0); assert.ok(await p.evaluate(() => { const d = JSON.parse(JSON.stringify(HemiCampaignEditor.data)); d.focus[1].effects[0].politician.of = 'x'; return HemiCampaignTools.validate(d).some(x => x.level === 'error' && /politician/.test(x.path)); }));
        // 조건 · 효과마다 기본값이 검사를 통과하고 편집 칸으로 그려진다
        for (const kind of ['eff', 'cond']) for (const k of await p.evaluate(k => HemiPreviewRules.list(k), kind)) { const box = await p.evaluate(([k, kind]) => { const v = { [k]: HemiPreviewRules.defaults(k, kind) }; return [HemiPreviewRules.check(k, v[k], kind), HemiCampaignGuide.rules('x', 'x', kind, [v], HemiCampaignEditor.data)]; }, [k, kind]); assert.equal(box[0], '', k); assert.doesNotMatch(box[1], /cpg-custom|undefined|pv\.rule/, k); }
        // 미리보기마다 규칙이 실제로 등록돼 있다
        await boot(p, 'teaser79.html'); assert.deepEqual(await p.evaluate(() => [...HemiPreviewRules.list('cond').filter(k => !HemiPreview.ruleFns.cond[k]), ...HemiPreviewRules.list('eff').filter(k => !HemiPreview.ruleFns.eff[k])]), []);
        await p.evaluate(() => { HemiPreviewRules.list('cond').forEach(k => HemiPreview.ruleFns.cond[k](HemiPreviewRules.defaults(k, 'cond'))); HemiPreviewRules.list('eff').forEach(k => HemiPreview.ruleFns.eff[k](HemiPreviewRules.defaults(k, 'eff'))); }); await ctx.close();
    };
    try {
        const jobs = [off, fresh, bigCopy, editorsOff, challenge, scenario, link, ...pages.map(n => () => page(n)), ...Object.keys(LESSONS).map(id => () => lesson(id))]; const bad = [];
        await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()().catch(e => bad.push(e.stack)); })); assert.deepEqual([...bad, ...errors], []); console.log('미리보기 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
