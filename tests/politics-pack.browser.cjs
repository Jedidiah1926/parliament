// 1.7.5 지방정부 · 1.7.6 연정 협상 · 1.7.7 선거운동 · 1.7.8 정치인과 사법 — 본 게임(개발자 모드 없이)에서 열리고, 튜토리얼 · 저장 · 시나리오 규칙 · 옛 미리보기 세이브까지 이어지는지
//   python3 -m http.server 8000 & node tests/politics-pack.browser.cjs        SHOT=경로 를 주면 화면을 찍는다
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT;
const MODS = ['localgov', 'compact', 'campaigning', 'politicians', 'court', 'review', 'impeach'];
// 과정마다 실습에서 누를 것
const LESSONS = {
    localgov: { 1: ['[data-a="makeAll"]'] }, compact: { 1: ['[data-a="new"]'], 2: [['[id^="cpItem_"]', '최저임금'], '[data-a="addItem"]'] }, campaigning: { 0: ['[data-a="new"]'], 1: ['[data-a="begin"]', '확인'], 2: ['[data-a="rally"]'] }, politicians: { 0: ['[data-a="begin"]', '확인'], 1: ['[data-a="open"]'] }, judiciary: { 0: ['[data-a="fill"]'] },
};
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async (lang) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage(); await ctx.route('https://fonts.googleapis.com/**', r => r.abort()); if (lang) await ctx.addInitScript(l => localStorage.setItem('hemiLang', l), lang); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); return { ctx, p }; };
    const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && (activeSlotId || unsavedPlay) && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
    const boot = async (p, date = true) => { await p.goto(base + '/index.html'); await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany')); await p.goto(base + '/main.html'); await ready(p); if (date) await p.evaluate(() => { for (const [k, v] of [['nationDateEra', ''], ['nationDateYear', 2026], ['nationDateMonth', 3], ['nationDateDay', 1]]) document.getElementById(k).value = v; }); };
    const box = (m) => p => p.evaluate(m => { const d = HemiKit.mods[m].def; return (d.main === 'election' ? 'elecSub' : 'content') + d.sub[0].toUpperCase() + d.sub.slice(1); }, m);

    // 모든 화면 — 빈 상태에서 글자가 깨지지 않고 옆으로 넘치지 않는다. 쓰지 않으면 세이브에 칸이 없다
    const views = lang => async () => {
        const { ctx, p } = await open(lang); await boot(p); assert.equal(await p.evaluate(() => HemiDev.isOn()), false);
        assert.deepEqual(await p.evaluate(m => m.filter(k => !HemiKit.mods[k]), MODS), []); assert.equal(await p.locator('#sideNav [data-locked-id]').count(), 3);
        for (const k of MODS) for (const v of await p.evaluate(k => HemiKit.mods[k].def.views, k)) { const id = await box(k)(p), t = await p.evaluate(([k, v, id]) => { HemiKit.mods[k].go(v); const b = document.getElementById(id); return { on: b.classList.contains('active'), text: b.innerText, wide: b.scrollWidth - b.clientWidth, tabs: b.querySelectorAll('.sub-tab-container, .nw-views').length }; }, [k, v, id]); assert.ok(t.on, `${k} ${v} ${lang || ''}`); await p.waitForFunction(v => { const on = [...document.querySelectorAll('#sideNav .mn-item.active')]; return on.length === 1 && (on[0].dataset.sideView || '').split('/')[1] === v; }, v, { timeout: 5000 }).catch(() => assert.fail(`${k} ${v} 사이드바 하위 항목`)); assert.equal(t.tabs, 0); assert.doesNotMatch(t.text, /sim\.\w+\.|pv\.\w|undefined|NaN|\[object|미리보기/, `${k} ${v}`); if (lang === 'en') assert.doesNotMatch(t.text.replace(/[가-힣 ]+(?=\n|$)/g, x => (/[가-힣]{2}/.test(x) ? '' : x)), /지방정부|연정 협상|선거운동|재판관/, `${k} ${v}`); assert.ok(t.wide <= 1, `${k} ${v} 넘침 ${t.wide}`); }
        assert.deepEqual(await p.evaluate(() => Object.keys(getAppState()).filter(k => /^pv/.test(k))), []); assert.deepEqual(await p.evaluate(() => (HemiLang.missing ? [...HemiLang.missing()] : [])), []);
        // 간단 메뉴에는 나오지 않고 전체 메뉴에서는 폴더 안에 있다
        await p.evaluate(() => { switchSubTab('setup', 'party'); changeSaveView({ menuMode: 'simple' }); }); await p.waitForTimeout(300); const seen = () => p.evaluate(() => { const vis = e => { for (; e && e.id !== 'sideNav'; e = e.parentElement) if (e.style.display === 'none') return false; return true; }; return ['subTabLocalgov', 'subTabCompact', 'elecSubTabCampaigning', 'subTabPoliticians', 'subTabSupreme'].filter(id => [...document.querySelectorAll(`#sideNav [data-side-view^="${id}/"]`)].some(vis)); }); assert.deepEqual(await seen(), []);
        await p.evaluate(() => changeSaveView({ menuMode: 'full' })); await p.waitForTimeout(300); assert.equal((await seen()).length, 5); await ctx.close();
    };
    // 튜토리얼 과정 — 잠기지 않았고 끝까지 간다 (날짜가 없는 세이브에서도)
    const lesson = id => async () => {
        const { ctx, p } = await open(); await boot(p, false); const i = await p.evaluate(id => HemiTutorial.catalog().findIndex(l => l.id === id && !l.locked && l.avail), id); assert.ok(i >= 0, id); await p.evaluate(i => HemiTutorial.start(i), i);
        await p.waitForFunction(() => HemiTutorial.isActive() && HemiTutorial.state().mode === 'step'); const nx = p.locator('.tut-next'), n = await p.evaluate(() => HemiTutorial.lessons[HemiTutorial.state().lesson].steps);
        for (let k = 0; k < n; k++) {
            assert.equal(await p.evaluate(() => HemiTutorial.state().step), k, id); await p.waitForTimeout(150); assert.equal(await p.evaluate(() => document.querySelector('.tut-layer').classList.contains('tut-no-target')), false, `${id} ${k}`);
            const acts = LESSONS[id][k]; if (acts) { assert.equal(await nx.isDisabled(), true, `${id} ${k} 실습 전에는 막힘`); const b = p.locator('[id^="content"].active, [id^="elecSub"].active'); for (const a of acts) { if (a === '확인') await p.locator('.hemi-dialog-overlay button').first().click(); else if (Array.isArray(a)) await p.locator(a[0]).fill(a[1]); else await b.locator(a).first().click(); } }
            await p.waitForFunction(() => !document.querySelector('.tut-next').disabled).catch(() => assert.fail(`${id} ${k} 다음이 열리지 않음`)); if (SHOT && k < 2) await p.screenshot({ path: `${SHOT}-${id}${k}.png` }); await nx.click(); await p.waitForTimeout(100);
        }
        assert.equal(await p.evaluate(() => HemiTutorial.state().mode), 'complete', id); await ctx.close();
    };
    // 실제로 써 보고 저장 왕복, 시나리오 조건 · 효과가 모두 돌아간다
    const play = async () => {
        const { ctx, p } = await open(); await boot(p); const click = async (m, v, sel) => { await p.evaluate(([m, v]) => HemiKit.mods[m].go(v), [m, v]); await p.locator(`#${await box(m)(p)} ${sel}`).first().click(); };
        await click('localgov', 'list', '[data-a="makeAll"]'); await click('compact', 'talks', '[data-a="new"]'); await click('campaigning', 'plan', '[data-a="new"]'); await p.locator('#elecSubCampaigning [data-a="begin"]').first().click(); await click('court', 'bench', '[data-a="fill"]'); await p.evaluate(() => { HemiPeople.people.push({ id: 'pv1', name: '시험 인물' }); HemiKit.mods.politicians.set('d/ex/pv1/fame', 77); });
        await p.evaluate(() => advanceNationDate(40)); const n = await p.evaluate(() => [Object.keys(HemiKit.mods.localgov.D.units).length, HemiKit.mods.compact.D.talks.length, HemiKit.mods.campaigning.D.cps.length, HemiKit.mods.court.D.judges.length]); assert.ok(n.every(x => x > 0), n.join());
        const round = await p.evaluate(() => { const sort = o => (Array.isArray(o) ? o.map(sort) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sort(o[k])])) : o), all = () => JSON.stringify(sort(HemiKit.order.map(m => m.dump()))), was = all(), a = JSON.parse(JSON.stringify(getAppState())); setAppState(a); return [was, all()]; }); assert.equal(round[1], round[0], '저장 왕복');
        assert.deepEqual(await p.evaluate(() => [...HemiFeatureRules.list('cond').filter(k => !HemiKit.ruleFns.cond[k]), ...HemiFeatureRules.list('eff').filter(k => !HemiKit.ruleFns.eff[k])]), []);
        assert.deepEqual(await p.evaluate(() => { const R = HemiFeatureRules, bad = []; [['cond', R.COND], ['eff', R.EFF]].forEach(([kind, t]) => Object.keys(t).forEach(k => { if (t[k].ver) bad.push(k + ' ver'); const v = R.defaults(k, kind), c = R.check(k, v, kind); if (c) bad.push(k + ' ' + c); if (/sim\.|undefined/.test(R.label(k, kind) + (kind === 'cond' ? R.say(k, v, 'gte', x => x) : ''))) bad.push(k + ' 글자'); })); return bad; }), []);
        await p.evaluate(() => { HemiFeatureRules.list('cond').forEach(k => HemiKit.ruleFns.cond[k](HemiFeatureRules.defaults(k, 'cond'))); HemiFeatureRules.list('eff').forEach(k => HemiKit.ruleFns.eff[k](HemiFeatureRules.defaults(k, 'eff'))); });
        // 도움말에도 있다
        await p.evaluate(() => { switchMainTab('help'); switchSubTab('help', 'helpcourt'); }); assert.match(await p.locator('#contentHelpcourt').innerText(), /최고 법원[\s\S]*탄핵/); assert.match(await p.locator('#contentHelpsetup').textContent(), /연정 협상/); await ctx.close();
    };
    // 없앤 미리보기(teaser75 ~ teaser78)의 세이브는 시작 화면이 본 게임 목록으로 옮긴다
    const migrate = async () => {
        const { ctx, p } = await open(); await p.goto(base + '/index.html'); await p.evaluate(() => [75, 76, 77, 78].forEach(n => localStorage.setItem(`hemicycleTeaserV2-${n}:hemiParliamentSaveSlots`, JSON.stringify([{ id: 'old' + n, name: '미리보기 ' + n, updatedAt: n, state: {} }])))); await p.reload();
        await p.waitForFunction(() => [75, 76, 77, 78].every(n => !localStorage.getItem(`hemicycleTeaserV2-${n}:hemiParliamentSaveSlots`))); assert.ok(await p.evaluate(() => [75, 76, 77, 78].every(n => (localStorage.getItem('hemiParliamentSaveSlots') || '').includes('old' + n)))); await ctx.close();
    };
    try {
        const jobs = [views(), views('en'), play, migrate, ...Object.keys(LESSONS).map(lesson)], bad = [];
        await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()().catch(e => bad.push(e.stack)); })); assert.deepEqual([...bad, ...errors], []); console.log('1.7.5 ~ 1.7.8 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
