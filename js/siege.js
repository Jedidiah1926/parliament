// ===== 1.6.4 — 대담하라! "De l'audace!" (국회공성전) =====
// 1.6.4 미리보기(예전 teaser64)에서 본 게임으로 옮겨 왔다 — 본 게임 · 모든 미리보기 화면에서 돈다.
// main.html은 js/revolution.js 다음에 이 파일을 읽는다.
//
//   입법 › 공성전
//   - 계엄 중 봉쇄 돌파: 계엄군 · 경찰이 국회를 막은 상태에서 의원들이 본회의장에 들어가야 계엄 해제 결의안을 표결할 수 있다.
//     정당마다 참여율을 정하면 의원 한 명 한 명이 봉쇄를 뚫는지 굴려 보고, 들어간 의원만 표결한다 (가결 기준은 재적 과반 — 못 들어온 의원은 표결 제외).
//     봉쇄 강도(군 지휘부 충성도가 기본값) · 시민 지원 · 정당 결속도가 입장 확률에 들어간다. 가결되면 계엄 해제.
//     입구 저지: 표결을 막으려는 정당이 본회의장 입구를 몸으로 막을 수 있다 (봉쇄선을 뚫은 의원도 막힘, 막은 정당 지지율 하락).
//     과반에 못 미치면 들어간 의원들도 계엄군에게 봉쇄선 밖으로 끌려 나간다.
//     옆 시각 화면(하원 반원) 위에서 의원들이 봉쇄선 → 입구 → 통로 → 자기 줄을 따라 자리로 걸어가는 애니메이션 (누르면 건너뜀).
//   - 물리적 의사 방해: 계엄과 무관하게, 반대하는 법안의 표결을 막으려 의장석을 점거하고 몸싸움을 벌인다.
//     성공 확률 = 참여 의원 수 · 상대 진영 크기 · 정당 결속도 · 의장 경호권 발동 · 직권상정 · 국회선진화법. 성공하면 표결 무산.
//     옆 반원 화면에서 점거 의원들이 자리 → 통로 → 의장석으로 몰려가 둘러싸고, 경호권이면 경위가 입구로 들어와 맞붙는 애니메이션.
//     (애니메이션은 켜고 끌 수 있고 0.5× · 1× · 2× · 4× 속도로 볼 수 있다)
//   - 폭력의 대가: 점거한 정당은 지지율 페널티(경호권으로 몸싸움이 나면 의장 쪽 여당도 조금), 다친 의원은 다음 표결 몇 번을 결석.
//     "국회선진화법"을 켜면 직권상정이 막히고 폭력 페널티가 두 배 (국회회의방해죄 고발).
/* global getAppState, setAppState, switchSubTab, parties, coalitions, elecStore, emergencyPowers, chamberList, chamberDisplayName,
   renderEmergencyPowers, applyMartialLawEffects, showCustomAlert, showCustomConfirm, escapeHtmlText, formatNationDate, bills,
   dotCache, voteState, seatAssignments, seatMemberInfo, requiredSeatsFor, getBillOverallStatus, hasSenateChamber, hasThirdChamber,
   renderBillList, renderArchiveList, syncBillSelect, selectBillForVote, updateVoteResults, updateConfirmButtons, redrawAll,
   chamberLeaders, simulate, refreshUI, switchDispTab, chamberSetView, effRoleLabel */
