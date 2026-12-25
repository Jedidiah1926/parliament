// ===== 진행 · 연출 설정 — 모든 게임의 기본값과, 이 게임(세이브)만 다르게 정한 값 =====
// 읽는 쪽은 HemiPlay.get('vote') · HemiPlay.on('econ')처럼 묻기만 한다. 이 게임에 따로 정한 것이 있으면 그것, 없으면 기본값.
//   기본값  이 기기의 localStorage — 설정 › 진행 · 연출
//   이 게임  세이브의 ui.play (js/main.js가 저장하고 읽는다) — 게임 안에서 연 설정 창의 "이 게임", 새로 시작의 "게임 설정" (js/settings-page.js)
// 연동(LINKS)은 한 기능의 일이 다른 기능의 수치를 저절로 바꾸는 것. 기능마다 바꾸기 직전에 on('이름')을 묻는다. 기본은 모두 켜짐.
//   세이브 안에 따로 정하는 칸(경제 › 설정, 국정 지지율의 자동 변동, 시민사회 › 법)은 연동이 켜져 있는 동안 그대로 쓴다. ver가 있으면 그 버전 미리보기의 기능이다.
/* global i18n */
(function () {
    'use strict';
    const PICK = { time: ['hemiTimeMode', 'turn', 'realtime'], vote: ['hemiVoteStyle', 'new', 'classic'], count: ['hemiElecSeatFill', 'seq', 'random'] }; // [저장 이름, 처음 값, 다른 값]
    const LINKS = [{ id: 'action', ver: '1.7.9' }, { id: 'flow', ver: '1.7.9' }, { id: 'econ' }, { id: 'ruling' }, { id: 'street' }, { id: 'affair' }, { id: 'local' }, { id: 'rank' }, { id: 'seat' }, { id: 'aide' }], OFF = 'hemiLinkOff';
    const IDS = [...Object.keys(PICK), ...LINKS.map(l => l.id)], fits = (id, v) => (PICK[id] ? PICK[id].indexOf(v) > 0 : typeof v === 'boolean');
    const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, write = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 — 이 화면에서만 */ } };
    const offList = () => { try { const a = JSON.parse(read(OFF) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } };
    const device = () => { const off = offList(), o = {}; Object.entries(PICK).forEach(([id, [key, first, other]]) => { o[id] = read(key) === other ? other : first; }); LINKS.forEach(l => { o[l.id] = !off.includes(l.id); }); return o; };
    let base = device(), own = {}; const hear = [];
    const get = id => (id in own ? own[id] : base[id]);
    // 바꾸고, 쓰는 값이 정말 달라진 것만 알린다
    function change(f) { const was = Object.fromEntries(IDS.map(id => [id, get(id)])); f(); IDS.filter(id => get(id) !== was[id]).forEach(id => hear.forEach(g => { try { g(id, get(id)); } catch (e) { console.error('[play-prefs]', e); } })); }
    window.addEventListener('storage', e => { if (e.key === null || e.key === OFF || Object.values(PICK).some(p => p[0] === e.key)) change(() => { base = device(); }); });
    const clean = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([id, v]) => IDS.includes(id) && fits(id, v)));
    window.HemiPlay = {
        LINKS, PICK: Object.keys(PICK), get, on: id => get(id) !== false,
        base: id => base[id],
        setBase(id, v) { if (!fits(id, v)) return; change(() => { base[id] = v; if (PICK[id]) write(PICK[id][0], v); else { const off = offList().filter(x => x !== id); write(OFF, JSON.stringify(v ? off : [...off, id])); } }); },
        // 이 게임만 — 기본값과 같아지면 다시 기본값을 따른다
        isOwn: id => id in own,
        setOwn(id, v) { if (v != null && !fits(id, v)) return; const had = JSON.stringify(own); change(() => { if (v == null || v === base[id]) delete own[id]; else own[id] = v; }); if (had !== JSON.stringify(own) && window.HemiPlay.touched) window.HemiPlay.touched(); },
        load(o) { change(() => { own = clean(o); }); }, dump: () => (Object.keys(own).length ? { ...own } : undefined), clean,
        // 쓰는 값이 바뀔 때마다 부른다 (설정 창에서 바꿔도, 다른 세이브를 열어도)
        listen(f) { hear.push(f); },
        // 꺼져 있으면 그 기능 화면에 적을 안내, 켜져 있으면 빈 글
        note: id => (get(id) === false ? i18n('settings.link.offNote', { name: i18n('settings.link.' + id) }) : ''),
        touched: null, // 게임 화면이 정한다 — 이 게임의 설정이 바뀌면 저장할 것이 생긴다
    };
})();
