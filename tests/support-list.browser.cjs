// 정당이 많을 때의 지지율 (여론 › 시민 여론 › 지지율 · 종합) — 목록 · 분포 막대 · 범례 · 종합 표에서 빠지는 정당이 없는지
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/support-list.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('https://fonts.g*/**', r => r.abort());
    await p.addInitScript(() => { if (!sessionStorage.seen) { sessionStorage.seen = '1'; localStorage.setItem('hemiMenuMode', 'full'); sessionStorage.setItem('hemiBootPresetId', 'builtin:korea2024'); } });
    await p.goto(base + '/main.html');
    await p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));

    // 0.1%짜리 정당 여럿, 이념이 무소속인 정당 셋, 0%인 정당 하나
    const want = await p.evaluate(() => {
        addIndependentParty(); addIndependentParty();
        livingParties().forEach(q => { if (q.status === 'banned') q.status = 'active'; }); // 활동 금지된 정당은 0으로 친다
        const l = livingParties().filter(x => x.inHouse); elecStore.house = { __swing__: { prob: 5, err: 0 } };
        l.forEach((q, i) => { elecStore.house[q.id] = { prob: i === 0 ? 0 : i === 1 ? 60 : i === 2 ? 20 : 0.1, err: 0 }; });
        switchMainTab('election'); elecSwitchSub('prob'); return l.map(q => String(q.id));
    });
    assert.ok(want.length >= 20);
    const got = await p.evaluate(() => {
        const box = document.getElementById('elecInputList'), q = s => [...box.querySelectorAll(s)];
        return {
            rows: q('input.elec-prob').map(e => e.dataset.id),
            segs: q('.elec-seg').map(e => ({ id: e.dataset.id, w: e.getBoundingClientRect().width, l: parseFloat(e.style.left), p: parseFloat(e.style.width) })),
            legend: Object.fromEntries(q('.elec-legend-pct').map(e => [e.dataset.id, e.textContent]))
        };
    });
    assert.deepEqual([...got.rows].sort(), [...want, '__swing__'].sort(), '목록');
    const seg = Object.fromEntries(got.segs.map(s => [s.id, s]));
    want.forEach((id, i) => {
        if (i === 0) { assert.equal(seg[id].p, 0); assert.equal(got.legend[id], ''); return; }
        assert.ok(seg[id].w >= 2.5, `막대에서 보임 ${seg[id].w}`); assert.equal(got.legend[id], ['', '60%', '20%'][i] || '0.1%');
    });
    assert.ok(Math.abs(got.segs.reduce((a, s) => a + s.p, 0) - 100) < 0.01, '막대가 꼭 찬다');
    // 막대의 순서와 자리가 이어진다
    got.segs.reduce((at, s) => { assert.ok(Math.abs(s.l - at) < 0.01); return s.l + s.p; }, 0);
    // 숫자를 고치면 범례도 바로
    await p.locator(`#elecInputList input.elec-prob[data-id="${want[3]}"]`).fill('7.5');
    assert.equal(await p.locator(`#elecInputList .elec-legend-pct[data-id="${want[3]}"]`).innerText(), '7.5%');
    // 총선 화면의 막대는 원 이름만 바꿔도 채워진 채로
    assert.ok(await p.evaluate(() => { elecRenderProbBars(); return [...document.querySelectorAll('#elecProbBars .elec-prob-bar[data-chamber="house"] .elec-seg')].filter(e => parseFloat(e.style.width) > 0).length; }) >= want.length);

    // 종합 — 0%인 정당도 나온다
    await p.evaluate(() => elecSwitchSub('overview'));
    const names = await p.evaluate(() => [document.querySelectorAll('#elecSubOverview .op-table')[0].querySelectorAll('tbody tr').length, livingParties().filter(q => q.inHouse && q.status !== 'banned').length]);
    assert.equal(names[0], names[1], '종합');
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('지지율 목록 통과');
})().catch(e => { console.error(e); process.exit(1); });
