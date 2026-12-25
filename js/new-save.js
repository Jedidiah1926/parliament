// ===== 새 세이브를 어떻게 열지 — 메뉴(간단 / 전체)와 정당 화면(기존 카드 / 목록과 파일 BETA) =====
// 시작하기 창의 "새로 시작"(index.html)에서 고르고, 게임 화면이 새 세이브를 만들 때 읽는다. 그다음부터는 세이브마다 따로 기억한다
// (js/main.js menuMode · partyUi → state.ui, 게임 안에서는 설정 › 진행 · 연출과 의회 › 정당 아래쪽에서 바꾼다).
// 메뉴는 처음 설치한 사람은 간단, 이미 쓰던 사람(사이드바 접힘 기록이 있음)은 전체에서 시작한다. 정당 화면은 베타라서 고른 사람만 쓴다
(function () {
    'use strict';
    const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
    const put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 환경 */ } };
    const MENU = 'hemiMenuMode', PARTY = 'hemiPartyUi', PLAY = 'hemiNewPlay';
    const first = get('hemiSideNavCollapsed') == null ? 'simple' : 'full'; // 게임 화면이 접힘 기록을 새로 쓰기 전에 읽는다
    window.HemiNewSave = {
        get menuMode() { const m = get(MENU); return m === 'simple' || m === 'full' ? m : first; },
        set menuMode(m) { put(MENU, m === 'simple' ? 'simple' : 'full'); },
        get partyUi() { return get(PARTY) === 'file' ? 'file' : 'cards'; },
        set partyUi(v) { put(PARTY, v === 'file' ? 'file' : 'cards'); },
        // 새 게임만 다르게 정한 진행 · 연출 설정 (js/play-prefs.js) — 다음 게임으로 넘어가지 않게 이 창에서만 기억하고, 게임이 시작되면 비운다
        get play() { try { return HemiPlay.clean(JSON.parse(sessionStorage.getItem(PLAY) || '{}')); } catch (e) { return {}; } },
        set play(o) { try { if (o && Object.keys(o).length) sessionStorage.setItem(PLAY, JSON.stringify(o)); else sessionStorage.removeItem(PLAY); } catch (e) { /* 저장 불가 환경 */ } if (window.HemiNewSave.playChanged) window.HemiNewSave.playChanged(); },
        takePlay() { const o = window.HemiNewSave.play; window.HemiNewSave.play = null; return o; },
        playChanged: null,
    };
    if (!get(MENU)) window.HemiNewSave.menuMode = first; // 한 번 정해지면 그대로
})();
