// 오래 써도 · 저장 공간이 모자라도 화면이 죽지 않게 + 크레딧 창
//   1) 지역구가 많은 세이브에서 성향을 계속 고쳐도 버린 지도가 메모리에 남지 않는다 (js/main.js mapZoomAttach)
//   2) 색만 다시 칠한 지도(tendencyQuickRepaint)가 처음부터 그린 지도와 똑같다
//   3) 실행 취소 기록이 다른 부분만 남기면서도 글자 하나 안 틀리게 되돌린다 (makeUndoHistory)
//   4) 저장 공간이 가득 차 새 세이브를 못 만들면 빈 화면 대신 안내  5) 로딩 중 예전 가로 메뉴가 보이지 않는다  6) 크레딧
//   7) 큰 프리셋 열기: 안 보이는 지도는 미루고 보이는 순간 제대로 그린다 · 첫 저장이 지금 상태와 같다
//   python3 -m http.server 8000 & node tests/stability.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const boot = async (ctx, preset) => {
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
    await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
    await p.evaluate(id => startFromPresetOnBoot(id), preset); await p.waitForFunction(() => !document.getElementById('hemiLoad')); return p;
};
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const newCtx = async () => { const c = await browser.newContext({ viewport: { width: 1400, height: 950 } }); await c.route('https://fonts.googleapis.com/**', r => r.abort()); return c; };
        const ctx = await newCtx(), p = await boot(ctx, 'builtin:korea2000');
        // ---------- 1) 누수 ----------
        await p.evaluate(() => { switchMainTab('election'); elecSwitchSub('tendency'); const ch = chamberList().find(c => districtSvgMapFor(c)); tendencySetSvgChamber(ch); window.T = { ch, keys: districtSvgMapFor(ch).shapes.map(s => s.key).filter(k => (districtSeatCounts[k]?.[ch] || 0) > 0) }; });
        await p.waitForTimeout(1200);
        const cdp = await ctx.newCDPSession(p);
        const nodes = async () => { for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(150); } return (await cdp.send('Memory.getDOMCounters')).nodes; };
        await p.evaluate(() => tendencyRenderMaps()); await p.waitForTimeout(300);
        const n0 = await nodes(); for (let i = 0; i < 8; i++) { await p.evaluate(() => tendencyRenderMaps()); await p.waitForTimeout(150); } const n1 = await nodes();
        assert.ok(n1 - n0 < 2500, `지도를 8번 다시 그려도 남는 조각이 없다 (${n0} → ${n1})`);
        // ---------- 2) 색만 다시 칠하기 ----------
        const shot = () => p.evaluate(() => [...document.querySelectorAll('#tendencyMaps svg')].map(svg => { const ids = {}; svg.querySelectorAll(':scope > pattern').forEach((x, i) => { ids[x.id] = i + x.innerHTML; });
            return [...svg.querySelectorAll(':scope > *:not(pattern):not(text)')].map(e => { const f = e.getAttribute('fill') || '', m = /url\(#(.+)\)/.exec(f); return [e.getAttribute('data-key') || (e.getAttribute('d') || '').slice(0, 24), m ? ids[m[1]] : f, e.dataset.selected || ''].join('|'); }).join('\n'); }).concat([...document.querySelectorAll('#tendencyMaps [data-max]')].map(e => e.textContent)));
        await p.evaluate(() => tendencySvgSelectDistrict(T.keys[3])); await p.evaluate(() => { document.querySelector('#tendencyMaps svg').dataset.keep = '1'; });
        const input = i => p.locator('#tendencySvgDistrictPanel input[type=number]').nth(i);
        const edit = async (i, v) => { await input(i).click(); await input(i).fill(String(v)); await input(i).press('Tab'); await p.waitForTimeout(60); };
        await edit(0, 77); await edit(1, 77); await p.evaluate(() => tendencySvgSelectDistrict(T.keys[7])); await edit(2, 95); // 동률(빗금) · 다른 지역구 · 최고값
        assert.equal(await p.evaluate(() => document.querySelector('#tendencyMaps svg').dataset.keep), '1', '지도를 새로 만들지 않았다');
        const quick = await shot(); await p.evaluate(() => tendencyRenderMaps()); assert.deepEqual(quick, await shot());
        assert.equal(await p.evaluate(() => document.querySelectorAll('#tendencyMaps svg:first-of-type [data-selected]').length > 0), true);
        // 지도를 직접 눌러 고르기 · 바탕을 눌러 해제
        await p.evaluate(() => { const d = document.querySelector('#tendencyMaps svg').parentElement._distDraw; d.shapeEls.find(x => x.s.key === T.keys[5]).el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
        assert.equal(await p.evaluate(() => selectedDistrictKey === T.keys[5]), true);
        // 확대한 지도를 휠클릭으로 끌기 — 끄는 동안만 창에 등록해도 움직인다
        const drag = await p.evaluate(() => { const w = document.querySelector('#tendencyMaps svg').parentElement; mapZoomBy(w, 3); const vb = () => w.querySelector('svg').getAttribute('viewBox'), a = vb(), ev = (t, el, x) => el.dispatchEvent(new MouseEvent(t, { bubbles: true, button: 1, clientX: x, clientY: 300 })); ev('mousedown', w, 300); ev('mousemove', window, 240); const b = vb(); ev('mouseup', window, 240); ev('mousemove', window, 100); return [a !== b, b === vb()]; });
        assert.deepEqual(drag, [true, true]);
        // ---------- 3) 실행 취소 ----------
        const hist = await p.evaluate(() => {
            const h = makeUndoHistory(), raw = []; let s = appStateJSON();
            for (let i = 0; i < 12; i++) { raw.push(s); h.push(s); const st = JSON.parse(s); st.meta.savedAt = new Date(i * 1e9).toISOString(); st.config.nationName = '나라"\\' + i + '\ud83d\ude00'.repeat(i % 3); const g = Object.keys(st); st[g[g.length - 1 - i % 3]] = { i, pad: 'x'.repeat(i * 7) }; s = JSON.stringify(st); }
            const stored = h.storedChars, full = raw.reduce((a, t) => a + t.length, 0); let ok = h.length === 12; while (raw.length) ok = h.pop() === raw.pop() && ok; return [ok, h.length, h.pop() === undefined, stored < full / 3];
        });
        assert.deepEqual(hist, [true, 0, true, true]);
        // 아무렇게나 바뀐 글자도 정확히 되돌리고, 날짜 한 달 넘기기처럼 여러 곳이 바뀌어도 작게 남는다
        const fuzz = await p.evaluate(() => { let bad = 0; const R = n => Math.floor(Math.random() * n), rnd = n => Array.from({ length: n }, () => 'ab"가\\\ud83d'[R(6)]).join('');
            for (let t = 0; t < 400; t++) { let a = '{"meta":{"savedAt":"' + rnd(3).replace(/"/g, '') + '"},' + rnd(R(3000)), b = a; for (let k = R(6); k >= 0; k--) { const x = R(b.length), y = x + R(200); b = b.slice(0, x) + rnd(R(200)) + b.slice(y); } if (undoPatch(undoDiff(a, b), b) !== a || undoPatch(undoDiff(b, a), a) !== b) bad++; } return bad; });
        assert.equal(fuzz, 0);
        const month = await p.evaluate(() => { const a = appStateJSON(); advanceNationDate(1, 'month'); const b = appStateJSON(), t = performance.now(), d = undoDiff(a, b); return { size: d.size, len: a.length, ms: Math.round(performance.now() - t), ok: undoPatch(d, b) === a }; });
        console.log('한 달 넘기기 기록', month); assert.ok(month.ok && month.size < month.len / 5);
        while (await p.locator('.hemi-dialog-btn').count()) { await p.locator('.hemi-dialog-btn').last().click(); await p.waitForTimeout(60); }
        const settle = () => p.waitForFunction(() => pendingUndoSnapshot === null && !undoBatchTimer).then(() => p.waitForTimeout(60));
        await settle(); await p.evaluate(() => tendencySvgSelectDistrict(T.keys[9])); const v = () => p.evaluate(() => String(districtSvgTendency[T.keys[9]]?.[T.ch]?.[parties[0].id] || 0)), v0 = await v();
        await edit(0, 11); await settle(); await edit(0, 22); await settle(); await edit(0, 33); await settle();
        const undo = () => p.evaluate(() => performUndo()); await undo(); assert.equal(await v(), '22'); await undo(); await undo(); assert.equal(await v(), v0); await p.evaluate(() => performRedo()); assert.equal(await v(), '11');
        assert.deepEqual(p.errors, []); await ctx.close();

        // ---------- 4) 저장 공간 가득 ----------
        const c2 = await newCtx(); await c2.addInitScript(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/SaveSlots$/.test(k) && String(v).length > 10) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); }; });
        const q = await boot(c2, 'builtin:usa'); await q.locator('.hemi-dialog-btn').first().click();
        assert.equal(await q.locator('#emptyWorkspace').isVisible(), true); assert.match(await q.locator('#emptyWorkspace').innerText(), /저장 공간이 가득/);
        await q.locator('[data-ws="saves"]').click(); await q.waitForURL(/index\.html#saves-continue/); assert.equal(await q.locator('[data-ss-panel="continue"]').isVisible(), true); await c2.close();

        // ---------- 5) 로딩 중 ----------
        const c3 = await newCtx(), l = await c3.newPage(); let go; const gate = new Promise(r => { go = r; });
        await l.route('**/js/sidenav.js', async r => { await gate; await r.continue(); });
        await l.goto(base + '/main.html', { waitUntil: 'commit' }); await l.waitForSelector('#mainTabHelp', { state: 'attached' }); await l.waitForTimeout(300);
        assert.equal(await l.locator('#mainTabNation').isVisible(), false); assert.equal(await l.locator('#mainContentNation .sub-tab-btn').first().isVisible(), false);
        assert.equal(await l.evaluate(() => { const s = getComputedStyle(document.getElementById('hemiLoad')); return s.opacity === '1' && !/rgba|\//.test(s.backgroundColor); }), true, '로딩 화면이 뒤를 완전히 가린다');
        go(); await l.waitForSelector('#sideNav .mn-item', { state: 'attached' }); await l.close();
        // 모든 탭을 닫았을 때
        const e = await boot(c3, 'builtin:usa'); assert.equal(await e.locator('#emptyWorkspace').isVisible(), false); await e.evaluate(() => { saveOpenTabs([]); setNoOpenTab(true); }); assert.match(await e.locator('#emptyWorkspace').innerText(), /열린 세이브가 없습니다/); await e.close();

        // ---------- 7) 큰 프리셋 열기 ----------
        const c4 = await newCtx(), w = await boot(c4, 'builtin:korea2024');
        const maps = () => w.evaluate(() => ['districtSvgWrap', 'tendencyMaps', 'districtListPanel'].map(id => document.getElementById(id).childElementCount));
        assert.deepEqual(await maps(), [0, 0, 0], '닫힌 탭의 지도는 아직 안 그린다');
        // 받아서 바로 읽은 데이터 = <script>로 읽은 데이터
        assert.equal(await w.evaluate(async () => {
            const pre = await HemiPresets.find('builtin:korea2024'), a = await HemiPresets.loadState(pre, () => {}), b = await HemiPresets.loadState(pre);
            return JSON.stringify(a) === JSON.stringify(b) && a !== b && JSON.stringify(a).length > 1e6;
        }), true);
        // 첫 저장이 지금 상태 그대로고, 저장 안 된 변경이 없다고 나온다
        const saved = await w.evaluate(() => { const s = loadSaveSlots(), cut = x => { const c = JSON.parse(JSON.stringify(x)); delete c.meta?.savedAt; return JSON.stringify(c); }; return { n: s.length, active: s[0].id === activeSlotId, same: cut(s[0].state) === cut(getAppState()) }; });
        assert.deepEqual(saved, { n: 1, active: true, same: true });
        // 탭을 열면 그려지고, 새로 그린 것과 같다
        const same = id => w.evaluate(async id => { const el = document.getElementById(id), t = () => el.innerHTML.replace(/(id="|url\(#)[^")]+/g, '$1').replace(/ (title|data-hemi-tip)="[^"]*"/g, ''), a = t(), n = el.childElementCount; ({ districtSvgWrap: districtRenderMap, tendencyMaps: tendencyRenderMaps, districtListPanel: () => renderDistrictListPanel() })[id](); await new Promise(r => setTimeout(r, 500)); return [n > 0, a === t()]; }, id);
        await w.evaluate(() => switchSubTab('nation', 'territory')); await w.waitForTimeout(900);
        assert.deepEqual(await same('districtSvgWrap'), [true, true]); assert.deepEqual(await same('districtListPanel'), [true, true]);
        assert.ok(await w.locator('#districtListPanel .people-cit').count() > 200, '지역구 목록에 시민 칸도 붙는다');
        await w.evaluate(() => { switchMainTab('election'); elecSwitchSub('tendency'); }); await w.waitForTimeout(900);
        assert.deepEqual(await same('tendencyMaps'), [true, true]);
        // 지도를 본 뒤 같은 화면에서 다른 상태로 바꾸면 이전 지도가 남지 않는다
        await w.evaluate(() => switchMainTab('setup')); await w.evaluate(() => applyStateFromScratch(null)); assert.equal(await w.evaluate(() => document.querySelectorAll('#districtSvgWrap svg, #tendencyMaps svg').length), 0);
        assert.deepEqual(w.errors, []); await c4.close();

        // ---------- 6) 크레딧 ----------
        const h = await c3.newPage(); h.errors = []; h.on('pageerror', x => h.errors.push(x.message)); await h.goto(base + '/index.html'); await h.locator('#homeCreditsBtn').click();
        const t = await h.locator('.credits-modal').innerText(); for (const w of ['Pilcrow1926', '사세공', '스노든', 'ttorri', '첫 번째 기여자']) assert.ok(t.includes(w), w);
        assert.equal(await h.locator('.credits-btns a').getAttribute('href'), 'https://forms.gle/RukfKjvj6YkCtdNZ6');
        const dl = h.waitForEvent('download'); await h.locator('[data-tpl="kr"]').click(); assert.equal((await dl).suggestedFilename(), 'hemicycle-lang-template-ko.json');
        await h.keyboard.press('Escape'); assert.equal(await h.locator('.credits-modal').count(), 0);
        await h.locator('#homeLangBtn').click(); await h.locator('.home-lang-more', { hasText: '참여' }).click(); assert.equal(await h.locator('#creditsJoin').isVisible(), true);
        await h.addScriptTag({ url: 'presets/maps-community.js' });
        assert.deepEqual(await h.evaluate(() => HemiCredits.MAPS), await h.evaluate(() => HemiMapPresetsCommunity.filter(m => m.author).map(m => ({ author: m.author, ko: m.name.ko, en: m.name.en }))));
        assert.deepEqual(h.errors, []);
        console.log('stability: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
