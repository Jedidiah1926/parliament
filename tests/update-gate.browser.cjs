// 필수 업데이트 창(electron/preload.js)이 테마의 색 · 글꼴 · 모서리를 따르는지 — 화면마다, 받는 중 · 오류 · 직접 받기
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const preload = fs.readFileSync(path.join(__dirname, '../electron/preload.js'), 'utf8'), shot = process.env.SHOT;
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    await Promise.all(['tno', 'light', 'dark'].map(async mode => {
        const c = await b.newContext({ viewport: { width: 1000, height: 640 }, deviceScaleFactor: shot ? 2 : 1 }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
        await c.addInitScript(m => localStorage.setItem('hemiThemeMode', m), mode);
        await c.addInitScript(`(() => { const on = {}; window.__sent = []; window.__st = { block: true, status: 'downloading', percent: 23, version: '1.7.8-obt.4', latest: '1.7.8-obt.5' };
            window.__update = s => on['update:status'](null, Object.assign(window.__st, s));
            const require = () => ({ contextBridge: { exposeInMainWorld() {} }, ipcRenderer: { sendSync: () => null, on: (k, f) => { on[k] = f; }, invoke: async k => { window.__sent.push(k); return k === 'update:get' ? window.__st : null; } } });
            ${preload} })();`);
        for (const page of ['settings.html', 'index.html', 'roadmap.html', 'scenario.html']) {
            await p.goto(`${base}/${page}`); const box = p.locator('#hemiUpdateGate .hug-box'); await box.waitFor(); await p.waitForTimeout(300);
            const look = () => box.evaluate(e => { const s = getComputedStyle(e), v = n => { const d = document.createElement('i'); d.style.color = `var(${n})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; }, fill = e.querySelector('[data-g="fill"]'); return { bg: s.backgroundColor, line: s.borderTopColor, radius: parseFloat(s.borderRadius), font: s.fontFamily, fill: getComputedStyle(fill).backgroundColor, part: Math.round(fill.offsetWidth / fill.parentElement.clientWidth * 100), neon: v('--tno-neon'), surface: v('--m-surface'), accent: v('--m-accent') }; });
            const l = await look(); assert.equal(l.part, 23, page);
            if (mode === 'tno') { assert.equal(l.radius, 0, page); assert.equal(l.line, l.neon, page); assert.equal(l.fill, l.neon, page); assert.match(l.font, /NeoDunggeunmo/); }
            else { assert.ok(l.radius > 0, page); assert.equal(l.bg, l.surface, page); assert.equal(l.fill, l.accent, page); assert.doesNotMatch(l.font, /NeoDunggeunmo/); }
        }
        await p.goto(base + '/settings.html'); await p.locator('#hemiUpdateGate').waitFor(); if (shot) await p.screenshot({ path: `${shot}-${mode}-1.png` });
        await p.evaluate(() => __update({ status: 'error', error: 'net' })); assert.equal(await p.locator('.hug-bar').isVisible(), false); assert.equal(await p.locator('.hug-btns button').count(), 3); if (shot) await p.screenshot({ path: `${shot}-${mode}-2.png` });
        await p.locator('.hug-btns button.on').click(); assert.ok((await p.evaluate(() => __sent)).includes('update:check'));
        await p.evaluate(() => __update({ block: false })); assert.equal(await p.locator('#hemiUpdateGate').count(), 0); assert.deepEqual(errs, []);
    }));
    await b.close(); console.log('업데이트 창 통과');
})().catch(e => { console.error(e); process.exit(1); });
