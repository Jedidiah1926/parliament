// 설정 › 폰트 — 실제 데스크톱 앱에서: 폰트 파일 넣기(모드 폴더에 복사) · 창작마당처럼 폴더만 넣은 폰트 · PC 폰트 · 지우기 · 게임 화면에 바로 적용
// 실행: HOME=$(mktemp -d) xvfb-run -a node tests/font-settings.electron.cjs   (playwright와 node_modules/electron 필요)
const { _electron } = require('playwright');
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS || '';
const INTER = '/usr/share/fonts/opentype/inter/', SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf';
(async () => {
    const start = () => _electron.launch({ executablePath: path.join(root, 'node_modules/electron/dist/electron'), args: [root, '--no-sandbox', '--disable-gpu'], env: { ...process.env } });
    let app = await start(), win = await app.firstWindow(); const errs = [];
    const watch = w => w.on('pageerror', e => { if (!/net::/.test(e.message)) errs.push(e.message); });
    watch(win);
    await win.waitForLoadState('load');
    const mods = path.join(await app.evaluate(({ app }) => app.getPath('userData')), 'mods');
    // 파일 고르기 창 대신 정해 둔 파일을 돌려준다
    const pick = files => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: f }); }, files);
    const openFonts = async () => { await win.evaluate(() => openSettingsPanel('font')); await win.waitForFunction(() => { const f = document.querySelector('#settingsPanelLayer iframe'); return f.contentWindow.HemiFont && f.contentDocument.querySelector('#fontList .font-row'); }); return win.frames().find(f => /settings\.html/.test(f.url())); };
    let fr = await openFonts();
    // 보이는 폭으로 어떤 글꼴이 쓰였는지 견준다
    const width = (w, text, weight = 400) => w.evaluate(([t, wt]) => { const s = document.createElement('span'); s.textContent = t; s.style.cssText = `position:absolute;font-size:40px;font-weight:${wt};white-space:nowrap`; document.body.appendChild(s); const r = s.getBoundingClientRect().width; s.remove(); return r; }, [text, weight]);
    await fr.evaluate(() => { setThemeMode('dark'); pickFontFamily('modern'); });
    const base = await width(win, 'Hemicycle 123'), baseKo = await width(win, '국회의석'), baseIcon = await width(win, '⚙🔒');

    // 1) 파일 넣기 — 굵기 셋이 폰트 하나로
    await pick([INTER + 'Inter-Regular.otf', INTER + 'Inter-Bold.otf', INTER + 'Inter-Italic.otf', path.join(root, 'package.json')]);
    await fr.locator('#fontImportBtn').click();
    await fr.waitForFunction(() => HemiFont.get('modern'));
    const got = await fr.evaluate(() => HemiFont.get('modern'));
    assert.equal(got.title, 'Inter'); assert.deepEqual(got.faces.map(f => f.weight + f.style).sort(), ['400italic', '400normal', '700normal']);
    assert.ok(fs.existsSync(path.join(mods, 'font-Inter', 'Inter-Bold.otf'))); assert.equal(JSON.parse(fs.readFileSync(path.join(mods, 'font-Inter', 'hemicycle-item.json'))).type, 'font');
    await win.waitForTimeout(500);
    const inter = await width(win, 'Hemicycle 123');
    assert.ok(Math.abs(inter - base) > 1, `글자 폭이 그대로 ${base} → ${inter}`);
    assert.equal(await width(win, '국회의석'), baseKo, '없는 글자는 기본 폰트로'); assert.equal(await width(win, '⚙🔒'), baseIcon, '아이콘은 그대로');
    if (shots) await win.screenshot({ path: shots + '/font-dark.png' });
    console.log('PASS: 파일 넣기 · 굵기 묶기 · 뒤의 화면에 바로 적용 · 없는 글자와 아이콘은 그대로');

    // 2) 글자 크기
    await fr.evaluate(() => commitFontAdjust(120)); await win.waitForTimeout(400);
    assert.ok(Math.abs(await width(win, 'Hemicycle 123') / inter - 1.2) < 0.02); await fr.evaluate(() => commitFontAdjust(100));

    // 3) 네온은 따로
    assert.equal(await fr.evaluate(() => HemiFont.get('neon')), null);
    await fr.evaluate(() => { setThemeMode('tno'); }); await win.waitForTimeout(400);
    const neon = await width(win, 'Hemicycle 123');
    fs.mkdirSync(path.join(mods, 'my-serif')); fs.copyFileSync(SERIF, path.join(mods, 'my-serif', 'DejaVuSerif.ttf')); // 창작마당 아이템처럼 폴더만
    await win.evaluate(() => closeSettingsPanel()); await win.reload(); await win.waitForLoadState('load'); fr = await openFonts();
    assert.deepEqual(await fr.evaluate(() => HemiFont.list().map(f => f.title).sort()), ['DejaVu Serif', 'Inter']);
    await fr.evaluate(() => pickFontFamily('neon')); await fr.locator('.font-pick', { hasText: 'DejaVu Serif' }).click(); await win.waitForTimeout(600);
    assert.ok(Math.abs(await width(win, 'Hemicycle 123') - neon) > 1); assert.equal(await fr.evaluate(() => HemiFont.get('modern').title), 'Inter');
    if (shots) await win.screenshot({ path: shots + '/font-neon.png' });
    console.log('PASS: 글자 크기 · 네온 폰트 따로 · 폴더만 넣은 폰트');

    // 4) PC에 깔린 폰트
    await fr.locator('#fontSystemBtn').click(); await fr.waitForSelector('#fontSystemList .font-pick', { timeout: 15000 });
    await fr.locator('#fontSystemSearch').fill('Liberation Mono'); await fr.locator('#fontSystemList .font-pick').first().click(); await win.waitForTimeout(500);
    assert.equal(await fr.evaluate(() => HemiFont.get('neon').source), 'system');
    assert.ok(Math.abs(await width(win, 'iiii') - await width(win, 'MMMM')) < 1, '고정폭 폰트로 바뀜');
    if (shots) await win.screenshot({ path: shots + '/font-system.png' });
    console.log('PASS: PC 폰트 고르기');

    // 5) 게임 화면에서도 · 껐다 켜도 그대로
    await win.evaluate(() => { setThemeMode('dark'); location.href = 'main.html'; }); await win.waitForFunction(() => typeof startFromPresetOnBoot === 'function'); await win.waitForTimeout(1500);
    assert.equal(await win.evaluate(() => HemiFont.get('modern').title), 'Inter'); assert.ok(await win.evaluate(() => document.fonts.check("16px 'Hemicycle User Font'")));
    await app.close(); app = await start(); win = await app.firstWindow(); watch(win); await win.waitForLoadState('load'); await win.waitForTimeout(500);
    assert.equal(await win.evaluate(() => HemiFont.get('modern').title), 'Inter'); assert.ok(Math.abs(await width(win, 'Hemicycle 123') - inter) < 0.5);

    // 6) 지우기 — 확인하면 휴지통으로, 쓰던 화면은 기본 폰트로
    fr = await openFonts(); await fr.evaluate(() => pickFontFamily('modern')); await app.evaluate(({ shell }) => { shell.trashItem = async p => { process.getBuiltinModule('fs').rmSync(p, { recursive: true }); }; }).catch(() => {});
    await fr.locator('.font-row', { hasText: 'Inter' }).locator('.font-del').click(); await fr.locator('.hemi-dialog-overlay button', { hasText: '삭제' }).click();
    await fr.waitForFunction(() => !HemiFont.list().some(f => f.title === 'Inter'), null, { timeout: 8000 }); await win.waitForTimeout(400);
    assert.equal(await fr.evaluate(() => HemiFont.get('modern')), null); assert.ok(!fs.existsSync(path.join(mods, 'font-Inter'))); assert.ok(Math.abs(await width(win, 'Hemicycle 123') - base) < 0.5);
    console.log('PASS: 껐다 켜도 그대로 · 지우면 기본 폰트로');
    assert.deepEqual(errs, []);
    await app.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
