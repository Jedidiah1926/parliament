// ===== 데스크톱 앱: 세이브를 저장 폴더에서 바로 (electron/saves.js) =====
// 앱에서는 저장 폴더가 원본이고 페이지에는 사본을 두지 않는다. 이 파일이 세이브 목록을 다루는 함수(window.HemiSlotStore)를 폴더 것으로 바꾼다:
//   목록(metas · cards)은 이름 · 날짜 · 국기 · 의석만, 여는 세이브 하나만 stateJson으로 읽고, 저장은 그 세이브 하나만 쓴다.
//   예전에는 화면을 옮길 때마다 모든 세이브를 브라우저 저장소에 통째로 복사해서, 세이브가 많을수록 화면을 여는 데 몇 초씩 걸렸다 (v1.7.8-obt.8에서 고침).
// localStorage의 세이브 목록(getItem · setItem)을 직접 읽고 쓰는 코드도 그대로 돈다 — 그때만 모든 세이브를 모아 준다 (느리니 새 코드는 쓰지 말 것).
// 폴더를 쓸 수 없으면(권한 · 빠진 드라이브) 웹 버전처럼 브라우저 저장소에 두었다가, 폴더를 다시 쓸 수 있을 때 옮겨 담는다.
// 웹 버전(window.hemicycleDesktop 없음)에서는 아무것도 하지 않는다. js/slotstore.js 바로 뒤, 다른 게임 스크립트보다 먼저 읽어야 한다.
(function () {
    'use strict';
    const api = window.hemicycleDesktop && window.hemicycleDesktop.saves, web = window.HemiSlotStore;
    if (!api || !web) return;
    const SLOTS = 'hemiParliamentSaveSlots', LOCAL = 'hemiSavesWaiting:'; // LOCAL + 저장 공간: 브라우저 저장소에만 있는 세이브가 있다는 표시
    const KEY_RE = /^(hemicycleTeaserV2-\d{2}:|hemicycleLogo:)?hemiParliamentSaveSlots$/;
    const ls = window.localStorage, S = Storage.prototype, webGet = S.getItem, webSet = S.setItem, webRemove = S.removeItem;
    let lastError = null;

    // 오류 글 — 앱(electron/saves.js)은 원인 code만 넘기고, 글자는 고른 언어 팩의 common.saveFolder.<code>로.
    // 이 파일은 main.html에서 번역 엔진(js/lang.js)보다 먼저 읽히므로, 글자는 보여 줄 때 만든다
    const has = key => !!(window.HemiLang && window.HemiLang.has && window.HemiLang.has(key));
    const say = (key, vars) => (typeof window.i18n === 'function' ? window.i18n(key, vars) : key);
    const reasonOf = err => {
        if (!err) return '';
        const key = 'common.saveFolder.' + (err.code || 'failed');
        return say(has(key) ? key : 'common.saveFolder.failed');
    };

    // 저장 · 읽기에 실패하면 한 번 알린다 (테마 창 — js/dialogs.js). 같은 원인은 다시 묻지 않고, 저장이 되면 다시 알릴 수 있게
    let notified = '';
    function notify(kind) {
        const err = lastError;
        if (!err || notified === kind + ':' + err.code) return;
        notified = kind + ':' + err.code;
        const show = () => {
            const msg = say(kind === 'read' ? 'common.saveFolder.readAlert' : 'common.saveFolder.writeAlert', { reason: reasonOf(err) });
            if (window.HemiUI && window.HemiUI.alert) window.HemiUI.alert(msg, { tone: 'danger', title: say('common.saveFolder.title') });
            else console.warn('[세이브 폴더]', msg);
        };
        // 번역 팩 · 대화상자가 준비된 뒤에 (페이지를 여는 중에 난 오류)
        let waits = 0; // 언어 팩을 못 읽어도 3초 뒤에는 알린다
        const ready = () => (window.HemiLang && window.HemiLang.ready === false && waits++ < 30 ? setTimeout(ready, 100) : show());
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
        else ready();
    }
    const failed = (r, kind) => { lastError = { code: (r && r.code) || 'failed', detail: (r && r.error) || '' }; console.warn('[세이브 폴더]', kind, lastError.code, lastError.detail); if (kind) notify(kind); return r; };
    const fine = () => { lastError = null; notified = ''; };
    function call(what, ns, ...args) {
        try { return api.call(what, ns, ...args) || { ok: false }; }
        catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    }

    // ---- 저장 공간마다의 목록 ---- 처음 볼 때 한 번 읽는다. 값: [{ meta, card }] 또는 null(폴더를 쓸 수 없어 브라우저 저장소로)
    const tables = new Map();
    const nsOf = key => key.slice(0, -SLOTS.length);
    const rawWeb = key => { try { return webGet.call(ls, key); } catch (e) { return null; } };
    function table(key) {
        const ns = nsOf(key);
        if (tables.has(ns)) return tables.get(ns);
        const flag = LOCAL + ns;
        let r = call('list', ns), kind = 'read';
        if (r.ok && !r.value.initialized) {
            // 처음 쓰는 폴더 — 지금까지 브라우저 저장소에 있던 세이브를 폴더로
            let old = [];
            try { old = JSON.parse(rawWeb(key) || '[]'); } catch (e) { /* 읽을 수 없는 기록 */ }
            if (!Array.isArray(old)) old = [];
            web.tidy(old);
            kind = 'write'; r = call('write', ns, JSON.stringify(old));
            if (r.ok) r = call('list', ns);
        }
        if (!r.ok) {
            failed(r, kind);
            try { webSet.call(ls, flag, '1'); } catch (e) { /* 저장 공간 없음 */ }
            tables.set(ns, null);
            return null;
        }
        // 폴더를 쓸 수 없던 동안 브라우저 저장소에 둔 세이브를 옮겨 담는다 — 폴더에 없거나 더 최근인 것만. 하나라도 못 옮기면 그대로 두고 다음에 다시
        if (rawWeb(flag) && rawWeb(key)) {
            const at = new Map(r.value.slots.map(s => [s.meta.id, new Date(s.meta.savedAt || 0)]));
            const waiting = (web.metas(key) || []).filter(m => m.id && (!at.has(m.id) || new Date(m.savedAt || 0) > at.get(m.id)));
            const left = waiting.filter(m => { const text = web.stateJson(key, m.id); return text != null && !call('put', ns, JSON.stringify(m), text).ok; });
            if (left.length) failed(null, 'write');
            else { webRemove.call(ls, flag); webRemove.call(ls, key); }
            r = call('list', ns);
            if (!r.ok) { failed(r, 'read'); tables.set(ns, null); return null; }
        } else { webRemove.call(ls, flag); webRemove.call(ls, key); } // 예전 판이 두던 사본 (폴더와 같은 내용)
        tables.set(ns, r.value.slots);
        return r.value.slots;
    }
    const find = (t, id) => t.find(s => s.meta.id === id);
    function load(ns, id) {
        const r = call('load', ns, id);
        if (!r.ok) failed(r);
        return r.ok ? r.value : null;
    }

    // ---- 하나씩 ---- 늘 하는 저장은 앱이 뒤에서 쓴다 (게임은 기다리지 않는다). 안 되면 잠깐 뒤 한 번 더 (백신 · 클라우드 동기화가 잡고 있던 경우)
    const turn = new Map();
    function putLater(ns, id, meta, text, again) {
        const k = ns + '|' + id, n = (turn.get(k) || 0) + 1;
        turn.set(k, n);
        api.putLater(ns, meta, text).catch(e => ({ ok: false, error: String(e && e.message || e) })).then(r => {
            if (r && r.ok) { fine(); return; }
            if (turn.get(k) !== n) return; // 그새 더 새 내용을 저장했다
            if (!again) { setTimeout(() => { if (turn.get(k) === n) putLater(ns, id, meta, text, true); }, 600); return; }
            failed(r, 'write');
            window.dispatchEvent(new CustomEvent('hemi-save-failed', { detail: { id } }));
        });
    }
    const folder = {
        metas: (t) => t.map(s => ({ ...s.meta })),
        cards(t, key) {
            if (t.some(s => !s.card)) { tables.delete(nsOf(key)); t = table(key); } // 이 화면에서 새로 만들거나 저장한 세이브 — 다시 읽는다
            return (t || []).map(s => ({ meta: { ...s.meta }, card: s.card }));
        },
        stateJson: (t, key, id) => (find(t, id) ? load(nsOf(key), id) : null),
        updateSlot(t, key, id, patch, text) {
            const s = find(t, id);
            if (typeof text !== 'string') return null;
            if (!s) return 'missing';
            s.meta = { ...s.meta, ...(patch || {}) }; s.card = null;
            putLater(nsOf(key), id, JSON.stringify(s.meta), text);
            return 'ok';
        },
        addSlot(t, key, meta, text) {
            const r = call('put', nsOf(key), JSON.stringify(meta), text);
            if (!r.ok) { failed(r, 'write'); throw new Error('save folder: ' + lastError.code); }
            fine();
            t.push({ meta: { ...meta }, card: null });
            return true;
        },
        renameSlot(t, key, id, name) {
            const s = find(t, id), r = s ? call('rename', nsOf(key), id, name) : null;
            if (!r || !r.ok) { if (r) failed(r, 'write'); return false; }
            s.meta = { ...s.meta, name };
            return true;
        },
        removeSlot(t, key, id) {
            const r = call('remove', nsOf(key), [id]);
            if (!r.ok) { failed(r, 'write'); return false; }
            const i = t.findIndex(s => s.meta.id === id); if (i >= 0) t.splice(i, 1);
            turn.delete(nsOf(key) + '|' + id);
            return true;
        },
        prepack: () => Promise.resolve(false), // 앱에서는 압축하지 않는다
        storedLength: () => null,              // 디스크라 한도가 없다
    };
    const store = { ...web, inFolder: key => !!table(String(key)) };
    Object.keys(folder).forEach(k => { store[k] = (key, ...args) => { const t = table(String(key)); return t ? folder[k](t, String(key), ...args) : web[k](key, ...args); }; });
    window.HemiSlotStore = store;

    // ---- 목록을 통째로 읽고 쓰는 코드를 위해 ----
    const ours = (box, k) => box === ls && KEY_RE.test(k) && !!table(k);
    S.getItem = function (k) {
        k = String(k);
        if (!ours(this, k)) return webGet.call(this, k);
        return '[' + table(k).map(s => { const text = load(nsOf(k), s.meta.id), head = JSON.stringify(s.meta); return text == null ? head : `${head.slice(0, -1)},"state":${text}}`; }).join(',') + ']';
    };
    const writeAll = (k, text) => {
        const r = call('write', nsOf(k), text);
        tables.delete(nsOf(k));
        if (!r.ok) { failed(r, 'write'); throw new Error('save folder: ' + lastError.code); }
        fine();
    };
    S.setItem = function (k, v) { if (ours(this, String(k))) writeAll(String(k), String(v)); else webSet.call(this, k, v); };
    S.removeItem = function (k) { if (ours(this, String(k))) writeAll(String(k), '[]'); else webRemove.call(this, k); };

    window.HemiSaveFolder = { dir: () => { try { return api.dir(); } catch (e) { return ''; } }, lastError: () => (lastError ? reasonOf(lastError) : null), lastErrorCode: () => (lastError ? lastError.code : null) };
})();
