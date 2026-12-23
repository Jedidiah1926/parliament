// 당내 정치 (js/party-politics.js, 1.7.3) — 예전 미리보기 세이브 옮기기, 살림 · 임기, 선출, 당론 → 표결 → 이탈표 → 징계, 분당 · 합당 계보, 저장 왕복
//   python3 -m http.server 8000 & node tests/party-politics.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT;
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());

        // ---- 예전 미리보기(teaser73) 세이브는 시작 화면이 본 게임 목록으로 옮긴다 ----
        await p.goto(base + '/index.html'); await p.evaluate(() => localStorage.setItem('hemicycleTeaserV2-73:hemiParliamentSaveSlots', JSON.stringify([{ id: 'pp-old', name: '미리보기 세이브', updatedAt: 1, state: {} }])));
        await p.reload(); await p.waitForFunction(() => !localStorage.getItem('hemicycleTeaserV2-73:hemiParliamentSaveSlots'));
        assert.ok(await p.evaluate(() => (localStorage.getItem('hemiParliamentSaveSlots') || '').includes('pp-old'))); await p.evaluate(() => localStorage.clear());

        // ---- 본 게임에서 프리셋으로 시작 ----
        await p.evaluate(() => sessionStorage.setItem('hemiBootPresetId', 'builtin:germany')); await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        assert.equal(await p.evaluate(() => 'partyPolitics' in getAppState()), false); // 쓰지 않으면 세이브에 칸이 없다
        const B = '#contentPartypol ', view = async v => { await p.locator(`${B}[data-view="${v}"]`).click(); };
        const ok = async () => { await p.locator('.hemi-dialog-btn:not(.cancel)').first().click(); await p.waitForTimeout(80); };
        const set = async (path, v) => { const i = p.locator(`${B}[data-set="${path}"]`).first(); if (await i.evaluate(e => e.type === 'range')) await i.evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); else if (await i.evaluate(e => e.tagName === 'SELECT')) await i.selectOption(String(v)); else { await i.fill(String(v)); await i.dispatchEvent('change'); } };
        const shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}-${n}.png` }); };
        await p.evaluate(() => { for (const [k, v] of [['nationDateEra', ''], ['nationDateYear', 2026], ['nationDateMonth', 1], ['nationDateDay', 31]]) document.getElementById(k).value = v; switchMainTab('setup'); switchSubTab('setup', 'partypol'); });
        const cdu = await p.evaluate(() => String(parties.find(q => (q.factions || []).length > 1 && q.factions.some(f => /CSU|기독교사회/.test(f.name))).id));
        await p.locator(B + '[data-party]').selectOption(cdu);
        const R = () => p.evaluate(id => JSON.parse(JSON.stringify(HemiPartyPolitics.rec(parties.find(q => String(q.id) === id)))), cdu);
        const seats = () => p.evaluate(() => Object.fromEntries(parties.map(q => [q.name, q.seatsHouse])));

        // ---- 살림: 한 달마다 당비 − 지출 · 임기 ----
        await set('r/members', 1000); await set('r/dues', 10); await set('r/payRate', 50); await set('r/spend', 2000); await set('r/funds', 100);
        assert.match(await p.locator(B).innerText(), /한 달 당비 수입 5,000 · 수지 \+3,000/);
        await set('r/leader/term', 1); await p.locator(B + '[data-a="term"][data-v="leader"]').click(); assert.equal((await R()).leader.terms.leader.until, 20260228); // 1월 31일 + 1개월
        await p.evaluate(() => advanceNationDate(28)); assert.equal((await R()).funds, 3100); assert.match(await p.locator(B).innerText(), /임기 끝남/); await shot('overview');

        // ---- 파벌: 몫 · 갈등도 · 지도부 ----
        await view('factions'); const fac = await p.evaluate(id => parties.find(q => String(q.id) === id).factions.map(f => ({ id: String(f.id), seats: f.seatsHouse, name: f.name })), cdu);
        const big = fac.slice().sort((a, b) => b.seats - a.seats)[0], small = fac.find(f => f.id !== big.id && f.seats > 0);
        await set(`r/shares/m/${big.id}`, 70); await set(`r/shares/m/${small.id}`, 30);
        await p.evaluate(([a, b]) => { const r = document.querySelector(`#contentPartypol [data-set="t/${[a, b].sort().join('|')}"]`); r.value = 90; r.dispatchEvent(new Event('change', { bubbles: true })); }, [big.id, small.id]);
        assert.equal((await R()).tension[[big.id, small.id].sort().join('|')], 90);
        await p.locator(B + '[data-a="addPost"]').click(); await set('r/posts/0/title', '사무총장'); await set('r/posts/0/fid', small.id); await shot('factions');
        if (await p.locator(B + '[data-a="fillFac"]').count()) await p.locator(B + '[data-a="fillFac"]').click();
        assert.deepEqual(await p.evaluate(id => { const q = parties.find(q => String(q.id) === id); return q.factions.map(f => HemiPartyPolitics.membersOf(q).filter(m => m.ch === 'house' && m.fid === String(f.id)).length); }, cdu), fac.map(f => f.seats)); // 의원 소속 = 파벌 의석

        // ---- 선출: 후보 → 투표 → 확정 ----
        await view('contest'); await p.locator(B + '[data-a="contest"][data-v="leader"]').click();
        for (const n of ['가후보', '나후보', '다후보']) { await p.locator('#ppCand').fill(n); await p.locator(B + '[data-a="addCand"]').click(); }
        await set('c/cands/0/fid', big.id); await set('c/cands/1/fid', small.id); await p.locator(B + '[data-a="autoCand"]').click();
        let ct = (await R()).contest; assert.ok(ct.cands[0].m > ct.cands[1].m && ct.cands[1].m > ct.cands[2].m, JSON.stringify(ct.cands)); assert.ok(Math.abs(ct.cands.reduce((s, c) => s + c.m, 0) - 100) < .01);
        for (const [i, v] of [45, 35, 20].entries()) for (const b of ['m', 'd', 'c']) await set(`c/cands/${i}/${b}`, v);
        await p.locator(B + '[data-set="c/noise"]').click(); await p.locator(B + '[data-a="runContest"]').click();
        ct = (await R()).contest; assert.equal(ct.res.rounds.length, 2); assert.ok(ct.res.rounds.every(r => Math.abs(r.rows.reduce((s, c) => s + c.total, 0) - 100) < .01)); assert.ok(await p.evaluate(() => { const w = document.querySelector('#contentPartypol .pp-wrap'); return w.scrollWidth - w.clientWidth; }) <= 1); await shot('contest');
        const winner = ct.cands.find(c => c.id === ct.res.winner).name; await p.locator(B + '[data-a="applyContest"]').click();
        assert.equal(await p.evaluate(id => parties.find(q => String(q.id) === id).leaderName, cdu), winner); assert.equal((await R()).contest, null);
        await view('history'); assert.match(await p.locator(B).innerText(), new RegExp(`당수 선출: ${winner}`));

        // ---- 당론 → 표결에 적용 → 확정 → 이탈표 → 제명 ----
        const bill = await p.evaluate(() => { const b = { id: 'ppb1', title: '당론 시험 법안', desc: '', type: 'normal', houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', voteHistory: [] }; bills.push(b); selectBillForVote(b.id); return b.id; });
        await view('line'); await p.locator(B + '[data-a="addMotion"]').click(); await set('r/motions/0/billId', bill);
        for (const f of [big.id, small.id]) await set(`r/motions/0/pos/${f}`, 95);
        if (await p.locator(`${B}[data-set="r/motions/0/pos/"]`).count()) await set('r/motions/0/pos/', 95);
        await p.locator(B + '[data-a="decide"]').click(); assert.equal((await R()).whip[bill].stance, 'yea'); await shot('line');
        await p.locator(B + '[data-a="whip"]').click();
        const tally = await p.evaluate(id => { const n = parties.find(q => String(q.id) === id).name, o = {}; dotCache.house.forEach((d, i) => { if (d.partyName === n) o[voteState.house[i]] = (o[voteState.house[i]] || 0) + 1; }); return o; }, cdu);
        assert.ok(tally.yea > 150, JSON.stringify(tally));
        // 이탈 셋을 확실히 만든다 (지역구 하나 포함)
        await p.evaluate(id => { const n = parties.find(q => String(q.id) === id).name; let k = 0; dotCache.house.forEach((d, i) => { if (d.partyName === n) voteState.house[i] = k++ < 3 ? 'nay' : 'yea'; else voteState.house[i] = 'nay'; }); switchMainTab('law'); renderBulkPartyList(); }, cdu);
        assert.equal(await p.locator('#ppWhipBar [data-whip]').count(), 1);
        await p.evaluate(() => finalizeChamberVote('house')); await p.waitForTimeout(200); if (await p.locator('.hemi-dialog-btn').count()) await ok();
        await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'partypol'); });
        assert.equal((await R()).dissents.length, 3); await view('discipline'); await shot('discipline');
        const before = await seats(), ind0 = await p.evaluate(() => parties.filter(q => q.ideologyId === IND_IDEOLOGY_ID).reduce((s, q) => s + q.seatsHouse, 0));
        await p.locator(B + '[data-a="disc"][data-v="expel"]').first().click(); await ok();
        const after = await seats(), name = await p.evaluate(id => parties.find(q => String(q.id) === id).name, cdu);
        assert.equal(after[name], before[name] - 1); assert.equal(await p.evaluate(() => parties.filter(q => q.ideologyId === IND_IDEOLOGY_ID).reduce((s, q) => s + q.seatsHouse, 0)), ind0 + 1);
        // 복당하면 의석이 돌아온다
        await p.locator(B + '[data-a="disc"][data-v="back"]').first().click(); assert.deepEqual(await seats(), before); assert.ok((await R()).dissents.some(d => d.status === 'back'));
        await p.locator(B + '[data-a="disc"][data-v="suspend"]').first().click(); await p.locator(B + '[data-a="disc"][data-v="warn"]').first().click(); assert.deepEqual((await R()).dissents.map(d => d.status).sort(), ['back', 'suspend', 'warn']);

        // ---- 분당: 새 정당 ----
        const sum = o => Object.values(o).reduce((a, b) => a + b, 0), s0 = await seats(), prob0 = await p.evaluate(id => elecStore.house[id]?.prob || 0, cdu), mem0 = (await R()).members;
        await view('factions'); await p.locator(`${B}[data-a="splitFrom"][data-v="${small.id}"]`).click();
        await set('s/follow', 100); await set('s/name', '새로운당'); await set('s/share', 25); await set('s/mshare', 40); await shot('split');
        const n = +(await p.locator(B + '.pp-preview').innerText()).match(/연방의회 (\d+)/)[1]; assert.ok(n > 0);
        await p.locator(B + '[data-a="doSplit"]').click(); await ok();
        const s1 = await seats(); assert.equal(s1['새로운당'], n); assert.equal(s1[name], s0[name] - n); assert.equal(sum(s1), sum(s0));
        const st = await p.evaluate(([id, sid]) => { const a = parties.find(q => String(q.id) === id), b = parties.find(q => q.name === '새로운당'); return { fac: a.factions.some(f => String(f.id) === sid), prob: [elecStore.house[a.id]?.prob, elecStore.house[b.id]?.prob], mem: [HemiPartyPolitics.rec(a).members, HemiPartyPolitics.rec(b).members], who: HemiPartyPolitics.membersOf(b).filter(m => m.ch === 'house').length, dots: dotCache.house.filter(d => d.partyName === '새로운당').length }; }, [cdu, small.id]);
        assert.equal(st.fac, false); assert.deepEqual(st.mem, [mem0 * .6, mem0 * .4]); assert.equal(st.who, n); assert.equal(st.dots, n); assert.ok(Math.abs(st.prob[1] - prob0 * .25) < .11 && Math.abs(st.prob[0] - prob0 * .75) < .11, JSON.stringify([prob0, st.prob]));
        assert.match(await p.locator(B).innerText(), /분당/); await shot('history');

        // ---- 무소속으로 · 다른 정당으로 (의원 직접 고르기) ----
        for (const mode of ['ind', 'join']) {
            await view('split'); await p.locator(`${B}[data-a="splitMode"][data-v="${mode}"]`).click();
            if (!(await p.locator(B + 'details[open]').count())) await p.locator(B + 'summary').click();
            const picks = p.locator(B + '[data-pick]'); await picks.nth(0).click(); await picks.nth(1).click(); await picks.nth(2).click();
            if (mode === 'join') { const other = await p.evaluate(() => String(parties.find(q => q.name === '새로운당').id)); await set('s/joinId', other); }
            const a = await seats(); await p.locator(B + '[data-a="doSplit"]').click(); await ok(); const b = await seats();
            assert.equal(b[name], a[name] - 3, mode); assert.equal(sum(b), sum(a), mode); if (mode === 'join') assert.equal(b['새로운당'], n + 3);
        }

        // ---- 합당과 계보 · 저장 왕복 ----
        await p.evaluate(id => { const a = parties.find(q => String(q.id) === id), b = parties.find(q => q.name === '새로운당'); mergePartiesInto(a, [b], true, false); simulate(); refreshUI(); }, cdu);
        const g = await p.evaluate(() => HemiPartyPolitics.state.genealogy.map(x => x.kind)); assert.deepEqual(g, ['split', 'leave', 'join', 'absorb']); assert.ok(Math.abs((await R()).members - mem0) <= mem0 * .1);
        const round = await p.evaluate(() => { const a = JSON.stringify(getAppState().partyPolitics); setAppState(JSON.parse(JSON.stringify(getAppState()))); return [a, JSON.stringify(getAppState().partyPolitics)]; });
        assert.equal(round[0], round[1]); await view('history'); assert.match(await p.locator(B).innerText(), /새로운당/);
        // ---- 기사로 쓰기 ----
        await p.locator(B + '[data-a="article"]').first().click(); assert.ok(await p.evaluate(() => currentMainTab === 'election')); assert.ok(await p.evaluate(n => [...document.querySelectorAll('#mainContentElection input')].some(i => i.value.includes(n)), name));
        await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'partypol'); });

        // ---- 자동 진행: 기본은 꺼짐 · 임기가 끝나면 선출 · 위험한 파벌의 탈당 ----
        assert.deepEqual((await R()).auto, { elect: false, leave: false, calm: false });
        await view('overview'); for (const k of ['elect', 'leave', 'calm']) await p.locator(`${B}[data-set="r/auto/${k}"]`).click(); await p.locator(B + '[data-a="autoAll"]').click();
        assert.ok(await p.evaluate(() => Object.values(HemiPartyPolitics.state.parties).every(x => x.auto.elect && x.auto.leave)));
        const auto = await p.evaluate(id => { const q = parties.find(q => String(q.id) === id), x = HemiPartyPolitics.own(q), n0 = x.history.filter(h => h.kind === 'elect').length, seatsAll = () => parties.reduce((s, a) => s + a.seatsHouse, 0), s0 = seatsAll();
            x.leader.term = 1; x.leader.terms.leader = null; delete x.leader.terms.leader; advanceNationDate(1); const started = !!HemiPartyPolitics.rec(q).leader.terms.leader; advanceNationDate(35);
            const elected = HemiPartyPolitics.rec(q).history.filter(h => h.kind === 'elect').length - n0;
            const f = q.factions.filter(f => f.seatsHouse && f.seatsHouse < q.seatsHouse / 2)[0]; let left = null;
            if (f) { const r = Math.random; Math.random = () => 0; const y = HemiPartyPolitics.own(q); y.cohesion = 0; q.factions.forEach(g => { if (g !== f) y.tension[[String(g.id), String(f.id)].sort().join('|')] = 100; }); y.tension[['', String(f.id)].sort().join('|')] = 100; const risk = HemiPartyPolitics.leaveRisk(q, String(f.id)), c0 = parties.length, fs0 = f.seatsHouse; HemiPartyPolitics.autoMonths(q, y, 1); Math.random = r; left = { risk, more: parties.length - c0, after: HemiPartyPolitics.leaveRisk(q, String(f.id)), fewer: f.seatsHouse < fs0 }; }
            return { started, elected, left, kept: seatsAll() === s0, view: document.querySelector('#contentPartypol .pp-views .on').dataset.view }; }, cdu);
        assert.ok(auto.started && auto.elected >= 1 && auto.kept, JSON.stringify(auto)); assert.equal(auto.view, 'overview'); console.log('자동 진행', JSON.stringify(auto)); assert.ok(auto.left.risk >= 60 && auto.left.more === 1 && auto.left.fewer && !(auto.left.after >= 60), JSON.stringify(auto));
        // 파벌이 없는 정당 · 빈 상태도 모든 화면이 열린다
        for (const id of await p.evaluate(() => [...document.querySelector('#contentPartypol [data-party]').options].map(o => o.value))) { await p.locator(B + '[data-party]').selectOption(id); for (const v of ['overview', 'factions', 'contest', 'line', 'discipline', 'split', 'history']) await view(v); }
        assert.doesNotMatch(await p.locator(B).innerText(), /sim\.pp\.|undefined|NaN/);

        // ---- 휴대폰 폭에서 넘치지 않는다 ----
        await p.setViewportSize({ width: 390, height: 844 }); await p.locator(B + '[data-party]').selectOption(cdu);
        for (const v of ['overview', 'factions', 'contest', 'line', 'split', 'history']) { await view(v); const o = await p.evaluate(() => { const b = document.querySelector('#contentPartypol .pp-wrap'); return b.scrollWidth - b.clientWidth; }); assert.ok(o <= 1, v + ' ' + o); await shot('m-' + v); }
        assert.deepEqual(errors, []); console.log('당내 정치 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
