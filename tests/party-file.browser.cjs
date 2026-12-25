// 의회 › 정당 — 한 줄 목록(찾기 · 정렬 · 원외 묶음)과 정당 파일(묶음 · 이전/다음 · 값 바꾸기), 사이드바의 간단 / 전체 메뉴
//   python3 -m http.server 8000 & node tests/party-file.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [];
        const open = async (init = {}) => {
            const p = await (await browser.newContext({ viewport: { width: 1000, height: 760 } })).newPage();
            p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message));
            await p.addInitScript(init => { if (sessionStorage.once) return; sessionStorage.once = '1'; localStorage.setItem('hemiPartyUi', 'file'); sessionStorage.setItem('hemiBootNewSaveName', '첫 세이브'); Object.entries(init).forEach(([k, v]) => localStorage.setItem(k, v)); }, init);
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && document.readyState === 'complete' && !document.getElementById('hemiLoad'));
            return p;
        };
        const p = await open();
        const names = () => p.locator('#partyInfoList [data-pf-open] .pf-name').allTextContents();
        const party = id => p.evaluate(id => JSON.parse(JSON.stringify(parties.find(x => x.id === id) || null)), id);
        // 정당 30개 · 파벌 셋씩 — 스무 개는 의석이 없다
        await p.evaluate(() => {
            const b = JSON.stringify(parties.find(x => x.ideologyId !== IND_IDEOLOGY_ID)); parties = parties.filter(x => x.ideologyId === IND_IDEOLOGY_ID); coalitions = []; manualSort = false;
            for (let i = 0; i < 30; i++) { const x = Object.assign(JSON.parse(b), { id: 7000 + i, name: '정당' + String(i).padStart(2, '0'), abbr: 'P' + i, seatsHouse: i < 10 ? 20 - i : 0, seatsSenate: 0, inHouse: true, inSenate: true, isRuling: false, leaderName: '',
                factions: [0, 1, 2].map(j => ({ id: `f${i}_${j}`, name: '파벌' + j, abbr: '', color: '#888888', ideologyId: 1, seatsHouse: 0, seatsSenate: 0, seatsThird: 0 })) }); parties.push(x); elecStore.house[x.id] = { prob: i, err: 0 }; }
            coalitions.push({ id: 5, name: '시험 연정', color: '#33aa77', isRuling: true, members: [7001], externalSupporters: [], leadPartyId: 7001 });
            simulate(); refreshUI(); switchMainTab('setup'); switchSubTab('setup', 'party');
        });

        // ----- 목록 -----
        assert.equal(await p.locator('#contentParty .sub-tab-container-3').count(), 0, '패널 안에 탭 줄이 없다');
        assert.deepEqual(await names(), Array.from({ length: 10 }, (_, i) => '정당0' + i), '의석순 · 원외는 접혀 있다');
        assert.equal(await p.locator('[data-pf-open="7001"] .pf-badge.gov').count(), 1);
        await p.click('[data-pf-group="extra"]'); assert.equal((await names()).length, 30);
        const size = await p.evaluate(() => [document.getElementById('partyInfoList').scrollHeight, document.querySelectorAll('#partyInfoList :is(input,select,textarea,button)').length]);
        assert.ok(size[0] < 1300 && size[1] < 5, `정당 30개 목록: ${size}`);
        await p.click('[data-pf-group="extra"]');
        await p.fill('#partySearch', '정당2'); assert.equal((await names()).length, 10, '찾으면 접힌 묶음도 펼친다'); assert.ok(await p.evaluate(() => document.activeElement.id === 'partySearch'));
        await p.fill('#partySearch', '없는이름'); assert.equal(await p.locator('.pf-empty').count(), 1); await p.fill('#partySearch', '');
        await p.evaluate(() => HemiPartyFile.sort('support')); assert.equal((await names())[0], '정당09');
        await p.evaluate(() => HemiPartyFile.sort('order')); assert.equal((await names()).length, 30); assert.equal(await p.locator('#partyInfoList .drag-handle').count(), 30);
        await p.evaluate(() => HemiPartyFile.sort('seats')); assert.equal(await p.locator('#partyInfoList .drag-handle').count(), 0);

        // ----- 정당 파일 -----
        await p.locator('[data-pf-open="7001"]').focus(); await p.keyboard.press('Enter');
        assert.equal(await p.locator('.pf-title').innerText(), '정당01'); assert.equal(await p.locator('.pf-nav > span').innerText(), '2 / 30');
        assert.equal(await p.locator('#partyListBar').isVisible(), false);
        await p.click('[data-pf-step="1"]'); assert.equal(await p.locator('.pf-title').innerText(), '정당02'); await p.click('[data-pf-step="-1"]');
        assert.deepEqual(await p.locator('.pf-sec').evaluateAll(l => l.map(x => x.dataset.pfSec)), ['base', 'people', 'seats', 'coal', 'factions', 'politics']);
        assert.deepEqual(await p.locator('.pf-sec.open').evaluateAll(l => l.map(x => x.dataset.pfSec)), ['base', 'seats']);
        // 이름 — Tab으로 넘어가면 다음 칸에 커서가 있다
        await p.locator('[data-pf-sec="base"] input[type="text"]').first().fill('새 이름'); await p.keyboard.press('Tab'); await p.waitForTimeout(30);
        assert.equal((await party(7001)).name, '새 이름'); assert.match(await p.evaluate(() => document.activeElement.getAttribute('onchange') || ''), /'abbr'/);
        // 의석 · 지지율
        await p.locator('#partyInfoList input[onchange*="setPartySeats"]').first().fill('15'); await p.keyboard.press('Enter');
        assert.equal((await party(7001)).seatsHouse, 15);
        await p.locator('#partyInfoList input[onchange*="elecSetProb"]').first().fill('33.3'); await p.keyboard.press('Enter');
        assert.equal(await p.evaluate(() => elecStore.house[7001].prob), 33.3); assert.match(await p.locator('[data-pf-sec="seats"] em').innerText(), /15석.*33\.3%/);
        // 당수
        await p.click('[data-pf-sec="people"] .pf-sec-head'); await p.locator('[data-pf-sec="people"] input[type="text"]').first().fill('김민수'); await p.keyboard.press('Enter');
        assert.equal(await p.locator('[data-pf-sec="people"] em').innerText(), '김민수');
        // 연정 — 한 곳에만
        await p.click('[data-pf-sec="coal"] .pf-sec-head'); assert.equal(await p.locator('[data-pf-sec="coal"] em').innerText(), '시험 연정');
        const coal = v => p.evaluate(v => { const s = document.querySelector('[data-party-coalition]'); s.value = v; s.dispatchEvent(new Event('change')); const c = coalitions[0], x = parties.find(q => q.id === 7001); return [c.members.includes(7001), c.externalSupporters.includes(7001), !!x.isRuling, document.querySelector('[data-party-coalition]').value]; }, v);
        assert.deepEqual(await coal('e:5'), [false, true, false, 'e:5']); assert.deepEqual(await coal(''), [false, false, false, '']);
        assert.deepEqual(await coal('m:5'), [true, false, false, 'm:5']); assert.deepEqual(await coal('solo'), [false, false, true, 'solo']);
        // 파벌 — 누른 파벌만 펼친다
        await p.click('[data-pf-sec="factions"] .pf-sec-head'); assert.equal(await p.locator('.pf-fac').count(), 3); assert.equal(await p.locator('.pf-fac-body').count(), 0);
        await p.click('[data-pf-faction="f1_1"]'); assert.equal(await p.locator('.pf-fac-body').count(), 1);
        await p.locator('.pf-fac-body input[type="number"]').first().fill('9'); await p.keyboard.press('Enter');
        assert.equal((await party(7001)).factions[1].seatsHouse, 9); assert.match(await p.locator('[data-pf-sec="factions"] em').innerText(), /3개.*파벌1 9석/);
        await p.locator('button[onclick^="addFaction"]').click(); assert.equal(await p.locator('.pf-fac').count(), 4); assert.equal(await p.locator('.pf-fac.open').count(), 1, '새 파벌은 바로 펼친다');
        // 다른 정당을 열어도 펼친 묶음은 그대로, 목록으로 돌아가면 그 줄에 커서
        await p.click('[data-pf-step="1"]'); assert.equal(await p.locator('.pf-sec.open').count(), 5); const seen = await p.evaluate(() => String(HemiPartyFile.now.id)); assert.notEqual(seen, '7001');
        await p.click('[data-pf-home]'); assert.equal(await p.evaluate(() => document.activeElement.dataset.pfOpen), seen);
        // 새 정당 · 복제 · 삭제
        await p.click('#partyListBar .add-btn'); const made = await p.evaluate(() => HemiPartyFile.now.id); assert.ok(made > 8000); assert.equal(await p.locator('.pf-title').count(), 1);
        await p.locator('button[onclick^="removeParty"]').click(); await p.waitForTimeout(150);
        const ok = p.locator('.hemi-ui-ok, .hd-ok, [data-dialog-ok]').first(); if (await ok.isVisible().catch(() => false)) await ok.click();
        // 사이드바의 정당을 누르면 언제나 목록
        await p.evaluate(() => HemiPartyFile.open(7003)); await p.locator('#sideNav .mn-item', { hasText: /^정당$/ }).click(); assert.equal(await p.locator('.pf-title').count(), 0);
        // 당내 정치로 가면 그 정당
        await p.evaluate(() => { HemiPartyFile.open(7004, 'politics'); }); await p.locator('[data-pf-sec="politics"] .pf-btn').click();
        assert.ok(await p.locator('#contentPartypol').isVisible()); assert.ok(await p.evaluate(() => [...document.querySelectorAll('#contentPartypol select')].some(s => s.value === '7004')));
        // 보던 정당이 사라지면 목록으로
        await p.evaluate(() => { switchSubTab('setup', 'party'); HemiPartyFile.open(7004); parties = parties.filter(x => x.id !== 7004); refreshUI(); }); assert.equal(await p.locator('.pf-title').count(), 0);

        // ----- 메뉴 간단 / 전체 -----
        const item = id => p.evaluate(id => { const t = document.getElementById(id).textContent.trim(); return [...document.querySelectorAll('#sideNav .mn-item')].some(e => e.offsetParent && e.textContent.trim() === t); }, id);
        assert.equal(await p.evaluate(() => localStorage.hemiMenuMode), 'simple', '처음 설치하면 간단'); await p.waitForTimeout(60);
        assert.deepEqual([await item('subTabParty'), await item('subTabIdeology'), await item('subTabVote'), await item('subTabCommittee')], [true, false, true, false]);
        assert.equal(await p.locator('#sideNav .mn-locked:visible').count(), 0);
        await p.evaluate(() => switchSubTab('setup', 'ideology')); await p.waitForTimeout(60); assert.equal(await item('subTabIdeology'), true, '보고 있는 화면은 남는다');
        await p.fill('#mnSearchInput', '위원회'); assert.ok(await p.locator('.mn-search-item').count() > 0, '숨긴 기능도 검색된다'); await p.keyboard.press('Escape');
        await p.click('.mn-more'); await p.waitForTimeout(60); assert.equal(await item('subTabCommittee'), true); assert.equal(await p.locator('.mn-more').isVisible(), false); assert.ok(await p.locator('#sideNav .mn-locked').count() > 0);
        assert.equal(await p.locator('.mn-mode').count(), 0, '사이드바 위쪽에는 단추가 없다'); const setMenu = async (pg, m) => { await pg.evaluate(() => openSettingsPanel('play')); const f = pg.frameLocator('#settingsPanelLayer iframe'); await f.locator('#menuMode' + m).click(); assert.equal(await f.locator('#menuMode' + m).getAttribute('class'), 'active'); await f.locator('#playScopeBase').click(); assert.equal(await f.locator('#menuModeBlock').isVisible(), false); await pg.evaluate(() => closeSettingsPanel()); }; await setMenu(p, 'Simple'); await p.waitForTimeout(60); assert.equal(await item('subTabCommittee'), false);
        // 튜토리얼 중에는 모두 보인다
        await p.evaluate(() => HemiTutorial.start()); await p.waitForTimeout(80); assert.equal(await item('subTabCommittee'), true);

        // 이미 쓰던 사람은 전체 그대로
        const q = await open({ hemiSideNavCollapsed: '0' }); assert.equal(await q.evaluate(() => localStorage.hemiMenuMode), 'full');

        // ----- 시작하기 창에서 고른 메뉴로 새 세이브를 연다 · 세이브마다 따로 기억 -----
        const r = await (await browser.newContext({ viewport: { width: 1000, height: 760 } })).newPage(); r.on('pageerror', e => errors.push(e.message));
        const ready = () => r.waitForFunction(() => location.pathname.includes('main') && typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad') && document.querySelector('.mn-more'));
        const shown = () => r.evaluate(() => [menuMode, document.getElementById('sideNav').classList.contains('mn-simple') ? 'simple' : 'full', getAppState().ui.menuMode]);
        const pick = async (mode, start) => { await r.goto(base + '/index.html'); await r.evaluate(() => openSaveSelectModal('new')); await r.click(`.ss-mode-row [data-value="${mode}"]`); await start(); await ready(); await r.waitForTimeout(80); };
        const blank = name => async () => { await r.fill('#newSaveNameInput', name); await r.click('.save-select-start-btn'); };
        await r.goto(base + '/index.html'); await r.evaluate(() => openSaveSelectModal('new')); assert.equal(await r.locator('[data-pick="menuMode"] .active').getAttribute('data-value'), 'simple', '처음에는 간단');
        await pick('full', blank('전체 나라')); assert.deepEqual(await shown(), ['full', 'full', 'full']); const a = await r.evaluate(() => activeSlotId);
        await pick('simple', blank('간단 나라')); assert.deepEqual(await shown(), ['simple', 'simple', 'simple']); const b = await r.evaluate(() => activeSlotId);
        await r.evaluate(id => switchToSaveTab(id), a); await r.waitForTimeout(120); assert.deepEqual(await shown(), ['full', 'full', 'full'], '탭을 옮기면 그 세이브의 메뉴');
        await r.evaluate(id => switchToSaveTab(id), b); await r.waitForTimeout(120); assert.equal((await shown())[1], 'simple');
        await setMenu(r, 'Full'); await r.evaluate(() => saveActiveNow(true)); await r.reload(); await ready(); assert.equal((await shown())[1], 'full', '게임 안에서 바꾼 것도 세이브에 남는다');
        await pick('simple', () => r.locator('#presetSelectList button.preset-card:not([disabled])').first().click()); assert.equal((await shown())[1], 'simple', '프리셋도');
        assert.equal(await r.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); delete s.ui.menuMode; applyStateSafely(s); return menuMode; }), 'full', '예전 세이브는 전체');
        assert.deepEqual(errors, []);
        console.log('정당 목록 · 정당 파일 · 간단/전체 메뉴 테스트 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
