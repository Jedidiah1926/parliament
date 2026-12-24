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
        assert.ok(seen.length > 0 && Math.min(...seen) <= 15 && Math.max(...seen) >= 85, String(seen));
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
        // 시작 화면에서 누르는 순간부터 보이고(0%), 게임 화면이 이어받아 뒤로 가지 않는다 — 눈에 보이는 막대 · 숫자로 잰다
        const c = await browser.newContext(), q = await c.newPage(); q.setDefaultTimeout(30000); await c.route('https://fonts.googleapis.com/**', r => r.abort());
        await c.addInitScript(() => { const tick = () => { const f = document.querySelector('.hemi-load-fill'); if (f) { const m = e => new DOMMatrix(getComputedStyle(e).transform), a = JSON.parse(sessionStorage.vis || '[]');
            a.push([location.pathname.split('/').pop(), Math.round(m(f).a * 100), Math.round(-m(document.querySelector('.hemi-load-num')).f / 20), document.querySelector('.hemi-load-label').textContent]); sessionStorage.vis = JSON.stringify(a); } requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        await q.goto(base + '/index.html'); await q.waitForFunction(() => window.HemiPresets && document.readyState === 'complete');
        assert.equal(await q.locator('#hemiLoad').count(), 0); // 시작 화면을 그냥 열 때는 없다
        await q.evaluate(async () => { const i = (await HemiPresets.list()).findIndex(p => p.id === 'builtin:germany'); startFromPreset(i); });
        await q.waitForURL('**/main.html'); await q.waitForFunction(() => typeof activeSlotId !== 'undefined' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const vis = await q.evaluate(() => { const v = JSON.parse(sessionStorage.vis); sessionStorage.vis = '[]'; return v; });
        assert.equal(vis[0][0], 'index.html'); assert.ok(vis[0][1] <= 1, '0%부터'); assert.ok(vis.some(v => v[0] === 'main.html' && v[1] <= 25), '앞부분이 보인다');
        const back = vis.filter(v => v[0] === 'main.html').some((v, i, a) => i && v[1] < a[i - 1][1]); assert.equal(back, false, JSON.stringify(vis));
        assert.ok(vis.every(v => Math.abs(v[1] - v[2]) <= 2), '숫자는 막대와 같은 자리 ' + JSON.stringify(vis.filter(v => Math.abs(v[1] - v[2]) > 2)));
        // 언어 바꾸기 — 게임 화면(저장하고 다시 열기)과 시작 화면 모두 막대가 뜨고, 끝나면 사라진다
        await Promise.all([q.waitForEvent('load'), q.evaluate(() => { confirmSaveBeforeLeaving = (m, f) => f(); HemiSettingsHooks.language('en'); })]);
        await q.waitForFunction(() => getLang() === 'en' && !!activeSlotId && !document.getElementById('hemiLoad'));
        const lang = await q.evaluate(() => JSON.parse(sessionStorage.vis).map(v => v[3]));
        assert.ok(lang.includes('언어를 바꾸는 중…') && lang.includes('Switching language…') && !lang.includes(''), [...new Set(lang)].join('|'));
        await q.goto(base + '/index.html'); await q.evaluate(() => { sessionStorage.vis = '[]'; }); assert.equal(await q.locator('#hemiLoad').count(), 0);
        await Promise.all([q.waitForEvent('load'), q.evaluate(() => pickHomeLang('kr'))]); await q.waitForFunction(() => getLang() === 'kr' && !document.getElementById('hemiLoad'));
        const home = await q.evaluate(() => JSON.parse(sessionStorage.vis).map(v => v[3])); assert.ok(home.includes('Switching language…') && home.includes('언어를 바꾸는 중…'), [...new Set(home)].join('|'));
        // 게임에서 시작 화면으로 — 저장하기 전에 막대가 먼저 그려지고, 시작 화면이 이어받아 사라진다. 바꾼 것은 저장된다
        await q.goto(base + '/main.html'); await q.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));
        await q.evaluate(() => { sessionStorage.vis = '[]'; document.getElementById('nationNameInput').value = '돌아가는 나라'; const save = saveActiveNow; saveActiveNow = (...a) => { sessionStorage.atSave = document.querySelector('.hemi-load-label')?.textContent || '없음'; return save(...a); }; });
        await Promise.all([q.waitForURL('**/index.html'), q.click('.save-tab-home')]); await q.waitForFunction(() => document.readyState === 'complete' && !document.getElementById('hemiLoad'));
        const ret = await q.evaluate(() => ({ at: sessionStorage.atSave, vis: JSON.parse(sessionStorage.vis) }));
        assert.equal(ret.at, '메인 화면으로 돌아가는 중…'); assert.deepEqual([...new Set(ret.vis.map(v => v[3]))], ['메인 화면으로 돌아가는 중…']);
        assert.ok(ret.vis.some(v => v[0] === 'main.html') && ret.vis.some(v => v[0] === 'index.html' && v[1] > 10), '두 화면에 걸쳐 보인다');
        await q.goto(base + '/main.html'); await q.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad')); assert.equal(await q.evaluate(() => document.getElementById('nationNameInput').value), '돌아가는 나라');
        // 열린 세이브가 없는 빈 화면에서도 보인다
        await q.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await q.goto(base + '/main.html'); await q.waitForFunction(() => noOpenTab && !document.getElementById('hemiLoad'));
        await q.evaluate(() => HemiLoad.begin('빈 화면')); assert.equal(await q.locator('.hemi-load-track').isVisible(), true); await q.evaluate(() => HemiLoad.done()); await q.waitForFunction(() => !document.getElementById('hemiLoad'));
        await c.close();
        const b = await open(true); // 프리셋을 못 받으면 — 막대는 사라지고 알림이 뜬다
        assert.equal(await b.p.evaluate(() => noOpenTab), true); assert.equal(await b.p.locator('.hemi-dialog').count(), 1);
        console.log('loading: 모두 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
