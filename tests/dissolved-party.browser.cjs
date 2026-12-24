// 해산된 정당 — 연정 · 의석 · 선거 목록에서 빠지고, 의회 › 정당 맨 아래에 원래 이름으로 접혀 있다
//   python3 -m http.server 8000 & node tests/dissolved-party.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const p = await (await browser.newContext({ viewport: { width: 1000, height: 760 } })).newPage(), errors = [];
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message));
        await p.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = '1'; sessionStorage.setItem('hemiBootNewSaveName', '첫 세이브'); } });
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && document.readyState === 'complete' && !document.getElementById('hemiLoad'));

        // 옛 정당 둘을 만들어 하나는 집권 연정에, 하나는 각외협력에 넣고 해산한다
        const ids = await p.evaluate(() => {
            let n = 9000001;
            const mk = name => { addParty(); const x = parties[parties.length - 1]; x.id = n++; x.name = name; x.abbr = name.slice(0, 2); x.inHouse = x.inSenate = true; return x.id; };
            const a = mk('옛날당'), b = mk('사라진당');
            const c = coalitions.find(x => x.isRuling);
            refreshUI(); toggleCoalitionMember(c.id, a, true); c.leadPartyId = a; toggleCoalitionExternalSupport(c.id, b, true);
            elecSetProb('house', String(a), 20);
            [a, b].forEach(id => updatePartyStatus(parties.findIndex(x => x.id === id), 'dissolved'));
            return [a, b];
        });
        assert.ok(await p.evaluate(ids => coalitions.every(c => !c.members.some(m => ids.includes(m)) && !(c.externalSupporters || []).some(m => ids.includes(m)) && !ids.includes(c.leadPartyId)), ids));

        // 목록마다 "*해산됨*"이 없다
        await p.evaluate(() => { coalitions.forEach(c => { c._extCollapsed = false; }); refreshUI(); extraPartiesCollapsed = false; simulate(); });
        const gone = await p.evaluate(() => {
            const word = i18n('sim.extraParl.2'), has = {};
            const look = (k, html) => { has[k] = String(html).includes(word); };
            renderCoalitions(); look('연정', document.getElementById('coalitionList').innerHTML);
            ['house', 'senate'].forEach(ch => renderPartyList(ch)); look('의석', document.getElementById('partyListHouse').innerHTML + document.getElementById('partyListSenate').innerHTML);
            renderLeaderList(); look('당수', document.getElementById('leaderList').innerHTML);
            renderPartyLogoList(); look('로고', document.getElementById('partyLogoList')?.innerHTML);
            renderFraudTab(); look('부정선거', document.getElementById('fraudPartyList').innerHTML);
            look('원외정당', renderExtraPartiesSection('house')); look('지지율 막대', buildProbBarHtml('house'));
            look('합당', mergeablePartyList().map(x => x.name)); look('당적', partySelectOptionsHtml(null)); look('정당 목록', document.getElementById('partyInfoList').innerHTML);
            return Object.keys(has).filter(k => has[k]);
        });
        assert.deepEqual(gone, []);
        assert.ok(await p.evaluate(id => partySelectOptionsHtml(id).includes('selected'), ids[0]), '이미 고른 값은 남는다');
        // 권역 득표 · 지지율 계산에서도 빠진다
        assert.equal(await p.evaluate(id => { regionVoteStore.house = { r: { [id]: { prob: 50 } } }; return regionManualVoteWeights('house', 'r').find(x => x.id === id).w; }, ids[0]), 0);

        // 의회 › 정당 — 접힌 묶음, 펼치면 원래 이름
        await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'party'); renderPartyInfoList(); });
        const box = p.locator('#dissolvedPartyList .card-item');
        assert.equal(await box.count(), 0);
        await p.click('#dissolvedPartyToggle'); assert.equal(await box.count(), 2);
        assert.deepEqual((await p.locator('.party-dissolved-name').allTextContents()).sort(), ['사라진당', '옛날당']);
        await p.locator('.party-dissolved-name').first().click();
        assert.ok(await p.locator('#dissolvedPartyList textarea').first().isVisible(), '한 줄을 누르면 카드가 펼쳐진다');

        // 하원 목록에서 순서를 바꿔도 해산된 정당은 지워지지 않는다
        assert.ok(await p.evaluate(ids => { const n = parties.length; reorderGlobalPartiesForChamber('house', parties.filter(x => x.inHouse && x.status !== 'dissolved').map(x => x.id).reverse()); return parties.length === n && ids.every(id => parties.some(x => x.id === id)); }, ids));
        // 정당 목록에서 끌기 — 보이는 정당끼리만 자리를 바꾼다
        await p.evaluate(() => { parties.forEach(x => { if (x.status !== 'dissolved') x._collapsed = true; }); renderPartyInfoList(); });
        const shown = () => p.evaluate(() => { const ind = parties.find(x => x.ideologyId === IND_IDEOLOGY_ID); return parties.filter(x => x !== ind && x.status !== 'dissolved').map(x => x.id); });
        const was = await shown(), at = await p.evaluate(ids => ids.map(id => parties.findIndex(x => x.id === id)), ids);
        const h = p.locator('#partyInfoList .drag-card-party .drag-handle'); await h.nth(0).scrollIntoViewIfNeeded();
        const from = await h.nth(0).boundingBox(), next = await p.locator('#partyInfoList .drag-card-party').nth(1).boundingBox();
        await p.mouse.move(from.x + 4, from.y + 6); await p.mouse.down(); await p.mouse.move(from.x + 4, next.y + next.height * 0.8, { steps: 6 }); await p.waitForTimeout(80); await p.mouse.up();
        assert.deepEqual(await shown(), [was[1], was[0], ...was.slice(2)]);
        assert.deepEqual(await p.evaluate(ids => ids.map(id => parties.findIndex(x => x.id === id)), ids), at);

        // 되살리면 이름이 돌아오고 목록에도 다시 나온다
        await p.evaluate(id => updatePartyStatus(parties.findIndex(x => x.id === id), 'active'), ids[0]);
        assert.equal(await p.evaluate(id => parties.find(x => x.id === id).name, ids[0]), '옛날당');
        assert.ok((await p.evaluate(() => { renderCoalitions(); return document.getElementById('coalitionList').innerHTML; })).includes('옛날당')); assert.equal(await p.locator('#dissolvedPartyList .card-item').count(), 1);
        assert.deepEqual(errors, []);
        console.log('해산된 정당 테스트 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
