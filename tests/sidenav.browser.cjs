// 사이드바 접기 · 펴기 (js/sidenav.js · css/sidenav.css)
//  - 아이콘 · 접기 버튼 · 검색 돋보기 · 점이 두 상태에서 같은 x (아이콘 열이 움직이지 않음)
//  - 사이드바 폭과 오른쪽 화면 폭이 함께 조금씩 바뀐다 (한 번에 튀지 않음), 끝난 뒤 한 번만 알림
//  - 접힌 사이드바: 하위 항목은 점, 점 클릭 = 그 화면, 점 위 이름표가 따라옴, 아이콘 클릭 = 점 열고 닫기(펼친 목록과 같은 상태)
//   python3 -m http.server 8000 & node tests/sidenav.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        for (const theme of ['tno', 'light', 'dark']) {
            const errors = [];
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
            p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
            await ctx.addInitScript(t => { localStorage.setItem('hemiThemeMode', t); localStorage.setItem('hemiMenuMode', 'full'); localStorage.removeItem('hemiSideNavCollapsed'); localStorage.removeItem('hemiSideNavClosedGroups'); }, theme);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
            await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial')); await p.waitForFunction(() => !!activeSlotId && parties.length > 3); await p.waitForTimeout(600);
            const geo = () => p.evaluate(() => {
                const cx = el => { const r = el.getBoundingClientRect(); return Math.round(r.left + r.width / 2); };
                const nav = document.getElementById('sideNav');
                const vis = sel => [...nav.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width > 0);
                return {
                    panel: Math.round(nav.querySelector('.mn-panel').getBoundingClientRect().width),
                    icons: [...new Set(vis('.mn-group-head .mn-icon').map(cx))],
                    dots: [...new Set(vis('.mn-group.active .mn-dot').map(cx))],
                    btn: cx(nav.querySelector('#mnCollapseBtn')), search: cx(nav.querySelector('.mn-search-icon')),
                    content: Math.round(document.querySelector('.controls').getBoundingClientRect().left), navRight: Math.round(nav.getBoundingClientRect().right),
                };
            });
            const open = await geo();
            assert.equal(open.icons.length, 1, `${theme}: 펼친 상태의 아이콘 열이 한 줄`);
            assert.equal(open.search, open.icons[0], `${theme}: 검색 돋보기가 아이콘 열에`);

            // ---- 접기: 사이드바가 줄어드는 만큼 오른쪽 화면이 조금씩 넓어진다 ----
            const slide = () => p.evaluate(() => new Promise(done => {
                const nav = document.getElementById('sideNav'), right = document.querySelector('.controls').parentElement, t0 = performance.now(), w = [], gap = [];
                let settled = 0; addEventListener('hemi-side-nav-settled', () => settled++);
                const look = () => {
                    const n = nav.getBoundingClientRect(), c = document.querySelector('.controls').getBoundingClientRect();
                    w.push(n.width); gap.push(c.left - n.right);
                    if (performance.now() - t0 < 700) requestAnimationFrame(look); else done({ w, gap, settled, right: right.getBoundingClientRect().width });
                };
                look(); document.getElementById('mnCollapseBtn').click(); requestAnimationFrame(look);
            }));
            const move = await slide(), first = move.w[0], last = move.w[move.w.length - 1];
            assert.ok(last < 70 && first > 150, `${theme}: 접힌 폭 (${first} → ${last})`);
            const between = new Set(move.w.filter(x => x < first - 2 && x > last + 2).map(Math.round));
            assert.ok(between.size >= 3, `${theme}: 폭이 중간 값을 거쳐 바뀐다 (${[...between]})`);
            assert.ok(move.w.every((x, i) => !i || x <= move.w[i - 1] + 1), `${theme}: 줄어들기만 한다`);
            assert.ok(Math.max(...move.gap) - Math.min(...move.gap) <= 2, `${theme}: 본문이 사이드바 가장자리에 붙어 다닌다`);
            assert.equal(move.settled, 1, `${theme}: 다 움직인 뒤 한 번만 알린다`);
            const box = await p.evaluate(() => { const i = document.getElementById('mnSearchInput'), m = document.querySelector('#sideNav .mn-search-icon'), a = i.getBoundingClientRect(), b = m.getBoundingClientRect(); return { off: Math.abs(a.left + a.width / 2 - b.left - b.width / 2), ph: getComputedStyle(i, '::placeholder').color }; });
            assert.ok(box.off <= 1.5, `${theme}: 접힌 검색 칸의 가운데에 돋보기 (${box.off})`);
            assert.match(box.ph, /rgba\(0, 0, 0, 0\)|transparent/, `${theme}: 접히면 검색 안내 글자가 숨는다`);
            await p.waitForTimeout(500);
            const closed = await geo();
            assert.deepEqual(closed.icons, open.icons, `${theme}: 접어도 아이콘이 움직이지 않는다`);
            assert.equal(closed.btn, open.icons[0], `${theme}: 접힌 상태의 접기 버튼이 아이콘 열에`);
            assert.equal(closed.search, open.icons[0]);
            assert.equal(closed.dots.length, 1); assert.ok(Math.abs(closed.dots[0] - open.icons[0]) <= 1, `${theme}: 점이 아이콘 열에`);
            assert.ok(Math.abs(closed.content - (closed.navRight + 12)) <= 1, `${theme}: 본문은 사이드바 바로 옆`);
            assert.ok(closed.panel <= 58);

            // ---- 점: 이름표가 따라오고, 누르면 그 화면 ----
            const dots = p.locator('#sideNav .mn-group.active .mn-item');
            await dots.nth(0).hover(); await p.waitForTimeout(420);
            const t1 = await p.evaluate(() => document.getElementById('hemiTip').textContent);
            await dots.nth(1).hover(); await p.waitForTimeout(30);
            const t2 = await p.evaluate(() => ({ text: document.getElementById('hemiTip').textContent, moving: document.getElementById('hemiTip').classList.contains('moving'), side: document.getElementById('hemiTip').dataset.side }));
            assert.notEqual(t1, t2.text); assert.ok(t2.moving, `${theme}: 옆 점으로 옮기면 기다리지 않고 따라감`); assert.equal(t2.side, 'right');
            const label = (await dots.nth(1).getAttribute('data-hemi-tip')).trim();
            await dots.nth(1).click(); await p.waitForTimeout(250);
            assert.equal(await p.evaluate(() => document.querySelector('#sideNav .mn-group.active .mn-item.active').getAttribute('data-hemi-tip')), label, `${theme}: 점을 누르면 그 화면`);

            // ---- 아이콘: 점 열고 닫기 (이동하지 않음), 펼친 목록과 같은 상태 ----
            const key = await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-group')].find(g => !g.classList.contains('active') && g.querySelector('.mn-item') && g.offsetParent).dataset.main);
            const mainBefore = await p.evaluate(() => currentMainTab);
            await p.click(`#sideNav .mn-group[data-main="${key}"] .mn-group-head`); await p.waitForTimeout(300);
            assert.equal(await p.evaluate(k => document.querySelector(`#sideNav .mn-group[data-main="${k}"]`).classList.contains('closed'), key), true, `${theme}: 아이콘을 누르면 점이 닫힌다`);
            assert.equal(await p.evaluate(() => currentMainTab), mainBefore, '이동하지 않는다');
            await p.click('#mnCollapseBtn'); await p.waitForTimeout(500);
            assert.equal(await p.locator(`#sideNav .mn-group[data-main="${key}"] .mn-items`).isVisible(), false, `${theme}: 펼쳐도 닫힌 채 (같은 상태)`);
            await p.click(`#sideNav .mn-group[data-main="${key}"] .mn-group-head`); await p.waitForTimeout(300);
            assert.equal(await p.locator(`#sideNav .mn-group[data-main="${key}"] .mn-items`).isVisible(), true);
            const reopened = await geo();
            assert.deepEqual(reopened.icons, open.icons, `${theme}: 다시 펼쳐도 아이콘 그대로`);

            // ---- 폴더 안의 폴더: 화면이 여러 장인 탭은 패널이 아니라 여기에서 고른다 ----
            const SUB = '#sideNav [data-side-view="subTabPartypol/', kid = v => p.locator(`${SUB}${v}"]`), subHead = p.locator('#sideNav .mn-sub-head').filter({ hasText: '당내 정치' });
            const subState = () => p.evaluate(() => ({ open: !document.querySelector('#sideNav [data-side-view^="subTabPartypol/"]').closest('.mn-sub').classList.contains('closed'), on: [...document.querySelectorAll('#sideNav .mn-item.active')].map(e => e.dataset.sideView || e.textContent.trim()), tab: currentSubTab.setup, view: HemiSideViews.subTabPartypol.now() }));
            await p.evaluate(() => { switchMainTab('setup'); switchSubTab('setup', 'assembly'); }); await p.waitForTimeout(100);
            assert.equal(await kid('contest').isVisible(), false, `${theme}: 처음에는 닫혀 있다`);
            await subHead.click(); await p.waitForTimeout(350);
            assert.deepEqual(await subState(), { open: true, on: ['subTabPartypol/overview'], tab: 'partypol', view: 'overview' }, `${theme}: 폴더를 누르면 펼치고 그 화면으로`);
            await kid('contest').click(); await p.waitForTimeout(100); assert.deepEqual((await subState()).on, ['subTabPartypol/contest']);
            assert.equal(await p.locator('#contentPartypol [data-view], #contentPartypol .pp-views').count(), 0, `${theme}: 패널 안에는 탭이 없다`);
            assert.match(await p.evaluate(() => document.getElementById('mnSectionTitle').textContent), /당내 정치›선출$/, `${theme}: 경로`);
            await subHead.click(); await p.waitForTimeout(350); let ss = await subState(); assert.equal(ss.open, false); assert.equal(ss.on.length, 1, `${theme}: 닫으면 폴더가 켜진 표시를 맡는다`); assert.equal(ss.tab, 'partypol');
            await p.evaluate(() => switchSubTab('setup', 'assembly')); await p.waitForTimeout(100); await subHead.locator('.mn-fold').click(); await p.waitForTimeout(350); ss = await subState(); assert.deepEqual([ss.open, ss.tab], [true, 'assembly'], `${theme}: 화살표는 여닫기만`);
            await p.fill('#mnSearchInput', '징계'); await p.waitForTimeout(80); await p.press('#mnSearchInput', 'Enter'); await p.waitForTimeout(400); ss = await subState(); assert.deepEqual([ss.tab, ss.view], ['partypol', 'discipline'], `${theme}: 검색으로 바로`);
            assert.ok(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-subitem .mn-text')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 1)), `${theme}: 하위 항목 이름이 잘리지 않는다`);

            // ---- 심화 기능을 모은 폴더: 머리 = 마지막에 보던 탭으로, 화살표 = 여닫기만, 다른 곳에서 오면 저절로 펼침 ----
            const dirHead = id => p.locator(`#sideNav [data-dir="${id}"] > .mn-sub-head`), dirNow = () => p.evaluate(() => ({ on: [...document.querySelectorAll('#sideNav .mn-item.active')].map(e => e.querySelector('.mn-text').textContent), open: [...document.querySelectorAll('#sideNav .mn-dir:not(.closed)')].map(e => e.dataset.dir), path: document.getElementById('mnSectionTitle').textContent }));
            assert.equal(await p.evaluate(() => document.querySelectorAll('#sideNav .mn-dir').length), 13, `${theme}: 폴더 열세 개`);
            // 폴더에 넣어도 사라진 탭이 없다 — 보이는 탭 버튼마다 사이드바 항목이 하나씩
            assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-group:not(.mn-group-locked)')].filter(g => g.style.display !== 'none').map(g => { const m = document.getElementById('mainContent' + g.dataset.main[0].toUpperCase() + g.dataset.main.slice(1)), n = [...m.querySelectorAll(':scope > .sub-tab-container .sub-tab-btn')].filter(b => !b.hidden && b.style.display !== 'none').length, k = [...g.querySelectorAll('.mn-item:not(.mn-locked):not([data-side-view])')].filter(e => !e.matches('.mn-dir > .mn-sub-head') && e.style.display !== 'none' && (!e.closest('.mn-sub') || e.closest('.mn-sub').style.display !== 'none')).length; return n === k ? '' : `${g.dataset.main} ${n}/${k}`; }).filter(Boolean)), []);
            await p.evaluate(() => { switchMainTab('cabinet'); switchSubTab('cabinet', 'system'); }); await p.waitForTimeout(100);
            assert.equal((await dirNow()).open.includes('force'), false, `${theme}: 처음에는 닫혀 있다`);
            await dirHead('force').click(); await p.waitForTimeout(350); let dn = await dirNow(); assert.deepEqual(dn.on, ['군부']); assert.ok(dn.open.includes('force')); assert.match(dn.path, /내각›군부 · 정변›군부$/, `${theme}: 경로에 폴더`);
            await p.locator('#sideNav [data-dir="force"] .mn-subitem').nth(1).click(); await p.waitForTimeout(100); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'coup');
            await p.evaluate(() => switchSubTab('cabinet', 'system')); await p.waitForTimeout(100); await dirHead('force').locator('.mn-fold').click(); await p.waitForTimeout(350); dn = await dirNow(); assert.equal(dn.open.includes('force'), false); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'system', `${theme}: 화살표는 여닫기만`);
            await dirHead('force').click(); await p.waitForTimeout(350); assert.equal(await p.evaluate(() => currentSubTab.cabinet), 'coup', `${theme}: 마지막에 보던 탭으로`);
            await dirHead('force').click(); await p.waitForTimeout(350); assert.deepEqual((await dirNow()).on, ['군부 · 정변'], `${theme}: 닫으면 폴더가 켜진 표시를 맡는다`);
            await p.evaluate(() => { switchMainTab('nation'); switchSubTab('nation', 'vassals'); }); await p.waitForTimeout(400); dn = await dirNow(); assert.ok(dn.open.includes('land')); assert.deepEqual(dn.on, ['종속국'], `${theme}: 다른 곳에서 오면 펼친다`);
            await p.fill('#mnSearchInput', '여론조사'); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => document.querySelector('.mn-search-path').textContent), '여론 › 언론 · 조사 › 여론조사'); await p.press('#mnSearchInput', 'Enter'); await p.waitForTimeout(400); assert.deepEqual((await dirNow()).on, ['여론조사']);
            // 시민 여론은 이민자 여론과 짝인 폴더 — 자주 쓰므로 처음부터 펼쳐져 있고, 접으면 접은 대로 기억한다
            assert.ok((await dirNow()).open.includes('citizen'), `${theme}: 시민 여론은 처음부터 펼침`); assert.deepEqual(await p.locator('#sideNav [data-dir="citizen"] .mn-subitem').allInnerTexts(), ['성향', '지지율', '국정 지지율']);
            await dirHead('citizen').locator('.mn-fold').click(); await p.waitForTimeout(350); assert.equal((await dirNow()).open.includes('citizen'), false); assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('hemiSideNavOpenSubs')).includes('shut:election/citizen')));
            await p.evaluate(() => { switchMainTab('election'); elecSwitchSub('prob'); }); await p.waitForTimeout(400); dn = await dirNow(); assert.deepEqual(dn.on, ['지지율']); assert.match(dn.path, /여론›시민 여론›지지율$/); assert.ok(dn.open.includes('citizen'));
            // 보이는 탭이 하나뿐이면 폴더 없이 그 항목만
            await p.evaluate(() => { document.getElementById('subTabCouncilArchive').style.display = 'none'; switchMainTab('cabinet'); }); await p.waitForTimeout(150); assert.equal(await dirHead('council').isVisible(), false); assert.equal(await p.locator('#sideNav [data-dir="council"] .mn-subitem').first().innerText(), '국무회의'); await p.evaluate(() => { document.getElementById('subTabCouncilArchive').style.display = ''; });
            assert.ok(await p.evaluate(() => [...document.querySelectorAll('#sideNav .mn-item .mn-text')].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 1)), `${theme}: 이름이 잘리지 않는다`);

            // ---- 접힌 상태의 검색 아이콘을 누르면 펼치고 검색 ----
            await p.click('#mnCollapseBtn'); await p.waitForTimeout(500);
            await p.click('#mnSearchInput'); await p.waitForTimeout(500);
            assert.equal(await p.evaluate(() => document.body.classList.contains('side-nav-collapsed')), false, `${theme}: 검색을 누르면 펼친다`);
            assert.equal(await p.evaluate(() => document.activeElement && document.activeElement.id), 'mnSearchInput');

            assert.deepEqual(errors, []);
            await ctx.close();
        }
        console.log('sidenav: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
