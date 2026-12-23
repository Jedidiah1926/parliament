// 국회공성전 애니메이션 — 봉쇄선 앞에 몰린 의원들이 겹치지 않는지, 봉쇄선이 잘 보이는 자리인지, 건너뛰기 · 결과
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/siege.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    try {
        // [이름, 모두 참여, 입구 저지, 화면 너비, 의석 배수]
        await Promise.all([['부결', false, false, 1500, 1], ['가결', true, false, 1280, 1], ['입구 저지', true, true, 1500, 1], ['작은 의회', true, false, 1100, 0.05], ['큰 의회', true, false, 1700, 2]].map(async ([name, all, wall, width, mult]) => {
            const ctx = await browser.newContext({ viewport: { width, height: 860 } });
            await ctx.route('https://fonts.g*/**', r => r.abort());
            const p = await ctx.newPage(); p.on('pageerror', e => errors.push(name + ': ' + e.message));
            await p.goto(base + '/index.html');
            await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); });
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(400);
            await p.evaluate(mult => {
                try { HemiTutorial.stop(); } catch (e) { /* 꺼져 있음 */ }
                if (mult !== 1) { parties.forEach(q => { q.seatsHouse = Math.ceil((q.seatsHouse || 0) * mult); }); const n = parties.reduce((a, q) => a + q.seatsHouse, 0), el = document.getElementById('houseTotal'); el.value = n; el.dispatchEvent(new Event('change', { bubbles: true })); simulate(); }
                emergencyPowers.martialLaw.active = true; switchMainTab('law'); switchSubTab('law', 'siege'); HemiSiege.setMode('break');
            }, mult);
            if (all) for (let i = 0, n = await p.locator('#contentSiege [data-rate]').count(); i < n; i++) await p.evaluate(i => { const e = document.querySelectorAll('#contentSiege [data-rate]')[i]; e.value = 100; e.dispatchEvent(new Event('change', { bubbles: true })); }, i);
            if (wall) await p.locator('#contentSiege .siege-chip', { hasText: '기민' }).click();
            const press = async () => { await p.locator('#contentSiege [data-act="break"]').click(); await p.locator('.hemi-dialog-overlay button', { hasText: '확인' }).click(); await p.waitForSelector('#siegeAnim'); await p.waitForFunction(() => HemiSiege.lastCrowd && HemiSiege.lastCrowd.frames.length > 5); };
            await press();
            const r = await p.evaluate(() => {
                const c = HemiSiege.lastCrowd, T = performance.now(); c.until(Infinity); const ms = performance.now() - T;
                const H = document.getElementById('siegeAnim').clientHeight, n = c.movers.length;
                let pairs = 0, frames = 0, front = 0;
                c.frames.forEach((f, k) => {
                    if (k % 5) return; frames++;
                    const g = new Map(); let below = 0;
                    for (let i = 0; i < n; i++) {
                        const x = f[i * 2], y = f[i * 2 + 1]; if (y > H) continue;
                        if (y > c.barrierY) below++;
                        const cx = Math.floor(x / c.GAP), cy = Math.floor(y / c.GAP);
                        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of g.get((cx + a) + ',' + (cy + b)) || []) if (Math.hypot(f[j * 2] - x, f[j * 2 + 1] - y) < c.dotR * 2 * 0.85) pairs++;
                        const key = cx + ',' + cy; if (g.has(key)) g.get(key).push(i); else g.set(key, [i]);
                    }
                    front = Math.max(front, below);
                });
                return { n, ms: Math.round(ms), perFrame: +(pairs / frames).toFixed(2), front, bar: +(c.barrierY / H).toFixed(2), inMs: c.outAt, total: c.total, seated: c.movers.filter(m => m.kind === 'in' && m.at <= c.outAt).length, want: c.movers.filter(m => m.kind === 'in').length };
            });
            console.log(name, JSON.stringify(r));
            assert.ok(r.perFrame < Math.max(1, r.n / 100), name + ' 겹침(장면마다 의원 100명에 1쌍 아래)');
            assert.ok(r.bar < 0.75, name + ' 봉쇄선 높이'); assert.ok(r.front > r.n * 0.45, name + ' 봉쇄선 앞에 몰림');
            assert.equal(r.seated, r.want, name + ' 모두 앉음'); assert.ok(r.inMs < 12000, name + ' 시간');
            await p.locator('#siegeAnim').click(); await p.waitForFunction(() => HemiSiege.log.length === 1); // 누르면 끝으로
            assert.equal(await p.evaluate(() => emergencyPowers.martialLaw.active), name === '부결' || name === '입구 저지', name);
            if (name === '부결') { // 의장석 점거도 그대로
                await p.waitForFunction(() => !document.getElementById('siegeAnim'));
                await p.evaluate(() => { emergencyPowers.martialLaw.active = false; HemiSiege.setMode('obstruct'); });
                await p.locator('#contentSiege [data-act="obstruct"]').click(); const ok = p.locator('.hemi-dialog-overlay button', { hasText: '확인' }); if (await ok.count()) await ok.click();
                await p.waitForSelector('#siegeAnim'); await p.waitForTimeout(3500); if (process.env.SHOT) await p.locator('#siegeAnim').screenshot({ path: process.env.SHOT });
                await p.locator('#siegeAnim').click(); await p.waitForFunction(() => HemiSiege.log.length === 2);
            }
            await ctx.close();
        }));
        assert.deepEqual(errors, []);
        console.log('siege: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
