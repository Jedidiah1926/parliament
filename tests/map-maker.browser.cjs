// 맵 메이커 화면 (map.html · css/map-maker.css · js/map-projects.js)
//  열기(끌어다 놓기) · 끌어서 이동 · 끌어서 고르기 · 휠클릭 / 손 도구로 이동 · 찾기 · 합치기/나누기/지우기와 되돌리기 · 이름 쓰기 끄기 · 창 밖을 눌러 닫기
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><path id="가" d="M0 0H100V200H0Z" fill="#48c"/><path id="나" d="M100 0H200V200H100Z" fill="#c84"/>'
    + '<path id="섬" d="M200 0H290V80H200Z M210 120H290V200H210Z" fill="#4a6"/><path id="강" d="M0 100L300 100" fill="none" stroke="#00f"/></svg>';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
    try {
        for (const theme of ['tno', 'light', 'dark']) {
            const p = await (await browser.newContext({ viewport: { width: 1366, height: 800 } })).newPage(), errors = [];
            p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message));
            await p.addInitScript(t => localStorage.setItem('hemiThemeMode', t), theme);
            await p.goto(base + '/map.html?new=1'); await p.waitForFunction(() => window.HemiMapProjects);
            const names = () => p.evaluate(() => shapes.map(s => s.rawName));
            assert.equal(await p.locator('#mmEmpty').isVisible(), true); assert.equal(await p.locator('#selBar').isVisible(), false);

            // 끌어다 놓아 열기
            await p.evaluate(svg => { const dt = new DataTransfer(); dt.items.add(new File([svg], '시험.svg', { type: 'image/svg+xml' })); for (const t of ['dragenter', 'dragover', 'drop']) document.querySelector('.mm-main').dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); }, SVG);
            await p.waitForFunction(() => shapes.length === 4);
            assert.deepEqual(await names(), ['가', '나', '섬', '강']);
            assert.equal(await p.locator('#mmEmpty').isVisible(), false); assert.equal(await p.locator('#fileNameDisplay').innerText(), '시험.svg');
            assert.equal(await p.evaluate(() => document.body.classList.contains('mm-dragover')), false);

            // 종류로 거르기 · 찾기 · 보이는 것만 모두 고르기
            await p.click('#kindChips [data-kind="line"]'); assert.equal(await p.locator('#elementsList .item:visible').count(), 1);
            await p.click('#kindChips [data-kind=""]'); await p.fill('#listSearch', '나'); assert.equal(await p.locator('#elementsList .item:visible').count(), 1);
            await p.click('#btnSelectAll'); assert.deepEqual(await p.evaluate(() => shapes.filter(s => s.selected).map(s => s.rawName)), ['나']);
            await p.fill('#listSearch', '없는 이름'); assert.equal(await p.locator('#listNone').isVisible(), true); await p.fill('#listSearch', '');

            // 지도: 클릭 = 고르기, 휠클릭 끌기 = 이동(고르지 않음), 끌기 = 상자 안 고르기 · 손 도구나 Space면 끌기 = 이동
            await p.click('#btnDeselectAll'); await p.waitForFunction(() => document.getElementById('selBar').hidden);
            const at = i => p.evaluate(i => { const r = shapes[i].el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 4 }; }, i);
            let a = await at(0); await p.mouse.click(a.x, a.y); assert.equal(await p.evaluate(() => shapes[0].selected), true);
            await p.waitForFunction(() => !document.getElementById('selBar').hidden);
            const x0 = await p.evaluate(() => view.cur.x);
            const pull = async button => { await p.mouse.move(a.x, a.y); await p.mouse.down({ button }); await p.mouse.move(a.x + 60, a.y + 20, { steps: 5 }); await p.mouse.up({ button }); await p.waitForTimeout(30); }, vx = () => p.evaluate(() => view.cur.x);
            await pull('middle'); assert.ok(await vx() < x0 - 1, '휠클릭으로 끌면 지도가 움직인다'); assert.equal(await p.evaluate(() => shapes[0].selected), true, '끈 것은 클릭이 아니다');
            await p.click('#btnResetView'); await pull('left'); assert.equal(await vx(), x0, '커서 도구로 끌면 지도는 그대로');
            await p.click('#btnToolPan'); assert.equal(await p.locator('#btnToolPan').getAttribute('aria-pressed'), 'true'); await pull('left'); assert.ok(await vx() < x0 - 1, '손 도구로 끌면 지도가 움직인다'); await p.click('#btnResetView');
            await p.locator('#btnResetView').blur(); await p.keyboard.press('v'); assert.equal(await p.locator('#btnToolSelect').getAttribute('aria-pressed'), 'true');
            await p.keyboard.down('Space'); await pull('left'); await p.keyboard.up('Space'); assert.ok(await vx() < x0 - 1, 'Space를 누른 채 끌면 지도가 움직인다'); assert.equal(await p.locator('#btnToolSelect').getAttribute('aria-pressed'), 'true');
            await p.click('#btnResetView'); await p.keyboard.press('Escape');
            assert.equal(await p.evaluate(() => shapes.some(s => s.selected)), false, 'Esc = 선택 해제');
            const r = await p.evaluate(() => { const r = view.svg.getBoundingClientRect(), a = shapes[0].el.getBoundingClientRect(), b = shapes[1].el.getBoundingClientRect(); return { l: a.left + 5, t: a.top + 5, r: b.right - 5, b: b.bottom - 5 }; });
            await p.mouse.move(r.l, r.t); await p.mouse.down(); await p.mouse.move(r.r, r.b, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(30);
            const boxed = await p.evaluate(() => shapes.filter(s => s.selected).map(s => s.rawName)); assert.ok(boxed.includes('가') && boxed.includes('나') && !boxed.includes('섬'), String(boxed));

            // 두 손가락: 확대
            if (theme === 'light') { await p.evaluate(() => { const el = document.getElementById('preview'), r = el.getBoundingClientRect(), ev = (t, id, x, y) => (t === 'pointerdown' ? el : window).dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true })); ev('pointerdown', 11, 200, 200); ev('pointerdown', 12, 300, 200); ev('pointermove', 12, 400, 200); ev('pointerup', 11, 200, 200); ev('pointerup', 12, 400, 200); }); assert.ok(parseInt(await p.locator('#zoomNum').innerText(), 10) > 150); await p.click('#btnResetView'); }

            // 확대
            const z = await p.locator('#zoomNum').innerText(); await p.click('#btnZoomIn'); assert.notEqual(await p.locator('#zoomNum').innerText(), z); await p.click('#btnResetView'); assert.equal(await p.locator('#zoomNum').innerText(), '100%');

            // 의석 · 인구 합
            await p.locator('.mm-seats').nth(0).fill('5'); await p.locator('.mm-pop').nth(0).fill('12000');
            assert.equal(await p.locator('#sumSeats').innerText(), '8'); assert.equal(await p.locator('#sumPop').innerText(), '12,000');

            // 합치기 → 되돌리기 → 다시 하기 (적어 둔 의석도 그대로)
            await p.evaluate(() => shapes.forEach((s, i) => setSelected(s, i < 2))); await p.waitForFunction(() => !document.getElementById('btnMergeSelected').disabled);
            await p.click('#btnMergeSelected'); assert.equal((await names()).length, 3);
            await p.click('#btnUndo'); assert.deepEqual(await names(), ['가', '나', '섬', '강']); assert.equal(await p.evaluate(() => shapes[0].seats), 5);
            await p.click('#btnRedo'); assert.equal((await names()).length, 3); await p.locator('#btnRedo').blur(); await p.keyboard.press('Control+z'); assert.equal((await names()).length, 4);

            // 나누기 · 지우기
            await p.evaluate(() => shapes.forEach(s => setSelected(s, s.rawName === '섬'))); await p.locator('#btnSplitSelected').click(); assert.equal((await names()).length, 5);
            await p.keyboard.press('Control+z'); assert.equal((await names()).length, 4);
            await p.evaluate(() => shapes.forEach(s => setSelected(s, s.rawName === '강'))); await p.keyboard.press('Delete'); assert.deepEqual(await names(), ['가', '나', '섬']);
            assert.equal(await p.evaluate(() => view.svg.querySelectorAll('path').length), 3, '지운 도형은 지도에서도 없어진다');
            // 이름 칸에서 지우기 · 되돌리기 글쇠는 글자에만
            await p.locator('#elementsList .item>input[type="text"]').nth(0).focus(); await p.evaluate(() => setSelected(shapes[0], true)); await p.keyboard.press('Delete'); assert.equal((await names()).length, 3);
            await p.click('#btnUndo'); assert.equal((await names()).length, 4);

            // SVG의 이름 쓰기 끄기 · 켜기
            await p.click('#btnMoreMenu'); await p.uncheck('#toggleIds'); assert.ok(!(await names()).includes('가')); await p.check('#toggleIds'); assert.ok((await names()).includes('가'));
            await p.mouse.click(400, 780); assert.equal(await p.locator('#morePop').isVisible(), false, '바깥을 누르면 닫힌다');

            // 내보낸 파일
            await p.click('#btnExportMenu'); assert.equal(await p.inputValue('#exportName'), '시험'); await p.fill('#exportName', 'mytown'); const [file] = await Promise.all([p.waitForEvent('download'), p.click('#btnExportPreset')]); assert.match(file.suggestedFilename(), /^mytown\.hemimap$/);

            // 저장 → 다시 열기, 제작물 목록에 지도 그림
            await p.click('#btnSaveProject'); await p.waitForFunction(() => document.querySelector('#mapSaveStatus').textContent.includes('저장됨'));
            await p.goto(base + '/maker.html'); await p.waitForFunction(() => { const i = document.querySelector('.maker-thumb img'); return i && i.complete && i.naturalWidth > 0; });
            await p.click('.maker-project [data-edit]'); await p.waitForFunction(() => typeof shapes !== 'undefined' && shapes.length === 4);
            assert.equal(await p.locator('#btnUndo').isDisabled(), true);

            // 새 지도로 비우기
            await p.click('#btnMoreMenu'); await p.click('#btnClear'); assert.equal(await p.locator('#mmEmpty').isVisible(), true); assert.equal(await p.locator('#sumSeats').innerText(), '0');
            assert.deepEqual(errors, []); await p.context().close();
        }
        console.log('map-maker: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
