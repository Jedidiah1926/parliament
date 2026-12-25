// 앱(file://)에서도 새 메이커가 돌아가는지 — 게임이 화면 안에 뜨고, 편지로 값이 오가고, 격리된 스크립트(Lua · Python)가 읽힌다
//   HOME=$(mktemp -d) xvfb-run -a node tests/studio.electron.cjs
const { _electron } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), root = path.join(__dirname, '..');
(async () => {
    const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [root, '--no-sandbox', '--disable-gpu'], env: { ...process.env } }), p = await app.firstWindow(), errors = [];
    p.on('pageerror', e => { if (!/sandboxed/.test(e.message)) errors.push(e.message); }); await p.waitForLoadState(); await p.evaluate(() => { localStorage.setItem('hemicycleDevMode', '22zsze7nlqm'); localStorage.setItem('hemiStudioMode', 'full'); location.href = 'studio.html?new=1'; });
    await p.waitForURL(/studio\.html/); await p.waitForFunction(() => window.HemiStudio && HemiStudio.live.ready, null, { timeout: 60000 }); assert.match(p.url(), /^file:/);
    await p.evaluate(() => { const d = JSON.parse(JSON.stringify(HemiStudio.data)); d.variables = { b: 0, c: 0 }; d.scripts = [{ id: 'l', name: 'L', lang: 'lua', code: 'function on_month()\n  game.add_var("b", 1)\nend' }, { id: 'p', name: 'P', lang: 'python', code: 'def on_month():\n    game.add_var("c", 1)' }]; HemiStudio.load(d); });
    await p.waitForFunction(() => HemiStudio.live.ready && ['l', 'p'].every(k => (((HemiStudio.live.state || {}).scripts || {})[k] || {}).state === 'ready'), null, { timeout: 60000 }); await p.locator('[data-a="step"][data-v="month"]').click(); await p.waitForFunction(() => HemiStudio.live.state.vars.b === 1 && HemiStudio.live.state.vars.c === 1, null, { timeout: 20000 });
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); assert.deepEqual(errors, []); await app.close(); console.log('앱에서 새 메이커 통과');
})().catch(e => { console.error(e); process.exit(1); });
