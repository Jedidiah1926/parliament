// ===== 설정 창 · 로드맵 창 — 화면을 떠나지 않게 settings.html · roadmap.html을 창(iframe, ?embed=1)으로 띄운다 =====
// 설정: 메인 메뉴와 게임 화면이 함께 쓴다. 테마 · 테마 색은 js/thememode.js · js/theme.js가 storage 이벤트로 바로 따라온다. 나머지는 부르는 화면이 hooks로 받는다:
//   window.HemiSettingsHooks = { open(), close(), language(code) } — language: 고른 언어로 이 화면을 다시 여는 방법 (없으면 바꾸고 새로고침 — js/settings-page.js)
(function () {
    'use strict';
    const hooks = () => window.HemiSettingsHooks || {};
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // id: 층의 id, titleKey: 제목 키, closer: 닫을 때 부를 전역 함수 이름 (게임 화면이 감싸 쓸 수 있게 이름으로 부른다)
    function frameWindow({ id, titleKey, closer, wide, onOpen, onClose }) {
        let back = null;
        const isOpen = () => { const ov = document.getElementById(id); return !!ov && ov.style.display !== 'none'; };
        function open(src) {
            let ov = document.getElementById(id);
            if (!ov) {
                ov = document.createElement('div');
                ov.id = id;
                ov.className = 'settings-frame-overlay';
                ov.style.display = 'none';
                const title = esc(i18n(titleKey)), closeText = esc(i18n('sim.main.2'));
                ov.innerHTML = `<div class="settings-frame-box${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${title}">
                <div class="settings-frame-head"><span>${title}</span><button data-ic type="button" class="settings-frame-close" title="${closeText}" aria-label="${closeText}">✕</button></div>
                <iframe class="settings-frame" aria-label="${title}" allow="fullscreen"></iframe>
            </div>`;
                ov.querySelector('.settings-frame-close').addEventListener('click', () => window[closer]());
                ov.addEventListener('mousedown', e => { if (e.target === ov) window[closer](); });
                document.body.appendChild(ov);
            }
            if (!isOpen()) back = document.activeElement;
            if (onOpen) onOpen();
            ov.querySelector('iframe').src = src;
            ov.style.display = '';
            ov.querySelector('.settings-frame-close').focus({ preventScroll: true });
        }
        function close() {
            if (!isOpen()) return;
            const ov = document.getElementById(id);
            ov.style.display = 'none';
            ov.querySelector('iframe').src = 'about:blank';
            if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
            back = null;
            if (onClose) onClose();
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { e.stopImmediatePropagation(); window[closer](); } }, true);
        return { open, close };
    }

    const settings = frameWindow({ id: 'settingsPanelLayer', titleKey: 'sim.tabBar.10', closer: 'closeSettingsPanel', onOpen() { if (hooks().open) hooks().open(); }, onClose() { if (hooks().close) hooks().close(); } });
    // scope: 'game' 이 게임의 진행 · 연출도 정할 수 있게 (게임 화면이면 저절로) · 'new' 새 게임의 진행 · 연출만 (시작하기 창)
    window.openSettingsPanel = (section, scope) => { const inGame = typeof window.getAppState === 'function' && !document.body.classList.contains('no-open-tab'), sc = scope === 'new' || inGame ? `&for=${scope === 'new' ? 'new' : 'game'}` : ''; settings.open(`settings.html?embed=1${sc}#` + (typeof section === 'string' ? section : 'theme')); const t = i18n(scope === 'new' ? 'saveSelect.play' : 'sim.tabBar.10'), box = document.querySelector('#settingsPanelLayer .settings-frame-box'); box.querySelector('.settings-frame-head span').textContent = t; box.setAttribute('aria-label', t); if (window.HemiThemeShow) window.HemiThemeShow.prepare(); };
    window.closeSettingsPanel = settings.close;

    const roadmap = frameWindow({ id: 'roadmapLayer', titleKey: 'home.menu.roadmap', closer: 'closeRoadmap', wide: true });
    window.openRoadmap = () => roadmap.open('roadmap.html?embed=1');
    window.closeRoadmap = roadmap.close;
})();
