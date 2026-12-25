// 진행 · 연출 설정 — 모든 게임의 기본값과 이 게임만의 값, 새로 시작의 "게임 설정", 연동 스위치가 정말 연동을 멈추는지
//   python3 -m http.server 8000 & node tests/play-prefs.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), errors = [];
    const open = async () => { const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } }); await ctx.route('https://fonts.g*/**', r => r.abort()); const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); return { ctx, p }; };
    const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 }), frame = p => p.frameLocator('#settingsPanelLayer iframe');
    const boot = async (p, preset) => { await p.goto(base + '/index.html'); await p.evaluate(id => sessionStorage.setItem('hemiBootPresetId', id), preset); await p.goto(base + '/main.html'); await ready(p); };
    // 새로 시작 → 게임 설정 → 시작 → 게임 안에서 바꾸기 → 저장 → 다른 세이브
    const perGame = start => async () => {
        const { ctx, p } = await open(); await p.goto(base + '/index.html'); await p.evaluate(() => openSaveSelectModal('new')); await p.locator('#ssPlayBtn').click(); const f = frame(p);
        await f.locator('#voteStyleClassic').click(); assert.equal(await f.locator('#settingsNav').isVisible(), false); assert.equal(await f.locator('[data-base-only]').first().isVisible(), false); assert.equal(await f.locator('#link_action, #link_flow').count(), 0);
        await f.locator('#link_econ').click(); await f.locator('#seatFillRandom').click(); await f.locator('[data-own="count"] .set-reset').click(); assert.equal(await f.locator('#seatFillSeq').getAttribute('aria-pressed'), 'true'); assert.match(await p.locator('#ssPlayState').textContent(), /2/);
        await p.evaluate(() => closeSettingsPanel());
        if (start === 'blank') { await p.locator('#newSaveNameInput').fill('시험'); await p.locator('.save-select-start-btn').click(); } else await p.locator('#presetSelectList button').first().click();
        await p.waitForURL(/main\.html/); await ready(p); assert.deepEqual(await p.evaluate(() => [HemiPlay.dump(), voteStyleNew(), HemiPlay.on('econ'), sessionStorage.getItem('hemiNewPlay'), localStorage.getItem('hemiVoteStyle'), localStorage.getItem('hemiLinkOff')]), [{ vote: 'classic', econ: false }, false, false, null, null, null]);
        // 게임 안 — 이 게임과 기본값을 따로. 기본값은 따로 정한 것을 건드리지 않는다
        await p.evaluate(() => openSettingsPanel('play')); await f.locator('#playScopeGame.active').waitFor(); await f.locator('#link_rank').click(); await f.locator('#playScopeBase').click(); assert.equal(await f.locator('#link_rank').getAttribute('aria-checked'), 'true'); assert.equal(await f.locator('#execSwitch').isVisible(), true);
        await f.locator('#link_street').click(); await p.waitForFunction(() => !HemiPlay.on('street')); await f.locator('#playScopeGame').click(); await f.locator('[data-own="vote"] .set-reset').click(); assert.equal(await p.evaluate(() => voteStyleNew()), true);
        assert.deepEqual(await p.evaluate(() => [HemiPlay.dump(), JSON.parse(localStorage.getItem('hemiLinkOff'))]), [{ econ: false, rank: false }, ['street']]);
        // 저장하고 다시 열어도, 새 세이브에는 따라가지 않는다
        await p.evaluate(() => { closeSettingsPanel(); saveActiveNow(true); }); await p.waitForTimeout(300); await p.reload(); await ready(p); assert.deepEqual(await p.evaluate(() => HemiPlay.dump()), { econ: false, rank: false });
        assert.deepEqual(await p.evaluate(() => { const st = getAppState(); delete st.ui.play; setAppState(st); return [HemiPlay.dump() || null, HemiPlay.on('econ'), HemiPlay.on('street')]; }), [null, true, false]); await ctx.close();
    };
    // 연동마다 — 켜면 움직이고 끄면 멈춘다
    const links = async () => {
        const { ctx, p } = await open(); await boot(p, 'builtin:germany');
        const r = await p.evaluate(() => {
            const K = HemiKit, o = {}, P = parties[0], sup = () => K.probOf(P, 'house'), test = (id, f, read) => { const one = v => { HemiPlay.setOwn(id, v); const a = read(); f(); return Math.abs(read() - a) > 1e-6; }; const r = [one(true), one(false)]; HemiPlay.setOwn(id, null); return r; };
            K.addAppr(0); o.affair = test('affair', () => K.addAppr(-3, 'affair'), () => K.appr()); o.local = test('local', () => K.addProb(P.id, 1, 'local'), sup);
            // 의원과 자리 — 켜면 의원 이름이 함께, 끄면 자리만
            HemiPlay.setOwn('seat', false); o.dump = HemiPlay.dump(); HemiPlay.setOwn('seat', true); o.clear = HemiPlay.dump() || null;
            // 모르는 값은 받지 않는다
            HemiPlay.setOwn('vote', '없는 것'); HemiPlay.load({ vote: 'x', econ: 'no', nope: 1, rank: false }); o.clean = HemiPlay.dump(); HemiPlay.load(null);
            [['nationDateYear', 2024], ['nationDateMonth', 1], ['nationDateDay', 1]].forEach(([i, v]) => { document.getElementById(i).value = v; }); updateDispInfoBar(); o.time = [HemiTimeMode.get()]; HemiTimeMode.set('realtime'); o.time.push(HemiTimeMode.get(), !!HemiWorldTime.state, localStorage.getItem('hemiTimeMode')); HemiTimeMode.set('turn'); o.time.push(HemiTimeMode.get()); return o;
        });
        assert.deepEqual(r, { affair: [true, false], local: [true, false], dump: { seat: false }, clear: null, clean: { rank: false }, time: ['turn', 'realtime', true, null, 'turn'] });
        // 선거 › 설정의 개표 연출은 이 게임만
        await p.evaluate(() => setElecSeatFill('random')); assert.deepEqual(await p.evaluate(() => [HemiPlay.get('count'), localStorage.getItem('hemiElecSeatFill'), document.getElementById('elecSeatFillRandomBtn').classList.contains('active')]), ['random', null, true]); await ctx.close();
    };
    // 설정 페이지를 따로 열면 기본값만. 실행 취소는 설정을 되돌리지 않는다
    const page = async () => {
        const { ctx, p } = await open(); await p.goto(base + '/settings.html#play'); assert.equal(await p.locator('#playScopeBlock').isVisible(), false); await p.locator('#voteStyleClassic').click(); await p.locator('#link_ruling').click(); assert.deepEqual(await p.evaluate(() => [localStorage.getItem('hemiVoteStyle'), localStorage.getItem('hemiLinkOff')]), ['classic', '["ruling"]']); assert.equal(await p.locator('.set-reset').count(), 0);
        await boot(p, 'builtin:germany'); assert.deepEqual(await p.evaluate(() => [voteStyleNew(), HemiPlay.on('ruling'), HemiPlay.dump() || null]), [false, false, null]); await ctx.close();
    };
    const res = await Promise.allSettled([perGame('blank')(), perGame('preset')(), links(), page()]), bad = res.filter(r => r.status === 'rejected'); bad.forEach(r => console.error(r.reason));
    await browser.close(); assert.deepEqual(errors, []); if (bad.length) process.exit(1); console.log('진행 · 연출 설정 통과');
})().catch(e => { console.error(e); process.exit(1); });
