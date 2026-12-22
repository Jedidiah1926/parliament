// 로딩 막대 (js/loadbar.js) — 프리셋을 여는 동안 뜨고 뒤로 가지 않으며, 끝나거나 실패하면 반드시 사라진다
//   python3 -m http.server 8000 & node tests/loading.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const open = async (fail) => {
            const ctx = await browser.newContext(), p = await ctx.newPage(), errors = [];
            p.setDefaultTimeout(30000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
            if (fail) await ctx.route('**/presets/germany.js', r => r.abort());
            await p.addInitScript(() => {
                if (!sessionStorage.seen) { sessionStorage.seen = '1'; sessionStorage.setItem('hemiBootPresetId', 'builtin:germany'); sessionStorage.setItem('hemiBootNewSaveName', '막대 시험'); }
                window.seen = []; const tick = () => { const e = document.querySelector('#hemiLoad .hemi-load-track'); if (e) seen.push(Number(e.getAttribute('aria-valuenow'))); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
            });
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => document.readyState === 'complete' && !document.getElementById('hemiLoad') && (activeSlotId || noOpenTab));
            return { ctx, p, errors };
        };
        const a = await open(false);
        const seen = await a.p.evaluate(() => seen);
        assert.ok(seen.length > 0 && Math.max(...seen) >= 70, String(seen));
        assert.deepEqual(seen, [...seen].sort((x, y) => x - y)); // 뒤로 가지 않는다
        assert.equal(await a.p.evaluate(() => loadSaveSlots()[0].name), '막대 시험');
        await a.p.reload(); await a.p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad')); // 이어하기
        // 화면 안에서 새 탭으로 여는 프리셋 · 파일 불러오기
        await a.p.evaluate(async () => { pendingPresetId = 'builtin:tutorial'; showSaveTabNewInput(); document.getElementById('saveTabNewInput').value = '둘째'; await confirmSaveTabNew(); });
        await a.p.waitForFunction(() => !document.getElementById('hemiLoad'));
        await a.p.evaluate(async () => { await loadJSONFromFile(new File([JSON.stringify(getAppState())], '셋째.json')); });
        await a.p.waitForFunction(() => !document.getElementById('hemiLoad'));
        await a.p.evaluate(async () => { try { await loadJSONFromFile(new File(['{깨진'], 'x.json')); } catch (e) { /* 알림 */ } });
        await a.p.waitForFunction(() => !document.getElementById('hemiLoad'));
        assert.deepEqual(await a.p.evaluate(() => loadSaveSlots().map(s => s.name).sort()), ['둘째', '막대 시험', '셋째']);
        assert.deepEqual(a.errors, []); await a.ctx.close();
        const b = await open(true); // 프리셋을 못 받으면 — 막대는 사라지고 알림이 뜬다
        assert.equal(await b.p.evaluate(() => noOpenTab), true); assert.equal(await b.p.locator('.hemi-dialog').count(), 1);
        console.log('loading: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