(function () {
    'use strict';
    const root = document.documentElement;

    const esc = s => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const uid = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const partyById = id => parties.find(p => String(p.id) === String(id)) || null;
    const partyByName = n => parties.find(p => p.name === n) || null;
    const seatParty = d => parties.find(p => seatOfParty(d, p)) || partyByName(d.partyName);
    const HemiCoup = () => window.HemiCoup || null;
    const isGovParty = p => !!p && (p.isRuling || coalitions.some(c => c.isRuling && (c.members || []).some(id => String(id) === String(p.id))));
    const nowDate = () => { try { return formatNationDate(); } catch (e) { return ''; } };
    const houseName = () => { try { return chamberDisplayName('house'); } catch (e) { return i18n('sim.contentSettings.5'); } };
    const speakerName = () => (typeof chamberLeaders !== 'undefined' && chamberLeaders?.house?.speaker?.name) || '';

    // ---- 상태 (세이브의 siege 칸 — 1.6.4 미리보기 세이브는 teaser64 칸) ----
    //   advancedAct: 국회선진화법 · cohesion: { pid: 0~100 } 정당 결속도 (기본 70)
    //   injured: [{ id, ch, key, name, party, left }] — 다음 표결 left번 결석 (key = 좌석 배정 키라 의석 순서가 바뀌어도 같은 의원)
    //   log: [{ id, date, kind, title, chance, success, effects }]
    let S = fresh();
    function fresh() { return { advancedAct: false, cohesion: {}, injured: [], log: [] }; }
    let ui = { anim: true, animSpeed: 1, blockade: null, citizens: true, rate: {}, blockers: {}, blockShare: 60, billId: '', obstructors: {}, share: 60, guard: false, direct: false, last: null };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.siege = JSON.parse(JSON.stringify(S));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = state && (state.siege || state.teaser64);
        S = { ...fresh(), ...(src && typeof src === 'object' ? JSON.parse(JSON.stringify(src)) : {}) };
        ['injured', 'log'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
        if (!S.cohesion || typeof S.cohesion !== 'object') S.cohesion = {};
        ui.last = null;
        refresh();
        return r;
    };

    // ---- 의석 ----
    const cohesionOf = p => clamp(Number(S.cohesion[p.id] ?? 70), 0, 100);
    // 하원 좌석 목록: [{ i, party, key, name }] — 공석 · 활동 금지 정당은 뺀다
    function houseSeats() {
        const dots = (typeof dotCache !== 'undefined' && dotCache.house) || [];
        let bySeat = [];
        try { bySeat = seatAssignments('house').bySeat || []; } catch (e) { /* 배정 전 */ }
        return dots.map((d, i) => ({ i, d, party: seatParty(d), key: bySeat[i] || `#${i}` }))
            .filter(s => !isVacantSeat(s.d) && s.d.partyStatus !== 'banned' && s.party);
    }
    function seatName(s) {
        let nm = '';
        try { nm = (seatMemberInfo('house', s.i) || {}).name || ''; } catch (e) { /* 이름 없음 */ }
        return nm || `${s.party.name} #${s.i + 1}`;
    }
    const seatParties = seats => [...new Set(seats.map(s => s.party))];
    const injuredKeys = ch => new Set(S.injured.filter(x => x.ch === ch).map(x => x.key));

    function cutSupport(p, factor) {
        chamberList().forEach(ch => { const st = elecStore?.[ch]?.[p.id]; if (st) st.prob = Math.round((Number(st.prob) || 0) * factor * 10) / 10; });
    }
    function injure(pool, n) {
        const picked = [];
        const cand = pool.slice();
        while (picked.length < n && cand.length) {
            const s = cand.splice(Math.floor(Math.random() * cand.length), 1)[0];
            if (S.injured.some(x => x.ch === 'house' && x.key === s.key)) continue;
            const left = 1 + Math.floor(Math.random() * 3);
            S.injured.push({ id: uid(), ch: 'house', key: s.key, name: seatName(s), party: s.party.name, left });
            picked.push(i18n('sim.siege.1', { s: seatName(s), name: s.party.name, left }));
        }
        return picked;
    }
    function addLog(kind, title, chance, success, effects) {
        const entry = { id: uid(), date: nowDate(), kind, title, chance, success, effects };
        S.log.unshift(entry);
        S.log = S.log.slice(0, 40);
        ui.last = entry.id;
        return entry;
    }
    function rerender() {
        try { simulate(); refreshUI(); } catch (e) { /* 화면 준비 전 */ }
        try { renderBillList(); renderArchiveList(); syncBillSelect(); updateConfirmButtons(); } catch (e) { /* 입법 화면 준비 전 */ }
        renderSiege();
    }

    // ================= 계엄 중 봉쇄 돌파 =================
    function defaultBlockade() {
        const mil = HemiCoup() && HemiCoup().military;
        if (mil && mil.length) return Math.round(mil.reduce((a, o) => a + (Number(o.loyalty) || 0), 0) / mil.length);
        return 60;
    }
    const blockade = () => ui.blockade ?? defaultBlockade();
    // 저지: 다른 정당(대개 여당)이 본회의장 입구를 몸으로 막아 해제 결의안 표결을 막으려 한다
    const blockerParties = () => Object.keys(ui.blockers).filter(k => ui.blockers[k]).map(partyById).filter(Boolean);
    const isBlocker = p => blockerParties().includes(p);
    // 정당 참여율 기본값: 정부 · 여당 10%, 나머지 100% (저지하는 정당은 들어가지 않음)
    const rateOf = p => (isBlocker(p) ? 0 : clamp(Number(ui.rate[p.id] ?? (isGovParty(p) ? 10 : 100)), 0, 100));
    // 계엄군 봉쇄선을 뚫을 확률 (의원 한 명)
    const entryProb = p => clamp(0.95 - blockade() * 0.005 + (cohesionOf(p) - 50) * 0.004 + (ui.citizens ? 0.1 : 0), 0.05, 0.97);
    // 입구를 막는 인원과 그 벽에 막힐 확률
    function wallInfo(seats) {
        const hurt = injuredKeys('house');
        const bl = blockerParties();
        const pool = seats.filter(s => bl.includes(s.party) && !hurt.has(s.key));
        const n = Math.round(pool.length * ui.blockShare / 100);
        const coh = pool.length ? pool.reduce((a, s) => a + cohesionOf(s.party), 0) / pool.length : 50;
        const stop = n ? clamp(n / Math.max(1, seats.length) * 1.4 * (0.7 + coh / 166), 0.03, 0.6) : 0;
        return { pool, n, stop };
    }
    const passProb = (p, wall) => entryProb(p) * (1 - wall.stop);

    function breakthroughOdds() {
        const seats = houseSeats();
        const need = requiredSeatsFor(seats.length, 0.5);
        const hurt = injuredKeys('house');
        const wall = wallInfo(seats);
        const groups = seatParties(seats).map(p => {
            const n = seats.filter(s => s.party === p && !hurt.has(s.key)).length;
            return { p, n, try: Math.round(n * rateOf(p) / 100), prob: passProb(p, wall), blocker: isBlocker(p) };
        });
        const expected = groups.reduce((a, g) => a + g.try * g.prob, 0);
        // 성공 확률은 몬테카를로로 어림 (400번)
        let ok = 0;
        for (let k = 0; k < 400; k++) {
            let inn = 0;
            groups.forEach(g => { for (let j = 0; j < g.try; j++) if (Math.random() < g.prob) inn++; });
            if (inn >= need) ok++;
        }
        return { seats, need, groups, expected, wall, chance: Math.round(ok / 4) };
    }

    function breakthrough() {
        if (!emergencyPowers.martialLaw.active) { showCustomAlert(i18n('sim.siege.2')); return; }
        if (HemiCoup() && HemiCoup().junta) { showCustomAlert(i18n('sim.siege.3')); return; }
        const odds = breakthroughOdds();
        showCustomConfirm(i18n('sim.siege.5', { houseName: houseName(), wall: odds.wall.n ? ("\n" + i18n('sim.siege.4', { name: blockerParties().map(p => p.name).join(' · '), wall: odds.wall.n })) : '', seats: odds.seats.length, need: odds.need, chance: odds.chance }), () => {
            const hurt = injuredKeys('house');
            const entered = [], blocked = [], walled = [];
            seatParties(odds.seats).forEach(p => {
                const mine = odds.seats.filter(s => s.party === p && !hurt.has(s.key));
                const tryN = Math.round(mine.length * rateOf(p) / 100);
                mine.slice().sort(() => Math.random() - 0.5).slice(0, tryN).forEach(s => {
                    if (Math.random() >= entryProb(p)) blocked.push(s);           // 계엄군 봉쇄선에서 막힘
                    else if (Math.random() < odds.wall.stop) walled.push(s);      // 입구의 저지 인원에게 막힘
                    else entered.push(s);
                });
            });
            const wallSeats = odds.wall.pool.slice().sort(() => Math.random() - 0.5).slice(0, odds.wall.n);
            const success = entered.length >= odds.need;
            // 몸싸움 부상 — 막힌 의원 일부, 실패하면 끌려 나간 의원 일부, 저지와 부딪혔으면 저지 인원 일부 (애니메이션에 표시하려고 미리 고름)
            const pick = (arr, rate) => arr.slice().sort(() => Math.random() - 0.5).slice(0, Math.round(arr.length * rate));
            const hurtSeats = pick(blocked.concat(walled), 0.02 + Math.random() * 0.04)
                .concat(success ? [] : pick(entered, 0.01 + Math.random() * 0.02))
                .concat(walled.length ? pick(wallSeats, 0.02 + Math.random() * 0.03) : []);
            playBreakthrough({ entered, blocked, walled, wallSeats, hurtSeats, need: odds.need, success },
                () => applyBreakthrough(odds, entered, blocked, walled, wallSeats, hurtSeats, success));
        });
    }
    function applyBreakthrough(odds, entered, blocked, walled, wallSeats, hurtSeats, success) {
        const yea = entered.length;
        const byParty = seatParties(entered).map(p => `${p.name} ${entered.filter(s => s.party === p).length}`).join(' · ') || i18n('sim.contentVote.16');
        const effects = [i18n('sim.siege.7', { yea, byParty, blocked: blocked.length, walled: walled.length ? (" " + i18n('sim.siege.6', { walled: walled.length })) : '' }),
            i18n('sim.siege.8', { yea, need: odds.need, seats: odds.seats.length })];
        if (wallSeats.length) {
            const bl = blockerParties();
            const mult = S.advancedAct ? 2 : 1;
            bl.forEach(p => cutSupport(p, 1 - 0.05 * mult));
            effects.push(i18n('sim.siege.10', { name: bl.map(p => p.name).join(' · '), wallSeats: wallSeats.length, mult: 5 * mult, advancedAct: S.advancedAct ? (" " + i18n('sim.siege.9')) : '' }));
        }
        const hurtList = hurtSeats.length ? injure(hurtSeats, hurtSeats.length) : [];
        if (hurtList.length) effects.push(i18n('sim.siege.11', { hurtList: hurtList.join(', ') }));
        // 결의안 기록 — 상정된 해제 결의안이 있으면 그것을, 없으면 새로
        let bill = bills.find(b => b.isMartialLawLift && getBillOverallStatus(b) === 'pending');
        if (!bill) {
            bill = { id: 'b' + Date.now(), title: i18n('sim.core.58'), content: '', threshold: 0.5, numer: null, denom: null, tags: [i18n('sim.core.59')],
                houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null,
                version: 1, parentBillId: null, isAmendment: false, voteHistory: [], isMartialLawLift: true, martialLawLiftApplied: false };
            bills.push(bill);
        }
        const res = success ? 'pass' : 'fail';
        bill.houseStatus = res;
        if (hasSenateChamber()) bill.senateStatus = success ? 'pass' : 'skip';
        if (hasThirdChamber()) bill.thirdStatus = success ? 'pass' : 'skip';
        bill.houseVote = { yea, nay: 0, abs: 0, total: odds.seats.length, required: odds.need };
        bill.voteDate = bill.voteDate || nowDate();
        (bill.voteHistory = bill.voteHistory || []).push({ chamber: 'house', result: res, date: bill.voteDate, yea, nay: 0, abs: 0, total: odds.seats.length, required: odds.need, threshold: 0.5, at: new Date().toISOString() });
        bill.t64Breakthrough = { entered: yea, blocked: blocked.length, walled: walled.length };
        if (success) {
            bill.martialLawLiftApplied = true;
            bill.vetoStatus = 'signed'; // 계엄 해제 결의안은 거부권 대상이 아님
            emergencyPowers.martialLaw.active = false;
            emergencyPowers.martialLaw.suspendParliament = false;
            try { renderEmergencyPowers(); applyMartialLawEffects(); } catch (e) { /* 화면 준비 전 */ }
            effects.push(i18n('sim.siege.12'));
        } else {
            effects.push(i18n('sim.siege.13'));
        }
        addLog('breakthrough', i18n('sim.siege.14'), odds.chance, success, effects);
        rerender();
    }

    // ---- 봉쇄 돌파 애니메이션 — 옆 시각 화면(하원 반원) 위에 겹쳐 그린다 ----
    // 의원들이 아래에서 올라와 계엄군 봉쇄선을 지나, 본회의장 입구 → 통로 → 자기 줄을 따라 걸어 자리에 앉는다.
    // 봉쇄선이나 입구 저지 인원에게 막히면 물러나고, 과반에 못 미치면 들어간 의원들도 봉쇄선 밖으로 끌려 나간다.
    // 하원 반원이 보이지 않거나(다른 탭) 움직임 줄이기 설정이면 건너뛰고 바로 결과. 화면을 누르면 끝으로 건너뜀.
    function houseCanvasReady() {
        const cvs = document.getElementById('houseCanvas');
        return cvs && cvs.offsetParent !== null && cvs.clientWidth > 50 && (dotCache.house || []).length ? cvs : null;
    }
    // 애니메이션을 틀 수 있으면 하원 반원을 앞으로 띄우고 run(cvs), 아니면 바로 finish()
    function playAnim(run, done) {
        let finished = false;
        const finish = () => { if (finished) return; finished = true; done(); };
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!ui.anim || reduce) { finish(); return; }
        try {
            if (document.getElementById('dispTabHouse')?.style.display !== 'none' && !document.getElementById('dispPanelHouse')?.classList.contains('active')) switchDispTab('house');
            if (document.getElementById('houseViewArcWrap')?.style.display === 'none') chamberSetView('house', 'arc');
        } catch (e) { /* 시각 화면 없음 */ }
        requestAnimationFrame(() => requestAnimationFrame(() => {
            const cvs = houseCanvasReady();
            if (!cvs) { finish(); return; }
            run(cvs, finish);
        }));
    }
    const playBreakthrough = (r, done) => playAnim((cvs, finish) => runBreakthroughAnim(cvs, r, finish), done);
    const playObstruct = (r, done) => playAnim((cvs, finish) => runObstructAnim(cvs, r, finish), done);

    // 점 목록(꺾은선)을 따라 거리 d만큼 간 위치
    function polyAt(pts, d) {
        for (let i = 1; i < pts.length; i++) {
            const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
            const seg = Math.hypot(x1 - x0, y1 - y0);
            if (d <= seg) { const k = seg ? d / seg : 1; return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]; }
            d -= seg;
        }
        return pts[pts.length - 1];
    }
    const polyLen = pts => pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    const ANIM_SPEEDS = [0.5, 1, 2, 4];

    // ---- 애니메이션 공통 무대: 하원 반원 위에 겹친 캔버스 + 본회의장 구조 ----
    // 아래쪽 계엄군 봉쇄선 → 본회의장 입구(가운데 아래) → 안쪽 둘레(가운데 빈 곳에 의장석) → 방사형 통로 → 자기 줄(호)
    // crowd(몰려드는 의원 수)를 주면 반원을 줄여 위로 올리고, 아래에 봉쇄선과 의원들이 모일 자리를 만든다
    function animScene(cvs, crowd = 0, walled = false) {
        const wrap = cvs.parentElement;
        wrap.style.position = 'relative';
        document.getElementById('siegeAnim')?.remove();
        const W = cvs.clientWidth, H = cvs.clientHeight;
        const dpr = window.devicePixelRatio || 1;
        const ov = document.createElement('canvas');
        ov.id = 'siegeAnim';
        ov.className = 'siege-anim';
        ov.width = W * dpr; ov.height = H * dpr;
        ov.style.cssText = `position:absolute;left:${cvs.offsetLeft}px;top:${cvs.offsetTop}px;width:${W}px;height:${H}px;z-index:60;cursor:pointer;`;
        ov.title = i18n('sim.siege.15');
        wrap.appendChild(ov);
        const shade = document.querySelector('#dispPanelHouse .martial-law-shade');
        if (shade) shade.style.opacity = '0.35';
        const ctx = ov.getContext('2d');
        ctx.scale(dpr, dpr);
        const modern = root.getAttribute('data-theme-family') === 'modern';
        const dark = root.getAttribute('data-theme-mode') === 'dark';
        const C = modern ? { bg: dark ? 'rgba(10,10,12,.88)' : 'rgba(255,255,255,.9)', seat: dark ? '#3f3f46' : '#d4d4d8', text: dark ? '#fafafa' : '#18181b', dim: dark ? '#a1a1aa' : '#71717a', wood: dark ? '#5b4636' : '#c8a27a', font: 'Pretendard, system-ui, sans-serif' }
            : { bg: 'rgba(5,7,10,.9)', seat: '#333', text: '#e6e6e6', dim: '#888', wood: '#6b5233', font: "'NeoDunggeunmo', monospace" };
        let dots = dotCache.house, fit = 1;
        let d0 = dots[0] || { cx: W / 2, cy: H - 60, r: 4 };
        if (crowd) {
            const TOP = 46, arc = d0.cy - Math.min(...dots.map(d => d.y - d.r));
            const gap = d0.r * (walled ? 10 : 7.5) + 12;                                         // 반원 바닥 ~ 봉쇄선
            const zone = Math.min(H * 0.32, Math.max(H * 0.2, crowd * 4.8 * d0.r * d0.r / W + d0.r * 4)); // 봉쇄선 아래
            fit = Math.max(0.6, Math.min(1, (H - TOP - gap - zone) / arc));
            const X = d0.cx, Y = d0.cy, y0 = TOP + arc * fit;
            dots = dots.map(d => ({ ...d, x: X + (d.x - X) * fit, y: y0 + (d.y - Y) * fit, r: d.r * fit, cx: X, cy: y0 }));
            d0 = dots[0] || d0;
            C.bg = modern ? (dark ? '#0f0f11' : '#fff') : '#05070a';   // 뒤의 원래 반원이 비치지 않게
            ov.animate([{ opacity: 0 }, { opacity: 1 }], 250);
        }
        const CX = d0.cx, CY = d0.cy, dotR = d0.r;
        const seatR = d => Math.hypot(d.x - CX, CY - d.y);
        const rIn = Math.max(12, Math.min(...dots.filter(d => !isVacantSeat(d)).map(seatR)) - dotR * 1.6);
        const g = {
            ov, ctx, C, W, H, CX, CY, dotR, dots, rIn, modern,
            ALERT: '#e05555', OK: '#3fbf7f', GOLD: '#e0b030',
            barrierY: Math.min(H - 14, CY + 42), gateY: CY + 14, gateHalf: Math.max(14, rIn * 0.75),
            AISLES: [0.08, 0.25, 0.4, 0.6, 0.75, 0.92].map(k => k * Math.PI),
            V: Math.max(0.25, W / 1700),
        };
        g.pol = (rad, a) => [CX + rad * Math.cos(a), CY - rad * Math.sin(a)];
        // 의장석: 가운데 빈 곳, 의석을 바라보는 단상 — 반원 화면과 같은 자리 (js/podium.js)
        const TP = window.TeaserPodium;
        g.podium = TP ? TP.geom(CX, CY, W * fit, 'house') : { x: CX, y: CY - rIn * 0.42, w: Math.max(26, rIn * 0.62), h: Math.max(9, dotR * 1.8) };
        if (g.podium.speakerY == null) g.podium.speakerY = g.podium.y - g.podium.h;
        g.showPodium = kind => (TP ? TP.showIn(kind) : true);
        // 자리 → 자기 줄을 따라 가까운 통로 → 통로를 따라 안쪽 둘레까지
        g.seatToFoot = d => {
            const rad = seatR(d), th = Math.atan2(CY - d.y, d.x - CX);
            const al = g.AISLES.reduce((b, a) => (Math.abs(a - th) < Math.abs(b - th) ? a : b), g.AISLES[0]);
            const pts = [[d.x, d.y]];
            const steps = Math.max(1, Math.ceil(Math.abs(th - al) / 0.05));
            for (let i = 1; i <= steps; i++) pts.push(g.pol(rad, th + (al - th) * i / steps));
            pts.push(g.pol(rIn, al));
            return pts;
        };
        // 입구 → 통로 → 자기 자리
        g.seatPath = (d, gx) => [[gx, g.gateY]].concat(g.seatToFoot(d).reverse());
        g.dot = (x, y, color, alpha = 1, ring = null, r = dotR) => {
            ctx.globalAlpha = alpha;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
            if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 2; ctx.stroke(); }
            ctx.globalAlpha = 1;
        };
        const dim = {};
        g.edge = color => { // 어두운 바탕에서 묻히는 짙은 색 점의 옅은 테두리
            if (modern && !dark) return null;
            if (!(color in dim)) { const m = /^#(..)(..)(..)$/.exec(color); dim[color] = m && parseInt(m[1], 16) * 0.3 + parseInt(m[2], 16) * 0.59 + parseInt(m[3], 16) * 0.11 < 60 ? '#8a8a8a' : null; }
            return dim[color];
        };
        g.label = (text, x, y, color, align = 'left') => {
            ctx.font = `11px ${C.font}`; ctx.textAlign = align;
            const w = ctx.measureText(text).width;
            const lx = align === 'center' ? x - w / 2 : x;
            ctx.fillStyle = C.bg; ctx.fillRect(lx - 4, y - 11, w + 8, 15);
            ctx.fillStyle = color; ctx.fillText(text, x, y);
        };
        g.title = (text, sub, color) => {
            ctx.textAlign = 'center';
            ctx.font = `bold 15px ${C.font}`; ctx.fillStyle = color || C.text; ctx.fillText(text, W / 2, 20);
            if (sub) { ctx.font = `11px ${C.font}`; ctx.fillStyle = C.dim; ctx.fillText(sub, W / 2, 36); }
        };
        g.bannerY = CY - Math.max(30, Math.min(CY * 0.35, rIn * 0.4 + 30)) - rIn * 0.25;
        g.banner = (text, color, size = 18) => {
            ctx.textAlign = 'center'; ctx.font = `bold ${size}px ${C.font}`;
            const w = ctx.measureText(text).width;
            ctx.fillStyle = C.bg; ctx.fillRect(W / 2 - w / 2 - 10, g.bannerY - size - 4, w + 20, size + 12);
            ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.strokeRect(W / 2 - w / 2 - 10, g.bannerY - size - 4, w + 20, size + 12);
            ctx.fillStyle = color; ctx.fillText(text, W / 2, g.bannerY);
        };
        // 바탕: 좌석(filled면 의원이 앉아 있는 모습, 그 밖은 빈 좌석) · 통로 · 의장석(설정에 따라, speaker면 의장도)
        g.base = (filled, kind, speaker = true) => {
            ctx.clearRect(0, 0, W, H);
            ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
            ctx.lineWidth = 1;
            dots.forEach((d, i) => {
                if (isVacantSeat(d)) return;
                if (filled && filled(i)) g.dot(d.x, d.y, d.color, 0.35);
                else { ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.strokeStyle = C.seat; ctx.stroke(); }
            });
            ctx.save();
            ctx.strokeStyle = C.seat; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
            g.AISLES.forEach(a => { const [x0, y0] = g.pol(rIn, a), [x1, y1] = g.pol(Math.hypot(W / 2, CY), a); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); });
            ctx.beginPath(); ctx.arc(CX, CY, rIn, Math.PI, 0); ctx.stroke();
            ctx.restore();
            if (!g.showPodium(kind)) return;
            const pd = g.podium;
            if (TP) TP.draw(ctx, pd, 'house', { wood: C.wood, speaker, label: i18n('sim.siege.16'), labelColor: C.dim });
            else {
                ctx.fillStyle = C.wood; ctx.fillRect(pd.x - pd.w / 2, pd.y - pd.h / 2, pd.w, pd.h);
                ctx.strokeStyle = g.GOLD; ctx.lineWidth = 1; ctx.strokeRect(pd.x - pd.w / 2, pd.y - pd.h / 2, pd.w, pd.h);
                ctx.font = `10px ${C.font}`; ctx.textAlign = 'center'; ctx.fillStyle = C.dim;
                ctx.fillText(i18n('sim.siege.16'), pd.x, pd.y + pd.h / 2 + 11);
            }
        };
        // 재생: total(ms, 또는 건너뛰는지를 받아 ms를 돌려주는 함수 — 아직 모르면 Infinity)까지. 속도(ui.animSpeed)만큼 빨리, 누르면 끝으로, 끝나면 잠깐 두었다 사라짐
        g.run = (frame, total, finish) => {
            const speed = ui.animSpeed || 1, len = typeof total === 'function' ? total : () => total;
            let t0 = null, raf = 0, holdTimer = 0, skipped = false;
            const close = () => {
                cancelAnimationFrame(raf); clearTimeout(holdTimer);
                ov.style.transition = 'opacity .5s'; ov.style.opacity = '0';
                setTimeout(() => ov.remove(), 520);
                if (shade) shade.style.opacity = '';
            };
            const step = now => {
                if (t0 == null) t0 = now;
                const at = (now - t0) * speed, t = skipped ? len(true) + 1 : at;
                frame(Math.min(t, len(skipped) + 1));
                if (t >= len(skipped)) { if (!holdTimer) holdTimer = setTimeout(close, 2200); finish(); return; }
                raf = requestAnimationFrame(step);
            };
            ov.addEventListener('click', () => {
                if (!skipped && !holdTimer) { skipped = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(step); }
                else close();
            });
            raf = requestAnimationFrame(step);
        };
        return g;
    }
    const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    // ---- 봉쇄 돌파 애니메이션 ----
    // 의원들이 아래에서 몰려와 계엄군 봉쇄선 앞에 빽빽이 모이고, 뚫린 곳마다 한 명씩 줄지어 입구 → 통로 → 자기 줄로 들어가 앉는다.
    // 봉쇄선에 막힌 의원은 그 앞에서 밀치고, 입구 저지에 막힌 의원은 저지 인원 앞에 멈춘다.
    // 과반에 못 미치면 들어간 의원들이 온 길을 되돌아 끌려 나오고, 모두 물러난다.
    // 점은 서로 겹치지 않는다: 봉쇄선 밖은 서로 미는 원판으로 계산하고, 안쪽은 통로마다 간격을 지켜 바깥 줄 · 먼 자리부터 채운다.
    let lastCrowd = null;                                     // 마지막 장면 (시험용)
    function planCrowd(g, r) {
        const { W, H, CX, CY, dotR, dots, rIn } = g;
        const GAP = dotR * 2.14, RAD = GAP / 2, OUT_K = 2;
        const wallOn = r.wallSeats.length > 0;
        const gateY = g.gateY = CY + dotR * 2.2 + 4;
        const barrierY = g.barrierY = gateY + (wallOn ? GAP * 3.2 : GAP * 2.2) + 6;
        const floorY = barrierY + RAD + 3;                    // 밖의 점이 올라올 수 있는 끝
        // 통로마다 줄 하나 — 왼쪽부터. 입구에서는 나란히, 봉쇄선에서는 넓게 벌어져 뚫는다
        const lanes = g.AISLES.slice().sort((a, b) => b - a).map((al, k, all) => {
            const off = k - (all.length - 1) / 2, side = Math.sign(off);
            const x = CX + (wallOn ? off * GAP * 3 : side * Math.max(Math.abs(off) * GAP * 1.6, rIn * (0.36 + 0.26 * Math.abs(off))));
            return { al, x, bx: wallOn ? x : CX + (x - CX) * 1.8, order: [], leads: [], wait: new Map(), pass: -1e9, last: 0 };
        });
        const laneOf = d => { const th = Math.atan2(CY - d.y, d.x - CX); return lanes.reduce((b, l) => (Math.abs(l.al - th) < Math.abs(b.al - th) ? l : b), lanes[0]); };
        // 저지 인원과 그 앞에 멈추는 자리 — 줄 사이사이 (넘치는 인원은 숫자로만)
        const cols = [];
        if (wallOn) for (let k = -10.5; k <= 10.5; k++) { const x = CX + k * GAP; if (lanes.every(l => Math.abs(l.x - x) > GAP * 0.9)) cols.push(x); }
        cols.sort((a, b) => Math.abs(a - CX) - Math.abs(b - CX));
        const colorOf = s => (dots[s.i] && dots[s.i].color) || s.party.color || '#888';
        const hurtSet = new Set(r.hurtSeats.map(s => s.i));
        const wallers = r.wallSeats.slice(0, cols.length * 2).map((s, k) => ({ color: colorOf(s), hurt: hurtSet.has(s.i), x: cols[k % cols.length], y: gateY + Math.floor(k / cols.length) * GAP }));
        const movers = [];
        const add = (s, kind) => { const m = { s, kind, color: colorOf(s), hurt: hurtSet.has(s.i), at: Infinity }; movers.push(m); return m; };
        let slot = 0;
        r.walled.forEach(s => {
            const m = add(s, 'wall');
            const x = slot < Math.min(cols.length, wallers.length) ? cols[slot++] : null;
            if (x == null) return;           // 자리가 없으면 봉쇄선 앞에
            const l = lanes.reduce((b, c) => (Math.abs(c.x - x) < Math.abs(b.x - x) ? c : b), lanes[0]);
            const y = gateY + 2 * GAP;
            m.lane = l; l.order.push({ m, far: Math.abs(x - l.x), path: [[l.x, y], [x, y]] });
        });
        lanes.forEach(l => l.order.sort((a, b) => b.far - a.far));
        const seatsBy = new Map(lanes.map(l => [l, []]));
        r.entered.forEach(s => {
            const m = add(s, 'in'), d = dots[s.i];
            m.lane = d ? laneOf(d) : lanes[Math.floor(lanes.length / 2)];
            const foot = d ? g.seatToFoot(d).reverse() : [g.pol(rIn, m.lane.al)];
            const rad = d ? Math.hypot(d.x - CX, CY - d.y) : 0, th = d ? Math.atan2(CY - d.y, d.x - CX) : 0;
            seatsBy.get(m.lane).push({ s, color: m.color, rad: Math.round(rad / dotR), side: th > m.lane.al ? 1 : -1, far: Math.abs(th - m.lane.al) * rad, path: [[m.lane.x, gateY]].concat(foot) });
            if (!m.lane.wait.has(m.color)) m.lane.wait.set(m.color, new Set());
            m.lane.wait.get(m.color).add(m);
        });
        seatsBy.forEach((list, l) => l.order.push(...list.sort((a, b) => b.rad - a.rad || b.far - a.far)));
        // 막힌 의원은 뚫린 곳을 비켜 그 사이사이에서 밀친다
        const free = [];
        for (let x = RAD; x <= W - RAD; x += GAP / 2) if (lanes.every(l => !l.order.length || Math.abs(l.bx - x) > GAP * 2.2)) free.push(x);
        r.blocked.forEach(s => add(s, 'troops'));
        movers.forEach(m => { if (!m.lane) m.gx = free.length ? free[Math.floor(Math.random() * free.length)] : RAD + Math.random() * (W - 2 * RAD); });
        const n = movers.length;
        // 줄이 길면 그만큼 빨리 걷는다 (줄 하나가 4초 안팎)
        const V = Math.max(g.V, Math.max(0, ...lanes.map(l => l.order.length)) * GAP * 1.35 / 4200);
        const STEP = Math.max(7, Math.min(16, GAP * 0.3 / V));   // 점이 작을수록 잘게 — 한 걸음에 남을 뚫고 들어가지 않게
        // 처음에는 화면 아래에 줄지어 있다가 한꺼번에 몰려온다 — 먼저 들어갈 사람을 앞줄에, 저마다 갈 곳 가까이에
        const perRow = Math.max(1, Math.floor(W / (GAP * 1.12)));
        movers.forEach(m => { m.rank = Math.random(); m.tx = m.gx == null ? 0 : m.gx; });
        lanes.forEach(l => {
            const used = new Map(), N = l.order.length || 1, half = Math.min(W * 0.14, N * GAP * 0.12);
            l.order.forEach((o, k) => {
                let m = o.m;
                if (!m) { const pool = used.get(o.color) || [...l.wait.get(o.color)]; used.set(o.color, pool); m = pool.pop(); }
                m.rank = k / N + (Math.random() - 0.5) * 0.06; m.tx = l.bx + (Math.random() * 2 - 1) * half;
            });
        });
        movers.slice().sort((a, b) => a.rank - b.rank).forEach((m, k) => { m.row = Math.floor(k / perRow); });
        for (let row = 0; row * perRow < n; row++) {
            const list = movers.filter(m => m.row === row).sort((a, b) => a.tx - b.tx), step = W / list.length;
            list.forEach((m, k) => {
                m.x = m.px = (k + 0.5) * step + (Math.random() - 0.5) * GAP * 0.08;
                m.y = m.py = H + GAP + row * GAP * 1.3 + Math.random() * GAP * 0.2;
                m.pace = 0.9 + Math.random() * 0.2;
            });
        }
        const frames = [];
        const rec = () => { const f = new Float32Array(n * 2); movers.forEach((m, k) => { f[k * 2] = m.x; f[k * 2 + 1] = m.y; }); frames.push(f); };
        const W1 = Math.ceil(W / GAP) + 3, ROWS = Math.ceil((H * 2 + n * GAP * 1.5 / perRow - barrierY) / GAP) + 6;
        const head = new Int32Array(W1 * ROWS), link = new Int32Array(n), near = [0, 1, W1 - 1, W1, W1 + 1];
        let walk = [];
        // 밖에 있는 점들: 목표로 걷다가 서로 밀어낸다
        const crowdStep = out => {
            const fixed = walk.filter(m => m.y > barrierY - GAP), all = out.concat(fixed); // 선을 넘고 있는 사람은 밀리지 않는다
            out.forEach(m => {
                const [tx, ty] = m.goal, dx = tx - m.x, dy = ty - m.y, L = Math.hypot(dx, dy) || 1;
                const sp = V * STEP * m.pace * (m.lead ? 2.2 : m.leave ? 1.5 : 1.2) * Math.min(1, L / GAP);
                const vx = (m.x - m.px) * 0.8 + (dx / L * sp - (m.x - m.px)) * 0.22, vy = (m.y - m.py) * 0.8 + (dy / L * sp - (m.y - m.py)) * 0.22;
                m.px = m.x; m.py = m.y;
                const vl = Math.hypot(vx, vy), lim = Math.min(1, RAD * 0.9 / (vl || 1));
                m.x += vx * lim; m.y += vy * lim;
            });
            for (let it = 0; it < 14; it++) {
                head.fill(-1);
                all.forEach((m, k) => { m.cell = Math.floor(m.x / GAP) + 1 + (Math.min(ROWS - 3, Math.max(0, Math.floor((m.y - barrierY) / GAP) + 1)) + 1) * W1; link[k] = head[m.cell]; head[m.cell] = k; });
                let worst = 0;
                for (let k = 0; k < all.length; k++) {
                    const m = all[k], mf = m.go != null && !m.leave;
                    for (const o of near) for (let e = o === 0 ? link[k] : head[m.cell + o]; e >= 0; e = link[e]) {
                        const q = all[e], qf = q.go != null && !q.leave;
                        let dx = q.x - m.x, dy = q.y - m.y, d2 = dx * dx + dy * dy;
                        if (d2 >= GAP * GAP || (mf && qf)) continue;
                        if (d2 < 1e-4) { dx = m.id % 2 ? 0.01 : -0.01; dy = 0.01; d2 = 2e-4; }
                        const d = Math.sqrt(d2), w = mf ? 0 : qf ? 1 : m.lead === q.lead ? 0.5 : m.lead ? 0.02 : 0.98, f = (GAP - d) / d;
                        if (GAP - d > worst) worst = GAP - d;
                        m.x -= dx * f * w; m.y -= dy * f * w; q.x += dx * f * (1 - w); q.y += dy * f * (1 - w);
                    }
                }
                out.forEach(m => { m.x = Math.max(RAD, Math.min(W - RAD, m.x)); if (m.y < floorY) m.y = floorY; });
                if (worst < GAP * 0.03) break;
            }
        };
        movers.forEach((m, k) => { m.id = k; m.lead = false; m.goal = [m.lane ? m.lane.bx : m.gx, floorY]; });
        // 봉쇄선을 지난 점: 정해진 길을 일정한 빠르기로
        const walkAt = (m, t) => { [m.x, m.y] = polyAt(m.path, Math.max(0, t - m.go) * V); };
        const LEADS = 3, plan = { movers, wallers, frames, STEP, GAP, dotR, barrierY, outAt: Infinity, total: Infinity };
        const sim = (function* () {
            let t = 0, out = movers.slice();
            rec(); yield;
            while (t < 30000 && (lanes.some(l => l.order.length || l.leads.length) || walk.some(m => t < m.at) || t < 2600)) {
                t += STEP;
                lanes.forEach(l => {
                    // 다음에 들어갈 사람 — 뚫린 곳에 가장 가까운 사람부터. 단, 바깥 줄(8줄까지)에서 같은 쪽의 먼 자리가 먼저다 (앉은 사람 위로 지나가지 않게)
                    while (l.leads.length < LEADS && l.order.length) {
                        let at = 0, m = l.order[0].m;
                        if (!m) {
                            const heads = new Map(), seen = new Set(), rows = new Set();
                            for (let k = 0; k < l.order.length; k++) {
                                const o = l.order[k], key = o.rad + '/' + o.side;
                                rows.add(o.rad); if (rows.size > 8) break;
                                if (!seen.has(key)) { seen.add(key); if (!heads.has(o.color)) heads.set(o.color, k); }
                            }
                            let best = Infinity;
                            heads.forEach((k, color) => l.wait.get(color).forEach(c => { const d = Math.hypot(c.x - l.bx, c.y - floorY); if (d < best) { best = d; m = c; at = k; } }));
                            l.wait.get(m.color).delete(m);
                        }
                        const o = l.order.splice(at, 1)[0];
                        if (o.s) m.s = o.s;
                        m.lead = true; m.next = o.path; m.key = o.m ? '' : o.rad + '/' + o.side; m.since = t; l.leads.push(m);
                    }
                    const near = c => Math.hypot(c.x - l.bx, c.y - barrierY);
                    let m = null;
                    l.leads.forEach((c, k) => { if (c.y < H && l.leads.findIndex(q => q.key === c.key) === k && (!m || near(c) < near(m))) m = c; });
                    if (!m) return;
                    const d = near(m);
                    if ((d > RAD + 3 + GAP * 0.75 && t - Math.max(m.since, l.last) < 350) || t + d / V < l.pass + GAP * 1.35 / V) return; // 꺾이는 곳에서도 닿지 않을 간격
                    l.leads.splice(l.leads.indexOf(m), 1); l.last = t;
                    l.pass = t + d / V;
                    m.lead = false; m.go = t; m.path = [[m.x, m.y], [l.bx, barrierY]].concat(m.next); m.at = t + polyLen(m.path) / V;
                    out.splice(out.indexOf(m), 1); walk.push(m);
                });
                crowdStep(out);
                walk.forEach(m => walkAt(m, t));
                // 봉쇄선 앞까지 온 막힌 의원을 센다
                out.forEach(m => { if (!m.lane && m.at === Infinity && m.y < floorY + GAP * 4) m.at = t; });
                rec(); yield;
            }
            const inEnd = t;
            movers.forEach(m => { if (m.at === Infinity) m.at = inEnd; });
            for (let k = 0; k < 700 / STEP; k++) { t += STEP; crowdStep(out); rec(); yield; }
            const outAt = plan.outAt = t;
            if (!r.success) {
                // 끌려 나감 — 들어온 순서를 거꾸로 되짚는다 (그래서 이때도 겹치지 않는다)
                const leave = m => { m.leave = true; m.goal = [Math.max(RAD, Math.min(W - RAD, m.x + (m.x - CX) * 0.25)), H + GAP * 6]; };
                out.forEach(leave);
                while (t < outAt + 12000 && (walk.length || out.some(m => m.y < H + RAD))) {
                    t += STEP;
                    const back = inEnd - (t - outAt) * OUT_K;
                    walk = walk.filter(m => {
                        if (back > m.go) { walkAt(m, back); return true; }
                        m.x = m.path[0][0]; m.y = m.path[0][1]; m.px = m.x; m.py = m.y - 2; m.out = t; leave(m); out.push(m);
                        return false;
                    });
                    out = out.filter(m => m.y < H + GAP * 3);
                    crowdStep(out);
                    rec(); yield;
                }
            }
            plan.total = t;
        })();
        // 재생하면서 필요한 데까지만 계산한다 (시작할 때 멈칫하지 않게)
        plan.until = t => { while (plan.total === Infinity && frames.length * STEP <= t + STEP) sim.next(); return plan; };
        return plan;
    }
    function runBreakthroughAnim(cvs, r, finish) {
        const g = animScene(cvs, r.entered.length + r.blocked.length + r.walled.length, r.wallSeats.length > 0);
        const plan = lastCrowd = planCrowd(g, r);
        const { ctx, C, W, CX, ALERT, OK } = g, { movers, wallers, frames, STEP, barrierY } = plan;
        g.run(t => {
            const { outAt, total } = plan.until(t);
            g.base(null, 'breakthrough');
            // 계엄군 봉쇄선 — 띠와 굵은 점선
            ctx.fillStyle = ALERT; ctx.globalAlpha = 0.14; ctx.fillRect(0, barrierY - 5, W, 10); ctx.globalAlpha = 1;
            ctx.save();
            ctx.strokeStyle = ALERT; ctx.lineWidth = 4; ctx.setLineDash([12, 6]);
            ctx.beginPath(); ctx.moveTo(4, barrierY); ctx.lineTo(W - 4, barrierY); ctx.stroke();
            ctx.restore();
            wallers.forEach(w => g.dot(w.x, w.y, w.color, 1, w.hurt && t > 2000 ? ALERT : g.edge(w.color)));
            const k = Math.min(frames.length - 1, t / STEP), a = frames[Math.floor(k)], b = frames[Math.ceil(k)], f = k % 1;
            const leaving = !r.success && t >= outAt;
            let stopped = 0, walledNow = 0, inCount = 0;
            movers.forEach((m, n) => {
                const done = t >= m.at;
                if (done) { if (m.kind === 'in') inCount++; else if (m.kind === 'wall') walledNow++; else stopped++; }
                const y = a[n * 2 + 1] + (b[n * 2 + 1] - a[n * 2 + 1]) * f;
                if (y > g.H + g.dotR) return;
                g.dot(a[n * 2] + (b[n * 2] - a[n * 2]) * f, y, m.color, 1, (m.kind === 'in' ? leaving : m.hurt && done) ? ALERT : g.edge(m.color));
            });
            g.label(i18n('sim.siege.17'), 8, barrierY - 10, ALERT);
            if (r.wallSeats.length) g.label(i18n('sim.siege.18', { wallSeats: r.wallSeats.length }), CX + plan.GAP * 12, g.gateY + 4, C.dim);
            g.title(i18n('sim.siege.19', { inCount, need: r.need }),
                i18n('sim.siege.22', { stopped, walledNow: r.walled.length ? (" " + i18n('sim.siege.20', { walledNow })) : '', hurtSeats: r.hurtSeats.length ? (" " + i18n('sim.siege.21', { hurtSeats: r.hurtSeats.length })) : '' }),
                inCount >= r.need ? OK : (leaving ? ALERT : null));
            if (t > total) g.banner(r.success ? i18n('sim.siege.23') : i18n('sim.siege.24'), r.success ? OK : ALERT);
            else if (leaving) g.banner(i18n('sim.siege.25'), ALERT, 14);
        }, skipped => (skipped ? plan.until(Infinity) : plan).total, finish);
    }

    // ---- 의장석 점거 애니메이션 ----
    // 점거하는 의원들이 자리에서 일어나 자기 줄 → 통로 → 의장석으로 몰려가 둘러싼다. 경호권을 발동하면 경위들이 입구로 들어와 맞붙는다.
    // 성공하면 의장이 의장석을 떠나고 점거가 이어지며, 실패하면 점거 의원들이 밀려나 자리로 돌아간다.
    function runObstructAnim(cvs, r, finish) {
        const g = animScene(cvs);
        const { ctx, C, CX, dotR, dots, V, gateY, ALERT, OK, GOLD, podium } = g;
        const hurtSet = new Set(r.hurtSeats.map(s => s.i));
        const partSet = new Set(r.part.map(s => s.i));
        // 의장석 둘레 자리 (안쪽부터 차례로 채움) — 서로 겹치지 않게 벌집 모양으로, 단상 · 의장 · 글자 자리는 비운다
        const slots = [], gap = dotR * 2.12, need = r.part.length + 60, span = Math.ceil(Math.sqrt(need)) + 8;
        for (let row = -span; row <= span; row++) for (let k = -span; k <= span; k++) {
            const x = (k + (row & 1) * 0.5) * gap, y = row * gap * 0.866;
            if (Math.abs(x) > podium.w / 2 + dotR || y < podium.speakerY - podium.y - dotR * 2.4 || y > podium.h / 2 + 13 + dotR) slots.push([podium.x + x, podium.y + y, Math.hypot(x, y * 1.2)]);
        }
        slots.sort((a, b) => a[2] - b[2]).splice(need);
        const RUSH = 1300, CLASH = 1500;
        const movers = r.part.map((s, k) => {
            const d = dots[s.i];
            const path = d ? g.seatToFoot(d).concat([slots[k]]) : [slots[k], slots[k]];
            return { s, color: (d && d.color) || s.party.color, path, len: polyLen(path), start: Math.random() * RUSH, hurt: hurtSet.has(s.i) };
        });
        // 일찍 출발한 순서대로 안쪽 자리를 차지하도록 정렬해 다시 배정
        movers.sort((a, b) => a.start - b.start).forEach((m, k) => { const d = dots[m.s.i]; m.path = d ? g.seatToFoot(d).concat([slots[k]]) : [slots[k], slots[k]]; m.len = polyLen(m.path); });
        const guardN = r.guard ? Math.min(40, Math.max(6, Math.round(r.part.length * 0.35))) : 0;
        const guards = Array.from({ length: guardN }, (_, k) => {
            const target = slots[Math.min(slots.length - 1, r.part.length + k)];
            const gx = CX + (Math.random() * 2 - 1) * g.gateHalf;
            const path = [[gx, g.H + 10], [gx, gateY], target];
            return { path, len: polyLen(path), start: RUSH * 0.6 + Math.random() * 600 };
        });
        const arriveAll = Math.max(RUSH, ...movers.map(m => m.start + m.len / V), ...guards.map(m => m.start + m.len / V));
        const clashEnd = arriveAll + CLASH;
        // 결과: 실패하면 점거 의원들이 밀려나 자리로, 성공하면 의장이 의장석을 떠난다
        let total = clashEnd + 900;
        if (!r.success) movers.forEach(m => { m.back = m.path.slice().reverse(); m.backLen = polyLen(m.back); m.backStart = clashEnd + Math.random() * 400; total = Math.max(total, m.backStart + m.backLen / V + 200); });
        const speakerPath = [[podium.x, podium.speakerY], [podium.x, podium.speakerY - 6], [CX + g.gateHalf * 0.4, gateY], [CX + g.gateHalf * 0.4, g.H + 12]];
        const speakerLen = polyLen(speakerPath);
        if (r.success) total = Math.max(total, clashEnd + speakerLen / V + 300);

        g.run(t => {
            g.base(i => !partSet.has(i) || !movers.some(m => m.s.i === i && t >= m.start), 'occupy', false);
            // 의장
            let sx = podium.x, sy = podium.speakerY, salpha = 1;
            if (r.success && t > clashEnd) { [sx, sy] = polyAt(speakerPath, (t - clashEnd) * V); if (sy > gateY) salpha = Math.max(0, 1 - (sy - gateY) / 30); }
            g.dot(sx, sy, GOLD, salpha, C.text, dotR * 1.1);
            const clashing = t >= arriveAll * 0.7 && t < clashEnd;
            const jit = () => (clashing ? (Math.random() - 0.5) * Math.min(3, dotR * 0.3) : 0);
            guards.forEach(m => {
                const lt = t - m.start;
                if (lt < 0) return;
                const [x, y] = polyAt(m.path, lt * V);
                g.dot(x + jit(), y + jit(), g.modern ? '#52525b' : '#9aa0a6', 1, null, dotR * 0.95);
            });
            let atPodium = 0;
            movers.forEach(m => {
                const lt = t - m.start;
                if (lt < 0) return;
                let x, y;
                if (m.back && t >= m.backStart) {
                    const bd = (t - m.backStart) * V;
                    [x, y] = polyAt(m.back, bd);
                } else {
                    const d = lt * V;
                    [x, y] = polyAt(m.path, d);
                    if (d >= m.len) atPodium++;
                }
                g.dot(x + jit(), y + jit(), m.color, 1, m.hurt && t > arriveAll ? ALERT : null);
            });
            g.title(i18n('sim.siege.27', { atPodium, part: r.part.length, guardN: guardN ? (" " + i18n('sim.siege.26', { guardN })) : '' }), `『${r.billTitle}』${r.direct ? (" " + i18n('sim.siege.28')) : ''}${r.hurtSeats.length ? (" " + i18n('sim.siege.21', { hurtSeats: r.hurtSeats.length })) : ''}`, null);
            if (t > total) g.banner(r.success ? i18n('sim.siege.29') : i18n('sim.siege.30'), r.success ? OK : ALERT);
            else if (t >= clashEnd) g.banner(r.success ? i18n('sim.siege.31') : i18n('sim.siege.32'), r.success ? OK : ALERT, 14);
            else if (clashing) g.banner(i18n('sim.siege.33'), ALERT, 14);
        }, total, finish);
    }

    // ================= 물리적 의사 방해 (의장석 점거) =================
    function pendingBills() {
        return (typeof bills !== 'undefined' ? bills : []).filter(b => !b.isMartialLawLift && (b.tabledTo || 'parliament') !== 'council'
            && getBillOverallStatus(b) === 'pending' && b.houseStatus === 'pending');
    }
    function obstructorParties() {
        const ids = Object.keys(ui.obstructors).filter(k => ui.obstructors[k]);
        return ids.map(partyById).filter(Boolean);
    }
    function obstructOdds() {
        const seats = houseSeats();
        const hurt = injuredKeys('house');
        const obs = obstructorParties();
        const obsSeats = seats.filter(s => obs.includes(s.party) && !hurt.has(s.key));
        const n = Math.round(obsSeats.length * ui.share / 100);
        const total = Math.max(1, seats.length);
        const others = seats.filter(s => !obs.includes(s.party)).length;
        const coh = obsSeats.length ? obsSeats.reduce((a, s) => a + cohesionOf(s.party), 0) / obsSeats.length : 50;
        const f = [];
        const add = (label, v) => f.push({ label, v: Math.round(v) });
        add(i18n('sim.siege.34'), 15);
        add(i18n('sim.siege.35', { v: n, total: Math.round(n / total * 100) }), Math.min(40, n / total * 100 * 1.2));
        add(i18n('sim.siege.36', { others, total: Math.round(others / total * 100) }), -(others / total * 100 - 50) * 0.4);
        add(i18n('sim.siege.37', { coh: Math.round(coh) }), (coh - 50) * 0.4);
        if (ui.guard) add(i18n('sim.siege.38', { speakerName: speakerName() ? ' ' + speakerName() : '' }), -20);
        if (ui.direct && !S.advancedAct) add(i18n('sim.siege.39'), -10);
        if (S.advancedAct) add(i18n('sim.siege.40'), -10);
        const raw = f.reduce((a, x) => a + x.v, 0);
        return { f, n, obsSeats, seats, chance: clamp(Math.round(raw), 5, 90) };
    }

    function obstruct() {
        const bill = bills.find(b => b.id === ui.billId);
        if (!bill) { showCustomAlert(i18n('sim.siege.41')); return; }
        const obs = obstructorParties();
        if (!obs.length) { showCustomAlert(i18n('sim.siege.42')); return; }
        const odds = obstructOdds();
        if (!odds.n) { showCustomAlert(i18n('sim.siege.43')); return; }
        showCustomConfirm(i18n('sim.siege.44', { title: bill.title, name: obs.map(p => p.name).join(' · '), odds: odds.n, chance: odds.chance }), () => {
            const success = Math.random() * 100 < odds.chance;
            // 점거 인원과 부상자는 미리 정해 애니메이션에 보여 준 뒤 그대로 반영
            const part = odds.obsSeats.slice().sort(() => Math.random() - 0.5).slice(0, odds.n);
            const hurtN = Math.max(ui.guard ? 1 : 0, Math.round(odds.n * (0.02 + Math.random() * 0.04) * (ui.guard ? 1.6 : 1)));
            const pool = part.slice().sort(() => Math.random() - 0.5).concat(odds.seats.filter(s => !obs.includes(s.party)).sort(() => Math.random() - 0.5).slice(0, Math.ceil(hurtN / 4)));
            const hurtSeats = pool.filter(s => !S.injured.some(x => x.ch === 'house' && x.key === s.key)).slice(0, hurtN);
            const direct = ui.direct && !S.advancedAct, guard = ui.guard;
            playObstruct({ part, hurtSeats, success, guard, direct, billTitle: bill.title },
                () => applyObstruct(bill, obs, odds, success, hurtSeats, guard, direct));
        });
    }
    function applyObstruct(bill, obs, odds, success, hurtSeats, guard, direct) {
        const mult = S.advancedAct ? 2 : 1;
        const effects = [];
        if (direct && bill.committeeStatus === 'pending') { bill.committeeStatus = 'pass'; bill.t64DirectTabled = true; effects.push(i18n('sim.siege.45')); }
        if (success) {
            bill.t64Obstructed = (bill.t64Obstructed || 0) + 1;
            effects.push(i18n('sim.siege.46', { title: bill.title, t64Obstructed: bill.t64Obstructed }));
        } else {
            effects.push(i18n('sim.siege.47'));
        }
        // 지지율 페널티
        const pen = (success ? 0.05 : 0.08) * mult;
        obs.forEach(p => cutSupport(p, 1 - pen));
        effects.push(i18n('sim.siege.49', { name: obs.map(p => p.name).join(' · '), pen: Math.round(pen * 100), advancedAct: S.advancedAct ? (" " + i18n('sim.siege.48')) : '' }));
        if (guard) {
            const gov = parties.filter(p => isGovParty(p) && !obs.includes(p));
            if (gov.length) { gov.forEach(p => cutSupport(p, 1 - 0.02 * mult)); effects.push(i18n('sim.siege.50', { name: gov.map(p => p.name).join(' · '), mult: 2 * mult })); }
        }
        // 부상 — 점거 의원 위주, 경호권이면 더 많이
        const hurtList = hurtSeats.length ? injure(hurtSeats, hurtSeats.length) : [];
        if (hurtList.length) effects.push(i18n('sim.siege.11', { hurtList: hurtList.join(', ') }));
        addLog('obstruct', i18n('sim.siege.51', { title: bill.title }), odds.chance, success, effects);
        ui.lastBillId = bill.id;
        rerender();
    }

    // ---- 부상 결석: 표결에서 빼고, 표결을 확정할 때마다 하나씩 회복 ----
    function injuredIndexes(ch) {
        let bySeat = [];
        try { bySeat = seatAssignments(ch).bySeat || []; } catch (e) { return []; }
        const keys = injuredKeys(ch);
        return bySeat.map((k, i) => (keys.has(k) ? i : -1)).filter(i => i >= 0);
    }
    function clearInjuredVotes(ch) {
        if (typeof voteState === 'undefined' || !voteState[ch]) return 0;
        let n = 0;
        injuredIndexes(ch).forEach(i => { if (voteState[ch][i]) { delete voteState[ch][i]; n++; } });
        return n;
    }
    // 표결 버튼(confirmChamberVote)은 투표 연출을 돌린 뒤 finalizeChamberVote로 결과를 기록한다 —
    // 부상자 표는 연출 전에 빼고, 회복은 결과가 실제로 기록될 때 한 번
    const origStart = window.confirmChamberVote;
    window.confirmChamberVote = function (chamber) {
        clearInjuredVotes(chamber);
        return origStart.apply(this, arguments);
    };
    const origConfirm = window.finalizeChamberVote || origStart;
    window[window.finalizeChamberVote ? 'finalizeChamberVote' : 'confirmChamberVote'] = function (chamber) {
        clearInjuredVotes(chamber);
        const before = (typeof bills !== 'undefined' && bills.find(b => b.id === activeBillIdSafe())) || null;
        const hist = before ? (before.voteHistory || []).length : 0;
        const r = origConfirm.apply(this, arguments);
        // 표결이 실제로 확정됐을 때만 회복이 한 번 진행
        if (before && (before.voteHistory || []).length > hist) {
            S.injured.forEach(x => { if (x.ch === chamber) x.left -= 1; });
            S.injured = S.injured.filter(x => x.left > 0);
            renderSiege();
        }
        return r;
    };
    function activeBillIdSafe() { try { return activeBillId; } catch (e) { return null; } } // eslint-disable-line no-undef
    ['applyPartyVote', 'applyFactionVote'].forEach(fn => {
        const orig = window[fn];
        if (typeof orig !== 'function') return;
        window[fn] = function () {
            const r = orig.apply(this, arguments);
            let n = 0;
            chamberList().forEach(ch => { n += clearInjuredVotes(ch); });
            if (n) { try { redrawAll(); updateVoteResults(); } catch (e) { /* 화면 준비 전 */ } }
            return r;
        };
    });
    const origSeatCard = window.showSeatInfoCard;
    window.showSeatInfoCard = function (chamber, hit) {
        const r = origSeatCard.apply(this, arguments);
        let key = null;
        try { key = (seatAssignments(chamber).bySeat || [])[hit]; } catch (e) { /* 배정 전 */ }
        const x = key && S.injured.find(y => y.ch === chamber && y.key === key);
        const body = document.getElementById('seatInfoCardBody');
        if (x && body) body.insertAdjacentHTML('beforeend', `<div class="siege-hurt-row">${esc(i18n('sim.siege.52'))} ${x.left}${esc(i18n('sim.siege.53'))}</div>`);
        return r;
    };

    // ================= 화면: 입법 › 공성전 =================
    function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
    (function addTab() {
        const law = document.getElementById('mainContentLaw');
        const bar = law && law.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        const after = document.getElementById('subTabVote');
        const btn = el(`<button class="sub-tab-btn" onclick="switchSubTab('law','siege')" id="subTabSiege">${esc(i18n('sim.siege.54'))}</button>`);
        if (after && after.nextSibling) bar.insertBefore(btn, after.nextSibling); else bar.appendChild(btn);
        law.appendChild(el(`<div id="contentSiege" class="sub-tab-content"></div>`));
    })();
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'law' && sub === 'siege') renderSiege();
        return r;
    };

    const factorRow = x => `<div class="siege-factor"><span>${esc(x.label)}</span><span class="${x.v >= 0 ? 'siege-plus' : 'siege-minus'}">${x.v >= 0 ? '+' : ''}${x.v}%p</span></div>`;
    const resultCard = e => e ? `<div class="siege-result ${e.success ? 'ok' : 'fail'}">
            <div class="siege-result-head"><span class="siege-badge ${e.success ? 'ok' : 'fail'}">${e.success ? esc(i18n('sim.siege.55')) : esc(i18n('sim.siege.56'))}</span><span>${esc(e.title)}</span></div>
            <div class="siege-dim siege-small">${esc(e.date)} ${esc(i18n('sim.siege.57'))} ${e.chance}%</div>
            <ul>${e.effects.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
            ${e.kind === 'obstruct' && !e.success && ui.lastBillId ? `<button type="button" class="siege-btn" data-act="tovote">${esc(i18n('sim.siege.58'))}</button>` : ''}
        </div>` : '';
    const chip = (text, cls) => `<span class="siege-stat ${cls || ''}">${text}</span>`;
    const dot = c => `<i class="siege-dot" style="background:${esc(c)}"></i>`;
    const animControls = () => `<div class="siege-animrow">
            <label class="siege-toggle"><input type="checkbox" data-in="anim" ${ui.anim ? 'checked' : ''}><span>${esc(i18n('sim.siege.59'))}</span></label>
            <div class="siege-speed ${ui.anim ? '' : 'siege-off'}"><span class="siege-dim">${esc(i18n('sim.siege.60'))}</span>${ANIM_SPEEDS.map(v => `<button type="button" class="${(ui.animSpeed || 1) === v ? 'on' : ''}" data-speed="${v}">${v}×</button>`).join('')}</div>
        </div>`;
    const blockadeWord = v => (v >= 80 ? i18n('sim.siege.61') : v >= 60 ? i18n('sim.siege.62') : v >= 35 ? i18n('sim.siege.63') : i18n('sim.siege.64'));
    const emptyState = (icon, text, extra) => `<div class="siege-empty"><div class="siege-empty-icon">${icon}</div><div>${text}</div>${extra || ''}</div>`;
    // 확률 게이지 — 큰 숫자 + 막대
    const gauge = (label, chance, sub) => `<div class="siege-gauge"><div class="siege-gauge-head"><span>${label}</span><b class="${chance >= 50 ? 'hi' : chance >= 25 ? 'mid' : 'lo'}">${chance}%</b></div>
        <div class="siege-bar"><span style="width:${chance}%"></span></div>${sub ? `<div class="siege-dim siege-small">${sub}</div>` : ''}</div>`;

    // 계엄령은 권한 주체(대통령 · 총리 · 내각)의 탭에서 선포한다 — 그 탭으로 데려가고, 주체가 없으면 정부 형태 · 권한의 계엄령 권한 주체로
    const MARTIAL_TAB = { president: ['president', 'presidentEmergencyPowers'], pm: ['pm', 'pmEmergencyPowers'], cabinet: ['cabinetmembers', 'cabinetEmergencyPowers'] };
    function martialTabLabel() {
        const h = emergencyPowers.martialLaw.holder;
        return h === 'cabinet' ? i18n('sim.mainContentCabinet.4') : MARTIAL_TAB[h] ? effRoleLabel(h) : i18n('sim.mainContentCabinet.1');
    }
    function goDeclareMartialLaw() {
        const t = MARTIAL_TAB[emergencyPowers.martialLaw.holder];
        switchSubTab('cabinet', t ? t[0] : 'system');
        const target = document.getElementById(t ? t[1] : 'emergencyHolderNoneMartialLaw');
        const block = t ? target : target && target.closest('div[style*="margin-top"]');
        if (block) {
            block.scrollIntoView({ behavior: 'smooth', block: 'center' });
            block.classList.add('siege-flash');
            setTimeout(() => block.classList.remove('siege-flash'), 1600);
        }
        if (!t) showCustomAlert(i18n('sim.siege.65'));
    }

    function renderBreakPanel(seats, last) {
        const res = last && last.kind === 'breakthrough' ? resultCard(last) : '';
        const ml = emergencyPowers.martialLaw;
        if (!ml.active) return res + emptyState('🚧', `${esc(i18n('sim.siege.66'))}<br>${esc(i18n('sim.siege.67'))}`,
            `<button type="button" class="siege-btn" data-act="martial">${esc(martialTabLabel())} ${esc(i18n('sim.siege.68'))}</button>`);
        if (HemiCoup() && HemiCoup().junta) return res + emptyState('🎖', `${esc(i18n('sim.siege.69'))}<br>${esc(i18n('sim.siege.70'))}`);
        const o = breakthroughOdds();
        const total = Math.max(1, o.seats.length);
        const needPct = o.need / total * 100;
        const segs = o.groups.map(g => ({ g, v: g.try * g.prob })).filter(x => x.v > 0.5);
        let html = `<div class="siege-meter-box">
                <div class="siege-meter-head"><span>${esc(i18n('sim.siege.71'))} <b>${Math.round(o.expected)}</b>${esc(i18n('sim.siege.72'))}</span><span class="siege-dim">${esc(i18n('sim.history.84'))} ${o.seats.length} ${esc(i18n('sim.siege.73'))} ${o.need}</span></div>
                <div class="siege-meter">${segs.map(x => `<span style="width:${x.v / total * 100}%;background:${esc(x.g.p.color)}" title="${esc(x.g.p.name)} ${esc(i18n('sim.siege.74'))} ${esc(i18n('sim.common.people', { count: Math.round(x.v) }))}"></span>`).join('')}
                    <em style="left:${needPct}%"></em></div>
                <div class="siege-meter-legend">${segs.map(x => `<span>${dot(x.g.p.color)}${esc(x.g.p.name)} ${Math.round(x.v)}</span>`).join('')}<span class="siege-need">${esc(i18n('sim.siege.75'))} ${o.need}</span></div>
            </div>
            ${gauge(esc(i18n('sim.siege.76')), o.chance, esc(i18n('sim.siege.77')))}
            <div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.78'))}</div>
                <div class="siege-row"><span class="siege-lbl">${esc(i18n('sim.siege.79'))}</span><input type="range" min="0" max="100" value="${blockade()}" data-in="blockade" data-live="blockadeVal"><b id="blockadeVal">${blockade()} · ${blockadeWord(blockade())}</b></div>
                <div class="siege-dim siege-small">${esc(i18n('sim.siege.80'))}</div>
                <label class="siege-toggle"><input type="checkbox" data-in="citizens" ${ui.citizens ? 'checked' : ''}><span>${esc(i18n('sim.siege.81'))} <em>${esc(i18n('sim.siege.82'))}</em></span></label>
            </div>
            <div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.83'))}</div>
                <div class="siege-dim siege-small" style="margin-bottom:6px">${esc(i18n('sim.siege.84'))}</div>
                <div class="siege-chips">${seatParties(o.seats).map(p => `<label class="siege-chip ${ui.blockers[p.id] ? 'on' : ''}"><input type="checkbox" data-blk="${esc(p.id)}" ${ui.blockers[p.id] ? 'checked' : ''}>${dot(p.color)}${esc(p.name)}</label>`).join('')}</div>
                ${o.wall.pool.length ? `<div class="siege-row"><span class="siege-lbl">${esc(i18n('sim.siege.85'))}</span><input type="range" min="5" max="100" step="5" value="${ui.blockShare}" data-in="blockShare" data-live="blockShareVal"><b id="blockShareVal">${ui.blockShare}%</b></div>
                <div class="siege-dim siege-small">${esc(i18n('sim.siege.86'))} ${o.wall.n}${esc(i18n('sim.siege.87'))} ${Math.round(o.wall.stop * 100)}%</div>` : ''}
            </div>
            <div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.88'))}</div>
                ${o.groups.map(g => `<div class="siege-prow${g.blocker ? ' siege-off' : ''}">
                    <div class="siege-prow-head">${dot(g.p.color)}<b>${esc(g.p.name)}</b>${isGovParty(g.p) ? `<span class="siege-tag">${esc(i18n('sim.district.163'))}</span>` : ''}<span class="siege-dim">${g.n}${esc(i18n('sim.party.11'))}</span>
                        <span class="siege-prow-exp">${g.blocker ? esc(i18n('sim.siege.89')) : `${esc(i18n('sim.siege.90'))} ${Math.round(g.prob * 100)}${esc(i18n('sim.siege.91'))} <b>${Math.round(g.try * g.prob)}</b>`}</span></div>
                    ${g.blocker ? '' : `<div class="siege-row"><span class="siege-lbl">${esc(i18n('sim.siege.92'))}</span><input type="range" min="0" max="100" step="5" value="${rateOf(g.p)}" data-rate="${esc(g.p.id)}" data-live="rate_${esc(g.p.id)}"><b id="rate_${esc(g.p.id)}">${rateOf(g.p)}%</b></div>`}
                </div>`).join('')}
            </div>
            ${animControls()}
            <button type="button" class="siege-go" data-act="break">${esc(i18n('sim.siege.93'))}</button>`;
        return html + res;
    }

    function renderObstructPanel(seats, ps, last) {
        const pb = pendingBills();
        if (ui.billId && !pb.some(b => b.id === ui.billId)) ui.billId = '';
        if (!ui.billId && pb.length) ui.billId = pb[0].id;
        if (!obstructorParties().length && ps.length) {
            const opp = ps.filter(p => !isGovParty(p)).sort((a, b) => seats.filter(s => s.party === b).length - seats.filter(s => s.party === a).length)[0];
            if (opp) ui.obstructors[opp.id] = true;
        }
        if (!pb.length) return emptyState('📜', `${esc(i18n('sim.siege.94'))}<br>${esc(i18n('sim.siege.95'))}`);
        const o = obstructOdds();
        const obs = obstructorParties();
        const total = Math.max(1, o.seats.length);
        const others = o.seats.filter(s => !obs.includes(s.party));
        const otherParties = seatParties(others);
        let html = `<div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.96'))}</div>
                <select data-in="bill">${pb.map(b => `<option value="${esc(b.id)}" ${b.id === ui.billId ? 'selected' : ''}>${esc(b.title)}${b.committeeStatus === 'pending' ? esc((" " + i18n('sim.siege.97'))) : ''}${b.t64Obstructed ? esc((" " + i18n('sim.siege.98', { t64Obstructed: b.t64Obstructed }))) : ''}</option>`).join('')}</select>
            </div>
            <div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.99'))}</div>
                <div class="siege-chips">${ps.map(p => `<label class="siege-chip ${ui.obstructors[p.id] ? 'on' : ''}"><input type="checkbox" data-obs="${esc(p.id)}" ${ui.obstructors[p.id] ? 'checked' : ''}>${dot(p.color)}${esc(p.name)}</label>`).join('')}</div>
                <div class="siege-row"><span class="siege-lbl">${esc(i18n('sim.siege.100'))}</span><input type="range" min="5" max="100" step="5" value="${ui.share}" data-in="share" data-live="shareVal"><b id="shareVal">${ui.share}%</b></div>
            </div>
            <div class="siege-vs">
                <div class="siege-vs-head"><span>${esc(i18n('sim.siege.101'))} <b>${o.n}</b>${esc(i18n('sim.siege.72'))}</span><span>${esc(i18n('sim.siege.102'))} <b>${others.length}</b>${esc(i18n('sim.siege.72'))}</span></div>
                <div class="siege-vs-bar">${obs.map(p => { const n = Math.round(o.obsSeats.filter(s => s.party === p).length * ui.share / 100); return n ? `<span style="width:${n / total * 100}%;background:${esc(p.color)}"></span>` : ''; }).join('')}
                    <span class="siege-vs-gap" style="flex:1"></span>
                    ${otherParties.map(p => `<span class="siege-vs-opp" style="width:${others.filter(s => s.party === p).length / total * 100}%;background:${esc(p.color)}"></span>`).join('')}</div>
            </div>
            <div class="siege-group"><div class="siege-group-title">${esc(i18n('sim.siege.103'))}</div>
                <label class="siege-toggle"><input type="checkbox" data-in="guard" ${ui.guard ? 'checked' : ''}><span>${esc(i18n('sim.contentSystem.13'))}${speakerName() ? ' ' + esc(speakerName()) : ''} ${esc(i18n('sim.siege.104'))} <em>${esc(i18n('sim.siege.105'))}</em></span></label>
                <label class="siege-toggle ${S.advancedAct ? 'siege-off' : ''}"><input type="checkbox" data-in="direct" ${ui.direct && !S.advancedAct ? 'checked' : ''} ${S.advancedAct ? 'disabled' : ''}><span>${esc(i18n('sim.siege.39'))} <em>${S.advancedAct ? esc(i18n('sim.siege.106')) : esc(i18n('sim.siege.107'))}</em></span></label>
            </div>
            ${gauge(esc(i18n('sim.siege.108')), o.chance, '')}
            <details class="siege-factors"><summary class="siege-dim">${esc(i18n('sim.siege.109'))}</summary>${o.f.map(factorRow).join('')}<div class="siege-dim siege-small">${esc(i18n('sim.siege.110'))}</div></details>
            ${animControls()}
            <button type="button" class="siege-go" data-act="obstruct">${esc(i18n('sim.siege.111'))}</button>`;
        if (last && last.kind === 'obstruct') html += resultCard(last);
        return html;
    }

    function renderSiege() {
        const box = document.getElementById('contentSiege');
        if (!box) return;
        const ml = emergencyPowers.martialLaw;
        const seats = houseSeats();
        const ps = seatParties(seats);
        const last = S.log.find(x => x.id === ui.last);
        if (!ui.mode) ui.mode = ml.active ? 'break' : 'obstruct';
        const pbN = pendingBills().length;
        let html = `<div class="siege-head">
                <div class="siege-intro">${esc(i18n('sim.siege.112'))}</div>
                <div class="siege-stats">
                    ${ml.active ? chip(i18n('sim.siege.114', { suspendParliament: ml.suspendParliament ? esc((" " + i18n('sim.siege.113'))) : '' }), 'alert') : chip(esc(i18n('sim.siege.115')))}
                    ${chip(i18n('sim.siege.117', { advancedAct: S.advancedAct ? esc(i18n('sim.siege.116')) : esc(i18n('sim.tabs.10')) }), S.advancedAct ? 'on' : '')}
                    ${chip(esc(i18n('sim.siege.118', { injured: S.injured.length })), S.injured.length ? 'warn' : '')}
                    ${chip(esc(i18n('sim.siege.119', { pbN })))}
                </div>
            </div>`;
        if (!seats.length) html += emptyState('🏛', i18n('sim.siege.120'));
        html += `<div class="siege-modes">
                <button type="button" class="siege-mode ${ui.mode === 'break' ? 'active' : ''}" data-mode="break"><b>${esc(i18n('sim.siege.121'))}</b><span>${esc(i18n('sim.siege.122'))}</span>${ml.active ? '<i class="siege-live"></i>' : ''}</button>
                <button type="button" class="siege-mode ${ui.mode === 'obstruct' ? 'active' : ''}" data-mode="obstruct"><b>${esc(i18n('sim.siege.123'))}</b><span>${esc(i18n('sim.siege.124'))}</span></button>
            </div>
            <div class="siege-panel">${ui.mode === 'break' ? renderBreakPanel(seats, last) : renderObstructPanel(seats, ps, last)}</div>`;

        // --- 설정 · 부상 · 기록 (접어 둠) ---
        html += `<details class="siege-fold" ${ui.openSet ? 'open' : ''} data-fold="openSet"><summary>${esc(i18n('sim.siege.125'))}</summary>
                <label class="siege-toggle"><input type="checkbox" data-in="act" ${S.advancedAct ? 'checked' : ''}><span>${esc(i18n('sim.siege.126'))} <em>${esc(i18n('sim.siege.127'))}</em></span></label>
                <div class="siege-dim siege-small" style="margin:8px 0 2px">${esc(i18n('sim.siege.128'))}</div>
                ${ps.map(p => `<div class="siege-row"><span class="siege-lbl">${dot(p.color)}${esc(p.name)}</span><input type="range" min="0" max="100" step="5" value="${cohesionOf(p)}" data-coh="${esc(p.id)}" data-live="coh_${esc(p.id)}"><b id="coh_${esc(p.id)}">${cohesionOf(p)}</b></div>`).join('') || `<div class="siege-dim">${esc(i18n('sim.siege.129'))}</div>`}
            </details>
            <details class="siege-fold" ${ui.openHurt ? 'open' : ''} data-fold="openHurt"><summary>${esc(i18n('sim.siege.130'))}${S.injured.length})</summary>
                ${S.injured.length ? S.injured.map(x => `<div class="siege-hurt"><span>${esc(x.name)} <span class="siege-dim">${esc(x.party)}</span></span><span class="siege-dim">${esc(i18n('sim.siege.131'))} ${x.left}${esc(i18n('sim.siege.53'))}</span><button type="button" class="siege-btn siege-mini" data-heal="${esc(x.id)}">${esc(i18n('sim.siege.132'))}</button></div>`).join('')
                    : `<div class="siege-dim">${esc(i18n('sim.siege.133'))}</div>`}
            </details>
            <details class="siege-fold" ${ui.openLog ? 'open' : ''} data-fold="openLog"><summary>${esc(i18n('sim.siege.134'))}${S.log.length})</summary>
                ${S.log.length ? S.log.map(e => `<div class="siege-log-row"><span class="${e.success ? 'siege-plus' : 'siege-minus'}">${e.success ? '✔' : '✘'}</span><span class="siege-dim">${esc(e.date)}</span><span>${esc(e.title)}</span><span class="siege-dim">${e.chance}%</span></div>`).join('') : `<div class="siege-dim">${esc(i18n('sim.history.37'))}</div>`}
            </details>`;
        box.innerHTML = html;

        const on = (sel, ev, fn) => box.querySelectorAll(sel).forEach(n => n.addEventListener(ev, () => fn(n)));
        // 슬라이더는 끌 때 숫자만 바꾸고, 놓으면 다시 계산
        on('[data-live]', 'input', n => {
            const out = document.getElementById(n.dataset.live);
            if (!out) return;
            const v = Number(n.value);
            out.textContent = n.dataset.in === 'blockade' ? `${v} · ${blockadeWord(v)}` : n.dataset.rate || n.dataset.in === 'share' || n.dataset.in === 'blockShare' ? `${v}%` : String(v);
        });
        on('[data-mode]', 'click', n => { ui.mode = n.dataset.mode; renderSiege(); });
        on('[data-fold]', 'toggle', n => { ui[n.dataset.fold] = n.open; });
        on('[data-in="blockade"]', 'change', n => { ui.blockade = Number(n.value); renderSiege(); });
        on('[data-in="anim"]', 'change', n => { ui.anim = n.checked; renderSiege(); });
        on('[data-speed]', 'click', n => { ui.animSpeed = Number(n.dataset.speed) || 1; renderSiege(); });
        on('[data-blk]', 'change', n => { ui.blockers[n.dataset.blk] = n.checked; renderSiege(); });
        on('[data-in="blockShare"]', 'change', n => { ui.blockShare = Number(n.value); renderSiege(); });
        on('[data-in="citizens"]', 'change', n => { ui.citizens = n.checked; renderSiege(); });
        on('[data-rate]', 'change', n => { ui.rate[n.dataset.rate] = clamp(Number(n.value) || 0, 0, 100); renderSiege(); });
        on('[data-in="bill"]', 'change', n => { ui.billId = n.value; renderSiege(); });
        on('[data-obs]', 'change', n => { ui.obstructors[n.dataset.obs] = n.checked; renderSiege(); });
        on('[data-in="share"]', 'change', n => { ui.share = Number(n.value); renderSiege(); });
        on('[data-in="guard"]', 'change', n => { ui.guard = n.checked; renderSiege(); });
        on('[data-in="direct"]', 'change', n => { ui.direct = n.checked; renderSiege(); });
        on('[data-in="act"]', 'change', n => { S.advancedAct = n.checked; renderSiege(); });
        on('[data-coh]', 'change', n => { S.cohesion[n.dataset.coh] = Number(n.value); renderSiege(); });
        on('[data-heal]', 'click', n => { S.injured = S.injured.filter(x => x.id !== n.dataset.heal); renderSiege(); });
        on('[data-act="break"]', 'click', breakthrough);
        on('[data-act="obstruct"]', 'click', obstruct);
        on('[data-act="martial"]', 'click', goDeclareMartialLaw);
        on('[data-act="tovote"]', 'click', () => { try { selectBillForVote(ui.lastBillId); } catch (e) { /* 법안 없음 */ } switchSubTab('law', 'vote'); });
    }

    function refresh() { renderSiege(); }

    const style = document.createElement('style');
    style.textContent = `
        .siege-flash { outline: 2px solid #f0a030; outline-offset: 4px; transition: outline-color .4s; }
        #contentSiege { --siege-acc: #f0a030; --siege-alert: #e05555; --siege-ok: #3fbf7f; --siege-line: #333; --siege-soft: rgba(255,255,255,.03); --siege-dim: #888; --siege-text: #ddd; }
        html[data-theme-family="modern"] #contentSiege { --siege-acc: #d97706; --siege-alert: var(--m-danger, #dc2626); --siege-ok: var(--m-success, #16a34a); --siege-line: var(--m-border); --siege-soft: var(--m-surface-2); --siege-dim: var(--m-text-3); --siege-text: var(--m-text); }
        .siege-head { margin: 6px 0 10px; }
        .siege-intro { color: var(--siege-dim); font-size: .78rem; line-height: 1.6; margin-bottom: 8px; }
        .siege-stats { display: flex; flex-wrap: wrap; gap: 6px; }
        .siege-stat { font-size: .74rem; padding: 3px 8px; border: 1px solid var(--siege-line); color: var(--siege-dim); white-space: nowrap; }
        .siege-stat.alert { color: var(--siege-alert); border-color: var(--siege-alert); }
        .siege-stat.warn { color: var(--siege-acc); border-color: var(--siege-acc); }
        .siege-stat.on { color: var(--siege-text); border-color: var(--siege-text); }
        .siege-modes { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px; }
        .siege-mode { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; cursor: pointer; font-family: inherit; text-align: left; background: transparent; border: 1px solid var(--siege-line); color: var(--siege-dim); }
        .siege-mode b { font-size: .95rem; font-weight: normal; color: var(--siege-text); }
        .siege-mode span { font-size: .72rem; }
        .siege-mode.active { border-color: var(--siege-acc); box-shadow: inset 0 -3px 0 var(--siege-acc); }
        .siege-mode.active b { color: var(--siege-acc); }
        .siege-live { position: absolute; top: 9px; right: 10px; width: 8px; height: 8px; border-radius: 50%; background: var(--siege-alert); animation: siegepulse 1.2s infinite; }
        @keyframes siegepulse { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
        .siege-panel { border: 1px solid var(--siege-line); padding: 12px; margin-bottom: 10px; background: var(--siege-soft); }
        .siege-group { margin: 0 0 12px; }
        .siege-group-title { font-size: .72rem; color: var(--siege-dim); letter-spacing: 1px; margin-bottom: 6px; text-transform: uppercase; }
        .siege-panel select { width: 100%; box-sizing: border-box; }
        .siege-row { display: flex; align-items: center; gap: 8px; margin: 4px 0; font-size: .85rem; }
        .siege-row input[type=range] { flex: 1; min-width: 0; --ct-c: var(--siege-acc); }
        .siege-row b { min-width: 3.2em; text-align: right; font-weight: normal; color: var(--siege-text); white-space: nowrap; }
        .siege-lbl { min-width: 5.5em; color: var(--siege-dim); font-size: .78rem; display: flex; align-items: center; gap: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .siege-dim { color: var(--siege-dim); font-size: .8rem; } .siege-small { font-size: .72rem; }
        .siege-off { opacity: .5; }
        .siege-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; margin-right: 4px; vertical-align: middle; }
        .siege-toggle { display: flex; align-items: flex-start; gap: 8px; padding: 7px 0; font-size: .85rem; color: var(--siege-text); cursor: pointer; }
        .siege-toggle input { margin-top: 3px; --ct-c: var(--siege-acc); }
        .siege-toggle em { display: block; font-style: normal; font-size: .72rem; color: var(--siege-dim); }
        .siege-meter-box { margin-bottom: 10px; }
        .siege-meter-head { display: flex; justify-content: space-between; align-items: baseline; font-size: .85rem; color: var(--siege-text); margin-bottom: 6px; }
        .siege-meter-head b { font-size: 1.3rem; font-weight: normal; color: var(--siege-acc); }
        .siege-meter { position: relative; display: flex; height: 16px; background: rgba(127,127,127,.15); overflow: visible; }
        .siege-meter span { display: block; height: 100%; }
        .siege-meter em { position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; background: var(--siege-text); }
        .siege-meter-legend { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: .72rem; color: var(--siege-dim); margin-top: 6px; }
        .siege-need { color: var(--siege-text); }
        .siege-gauge { border: 1px solid var(--siege-line); padding: 10px; margin: 0 0 12px; }
        .siege-gauge-head { display: flex; justify-content: space-between; align-items: baseline; font-size: .85rem; color: var(--siege-text); }
        .siege-gauge-head b { font-size: 1.7rem; font-weight: normal; }
        .siege-gauge-head b.hi { color: var(--siege-ok); } .siege-gauge-head b.mid { color: var(--siege-acc); } .siege-gauge-head b.lo { color: var(--siege-alert); }
        .siege-bar { height: 8px; background: rgba(127,127,127,.2); margin: 6px 0; }
        .siege-bar span { display: block; height: 100%; background: var(--siege-acc); }
        .siege-prow { padding: 8px 0; border-bottom: 1px solid var(--siege-line); }
        .siege-prow:last-child { border-bottom: none; }
        .siege-prow-head { display: flex; align-items: center; gap: 6px; font-size: .85rem; flex-wrap: wrap; }
        .siege-prow-head b { font-weight: normal; color: var(--siege-text); }
        .siege-prow-exp { margin-left: auto; font-size: .74rem; color: var(--siege-dim); }
        .siege-prow-exp b { color: var(--siege-acc); }
        .siege-tag { font-size: .66rem; padding: 0 5px; border: 1px solid var(--siege-acc); color: var(--siege-acc); }
        .siege-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
        .siege-chip { display: inline-flex; align-items: center; gap: 2px; font-size: .82rem; border: 1px solid var(--siege-line); padding: 5px 10px; cursor: pointer; color: var(--siege-dim); }
        .siege-chip input { display: none; }
        .siege-chip.on { border-color: var(--siege-acc); color: var(--siege-text); background: color-mix(in srgb, var(--siege-acc) 12%, transparent); }
        .siege-vs { margin: 0 0 12px; }
        .siege-vs-head { display: flex; justify-content: space-between; font-size: .8rem; color: var(--siege-dim); margin-bottom: 5px; }
        .siege-vs-head b { color: var(--siege-text); font-weight: normal; font-size: 1rem; }
        .siege-vs-bar { display: flex; height: 14px; gap: 1px; background: rgba(127,127,127,.12); }
        .siege-vs-bar span { display: block; height: 100%; }
        .siege-vs-opp { opacity: .45; }
        .siege-factors { margin: -6px 0 12px; font-size: .8rem; } .siege-factors summary { cursor: pointer; }
        .siege-factor { display: flex; justify-content: space-between; gap: 8px; font-size: .78rem; color: var(--siege-dim); padding: 2px 0; }
        .siege-plus { color: var(--siege-ok); } .siege-minus { color: var(--siege-alert); }
        .siege-go { width: 100%; cursor: pointer; font-family: inherit; font-size: 1rem; padding: 12px; background: transparent; border: 2px solid var(--siege-acc); color: var(--siege-acc); letter-spacing: 1px; margin-top: 4px; }
        .siege-go:hover { background: color-mix(in srgb, var(--siege-acc) 14%, transparent); }
        .siege-btn { cursor: pointer; font-family: inherit; font-size: .85rem; padding: 6px 12px; background: transparent; border: 1px solid var(--siege-line); color: var(--siege-text); margin-top: 8px; }
        .siege-mini { margin: 0; padding: 2px 8px; font-size: .75rem; }
        .siege-animrow { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 4px; }
        .siege-speed { display: inline-flex; align-items: center; gap: 4px; }
        .siege-speed button { cursor: pointer; font-family: inherit; font-size: .75rem; padding: 3px 8px; background: transparent; border: 1px solid var(--siege-line); color: var(--siege-dim); }
        .siege-speed button.on { border-color: var(--siege-acc); color: var(--siege-acc); }
        html[data-theme-family="modern"] .siege-speed button { border-radius: var(--m-radius-lg, 999px); }
        .siege-empty { text-align: center; padding: 22px 10px; color: var(--siege-dim); font-size: .85rem; line-height: 1.7; }
        .siege-empty-icon { font-size: 1.8rem; margin-bottom: 4px; }
        .siege-panel > .siege-result:first-child { margin: 0 0 4px; }
        .siege-result { margin-top: 12px; padding: 10px 12px; border: 1px solid var(--siege-line); border-left: 4px solid var(--siege-dim); }
        .siege-result.ok { border-left-color: var(--siege-ok); } .siege-result.fail { border-left-color: var(--siege-alert); }
        .siege-result-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: .92rem; color: var(--siege-text); margin-bottom: 2px; }
        .siege-badge { font-size: .74rem; padding: 1px 7px; border: 1px solid currentColor; }
        .siege-badge.ok { color: var(--siege-ok); } .siege-badge.fail { color: var(--siege-alert); }
        .siege-result ul { margin: 6px 0 0 18px; padding: 0; font-size: .8rem; color: var(--siege-dim); line-height: 1.6; }
        .siege-fold { border: 1px solid var(--siege-line); padding: 0 12px; margin-bottom: 8px; }
        .siege-fold > summary { cursor: pointer; padding: 9px 0; font-size: .85rem; color: var(--siege-text); }
        .siege-fold[open] { padding-bottom: 10px; }
        .siege-hurt { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: 1px solid var(--siege-line); font-size: .82rem; color: var(--siege-text); }
        .siege-hurt-row { color: #f0a030; }
        .siege-log-row { display: grid; grid-template-columns: 1.2em auto 1fr auto; gap: 8px; padding: 4px 0; font-size: .8rem; color: var(--siege-text); border-bottom: 1px solid var(--siege-line); }
        html[data-theme-family="modern"] .siege-stat { border-radius: var(--m-radius-lg, 999px); background: var(--m-surface); }
        html[data-theme-family="modern"] .siege-mode { border-radius: var(--m-radius-lg, 12px); background: var(--m-surface); }
        html[data-theme-family="modern"] .siege-mode b { font-weight: 600; }
        html[data-theme-family="modern"] .siege-mode.active { box-shadow: inset 0 0 0 1px var(--siege-acc); background: color-mix(in srgb, var(--siege-acc) 7%, var(--m-surface)); }
        html[data-theme-family="modern"] .siege-panel, html[data-theme-family="modern"] .siege-fold { border-radius: var(--m-radius-lg, 14px); }
        html[data-theme-family="modern"] .siege-fold { background: var(--m-surface); }
        html[data-theme-family="modern"] .siege-gauge, html[data-theme-family="modern"] .siege-result { border-radius: var(--m-radius-lg, 12px); background: var(--m-surface); }
        html[data-theme-family="modern"] .siege-result { border-left-width: 4px; }
        html[data-theme-family="modern"] .siege-meter, html[data-theme-family="modern"] .siege-vs-bar, html[data-theme-family="modern"] .siege-bar { border-radius: var(--m-radius-sm, 6px); overflow: hidden; }
        html[data-theme-family="modern"] .siege-meter { overflow: visible; }
        html[data-theme-family="modern"] .siege-meter span:first-child { border-radius: var(--m-radius-sm, 6px) 0 0 var(--m-radius-sm, 6px); }
        html[data-theme-family="modern"] .siege-chip, html[data-theme-family="modern"] .siege-tag, html[data-theme-family="modern"] .siege-badge { border-radius: var(--m-radius-lg, 999px); }
        html[data-theme-family="modern"] .siege-go { border-radius: var(--m-radius-lg, 12px); font-weight: 600; letter-spacing: 0; border: none; background: var(--siege-acc); color: #fff; }
        html[data-theme-family="modern"] .siege-go:hover { filter: brightness(1.08); }
        html[data-theme-family="modern"] .siege-btn { border-radius: var(--m-radius-sm, 8px); border-color: var(--m-border-strong); }
        html[data-theme-family="modern"] .siege-group-title { text-transform: none; letter-spacing: 0; font-weight: 600; }
    `;
    document.head.appendChild(style);
    // 튜토리얼(미리보기 과정)이 진행 상황을 읽고 모드를 바꾸는 창구
    window.HemiSiege = { get log() { return S.log; }, get lastCrowd() { return lastCrowd; }, setMode(m) { ui.mode = m; renderSiege(); } };
    window.addEventListener('load', () => setTimeout(refresh, 0));
})();
