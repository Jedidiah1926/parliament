// 아이콘 — 네온은 픽셀 글꼴, 라이트 · 다크는 선 글꼴. 글자 칸 한가운데에 그려지고, 기호 하나만 든 단추는 data-ic로 가운데에 둔다 (tools/build-icons.py · css/icons.css)
const { chromium } = require('playwright'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000', root = path.join(__dirname, '..');
(async () => {
    // 닫기 · 더하기 단추에 X · × · + 글자를 그대로 쓰지 않는다 (높이가 맞지 않는다)
    const files = ['index.html', 'main.html', 'settings.html', 'scenario.html', 'challenge.html', 'maker.html', 'map.html', ...fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)];
    files.forEach(f => { const bad = fs.readFileSync(path.join(root, f), 'utf8').match(/>(X|×|\+|−|＋)<\/button>/); assert.equal(bad && bad[0], null, f); });
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    for (const theme of ['tno', 'light']) {
        const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await ctx.addInitScript(t => localStorage.setItem('hemiThemeMode', t), theme); const p = await ctx.newPage();
        await p.goto(base + '/index.html');
        const off = await p.evaluate(async theme => {
            const fam = theme === 'tno' ? 'NeoDunggeunmo' : 'Pretendard Variable', g = document.createElement('canvas').getContext('2d'); await document.fonts.load(`100px "${fam}"`, '✕⚙⌂🔍');
            g.font = `100px "${fam}"`; return ['✕', '⚙', '⌂', '🗑', '➕', '🔒', '🏛', '⚖'].map(ch => { const m = g.measureText(ch); return [ch, (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 - m.width / 2]; }).filter(x => Math.abs(x[1]) > 4);
        }, theme);
        assert.deepEqual(off, [], theme + ' 아이콘이 칸 가운데에서 벗어남');
        assert.equal(await p.locator('svg[data-px="gear"] > *').first().evaluate(e => getComputedStyle(e).display === 'none'), theme === 'tno');
        assert.match(await p.locator('.home-subtitle').innerText(), /We the People : A House Divided/); await ctx.close();
    }
    // 어느 폰트를 골라도 아이콘이 줄 상자의 세로 가운데에 — 폰트마다 글자가 놓이는 높이가 다르다 (js/fonts.js iconRule)
    await Promise.all(['tno', 'light'].map(async theme => {
        const ctx = await browser.newContext(), p = await ctx.newPage(); await p.goto(base + '/index.html'); await p.evaluate(t => localStorage.setItem('hemiThemeMode', t), theme);
        const ids = await p.evaluate(() => HemiFont.builtins().map(f => f.id));
        for (const id of ids) {
            await p.evaluate(([id, k]) => { const f = HemiFont.builtins().find(x => x.id === id); localStorage.setItem('hemiFont', JSON.stringify({ [k]: f })); }, [id, theme === 'tno' ? 'neon' : 'modern']);
            await p.reload();
            const off = await p.evaluate(async neon => {
                const g = document.createElement('canvas').getContext('2d'), fam = neon ? 'NeoDunggeunmo' : getComputedStyle(document.documentElement).getPropertyValue('--m-font');
                await document.fonts.load(`100px ${fam}`, '가✕⚙'); await document.fonts.ready; g.font = `100px ${fam}`;
                const line = g.measureText('가'), mid = (line.fontBoundingBoxAscent - line.fontBoundingBoxDescent) / 2;
                return ['✕', '⚙', '➕'].map(ch => { const m = g.measureText(ch); return [ch, Math.round((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 - mid)]; }).filter(x => Math.abs(x[1]) > 6);
            }, theme === 'tno');
            assert.deepEqual(off, [], `${theme} ${id}: 아이콘이 위아래로 벗어남`);
        }
        // 설정 창에는 제목이 이미 있다 — 안쪽 화면에 같은 말의 말풍선을 띄우지 않는다
        await p.evaluate(() => openSettingsPanel()); assert.equal(await p.locator('iframe.settings-frame').getAttribute('title'), null); await ctx.close();
    }));
    await browser.close(); console.log('아이콘 통과');
})().catch(e => { console.error(e); process.exit(1); });
