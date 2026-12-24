// ===== 메뉴 간단 / 전체 — 새 세이브를 어느 쪽으로 열지 =====
// 시작하기 창의 "새로 시작"(index.html)에서 고르고, 게임 화면이 새 세이브를 만들 때 읽는다. 그다음부터는 세이브마다 따로 기억한다
// (js/main.js menuMode → state.ui.menuMode, 바꾸는 단추는 사이드바 js/sidenav.js).
// 처음 설치한 사람은 간단, 이미 쓰던 사람(사이드바 접힘 기록이 있음)은 전체에서 시작한다
(function () {
    'use strict';
    const KEY = 'hemiMenuMode';
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const clean = m => (m === 'simple' || m === 'full' ? m : null);
    const first = get('hemiSideNavCollapsed') == null ? 'simple' : 'full'; // 게임 화면이 접힘 기록을 새로 쓰기 전에 읽는다
    window.HemiMenuMode = {
        clean,
        get next() { return clean(get(KEY)) || first; },
        set next(m) { try { localStorage.setItem(KEY, clean(m) || first); } catch (e) { /* 저장 불가 환경 */ } },
    };
    if (!clean(get(KEY))) window.HemiMenuMode.next = first; // 한 번 정해지면 그대로
})();
