// 메인 화면 — 이름 · 소식 접고 펴기 · 연말에도 눈이 내리지 않음 · 이름이 소식 창과 겹치지 않음
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/home.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), errors = [];
    const open = async (theme, lang, size) => {
        const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } }), p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
        await ctx.route('https://fonts.g*/**', r => r.abort());
        await p.addInitScript(([theme, lang]) => {
            const Real = Date, shift = new Real('2026-12-25T12:00:00').getTime() - Real.now();
            window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift); } static now() { return Real.now() + shift; } };
            localStorage.setItem('hemiThemeMode', theme); localStorage.setItem('hemiLang', lang);
        }, [theme, lang]);
        await p.goto(base + '/index.html'); await p.waitForFunction(() => window.HemiBackground); return p;
    };
    const names = { ko: '의회 시뮬레이터', en: 'Parliament Simulator' };
    await Promise.all([['tno', 'ko'], ['light', 'ko'], ['dark', 'en'], ['tno', 'en']].map(async ([theme, lang]) => {
        const p = await open(theme, lang, [1280, 720]);
        for (const size of [[1280, 720], [1920, 1080], [1000, 640], [700, 900]]) {
            await p.setViewportSize({ width: size[0], height: size[1] }); await p.waitForTimeout(200);
            const r = await p.evaluate(() => {
                const t = document.querySelector('.home-title'), g = document.createRange(); g.selectNodeContents(t); const a = g.getBoundingClientRect();
                const m = parseFloat(getComputedStyle(t).fontSize) * 0.08, hit = q => { const b = document.querySelector(q).getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom - m > b.top; };
                return { text: t.innerText.trim(), hit: ['.home-news', '.home-menu', '.home-stage'].filter(hit), out: a.right > innerWidth || a.left < 0, broken: Math.round(a.height / parseFloat(getComputedStyle(t).lineHeight)) > (t.innerText.includes('Parliament') ? 2 : 1) };
            });
            assert.deepEqual(r, { text: names[lang], hit: [], out: false, broken: false }, `${theme} ${lang} ${size}`);
        }
        assert.equal(await p.locator('.home-subtitle, .hemi-drift').count(), 0); assert.equal(await p.evaluate(() => 'HemiSnow' in window), false);
        await p.context().close();
    }));
    // 소식 접고 펴기 — 접은 것이 다음에도 남고, 접힌 링크에는 Tab이 가지 않는다
    const p = await open('tno', 'ko', [1280, 720]), h = () => p.evaluate(() => document.querySelector('.home-news').offsetHeight), full = await h();
    assert.equal(await p.getAttribute('#homeNewsHead', 'aria-expanded'), 'true');
    await p.click('#homeNewsHead'); await p.waitForFunction(() => document.querySelector('.home-news').offsetHeight < 60, null, { timeout: 5000 }); await p.waitForTimeout(400); const shut = await h(); assert.ok(full > 120, `${full} → ${shut}`);
    assert.equal(await p.getAttribute('#homeNewsHead', 'aria-expanded'), 'false'); await p.waitForFunction(() => getComputedStyle(document.getElementById('homeTrailerLink')).visibility === 'hidden', null, { timeout: 5000 });
    await p.reload(); await p.waitForTimeout(400); assert.equal(await h(), shut); await p.click('#homeNewsHead'); await p.waitForFunction(n => document.querySelector('.home-news').offsetHeight === n, full, { timeout: 5000 }); assert.ok(await p.isVisible('#homeTrailerLink'));
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('메인 화면 통과');
})().catch(e => { console.error(e); process.exit(1); });
