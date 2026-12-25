// 의회 › 정당 — 기존 카드(기본값)와 목록 · 파일(베타) 고르기: 시작하기 창 · 게임 안 · 세이브마다 따로 · 실행 취소 · 튜토리얼
//   python3 -m http.server 8000 & node tests/party-cards.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], p = await (await browser.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message));
        const ready = () => p.waitForFunction(() => location.pathname.includes('main') && typeof activeSlotId !== 'undefined' && !!activeSlotId && document.readyState === 'complete' && !document.getElementById('hemiLoad') && !!document.querySelector('.mn-mode .active'));
        const start = async (ui, name) => {
            await p.goto(base + '/index.html'); await p.evaluate(() => openSaveSelectModal('new'));
            if (ui) await p.click(`[data-pick="partyUi"] [data-value="${ui}"]`);
            const on = await p.locator('[data-pick="partyUi"] .active').getAttribute('data-value');
            await p.fill('#newSaveNameInput', name); await p.click('.save-select-start-btn'); await ready();
            await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'party'); }); await p.waitForTimeout(60); return on;
        };
        const cards = () => p.locator('#partyInfoList .card-item').count(), rows = () => p.locator('#partyInfoList .pf-row').count();

        // 시작하기 창 — 처음에는 기존 카드, 목록과 파일에는 BETA 표시와 안내
        assert.equal(await start(null, '카드 나라'), 'cards'); const a = await p.evaluate(() => activeSlotId);
        assert.equal(await cards(), 4); assert.equal(await rows(), 0); assert.equal(await p.locator('#partyListBar').isVisible(), false);

        // 정보 · 당수 · 로고는 사이드바의 하위 폴더로 — 패널 안에 탭 줄이 없다
        assert.equal(await p.locator('#contentParty .sub-tab-container-3').count(), 0);
        const side = v => p.locator(`[data-side-view="subTabParty/${v}"]`), head = p.locator('#sideNav .mn-sub-head', { hasText: /^정당$/ });
        if (!await side('leader').isVisible()) await head.locator('.mn-fold').click();
        await side('leader').click(); assert.equal(await p.locator('#partyInfoList input[onchange^="updateLeaderField"]').count(), 5); assert.equal(await p.locator('#partyAddCard').isVisible(), false);
        await side('logo').click(); assert.equal(await p.locator('#partyInfoList input[onchange^="uploadLogoPhoto"]').count(), 5);
        await side('info').click(); assert.equal(await p.locator('#partyInfoList textarea').count(), 4);
        // 원 구성 카드의 로고를 누르면 로고 화면
        await p.evaluate(() => { switchSubTab('setup', 'settings'); openPartyLogoTab(parties[1].id); }); assert.ok(await side('logo').evaluate(b => b.classList.contains('active')));
        await side('info').click();

        // 카드에서 고치기 — 파벌 · 접기 · 해산
        await p.locator('#partyInfoList button[onclick^="addFaction"]').first().click(); assert.equal(await p.locator('#partyInfoList .faction-card').count(), 1);
        await p.locator('#partyInfoList [onclick^="togglePartyCollapse"]').first().click(); assert.equal(await p.locator('#partyInfoList textarea:visible').count(), 3);
        await p.click('#partyAddCard'); assert.equal(await cards(), 5);
        const id = await p.evaluate(() => { const x = parties[parties.length - 1].name === i18n('sim.party.41') ? parties[parties.length - 1] : parties.find(y => y.name === i18n('sim.party.41')); updateParty(parties.indexOf(x), 'name', '사라진 "당"'); updatePartyStatus(parties.indexOf(x), 'dissolved'); return x.id; });
        assert.equal(await p.locator('#dissolvedPartyList .card-item').count(), 0); await p.click('#dissolvedPartyToggle');
        assert.deepEqual(await p.locator('.party-dissolved-name').allTextContents(), ['사라진 "당"']); await p.locator('.party-dissolved-name').click(); assert.ok(await p.locator('#dissolvedPartyList textarea').isVisible());
        assert.equal(await p.evaluate(id => { const q = v => { switchSubTab('setup', 'party'); HemiPartyFile.open(id, v); return document.getElementById('partyInfoList').innerHTML; }; const w = i18n('sim.extraParl.2'); return q('people').includes(w) || q('logo').includes(w); }, id), false);
        await p.evaluate(() => HemiPartyFile.home());

        // 게임 안에서 바꾸기 — 실행 취소 기록에는 들어가지 않고, 세이브에는 남는다
        await p.waitForTimeout(900); const undo = await p.evaluate(() => undoStack.length);
        await p.click('#partyUiPick [data-party-ui="file"]'); assert.ok(await rows() >= 4); assert.equal(await cards(), 0); assert.equal(await p.locator('#partyListBar').isVisible(), true); assert.equal(await side('leader').isVisible(), false);
        await p.waitForTimeout(900); assert.equal(await p.evaluate(() => undoStack.length), undo); assert.match(await p.locator('#partyUiPick').innerText(), /BETA[\s\S]*베타 버전/);
        await p.evaluate(() => { saveActiveNow(); }); await p.reload(); await ready(); assert.equal(await p.evaluate(() => partyUi), 'file');
        await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'party'); });
        await p.locator('#partyInfoList .pf-row[data-pf-open]').first().click(); assert.equal(await p.locator('#partyUiPick').isVisible(), false); await p.click('.pf-back');

        // 튜토리얼은 늘 카드로 — 끝나면 고른 화면으로 돌아온다
        await p.evaluate(() => HemiTutorial.start(1)); await p.waitForTimeout(200); assert.ok(await cards() > 0); assert.equal(await p.locator('#partyUiPick').isVisible(), false);
        await p.evaluate(() => HemiTutorial.stop()); await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'party'); }); assert.equal(await cards(), 0); assert.ok(await rows() >= 4);

        // 새 세이브마다 고른 대로, 탭을 옮기면 그 세이브의 화면 · 예전 세이브는 카드
        assert.equal(await start('file', '목록 나라'), 'file'); assert.ok(await rows() >= 4); assert.equal(await p.evaluate(() => getAppState().ui.partyUi), 'file'); const b = await p.evaluate(() => activeSlotId);
        await p.evaluate(id => switchToSaveTab(id), a); await p.waitForTimeout(100); await p.click('#partyUiPick [data-party-ui="cards"]'); assert.ok(await cards() >= 4);
        await p.evaluate(id => switchToSaveTab(id), b); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => partyUi), 'file');
        await p.evaluate(id => switchToSaveTab(id), a); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => partyUi), 'cards');
        assert.deepEqual(await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); delete s.ui.menuMode; delete s.ui.partyUi; applyStateSafely(s); return [menuMode, partyUi]; }), ['full', 'cards']);

        // 영어 화면의 카드에 한국어가 남지 않는다
        await p.evaluate(() => localStorage.setItem('hemiLang', 'en')); await p.reload(); await ready();
        const ko = await p.evaluate(() => { parties.forEach((x, i) => { x.name = 'P' + i; x.abbr = 'P'; x.leaderName = ''; x.description = ''; (x.factions || []).forEach(f => { f.name = 'F'; f.abbr = 'F'; }); }); ideologies.forEach(i => { i.name = 'I'; (i.subs || i.subIdeologies || []).forEach(s => { s.name = 'S'; }); });
            ['houseNameInput', 'senateNameInput', 'thirdNameInput'].forEach(i => { document.getElementById(i).value = 'H'; }); switchMainTab('setup'); switchSubTab('setup', 'party');
            return ['info', 'people', 'logo'].flatMap(v => { HemiPartyFile.open(null, v); const c = document.getElementById('contentParty').cloneNode(true); c.querySelectorAll('option').forEach(o => o.remove()); return c.innerHTML.replace(/<!--[\s\S]*?-->/g, '').match(/[^<>"]*[가-힣][^<>"]*/g) || []; }); });
        assert.deepEqual(ko.filter(t => !/font/.test(t)), []);
        assert.deepEqual(errors, []);
        console.log('기존 정당 카드 · 정당 화면 고르기 테스트 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
