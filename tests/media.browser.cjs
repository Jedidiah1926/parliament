// 언론사 · 여론조사 (js/media.js, 1.7.2) — 언론사 만들기 · 고치기 · 폐간, 기사 효과 반영, 검열 · 활동 금지, 여론조사와 실제 지지율 구분, 저장 왕복
//   python3 -m http.server 8000 & node tests/media.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
        await p.evaluate(() => startFromPresetOnBoot('builtin:korea')); await p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));
        const S = () => p.evaluate(() => JSON.parse(JSON.stringify(HemiMedia.state)));
        const ok = async () => { await p.locator('.hemi-dialog-btn:not(.cancel)').first().click(); await p.waitForTimeout(60); };
        const O = '#elecSubOutlets ', P = '#elecSubPolls ', A = '#elecSubArticles ';
        assert.equal(await p.evaluate(() => 'media' in getAppState()), false); // 쓰지 않으면 세이브에 칸이 없다
        const party = await p.evaluate(() => { const x = parties.find(q => q.name === '국민의힘'), y = parties.find(q => q.name === '더불어민주당'); x.isRuling = false; y.isRuling = true; elecStore.house[x.id].prob = 40; elecStore.house[y.id].prob = 38; HemiNews.setApproval('president', 50); HemiNews.setApproval('cabinet', 50); return { opp: String(x.id), gov: String(y.id) }; });
        await p.evaluate(() => { for (const [k, v] of [['nationDateEra', ''], ['nationDateYear', 2026], ['nationDateMonth', 10], ['nationDateDay', 31]]) document.getElementById(k).value = v; });
        const prob = id => p.evaluate(id => elecStore.house[id].prob, id);

        // ---- 언론사 만들기 ----
        await p.evaluate(() => { switchMainTab('election'); elecSwitchSub('outlets'); });
        await p.locator(O + '[data-new]').click();
        await p.locator(O + '[data-save]').click(); assert.match(await p.locator('.hemi-dialog').innerText(), /이름을 적어/); await ok();
        await p.locator(O + '[data-f="name"]').fill('한겨울일보'); await p.locator(O + '[data-t="broadcast"]').click(); await p.locator(O + '[data-f="founded"]').fill('1988-05-15'); await p.locator(O + '[data-f="hq"]').fill('서울');
        await p.locator(O + '[data-logo-file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
        await p.waitForSelector(O + 'img.md-logo');
        const setN = async (k, v) => { const i = p.locator(`${O}[data-sn="${k}"]`); await i.fill(String(v)); await i.dispatchEvent('change'); };
        await setN('influence', 100); await setN('p:' + party.gov, -100); await setN('p:' + party.opp, 100); await p.locator(O + '[data-age="y"]').click();
        await p.locator(O + '[data-save]').click();
        let o = (await S()).outlets[0];
        assert.deepEqual([o.name, o.type, o.founded, o.hq, o.influence, o.ages, o.prefs[party.gov], o.status, o.logo.startsWith('data:image/')], ['한겨울일보', 'broadcast', '1988-05-15', '서울', 100, ['y'], -100, 'active', true]);

        // ---- 기사: 힘 ×2 · 우호 정당 좋은 소식 ×1.5 · 발행 취소하면 정확히 되돌린다 ----
        const article = (outlet, id, delta, extra) => p.evaluate(([outlet, id, delta, extra]) => HemiNews.publishNew({ title: '기사', outlet, effects: [{ party: id, add: delta }], ...(extra || {}) }), [outlet, id, delta, extra]);
        const a1 = await article('한겨울일보', party.opp, 1); assert.equal(await prob(party.opp), 43); // 1 × 2 × 1.5
        const a2 = await article('한겨울일보', party.gov, -1); assert.equal(await prob(party.gov), 35); // 적대 정당의 나쁜 소식 1 × 2 × 1.5
        await p.evaluate(ids => ids.forEach(id => HemiNews.unpublish(id)), [a1, a2]); assert.equal(await prob(party.opp), 40); assert.equal(await prob(party.gov), 38);
        const a3 = await article('다른신문', party.opp, 1); assert.equal(await prob(party.opp), 41); await p.evaluate(id => HemiNews.unpublish(id), a3); // 등록하지 않은 이름은 예전 그대로
        // 편집 화면에서 미리 보여 준다
        await p.locator(O + '[data-write]').click(); assert.equal(await p.locator(A + '[data-f="outlet"]').inputValue(), '한겨울일보');
        // 언론사는 우리 목록으로 고르고, 단추 줄은 패널 바닥까지 채워 아래로 내용이 비치지 않는다
        await p.locator(A + '[data-f="outlet"]').click(); await p.waitForSelector('.hemi-pop-suggest'); assert.ok((await p.locator('.hemi-pop [role="option"]').allTextContents()).includes('한겨울일보')); await p.keyboard.press('Escape');
        const foot = await p.evaluate(q => { const f = document.querySelector(q + '.nw-foot'), c = f.closest('.controls-content'), at = () => { const a = f.getBoundingClientRect(), b = c.getBoundingClientRect(); return [a.left - b.left, a.bottom - b.bottom]; }; c.scrollTop = 200; const mid = at(); c.scrollTop = 1e6; const end = at(); c.scrollTop = 0; return [...mid, ...end]; }, A);
        assert.ok(foot.every(v => Math.abs(v) < 1.5), '단추 줄이 바닥에 붙음 ' + foot);
        assert.match(await p.locator(A + '[data-media-note]').innerText(), /×2\.00/);
        await p.locator(A + '[data-f="title"]').fill('단독 보도'); await p.locator(A + '[data-eff-add]').click(); await p.locator(A + '[data-eff-target]').selectOption('party:' + party.opp);
        assert.match(await p.locator(A + '[data-media-note]').innerText(), /국민의힘 \+3/); await p.locator(A + '[data-save-pub]').click(); assert.equal(await prob(party.opp), 43);

        // ---- 이름을 바꾸면 기사도 따라간다 · 기록 ----
        await p.evaluate(() => elecSwitchSub('outlets')); await p.locator(O + '[data-edit]').click(); await p.locator(O + '[data-f="name"]').fill('새겨울일보'); await p.locator(O + '[data-save]').click();
        assert.equal(await p.evaluate(() => HemiNews.state.articles.filter(a => a.outlet === '새겨울일보').length), 3);
        await p.locator(O + '[data-rec]').click(); const rec = await p.locator(O).innerText(); assert.match(rec, /단독 보도/); assert.match(rec, /이름 변경: 한겨울일보 → 새겨울일보/); await p.locator(O + '[data-back]').click();
        // 기사에만 있던 언론사 등록
        await p.locator(O + '[data-import]').click(); assert.deepEqual((await S()).outlets.map(x => x.name), ['새겨울일보', '다른신문']);

        // ---- 폐간 · 다시 열기 ----
        const card = n => p.locator(O + '.md-card', { hasText: n });
        await card('다른신문').locator('[data-close]').click(); await ok(); assert.equal((await S()).outlets[1].status, 'closed');
        const a4 = await article('다른신문', party.opp, 5); assert.equal(await p.evaluate(id => HemiNews.state.articles.find(a => a.id === id).status, a4), 'draft'); assert.equal(await prob(party.opp), 43);
        await card('다른신문').locator('[data-resume]').click(); assert.equal((await S()).outlets[1].status, 'active');

        // ---- 언론 자유 · 검열 · 활동 금지 ----
        await p.locator(O + '[data-v="press"]').click(); await p.locator(O + '[data-c-on]').click(); await ok();
        let s = await S(); assert.equal(s.press.censor.on, true); assert.equal(s.press.freedom, 55); assert.equal(await p.evaluate(() => HemiNews.approval('cabinet')), 48);
        const a5 = await article('새겨울일보', party.gov, -1); assert.equal(await prob(party.gov), 38); assert.equal(await p.evaluate(id => !!HemiNews.state.articles.find(a => a.id === id).censored, a5), true);
        await p.evaluate(() => elecSwitchSub('articles')); assert.equal(await p.locator(A + '.nw-card', { hasText: '검열로 막힘' }).count(), 1);
        await p.locator(A + '[data-exempt]').click(); assert.equal(await prob(party.gov), 35); await p.evaluate(id => HemiNews.unpublish(id), a5);
        await p.evaluate(() => { HemiMedia.state.press.censor.mode = 'soften'; }); const a6 = await article('새겨울일보', party.gov, -1); assert.equal(await prob(party.gov), 36.5); await p.evaluate(id => HemiNews.unpublish(id), a6);
        await p.evaluate(() => elecSwitchSub('outlets')); await p.locator(O + '[data-c-on]').click(); assert.equal((await S()).press.censor.on, false);
        await p.locator(O + '[data-days]').selectOption('30'); await p.locator(O + '[data-ban]').click(); await ok(); s = await S(); assert.equal(s.outlets[0].status, 'suspended'); assert.ok(s.outlets[0].until > 20260000);
        await p.evaluate(() => { advanceNationDate(1, 'month'); advanceNationDate(1, 'month'); }); await p.waitForTimeout(150); s = await S();
        while (await p.locator('.hemi-dialog-btn.cancel').count()) { await p.locator('.hemi-dialog-btn.cancel').first().click(); await p.waitForTimeout(60); } // 경제가 지난 기간을 계산할지 묻는 창
        assert.equal(s.outlets[0].status, 'active'); // 기한이 지나면 저절로 풀린다
        await p.evaluate(() => elecSwitchSub('outlets')); await p.locator(O + '[data-shut]').click(); await ok(); assert.equal((await S()).outlets[0].status, 'shut'); await p.locator(O + '[data-lift]').click(); assert.equal((await S()).outlets[0].status, 'active');

        // ---- 여론조사 ----
        await p.evaluate(() => elecSwitchSub('polls')); await p.locator(P + '[data-v="agencies"]').click(); await p.locator(P + '[data-new]').click(); await p.locator(P + '[data-f="name"]').fill('한국여론연구소'); await p.locator(P + '[data-f="n"]').fill('2000'); await p.locator(P + '[data-save]').click();
        const before = await p.evaluate(() => JSON.stringify([elecStore, HemiNews.state.approval]));
        await p.locator(P + '[data-poll]').click(); assert.equal(await p.locator(P + '[data-f="n"]').inputValue(), '2000');
        const rows = () => p.evaluate(() => [...document.querySelectorAll('#elecSubPolls [data-rv]')].map(x => Number(x.value)));
        assert.ok(Math.abs((await rows()).reduce((a, b) => a + b, 0) - 100) < .05);
        await p.locator(P + '[data-rv]').first().fill('90'); await p.locator(P + '[data-save-pub]').click(); assert.match(await p.locator('.hemi-dialog').innerText(), /합계 100%/); await ok();
        await p.locator(P + '[data-fit]').click(); assert.ok(Math.abs((await rows()).reduce((a, b) => a + b, 0) - 100) < .05); await p.locator(P + '[data-exact]').click(); await p.locator(P + '[data-save-pub]').click();
        assert.equal(await p.locator('#dispPanelNews.active .nw-chart').count(), 1); assert.match(await p.locator('#nwDisp').innerText(), /한국여론연구소/); assert.match(await p.locator('#nwDisp').innerText(), /±2\.2/);
        for (const k of ['approval', 'candidate']) { await p.locator(P + '[data-new]').click(); await p.locator(`${P}[data-k="${k}"]`).click(); assert.ok((await rows()).length >= 2, k); await p.locator(P + '[data-run]').click(); await p.locator(P + '[data-save-pub]').click(); }
        await p.locator(P + '[data-new]').click(); await p.locator(P + '[data-k="candidate"]').click(); const race = await p.locator(P + '[data-re="race"] option').nth(1).getAttribute('value'); await p.locator(P + '[data-re="race"]').selectOption(race); assert.ok((await rows()).length >= 2); await p.locator(P + '[data-save]').click();
        assert.equal(await p.evaluate(() => JSON.stringify([elecStore, HemiNews.state.approval])), before); // 조사는 실제 지지율을 바꾸지 않는다
        // 표본 오차 — 큰 표본이 더 정확하다
        const miss = await p.evaluate(() => [100, 100000].map(n => { let t = 0; for (let i = 0; i < 60; i++) { const q = { kind: 'party', ch: 'house', n, method: 'phone', agencyId: '', rows: HemiMedia.actualRows({ kind: 'party', ch: 'house' }) }; HemiMedia.sample(q); t += Math.abs(q.rows[0].value - q.rows[0].actual); } return t / 60; })); assert.ok(miss[0] > miss[1] * 5, String(miss));
        await p.locator(P + '[data-hide]').click(); assert.equal(await p.locator('#nwDisp .md-key').count(), 0); await p.locator(P + '[data-hide]').click();
        await p.locator(P + '[data-art]').first().click(); assert.match(await p.locator(A + '[data-f="body"]').inputValue(), /표본오차는 95%/); await p.locator(A + '[data-back]').first().click();

        // ---- 저장 왕복 · 정당 삭제 ----
        const saved = await p.evaluate(() => { const st = JSON.parse(JSON.stringify(getAppState())); setAppState(st); return [st.media, JSON.parse(JSON.stringify(getAppState().media))]; }); assert.deepEqual(saved[1], saved[0]);
        await p.evaluate(id => removeParty(parties.findIndex(x => String(x.id) === id)), party.opp); assert.equal(party.opp in (await S()).outlets[0].prefs, false);
        await p.evaluate(() => { const st = getAppState(); delete st.media; setAppState(st); }); assert.equal((await S()).outlets.length, 0); // 예전 세이브
        assert.deepEqual(errors, []);
        console.log('media: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
