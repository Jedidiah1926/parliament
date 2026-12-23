// 조작부 — 브라우저 기본 모양이 남아 있지 않은지, 조작이 그대로 되는지 (css/controls.css)
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/controls.browser.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..');

(async () => {
    // 모든 화면이 같은 파일을 쓰고, accent-color(기본 모양)를 쓰는 곳이 없다
    for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html'))) assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /css\/controls\.css/, f);
    for (const d of ['css', 'js']) for (const f of fs.readdirSync(path.join(root, d)).filter(f => /\.(css|js)$/.test(f))) assert.doesNotMatch(fs.readFileSync(path.join(root, d, f), 'utf8'), /accent-color\s*:/, `${d}/${f}`);

    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    try {
        await Promise.all(['tno', 'light', 'dark'].map(async theme => {
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
            await ctx.route('https://fonts.g*/**', r => r.abort());
            const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
            await p.goto(base + '/index.html');
            await p.evaluate(t => { localStorage.setItem('hemiThemeMode', t); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); }, theme);
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(500);
            await p.evaluate(() => { try { HemiTutorial.stop(); } catch (e) { /* 꺼져 있음 */ } emergencyPowers.martialLaw.active = true; });
            const native = await p.evaluate(() => {
                const bad = new Set();
                Object.entries(SUBTABS_FOR_TEST()).forEach(([m, subs]) => subs.forEach(s => {
                    try { switchMainTab(m); switchSubTab(m, s); } catch (e) { return; }
                    document.querySelectorAll('input[type="range"], input[type="radio"], input[type="checkbox"], select:not([multiple]):not([size])').forEach(e => { if (getComputedStyle(e).appearance !== 'none') bad.add(`${m}/${s} ${e.type} ${e.id || e.className}`); });
                }));
                return [...bad];
                function SUBTABS_FOR_TEST() { return { setup: ['assembly', 'party', 'partypol', 'settings'], law: ['bill', 'vote', 'siege'], economy: ['ecoOverview', 'ecoMonetary', 'ecoFiscal'], vote: ['elecGeneral', 'elecSettings', 'elecCandidates'], cabinet: ['military', 'coup', 'royal'], nation: ['territory', 'people'] }; }
            });
            assert.deepEqual(native, [], theme);

            // 공성전 슬라이더 — 주황, 눌러서 값이 바뀌고 손잡이 왼쪽이 채워진다
            await p.evaluate(() => { switchMainTab('law'); switchSubTab('law', 'siege'); HemiSiege.setMode('break'); });
            const r = p.locator('#contentSiege [data-in="blockade"]'); await r.scrollIntoViewIfNeeded(); const b = await r.boundingBox();
            await p.mouse.click(b.x + b.width * .25, b.y + b.height / 2); assert.ok(Math.abs(+(await r.inputValue()) - 25) <= 4, await r.inputValue());
            await p.mouse.move(5, 5);
            const png = 'data:image/png;base64,' + (await r.screenshot()).toString('base64');
            const px = await p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const at = k => [...x.getImageData(Math.round(i.width * k), Math.round(i.height / 2), 1, 1).data].slice(0, 3); return [at(.1), at(.7)]; }, png);
            assert.ok(px[0][0] > px[0][2] + 80, `${theme} 채운 쪽은 주황 ${px[0]}`); assert.ok(Math.max(...px[1]) - Math.min(...px[1]) < 40, `${theme} 빈 쪽은 무채색 ${px[1]}`);

            // 숫자 칸 화살표를 누르면 1 오른다 · 고르기 칸 글자가 화살표와 겹치지 않는다
            await p.evaluate(() => { const d = document.createElement('div'); d.id = 'ctTest'; d.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999'; d.innerHTML = '<input type="number" value="5" style="width:90px;height:30px"><select style="width:auto"><option>가나다라마바사</option></select>'; document.body.appendChild(d); });
            const n = p.locator('#ctTest input'), nb = await n.boundingBox(); await n.hover();
            const pad = await n.evaluate(e => parseFloat(getComputedStyle(e).paddingRight) + parseFloat(getComputedStyle(e).borderRightWidth));
            await p.mouse.click(nb.x + nb.width - pad - 7, nb.y + nb.height / 2 - 4); assert.equal(await n.inputValue(), '6', theme + ' 위 화살표');
            await p.mouse.click(nb.x + nb.width - pad - 7, nb.y + nb.height / 2 + 4); assert.equal(await n.inputValue(), '5', theme + ' 아래 화살표');
            assert.equal(await p.locator('#ctTest select').evaluate(e => getComputedStyle(e).paddingRight), '22px');
            await ctx.close();
        }));
        assert.deepEqual(errors, []);
        console.log('controls: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
