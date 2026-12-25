// 메인 화면의 눈 (js/snow.js) — 12월 24일 ~ 1월 1일에만, 설정에서 끄고 켜면 바로, 동작 줄이기에서는 처음부터 꺼짐
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/snow.browser.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';

(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    const open = async (day, { theme = 'tno', page = '/index.html', ...opts } = {}) => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
        await ctx.route('https://fonts.g*/**', r => r.abort());
        const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
        // 날짜만 옮긴다 (시계는 그대로 흐른다)
        await p.addInitScript(([t, theme]) => {
            const Real = Date, shift = new Real(t).getTime() - Real.now();
            window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift); } static now() { return Real.now() + shift; } };
            if (!localStorage.getItem('hemiThemeMode')) localStorage.setItem('hemiThemeMode', theme);
        }, [day, theme]);
        await p.goto(base + page);
        if (page === '/index.html') await p.waitForFunction(() => window.HemiSnow);
        return p;
    };
    const on = p => p.evaluate(() => { const n = document.querySelectorAll('.hemi-drift').length; if (HemiSnow.on !== (n === 2)) throw new Error('창 위의 눈 ' + n); return HemiSnow.on; });
    // 창 위의 눈에 실제로 그려진 점의 수
    const ink = p => p.evaluate(() => { const c = document.querySelector('.hemi-drift'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++; return n; });

    const days = async () => {
        for (const [day, want] of [['2026-12-23T23:00:00', false], ['2026-12-24T00:10:00', true], ['2027-01-01T23:00:00', true], ['2027-01-02T00:10:00', false], ['2030-12-25T12:00:00', true]]) {
            const p = await open(day); assert.equal(await on(p), want, `${day} 눈`); await p.context().close();
        }
    };
    const themes = theme => async () => {
        const p = await open('2026-12-25T12:00:00', { theme }); await p.waitForTimeout(900);
        assert.ok(await ink(p) > 1500, `${theme} 눈이 보임`);
        const sums = () => p.evaluate(() => [HemiSnow.seatSnow, HemiSnow.driftSnow[0] + HemiSnow.driftSnow[1]]);
        const before = await sums(); await p.waitForTimeout(8000); const after = await sums();
        assert.ok(after[0] > before[0], `${theme} 의석에 눈이 쌓임`); assert.ok(after[1] > before[1], `${theme} 창 위에 눈이 쌓임`);
        assert.ok(await p.evaluate(() => HemiSnow.hidden) > 0, `${theme} 글자 뒤의 의석은 비움`);
        assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.hemi-drift')).backgroundColor), 'rgba(0, 0, 0, 0)');
        // 화면이 바뀔 때마다 그린다 (느린 컴퓨터에서는 고른 30장) — 30장으로 묶으면 눈이 끊겨 내려온다
        const pace = await p.evaluate(() => new Promise(res => {
            const cv = document.getElementById('hemiBg'), g = cv.getContext('2d'), clear = g.clearRect; let drawn = 0, ticks = 0, end = 0;
            g.clearRect = function (...a) { drawn++; return clear.apply(this, a); };
            const tick = t => { end = end || t + 1500; ticks++; if (t < end) requestAnimationFrame(tick); else { delete g.clearRect; res({ share: drawn / ticks, slow: HemiBackground.slow }); } }; requestAnimationFrame(tick);
        }));
        assert.ok(pace.slow || pace.share > 0.9, `${theme} 눈이 매 장면 움직임 ${JSON.stringify(pace)}`);
        // 창 옆면을 타고 흘러내리고(창 밖 5px, 모서리 아래 9px), 앞면 가운데는 글자까지 내려오지 않는다
        const flow = await p.evaluate(() => [...document.querySelectorAll('.hemi-drift')].map(c => { const k = c.width / c.offsetWidth, g = c.getContext('2d'), has = (x, y, w = 1) => g.getImageData(Math.round(x * k), Math.round(y * k), Math.max(1, Math.round(w * k)), 1).data.some((v, i) => i % 4 === 3 && v > 20); return [has(4, 36 + 9, 4), has(c.offsetWidth - 8, 36 + 9, 4), has(50, 36 + 14, c.offsetWidth - 100)]; }));
        assert.deepEqual(flow, [[true, true, false], [true, true, false]], `${theme} 옆으로 흘러내림`);
        // 메뉴를 가리지 않는다
        assert.ok(await p.evaluate(() => { const b = document.querySelector('.home-menu').getBoundingClientRect(); return document.elementFromPoint(b.x + b.width / 2, b.y + 2).closest('.home-menu'); }), '눈이 누르는 것을 막지 않음');
        // 창 위쪽 모서리에 붙어 있고, 소식을 접고 펴거나 창 크기가 바뀌어도 따라간다
        const stuck = () => p.evaluate(() => ['.home-news', '.home-menu'].every((q, i) => { const a = document.querySelector(q).getBoundingClientRect(), b = document.querySelectorAll('.hemi-drift')[i].getBoundingClientRect(); return b.top < a.top && b.bottom > a.top && b.bottom < a.top + 40 && Math.abs(b.left + 9 - a.left) < 1 && Math.abs(b.width - 18 - a.width) < 1; }));
        assert.ok(await stuck()); await p.click('#homeNewsHead'); await p.waitForTimeout(400); assert.ok(await stuck(), '소식을 접은 뒤');
        await p.setViewportSize({ width: 900, height: 600 }); await p.waitForTimeout(600);
        assert.ok(await stuck(), '창 크기를 따라감'); await p.setViewportSize({ width: 600, height: 800 }); await p.waitForTimeout(600); assert.ok(await stuck(), '좁은 화면');
        await p.context().close();
    };
    // 마우스로 쓸면 털리고, 가만두면 다시 쌓인다. 빠르게 지나가도 그 사이가 다 털린다
    const sweep = async () => {
        const p = await open('2026-12-25T12:00:00', { theme: 'light' }); await p.waitForTimeout(700);
        const get = () => p.evaluate(() => [HemiSnow.seatSnow, HemiSnow.driftSnow[1]]), a = await get(), m = await p.evaluate(() => { const b = document.querySelector('.home-menu').getBoundingClientRect(); return [b.left, b.right, b.top]; });
        await p.mouse.move(m[0] + 10, m[2] - 5); await p.mouse.move(m[1] - 10, m[2] - 5, { steps: 4 }); await p.waitForTimeout(300); const b = await get(); assert.ok(b[1] < a[1] * 0.25, `창 위의 눈 ${a[1]} → ${b[1]}`);
        await p.mouse.move(20, 200); for (let y = 200; y < 700; y += 40) await p.mouse.move(y % 80 ? 500 : 20, y, { steps: 3 }); await p.waitForTimeout(300); const c = await get(); assert.ok(c[0] < b[0] * 0.8, `의석의 눈 ${b[0]} → ${c[0]}`);
        await p.mouse.move(640, 60); await p.waitForTimeout(200);
        // 눈송이가 내려앉은 장면에만 높아진다 (저절로 차오르지 않는다)
        const free = await p.evaluate(() => new Promise(res => { let s = HemiSnow.seatSnow + HemiSnow.driftSnow.reduce((x, y) => x + y), n = HemiSnow.landed, bad = 0, first = n; const end = performance.now() + 20000, tick = () => { const s2 = HemiSnow.seatSnow + HemiSnow.driftSnow.reduce((x, y) => x + y), n2 = HemiSnow.landed; if (s2 > s + 1e-6 && n2 === n) bad++; s = s2; n = n2; performance.now() < end ? requestAnimationFrame(tick) : res([bad, n - first]); }; tick(); }));
        assert.equal(free[0], 0); assert.ok(free[1] > 20, `앉은 눈송이 ${free[1]}`); const d = await get(); assert.ok(d[1] > a[1] * 0.25 && d[1] > b[1] * 1.5, `창 위에 다시 쌓임 ${b[1]} → ${d[1]} / ${a[1]}`); assert.ok(d[0] > c[0] * 1.05, `의석에 다시 쌓임 ${c[0]} → ${d[0]}`);
        // 창이 떠 있을 때는 뒤의 눈을 건드리지 않는다
        await p.evaluate(() => openSaveSelectModal()); await p.waitForTimeout(400); const e = await get(); await p.mouse.move(m[0] + 10, m[2] - 5); await p.mouse.move(m[1] - 10, m[2] - 5, { steps: 6 }); await p.waitForTimeout(200); assert.ok((await get())[1] >= e[1]);
        await p.context().close();
    };
    const toggle = async () => {
        const p = await open('2026-12-25T12:00:00');
        await p.evaluate(() => openSettingsPanel('play'));
        await p.waitForFunction(() => { const f = document.querySelector('.settings-frame'); return f && f.contentDocument.readyState === 'complete' && f.contentDocument.getElementById('snowSwitch'); });
        const f = p.frames().find(f => /settings\.html/.test(f.url())), sw = () => f.evaluate(() => document.getElementById('snowSwitch').getAttribute('aria-checked'));
        assert.equal(await sw(), 'true');
        await f.evaluate(() => document.getElementById('snowSwitch').click()); assert.equal(await sw(), 'false');
        await p.waitForFunction(() => !document.querySelector('.hemi-drift') && !HemiSnow.on);
        await f.evaluate(() => document.getElementById('snowSwitch').click());
        await p.waitForFunction(() => document.querySelector('.hemi-drift') && HemiSnow.on);
        await f.evaluate(() => document.getElementById('snowSwitch').click());
        await p.reload(); await p.waitForFunction(() => window.HemiSnow); assert.equal(await on(p), false, '끈 것이 남음');
        await p.context().close();
    };
    const calm = async () => {
        const p = await open('2026-12-25T12:00:00', { reducedMotion: 'reduce' });
        assert.equal(await on(p), false, '동작 줄이기');
        await p.evaluate(() => { setSnow(true); HemiSnow.refresh(); }); assert.equal(await on(p), true, '직접 켜면 내림');
        await p.context().close();
    };
    const game = async () => {
        const p = await open('2026-12-25T12:00:00', { page: '/main.html' });
        assert.equal(await p.evaluate(() => !!document.querySelector('script[src*="snow.js"]')), false, '게임 화면에는 없음');
        await p.context().close();
    };
    // 소식 접고 펴기 — 접은 것이 다음에도 남고, 접힌 링크에는 Tab이 가지 않는다
    const news = async () => {
        const p = await open('2026-07-01T12:00:00'), h = () => p.evaluate(() => document.querySelector('.home-news').offsetHeight), full = await h();
        assert.equal(await p.getAttribute('#homeNewsHead', 'aria-expanded'), 'true');
        await p.click('#homeNewsHead'); await p.waitForTimeout(400); const shut = await h(); assert.ok(shut < 60 && full > 120, `${full} → ${shut}`);
        assert.equal(await p.getAttribute('#homeNewsHead', 'aria-expanded'), 'false'); await p.waitForFunction(() => getComputedStyle(document.getElementById('homeTrailerLink')).visibility === 'hidden', null, { timeout: 5000 });
        await p.reload(); await p.waitForTimeout(400); assert.equal(await h(), shut); await p.click('#homeNewsHead'); await p.waitForFunction(n => document.querySelector('.home-news').offsetHeight === n, full, { timeout: 5000 }); assert.ok(await p.isVisible('#homeTrailerLink'));
        await p.context().close();
    };
    await Promise.all([news(), days(), themes('tno')(), themes('light')(), themes('dark')(), sweep(), toggle(), calm(), game()]);
    assert.deepEqual(errors, []);
    await browser.close();
    console.log('눈 통과');
})().catch(e => { console.error(e); process.exit(1); });
