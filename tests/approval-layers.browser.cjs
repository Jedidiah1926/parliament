// 국정 지지율의 시민 · 이민자 나누기 (js/news.js · js/people.js) — 이민자 화면을 보던 중에도 시민 값이 섞이지 않는지까지
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/approval-layers.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const p = await (await browser.newContext({ viewport: { width: 1500, height: 950 } })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('https://fonts.g*/**', r => r.abort());
    await p.addInitScript(() => { if (!sessionStorage.seen) { sessionStorage.seen = '1'; localStorage.setItem('hemiThemeMode', 'dark'); localStorage.setItem('hemiMenuMode', 'full'); sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'); } });
    await p.goto(base + '/main.html');
    await p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));
    const wait = ms => p.waitForTimeout(ms);
    // 이민자가 있는 나라로 — 지역구마다 시민은 인구의 3/4
    await p.evaluate(() => {
        const s = getAppState(); delete s.news.approvalMig; s.news.approval.pm = 40; // 나누기 전의 세이브
        setAppState(s);
        const all = Object.keys(districtGrid.house).filter(k => districtGrid.house[k]);
        all.forEach(k => { const e = districtPopulation?.house; if (e && !e[k]) e[k] = 1000; });
        all.forEach(k => HemiPeople.setCitizens('house', k, Math.round((Number(districtPopulation?.house?.[k]) || 1000) * .75)));
    });
    const tot = await p.evaluate(() => HemiPeople.totals('house')); assert.ok(tot.cit > 0 && tot.mig > 0, JSON.stringify(tot));
    const val = () => p.evaluate(() => ['citizen', 'migrant', ''].map(w => HemiNews.approval('pm', w)));
    const mix = (c, m) => Math.round((tot.cit * c + tot.mig * m) / (tot.cit + tot.mig) * 10) / 10;
    assert.deepEqual(await val(), [40, 40, 40]); // 예전 세이브는 같은 값에서 출발

    // 두 폴더에 하나씩 — 이민자 화면에서 바꾸면 이민자만
    const side = (dir, i) => p.locator(`#sideNav [data-dir="${dir}"] .mn-subitem`).nth(i);
    await p.evaluate(() => { switchMainTab('election'); elecSwitchSub('mapproval'); }); await wait(400);
    assert.equal(await side('migrant', 2).innerText(), '국정 지지율'); assert.equal(await p.locator('#elecLayerBanner b').innerText(), '이민자 국정 지지율');
    const num = id => p.locator(`#${id} [data-appr="pm"] [data-num]`);
    await num('elecSubMapproval').fill('20'); await num('elecSubMapproval').press('Enter');
    assert.deepEqual(await val(), [40, 20, mix(40, 20)]);
    assert.match(await p.locator('#elecSubMapproval [data-appr="pm"] .nw-appr-all').innerText(), new RegExp(`전체 ${mix(40, 20).toFixed(1)}%`));
    assert.equal(await p.locator('#elecSubMapproval [data-auto]').count(), 0);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    const legend = await p.locator('#nwDisp .nw-leg').allInnerTexts(); assert.ok(legend.some(t => /이민자/.test(t)) && legend.some(t => /시민/.test(t)), legend.join());
    await side('citizen', 2).click(); await wait(200);
    assert.equal(await p.locator('#elecLayerBanner').isVisible(), false); assert.equal(await num('elecSubApproval').inputValue(), '40');
    await p.evaluate(() => elecSwitchSub('overview')); assert.match(await p.locator('#elecSubOverview').innerText(), /40\.0%\s+20\.0%/);

    // 이민자 지지율에서 바로 넘어와도 시민 값으로 — 안내도 사라진다
    const pid = await p.evaluate(() => { elecSwitchSub('mprob'); const id = parties.find(x => Number(elecStore.house[x.id]?.prob) > 5).id; elecStore.house[id].prob = 7; return id; });
    const prob = () => p.evaluate(id => { const c = HemiPeople.asCitizen(() => elecStore.house[id].prob); return [c, getAppState().people.opinion.migrant.prob.house[id].prob]; }, pid);
    const [cit0] = await prob(); assert.notEqual(cit0, 7);
    for (const sub of ['approval', 'articles', 'outlets', 'polls']) {
        await p.evaluate(s => { elecSwitchSub('mprob'); elecSwitchSub(s); }, sub);
        assert.deepEqual(await p.evaluate(id => [elecStore.house[id].prob, getComputedStyle(document.getElementById('elecLayerBanner')).display], pid), [cit0, 'none'], sub);
    }
    // 이민자 화면을 보는 중의 기사 · 날짜 넘기기도 시민 값에
    const art = await p.evaluate(id => { elecSwitchSub('mprob'); return HemiNews.publishNew({ title: '시험', effects: [{ party: id, add: 3 }, { approval: 'pm', add: -25 }] }); }, pid);
    const r1 = v => Math.round(v * 10) / 10;
    assert.deepEqual((await prob()).map(r1), [r1(cit0 + 3), 7]); assert.deepEqual((await val()).slice(0, 2), [15, 0]);
    await p.evaluate(id => HemiNews.unpublish(id), art); assert.deepEqual((await prob()).map(r1), [r1(cit0), 7]); assert.deepEqual((await val()).slice(0, 2), [40, 20], '취소하면 실제로 움직인 만큼만 되돌린다');
    await p.evaluate(() => { HemiNews.state.auto.on = true; advanceNationDate(40); }); await wait(100);
    assert.equal(await p.evaluate(id => elecStore.house[id].prob, pid), 7, '보던 화면은 이민자 그대로'); 
    assert.equal(await p.evaluate(id => HemiNews.state.history.at(-1).probs[id], pid), r1((await prob())[0]), '기록은 시민 값');

    // 저장했다 불러와도 그대로, "따로 정하기"를 끄면 하나로
    const before = await val(); assert.notEqual(before[0], before[1]);
    await p.evaluate(() => setAppState(JSON.parse(JSON.stringify(getAppState())))); assert.deepEqual(await val(), before);
    await p.evaluate(() => { HemiPeople.setSplit(false); elecSwitchSub('mapproval'); }); assert.deepEqual(await val(), [before[0], before[0], before[0]]);
    await num('elecSubMapproval').fill('33'); await num('elecSubMapproval').press('Enter'); assert.deepEqual(await val(), [33, 33, 33]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('approval-layers: 모두 통과');
})().catch(e => { console.error(e); process.exit(1); });
