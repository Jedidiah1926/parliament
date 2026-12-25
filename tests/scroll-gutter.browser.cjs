// 접고 펼치는 목록 — 스크롤바가 생겨도 줄 폭이 변하지 않는지 (튜토리얼 창 · 게임 안 목차 · 사이드바 · 설정 분류)
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/scroll-gutter.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    // Playwright는 스크롤바를 숨기므로 켜고 띄운다
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, ignoreDefaultArgs: ['--hide-scrollbars'] });
    const errors = [];
    try {
        await Promise.all(['light', 'tno'].map(async theme => {
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
            await ctx.route('https://fonts.g*/**', r => r.abort());
            const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
            await p.goto(base + '/index.html');
            await p.evaluate(t => localStorage.setItem('hemiThemeMode', t), theme); await p.reload();
            // 목록의 줄 폭과 스크롤 여부
            const row = (f, sel, list) => f.evaluate(([sel, list]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetWidth), l = e.closest(list), r = e.getBoundingClientRect(); return { x: `${r.left},${r.right}`, scroll: l.scrollHeight > l.clientHeight }; }, [sel, list]);
            const same = (rows, name) => { assert.deepEqual(new Set(rows.map(r => r.scroll)).size, 2, `${theme} ${name}: 스크롤이 있을 때와 없을 때를 모두 봐야 한다`); assert.equal(new Set(rows.map(r => r.x)).size, 1, `${theme} ${name}: ${JSON.stringify(rows)}`); };

            await p.evaluate(() => openTutorialModal());
            let rows = [await row(p, '#tutDetailList .tut-folder-head', '.save-select-list')];
            const tops = () => p.evaluate(() => [...document.querySelectorAll('#tutDetailList .tut-folder-head')].map(h => Math.round(h.getBoundingClientRect().top)));
            const closed = await tops();
            await p.click('#tutDetailList [data-folder="election"]');
            assert.ok(await p.evaluate(() => document.querySelector('#tutDetailList .tut-folder:last-child .tut-folder-head').getAnimations().length > 0), '폴더 줄이 미끄러진다');
            await p.waitForTimeout(350); rows.push(await row(p, '#tutDetailList .tut-folder-head', '.save-select-list'));
            await p.click('#tutDetailList [data-folder="election"]'); await p.waitForTimeout(350);
            await p.waitForFunction(() => document.getElementById('tutDetailList').getAnimations({ subtree: true }).every(a => a.playState !== 'running' && a.playState !== 'paused')); // 바쁜 컴퓨터에서는 더 걸린다
            assert.deepEqual(await tops(), closed, '접으면 제자리로');
            same(rows, '튜토리얼 창');

            await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); });
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(600);
            await p.evaluate(() => { if (!HemiTutorial.isActive()) HemiTutorial.start(); HemiTutorial.showMenu(); });
            await p.click('.tut-menu .tut-tab[data-tab="detail"]');
            const box = () => p.evaluate(() => { const r = document.querySelector('.tut-menu').parentElement.getBoundingClientRect(); return [r.top, r.height].map(Math.round).join(); });
            const boxes = []; rows = [];
            for (const k of ['country', 'country', 'election', 'election']) { await p.click(`.tut-menu [data-folder="${k}"]`); await p.waitForTimeout(350); rows.push(await row(p, '.tut-menu .tut-folder-head', '.tut-menu')); boxes.push(await box()); }
            same(rows, '게임 안 목차'); assert.equal(new Set(boxes).size, 1, '목차 창 크기는 그대로: ' + boxes.join(' / '));
            await p.evaluate(() => HemiTutorial.stop());

            const fold = async (f, name) => {
                const head = '.mn-groups .mn-group-head, #sideNav .mn-group-head'; await f.waitForFunction(h => [...document.querySelectorAll(h)].some(x => x.offsetWidth), head); // 바쁜 컴퓨터에서는 메뉴가 늦게 돌아온다
                const out = [await row(f, head, '.mn-groups')];
                await f.evaluate(() => document.querySelectorAll('.mn-group:not(.closed) .mn-group-head').forEach(h => { if (h.offsetWidth) h.click(); })); await p.waitForTimeout(500);
                out.push(await row(f, head, '.mn-groups')); same(out, name);
            };
            await fold(p, '사이드바');
            await p.setViewportSize({ width: 1280, height: 440 }); await p.evaluate(() => openSettingsPanel('theme')); await p.waitForTimeout(900);
            await fold(p.frames().find(f => /settings\.html/.test(f.url())), '설정 분류');
            await ctx.close();
        }));
        assert.deepEqual(errors, []);
        console.log('scroll-gutter: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
