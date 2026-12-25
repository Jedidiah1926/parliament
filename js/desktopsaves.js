// ===== 데스크톱 앱: 세이브를 저장 폴더의 .hemi 파일로 (electron/saves.js) =====
// 게임 코드(js/main.js · 시작 화면 · js/official.js)는 그대로 브라우저 저장소(localStorage)의 세이브 목록을 읽고 쓴다.
// 앱에서는 이 파일이 그 목록을 폴더와 맞춘다:
//   - 페이지를 열 때: 폴더의 세이브를 읽어 저장소의 목록을 덮는다 (폴더가 원본, 저장소는 작업용 사본)
//     처음 쓰는 폴더면 반대로 저장소에 있던 세이브를 폴더로 옮겨 담는다
//   - 세이브 목록을 저장할 때마다(setItem) 같은 내용을 폴더에도 쓴다 — 바뀐 세이브만 파일로, 지운 세이브는 휴지통으로
// 웹 버전(window.hemicycleDesktop 없음)에서는 아무것도 하지 않는다. 다른 게임 스크립트보다 먼저 읽어야 한다.
(function () {
    'use strict';
    const api = window.hemicycleDesktop && window.hemicycleDesktop.saves;
    if (!api) return;
    const SLOTS = 'hemiParliamentSaveSlots';
    const KEY_RE = /^(hemicycleTeaserV2-\d{2}:|hemicycleLogo:)?hemiParliamentSaveSlots$/;
    let ls;
    try { ls = window.localStorage; } catch (e) { return; }
    const origSet = Storage.prototype.setItem, origRemove = Storage.prototype.removeItem;
    let lastError = null;

    // 이 화면이 쓰는 저장 공간 (js/main.js LS_PREFIX와 같은 규칙) — 시작 화면은 본 게임 + (개발자 모드면) 미리보기 세이브도 보여 준다
    const root = document.documentElement;
    const mode = root.getAttribute('data-app-mode');
    const spaces = [];
    if (mode === 'teaser') spaces.push(`hemicycleTeaserV2-${root.getAttribute('data-teaser') || '69'}:`);
    else {
        spaces.push('');
        ['61', '62', '63', '64', '65', '66', '67', '68', '69', '73', '74', '75', '76', '77', '78'].forEach(id => spaces.push(`hemicycleTeaserV2-${id}:`)); // 없앤 1.6.1 ~ 1.6.9 · 1.7.3 ~ 1.7.8 미리보기의 세이브 — 시작 화면이 본 게임 세이브로 옮긴다 (index.html)
        if (window.HemiDev && window.HemiDev.anyOn()) window.HemiDev.teasers.forEach(t => spaces.push(`hemicycleTeaserV2-${t.id}:`));
    }

    // 오류 글 — 앱(electron/saves.js)은 원인 code만 넘기고, 글자는 고른 언어 팩의 common.saveFolder.<code>로.
    // 이 파일은 main.html에서 번역 엔진(js/lang.js)보다 먼저 읽히므로, 글자는 보여 줄 때 만든다
    const has = key => !!(window.HemiLang && window.HemiLang.has && window.HemiLang.has(key));
    const say = (key, vars) => (typeof window.i18n === 'function' ? window.i18n(key, vars) : key);
    const reasonOf = err => {
        if (!err) return '';
        const key = 'common.saveFolder.' + (err.code || 'failed');
        return say(has(key) ? key : 'common.saveFolder.failed');
    };
    const errOf = (r, fallback) => ({ code: (r && r.code) || fallback || 'failed', detail: (r && r.error) || '' });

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

    function push(ns, text) {
        let r;
        try { r = api.write(ns, text); } catch (e) { r = { ok: false, error: String(e && e.message || e) }; }
        if (!r || !r.ok) { lastError = errOf(r); console.warn('[세이브 폴더] 저장 실패:', lastError.code, lastError.detail); notify('write'); }
        else { lastError = null; notified = ''; }
        return r;
    }

    // 열 때: 폴더 → 저장소
    spaces.forEach(ns => {
        const key = ns + SLOTS;
        let r;
        try { r = api.read(ns); } catch (e) { r = null; }
        if (!r || r.error || !Array.isArray(r.slots)) { if (r && r.error) { lastError = errOf(r); console.warn('[세이브 폴더] 읽기 실패:', lastError.code, lastError.detail); notify('read'); } return; }
        if (!r.initialized) {
            // 처음 쓰는 폴더 — 지금까지 앱 저장소에 있던 세이브를 폴더로
            let local = null;
            try { local = ls.getItem(key); } catch (e) { /* 없음 */ }
            push(ns, local || '[]');
            return;
        }
        try { origSet.call(ls, key, JSON.stringify(r.slots)); }
        catch (e) { lastError = { code: 'tooBig', detail: String(e && e.message || e) }; console.warn('[세이브 폴더] 저장소에 담지 못함:', e); notify('read'); }
    });

    // 저장할 때: 저장소 → 폴더
    Storage.prototype.setItem = function (k, v) {
        origSet.call(this, k, v);
        if (this !== ls || !KEY_RE.test(String(k))) return;
        const ns = String(k).slice(0, -SLOTS.length);
        // 세이브 하나의 상태만 바뀐 저장(js/slotstore.js updateSlot)이면 그 파일 하나만 쓰게 한다 — 안 되면(이름 바뀜 · 예전 앱 등) 아래 전체 쓰기로
        const one = api.writeSlot && window.HemiSlotStore && window.HemiSlotStore.updating && window.HemiSlotStore.updating(String(k), v);
        if (one && one.meta && typeof one.json === 'string' && api.writeSlotAsync) {
            // 논블로킹 (v1.7.2) — 압축 · 파일 쓰기는 앱이 뒤에서 한다. 게임은 기다리지 않고 바로 이어진다.
            // 그 파일 하나로 안 되는 경우(fallback)는 그때의 최신 목록으로 전체 쓰기를 한다
            const key = String(k);
            const fallback = () => { let cur = null; try { cur = ls.getItem(key); } catch (e) { /* 없음 */ } if (cur != null) push(ns, cur); };
            api.writeSlotAsync(ns, JSON.stringify(one.meta), one.json).then(r => {
                if (r && r.ok) { lastError = null; notified = ''; return; }
                fallback();
            }, fallback);
            return;
        }
        if (one && one.meta && typeof one.json === 'string') {
            let r = null;
            try { r = api.writeSlot(ns, JSON.stringify(one.meta), one.json); } catch (e) { r = null; }
            if (r && r.ok) { lastError = null; notified = ''; return; }
        }
        push(ns, String(v));
    };
    Storage.prototype.removeItem = function (k) {
        origRemove.call(this, k);
        if (this === ls && KEY_RE.test(String(k))) push(String(k).slice(0, -SLOTS.length), '[]');
    };

    window.HemiSaveFolder = { dir: () => { try { return api.dir(); } catch (e) { return ''; } }, lastError: () => (lastError ? reasonOf(lastError) : null), lastErrorCode: () => (lastError ? lastError.code : null) };
})();
