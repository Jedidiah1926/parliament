// 테마 전환 연출 (js/theme-show.js) — 설정 창에서 테마를 바꾸면 이 창과 뒤의 화면이 함께 바뀌고, 바꾼 뒤의 크기가 새로 연 화면과 같은지
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/theme-show.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [], cursors = {}; // cursors: 테마마다 처음 본 단추 커서
    const open = async (theme, page, opts = {}) => {
        const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, ...opts });
        await ctx.route('https://fonts.g*/**', r => r.abort());
        const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
        await p.goto(base + '/index.html');
        await p.evaluate(t => { localStorage.setItem('hemiThemeMode', t); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); }, theme);
        await p.goto(base + page);
        if (page === '/main.html') { await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(700); await p.evaluate(() => window.HemiTutorial && HemiTutorial.stop()); }
        return p;
    };
    const settings = async p => {
        await p.evaluate(() => openSettingsPanel('theme'));
        await p.waitForFunction(() => { const f = document.querySelector('.settings-frame'); return f && f.contentDocument.readyState === 'complete' && f.contentDocument.querySelector('.theme-card'); });
        await p.waitForTimeout(500);
        return p.frames().find(f => /settings\.html/.test(f.url()));
    };
    const card = (f, m) => f.evaluate(m => { const c = document.querySelector(`.theme-card[data-mode="${m}"]`); c.focus(); c.click(); }, m);
    const done = (p, m) => p.waitForFunction(m => document.documentElement.getAttribute('data-theme-mode') === m && !HemiThemeShow.running && !document.getElementById('hemiThemeBeam') && !document.documentElement.hasAttribute('data-theme-show'), m);
    // 화면에 보이는 사진 · 캔버스 · 내각 그림의 크기
    const sizes = p => p.evaluate(() => JSON.stringify({
        photo: [...document.querySelectorAll('.dyn-photo')].filter(e => e.offsetHeight).map(e => [Math.round(e.offsetWidth), Math.round(e.offsetHeight)]),
        canvas: [...document.querySelectorAll('canvas')].filter(e => e.offsetParent && e.id).map(e => [e.id, e.width, e.height]),
        cabinet: document.getElementById('cabinetDisplayGrid').offsetParent ? document.getElementById('cabinetDisplaySvg').getAttribute('height') : '',
    }));
    const kinds = p => p.evaluate(() => { window.__kinds = []; new MutationObserver(() => { const k = document.documentElement.getAttribute('data-theme-show'); if (k) window.__kinds.push(k); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme-show'] }); });
    try {
        // 1) 바꾼 화면 = 그 테마로 새로 연 화면. 숨은 탭(연방평의회 · 내각)도 열면 맞는다
        await Promise.all([['light', 'tno', 'down'], ['tno', 'light', 'up'], ['dark', 'light', 'fade']].map(async ([from, to, kind]) => {
            const p = await open(from, '/main.html'), fresh = await open(to, '/main.html');
            await kinds(p);
            const f = await settings(p);
            await p.evaluate(() => { window.__sim = 0; const o = simulate; window.simulate = function () { window.__sim++; return o.apply(this, arguments); }; });
            await card(f, to); await done(p, to);
            assert.deepEqual(await p.evaluate(() => window.__kinds), [kind], `${from}→${to} 연출 종류`);
            assert.equal(await p.evaluate(() => window.__sim), 0, '의석 계산을 다시 하지 않는다');
            assert.equal(await f.evaluate(() => document.documentElement.getAttribute('data-theme-mode')), to, '설정 창도 함께');
            assert.deepEqual(await f.evaluate(() => [document.activeElement.dataset.mode, document.querySelectorAll('.theme-card.active').length, document.querySelector('.theme-card.active').dataset.mode]), [to, 1, to], '고른 카드 · 초점');
            const cur = await p.evaluate(() => getComputedStyle(document.querySelector('.settings-frame-close')).cursor);
            assert.match(cur, /url\(|image-set/, '커서: ' + cur.slice(0, 40));
            cursors[to] = cursors[to] || cur; assert.equal(cursors[to], cur, '같은 테마는 같은 커서');
            assert.equal(new Set(Object.values(cursors)).size, Object.keys(cursors).length, '테마마다 다른 커서');
            await p.evaluate(() => closeSettingsPanel());
            const tabs = await p.evaluate(() => [...document.querySelectorAll('.display-tab-btn, .disp-tab-btn')].filter(b => b.offsetParent).map(b => b.textContent.trim()));
            assert.ok(tabs.length >= 3, '표시 창 탭');
            for (const t of tabs) {
                for (const q of [p, fresh]) await q.evaluate(t => [...document.querySelectorAll('.display-tab-btn, .disp-tab-btn')].find(b => b.offsetParent && b.textContent.trim() === t).click(), t);
                await p.waitForTimeout(350);
                for (let i = 0; i < 30 && await sizes(p) !== await sizes(fresh); i++) await p.waitForTimeout(100); // 바쁜 컴퓨터에서는 그림이 늦게 그려진다
                assert.equal(await sizes(p), await sizes(fresh), `${from}→${to} · ${t} 탭의 크기가 새로 연 화면과 같다`);
            }
            await p.context().close(); await fresh.context().close();
        }));
        console.log('PASS: 바꾼 화면이 새로 연 화면과 같음 · 숨은 탭 · 커서 · 카드');
        // 2) 연달아 누르면 마지막에 고른 테마로
        await Promise.all(['/main.html', '/index.html'].map(async page => {
            const p = await open('light', page), f = await settings(p);
            for (const m of ['tno', 'dark', 'tno', 'light', 'dark']) { await card(f, m); await p.waitForTimeout(90); }
            await done(p, 'dark'); await p.waitForTimeout(200);
            assert.deepEqual(await f.evaluate(() => [document.documentElement.getAttribute('data-theme-mode'), localStorage.getItem('hemiThemeMode'), document.querySelector('.theme-card.active').dataset.mode]), ['dark', 'dark', 'dark']);
            await p.context().close();
        }));
        console.log('PASS: 연달아 누르기');
        // 빛줄기는 화면 끝에 머물지 않는다 — 끝나기 직전에는 화면 밖에 있고 다 옅어져 있다
        await Promise.all([['light', 'tno'], ['tno', 'light']].map(async ([from, to]) => {
            const p = await open(from, '/index.html'), f = await settings(p);
            const cdp = await p.context().newCDPSession(p); await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.02 });
            await card(f, to); await p.waitForFunction(() => document.getAnimations({ subtree: true }).some(a => /beam/.test(a.effect.pseudoElement || '')));
            const end = await p.evaluate(() => {
                document.getAnimations({ subtree: true }).filter(a => (a.effect.pseudoElement || '').startsWith('::view-transition')).forEach(a => { a.pause(); a.currentTime = a.effect.getComputedTiming().endTime - 1; });
                const cs = getComputedStyle(document.documentElement, '::view-transition-group(hemi-theme-beam)');
                return { y: new DOMMatrix(cs.transform).m42, h: parseFloat(cs.height), opacity: +cs.opacity, vh: innerHeight };
            });
            assert.ok(end.opacity === 0 && (to === 'tno' ? end.y >= end.vh : end.y + end.h <= 0), `${from}→${to} 끝: ${JSON.stringify(end)}`);
            await p.context().close();
        }));
        console.log('PASS: 빛줄기가 화면 밖으로 나가며 끝남');
        // 3) 동작 줄이기 — 연출 없이 바로
        const p = await open('light', '/index.html', { reducedMotion: 'reduce' }); await kinds(p);
        const f = await settings(p); await card(f, 'tno'); await done(p, 'tno');
        assert.deepEqual(await p.evaluate(() => window.__kinds), []);
        console.log('PASS: 동작 줄이기');
        assert.deepEqual(errors, []);
        console.log('theme-show: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
