// 지역구 성향 편집 · 바뀐 직후 저장 · 페이지 열기 — stages.cjs가 재지 않는 것 (docs/perf/LATENCY_1.7.md 4장)
//   node tests/perf/edits.cjs --stages "S0=8200,S6=8201,S7=8202" [--loads 12] [--out file.json]
// 여러 버전을 번갈아 잰다. 성향 편집: 지역구를 고른 뒤 정당 비율 칸을 바꾸고 다음 프레임까지. 조각 · 메모리는 가비지 정리 뒤 값.
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path');
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const stages = (arg('--stages') || '').split(',').filter(Boolean).map(s => { const [label, port] = s.split('='); return { label, base: `http://127.0.0.1:${port}` }; });
const PRESETS = (arg('--only') ?? 'builtin:korea2024,builtin:japan').split(',').filter(Boolean), LOADS = +(arg('--loads') || 12), EDITS = 20;
const mid = xs => { const s = xs.slice().sort((a, b) => a - b); return +s[Math.floor(s.length / 2)].toFixed(1); };

async function edits(browser, base, preset) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
    const page = await ctx.newPage(); page.setDefaultTimeout(60000);
    await page.goto(base + '/main.html', { waitUntil: 'load' }); await page.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
    await page.evaluate(id => startFromPresetOnBoot(id), preset); await page.waitForFunction(() => parties.length > 2 && !!activeSlotId); await page.waitForTimeout(2000);
    const r = {};
    r.saveAfterChange = mid(await page.evaluate(async () => {
        const frame = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0))), xs = [];
        for (let i = 0; i < 4; i++) { const inp = document.getElementById('nationNameInput'); inp.value += '·'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(res => setTimeout(res, 1200)); const t = performance.now(); saveActiveNow(true); await frame(); xs.push(performance.now() - t); }
        return xs;
    }));
    await page.evaluate(() => { switchMainTab('election'); elecSwitchSub('tendency'); const ch = chamberList().find(c => districtSvgMapFor(c)); tendencySetSvgChamber(ch); window.__keys = districtSvgMapFor(ch).shapes.map(s => s.key).filter(k => (districtSeatCounts[k]?.[ch] || 0) > 0); });
    await page.waitForTimeout(1500);
    const cdp = await ctx.newCDPSession(page);
    const mem = async () => { for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(200); } const c = await cdp.send('Memory.getDOMCounters'), h = await cdp.send('Runtime.getHeapUsage'); return { nodes: c.nodes, heapMB: Math.round(h.usedSize / 1048576) }; };
    r.before = await mem();
    const xs = await page.evaluate(async n => {
        const frame = () => new Promise(res => requestAnimationFrame(() => setTimeout(res, 0))), out = [];
        for (let i = 0; i < n; i++) {
            tendencySvgSelectDistrict(__keys[i % __keys.length]); await frame(); await new Promise(res => setTimeout(res, 150));
            const el = document.querySelectorAll('#tendencySvgDistrictPanel input[type=number]')[i % 2], t = performance.now();
            el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); el.focus(); el.value = String(20 + i); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await frame();
            out.push(performance.now() - t); el.blur(); await new Promise(res => setTimeout(res, 350));
        }
        return out;
    }, EDITS);
    r.edit = mid(xs); r.editMax = +Math.max(...xs).toFixed(1); r.after = await mem();
    await ctx.close(); return r;
}
async function loads(browser) {
    const out = {};
    for (const theme of ['light', 'tno']) for (const url of ['main.html', 'index.html', 'scenario.html']) {
        const acc = Object.fromEntries(stages.map(s => [s.label, { fcp: [], load: [] }])), key = `${theme} ${url}`;
        const pages = []; for (const s of stages) { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await ctx.route('https://fonts.googleapis.com/**', r => r.abort()); await ctx.addInitScript(t => { for (const k of ['hemiThemeMode', 'dnoThemeMode']) localStorage.setItem(k, t); }, theme); pages.push([s, ctx, await ctx.newPage()]); }
        for (let i = 0; i <= LOADS; i++) for (const [s, , p] of pages) {
            await p.goto(`${s.base}/${url}`, { waitUntil: 'load' }); await p.waitForTimeout(120);
            const v = await p.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0, load: performance.getEntriesByType('navigation')[0].loadEventEnd, theme: document.documentElement.getAttribute('data-theme-family') }));
            if (i) { acc[s.label].fcp.push(v.fcp); acc[s.label].load.push(v.load); } acc[s.label].theme = v.theme;
        }
        out[key] = Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, { fcp: mid(v.fcp), load: mid(v.load), theme: v.theme }]));
        console.log(key.padEnd(22), JSON.stringify(out[key])); for (const [, c] of pages) await c.close();
    }
    return out;
}
(async () => {
    if (!stages.length) { console.error('--stages "S6=8201,S7=8202" 필요'); process.exit(1); }
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true }), out = { at: new Date().toISOString(), stages: stages.map(s => s.label), edits: {}, loads: {} };
    try {
        for (const p of PRESETS) { out.edits[p] = {}; for (const s of stages) { const r = out.edits[p][s.label] = await edits(browser, s.base, p); console.log(p, s.label, JSON.stringify(r)); } }
        if (LOADS) out.loads = await loads(browser);
    } finally { await browser.close(); }
    fs.writeFileSync(arg('--out') || path.join(__dirname, 'edits.json'), JSON.stringify(out, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
