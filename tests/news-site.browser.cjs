// 여론 · 기사 화면의 신문 사이트 (js/news.js) — 메인 · 언론사별 · 주제별 · 기사 전문을 화면 안에서 오가고, 팝업을 띄우지 않는다
//   python3 -m http.server 8000 & node tests/news-site.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('node:fs');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        await Promise.all(['tno', 'dark', 'light'].map(async theme => {
            const errors = [], ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
            p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
            await p.addInitScript(t => localStorage.setItem('hemiThemeMode', t), theme);
            await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
            await p.evaluate(() => startFromPresetOnBoot('builtin:korea')); await p.waitForFunction(() => !!activeSlotId && !document.getElementById('hemiLoad'));
            const D = '#nwDisp ', page = () => p.locator(D + '.nw-paper').getAttribute('data-page'), mast = () => p.locator(D + '.nw-mast-name').innerText(), wait = (ms = 60) => p.waitForTimeout(ms);
            const crumb = () => p.locator(D + '.nw-crumb').innerText().then(t => t.replace(/\s*\n\s*/g, ' ')), web = k => p.locator(`${D}[data-web="${k}"]`);

            // 기사가 없을 때
            await p.evaluate(() => { document.getElementById('nationNameInput').value = '시험국'; switchMainTab('election'); elecSwitchSub('articles'); });
            await p.waitForSelector(D + '.nw-empty'); assert.equal(await mast(), '시험국 신문'); assert.equal(await web('back').isDisabled(), true); assert.equal(await web('home').isDisabled(), true);

            const ids = await p.evaluate(() => {
                HemiMedia.addOutlet({ name: 'WolfNews', type: 'broadcast', hq: '뉴욕', desc: '하루 종일 뉴스' }); HemiMedia.addOutlet({ name: '조용한신문' });
                const pid = parties[0].id, mk = (title, outlet, type, day, x) => { const id = HemiNews.publishNew({ title, outlet, type, reporter: '김기자', subtitle: '부제 ' + title, body: '첫 문단.\n둘째 줄.\n\n' + '긴 본문입니다. '.repeat(400) }); const a = HemiNews.state.articles.find(q => q.id === id); a.date = '2026-10-' + day; Object.assign(a.links, x || {}); return id; };
                const out = { a: mk('늑대 첫 기사', 'WolfNews', 'world', '09', { parties: [pid] }), b: mk('겨울 기사', '한겨울일보', 'politics', '08', { parties: [pid] }), c: mk('이름 없는 곳의 기사', '', 'economy', '07'), d: mk('늑대 둘째 기사', 'wolfnews ', 'economy', '06'), e: mk('<b>꺾쇠</b> "따옴표"', '나쁜"이름<i>', 'society', '05') };
                for (let i = 0; i < 7; i++) mk('정치 기사 ' + i, '한겨울일보', 'politics', '0' + (i % 4 + 1));
                HemiNews.showDisp(); return out;
            });
            await p.waitForSelector(D + '.nw-lead');

            // 메인 — 머리기사는 가장 새 기사, 언론사 목록에는 등록만 한 곳도 나온다
            assert.equal(await page(), 'home'); assert.match(await p.locator(D + '.nw-lead h3').innerText(), /늑대 첫 기사/); assert.match(await p.locator(D + '.nw-mast').innerText(), /발행 기사 12/);
            assert.equal(await p.locator(D + '.nw-cols').first().locator('.nw-item').count(), 4);
            const olinks = (await p.locator(D + '.nw-olink').allInnerTexts()).map(t => t.replace(/\s+/g, ' '));
            assert.equal(olinks.length, 4); assert.ok(olinks.some(t => /WolfNews 2/.test(t)) && olinks.some(t => /조용한신문 0/.test(t)), olinks.join('|')); // 대소문자 · 빈칸이 달라도 같은 언론사
            assert.equal(await p.locator('#nwDisp i:text-is("이름")').count(), 0);
            const colors = await p.evaluate(() => { const q = s => getComputedStyle(document.querySelector('#nwDisp ' + s)); return { type: q('.nw-lead .nw-type').color, link: q('.nw-lead h3 .nw-go').color, title: q('.nw-lead h3').color, line: q('.nw-lead h3').borderBottomWidth }; });
            assert.equal(colors.type, 'rgb(160, 102, 224)'); assert.equal(colors.link, colors.title, '제목은 링크 색으로 물들지 않는다'); assert.equal(colors.line, '0px');

            // 언론사별 화면
            await p.locator(D + '.nw-lead .nw-by-outlet').click(); await wait();
            assert.equal(await page(), 'outlet'); assert.equal(await mast(), 'WolfNews'); assert.match(await p.locator(D + '.nw-mast').innerText(), /뉴욕[\s\S]*하루 종일 뉴스[\s\S]*발행 기사 2/); assert.equal(await p.locator(D + '.nw-lead, ' + D + '.nw-line').count(), 2);
            assert.equal(await crumb(), '시험국 신문 › WolfNews');

            // 전문 — 팝업 없이 같은 화면에서, 맨 위부터
            await p.locator(D + '.nw-lead h3 .nw-go').click(); await wait();
            assert.equal(await page(), 'read'); assert.equal(await p.locator('.nw-overlay').count(), 0); assert.equal(await p.locator(D + '.nw-read-title').innerText(), '늑대 첫 기사');
            assert.equal(await p.locator(D + '.nw-read-body p').count(), 2); assert.ok((await p.locator(D + '.nw-read-body').innerText()).length > 3000);
            const rel = await p.locator(D + '.nw-page > section').allInnerTexts(); assert.match(rel[0], /관련 기사[\s\S]*겨울 기사/); assert.match(rel[1], /WolfNews의 다른 기사[\s\S]*늑대 둘째 기사/);
            const top = () => p.evaluate(() => document.getElementById('dispPanelNews').scrollTop), scrollTo = y => p.evaluate(y => { document.getElementById('dispPanelNews').scrollTop = y; }, y);
            await scrollTo(400); const stuck = await p.evaluate(() => document.querySelector('#nwDisp .nw-web').getBoundingClientRect().top - document.getElementById('dispPanelNews').getBoundingClientRect().top); assert.ok(Math.abs(stuck) <= 3, '주소 막대는 위에 붙어 있다 ' + stuck);
            await p.locator(D + '.nw-page > section .nw-item h4 .nw-go').first().evaluate(x => x.click()); // 화면을 옮기지 않고 누른다
            await wait(); assert.equal(await p.locator(D + '.nw-read-title').innerText(), '겨울 기사'); assert.equal(await top(), 0);

            // 뒤로 · 앞으로 (보던 자리까지) · 메인
            await web('back').click(); await wait(); assert.equal(await p.locator(D + '.nw-read-title').innerText(), '늑대 첫 기사'); assert.equal(await top(), 400);
            await web('fwd').click(); await wait(); assert.equal(await p.locator(D + '.nw-read-title').innerText(), '겨울 기사'); assert.equal(await web('fwd').isDisabled(), true);
            await web('home').click(); await wait(); assert.equal(await page(), 'home');
            await p.locator(D + '.nw-topics .nw-go').first().focus(); await p.keyboard.press('Enter'); await wait(); assert.equal(await page(), 'type'); assert.equal(await mast(), '정치'); assert.equal(await p.locator(D + '.nw-line').count(), 7);
            await p.evaluate(() => HemiNews.openPage('outlet', '나쁜"이름<i>')); await wait(); assert.equal(await mast(), '나쁜"이름<i>'); assert.equal(await p.locator(D + '.nw-lead h3').innerText(), '<b>꺾쇠</b> "따옴표"');

            // 왼쪽 목록의 "읽기"도 오른쪽에서 열린다 — 초안도
            await p.evaluate(id => HemiNews.unpublish(id), ids.c);
            await p.locator(`#elecSubArticles [data-id="${ids.c}"] [data-read]`).click(); await wait(); assert.equal(await page(), 'read'); assert.match(await p.locator(D + '.nw-story').innerText(), /초안/); assert.equal(await p.locator('.nw-overlay').count(), 0);

            // 사진으로 저장 · 고치기
            await p.evaluate(() => { const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { window.savedAs = this.download; return c.call(this); }; }); // 로캘에 한글이 없으면 받은 파일 이름이 바뀌므로 링크에서 본다
            const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#nwDispBar [data-png]').click()]); assert.match(await p.evaluate(() => window.savedAs), /이름 없는 곳의 기사/); assert.ok(fs.statSync(await dl.path()).size > 20000); if (theme === 'light' && process.env.SHOT_DIR) await dl.saveAs(process.env.SHOT_DIR + '/story.png');
            await web('edit').click(); await wait(); assert.equal(await p.locator('#elecSubArticles [data-f="title"]').inputValue(), '이름 없는 곳의 기사'); await p.locator('#elecSubArticles [data-back]').first().click();

            // 보던 기사를 지우면 메인으로, 뒤로 가기는 없어진 화면을 건너뛴다
            await p.evaluate(id => { const s = HemiNews.state; s.articles.splice(s.articles.findIndex(a => a.id === id), 1); HemiNews.refresh(); }, ids.c); assert.equal(await page(), 'home');
            await web('back').click(); await wait(); assert.equal(await page(), 'outlet');

            // 저장에는 화면 상태가 섞이지 않는다 · 그래프로 갔다 와도 그대로
            assert.deepEqual(await p.evaluate(() => Object.keys(getAppState().news).sort()), ['approval', 'approvalMig', 'articles', 'auto', 'history', 'seq']);
            await p.locator('#nwDispBar [data-view="trend"]').click(); await p.waitForSelector(D + '.nw-trend'); await p.locator('#nwDispBar [data-view="paper"]').click(); assert.equal(await page(), 'outlet');
            await p.evaluate(() => { const s = getAppState(); s.news.articles = []; s.media = undefined; setAppState(s); }); await wait(); assert.equal(await page(), 'home'); assert.equal(await web('back').isDisabled(), true);

            // 앱의 가장 작은 창에서도 옆으로 넘치지 않는다
            await p.setViewportSize({ width: 960, height: 640 }); await p.evaluate(() => { HemiNews.publishNew({ title: '아주긴제목'.repeat(30), outlet: '이름이아주긴언론사'.repeat(6), body: 'x'.repeat(300) }); HemiNews.openPage('home'); }); await wait(120);
            for (const k of ['home', 'outlet', 'read']) {
                if (k !== 'home') await p.locator(D + (k === 'outlet' ? '.nw-lead .nw-by-outlet' : '.nw-lead h3 .nw-go')).evaluate(x => x.click()); await wait();
                assert.ok(await p.evaluate(() => { const x = document.querySelector('#nwDisp .nw-paper'); return x.scrollWidth <= x.clientWidth + 1; }), `${theme} ${k} 넘침`);
            }
            assert.deepEqual(errors, []); await ctx.close();
        }));
        console.log('news site ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
