// 세력 변화 도표 — 막대 · 흐름 · 집권 밑줄 · 증감 · 글자색 · 누르기 · 이미지 내보내기 (js/history.js seatsChart)
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/history.browser.cjs        SHOT=폴더 를 주면 화면을 찍는다
const { chromium } = require('playwright');
const assert = require('node:assert/strict'), fs = require('fs');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', shot = process.env.SHOT;

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    try {
        await Promise.all(['tno', 'light', 'dark'].map(async theme => {
            const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
            await ctx.route('https://fonts.g*/**', r => r.abort());
            const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => errors.push(theme + ' ' + e.message));
            await p.goto(base + '/index.html');
            await p.evaluate(t => { localStorage.setItem('hemiThemeMode', t); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); }, theme);
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(500);
            await p.evaluate(() => {
                try { HemiTutorial.stop(); } catch (e) { /* 꺼져 있음 */ }
                // 녹색당 · 사민당 · 자민당 · 기민련 — 새로 생김 · 사라짐 · 당명 변경 · 집권 교체
                const ids = parties.filter(x => x.seatsHouse > 0).slice(0, 4).map(x => x.id);
                coalitions.splice(0, coalitions.length, { id: 'g', name: '흑황연정', color: '#333333', members: [ids[2], ids[3]], isRuling: true, leadPartyId: ids[3], externalSupporters: [], externalSupportLabel: '신임과 보완' });
                [[0, 241, 34, 245], [0, 238, 36, 246], [25, 207, 37, 251], [60, 170, 40, 250]].forEach((st, i) => {
                    ids.forEach((id, k) => { parties.find(x => x.id === id).seatsHouse = st[k]; });
                    if (i === 2) { const q = parties.find(x => x.id === ids[1]); q.name = '새사민당'; q.color = '#c2185b'; }
                    if (i === 2) coalitions.push({ id: 'o', name: '적녹연합', color: '#ff66aa', members: [ids[0], ids[1]], isRuling: false, leadPartyId: ids[1], externalSupporters: [] });
                    if (i === 3) { toggleCoalitionMember('g', ids[2], false); toggleCoalitionExternalSupport('g', ids[2], true); } // 프리셋의 정당 집권 표시도 함께 풀린다
                    HemiHistory.record(['1980년 총선', '1983년 총선', '1987년 총선', '1990년 총선'][i]);
                });
                switchMainTab('setup'); switchSubTab('setup', 'timeline'); switchDispTab('timeline');
            });
            const svg = p.locator('#histHistWrap svg.hist-hist'); await svg.waitFor(); await p.waitForTimeout(150);
            const r = await p.evaluate(() => {
                const q = s => [...document.querySelectorAll('#histHistWrap ' + s)], n = (e, a) => +e.getAttribute(a);
                const bars = q('.hist-h-bar').map(e => [n(e, 'y'), n(e, 'x'), n(e, 'x') + n(e, 'width')]), rows = {};
                bars.forEach(b => (rows[b[0]] = rows[b[0]] || []).push(b));
                const seg = t => q('.hist-h-seg').find(e => e.textContent === t);
                return { under: ['gov', 'ext', 'coal'].map(k => q('.hist-h-' + k).length), names: q('.hist-h-under-lab').map(e => e.textContent), keys: document.querySelectorAll('#histHistWrap .hist-h-key').length, bars: bars.length, gap: Object.values(rows).every(l => l.sort((a, b) => a[1] - b[1]).every((b, i) => !i || b[1] - l[i - 1][2] >= 1)), govLabels: q('.hist-h-gov-lab').length,
                    delta: q('.hist-h-delta').map(e => e.textContent), dark: getComputedStyle(seg('34')).fill, light: getComputedStyle(seg('사회민주당 241')).fill, notes: q('.hist-h-note').map(e => e.textContent),
                    inside: q('.hist-h-seg').every(t => { const b = t.getBBox(); return bars.some(x => b.x >= x[1] - 1 && b.x + b.width <= x[2] + 1); }) };
            });
            assert.equal(r.bars, 14); assert.ok(r.gap, '정당 사이 틈'); assert.deepEqual(r.under, [4, 1, 2], '집권 · 각외협력 · 그 밖의 연정 선'); assert.deepEqual(r.names, ['흑황연정 279', '흑황연정 282', '적녹연합 232', '흑황연정 288', '적녹연합 230', '흑황연정 250']); assert.equal(r.keys, 3); assert.equal(r.govLabels, 2, '집권 이름은 바뀔 때만');
            assert.deepEqual(r.delta, ['▼3', '▲2', '▲1', '▼31', '▲1', '▲5', '▲35', '▼37', '▲3', '▼1']); assert.equal(r.dark, 'rgb(23, 24, 28)'); assert.equal(r.light, 'rgb(255, 255, 255)');
            // 흐름은 곧게 나가고 들어온다 (막대 가까이에서는 막대와 같은 자리)
            assert.ok(await p.evaluate(() => [...document.querySelectorAll('#histHistWrap .hist-h-flow')].every(e => { const b = e.getBBox(), n = e.getAttribute('d').match(/-?[\d.]+/g).map(Number), at = (x, y) => e.isPointInFill(new DOMPoint(x, y)), h = b.height;
                return (n[2] - n[0] < 6 || (at(n[0] + 1.5, b.y + h * .25) && at(n[2] - 1.5, b.y + h * .25))) && !e.getAttribute('d').includes('NaN'); })), '짧은 곡선');
            assert.deepEqual(r.notes, ['→ 새사민당']); assert.ok(r.inside, '글자가 막대 안에');
            if (shot) await p.locator('#dispPanelTimeline .hist-hist-box').screenshot({ path: `${shot}/history-${theme}.png` });

            // 누르면 정보 카드 (막대 · 흐름), 의석 수로 보기
            await p.locator('#histHistWrap .hist-h-bar').first().click(); assert.match(await p.locator('#seatInfoCard').innerText(), /241/);
            await p.evaluate(() => closeSeatInfoCard());
            const f = await p.locator('#histHistWrap .hist-h-flow').first().boundingBox(); await p.mouse.click(f.x + f.width / 2, f.y + f.height * .35); assert.match(await p.locator('#seatInfoCard').innerText(), /238/);
            await p.locator('[data-hmode="count"]').click(); assert.equal(await p.locator('#histHistWrap .hist-h-bar').count(), 14);
            // 내보내기
            await svg.click({ button: 'right', position: { x: 300, y: 5 } }); await p.evaluate(() => { openExportDialog(); setExportFormat('png'); });
            const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { performExport(); })]);
            assert.match(d.suggestedFilename(), /^seat_history_.*png$/); const file = await d.path(); assert.ok(fs.statSync(file).size > 10000); if (shot) await d.saveAs(`${shot}/history-${theme}-export.png`);
            // 계보도도 그대로
            await p.locator('[data-hview="lineage"]').click(); assert.ok(await p.locator('#histHistWrap .hist-l-node').count() >= 4); if (shot) await p.locator('#dispPanelTimeline .hist-hist-box').screenshot({ path: `${shot}/lineage-${theme}.png` });
            await ctx.close();
        }));
        assert.deepEqual(errors, []);
        console.log('history: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
