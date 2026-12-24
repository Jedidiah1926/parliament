// ===== 설정 창 — 메인 메뉴와 게임 화면이 함께 쓴다. settings.html을 창(iframe, ?embed=1)으로 띄워 하던 화면을 떠나지 않는다 =====
// 테마 · 테마 색은 js/thememode.js · js/theme.js가 storage 이벤트로 바로 따라온다. 나머지는 부르는 화면이 hooks로 받는다:
//   window.HemiSettingsHooks = { open(), close(), language(code) } — language: 고른 언어로 이 화면을 다시 여는 방법 (없으면 바꾸고 새로고침 — js/settings-page.js)
(function () {
    'use strict';
    const LAYER = 'settingsPanelLayer';
    const hooks = () => window.HemiSettingsHooks || {};
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let back = null;

    function isOpen() { const ov = document.getElementById(LAYER); return !!ov && ov.style.display !== 'none'; }
    function open(section) {
        let ov = document.getElementById(LAYER);
        if (!ov) {
            ov = document.createElement('div');
            ov.id = LAYER;
            ov.className = 'settings-frame-overlay';
            ov.style.display = 'none';
            const title = esc(i18n('sim.tabBar.10')), closeText = esc(i18n('sim.main.2'));
            ov.innerHTML = `<div class="settings-frame-box" role="dialog" aria-modal="true" aria-label="${title}">
                <div class="settings-frame-head"><span>${title}</span><button data-ic type="button" class="settings-frame-close" title="${closeText}" aria-label="${closeText}">✕</button></div>
                <iframe class="settings-frame" aria-label="${title}" allow="fullscreen"></iframe>
            </div>`;
            ov.querySelector('.settings-frame-close').addEventListener('click', () => window.closeSettingsPanel());
            ov.addEventListener('mousedown', e => { if (e.target === ov) window.closeSettingsPanel(); });
            document.body.appendChild(ov);
        }
        if (!isOpen()) back = document.activeElement;
        if (hooks().open) hooks().open();
        ov.querySelector('iframe').src = 'settings.html?embed=1#' + (typeof section === 'string' ? section : 'theme');
        ov.style.display = '';
        ov.querySelector('.settings-frame-close').focus({ preventScroll: true });
        if (window.HemiThemeShow) window.HemiThemeShow.prepare();
    }
    function close() {
        if (!isOpen()) return;
        const ov = document.getElementById(LAYER);
        ov.style.display = 'none';
        ov.querySelector('iframe').src = 'about:blank';
        if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
        back = null;
        if (hooks().close) hooks().close();
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { e.stopImmediatePropagation(); window.closeSettingsPanel(); } }, true);

    window.openSettingsPanel = open;
    window.closeSettingsPanel = close;
})();
