// 실제 앱에서 세이브가 폴더로 저장되는지 — 그림이 파일로 나오고, 탐색기에서 바꾼 그림이 다시 열면 보이고, 빈 미리보기 폴더가 생기지 않는다
//   HOME=$(mktemp -d) xvfb-run -a node tests/save-folder.electron.cjs
const { _electron } = require('playwright'), assert = require('node:assert/strict'), path = require('path'), fs = require('fs'), root = path.join(__dirname, '..');
const launch = () => _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [root, '--no-sandbox', '--disable-gpu'], env: { ...process.env } });
const ready = p => p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 });
(async () => {
    let app = await launch(), p = await app.firstWindow(); const errors = []; p.on('pageerror', e => errors.push(e.message)); await p.waitForLoadState();
    const dir = await p.evaluate(() => hemicycleDesktop.saves.dir()), d = path.join(dir, '한국 시험');
    await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:korea2000'); sessionStorage.setItem('hemiBootNewSaveName', '한국 시험'); location.href = 'main.html'; });
    await p.waitForURL(/main\.html/); await ready(p);
    await p.evaluate(() => { nationName = '시험국'; saveActiveNow(true); }); await p.waitForTimeout(1500);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['.hemicycle', '한국 시험'], '빈 미리보기 폴더가 없다');
    const img = fs.readdirSync(path.join(d, 'assets')); assert.ok(img.length > 10 && img.every(f => /\.(webp|png|jpg|svg)$/.test(f)), img.join());
    const main = fs.readFileSync(path.join(d, 'save.json'), 'utf8'); assert.ok(!main.includes('data:image/webp') && main.includes('hemi-asset:assets/'));
    const want = await p.evaluate(() => JSON.stringify(parties.map(x => [x.name, x.logoPhoto, x.leaderPhoto]))); await app.close();
    // 앱을 끄고 그림 하나를 바꿔 넣는다
    const face = img.find(f => /\.webp$/.test(f)), png = fs.readFileSync(path.join(root, 'icons', fs.readdirSync(path.join(root, 'icons')).find(f => /\.png$/.test(f))));
    app = await launch(); p = await app.firstWindow(); p.on('pageerror', e => errors.push(e.message)); await p.waitForLoadState();
    const open = async () => { await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('hemiParliamentSaveSlots')); sessionStorage.setItem('hemiBootLoadSlotId', s[0].id); location.href = 'main.html'; }); await p.waitForURL(/main\.html/); await ready(p); };
    await open(); assert.equal(await p.evaluate(() => JSON.stringify(parties.map(x => [x.name, x.logoPhoto, x.leaderPhoto]))), want, '다시 열어도 그대로');
    await p.evaluate(() => { location.href = 'index.html'; }); await p.waitForURL(/index\.html/); await p.waitForTimeout(500);
    fs.writeFileSync(path.join(d, 'assets', face), png); await p.reload(); await p.waitForTimeout(300); await open();
    assert.ok(await p.evaluate(b => JSON.stringify(getAppState()).includes(b), png.toString('base64').slice(0, 200)), '바꿔 넣은 그림이 게임에 보인다');
    // save.json만 불러오면 까닭을 알려 준다
    await p.evaluate(async t => { await loadJSONFromFile(new File([t], 'save.json')); }, main); await p.waitForFunction(() => /save\.json/.test(document.body.innerText));
    // 저장하자마자 앱을 꺼도 남는다 · 브라우저 저장소에는 사본이 없다
    await p.evaluate(() => { HemiUI.alert = async () => {}; document.querySelectorAll('.hemi-dialog-overlay').forEach(x => x.remove()); }); await p.evaluate(() => { const i = document.getElementById('nationNameInput'); i.value = '끄기 직전'; i.dispatchEvent(new Event('input', { bubbles: true })); saveActiveNow(true); });
    assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => /SaveSlots$/.test(k)).length), 0); await app.close(); assert.ok(fs.readFileSync(path.join(d, 'save.json'), 'utf8').includes('끄기 직전'));
    // 읽을 수 없게 된 세이브를 열면 — 빈 화면을 그 세이브에 저장해 버리지 않는다
    app = await launch(); p = await app.firstWindow(); p.on('pageerror', e => errors.push(e.message)); await p.waitForLoadState(); await p.evaluate(() => sessionStorage.setItem('hemiBootLoadSlotId', loadSaveSlotsForMenu()[0].id));
    const broken = '{"__hemiFiles":1,"config":{"nationName":"깨짐"},"campaign":{"data":"hemi-json:scenario/없음.json"}}'; fs.writeFileSync(path.join(d, 'save.json'), broken);
    await p.evaluate(() => { location.href = 'main.html'; }); await p.waitForURL(/main\.html/); await p.waitForFunction(() => typeof noOpenTab !== 'undefined' && noOpenTab);
    assert.equal(await p.evaluate(() => { const r = [activeSlotId, saveActiveNow(true)]; return JSON.stringify(r); }), '[null,false]'); await p.waitForTimeout(300); assert.equal(fs.readFileSync(path.join(d, 'save.json'), 'utf8'), broken);
    assert.deepEqual(errors, []); await app.close(); console.log('세이브 폴더(앱) 통과');
})().catch(e => { console.error(e); process.exit(1); });
