// 저장 경로 · 목록 지연 그리기 (v1.7.1 성능 작업) — 빨라진 길이 예전과 같은 결과를 남기는지.
//   python3 -m http.server 8000 & node tests/save-path.browser.cjs
const { chromium } = require('playwright'), assert = require('node:assert/strict');
const base = process.env.STUDIO_TEST_URL || 'http://127.0.0.1:8000';
const KEY = 'hemiParliamentSaveSlots';
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', headless: true });
    try {
        const errors = [];
        const open = async (init) => {
            const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
            p.setDefaultTimeout(30000);
            p.on('pageerror', e => errors.push(e.message));
            await ctx.addInitScript(() => { localStorage.setItem('hemiPartyUi', 'file'); }); if (init) await ctx.addInitScript(init);
            await p.goto(base + '/main.html');
            await p.waitForFunction(() => typeof startFromPresetOnBoot === 'function');
            await p.evaluate(() => startFromPresetOnBoot('builtin:tutorial'));
            await p.waitForFunction(() => !!activeSlotId && saveSlotsChecked && parties.length > 3);
            await p.waitForTimeout(800);
            return { ctx, p };
        };
        const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
        const strip = 'o => { const c = JSON.parse(JSON.stringify(o)); if (c.meta) c.meta.savedAt = ""; return JSON.stringify(c); }';

        // ---------- 1. 빠른 저장 == 예전 저장, 바뀐 게 없으면 쓰지 않음 ----------
        {
            const { ctx, p } = await open();
            const r = await p.evaluate(async (stripSrc) => {
                const strip = (0, eval)('(' + stripSrc + ')'), key = LS_PREFIX + SAVE_SLOTS_KEY, out = {};
                let writes = 0; const set = Storage.prototype.setItem;
                Storage.prototype.setItem = function (k, v) { if (String(k) === key) writes++; return set.call(this, k, v); };
                const inp = document.getElementById('nationNameInput'); (inp.value += ' ✓', inp.dispatchEvent(new Event('input', { bubbles: true })));
                out.saved = saveActiveNow(true); out.writes1 = writes;
                const mine = JSON.parse(localStorage.getItem(key)).find(s => s.id === activeSlotId);
                out.stateEqual = strip(mine.state) === strip(getAppState());
                out.metaKeys = Object.keys(mine).filter(k => k !== 'state').sort().join(',');
                // 예전 방식(목록 전체를 읽어 고쳐 쓰기)으로 같은 상태를 쓴 결과와 견준다
                const quick = localStorage.getItem(key);
                const slots = loadSaveSlots(); slots.find(s => s.id === activeSlotId).state = JSON.parse(JSON.stringify(mine.state)); persistSaveSlots(slots);
                out.sameAsLegacy = localStorage.getItem(key) === quick;
                // 바뀐 게 없으면 자동저장은 저장소에 쓰지 않는다 (저장 시각만 다른 것은 "바뀐 것"이 아니다)
                writes = 0; await new Promise(r => setTimeout(r, 30));
                out.idleOk = saveActiveNow() && saveActiveNow(); out.idleWrites = writes;
                (inp.value += '!', inp.dispatchEvent(new Event('input', { bubbles: true }))); out.changedOk = saveActiveNow(); out.changedWrites = writes;
                out.name = inp.value; out.dirty = saveDirty;
                Storage.prototype.setItem = set;
                return out;
            }, strip);
            assert.deepEqual([r.saved, r.writes1, r.stateEqual, r.sameAsLegacy], [true, 1, true, true]);
            assert.equal(r.metaKeys, 'createdAt,id,isAutosave,name,savedAt');
            assert.deepEqual([r.idleOk, r.idleWrites, r.changedOk, r.changedWrites, r.dirty], [true, 0, true, 1, false]);
            await p.reload(); await p.waitForFunction(() => !!activeSlotId && saveSlotsChecked); await p.waitForTimeout(500);
            assert.equal(await p.evaluate(() => document.getElementById('nationNameInput').value), r.name);
            assert.match(await p.locator('#saveTabBar').innerText(), /서독/);
            await ctx.close();
            console.log('PASS: single-save write equals the legacy whole-list write, restores after reload, and idle autosave no longer rewrites an unchanged save');
        }

        // ---------- 2. 곧 저장(묶음 저장) ----------
        {
            const { ctx, p } = await open();
            const r = await p.evaluate(async () => {
                const key = LS_PREFIX + SAVE_SLOTS_KEY, out = {}, inp = document.getElementById('nationNameInput');
                let writes = 0; const set = Storage.prototype.setItem;
                Storage.prototype.setItem = function (k, v) { if (String(k) === key) writes++; return set.call(this, k, v); };
                const stored = () => JSON.parse(localStorage.getItem(key)).find(s => s.id === activeSlotId).state.config.nationName;
                const wait = ms => new Promise(r => setTimeout(r, ms));
                // 연달아 다섯 번 → 한 번만 쓴다
                for (let i = 0; i < 5; i++) { (inp.value = '묶음 ' + i, inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon(); await wait(20); }
                out.beforeDelay = [writes, saveSoonWaiting];
                await wait(900);
                out.afterDelay = [writes, saveSoonWaiting, stored()];
                // 기다리는 중에 떠나기 → 그 자리에서 마친다
                writes = 0; (inp.value = '떠나기 전', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon();
                let went = false; confirmSaveBeforeLeaving('?', () => { went = true; });
                out.leave = [went, writes, saveSoonWaiting, stored()];
                await wait(900); out.leaveNoExtra = writes;
                // 기다리는 중에 바로 저장 → 묶음 저장은 취소되고 더 새 상태가 남는다
                writes = 0; (inp.value = '먼저', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon(); (inp.value = '나중', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveNow(true);
                await wait(900); out.direct = [writes, stored()];
                // 압축을 기다리는 사이 새 요청 → 옛 상태로 덮지 않는다
                writes = 0; (inp.value = '옛', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon(0); await wait(1); (inp.value = '새', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon(0);
                await wait(900); out.race = [stored(), saveSoonWaiting];
                // 창을 가릴 때(pagehide) 기다리던 저장을 마친다
                writes = 0; (inp.value = '닫기 전', inp.dispatchEvent(new Event('input', { bubbles: true }))); saveActiveSoon(); window.dispatchEvent(new Event('pagehide'));
                out.hide = [writes, stored()];
                Storage.prototype.setItem = set;
                return out;
            });
            // 뒤에서 하는 압축(조각내어 넣기)은 무손실 — 조각 경계에 걸린 두 글자짜리 문자(이모지)도 그대로
            const zip = await p.evaluate(async () => {
                const step = 1 << 17, texts = ['', 'a', '가'.repeat(step - 1) + '😀' + 'b'.repeat(step - 2) + '🇰🇷' + '끝'.repeat(1000), 'x'.repeat(step - 1) + '😀'.repeat(step), JSON.stringify(getAppState()).repeat(3)];
                const out = [];
                for (const t of texts) out.push(HemiSlotStore.unzipText(await HemiSlotStore.zipText(t)) === t);
                return out;
            });
            assert.deepEqual(zip, [true, true, true, true, true]);
            assert.deepEqual(r.beforeDelay, [0, true]);
            assert.deepEqual(r.afterDelay, [1, false, '묶음 4']);
            assert.deepEqual(r.leave, [true, 1, false, '떠나기 전']); assert.equal(r.leaveNoExtra, 1);
            assert.deepEqual(r.direct, [1, '나중']);
            assert.deepEqual(r.race, ['새', false]);
            assert.deepEqual(r.hide, [1, '닫기 전']);
            await ctx.close();
            console.log('PASS: coalesced save writes once, finishes immediately when leaving/hiding, and never overwrites a newer state');
        }

        // ---------- 3. 데스크톱 세이브 폴더 다리 (가짜 앱 — 폴더는 sessionStorage에) ----------
        {
            const fake = () => {
                const calls = [], D = 'fakeDisk', read = () => JSON.parse(sessionStorage.getItem(D) || 'null'), save = d => sessionStorage.setItem(D, JSON.stringify(d));
                const bad = () => sessionStorage.getItem('fakeMode') === 'fail', no = { ok: false, code: 'busy', error: 'x' };
                const doPut = (ns, meta, state) => { if (bad()) return no; const d = read() || {}, l = d[ns] = d[ns] || [], m = JSON.parse(meta), i = l.findIndex(x => x.meta.id === m.id); if (i < 0) l.push({ meta: m, state }); else l[i] = { meta: m, state }; save(d); return { ok: true, value: {} }; };
                window.__desk = { calls, read, setMode: m => sessionStorage.setItem('fakeMode', m) };
                const ops = {
                    list: ns => { const d = read(); return { ok: true, value: { initialized: !!(d && d[ns]), slots: ((d && d[ns]) || []).map(x => ({ meta: { ...x.meta }, card: HemiSaveCard(JSON.parse(x.state)) })) } }; },
                    load: (ns, id) => ({ ok: true, value: (read()[ns].find(x => x.meta.id === id) || {}).state || null }), put: doPut,
                    write: (ns, text) => { const d = read() || {}; d[ns] = JSON.parse(text).map(({ state, ...meta }) => ({ meta, state: JSON.stringify(state) })); save(d); return { ok: true, value: {} }; },
                    rename: (ns, id, name) => { const d = read(); d[ns].find(x => x.meta.id === id).meta.name = name; save(d); return { ok: true, value: {} }; },
                    remove: (ns, ids) => { const d = read(); d[ns] = d[ns].filter(x => !ids.includes(x.meta.id)); save(d); return { ok: true, value: {} }; },
                };
                window.hemicycleDesktop = { saves: {
                    call: (what, ns, ...a) => { calls.push({ what, ns, a }); return bad() ? no : ops[what](ns, ...a); },
                    putLater: async (ns, meta, state) => { calls.push({ what: 'later', ns, a: [meta, state] }); return doPut(ns, meta, state); }, dir: () => '/fake',
                } };
            };
            const { ctx, p } = await open(fake);
            const type = v => p.evaluate(v => { const inp = document.getElementById('nationNameInput'); inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }, v);
            const r = await p.evaluate(async () => {
                const key = LS_PREFIX + SAVE_SLOTS_KEY, calls = window.__desk.calls, out = {}, inp = document.getElementById('nationNameInput'), set = v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); }, kinds = () => calls.map(c => c.what).join(',');
                out.raw = Object.keys(localStorage).filter(k => /SaveSlots$/.test(k)).length; // 브라우저 저장소에는 사본이 없다
                calls.length = 0; set('한 파일'); saveActiveNow(true); await new Promise(r => setTimeout(r, 50));
                out.one = kinds(); out.same = JSON.parse(calls[0].a[1]).config.nationName;
                calls.length = 0; renderSaveTabUI(); renderSaveSlotList(); out.draw = kinds(); // 목록을 그릴 때는 아무것도 읽지 않는다
                calls.length = 0; renameNamedSlot(activeSlotId, '새 이름'); out.rename = kinds(); out.usage = saveStorageUsageText();
                // 목록을 통째로 읽는 코드도 그대로 — 예전 방식으로 쓴 것과 같다
                const all = JSON.parse(localStorage.getItem(key)); out.compat = [all.length, all[0].name, all[0].state.config.nationName];
                return out;
            });
            assert.deepEqual([r.raw, r.one, r.same, r.draw, r.rename, r.compat], [0, 'later', '한 파일', '', 'rename', [1, '새 이름', '한 파일']]); assert.match(r.usage, /^\D*1\D*$/);
            // 뒤에서 한 저장이 실패하면 한 번 더 해 보고, 그래도 안 되면 알리고 "저장 전"으로 — 고쳐지면 다음 저장이 쓴다
            await p.evaluate(() => { __desk.setMode('fail'); __desk.calls.length = 0; }); await type('실패'); await p.evaluate(() => saveActiveNow(true)); await p.waitForFunction(() => saveDirty && HemiSaveFolder.lastErrorCode() === 'busy');
            assert.equal(await p.evaluate(() => __desk.calls.filter(c => c.what === 'later').length), 2); assert.ok(await p.evaluate(() => !storageFull && !!document.querySelector('.hemi-dialog-overlay')));
            await p.evaluate(() => { document.querySelector('.hemi-dialog-overlay button').click(); __desk.setMode('ok'); saveActiveNow(); }); await p.waitForFunction(() => !saveDirty && !HemiSaveFolder.lastErrorCode());
            // 다시 열면 그 세이브 하나만 읽는다. 시작 화면은 하나도 읽지 않는다
            await p.reload(); await p.waitForFunction(() => !!activeSlotId && saveSlotsChecked && parties.length > 3);
            assert.deepEqual(await p.evaluate(() => [document.getElementById('nationNameInput').value, __desk.calls.filter(c => c.what === 'load').length]), ['실패', 1]);
            await p.goto(base + '/index.html'); await p.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('continue'); });
            assert.equal(await p.locator('.sl-row').count(), 1); assert.ok(await p.locator('.sl-seats rect').count() > 1); assert.equal(await p.evaluate(() => __desk.calls.filter(c => c.what === 'load').length), 0);
            // 예전 판이 두던 사본은 지우고, 폴더를 쓸 수 없던 동안의 세이브는 폴더가 돌아오면 옮겨 담는다
            await p.evaluate(() => { __desk.setMode('fail'); }); await p.reload();
            await p.evaluate(() => { HemiSlotStore.addSlot(SAVE_SLOTS_KEY, { id: 'w1', name: '기다린 세이브', createdAt: '2026-01-01', savedAt: '2026-01-01' }, '{"config":{"nationName":"대기국"}}'); __desk.setMode('ok'); });
            await p.reload(); await p.evaluate(() => { openSaveSelectModal(); switchSaveSelectTab('continue'); });
            assert.deepEqual(await p.evaluate(() => [__desk.read()[''].map(x => x.meta.name).sort(), Object.keys(localStorage).filter(k => /SaveSlots$|hemiSavesWaiting:$/.test(k)).length]), [['기다린 세이브', '새 이름'], 0]);
            // 지우기
            await p.evaluate(() => deleteSaveFromMenu({ stopPropagation() {}, shiftKey: true }, 'w1')); assert.equal(await p.locator('.sl-row').count(), 1);
            await ctx.close();
            console.log('PASS: desktop bridge keeps no browser copy, reads only the opened save, writes one save at a time, retries and reports failures, and merges saves made while the folder was unavailable');
        }

        // ---------- 4. 안 보이는 목록은 보일 때 그린다 ----------
        {
            const { ctx, p } = await open();
            const html = id => p.evaluate(i => document.getElementById(i).innerHTML, id);
            const draw = { ideologyList: 'renderIdeologyList()', partyListHouse: "renderPartyList('house')", partyListSenate: "renderPartyList('senate')", coalitionList: 'renderCoalitions()', partyInfoList: 'renderPartyInfoList()' };
            const fresh = async id => { const before = await html(id); await p.evaluate(code => (0, eval)(code), draw[id]); await frame(p); return before === await html(id); };
            await p.evaluate(() => { switchSubTab('nation', 'symbol'); parties[3].name = '바뀐당'; ideologies[0].name = '바뀐이념'; refreshUI(); });
            await frame(p);
            assert.equal((await html('partyInfoList')).includes('바뀐당'), false); // 안 보이는 동안은 그리지 않는다
            await p.evaluate(() => document.getElementById('subTabParty').click()); await frame(p);
            assert.ok((await html('partyInfoList')).includes('바뀐당')); assert.ok(await fresh('partyInfoList'));
            await p.evaluate(() => { HemiPartyFile.open(parties[3].id, 'people'); }); await frame(p);
            assert.ok((await html('partyInfoList')).includes('updateLeaderField')); assert.ok(await fresh('partyInfoList'));
            await p.evaluate(() => switchSubTab('setup', 'ideology')); await frame(p);
            assert.ok((await html('ideologyList')).includes('바뀐이념')); assert.ok(await fresh('ideologyList'));
            await p.evaluate(() => switchSubTab('setup', 'settings')); await frame(p);
            assert.ok((await html('partyListHouse')).includes('바뀐당')); assert.ok(await fresh('partyListHouse'));
            await p.evaluate(() => { parties[3].name = '또바뀐당'; refreshUI(); document.getElementById('innerTabSetupSenate').click(); }); await frame(p);
            assert.ok((await html('partyListHouse')).includes('또바뀐당')); // 보이는 목록은 바로
            assert.ok(await fresh('partyListSenate'));
            await p.evaluate(() => switchSubTab('setup', 'coalition')); await frame(p);
            assert.ok(await fresh('coalitionList'));
            await ctx.close();
            console.log('PASS: hidden party/ideology/coalition lists are drawn when shown and match an immediate redraw');
        }
        assert.deepEqual(errors, []);
        console.log('PASS: no uncaught browser errors');
    } finally { await b.close(); }
})().catch(e => { console.error(e); process.exit(1); });
