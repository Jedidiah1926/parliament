// 튜토리얼 (js/tutorial.js) — 기본 · 심화 폴더, 새 과정 표시, 메인 메뉴의 튜토리얼 창과 게임 안 목차, 새 과정 4개를 끝까지
//   python3 -m http.server 8000 & node tests/tutorial.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        const shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}-${n}.png` }); };

        // ---- 메인 메뉴 · 시작하기 창의 처음 안내 ----
        await p.goto(base + '/index.html'); await shot('home');
        assert.deepEqual(await p.locator('.home-menu .home-menu-label').evaluateAll(l => l.filter(e => e.getClientRects().length).map(e => e.innerText)), ['시작하기', '튜토리얼', '설정', '로드맵']); assert.equal(await p.locator('#homeMakerHub').innerText(), '만들기');
        const same = await p.evaluate(() => ['homeMakerHub', 'homeLangBtn'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.height)]; })); assert.deepEqual(same[0], same[1]); // 작은 버튼 둘이 줄이 맞는다
        await p.locator('.home-menu-primary').click(); assert.deepEqual(await p.locator('#saveSelectOverlay .save-select-tab').allInnerTexts(), ['새로 시작', '이어하기', '시나리오 · 챌린지']);
        await shot('first'); await p.locator('#ssFirstHint').click(); assert.equal(await p.locator('#saveSelectOverlay').isVisible(), false); assert.equal(await p.locator('#tutorialOverlay').isVisible(), true);
        await p.keyboard.press('Escape'); assert.equal(await p.locator('#tutorialOverlay').isVisible(), false);
        await p.evaluate(() => { localStorage.setItem('hemiSaveSelectTab', 'tutorial'); localStorage.setItem('hemiTutorialDoneIds', '["tour"]'); }); await p.locator('.home-menu-primary').click(); // 예전에 튜토리얼 탭을 기억해 둔 사람 · 이미 해 본 사람
        assert.equal(await p.locator('[data-ss-panel="new"]').isVisible(), true); assert.equal(await p.locator('#ssFirstHint').isVisible(), false); await p.evaluate(() => localStorage.clear());

        // ---- 튜토리얼 창 ----
        await p.reload(); await p.locator('#homeTutorialBtn').click(); await p.waitForSelector('#tutDetailList .tut-folder');
        assert.match(await p.locator('#tutorialOverlay .save-select-head').innerText(), /튜토리얼/);
        const cat = await p.evaluate(() => HemiTutorial.catalog()), folders = await p.evaluate(() => HemiTutorial.folders());
        assert.deepEqual(cat.filter(l => l.group === 'basic').map(l => l.id), ['tour', 'parties', 'law', 'election', 'cabinet', 'country', 'date', 'save']);
        assert.equal(new Set(cat.map(l => l.id)).size, cat.length); assert.deepEqual(cat.map(l => l.no), cat.map((_, i) => i + 1));
        assert.ok(cat.filter(l => l.group === 'detail').every(l => folders.some(f => f.id === l.folder))); assert.ok(folders.every(f => cat.some(l => l.folder === f.id)));
        assert.deepEqual(cat.filter(l => l.isNew).map(l => l.id).sort(), ['campaigning', 'civil', 'compact', 'country', 'econbloc', 'judiciary', 'localgov', 'opinion', 'partypol', 'politicians']);
        assert.equal(await p.locator('#tutDetailList .tut-folder').count(), folders.length); assert.equal(await p.locator('#tutDetailList .tut-card').count(), 0); // 처음에는 모두 접혀 있다
        assert.equal(await p.locator('#tutBasicList .tut-new').count(), 1); assert.equal(await p.locator('#tutDetailList .tut-folder-head .tut-new').count(), 5); await shot('start');
        assert.equal(await p.locator('#tutDetailList .tut-lesson-sum').count(), 0); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.tut-new')).borderRadius), '50%'); // 폴더에는 이름만, 라이트에서는 동그라미
        const head = id => p.locator(`#tutDetailList [data-folder="${id}"]`);
        await head('parliament').click(); assert.equal(await p.locator('#tutDetailList .tut-card').count(), cat.filter(l => l.folder === 'parliament').length); assert.equal(await head('parliament').getAttribute('aria-expanded'), 'true');
        assert.equal(await p.locator('#tutDetailList .tut-card .tut-new').count(), 2); await shot('start-open');
        await head('election').click(); assert.equal(await p.locator('#tutDetailList .tut-folder.open').count(), 1); // 하나만 펼친다
        await head('election').focus(); await p.keyboard.press('Enter'); assert.equal(await p.locator('#tutDetailList .tut-folder.open').count(), 0);
        // 표시가 카드 오른쪽 위 안에 있다
        await head('parliament').click(); const box = await p.evaluate(() => { const b = document.querySelector('#tutDetailList .tut-card .tut-new'), c = b.closest('.tut-card'), r = b.getBoundingClientRect(), q = c.getBoundingClientRect(); return [Math.abs(r.top - q.top), Math.abs(r.right - q.right)]; }); assert.ok(box.every(v => v >= 4 && v <= 10), JSON.stringify(box));
        // 마치면 새 과정 표시가 사라진다
        await p.evaluate(() => localStorage.setItem('hemiTutorialDoneIds', JSON.stringify(['partypol', 'compact']))); await p.reload(); await p.evaluate(() => openSaveSelectModal('tutorial')); await p.waitForSelector('#tutDetailList .tut-folder');
        assert.equal(await head('parliament').locator('.tut-new').count(), 0); assert.match(await head('parliament').innerText(), /2\/5/); await p.evaluate(() => localStorage.removeItem('hemiTutorialDoneIds'));

        // ---- 위 줄 · 추천 과정 ----
        const openWith = async ids => { await p.evaluate(ids => localStorage.setItem('hemiTutorialDoneIds', JSON.stringify(ids)), ids); await p.reload(); await p.locator('#homeTutorialBtn').click(); };
        const basicIds = cat.filter(l => l.group === 'basic').map(l => l.id), go = p.locator('.tut-hero-go');
        await openWith([]); assert.match(await p.locator('#tutHero').innerText(), /처음이라면[\s\S]*새로 나온 과정[\s\S]*시작[\s\S]*#1 화면 둘러보기/);
        const fits = async (w, h) => { await p.setViewportSize({ width: w, height: h }); return p.evaluate(() => { const b = document.getElementById('tutBasicList'); return b.scrollHeight - b.clientHeight; }); };
        assert.ok(await fits(1280, 720) <= 1, '기본 8개가 1280×720에서도 한눈에'); assert.ok(await fits(1440, 1000) <= 1);
        await openWith(['tour', 'parties', 'partypol']); assert.match(await go.innerText(), /이어서 하기[\s\S]*#3 입법/); assert.match(await p.locator('#tutHero').innerText(), /3 \/ 40 완료/); assert.equal(await p.locator('#tutBasicList .tut-card-next').getAttribute('data-lesson'), 'law'); await shot('hero');
        // 좁은 창: 심화가 기본 목록 아래로 이어지고 겹치지 않는다
        await p.setViewportSize({ width: 420, height: 900 }); assert.ok(await p.evaluate(() => document.getElementById('tutDetailHead').getBoundingClientRect().top >= document.getElementById('tutBasicList').lastElementChild.getBoundingClientRect().bottom)); await shot('narrow'); await p.setViewportSize({ width: 1440, height: 1000 });
        await openWith([...basicIds, 'party-adv']); assert.match(await p.locator('#tutBasicHead').innerText(), /다음으로 추천/); // 기본을 마치면 추천 4개, 이미 한 것은 빼고
        assert.deepEqual(await p.locator('#tutBasicList .tut-card').evaluateAll(b => b.map(x => x.dataset.lesson)), ['election-adv', 'law-adv', 'economy', 'opinion']); assert.match(await go.innerText(), /선거 심화/); await shot('rec');
        await p.locator('#tutorialOverlay [data-folder="basic"]').click(); assert.equal(await p.locator('#tutBasicList .tut-folder-body .tut-card').count(), 8);
        await openWith(cat.map(l => l.id)); assert.equal(await go.count(), 0); assert.match(await p.locator('#tutHero').innerText(), /모든 과정을 마쳤어요/); assert.equal(await p.locator('#tutBasicList .tut-card').count(), 8); assert.equal(await p.locator('#tutorialOverlay .tut-new, #tutorialOverlay .tut-new-note').count(), 0); await shot('all');
        await p.evaluate(() => localStorage.removeItem('hemiTutorialDoneIds'));

        // ---- 게임 안: 고른 과정부터 시작해 새 과정을 끝까지 ----
        await p.reload(); await p.evaluate(() => openSaveSelectModal('tutorial')); await head('parliament').click(); await p.locator('#tutDetailList .tut-card', { hasText: '당내 정치' }).click();
        await p.waitForFunction(() => window.HemiTutorial && HemiTutorial.isActive() && HemiTutorial.state().mode === 'step' && !document.getElementById('hemiLoad'));
        const nx = p.locator('.tut-next'), st = () => p.evaluate(() => ({ ...HemiTutorial.state(), id: HemiTutorial.catalog()[HemiTutorial.state().lesson].id }));
        const next = async () => { await p.waitForFunction(() => !document.querySelector('.tut-next').disabled); await nx.click(); await p.waitForTimeout(120); };
        // 비출 곳이 화면에 있고, 말풍선 글자가 키 그대로 나오지 않는다
        const lit = async why => { await p.waitForTimeout(150); assert.equal(await p.evaluate(() => document.querySelector('.tut-layer').classList.contains('tut-no-target')), false, why); assert.doesNotMatch(await p.locator('.tut-bubble').innerText(), /tut\.\w+\.\d/); };
        const run = async (id, acts, n) => {
            if ((await st()).id !== id) { const i = cat.findIndex(l => l.id === id); await p.evaluate(i => HemiTutorial.goto(i, 0), i); }
            for (let i = 0; i < n; i++) { const s = await st(); assert.deepEqual([s.id, s.step], [id, i]); await lit(`${id} ${i}`); if (acts[i]) { assert.equal(await nx.isDisabled(), true, `${id} ${i} 실습 전에는 막힘`); await acts[i](); } if (id === 'opinion' && i === 2) assert.equal(await p.locator('#nwDispBar [data-view="paper"].on').count(), 1); await shot(`${id}-${i}`); await next(); }
            assert.equal((await st()).mode, 'complete', id);
        };
        const PP = '#contentPartypol ';
        await run('partypol', {
            2: async () => { await p.locator(PP + '[data-a="contest"][data-v="leader"]').click(); for (const n of ['가후보', '나후보']) { await p.locator('#ppCand').fill(n); await p.locator(PP + '[data-a="addCand"]').click(); } },
            3: async () => { await p.locator(PP + '[data-a="runContest"]').click(); await p.locator(PP + '[data-a="applyContest"]').click(); },
        }, 6);
        await run('opinion', {
            1: async () => { await p.locator('#elecSubArticles [data-new]').click(); await p.locator('#elecSubArticles [data-f="title"]').fill('시험 기사'); await p.locator('#elecSubArticles [data-save-pub]').click(); },
            4: async () => { await p.locator('#elecSubPolls [data-new]').first().click(); await p.locator('#elecSubPolls [data-save]').click(); },
        }, 5);
        await run('civil', { 1: async () => { await p.locator('#elecSubCivil [data-a="new"]').click(); } }, 5);
        await run('econbloc', { 1: async () => { await p.locator('#weNewName').fill('루르 공업권'); await p.locator('#weAdd').click(); } }, 4);
        await run('country', { 1: async () => { await p.evaluate(() => document.querySelector('#sideNav .mn-group[data-main="economy"]').scrollIntoView({ block: 'center' })); if (!(await p.locator('#sideNav .mn-group[data-main="economy"] .mn-item').first().isVisible())) await p.locator('#sideNav .mn-group[data-main="economy"] button').first().click(); await p.locator('#sideNav .mn-group[data-main="economy"] .mn-item').first().click(); } }, 5);

        // 봉쇄 돌파 — 누르면 버튼이 아니라 옆 반원의 애니메이션을 비추고, 어둡게 가리지 않는다
        await p.evaluate(() => { emergencyPowers.martialLaw.active = true; HemiTutorial.goto(HemiTutorial.catalog().findIndex(l => l.id === 'siege'), 3); }); await p.waitForTimeout(400);
        const siege = () => p.evaluate(() => { const r = e => document.querySelector(e).getBoundingClientRect(), s = r('.tut-spot'), c = r('#houseCanvas'), b = r('.tut-bubble'), on = (x, y) => x.left <= y.left + 2 && x.right >= y.right - 2 && x.top <= y.top + 2; return { stage: on(s, c), covers: b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top, clear: document.querySelector('.tut-layer').classList.contains('tut-nodim'), text: document.querySelector('.tut-text').textContent }; });
        assert.deepEqual([(await siege()).stage, (await siege()).clear], [false, false]);
        await p.locator('#contentSiege [data-act="break"]').click(); await p.locator('.hemi-dialog-overlay button', { hasText: '확인' }).click(); await p.waitForSelector('#siegeAnim'); await p.waitForTimeout(700);
        let sg = await siege(); assert.deepEqual([sg.stage, sg.covers, sg.clear], [true, false, true]); assert.match(sg.text, /들어가고 있어요/); assert.equal(await nx.isDisabled(), true); await shot('siege');
        await p.locator('#siegeAnim').click(); await p.waitForFunction(() => !document.querySelector('.tut-next').disabled); sg = await siege(); assert.equal(sg.stage, true); assert.match(sg.text, /공성전 기록/);
        await next(); assert.equal((await siege()).clear, false);

        // ---- 게임 안 목차 ----
        await p.evaluate(() => { const k = 'hemiTutorialDoneIds'; localStorage.setItem(k, JSON.stringify([...JSON.parse(localStorage.getItem(k) || '[]'), 'localgov', 'compact', 'campaigning', 'politicians', 'judiciary'])); }); // 이 다섯은 tests/politics-pack.browser.cjs에서 끝까지 해 본다
        await p.locator('.tut-toc').click(); assert.match(await p.locator('.tut-tab.active').innerText(), /기본/); await shot('menu-basic'); await p.locator('.tut-tab[data-tab="detail"]').click();
        assert.equal(await p.locator('.tut-menu .tut-folder').count(), folders.length); assert.equal(await p.locator('.tut-menu .tut-new').count(), 0); // 새 과정을 모두 마쳤다
        await p.locator('.tut-menu [data-folder="world"]').click(); assert.equal(await p.locator('.tut-menu .tut-lesson-btn').count(), 3); assert.equal(await p.locator('.tut-menu .tut-lesson-btn.done').count(), 1); await shot('menu');
        await p.locator('.tut-menu .tut-lesson-btn', { hasText: '경제권' }).click(); assert.equal((await st()).id, 'econbloc');
        // 마지막 기본 과정을 마치면 추천 과정으로
        await p.evaluate(() => HemiTutorial.goto(7, 99)); assert.equal((await st()).id, 'save'); await next(); assert.equal((await st()).mode, 'complete'); assert.match(await nx.innerText(), /#19/); await nx.click(); assert.equal((await st()).id, 'election-adv');
        await p.evaluate(() => HemiTutorial.stop());

        assert.deepEqual(errors, []); console.log('튜토리얼 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
