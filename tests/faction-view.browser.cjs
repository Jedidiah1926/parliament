// 파벌 의석 표시 — 카드는 언제나 연정 · 정당 단위로 묶이고, 정당마다 "파벌별 / 정당별" 표시를 고른다
//   python3 -m http.server 8000 & node tests/faction-view.browser.cjs
const assert = require('node:assert/strict'), { chromium } = require('playwright');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', SHOT = process.env.SHOT;

(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
    try {
        const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }), errors = [];
        p.on('pageerror', e => errors.push(String(e)));
        await p.goto(base + '/index.html');
        await p.evaluate(() => { localStorage.setItem('hemiTutorialSeen', '1'); localStorage.setItem('hemiPartyUi', 'file'); sessionStorage.setItem('hemiBootPresetId', 'builtin:japan'); });
        await p.goto(base + '/main.html');
        await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad') && document.querySelector('#houseStats .stat-block'), null, { timeout: 60000 });
        // 의석이 많은 두 정당에 파벌 다섯씩 (넷은 의석을 나누고 하나는 남겨 파벌 밖 의석도 생기게)
        const pid = await p.evaluate(() => {
            const cols = ['#d1495b', '#edae49', '#66a182', '#2e4057', '#8d96a3'], big = parties.filter(q => q.inHouse).sort((x, y) => y.seatsHouse - x.seatsHouse).slice(0, 2);
            big.forEach(q => { const n = Math.floor(q.seatsHouse / 6); q.factions = cols.map((c, i) => ({ id: `f${q.id}_${i}`, name: `${i + 1}계파`, abbr: '', color: c, ideologyId: q.ideologyId, seatsHouse: n, seatsSenate: 0, seatsThird: 0, usePartyColor: false })); });
            coalitions.length = 0; setNoRuling(); return big[1].id;
        });
        const look = () => p.evaluate(id => {
            const tip = l => l.getAttribute('title') || l.dataset.hemiTip || '', q = parties.find(x => x.id === id), cards = [...document.querySelectorAll('#houseStats .stat-block')].filter(c => [...c.querySelectorAll('.legend-pill')].map(tip).some(t => t === q.name || t.startsWith(q.name + ' — ')));
            const dots = dotCache.house.filter(d => d.partyId === id);
            return { name: q.name, cards: cards.length, head: cards[0]?.querySelector('.dyn-ref span')?.textContent || '', pills: cards.flatMap(c => [...c.querySelectorAll('.legend-pill')].map(l => l.textContent)),
                colors: [...new Set(dots.map(d => d.color))], own: q.color, facs: q.factions.filter(f => f.seatsHouse).length, seats: dots.length, members: Object.keys(seatAssignments('house').byMember).length, sum: q.factions.reduce((a, f) => a + f.seatsHouse, 0) };
        }, pid);
        const shot = async n => { if (SHOT) await p.screenshot({ path: `${SHOT}/${n}.png` }); };

        // 여당도 연정도 아닌 정당 — 파벌이 몇이든 카드는 한 장
        const a = await look(); await shot('faction');
        assert.equal(a.cards, 1, `파벌이 ${a.facs}개여도 카드는 한 장`);
        assert.ok(a.head.includes(a.name) && a.head.includes(String(a.seats)), '카드에 정당 이름과 전체 의석');
        assert.ok(a.pills.length >= a.facs && a.colors.length > 1, '파벌별 표시: 파벌 의석과 색');

        // 정당 탭에서 "정당별"을 누르면 한 색 · 파벌 목록 없음, 의석과 소속 의원은 그대로
        await p.evaluate(id => { switchSubTab('setup', 'party'); HemiPartyFile.open(id, 'factions'); }, pid);
        const btn = m => p.locator(`.faction-view-mode button[onclick*="setPartyFactionView(${pid},'${m}')"]`);
        await btn('party').evaluate(e => e.click());
        const c = await look(); await shot('party');
        assert.deepEqual(c.colors, [c.own], '정당별 표시: 좌석은 정당 색 하나');
        assert.equal(c.pills.length, 1, '정당별 표시: 파벌을 적지 않음');
        assert.deepEqual([c.cards, c.seats, c.members, c.sum], [a.cards, a.seats, a.members, a.sum], '의석 · 소속 의원은 그대로');
        assert.match(await btn('party').getAttribute('class'), /active/);

        // 연정으로 묶어도 정당별 표시가 지켜지고, 다른 정당은 그대로
        await p.evaluate(id => { const q = parties.find(x => x.id === id), o = parties.find(x => x.id !== id && x.seatsHouse && x.inHouse);
            coalitions.push({ id: 'cv', name: '시험 연정', color: '#3a7', isRuling: true, members: [id, o.id, ...q.factions.map(f => `${id}__${f.id}`)], leadPartyId: id, externalSupporters: [] }); simulate(); }, pid);
        const d = await look(); await shot('coalition');
        assert.deepEqual([d.cards, d.pills.filter(t => t.includes(' — ')).length], [1, 0], '연정 카드에서도 정당 하나로');
        await btn('faction').evaluate(e => e.click());
        const e = await look();
        assert.ok(e.pills.length > d.pills.length && e.colors.length === a.colors.length, '파벌별로 되돌리기');
        assert.equal(await p.evaluate(id => 'factionView' in parties.find(x => x.id === id), pid), false);

        // 저장했다 불러와도 남는다
        await btn('party').evaluate(x => x.click());
        assert.equal(await p.evaluate(id => JSON.parse(JSON.stringify(parties)).find(x => x.id === id).factionView, pid), 'party');
        assert.deepEqual(errors, []);
        console.log('파벌 표시: 카드 묶기 · 정당별/파벌별 · 연정 정상');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
