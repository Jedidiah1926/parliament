// 의석 ↔ 내각 양방향 연동 — 의회 › 의원 · 비례 탭의 카드에서 내각에 임명 · 해제, 이름은 서로 따라가고 당적을 옮겨도 연결이 이어지는지
//   python3 -m http.server 8000 & node tests/cabinet-seats.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage();
        p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
        await p.evaluate(() => startFromPresetOnBoot('builtin:korea')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3); await p.waitForTimeout(600);
        const post = i => p.evaluate(i => { const m = cabinetMembers[i]; const r = resolveLinkedSeat(m.linkedSeat); return { link: m.linkedSeat, name: r && r.name, partyId: r && r.partyId }; }, i);
        const nth = await p.evaluate(() => { addCabinetMember(); const i = cabinetMembers.length - 1; cabinetMembers[i].position = '시험부 장관'; return i; });
        const postId = await p.evaluate(i => 'cm:' + cabinetMembers[i].id, nth);

        // 지역구 의원 카드에서 임명
        await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'members'); });
        const cards = p.locator('#membersList .seat-cab[data-seat-link]');
        await cards.first().waitFor();
        const first = await cards.first().getAttribute('data-seat-link'), second = await cards.nth(1).getAttribute('data-seat-link');
        await cards.first().locator('select').focus(); await cards.first().locator('select').selectOption(postId);
        assert.equal(await p.evaluate(l => sameSeatLink(cabinetMembers[cabinetMembers.length - 1].linkedSeat, parseMemberPickerValue(l)), first), true);
        assert.match(await cards.first().innerText(), /시험부 장관/);
        // 의원 카드에서 이름을 고치면 내각도
        await p.locator('#membersList .card-item').first().locator('input[type="text"]').fill('가의원'); await p.keyboard.press('Tab');
        assert.equal((await post(nth)).name, '가의원');
        // 내각 쪽에서 고치면 의원도
        await p.evaluate(i => { const m = cabinetMembers[i]; m.name = '나장관'; syncPostToSeat(m, 'name'); }, nth);
        assert.equal(await p.locator('#membersList .card-item').first().locator('input[type="text"]').inputValue(), '나장관');
        // 같은 자리를 다른 의원에게 — 앞 의원 카드에서는 사라진다
        await cards.nth(1).locator('select').focus(); await cards.nth(1).locator('select').selectOption(postId);
        assert.equal(await cards.first().locator('.seat-cab-chip', { hasText: '시험부 장관' }).count(), 0);
        assert.equal(await cards.nth(1).getAttribute('data-seat-link'), second);
        await cards.nth(1).locator('.seat-cab-chip', { hasText: '시험부 장관' }).locator('button').click();
        assert.equal((await post(nth)).link, null);

        // 비례 의원 — 당적을 옮겨도 장관 자리가 이어진다
        await p.evaluate(() => switchSubTab('setup', 'list'));
        const lists = p.locator('#listMemberList .seat-cab[data-seat-link^="list:"]'); await lists.first().waitFor();
        const [, ch, pid, mid] = (await lists.first().getAttribute('data-seat-link')).split(':');
        await p.evaluate(([ch, pid, mid]) => { listMembers[ch][pid].find(x => String(x.id) === mid).name = '다비례'; }, [ch, pid, mid]);
        await lists.first().locator('select').focus(); await lists.first().locator('select').selectOption(postId);
        assert.equal((await post(nth)).name, '다비례');
        const to = await p.evaluate(([ch, pid, mid]) => { const t = parties.find(x => String(x.id) !== pid && x.ideologyId !== IND_IDEOLOGY_ID && x[inKeyFor(ch)] && (listMembers[ch][x.id] || []).length); updateListMemberParty(ch, pid, mid, t.id); return t.id; }, [ch, pid, mid]);
        const moved = await post(nth);
        assert.equal(moved.name, '다비례'); assert.equal(moved.partyId, to);
        assert.deepEqual(errors, []);
        console.log('cabinet-seats: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
