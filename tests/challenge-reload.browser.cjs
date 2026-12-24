// 챌린지 세이브를 다시 열어도 그 챌린지의 이벤트 · 결정이 남아 있는지 (시나리오 코드가 목록을 비우던 문제)
//   python3 -m http.server 8000 & node tests/challenge-reload.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
(async () => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true }), p = await browser.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.route('https://fonts.g*/**', r => r.abort());
    const boot = async () => { await p.goto(base + '/main.html'); await p.waitForFunction(() => typeof activeSlotId !== 'undefined' && activeSlotId && !document.getElementById('hemiLoad'), null, { timeout: 60000 }); await p.waitForFunction(() => window.HemiChallenge && HemiChallenge.state); }, look = () => p.evaluate(() => HemiScriptMods.mods.filter(m => m.id === 'challenge.reload').map(m => [m.events.map(e => e.id), m.decisions.map(d => d.id)]));
    await p.goto(base + '/index.html'); await p.evaluate(() => { sessionStorage.setItem('hemiBootPresetId', 'builtin:tutorial'); sessionStorage.setItem('hemiBootNewSaveName', '다시 열기'); sessionStorage.setItem('hemiBootChallenge', JSON.stringify({ format: 'hemicycle-challenge@1', id: 'reload', title: '시험', goals: [{ id: 'g', condition: { flag: 'never' } }], failures: [], events: [{ id: 'later', title: '나중 일', trigger: { date_after: '1983-04-10' }, options: [{ text: '확인', effects: [{ set_flag: 'seen' }] }] }], decisions: [{ id: 'act', title: '행동', effects: [] }] })); });
    await boot(); assert.deepEqual(await look(), [[['later'], ['act']]]); await p.locator('.sc-overlay .sc-primary').click(); await p.evaluate(async () => { await saveActiveNow(true); sessionStorage.setItem('hemiBootLoadSlotId', activeSlotId); }); await p.waitForTimeout(400);
    await boot(); assert.deepEqual(await look(), [[['later'], ['act']]], '다시 열어도 그대로'); await p.evaluate(() => advanceNationDate(1, 'month')); await p.locator('.sm-ev-opt').click(); assert.equal(await p.evaluate(() => !!HemiScriptMods.flags('challenge.reload').seen), true);
    assert.deepEqual(errors, []); await browser.close(); console.log('챌린지 다시 열기 통과');
})().catch(e => { console.error(e); process.exit(1); });
