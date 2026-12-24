// 신고된 버그 모음 — 빈 정당 이름 · 없는 날짜 · 총 의석 0 · 공석→무소속 · 부결 법안 · 탭 줄 스크롤 · 직접 만든 달력
//   python3 -m http.server 8000 & node tests/bugfix-pack.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 } }), p = await ctx.newPage(), errors = [];
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message));
        await p.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = '1'; sessionStorage.setItem('hemiBootNewSaveName', '첫 세이브'); } });
        const ready = () => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && document.readyState === 'complete' && !document.getElementById('hemiLoad'));
        await p.goto(base + '/main.html'); await ready();
        const vacant = () => p.evaluate(() => { simulate(); return dotCache.house.filter(isVacantSeat).length; });
        const valid = () => p.evaluate(() => [validVoters('house'), validVoters('senate')]);
        await p.evaluate(() => { window.validVoters = ch => dotCache[ch].filter(d => !isVacantSeat(d) && d.partyStatus !== 'banned').length; });

        // 4. 공석은 정당을 고쳐도 공석
        assert.equal(await vacant(), 10);
        await p.evaluate(() => { switchMainTab('setup'); updateParty(0, 'description', '고침'); refreshUI(); switchSubTab('setup', 'party'); });
        assert.equal(await vacant(), 10); assert.equal(await p.evaluate(() => parties.filter(x => x.ideologyId === IND_IDEOLOGY_ID).reduce((n, x) => n + x.seatsHouse + x.seatsSenate, 0)), 0);

        // 1. 이름을 비워도 표결 계산은 그대로, 당론 목록에도 남는다
        const before = await valid(); assert.equal(before[0], 290);
        await p.evaluate(() => { updateParty(parties.findIndex(x => x.seatsHouse === 140), 'name', '  '); });
        assert.deepEqual(await valid(), before); assert.equal(await p.evaluate(() => parties.find(x => x.seatsHouse === 140).name), '이름 없는 정당');
        await p.evaluate(() => { updateParty(parties.findIndex(x => x.seatsHouse === 60), 'name', ''); updateParty(parties.findIndex(x => x.seatsHouse === 50), 'name', `People's "Party" <b>`); updateParty(parties.findIndex(x => x.seatsHouse === 40), 'name', '이름 없는 정당'); });
        assert.equal(await p.evaluate(() => parties.find(x => x.seatsHouse === 60).name), '이름 없는 정당 2');
        await p.evaluate(() => { switchMainTab('law'); switchSubTab('law', 'vote'); selectBillForVote('b1'); renderBulkPartyList(); });
        assert.equal(await p.locator('#bulkPartyList .bulk-party-row').count(), 4);
        const press = async (seats, vote) => { const id = await p.evaluate(s => String(parties.find(x => x.seatsHouse === s).id), seats); await p.locator(`#bulkPartyList .bulk-party-row[data-pid="${id}"]:not([data-fid]) .bulk-vote-btn.${vote}`).click(); };
        await press(50, 'yea'); await press(40, 'nay'); // 따옴표가 든 이름 · 이름이 같은 다른 정당과 섞이지 않는다
        const count = () => p.evaluate(() => { const n = { yea: 0, nay: 0 }; Object.entries(voteState.house).forEach(([k, v]) => { if (/^\d+$/.test(k) && n[v] != null) n[v]++; }); return n; });
        assert.deepEqual(await count(), { yea: 50, nay: 40 });
        assert.ok((await p.locator('#bulkPartyList').innerText()).includes(`People's "Party" <b>`));

        // 5. 부결된 법안 — 그 자리에서는 결과가 목록에도 보이고, 다시 열면 비어 있다
        await p.evaluate(() => { const b = bills.find(x => x.id === 'b1'); b.houseStatus = b.senateStatus = 'fail'; syncBillSelect(); });
        assert.equal(await p.evaluate(() => document.getElementById('voteSelectBill').value), 'b1');
        await p.evaluate(() => saveActiveNow()); await p.reload(); await ready();
        assert.deepEqual(await p.evaluate(() => [activeBillId, document.getElementById('voteSelectBill').value, Object.keys(voteState.house).length]), [null, '', 0]);
        assert.ok(!(await p.evaluate(() => document.getElementById('voteActiveBillDisplay').textContent)).includes(await p.evaluate(() => bills[0].title)));

        // 3. 총 의석 0 · 음수 · 빈칸은 되돌린다
        for (const v of ['0', '-5', '']) { await p.evaluate(x => { const e = document.getElementById('houseTotal'); e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); assert.equal(await p.evaluate(() => document.getElementById('houseTotal').value), '300'); }

        // 2. 없는 날짜
        const date = () => p.evaluate(() => ['Year', 'Month', 'Day'].map(k => +document.getElementById('nationDate' + k).value).join('-'));
        const type = async (y, m, d) => { await p.evaluate(() => openDatePanel()); for (const [k, v] of [['Year', y], ['Month', m], ['Day', d]]) { await p.fill('#nationDate' + k, String(v)); await p.locator('#nationDate' + k).blur(); } };
        await type(2025, 2, 31); assert.equal(await date(), '2025-2-28'); await type(2025, 13, 31); assert.equal(await date(), '2025-12-31');
        await p.evaluate(() => advanceNationDate(1, 'day')); assert.equal(await date(), '2026-1-1');
        await type(2024, 2, 29); await p.fill('#nationDateYear', '2025'); await p.locator('#nationDateYear').blur(); assert.equal(await date(), '2025-2-28');
        await type(2025, 1, 31); await p.evaluate(() => advanceNationDate(1, 'month')); assert.equal(await date(), '2025-2-28');
        await p.fill('#nationDateHour', '30'); await p.locator('#nationDateHour').blur(); await p.fill('#nationDateMinute', '75'); await p.locator('#nationDateMinute').blur();
        assert.ok((await p.textContent('#dispInfoDate')).endsWith(' 23:59'));
        await p.evaluate(() => { const s = JSON.parse(JSON.stringify(getAppState())); s.config.nationDateMonth = '13'; s.config.nationDateDay = '31'; setAppState(s); }); assert.equal(await date(), '2025-12-31'); // 예전 세이브

        // 달력 창 — 직접 만들기
        const tag = await p.evaluate(() => { const E = window.HemiEconomy; return !!E; }); assert.ok(tag);
        await p.click('#nationCalendarBtn'); await p.click('.cal-win [data-kind="custom"]');
        const put = async (sel, v) => { await p.fill('.cal-win ' + sel, String(v)); await p.locator('.cal-win ' + sel).blur(); };
        await put('[data-k="count"]', 3); await put('[data-k="all"]', 50); await p.click('.cal-win [data-act="all"]');
        await put('[data-k="name"][data-i="0"]', '서리달'); await put('[data-k="days"][data-i="2"]', 500); assert.equal(await p.inputValue('.cal-win [data-k="days"][data-i="2"]'), '99');
        await put('[data-k="every"]', 5); await put('[data-k="hours"]', 10); await put('[data-k="minutes"]', 100); await put('[data-k="week"]', 9);
        assert.ok((await p.textContent('.cal-sum')).includes('199일')); await p.click('.cal-win [data-act="apply"]');
        assert.equal(await p.locator('.cal-win').count(), 0); assert.equal(await date(), '2025-3-31');
        assert.ok((await p.textContent('#dispInfoDate')).endsWith(' 09:59'));
        await type(2025, 9, 120); assert.equal(await date(), '2025-3-99'); await p.evaluate(() => advanceNationDate(1, 'day')); assert.equal(await date(), '2026-1-1');
        assert.ok((await p.textContent('#dispInfoDate')).includes('2026년 서리달 1일')); await p.evaluate(() => closeDatePanel()); await p.click('.dib-play[onclick*="week"]'); assert.equal(await date(), '2026-1-10');
        await p.evaluate(() => { switchMainTab('economy'); }); const t0 = await p.evaluate(() => HemiEconomy.state.turn);
        await p.evaluate(() => { document.getElementById('nationDateYear').value = 2027; document.getElementById('nationDateYear').dispatchEvent(new Event('change', { bubbles: true })); }); assert.equal(await p.evaluate(() => HemiEconomy.state.turn) - t0, 4); // 한 해 = 네 분기
        const t1 = await p.evaluate(() => HemiEconomy.state.turn); await p.evaluate(() => advanceNationDate(3, 'month')); assert.equal(await p.evaluate(() => HemiEconomy.state.turn) - t1, 4);
        // 저장 → 다시 열기, 창당일 고르기, 실제 달력으로 되돌리기
        await p.evaluate(() => saveActiveNow()); await p.reload(); await ready();
        assert.equal(await p.evaluate(() => HemiCalendar.months()), 3); assert.equal(await date(), '2028-1-10');
        await p.evaluate(() => { const el = document.createElement('input'); el.type = 'text'; el.dataset.hemiDate = ''; el.id = 'calTry'; el.value = '2028-03-99'; el.style.cssText = 'position:fixed;top:60px;left:60px;z-index:9999'; document.body.append(el); });
        await p.click('#calTry'); assert.equal(await p.locator('.hemi-pop-days button.sel').innerText(), '99'); await p.click('.hemi-pop [data-act="m+"]'); await p.locator('.hemi-pop-days button:not(.out)').first().click(); assert.equal(await p.inputValue('#calTry'), '2029-01-01');
        await p.evaluate(() => { calTry.remove(); HemiCalendarPanel.open(); }); await p.click('.cal-win [data-kind="real"]'); await p.click('.cal-win [data-act="apply"]');
        assert.equal(await p.evaluate(() => HemiCalendar.get()), null); assert.equal(await p.evaluate(() => getAppState().config.nationCalendar), null);
        await p.evaluate(() => HemiCalendarPanel.open()); await p.keyboard.press('Escape'); assert.equal(await p.locator('.cal-win').count(), 0);

        // 실시간 진행 중에 달력을 바꿔도 같은 날에서 이어진다
        await p.evaluate(() => { nationDateYear.value = 2025; nationDateMonth.value = 2; nationDateDay.value = 28; nationDateHour.value = 22; nationDateMinute.value = 15; HemiTimeMode.set('realtime'); updateDispInfoBar(); HemiCalendarPanel.apply({ months: [{ name: '서리달', days: 20 }, { name: '꽃달', days: 20 }], hours: 10, minutes: 50 }); });
        assert.equal(await p.textContent('#dispInfoDate'), '2025년 꽃달 20일 09:15');
        await p.evaluate(() => { HemiWorldTime.setSpeed(5); HemiWorldTime.play(); }); await p.waitForFunction(() => dispInfoDate.textContent.startsWith('2026년 서리달 1일')); await p.evaluate(() => HemiWorldTime.pause());
        const clock = await p.textContent('#dispInfoDate'); await p.evaluate(() => saveActiveNow()); await p.reload(); await ready(); assert.equal(await p.textContent('#dispInfoDate'), clock);
        await p.evaluate(() => { HemiCalendarPanel.apply(null); }); assert.ok((await p.textContent('#dispInfoDate')).startsWith('2026년 1월 1일')); await p.evaluate(() => HemiTimeMode.set('turn'));

        // 7. 탭이 많아도 새로 연 세이브의 탭이 보이고, 넘겨 둔 자리는 날짜를 넘겨도 그대로
        await p.evaluate(() => { for (let i = 0; i < 12; i++) createNamedSlotFromCurrentState('아주 긴 세이브 이름 ' + i); renderSaveTabUI(); });
        const inView = () => p.evaluate(() => { const l = document.querySelector('.save-tab-list').getBoundingClientRect(), t = document.querySelector('.save-tab.active').getBoundingClientRect(); return t.left >= l.left - 1 && t.right <= l.right + 1; });
        assert.equal(await inView(), true);
        await p.evaluate(() => { document.querySelector('.save-tab-list').scrollLeft = 300; advanceNationDate(1, 'day'); saveActiveNow(); renderSaveTabBar(); });
        assert.equal(await p.evaluate(() => document.querySelector('.save-tab-list').scrollLeft), 300);
        const first = await p.evaluate(() => loadSaveSlots()[0].id); await p.evaluate(id => switchToSaveTab(id), first); assert.equal(await inView(), true);
        assert.deepEqual(errors, []);
        console.log('bugfix-pack: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
