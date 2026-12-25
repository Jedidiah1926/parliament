// 실제 앱에서 메이커 제작물이 폴더로 저장되는지 — 앱 안에 있던 것을 옮기고, 고치면 파일이 바뀌고, 바깥에서 고치고 돌아오면 다시 읽는다
//   HOME=$(mktemp -d) xvfb-run -a node tests/projects.electron.cjs
const { _electron } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
const until = async (f, what) => { for (let i = 0; i < 100; i++) { try { if (f()) return; } catch (e) { /* 아직 */ } await new Promise(r => setTimeout(r, 100)); } throw new Error('기다렸지만 안 됨: ' + what); };
(async () => {
    const app = await _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [root, '--no-sandbox', '--disable-gpu'], env: { ...process.env } }), p = await app.firstWindow(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); await p.waitForLoadState();
    const base = path.join(await p.evaluate(() => hemicycleDesktop.saves.dir()), '메이커'), camp = path.join(base, '시나리오'), chal = path.join(base, '챌린지'), json = f => JSON.parse(fs.readFileSync(f, 'utf8')), go = async (url, sel) => { await p.evaluate(u => { location.href = u; }, url); await p.waitForURL(u => u.href.includes(url)); await p.waitForSelector(sel, { state: 'attached' }); };
    // 예전 버전이 앱 안(IndexedDB)에 둔 제작물
    await p.evaluate(async () => {
        const png = document.createElement('canvas').toDataURL('image/png'), put = (db, it) => new Promise((res, rej) => { const r = indexedDB.open(db, 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' }); r.onsuccess = () => { const t = r.result.transaction('items', 'readwrite'); t.objectStore('items').put(it); t.oncomplete = () => { r.result.close(); res(); }; t.onerror = rej; }; });
        await put('hemicycleCampaigns', { id: 'c1', title: '옛 시나리오', updatedAt: 1.7e12, data: { format: 'hemicycle-campaign@1', id: 'c1', title: '옛 시나리오', description: '설명글', starts: [{ id: 's1', name: '시작', kind: 'preset', preset: 'builtin:tutorial' }], variables: {}, events: [], decisions: [], focus: [], crises: [{ id: 'k', title: '위기', image: png, meters: [], missions: [], outcomes: [], events: [], decisions: [] }], endings: [], articles: [], scripts: [{ id: 'a', name: '매달', lang: 'lua', code: 'x = 1' }] } });
        await put('hemicycleScenarios', { id: 'x1', title: '옛 챌린지', updatedAt: 1.6e12, data: { format: 'hemicycle-challenge@1', id: 'x1', title: '옛 챌린지', start: { kind: 'preset', preset: 'builtin:tutorial' }, variables: {}, events: [], decisions: [], goals: [], failures: [] } });
    });
    await go('maker.html', '.maker-project'); await p.waitForFunction(() => document.querySelectorAll('.maker-project').length === 2);
    assert.deepEqual([fs.readdirSync(camp), fs.readdirSync(chal)], [['옛 시나리오'], ['옛 챌린지']]); assert.deepEqual(fs.readdirSync(path.join(camp, '옛 시나리오')).sort(), ['assets', 'scenario.json', 'scripts']); assert.equal(await p.locator('#makerFolder').isVisible(), true); assert.match(await p.locator('.maker-project').first().innerText(), /설명글/);
    // 시나리오 메이커 — 고치면 파일에, 그림과 스크립트는 그대로
    await go('scenario.html?item=c1', '#cpLibrary option'); await p.waitForFunction(() => window.HemiCampaignEditor && HemiCampaignEditor.data.id === 'c1'); assert.equal(await p.evaluate(() => HemiCampaignEditor.data.scripts[0].code), 'x = 1');
    const title = p.locator('input').filter({ visible: true }); await title.evaluateAll(l => { const e = l.find(x => x.value === '옛 시나리오'); e.value = '새 시나리오'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    await until(() => json(path.join(camp, '새 시나리오/scenario.json')).title === '새 시나리오', '제목 저장'); assert.deepEqual(fs.readdirSync(camp), ['새 시나리오']); assert.ok(fs.existsSync(path.join(camp, '새 시나리오/scripts/매달.lua')));
    // 다른 편집기에서 고치고 돌아오면 다시 읽는다
    await p.waitForTimeout(400); fs.writeFileSync(path.join(camp, '새 시나리오/scripts/매달.lua'), 'x = 2'); await p.evaluate(() => { window.__old = 1; window.dispatchEvent(new Event('focus')); });
    await p.waitForFunction(() => !window.__old && window.HemiCampaignEditor && HemiCampaignEditor.data.scripts && HemiCampaignEditor.data.scripts[0].code === 'x = 2');
    // 챌린지 메이커 — 새로 만들어도 폴더 하나
    await go('challenge.html?new=1', '#scnLibrary option'); await until(() => fs.readdirSync(chal).length === 2, '새 챌린지'); const made = fs.readdirSync(chal).find(f => f !== '옛 챌린지'); assert.equal(json(path.join(chal, made, 'challenge.json')).format, 'hemicycle-challenge@1');
    // 시작하기 목록 — 지우면 폴더도 사라지고 되살아나지 않는다
    await go('index.html', '#saveSelectList'); await p.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('stories'); return HemiStoryLibrary.render(); }); assert.equal(await p.locator('.story-library-card').count(), 3);
    await p.evaluate(() => HemiStoryLibrary.remove('campaign', 'c1')); assert.deepEqual(fs.readdirSync(camp), []); await go('maker.html', '.maker-project'); await p.waitForFunction(() => document.querySelectorAll('.maker-project').length === 2);
    assert.deepEqual(errors, []); await app.close(); console.log('제작물 폴더(앱) 통과');
})().catch(e => { console.error(e); process.exit(1); });
