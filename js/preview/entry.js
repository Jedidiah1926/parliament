// ===== 새 메이커로 가는 단추 (1.7.9 미리보기) =====
// 만들기 로비 · 시나리오 메이커 · 챌린지 메이커에 붙는다. js/devmode.js가 개발자 모드일 때만 읽는다 (<script src="js/devmode.js" data-studio>).
/* global i18n */
(function () {
    'use strict';
    const L = k => i18n('pv.studio.' + k), url = (kind, id) => `studio.html?kind=${kind}` + (id ? '&item=' + encodeURIComponent(id) : '&new=1'), kindOf = href => (/challenge\.html/.test(href) ? 'challenge' : 'campaign');
    const link = (text, href, cls = '') => { const a = document.createElement('a'); a.className = 'scn-btn ' + cls; a.href = href; a.textContent = text; a.dataset.studio = ''; return a; };
    function start() {
        const lib = document.querySelector('.maker-library'), list = document.getElementById('makerProjects');
        if (lib) {
            const s = document.createElement('section'), t = document.createElement('h2'), n = document.createElement('p'), r = document.createElement('div'); s.className = 'scn-card'; s.dataset.studioEntry = ''; t.className = 'scn-h'; t.textContent = L('enter'); n.className = 'scn-dim'; n.textContent = L('enterNote'); r.className = 'scn-row';
            r.append(link(`${L('kind_campaign')} ↗`, url('campaign'), 'scn-primary'), link(`${L('kind_challenge')} ↗`, url('challenge'), 'scn-primary')); t.style.margin = n.style.margin = 0; s.append(t, n, r); lib.before(s);
            const each = () => list.querySelectorAll('a[href*="scenario.html?"], a[href*="challenge.html?"]').forEach(a => { const id = new URL(a.href).searchParams.get('item'); if (id && !a.parentElement.querySelector('[data-studio]')) a.after(link(L('enterShort'), url(kindOf(a.href), id))); });
            new MutationObserver(each).observe(list, { childList: true }); each(); return;
        }
        const back = document.querySelector('.scn-head .scn-back'), kind = kindOf(location.pathname); if (!back) return; const a = link(L('enterShort'), url(kind)); back.after(a);
        // 고친 것이 저장된 뒤에 넘어간다 (편집기의 자동 저장은 0.6초)
        a.addEventListener('click', e => { e.preventDefault(); a.setAttribute('aria-disabled', 'true'); setTimeout(() => { let id = new URLSearchParams(location.search).get('item'); try { id = localStorage.getItem(window.HemiMakerStore.types[kind].last) || id; } catch (x) { /* 주소의 것 */ } location.href = url(kind, id); }, 800); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
