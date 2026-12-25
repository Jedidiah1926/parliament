// 개발자 모드 — 설정 › 기타 설정에서 개발자 코드를 넣으면 켜지고, 켜져 있어야 티저(teaserNN) 화면을 열 수 있다 (지금은 teaser79 — 1.7.9 미리보기).
// 코드는 원문 대신 해시로만 비교한다. 정적 페이지라 진짜 보안은 아니고, 미리보기를 일반 사용자에게 숨기는 용도.
// main.html(과 그 복사본인 티저 페이지)은 <head>에서 이 파일을 먼저 읽는다 — 티저 페이지(<html data-app-mode="teaser">)는 개발자 모드가 아니면 설정 화면으로 돌려보내고,
// 본 게임은 튜토리얼의 "미리보기" 과정(1.6.2 ~ 1.6.4) 잠금을 푸는 데 HemiDev.isOn()을 쓴다.
// 디버그 모드(설정 › 기타 설정) — "숨겨진 정부 형태 보이기"를 켜면 내각 › 정부 형태 · 권한의 정부 형태에
// 이벤트로만 들어가던 숨겨진 정부 형태(1.6.2 군정 · 1.6.3 당-국가 체제 · 1.6.6 전제군주정) 버튼이 나와 바로 바꿀 수 있다.
// 각 기능 파일(js/coup.js · js/revolution.js · js/royal.js)이 HemiDev.hiddenGov.register로 버튼을 등록한다.
(function () {
    'use strict';
    const KEY = 'hemicycleDevMode';
    const CODE_HASH = '22zsze7nlqm';
    // 열 수 있는 티저 — { id, file, title, note } (1.6.9 경제 미리보기와 그 전용 코드는 1.6.9가 본 게임에 들어가며 없앰)
    // 글자(title · note)는 언어 팩(js/lang.js)이 이 파일보다 늦게 오므로 getter로 적는다
    const TEASERS = ['79'].map(id => ({ id, ver: '1.7.' + id[1], file: `teaser${id}.html`, get title() { return i18n('sim.devmode.teaser', { ver: this.ver }); }, get note() { return i18n(`sim.devmode.note${id}`); } }));

    // cyrb53 — 짧은 53비트 문자열 해시
    function hash(str, seed = 1926) {
        let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
        for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    }
    function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function safeSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
    function safeDel(k) { try { localStorage.removeItem(k); } catch (e) { /* 저장 공간을 쓸 수 없는 환경 */ } }

    // Steam 데모 빌드(tools/build-demo.js가 window.HEMI_BUILD.demo를 켬)에는 미리보기 화면이 없으므로 개발자 모드도 없음
    const DEMO = !!(window.HEMI_BUILD && window.HEMI_BUILD.demo);
    const isOn = () => !DEMO && safeGet(KEY) === CODE_HASH;
    // 'full'(개발자 모드) · null
    const access = () => (isOn() ? 'full' : null);
    const anyOn = () => !!access();
    const canOpen = () => access() === 'full';
    // 코드가 맞으면 켜고 true — 대소문자 · 앞뒤 공백은 따지지 않는다 (휴대폰 자동 대문자 대비)
    function unlock(code) {
        if (DEMO) return false;
        const h = hash(String(code || '').trim().toLowerCase());
        if (h === CODE_HASH) return safeSet(KEY, CODE_HASH);
        return false;
    }
    function lock() { safeDel(KEY); }

    // ---- 디버그 모드: 숨겨진 정부 형태 보이기/숨기기 ----
    const DEBUG_HIDDEN_GOV_KEY = 'hemicycleDebugHiddenGov';
    const debug = {
        hiddenGov: () => safeGet(DEBUG_HIDDEN_GOV_KEY) === '1',
        setHiddenGov(on) { if (on) safeSet(DEBUG_HIDDEN_GOV_KEY, '1'); else safeDel(DEBUG_HIDDEN_GOV_KEY); renderHiddenGov(); },
    };
    //   def: { id, label, version, isActive: () => bool, enter: () => void } — version 순으로 정부 형태 버튼 아래에 붙는다
    const hiddenGovDefs = [];
    function renderHiddenGov() {
        const anchor = document.getElementById('govTypePresidentialBtn');
        const group = anchor && anchor.parentElement;
        if (!group) return;
        let box = document.getElementById('hiddenGovTypeBox');
        if (!debug.hiddenGov() || !hiddenGovDefs.length) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement('div');
            box.id = 'hiddenGovTypeBox';
            box.style.marginTop = '10px';
            group.parentElement.insertBefore(box, group.nextSibling);
        }
        box.innerHTML = `<label style="color:#888;font-size:0.8rem;margin-bottom:6px;display:block;">${escapeHtmlText(i18n('sim.devmode.1'))}</label>`
            + '<div class="system-radio-group" style="flex-direction:column;"></div>';
        const list = box.lastChild;
        hiddenGovDefs.slice().sort((a, b) => String(a.version).localeCompare(String(b.version), undefined, { numeric: true })).forEach(d => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'system-radio-btn';
            b.id = 'govTypeHidden-' + d.id;
            let active = false;
            try { active = !!d.isActive(); } catch (e) { /* 화면 준비 전 */ }
            b.classList.toggle('active', active);
            b.textContent = `${d.label} (${d.version})`;
            b.onclick = () => d.enter();
            list.appendChild(b);
        });
    }
    const hiddenGov = {
        register(def) {
            const i = hiddenGovDefs.findIndex(d => d.id === def.id);
            if (i >= 0) hiddenGovDefs[i] = def; else hiddenGovDefs.push(def);
            renderHiddenGov();
        },
        render: renderHiddenGov,
    };

    // 미리보기 조건 · 효과를 쓴 이야기라면 필요한 버전 (js/preview/rules.js를 읽은 화면에서만 안다. 본편에 있는 조건 · 효과에는 ver가 없다)
    function usedVer(data) {
        const R = window.HemiFeatureRules; let ver = data && Array.isArray(data.scripts) && data.scripts.some(s => s && s.code && !s.off) ? '1.7.9' : ''; if (!R) return ver; // 스크립트는 1.7.9부터
        const walk = x => { if (!x || typeof x !== 'object') return; Object.entries(x).forEach(([k, v]) => { if (!Array.isArray(x)) [['cond', R.COND], ['eff', R.EFF]].forEach(([kind, t]) => { if (Object.prototype.hasOwnProperty.call(t, k) && t[k].ver && !R.check(k, v, kind) && t[k].ver > ver) ver = t[k].ver; }); if (k !== 'state') walk(v); }); };
        walk(data); return ver;
    }
    // 시나리오 · 챌린지 편집기와 메인 화면 (<script src="js/devmode.js" data-rules>) — 개발자 모드가 켜져 있을 때만 미리보기 조건 · 효과 표를 이어서 읽는다
    if (document.currentScript && document.currentScript.hasAttribute('data-rules') && isOn()) document.write('<script src="lang/preview.js"><\/script><script src="js/preview/rules.js"><\/script>');

    // 만들기 화면들 (data-studio) — 새 메이커로 가는 단추
    if (document.currentScript && document.currentScript.hasAttribute('data-studio') && isOn()) document.write((document.currentScript.hasAttribute('data-rules') ? '' : '<script src="lang/preview.js"><\/script>') + '<script src="js/preview/entry.js"><\/script>');

    window.HemiDev = { isOn, anyOn, access, canOpen, unlock, lock, demo: DEMO, debug, hiddenGov,
        // 열 수 있는 티저 (개발자 모드면 전부)
        pageFor: ver => { const t = TEASERS.find(x => x.ver === ver); return t ? t.file : ''; },
        // 이야기(시나리오 · 챌린지)를 열 화면 — 미리보기 조건 · 효과를 썼으면 그 기능이 있는 미리보기, 아니면 본편
        playPage: data => { const v = usedVer(data), want = window.HemiDev.target; return (isOn() && (TEASERS.find(x => x.ver === v && !(want && want.ver > v)) || want) || { file: 'main.html' }).file; }, usedVer,
        target: null, // 시작 화면이 미리보기의 세이브를 고르는 중이면 그 티저 (index.html?teaser=79)
        // 미리보기의 세이브를 고르는 곳 — 저장 공간이 따로라 처음에는 세이브가 없다. 있으면 바로 그 화면으로
        pickUrl: id => `index.html?teaser=${id}#saves`,
        entry: t => { try { const ns = `hemicycleTeaserV2-${t.id}:`, disk = window.hemicycleDesktop && window.hemicycleDesktop.saves; if (disk ? disk.call('list', ns).value.slots.length : JSON.parse(localStorage.getItem(ns + 'hemiParliamentSaveSlots') || '[]').some(s => s && s.id && !s.isAutosave)) return t.file; } catch (e) { /* 읽지 못하면 고르는 곳으로 */ } return window.HemiDev.pickUrl(t.id); },
        // 세이브(글자)를 복사본으로 넘겨 그 티저 화면에서 연다 — 원본은 그대로. open: 열리면 보여 줄 탭의 id
        async openCopy(file, name, text, open) {
            ['hemiBootPresetId', 'hemiBootNewSaveName', 'hemiBootLoadSlotId', 'hemiBootImportedStateJSON', 'hemiBootImportedName', 'hemiBootImportPending'].forEach(k => sessionStorage.removeItem(k));
            try { sessionStorage.setItem('hemiBootImportedStateJSON', text); sessionStorage.setItem('hemiBootImportedName', name); }
            catch (e) { sessionStorage.removeItem('hemiBootImportedStateJSON'); await window.HemiFile.stash('bootImport', { name, text }); sessionStorage.setItem('hemiBootImportPending', '1'); }
            try { if (open) sessionStorage.setItem('hemiPreviewOpenTab', open); else sessionStorage.removeItem('hemiPreviewOpenTab'); } catch (e) { /* 탭만 안 열린다 */ }
            location.href = file;
        },
        get teasers() { return DEMO ? [] : TEASERS.filter(t => canOpen(t.id)); } };

    // 티저 페이지 잠금 — 개발자 모드가 아니면 설정 › 기타 설정으로
    const root = document.documentElement;
    if (root.getAttribute('data-app-mode') === 'teaser' && !canOpen(root.getAttribute('data-teaser') || '')) {
        const id = root.getAttribute('data-teaser') || '';
        root.style.visibility = 'hidden';
        location.replace('settings.html?locked=' + encodeURIComponent(id) + '#etc');
    }
})();
