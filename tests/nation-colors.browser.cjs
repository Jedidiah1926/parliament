// 세계 › 지도의 국가 색 — 나라별 기본 색, 목록에서 바로 바꾸기, 기본 색으로 되돌리기, 저장, 예전 세이브의 자동 색 정리
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
    try {
        const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }), p = await ctx.newPage(), errors = [];
        p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
        await p.goto(base + '/main.html'); await p.waitForFunction(() => !!window.HemiWorldMap);
        await p.evaluate(() => { createNamedSlotFromCurrentState('국가 색 시험'); switchMainTab('world'); switchSubTab('world', 'worldmap'); });
        const colors = () => p.evaluate(() => Object.fromEntries(HemiHistory.ranking.rows.filter(r => !r.self).map(r => [r.name, HemiWorldMap.colorOf(r.id)])));
        const want = { '미합중국': '#35a4ff', '소비에트 연방': '#b20016', '서독': '#8a8a8a', '일본': '#ffe6c4', '영국': '#ff2a77', '프랑스': '#2295ff', '중화인민공화국': '#dd1a29', '동독': '#da0000', '인도': '#ffbe70', '유고슬라비아': '#5d5da8' };
        const got = await colors(); for (const k in want) if (k in got) assert.equal(got[k], want[k], k);
        assert.ok(Object.keys(got).filter(k => want[k]).length >= 9, JSON.stringify(got));
        // 세계지도 파일이 없어도 목록의 색 네모를 눌러 우리 색 창에서 바꾼다
        assert.equal(await p.evaluate(() => HemiWorldMap.state), null);
        const id = await p.evaluate(() => HemiHistory.ranking.rows.find(r => r.name === '프랑스').id), sw = p.locator(`[data-wm-tint="${id}"]`);
        await sw.click(); await p.waitForSelector('.hemi-pop-color'); await p.locator('.hemi-pop-color input[type="text"]').fill('#00aa55'); await p.keyboard.press('Enter');
        await p.waitForFunction(i => HemiWorldMap.colorOf(i) === '#00aa55', id); assert.equal(await sw.inputValue(), '#00aa55');
        assert.deepEqual(await p.evaluate(() => getAppState().worldColors), { [id]: '#00aa55' });
        await p.evaluate(() => setAppState(getAppState())); assert.equal((await colors())['프랑스'], '#00aa55');
        // 위 칸은 고른 나라를 따라가고, "기본 색"으로 되돌린다
        await p.locator(`[data-wm-country="${id}"]`).click(); assert.equal(await p.locator('#wmColor').inputValue(), '#00aa55');
        await p.locator('#wmColorReset').click(); assert.equal((await colors())['프랑스'], '#2295ff'); assert.equal(await p.locator('#wmColorReset').isDisabled(), true);
        // 예전 세이브: 목록 순서대로 적힌 옛 색은 기본 색으로, 직접 고른 색 · 기본 색이 없는 나라의 색은 그대로
        const old = await p.evaluate(() => {
            const palette = ['#437fa2', '#c34e4e', '#8f72ac', '#b49c47', '#5b986d', '#bf8052', '#599e9d', '#a76c8e'];
            HemiHistory.ranking.rows.push({ id: 'zed', name: '제드 공화국', flag: '🏳', score: 1, self: false });
            const shape = key => ({ key, tag: 'rect', attrs: { x: 0, y: 0, width: 10, height: 10 } });
            HemiWorldMap.importData({ format: 'hemicycle-districts', version: 1, meta: { name: 'm' }, district: { mapMode: 'svg', svgMap: { viewBox: '0 0 10 10', shapes: [shape('a')] } } });
            const s = getAppState(); delete s.worldColors; s.worldMap.colors = Object.fromEntries(HemiHistory.ranking.rows.map((r, i) => [String(r.id), palette[i % 8]]));
            const jp = HemiHistory.ranking.rows.find(r => r.name === '일본').id; s.worldMap.colors[jp] = '#123456'; s.worldMap.owners = { a: String(jp) };
            const zed = s.worldMap.colors.zed; setAppState(s); switchSubTab('world', 'worldmap'); return { zed, fill: document.querySelector('[data-wm-key="a"]').getAttribute('fill') };
        });
        const now = await colors(); assert.equal(now['미합중국'], '#35a4ff'); assert.equal(now['영국'], '#ff2a77'); assert.equal(now['일본'], '#123456'); assert.equal(old.fill, '#123456'); assert.equal(now['제드 공화국'], old.zed);
        // 지도 위 색은 고르는 동안 바로 바뀐다
        await p.evaluate(() => { const i = [...document.querySelectorAll('[data-wm-tint]')].find(x => x.value === '#123456'); i.value = '#abcdef'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
        assert.equal(await p.locator('[data-wm-key="a"]').getAttribute('fill'), '#abcdef');
        assert.deepEqual(errors, []); console.log('nation-colors: 모두 통과');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
