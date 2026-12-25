// 고르기 칸 목록 · 색 고르는 창 · 달력 — 우리 창이 뜨고, 값 · 이벤트 · 키 · 포커스가 기본 창처럼 전해지는지 (js/pickers.js)
//   python3 -m http.server 8000   (저장소 루트)
//   node tests/pickers.browser.cjs        SHOT=폴더 를 주면 화면을 찍는다
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..'), shot = process.env.SHOT;

(async () => {
    for (const f of fs.readdirSync(root).filter(f => f.endsWith('.html'))) assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /js\/pickers\.js/, f);
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
    const errors = [];
    try {
        await Promise.all(['tno', 'light', 'dark'].map(async theme => {
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
            await ctx.route('https://fonts.g*/**', r => r.abort());
            const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(theme + ' ' + e.message));
            const pop = p.locator('.hemi-pop'), gone = () => pop.waitFor({ state: 'detached' });
            const snap = async n => { if (shot) { await p.waitForTimeout(180); await p.screenshot({ path: `${shot}/${theme}-${n}.png` }); } };
            await p.goto(base + '/index.html');
            await p.evaluate(t => { localStorage.setItem('hemiThemeMode', t); localStorage.setItem('hemiPartyUi', 'file'); sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '시험'); }, theme);
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => !document.getElementById('hemiLoad') && document.querySelector('#sideNav .mn-item')); await p.waitForTimeout(500);
            await p.evaluate(() => { try { HemiTutorial.stop(); } catch (e) { /* 꺼져 있음 */ } });

            // ---- 시험용 칸 (이벤트를 센다) ----
            await p.evaluate(() => {
                const d = document.createElement('div'); d.id = 'pk'; d.style.cssText = 'position:fixed;left:40px;top:40px;width:300px;z-index:99999;background:#222;padding:10px';
                d.innerHTML = `<select id="pkS"><option value="a">Apple</option><option value="b" disabled>Banana</option><optgroup label="묶음"><option value="c">Cherry</option><option value="d">Date</option></optgroup></select>
                    <input type="color" id="pkC" value="#336699" onclick="event.stopPropagation()"><input type="date" id="pkD" value="2024-02-29"><input id="pkT" style="position:fixed;left:700px;top:40px;width:120px">`;
                document.body.appendChild(d); window.pkLog = [];
                ['input', 'change'].forEach(t => d.addEventListener(t, e => pkLog.push(e.target.id + ':' + t + ':' + e.target.value)));
                window.pkSeen = 0; ['pointerdown', 'mousedown', 'click', 'keydown', 'focusout'].forEach(t => document.addEventListener(t, e => { if (e.target.closest && e.target.closest('.hemi-pop')) pkSeen++; }, true));
            });
            const log = () => p.evaluate(() => pkLog.splice(0)), val = id => p.locator(id).inputValue(), focus = () => p.evaluate(() => document.activeElement.id);
            // 마우스로 고르기
            await p.locator('#pkS').click(); await pop.waitFor(); assert.equal(await pop.locator('[role="option"]').count(), 4); assert.equal(await pop.locator('[aria-selected="true"]').textContent(), 'Apple');
            await pop.getByText('Banana').click(); assert.ok(await pop.isVisible(), '못 고르는 줄은 그대로');
            await pop.getByText('Cherry').click(); await gone(); assert.deepEqual(await log(), ['pkS:input:c', 'pkS:change:c']); assert.equal(await focus(), 'pkS');
            // 다시 누르면 닫힘 · 같은 값을 고르면 이벤트 없음 · 바깥 누르면 닫힘
            await p.locator('#pkS').click(); await pop.waitFor(); await p.locator('#pkS').click(); await gone(); await p.waitForTimeout(60); assert.equal(await pop.count(), 0);
            await p.locator('#pkS').click(); await pop.getByText('Cherry').click(); await gone(); assert.deepEqual(await log(), []);
            await p.locator('#pkS').click(); await pop.waitFor(); await p.locator('#pkT').click(); await gone(); assert.equal(await focus(), 'pkT');
            // 키: 열기 · 이동(못 고르는 줄은 건너뜀) · 글자로 찾기 · Esc
            await p.locator('#pkS').focus(); await p.keyboard.press('Space'); await pop.waitFor(); await p.keyboard.press('Home'); await p.keyboard.press('ArrowDown'); assert.equal(await pop.locator('.on').textContent(), 'Cherry');
            await p.keyboard.type('da'); await p.keyboard.press('Enter'); await gone(); assert.deepEqual(await log(), ['pkS:input:d', 'pkS:change:d']);
            await p.keyboard.press('Alt+ArrowDown'); await pop.waitFor(); await p.keyboard.press('Home'); await p.keyboard.press('Escape'); await gone(); assert.equal(await val('#pkS'), 'd'); assert.deepEqual(await log(), []);
            // 열린 사이 다시 그려져도 새 칸으로 이어진다
            await p.locator('#pkS').click(); await pop.waitFor(); await p.evaluate(() => { const s = document.getElementById('pkS'); s.outerHTML = s.outerHTML; }); await p.waitForTimeout(260);
            await pop.getByText('Apple').click(); await gone(); assert.equal(await val('#pkS'), 'a'); await log();

            // 색: 끌기 → input, 닫을 때 change 한 번 · 코드 적기 · Esc는 되돌림
            await p.locator('#pkC').click(); await pop.waitFor(); const sv = await pop.locator('.hemi-pop-sv').boundingBox();
            await p.mouse.move(sv.x + 10, sv.y + 10); await p.mouse.down(); await p.mouse.move(sv.x + sv.width + 30, sv.y - 30, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(50);
            assert.equal(await val('#pkC'), '#0080ff'); let l = await log(); assert.ok(l.length && l.every(x => x.startsWith('pkC:input')), l.join());
            await p.keyboard.press('Enter'); await gone(); assert.deepEqual(await log(), ['pkC:change:#0080ff']); assert.equal(await focus(), 'pkC');
            await p.locator('#pkC').click(); await pop.locator('.hemi-pop-hex').fill('E02020'); await p.waitForTimeout(50); assert.equal(await val('#pkC'), '#e02020'); await p.keyboard.press('Escape'); await gone(); assert.equal(await val('#pkC'), '#0080ff'); assert.ok(!(await log()).some(x => x.includes('change')));
            await p.locator('#pkC').click(); assert.equal(await pop.locator('.hemi-pop-cap ~ button').count(), 1, '최근 색'); await pop.locator('[data-color="#16a34a"]').click(); await p.locator('#pkT').click(); await gone(); assert.equal((await log()).pop(), 'pkC:change:#16a34a');

            // 달력: 그림을 누르면 열림 · 윤년 · 해 넘기기 · 지우기
            const cal = async () => { const b = await p.locator('#pkD').boundingBox(); await p.mouse.click(b.x + b.width - 14, b.y + b.height / 2); await pop.waitFor(); };
            await cal(); assert.equal(await pop.locator('.sel').textContent(), '29'); await pop.locator('[data-act="y+"]').click(); await pop.locator('[data-day="2025-02-28"]').click(); await gone(); assert.deepEqual(await log(), ['pkD:input:2025-02-28', 'pkD:change:2025-02-28']);
            await cal(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await gone(); assert.equal(await val('#pkD'), '2025-03-01');
            await cal(); await pop.locator('.hemi-pop-year').fill('1948'); await pop.locator('[data-day="1948-03-15"]').click(); await gone(); assert.equal(await val('#pkD'), '1948-03-15');
            await cal(); await pop.locator('[data-act="clear"]').click(); await gone(); assert.equal(await val('#pkD'), '');
            // 화면 오른쪽 아래 끝의 긴 목록 — 눌리지 않고 화면 안에, 고른 줄이 보이게
            await p.evaluate(() => { const s = document.createElement('select'); s.id = 'pkBig'; s.style.cssText = 'position:fixed;right:4px;bottom:20px;width:90px;z-index:99999'; for (let i = 0; i < 400; i++) s.add(new Option('아주 긴 이름의 선거구 ' + i, i)); s.value = 250; document.getElementById('pk').appendChild(s); });
            await p.locator('#pkBig').click(); await pop.waitFor();
            const big = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), b = q('.hemi-pop'), l = q('.hemi-pop-list'), s = q('.hemi-pop [aria-selected="true"]'); return { b: [b.left, b.top, b.right, b.bottom], h: s.height, seen: s.top >= l.top && s.bottom <= l.bottom }; });
            assert.ok(big.b[0] >= 0 && big.b[1] >= 0 && big.b[2] <= 1273 && big.b[3] <= 793 && big.h < 40 && big.seen, JSON.stringify(big)); await p.keyboard.press('Escape'); await gone();
            // 치면서 고르는 칸(datalist): 누르면 모두 · 치면 추림 · 화살표와 Enter · 직접 쓴 글자 · 다시 그려져도 브라우저 목록이 살아나지 않는다
            await p.evaluate(() => { document.getElementById('pk').insertAdjacentHTML('beforeend', '<input id="pkL" list="pkLs"><datalist id="pkLs"><option value="늑대뉴스"><option value="Wolf Daily"><option value="ruling">여당</option></datalist><input id="pkN" list="pkNo"><datalist id="pkNo"></datalist>'); window.pkEnter = 0; document.getElementById('pk').addEventListener('keydown', e => { if (e.key === 'Enter') pkEnter++; }); }); await log();
            await p.locator('#pkL').click(); await pop.waitFor(); assert.deepEqual(await pop.locator('[role="option"]').allTextContents(), ['늑대뉴스', 'Wolf Daily', '여당']); assert.equal(await p.locator('#pkL').getAttribute('list'), null); assert.equal(await focus(), 'pkL'); await snap('suggest');
            await p.locator('#pkL').click(); assert.ok(await pop.isVisible(), '칸 안을 다시 눌러도 그대로'); await pop.getByText('Wolf Daily').click(); await gone(); assert.deepEqual(await log(), ['pkL:input:Wolf Daily', 'pkL:change:Wolf Daily']); assert.equal(await focus(), 'pkL');
            await p.locator('#pkL').click(); assert.equal(await pop.locator('[role="option"]').count(), 3); assert.equal(await pop.locator('[aria-selected="true"]').textContent(), 'Wolf Daily');
            await p.keyboard.press('Control+A'); await p.keyboard.type('여'); assert.deepEqual(await pop.locator('[role="option"]').allTextContents(), ['여당']); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await gone(); assert.equal(await val('#pkL'), 'ruling'); assert.equal(await p.evaluate(() => pkEnter), 0, '고르는 Enter는 화면에 안 간다');
            await p.keyboard.press('Control+A'); await p.keyboard.type('없는 이름'); await gone(); assert.equal(await val('#pkL'), '없는 이름'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => pkEnter), 1); await log();
            await p.keyboard.press('ArrowDown'); await pop.waitFor(); await p.evaluate(() => { const s = document.getElementById('pkL'); s.outerHTML = '<input id="pkL" list="pkLs">'; }); await p.waitForTimeout(260); assert.equal(await p.locator('#pkL').getAttribute('list'), null); await pop.getByText('늑대뉴스').click(); await gone(); assert.equal(await val('#pkL'), '늑대뉴스');
            await p.locator('#pkL').click(); await pop.waitFor(); await p.keyboard.press('Escape'); await gone(); await p.locator('#pkL').click(); await pop.waitFor(); await p.locator('#pkT').click(); await gone(); await p.locator('#pkN').click(); await p.waitForTimeout(60); assert.equal(await pop.count(), 0, '고를 것이 없으면 안 연다'); await log();
            assert.equal(await p.evaluate(() => pkSeen), 0, '창 안의 조작은 앱에 안 보인다');
            await p.evaluate(() => document.getElementById('pk').remove());

            // ---- 진짜 화면 ----
            await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'party'); HemiPartyFile.open(parties[0].id, 'base'); }); await p.waitForTimeout(200);
            const col = p.locator('#partyInfoList input[type="color"]').first(); await col.scrollIntoViewIfNeeded(); await col.click(); await pop.locator('[data-color="#7c3aed"]').click(); await p.waitForTimeout(50);
            assert.equal(await p.evaluate(() => parties[0].color), '#7C3AED'); await snap('color'); await p.keyboard.press('Enter'); await gone();
            const sel = p.locator('#partyInfoList select:visible').first(); await sel.scrollIntoViewIfNeeded(); await sel.click(); await pop.waitFor(); await snap('list');
            const box = await pop.boundingBox(); assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1280 && box.y + box.height <= 800, '화면 안');
            const pick = pop.locator('[role="option"]:not([aria-selected="true"])').last(); const name = await pick.textContent(), first = await p.evaluate(() => parties[0].id); await pick.click(); await gone();
            assert.equal(await p.evaluate(id => ideologies.find(i => i.id === parties.find(x => x.id === id).ideologyId).name, first), name); // 이념 순으로 다시 줄 서므로 정당으로 찾는다
            assert.equal(await p.locator('.hemi-tip.show').count(), 0);
            const date = p.locator('#partyInfoList input[type="date"]').first(); if (await date.count()) { await date.scrollIntoViewIfNeeded(); const b = await date.boundingBox(); await p.mouse.click(b.x + b.width - 14, b.y + b.height / 2); await pop.waitFor(); await snap('date'); await p.keyboard.press('Escape'); await gone(); }
            // 설정 화면
            await p.goto(base + '/settings.html'); await p.waitForTimeout(400);
            const c2 = p.locator('#themeColorInput'); if (await c2.isVisible()) { await c2.click(); await pop.waitFor(); await snap('settings'); await p.keyboard.press('Escape'); await gone(); }
            await ctx.close();
        }));
        assert.deepEqual(errors, []);
        console.log('고르기 창 통과');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
