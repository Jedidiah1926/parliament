// 게임에 든 폰트는 어느 테마 · 어느 언어에서나 고를 수 있다 (js/fonts.js · 설정 › 폰트)
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const IDS = ['builtin:pretendard', 'builtin:nanumneo', 'builtin:freesentation', 'builtin:neodgm', 'builtin:maruminya'];
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true });
    try {
        await Promise.all([['tno', 'kr'], ['light', 'kr'], ['dark', 'en'], ['tno', 'en'], ['tno', 'ja'], ['light', 'ja']].map(async ([theme, lang]) => {
            const where = `${theme}/${lang}`, fam = theme === 'tno' ? 'neon' : 'modern', errors = [];
            const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => errors.push(e.message));
            await p.goto(base + '/index.html');
            await p.evaluate(([t, l]) => {
                localStorage.setItem('hemiThemeMode', t);
                if (l === 'ja') HemiLang.install({ format: 'dno-lang-pack@1', code: 'ja', name: '日本語', keys: { 'common.delete': '削除' } });
                localStorage.setItem('hemiLang', l);
            }, [theme, lang]); await p.goto(base + '/settings.html#font');
            await p.waitForFunction(() => document.querySelectorAll('#fontList .font-row').length >= 5);
            assert.equal(await p.evaluate(() => HemiLang.lang), lang, where);
            const def = fam === 'modern' ? IDS[0] : lang === 'ja' ? IDS[4] : IDS[3];
            const rows = await p.evaluate(() => [...document.querySelectorAll('#fontList [data-font]')].map(b => [b.dataset.font, b.getAttribute('aria-checked')]));
            assert.deepEqual(rows.map(r => r[0]).sort(), IDS.slice().sort(), `${where}: 다섯 폰트가 모두 목록에`);
            assert.deepEqual(rows[0], [def, 'true'], `${where}: 기본 폰트가 맨 앞에 골라져 있다`);
            // 글자 폭으로 실제로 바뀌었는지 본다 — 화면 글꼴과 그 폰트의 미리보기 글꼴이 같은 폭, 폰트마다 다른 폭
            const width = id => p.evaluate(async id => {
                const f = HemiFont.builtins().find(x => x.id === id), text = '국회의석ABC123', measure = async family => {
                    const s = document.createElement('span'); s.textContent = text; s.style.cssText = 'position:absolute;font-size:40px;font-weight:400;white-space:nowrap'; if (family) s.style.setProperty('font-family', family, 'important'); else s.style.fontFamily = 'NeoDunggeunmo';
                    document.body.append(s); await document.fonts.load(`40px ${family || (document.documentElement.dataset.themeFamily === 'tno' ? 'NeoDunggeunmo' : "'Hemicycle User Font'")}`, text).catch(() => {}); await document.fonts.ready; await new Promise(r => setTimeout(r, 60));
                    const w = s.getBoundingClientRect().width; s.remove(); return w;
                };
                return [await measure(''), await measure(HemiFont.previewFamily(f)) * f.adjust / 100];
            }, id);
            const seen = new Set();
            for (const id of [...IDS.filter(x => x !== def), def]) {
                await p.click(`#fontList [data-font="${id}"]`);
                const [screen, own] = await width(id); assert.ok(Math.abs(screen - own) < 0.6, `${where} ${id}: ${screen} / ${own}`); seen.add(Math.round(own));
                const saved = await p.evaluate(k => JSON.parse(localStorage.getItem('hemiFont'))[k], fam);
                assert.equal(saved && saved.id, id === def ? null : id, `${where}: 기본 폰트를 고르면 기본으로 돌아간다`);
                assert.equal(await p.getAttribute(`#fontList [data-font="${id}"]`, 'aria-checked'), 'true');
            }
            assert.ok(seen.size >= 2, `${where}: 폰트마다 모양이 다르다`);
            // 글자 크기 — 기본 폰트에서도 막대가 보이고 먹는다. 기본 폰트를 다시 눌러도 크기는 그대로, "기본 크기"로 되돌린다
            const plain = (await width(def))[0], slide = v => p.evaluate(v => { const r = document.getElementById('fontAdjust'); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }, v);
            assert.equal(await p.locator('#fontAdjust').isVisible(), true, where); assert.equal(await p.locator('#fontAdjustReset').isDisabled(), true, where);
            await slide(120); assert.ok(Math.abs((await width(def))[0] / plain - 1.2) < 0.02, `${where}: 기본 폰트 120%`);
            await p.click(`#fontList [data-font="${def}"]`); assert.equal(await p.textContent('#fontAdjustNum'), '120%', where);
            if (theme === 'tno') { // 네온의 기본 폰트는 언어를 따라가고, 맞춘 크기는 남는다
                const other = def === IDS[3] ? 'maruminya' : 'neodgm'; const back = await p.evaluate(o => { const h = document.documentElement, v = h.getAttribute('data-neon-font'); h.setAttribute('data-neon-font', o); const f = HemiFont.get('neon'); if (v === null) h.removeAttribute('data-neon-font'); else h.setAttribute('data-neon-font', v); return [f.id, f.adjust]; }, other);
                assert.deepEqual(back, [`builtin:${other}`, 120], where);
            }
            await p.click('#fontAdjustReset'); assert.ok(Math.abs((await width(def))[0] - plain) < 0.6, `${where}: 기본 크기로`); assert.equal(await p.evaluate(k => HemiFont.get(k), fam), null, where);
            // 다른 화면에서도 그대로
            await p.click(`#fontList [data-font="${IDS.find(x => x !== def)}"]`); await p.goto(base + '/index.html');
            assert.equal(await p.evaluate(k => HemiFont.get(k).id, fam), IDS.find(x => x !== def));
            assert.deepEqual(errors, [], where); await p.context().close();
        }));
        console.log('font-builtin: ok');
    } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
