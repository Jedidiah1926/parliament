// 메인 메뉴(종료 · 로드맵)와 시작하기 › 이어하기(js/save-list.js), 메이커 로비의 스크롤 자리
const { chromium } = require('playwright'), assert = require('node:assert/strict'), base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const st = (nation, seats, y) => ({ config: { nationName: nation, nationDateYear: y || '', nationDateMonth: y ? 5 : '', nationDateDay: y ? 3 : '' }, parliament: { ideologies: [{ id: 'l' }, { id: 'r' }], parties: seats.map((n, i) => ({ id: i, name: 'P' + i, color: ['#c00', '#00c'][i], ideologyId: ['r', 'l'][i], seatsHouse: n })) } });
const slots = [['a', '가나 2', st('가나', [60, 40], 1950), 1], ['b', '가나', st('가나', [50, 50]), 2], ['c', '총선 뒤', st('다라', [10, 90]), 30], ['d', '빈 것', { config: {} }, 400]].map(([id, name, state, h]) => ({ id, name, isAutosave: false, savedAt: new Date(Date.now() - h * 36e5).toISOString(), state }));
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    const open = async (app, lang) => {
        const c = await b.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
        await c.addInitScript(([app, lang, s]) => { if (app) window.hemicycleDesktop = { quitApp() { window.__quit = true; }, getUpdateState: async () => ({}), onUpdateStatus() {} }; if (!localStorage.getItem('hemiParliamentSaveSlots')) { localStorage.setItem('hemiParliamentSaveSlots', s); localStorage.setItem('hemiSaveFavorites', '["c"]'); if (lang) localStorage.setItem('hemiLang', lang); } }, [app, lang, JSON.stringify(slots)]);
        await p.goto(base + '/index.html'); return p;
    };
    // 웹: 종료가 없고 로드맵이 한 줄을 다 쓴다 / 앱: 종료 옆에 작은 로드맵
    const web = await open(false), app = await open(true);
    assert.equal(await web.locator('#homeQuitBtn').isVisible(), false); assert.equal(await web.locator('#homeRoadmapBtn').isVisible(), true);
    assert.deepEqual(await app.evaluate(() => ['homeQuitBtn', 'homeRoadmapSide', 'homeRoadmapBtn'].map(i => !!document.getElementById(i).offsetWidth)), [true, true, false]);
    await app.click('#homeQuitBtn'); assert.equal(await app.evaluate(() => window.__quit), true);
    await app.click('#homeRoadmapSide'); const f = app.frameLocator('#roadmapLayer iframe'); await f.locator('.rd-card.has-detail').first().waitFor();
    assert.ok(await f.locator('.rd-card.current').count() >= 1); assert.equal(await f.locator('.rd-alone').first().isVisible(), false);
    // Esc: 자세한 설명 창 → 로드맵 창 순서로 닫힌다
    await f.locator('.rd-card.has-detail').first().click(); await f.locator('#rdDetailLayer').waitFor(); await app.keyboard.press('Escape'); assert.equal(await f.locator('#rdDetailLayer').count(), 0); assert.equal(await app.locator('#roadmapLayer').isVisible(), true);
    await app.keyboard.press('Escape'); await app.waitForFunction(() => document.getElementById('roadmapLayer').style.display === 'none');

    // 이어하기 — 마지막 게임이 맨 위, 즐겨찾기, 나머지
    const p = web; await p.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('continue'); });
    const names = () => p.locator('#saveSelectList .sl-name b').allInnerTexts(), titles = () => p.locator('.sl-title').allInnerTexts();
    assert.deepEqual(await names(), ['가나 2', '총선 뒤', '가나', '빈 것']); assert.deepEqual(await titles(), ['즐겨찾기', '다른 세이브']);
    assert.match(await p.locator('.sl-hero .sl-meta').innerText(), /1950년 5월 3일[\s\S]*1시간 전 저장/); assert.match(await p.locator('[data-save="c"] .sl-meta').innerText(), /다라/);
    // 의회 그림 — 이념 순서(왼쪽이 l)로 의석만큼
    assert.deepEqual(await p.locator('.sl-hero .sl-hemi path[stroke-dasharray]').evaluateAll(l => l.map(e => [e.getAttribute('stroke'), Math.round(parseFloat(e.getAttribute('stroke-dasharray')) / (Math.PI * 27) * 100)])), [['#00c', 40], ['#c00', 60]]);
    const tool = (id, i) => p.locator(`[data-save="${id}"] .sl-tool`).nth(i);
    await tool('b', 1).click(); assert.equal(await p.locator('.hemi-dialog-input').inputValue(), '가나'); await p.keyboard.type('총선 뒤'); await p.keyboard.press('Enter'); await p.locator('.hemi-dialog .ok').click(); // 같은 이름은 안 된다
    assert.ok((await names()).includes('가나')); await tool('b', 1).click(); await p.keyboard.type('새 이름'); await p.keyboard.press('Enter'); assert.ok((await names()).includes('새 이름'));
    await tool('b', 1).click(); await p.keyboard.type('안 바뀜'); await p.keyboard.press('Escape'); assert.ok((await names()).includes('새 이름'));
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('hemiParliamentSaveSlots')).find(s => s.id === 'b').name), '새 이름');
    await tool('c', 0).click(); assert.deepEqual(await titles(), ['세이브']); await tool('a', 0).click(); assert.equal(await tool('a', 0).getAttribute('aria-pressed'), 'true');
    await p.fill('#saveSearchInput', '다라'); assert.deepEqual(await names(), ['총선 뒤']); await p.fill('#saveSearchInput', '없는 이름'); assert.equal(await p.locator('.sl-row').count(), 0); await p.fill('#saveSearchInput', '');
    await tool('d', 2).click(); await p.locator('.hemi-dialog .ok').click(); await p.waitForFunction(() => document.querySelectorAll('.sl-row').length === 3); assert.deepEqual(p.errs, []);

    // 메이커 로비 — 목록이 길 때와 비었을 때 화면 폭이 같다
    await p.goto(base + '/maker.html'); await p.locator('#makerTabs button').first().waitFor();
    const w = () => p.evaluate(() => [document.querySelector('.scn-frame').getBoundingClientRect().left, document.querySelector('.scn-frame').offsetWidth]), wide = await w();
    await p.evaluate(() => { const d = document.createElement('div'); d.style.height = '3000px'; document.querySelector('.scn-frame').append(d); }); assert.deepEqual(await w(), wide);
    const en = await open(false, 'en'); await en.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('continue'); }); assert.match(await en.locator('.sl-hero').innerText(), /Last played[\s\S]*In game: May 3, 1950[\s\S]*Continue/); assert.deepEqual(en.errs, []);
    await b.close(); console.log('시작 화면 통과');
})().catch(e => { console.error(e); process.exit(1); });
