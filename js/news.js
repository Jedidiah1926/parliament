// ===== 여론 › 기사 · 국정 지지율 (1.7.0) =====
// - 여론 › 기사: 기사 작성 · 수정 · 삭제 · 발행. 제목 · 부제 · 본문 · 날짜 · 언론사 · 기자 · 대표 사진 · 유형,
//   정당 · 정치인 · 정부 · 법안 연결, 발행할 때 지지율 효과(정당 지지율 · 국정 지지율)와 영향 범위(전국 · 권역 · 지역구).
//   발행하면 효과가 한 번 들어가고, 발행을 취소하면 들어간 만큼 정확히 되돌린다.
// - 여론 › 시민 여론 · 이민자 여론 › 국정 지지율: 대통령 · 총리(또는 집단지도체제 의장) · 내각 지지율을 시민 · 이민자로 따로 (여론 › 종합의
//   "따로 정하기"를 끄면 같은 값). 신문 · 그래프 · 여론조사 · 조건이 보는 값은 둘을 인구로 합친 전체 지지율(head). 날짜별 기록,
//   자동 여론 변동(켜기 · 끄기 — 끄면 지금처럼 손으로만): 경제지표 · 기준값 회귀 · 여당 지지율 연동 · 총선 뒤 허니문.
// - 오른쪽 시각 화면 "여론 · 기사": 신문 사이트(메인 · 언론사별 · 주제별 · 기사 전문)와 여론 추이 그래프(정당 지지율 · 국정 지지율 · 기사 시점), 사진으로 저장.
// - 언론사 · 여론조사 (1.7.2, js/media.js — window.HemiMedia): 등록한 언론사의 기사는 그 언론사의 영향력 · 선호도만큼 효과가 달라지고(a.adj),
//   활동 금지 · 폐쇄된 언론사나 검열에 걸린 기사는 발행이 막힌다(a.censored). 여기서는 있을 때만 부른다.
// 세이브의 news 칸에 저장된다. 다른 파일 · 스크립트 모드는 window.HemiNews로.
/* global getAppState, setAppState, parties, coalitions, elecStore, chamberList, chamberDisplayName, govType, president, pm, collectiveChair,
   effRoleLabel, bills, districtSvgTendency, districtSvgMapFor, districtNames, districtMapMode, regions, districtRegionMap,
   elecRenderList, tendencyRenderMaps, switchDispTab, switchMainTab, elecSwitchSub, showCustomAlert, showCustomConfirm, showKbdToast,
   IND_IDEOLOGY_ID */
(function () {
    'use strict';
    const root = document.documentElement;

    // 속성 값(value="…")에도 쓰므로 따옴표까지 바꾼다 (main.js의 escapeHtmlText는 따옴표를 그대로 둠)
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const toast = t => { if (typeof showKbdToast === 'function') showKbdToast(t); };
    const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
    const r1 = v => Math.round(v * 10) / 10;
    const el = html => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
    const tr = x => String(x); // 사진(캔버스)에 그리는 글자 — i18n()으로 이미 지금 언어

    const TYPES = [['politics', i18n('sim.news.1')], ['economy', i18n('sim.mainContentHelp.6')], ['society', i18n('sim.news.2')], ['world', i18n('sim.news.3')], ['editorial', i18n('sim.news.4')], ['breaking', i18n('sim.news.5')]];
    const TYPE_LABEL = Object.fromEntries(TYPES);
    const TYPE_COLOR = { politics: '#4f8cff', economy: '#22b573', society: '#f0a030', world: '#a066e0', editorial: '#8a96a3', breaking: '#e5484d' };

    // ---------------------------------------------------------------
    // 상태
    // ---------------------------------------------------------------
    function fresh() {
        return {
            articles: [],
            approval: { president: 50, pm: 50, chair: 50, cabinet: 50 },
            // approval은 시민, approvalMig는 이민자
            approvalMig: { president: 50, pm: 50, chair: 50, cabinet: 50 },
            history: [], // [{ key, label, probs: { partyId: 하원 지지율 }, appr: 전체 국정 지지율, by: { cit, mig } — 시민과 이민자가 다를 때만 }]
            auto: { on: false, econ: 1, decay: 3, base: 45, couple: 30, honeymoon: 8 },
            seq: 0,
        };
    }
    let N = fresh();
    let ui = { sub: 'list', editing: null, filter: 'all', type: '', q: '', view: 'paper' };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.news = JSON.parse(JSON.stringify(N));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = state && state.news;
        const f = fresh();
        N = src && typeof src === 'object' ? { ...f, ...JSON.parse(JSON.stringify(src)) } : f;
        N.approval = { ...f.approval, ...(N.approval || {}) };
        N.approvalMig = { ...N.approval, ...((src && src.approvalMig) || {}) }; // 나누기 전의 세이브는 시민과 같은 값에서
        N.auto = { ...f.auto, ...(N.auto || {}) };
        if (!Array.isArray(N.articles)) N.articles = [];
        if (!Array.isArray(N.history)) N.history = [];
        ui.editing = null;
        refresh();
        if (typeof window.HemiOpinionOverview === 'function' && document.getElementById('elecSubOverview')?.classList.contains('active')) window.HemiOpinionOverview();
        return r;
    };
    // ---- 국정 지지율: 시민 · 이민자 · 전체 ----
    const people = () => window.HemiPeople || null;
    // 이민자 성향 · 지지율 화면을 보는 동안에는 지지율 변수에 이민자 값이 들어가 있다 — 시민 값을 읽고 쓰는 일은 이 안에서
    const asCitizen = fn => (people() && people().asCitizen ? people().asCitizen(fn) : fn());
    const split = () => !people() || people().opinion.split;
    const cit = k => Number(N.approval[k]) || 0;
    const mig = k => (split() ? Number(N.approvalMig[k]) || 0 : cit(k));
    function head(k) { // 전체: 시민 · 이민자 수로 합친 값
        const c = cit(k), m = mig(k);
        if (c === m || !people()) return c;
        const t = people().totals('house');
        return t.cit + t.mig > 0 ? r1((t.cit * c + t.mig * m) / (t.cit + t.mig)) : c;
    }
    const setCit = (k, v) => { N.approval[k] = r1(clamp(Number(v) || 0)); if (!split()) N.approvalMig[k] = N.approval[k]; };
    const setMig = (k, v) => { if (!split()) { setCit(k, v); return; } N.approvalMig[k] = r1(clamp(Number(v) || 0)); };
    // 기사 · 사건 · 허니문처럼 나라 전체에 미치는 변화 — 시민과 이민자에 똑같이. 실제로 움직인 폭을 돌려준다
    function shift(k, dc, dm = dc) {
        const c = cit(k), m = mig(k), two = split();
        setCit(k, c + dc); if (two) setMig(k, m + dm);
        return { d: cit(k) - c, m: mig(k) - m };
    }

    // ---------------------------------------------------------------
    // 날짜 · 정당 · 정부
    // ---------------------------------------------------------------
    function today() {
        const y = parseInt(document.getElementById('nationDateYear')?.value, 10);
        if (!Number.isFinite(y)) return null;
        const m = parseInt(document.getElementById('nationDateMonth')?.value, 10) || 1, d = parseInt(document.getElementById('nationDateDay')?.value, 10) || 1;
        return { y, m, d, key: y * 10000 + m * 100 + d };
    }
    const keyOf = s => { const m = /^(-?\d{1,5})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(String(s ?? '').trim()); return m ? +m[1] * 10000 + (+m[2] || 1) * 100 + (+m[3] || 1) : null; };
    const strOf = k => { if (k == null) return ''; const y = Math.floor(k / 10000), m = Math.floor(k / 100) % 100, d = k % 100; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
    const labelOf = k => { if (k == null) return ''; const y = Math.floor(k / 10000), m = Math.floor(k / 100) % 100, d = k % 100; return HemiCalendar.named(y, m, d) || i18n('sim.news.6', { y, m, v: d }); };
    const dayNum = k => HemiCalendar.dayOfKey(k);
    const todayStr = () => { const t = today(); return t ? strOf(t.key) : ''; };

    const IND = () => (typeof IND_IDEOLOGY_ID !== 'undefined' ? IND_IDEOLOGY_ID : 9999);
    const allParties = () => (typeof parties !== 'undefined' ? parties : []);
    const realParties = () => allParties().filter(p => p.ideologyId !== IND() && p.status !== 'dissolved');
    const partyById = id => allParties().find(p => String(p.id) === String(id)) || null;
    const chambers = () => { try { return chamberList(); } catch (e) { return ['house']; } };
    const chName = ch => { try { return chamberDisplayName(ch); } catch (e) { return ch; } };
    const isGov = p => !!p && (p.isRuling || (typeof coalitions !== 'undefined' ? coalitions : []).some(c => c.isRuling && (c.members || []).some(id => String(id) === String(p.id) || String(id).startsWith(p.id + '__'))));
    const probOf = (p, ch = 'house') => Number(elecStore?.[ch]?.[p.id]?.prob) || 0;
    const role = k => { try { return effRoleLabel(k); } catch (e) { return { president: i18n('sim.mainContentCabinet.2'), pm: i18n('sim.mainContentCabinet.3'), chair: i18n('sim.contentSystem.13') }[k] || k; } };

    // 지금 정부 형태에서 국정 지지율을 매기는 자리 — [{ key, label, name }]
    function targets() {
        const gt = typeof govType !== 'undefined' ? govType : 'parliamentary';
        const out = [];
        if (gt === 'collective') out.push({ key: 'chair', label: role('chair'), name: (typeof collectiveChair !== 'undefined' && collectiveChair?.name) || '' });
        else {
            out.push({ key: 'president', label: role('president'), name: (typeof president !== 'undefined' && president?.name) || '' });
            out.push({ key: 'pm', label: role('pm'), name: (typeof pm !== 'undefined' && pm?.name) || '' });
        }
        out.push({ key: 'cabinet', label: i18n('sim.contentSystem.9'), name: '' });
        return out;
    }
    const targetLabel = k => (targets().find(t => t.key === k) || { label: { president: i18n('sim.mainContentCabinet.2'), pm: i18n('sim.mainContentCabinet.3'), chair: i18n('sim.contentSystem.13'), cabinet: i18n('sim.contentSystem.9') }[k] || k }).label;

    // ---------------------------------------------------------------
    // 기록 (여론 추이)
    // ---------------------------------------------------------------
    function snapshot() {
        const t = today();
        const last = N.history[N.history.length - 1];
        const key = t ? t.key : (last ? last.key + 1 : 1);
        const keys = Object.keys(N.approval), e = { key, label: t ? labelOf(key) : i18n('sim.news.7', { history: N.history.length + 1 }), probs: {}, appr: Object.fromEntries(keys.map(k => [k, head(k)])) };
        if (keys.some(k => cit(k) !== mig(k))) e.by = { cit: Object.fromEntries(keys.map(k => [k, cit(k)])), mig: Object.fromEntries(keys.map(k => [k, mig(k)])) };
        asCitizen(() => realParties().forEach(p => { e.probs[p.id] = r1(probOf(p)); }));
        const i = N.history.findIndex(h => h.key === key);
        if (i >= 0) N.history[i] = e; else { N.history.push(e); N.history.sort((a, b) => a.key - b.key); }
        if (N.history.length > 3000) N.history.splice(0, N.history.length - 3000);
    }

    // ---------------------------------------------------------------
    // 효과 (발행 · 취소)
    // ---------------------------------------------------------------
    const svgOn = () => typeof districtMapMode === 'undefined' || districtMapMode === 'svg';
    function districtList(ch) {
        let keys = [];
        try { const map = districtSvgMapFor(ch); if (map && Array.isArray(map.shapes)) keys = map.shapes.map(s => s.key); } catch (e) { /* 지도 없음 */ }
        const names = (typeof districtNames !== 'undefined' && districtNames[ch]) || {};
        return keys.map(k => ({ key: k, name: names[k] || k }));
    }
    const regionList = ch => ((typeof regions !== 'undefined' && regions[ch]) || []).map(r => ({ key: r.id, name: r.name }));
    function scopeKeys(scope) {
        if (!scope || scope.kind === 'national') return null;
        const ch = scope.ch || 'house';
        const sel = new Set((scope.keys || []).map(String));
        if (scope.kind === 'district') return districtList(ch).map(d => d.key).filter(k => sel.has(String(k)));
        if (scope.kind === 'region') {
            const rm = (typeof districtRegionMap !== 'undefined' && districtRegionMap[ch]) || {};
            return districtList(ch).map(d => d.key).filter(k => sel.has(String(rm[k])));
        }
        return null;
    }
    function applyEffect(ef, scope, log) {
        const delta = Number(ef.delta) || 0;
        if (!delta) return;
        if (ef.target === 'approval') {
            const w = ef.which || 'cabinet';
            if (!(w in N.approval)) return;
            log.push({ k: 'appr', w, ...shift(w, delta) });
            return;
        }
        const p = partyById(ef.partyId);
        if (!p) return;
        const keys = scopeKeys(scope);
        if (!keys) {
            chambers().forEach(ch => {
                const st = elecStore?.[ch]; if (!st) return;
                const cur = st[p.id] || (st[p.id] = { prob: 0, err: 0 });
                const before = Number(cur.prob) || 0;
                cur.prob = r1(clamp(before + delta));
                log.push({ k: 'prob', ch, pid: p.id, d: cur.prob - before });
            });
            return;
        }
        const ch = scope.ch || 'house';
        keys.forEach(key => {
            const t = districtSvgTendency[key] || (districtSvgTendency[key] = { house: {}, senate: {}, third: {} });
            const row = t[ch] || (t[ch] = {});
            const before = Number(row[p.id]) || 0;
            row[p.id] = r1(clamp(before + delta));
            log.push({ k: 'tend', key, ch, pid: p.id, d: row[p.id] - before });
        });
    }
    function revert(l) {
        if (l.k === 'appr') { shift(l.w, -l.d, -(l.m ?? l.d)); return; }
        if (l.k === 'prob') { const cur = elecStore?.[l.ch]?.[l.pid]; if (cur) cur.prob = r1(clamp((Number(cur.prob) || 0) - l.d)); return; }
        if (l.k === 'tend') { const row = districtSvgTendency?.[l.key]?.[l.ch]; if (row && l.pid in row) row[l.pid] = r1(clamp((Number(row[l.pid]) || 0) - l.d)); }
    }
    const media = () => window.HemiMedia || null;
    // force: 이미 발행됐던 기사를 고쳐 다시 넣을 때 · 검열 예외 — 언론사 상태 · 검열을 보지 않는다
    function publish(a, quiet, force) {
        if (!a || a.status === 'published') return false;
        const md = media(), stop = md && !force ? md.gate(a) : '';
        if (stop) { if (!quiet) showCustomAlert(stop); refresh(); return false; }
        const log = [], eff = md ? md.adjust(a) : (a.effects || []);
        asCitizen(() => eff.forEach(ef => applyEffect(ef, a.scope, log)));
        if (md && JSON.stringify(eff) !== JSON.stringify(a.effects || [])) a.adj = eff; else delete a.adj;
        delete a.censored;
        a.applied = log;
        a.status = 'published';
        if (!a.date) a.date = todayStr();
        snapshot();
        afterChange();
        if (!quiet) toast(i18n('sim.news.9', { title: a.title || i18n('sim.news.8') }));
        return true;
    }
    function unpublish(a) {
        if (!a || a.status !== 'published') return;
        asCitizen(() => (a.applied || []).slice().reverse().forEach(revert));
        a.applied = [];
        delete a.adj;
        a.status = 'draft';
        snapshot();
        afterChange();
    }
    function afterChange() {
        try { if (typeof elecRenderList === 'function' && document.getElementById('elecSubProb')?.classList.contains('active')) elecRenderList(); } catch (e) { /* 화면 없음 */ }
        try { if (document.getElementById('elecSubTendency')?.classList.contains('active') && typeof tendencyRenderMaps === 'function') tendencyRenderMaps(); } catch (e) { /* 화면 없음 */ }
        refresh();
    }

    // ---------------------------------------------------------------
    // 자동 여론 변동 (한 달에 한 번)
    // ---------------------------------------------------------------
    const econ = () => (window.HemiEconomy && window.HemiEconomy.state && window.HemiEconomy.state.nat) || null;
    function autoMonth() {
        const A = N.auto;
        const e = econ();
        let de = 0;
        if (e && A.econ && HemiPlay.on('econ')) {
            const g = Number(e.growth), u = Number(e.unemp), i = Number(e.infl);
            if (Number.isFinite(g)) de += (g - 2) * 0.3;
            if (Number.isFinite(u)) de -= (u - 5) * 0.2;
            if (Number.isFinite(i)) de -= Math.max(0, i - 3) * 0.25;
            de *= Number(A.econ) || 0;
        }
        const before = Number(N.approval.cabinet) || 0;
        targets().forEach(t => {
            const to = v => de + ((Number(A.base) || 0) - v) * (Number(A.decay) || 0) / 100;
            shift(t.key, to(cit(t.key)), to(mig(t.key)));
        });
        // 여당 지지율 연동 — 내각 지지율이 움직인 만큼(비율) 집권 세력 정당들의 지지율이 지지율 비례로 따라 움직임
        const dc = (Number(N.approval.cabinet) || 0) - before;
        const k = HemiPlay.on('ruling') ? (Number(A.couple) || 0) / 100 : 0;
        if (dc && k) {
            const gov = realParties().filter(isGov);
            const tot = gov.reduce((s, p) => s + probOf(p), 0);
            gov.forEach(p => {
                const share = tot > 0 ? probOf(p) / tot : 1 / gov.length;
                chambers().forEach(ch => { const cur = elecStore?.[ch]?.[p.id]; if (cur) cur.prob = r1(clamp((Number(cur.prob) || 0) + dc * k * share)); });
            });
        }
    }
    const origAdvance = window.advanceNationDate;
    if (typeof origAdvance === 'function') window.advanceNationDate = function () {
        const b = today();
        const r = origAdvance.apply(this, arguments);
        const a = today();
        if (a && (!b || a.key !== b.key)) {
            if (N.auto.on && b && a.key > b.key) {
                const months = Math.min(240, Math.floor((dayNum(a.key) - dayNum(b.key)) / HemiCalendar.monthLength() + (N.auto._carry || 0)));
                N.auto._carry = ((dayNum(a.key) - dayNum(b.key)) / HemiCalendar.monthLength() + (N.auto._carry || 0)) - months;
                asCitizen(() => { for (let i = 0; i < months; i++) autoMonth(); });
            }
            snapshot();
            afterChange();
        }
        return r;
    };
    // 총선 결과를 의회에 반영하면(새 정부) — 허니문: 국정 지지율이 조금 오름 (자동 여론 변동이 켜져 있을 때)
    const origApply = window.elecApplyToParliament;
    if (typeof origApply === 'function') window.elecApplyToParliament = function () {
        const r = origApply.apply(this, arguments);
        setTimeout(() => {
            if (N.auto.on && Number(N.auto.honeymoon)) targets().forEach(t => shift(t.key, Number(N.auto.honeymoon)));
            snapshot();
            refresh();
        }, 0);
        return r;
    };

    // ---------------------------------------------------------------
    // 여론 탭에 "기사" · "국정 지지율" 하위 탭
    // ---------------------------------------------------------------
    (function addTabs() {
        const wrap = document.getElementById('mainContentElection');
        const bar = wrap && wrap.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        bar.appendChild(el(`<button class="sub-tab-btn" id="elecSubTabArticles" onclick="elecSwitchSub('articles')">${esc(i18n('sim.news.10'))}</button>`));
        bar.appendChild(el(`<button class="sub-tab-btn" id="elecSubTabApproval" onclick="elecSwitchSub('approval')">${esc(i18n('sim.news.apprCit'))}</button>`));
        bar.appendChild(el(`<button class="sub-tab-btn" id="elecSubTabMapproval" onclick="elecSwitchSub('mapproval')">${esc(i18n('sim.news.apprMig'))}</button>`));
        wrap.appendChild(el(`<div id="elecSubArticles" class="sub-tab-content"></div>`));
        wrap.appendChild(el(`<div id="elecSubApproval" class="sub-tab-content"></div>`));
        wrap.appendChild(el(`<div id="elecSubMapproval" class="sub-tab-content"></div>`));
    })();
    // 하위 탭 → 그리는 함수. 언론사 · 여론조사(js/media.js)는 HemiNews.addSub로 더한다
    const SUBS = { articles: () => renderArticles(), approval: () => renderApproval(false), mapproval: () => renderApproval(true) };
    const MY_SUBS = Object.keys(SUBS);
    function addSub(key, label, render, view) {
        const wrap = document.getElementById('mainContentElection'), bar = wrap && wrap.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        bar.appendChild(el(`<button class="sub-tab-btn" id="elecSubTab${cap(key)}" onclick="elecSwitchSub('${key}')">${esc(label)}</button>`));
        wrap.appendChild(el(`<div id="elecSub${cap(key)}" class="sub-tab-content"></div>`));
        SUBS[key] = render; MY_SUBS.push(key);
        if (view) SUB_VIEW[key] = view;
    }
    const SUB_VIEW = {}; // 하위 탭을 열 때 오른쪽 화면의 보기
    const origSwitch = window.elecSwitchSub;
    window.elecSwitchSub = function (sub) {
        const mine = MY_SUBS.includes(sub);
        if (!mine) {
            MY_SUBS.forEach(s => { document.getElementById('elecSubTab' + cap(s))?.classList.remove('active'); document.getElementById('elecSub' + cap(s))?.classList.remove('active'); });
            return origSwitch.apply(this, arguments);
        }
        if (typeof window.HemiOpinionLayer === 'function') window.HemiOpinionLayer('citizen', sub); // 이민자 화면에서 바로 넘어와도 시민 값으로 되돌린다
        document.querySelectorAll('#mainContentElection > .sub-tab-container .sub-tab-btn').forEach(b => b.classList.toggle('active', b.id === 'elecSubTab' + cap(sub)));
        document.querySelectorAll('#mainContentElection > .sub-tab-content').forEach(c => c.classList.toggle('active', c.id === 'elecSub' + cap(sub)));
        // 지역구 · 성향 지도가 남아 있으면 의석 화면으로, 그리고 오른쪽에 여론 · 기사 화면
        try {
            const act = document.querySelector('.disp-tab-btn.active')?.dataset.tab;
            if (act === 'district' || act === 'tendency' || act === 'region') switchDispTab('house');
        } catch (e) { /* 화면 없음 */ }
        if (sub === 'approval' || sub === 'mapproval') ui.view = 'trend';
        if (sub === 'articles' && ui.view !== 'trend') ui.view = 'paper';
        if (SUB_VIEW[sub]) ui.view = SUB_VIEW[sub];
        renderLeft();
        showDisp();
    };
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const activeSub = () => MY_SUBS.find(s => document.getElementById('elecSub' + cap(s))?.classList.contains('active')) || null;

    function refresh() {
        if (activeSub()) renderLeft();
        if (dispActive()) renderDisp();
    }

    // ---------------------------------------------------------------
    // 왼쪽: 기사 목록 · 편집
    // ---------------------------------------------------------------
    function renderLeft() {
        const s = activeSub();
        if (s) SUBS[s]();
    }
    const newId = () => 'art_' + Date.now().toString(36) + '_' + (++N.seq);
    function blank() {
        const outlets = [...new Set(N.articles.map(a => a.outlet).filter(Boolean))];
        return { id: newId(), title: '', subtitle: '', body: '', date: todayStr(), outlet: outlets[0] || '', reporter: '', photo: '', type: 'politics',
            links: { parties: [], people: [], gov: false, bills: [] }, effects: [], scope: { kind: 'national', ch: 'house', keys: [] }, status: 'draft', applied: [] };
    }
    function effectText(a) {
        return ((a.status === 'published' && a.adj) || a.effects || []).filter(ef => Number(ef.delta)).map(ef => {
            const d = Number(ef.delta), sign = d > 0 ? '+' : '';
            if (ef.target === 'approval') return i18n('sim.news.12', { which: targetLabel(ef.which), sign, v: d });
            const p = partyById(ef.partyId);
            return `${p ? p.name : '?'} ${sign}${d}`;
        }).join(' · ');
    }
    function scopeText(sc) {
        if (!sc || sc.kind === 'national') return i18n('sim.news.13');
        const n = (sc.keys || []).length;
        return i18n('sim.news.14', { region: sc.kind === 'region' ? i18n('sim.mainContentNation.3') : i18n('sim.contentTerritory.1'), v: n, house: chambers().length > 1 ? ` (${chName(sc.ch || 'house')})` : '' });
    }
    function renderArticles() {
        const host = document.getElementById('elecSubArticles');
        if (!host) return;
        if (ui.editing) { renderEditor(host); return; }
        const q = ui.q.trim().toLowerCase();
        const list = N.articles.slice().sort((a, b) => (keyOf(b.date) || 0) - (keyOf(a.date) || 0) || String(b.id).localeCompare(String(a.id)))
            .filter(a => (ui.filter === 'all' || (ui.filter === 'published') === (a.status === 'published')) && (!ui.type || a.type === ui.type)
                && (!q || [a.title, a.subtitle, a.body, a.outlet, a.reporter].some(v => String(v || '').toLowerCase().includes(q))));
        const pub = N.articles.filter(a => a.status === 'published').length;
        host.innerHTML = `<div class="nw-wrap">
            <div class="nw-intro">${esc(i18n('sim.news.15'))}</div>
            <div class="nw-bar">
                <button type="button" class="nw-btn nw-primary" data-new>${esc(i18n('sim.news.16'))}</button>
                <select class="nw-in" data-filter><option value="all">${esc(i18n('sim.contentVote.21'))} ${N.articles.length}</option><option value="published" ${ui.filter === 'published' ? 'selected' : ''}>${esc(i18n('sim.news.17'))} ${pub}</option><option value="draft" ${ui.filter === 'draft' ? 'selected' : ''}>${esc(i18n('sim.news.18'))} ${N.articles.length - pub}</option></select>
                <select class="nw-in" data-type><option value="">${esc(i18n('sim.news.19'))}</option>${TYPES.map(([k, l]) => `<option value="${k}" ${ui.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
                <input class="nw-in nw-grow" type="search" data-q placeholder="${esc(i18n('sim.news.20'))}" value="${esc(ui.q)}">
            </div>
            ${list.length ? list.map(a => `
                <div class="nw-card ${a.status === 'published' ? 'pub' : 'draft'}" data-id="${esc(a.id)}">
                    ${a.photo ? `<img class="nw-thumb" src="${esc(a.photo)}" alt="">` : ''}
                    <div class="nw-card-main">
                        <div class="nw-card-top"><span class="nw-type" style="--c:${TYPE_COLOR[a.type] || '#888'}">${esc(TYPE_LABEL[a.type] || esc(i18n('sim.news.10')))}</span>
                            <span class="nw-status">${a.status === 'published' ? esc(i18n('sim.news.21')) : esc(i18n('sim.news.18'))}</span><span class="nw-dim">${esc(labelOf(keyOf(a.date)))}</span>${media() ? media().badges(a) : ''}</div>
                        <div class="nw-card-title">${esc(a.title || esc(i18n('sim.news.8')))}</div>
                        ${a.subtitle ? `<div class="nw-card-sub">${esc(a.subtitle)}</div>` : ''}
                        <div class="nw-dim">${esc([a.outlet, a.reporter && a.reporter + esc((" " + i18n('sim.news.22')))].filter(Boolean).join(' · '))}</div>
                        ${effectText(a) ? `<div class="nw-eff">📈 ${esc(effectText(a))} <span class="nw-dim">· ${esc(scopeText(a.scope))}</span></div>` : ''}
                        <div class="nw-row">
                            <button type="button" class="nw-btn" data-edit>${esc(i18n('sim.news.23'))}</button>
                            ${a.status === 'published' ? `<button type="button" class="nw-btn" data-unpub>${esc(i18n('sim.news.24'))}</button>` : `<button type="button" class="nw-btn nw-primary" data-pub>${esc(i18n('sim.news.17'))}</button>${a.censored ? `<button type="button" class="nw-btn" data-exempt>${esc(i18n('sim.media.exempt'))}</button>` : ''}`}
                            <button type="button" class="nw-btn" data-read>${esc(i18n('sim.news.25'))}</button>
                            <button type="button" class="nw-btn nw-danger" data-del>${esc(i18n('common.delete'))}</button>
                        </div>
                    </div>
                </div>`).join('') : `<div class="nw-empty">${N.articles.length ? esc(i18n('sim.news.26')) : esc(i18n('sim.news.27'))}</div>`}
        </div>`;
        host.querySelector('[data-new]').onclick = () => { const a = blank(); ui.editing = { draft: a, isNew: true }; renderArticles(); };
        host.querySelector('[data-filter]').onchange = e => { ui.filter = e.target.value; renderArticles(); };
        host.querySelector('[data-type]').onchange = e => { ui.type = e.target.value; renderArticles(); };
        const qi = host.querySelector('[data-q]');
        qi.oninput = () => { ui.q = qi.value; const pos = qi.selectionStart; renderArticles(); const n = document.querySelector('#elecSubArticles [data-q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
        host.querySelectorAll('.nw-card').forEach(card => {
            const a = N.articles.find(x => x.id === card.dataset.id); if (!a) return;
            card.querySelector('[data-edit]').onclick = () => { ui.editing = { draft: JSON.parse(JSON.stringify(a)), isNew: false }; renderArticles(); };
            card.querySelector('[data-pub]')?.addEventListener('click', () => publish(a));
            card.querySelector('[data-exempt]')?.addEventListener('click', () => { publish(a, false, true); media()?.log(a, 'exempt'); });
            card.querySelector('[data-unpub]')?.addEventListener('click', () => showCustomConfirm(i18n('sim.news.28', { title: a.title || i18n('sim.news.8') }), () => unpublish(a)));
            card.querySelector('[data-read]').onclick = () => readArticle(a);
            card.querySelector('[data-del]').onclick = () => showCustomConfirm(i18n('sim.news.30', { title: a.title || i18n('sim.news.8'), published: a.status === 'published' ? ("\n" + i18n('sim.news.29')) : '' }), () => {
                if (a.status === 'published') unpublish(a);
                N.articles = N.articles.filter(x => x !== a);
                refresh();
            });
        });
    }

    function renderEditor(host) {
        const a = ui.editing.draft;
        const sc = a.scope || (a.scope = { kind: 'national', ch: 'house', keys: [] });
        const chs = chambers();
        const plist = realParties();
        const people = (window.HemiPeople && Array.isArray(window.HemiPeople.people) ? window.HemiPeople.people : []);
        const billList = (typeof bills !== 'undefined' ? bills : []);
        const outlets = [...new Set([...(media() ? media().names() : []), ...N.articles.map(x => x.outlet).filter(Boolean)])];
        const reporters = [...new Set(N.articles.map(x => x.reporter).filter(Boolean))];
        const tg = targets();
        const scopeItems = sc.kind === 'region' ? regionList(sc.ch || 'house') : sc.kind === 'district' ? districtList(sc.ch || 'house') : [];
        const selKeys = new Set((sc.keys || []).map(String));
        const pub = a.status === 'published';
        host.innerHTML = `<div class="nw-wrap nw-editor">
            <div class="nw-bar"><button type="button" class="nw-btn" data-back>${esc(i18n('sim.news.31'))}</button><b class="nw-grow">${ui.editing.isNew ? esc(i18n('sim.news.32')) : esc(i18n('sim.news.33'))}</b>
                ${pub ? `<span class="nw-dim">${esc(i18n('sim.news.34'))}</span>` : ''}</div>
            <label class="nw-lab">${esc(i18n('sim.news.35'))}</label>
            <div class="nw-types">${TYPES.map(([k, l]) => `<button type="button" class="nw-chip ${a.type === k ? 'on' : ''}" data-type="${k}" style="--c:${TYPE_COLOR[k]}">${l}</button>`).join('')}</div>
            <label class="nw-lab">${esc(i18n('sim.history.110'))}</label><input class="nw-in nw-title" data-f="title" maxlength="120" value="${esc(a.title)}" placeholder="${esc(i18n('sim.news.36'))}">
            <label class="nw-lab">${esc(i18n('sim.news.37'))}</label><input class="nw-in" data-f="subtitle" maxlength="200" value="${esc(a.subtitle)}" placeholder="${esc(i18n('sim.news.38'))}">
            <label class="nw-lab">${esc(i18n('sim.news.40'))}</label><textarea class="nw-in nw-body" data-f="body" rows="8" placeholder="${esc(i18n('sim.news.39'))}">${esc(a.body)}</textarea>
            <div class="nw-grid3">
                <div><label class="nw-lab">${esc(i18n('sim.news.41'))}</label><input class="nw-in" data-f="date" value="${esc(a.date)}" placeholder="YYYY-MM-DD"></div>
                <div><label class="nw-lab">${esc(i18n('sim.news.42'))}</label><input class="nw-in" data-f="outlet" list="nwOutlets" maxlength="40" value="${esc(a.outlet)}" placeholder="${esc(i18n('sim.news.43'))}"></div>
                <div><label class="nw-lab">${esc(i18n('sim.news.22'))}</label><input class="nw-in" data-f="reporter" list="nwReporters" maxlength="40" value="${esc(a.reporter)}"></div>
            </div>
            <datalist id="nwOutlets">${outlets.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
            <datalist id="nwReporters">${reporters.map(o => `<option value="${esc(o)}">`).join('')}</datalist>
            <label class="nw-lab">${esc(i18n('sim.news.44'))}</label>
            <div class="nw-row">${a.photo ? `<img class="nw-photo" src="${esc(a.photo)}" alt="">` : ''}
                <button type="button" class="nw-btn" data-photo>${a.photo ? esc(i18n('sim.news.45')) : esc(i18n('sim.news.46'))}</button>${a.photo ? `<button type="button" class="nw-btn" data-photo-del>${esc(i18n('sim.news.47'))}</button>` : ''}
                <input type="file" accept="image/*" data-photo-file hidden></div>

            <div class="nw-sec">${esc(i18n('sim.news.48'))}</div>
            <label class="nw-lab">${esc(i18n('sim.mainContentSetup.2'))}</label>
            <div class="nw-types">${plist.map(p => `<button type="button" class="nw-chip ${a.links.parties.map(String).includes(String(p.id)) ? 'on' : ''}" data-link-party="${esc(p.id)}" style="--c:${esc(p.color || '#888')}">${esc(p.name)}</button>`).join('') || `<span class="nw-dim">${esc(i18n('sim.siege.129'))}</span>`}</div>
            <label class="nw-check"><input type="checkbox" data-link-gov ${a.links.gov ? 'checked' : ''}> ${esc(i18n('sim.news.49'))}${esc(tg.filter(t => t.key !== 'cabinet').map(t => t.label + (t.name ? ' ' + t.name : '')).join(' · ') || esc(i18n('sim.contentSystem.9')))})</label>
            <label class="nw-lab">${esc(i18n('sim.news.50'))}</label>
            <div class="nw-row">${a.links.people.map(id => { const pp = people.find(x => x.id === id); return `<span class="nw-tag">${esc(pp ? pp.name : id)} <button data-ic type="button" data-unlink-person="${esc(id)}">✕</button></span>`; }).join('')}
                <input class="nw-in" data-add-person list="nwPeople" placeholder="${esc(i18n('sim.news.51'))}" style="width:140px"></div>
            <datalist id="nwPeople">${people.slice(0, 2000).map(pp => `<option value="${esc(pp.name)}">`).join('')}</datalist>
            <label class="nw-lab">${esc(i18n('sim.result.7'))}</label>
            <div class="nw-row">${a.links.bills.map(id => { const b = billList.find(x => String(x.id) === String(id)); return `<span class="nw-tag">${esc(b ? b.title : id)} <button data-ic type="button" data-unlink-bill="${esc(id)}">✕</button></span>`; }).join('')}
                <select class="nw-in" data-add-bill><option value="">${esc(i18n('sim.news.52'))}</option>${billList.filter(b => !a.links.bills.map(String).includes(String(b.id))).map(b => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select></div>

            <div class="nw-sec">${esc(i18n('sim.news.53'))}</div>
            <div class="nw-dim nw-small">${esc(i18n('sim.news.54'))}</div>
            ${(a.effects || []).map((ef, i) => `<div class="nw-eff-row" data-eff="${i}">
                <select class="nw-in nw-grow" data-eff-target>
                    <optgroup label="${esc(i18n('sim.news.grpParty'))}">${plist.map(p => `<option value="party:${esc(p.id)}" ${ef.target === 'party' && String(ef.partyId) === String(p.id) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>
                    <optgroup label="${esc(i18n('sim.news.grpApproval'))}">${tg.map(t => `<option value="approval:${t.key}" ${ef.target === 'approval' && ef.which === t.key ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</optgroup>
                </select>
                <input class="nw-in nw-num" type="number" step="0.1" min="-30" max="30" data-eff-delta value="${esc(ef.delta)}"> <span class="nw-dim">%p</span>
                <button data-ic type="button" class="nw-x" data-eff-del title="${esc(i18n('sim.coup.71'))}">✕</button></div>`).join('')}
            <div class="nw-row"><button type="button" class="nw-btn" data-eff-add>${esc(i18n('sim.news.55'))}</button>
                ${a.links.parties.length ? `<button type="button" class="nw-btn" data-eff-fromlinks>${esc(i18n('sim.news.56'))}</button>` : ''}</div>
            <div data-media-note></div>
            <label class="nw-lab">${esc(i18n('sim.news.57'))}</label>
            <div class="nw-types">
                <button type="button" class="nw-chip ${sc.kind === 'national' ? 'on' : ''}" data-scope="national">${esc(i18n('sim.news.13'))}</button>
                <button type="button" class="nw-chip ${sc.kind === 'region' ? 'on' : ''}" data-scope="region" ${svgOn() && regionList(sc.ch || 'house').length ? '' : `disabled title="${esc(i18n('sim.news.58'))}"`}>${esc(i18n('sim.mainContentNation.3'))}</button>
                <button type="button" class="nw-chip ${sc.kind === 'district' ? 'on' : ''}" data-scope="district" ${svgOn() && districtList(sc.ch || 'house').length ? '' : `disabled title="${esc(i18n('sim.news.59'))}"`}>${esc(i18n('sim.news.60'))}</button>
                ${sc.kind !== 'national' && chs.length > 1 ? `<select class="nw-in" data-scope-ch>${chs.map(c => `<option value="${c}" ${(sc.ch || 'house') === c ? 'selected' : ''}>${esc(chName(c))}</option>`).join('')}</select>` : ''}
            </div>
            ${sc.kind !== 'national' ? `<div class="nw-pick">
                <div class="nw-row"><input class="nw-in nw-grow" type="search" data-pick-q placeholder="${esc(i18n('sim.news.findIn', { what: sc.kind === 'region' ? i18n('sim.mainContentNation.3') : i18n('sim.contentTerritory.1') }))}"><span class="nw-dim"><b data-pick-n>${selKeys.size}</b> <span>${esc(i18n('sim.news.61'))}</span></span>
                    <button type="button" class="nw-btn" data-pick-all>${esc(i18n('sim.news.62'))}</button><button type="button" class="nw-btn" data-pick-none>${esc(i18n('sim.news.63'))}</button></div>
                <div class="nw-pick-list">${scopeItems.map(it => `<label class="nw-check" data-name="${esc(String(it.name).toLowerCase())}"><input type="checkbox" data-pick="${esc(it.key)}" ${selKeys.has(String(it.key)) ? 'checked' : ''}> ${esc(it.name)}</label>`).join('')}</div></div>` : ''}

            <div class="nw-bar nw-foot">
                <button type="button" class="nw-btn" data-back>${esc(i18n('common.cancel'))}</button><span class="nw-grow"></span>
                <button type="button" class="nw-btn" data-save>${pub ? esc(i18n('sim.main.3')) : esc(i18n('sim.news.64'))}</button>
                ${pub ? '' : `<button type="button" class="nw-btn nw-primary" data-save-pub>${esc(i18n('sim.news.65'))}</button>`}
            </div>
        </div>`;
        const $ = s => host.querySelector(s), $$ = s => host.querySelectorAll(s);
        const keepScroll = fn => { const sc2 = host.closest('.controls-content') || document.scrollingElement; const top = sc2 ? sc2.scrollTop : 0; fn(); if (sc2) sc2.scrollTop = top; };
        const rer = () => keepScroll(() => renderEditor(host));
        const note = () => { const box = $('[data-media-note]'); if (box && media()) box.innerHTML = media().editorNote(a); };
        note();
        $$('[data-f]').forEach(inp => { inp.oninput = () => { a[inp.dataset.f] = inp.value; if (inp.dataset.f === 'outlet') note(); }; });
        $$('[data-type]').forEach(b => { b.onclick = () => { a.type = b.dataset.type; rer(); }; });
        const pf = $('[data-photo-file]');
        $('[data-photo]').onclick = () => pf.click();
        pf.onchange = () => { const f = pf.files && pf.files[0]; pf.value = ''; if (!f) return; shrinkImage(f, 720, url => { a.photo = url; rer(); }); };
        $('[data-photo-del]')?.addEventListener('click', () => { a.photo = ''; rer(); });
        $$('[data-link-party]').forEach(b => { b.onclick = () => {
            const id = partyById(b.dataset.linkParty)?.id ?? b.dataset.linkParty;
            const has = a.links.parties.map(String).includes(String(id));
            a.links.parties = has ? a.links.parties.filter(x => String(x) !== String(id)) : [...a.links.parties, id];
            rer();
        }; });
        $('[data-link-gov]').onchange = e => { a.links.gov = e.target.checked; };
        const ap = $('[data-add-person]');
        ap.onchange = () => { const pp = people.find(x => x.name === ap.value.trim()); if (pp && !a.links.people.includes(pp.id)) { a.links.people.push(pp.id); rer(); } else ap.value = ''; };
        $$('[data-unlink-person]').forEach(b => { b.onclick = () => { a.links.people = a.links.people.filter(x => x !== b.dataset.unlinkPerson); rer(); }; });
        $('[data-add-bill]').onchange = e => { if (e.target.value) { const b = billList.find(x => String(x.id) === e.target.value); a.links.bills.push(b ? b.id : e.target.value); rer(); } };
        $$('[data-unlink-bill]').forEach(b => { b.onclick = () => { a.links.bills = a.links.bills.filter(x => String(x) !== b.dataset.unlinkBill); rer(); }; });
        $$('[data-eff]').forEach(row => {
            const ef = a.effects[+row.dataset.eff];
            row.querySelector('[data-eff-target]').onchange = e => {
                const [k, v] = e.target.value.split(':');
                if (k === 'approval') { ef.target = 'approval'; ef.which = v; delete ef.partyId; }
                else { ef.target = 'party'; ef.partyId = partyById(v)?.id ?? v; delete ef.which; }
                note();
            };
            row.querySelector('[data-eff-delta]').oninput = e => { ef.delta = Number(e.target.value) || 0; note(); };
            row.querySelector('[data-eff-del]').onclick = () => { a.effects.splice(+row.dataset.eff, 1); rer(); };
        });
        $('[data-eff-add]').onclick = () => { const p = partyById(a.links.parties[0]) || plist[0]; a.effects.push(p ? { target: 'party', partyId: p.id, delta: 1 } : { target: 'approval', which: 'cabinet', delta: 1 }); rer(); };
        $('[data-eff-fromlinks]')?.addEventListener('click', () => {
            a.links.parties.forEach(id => { if (!a.effects.some(ef => ef.target === 'party' && String(ef.partyId) === String(id))) a.effects.push({ target: 'party', partyId: id, delta: 1 }); });
            if (a.links.gov && !a.effects.some(ef => ef.target === 'approval')) a.effects.push({ target: 'approval', which: 'cabinet', delta: -1 });
            rer();
        });
        $$('[data-scope]').forEach(b => { b.onclick = () => { if (b.disabled) return; if (sc.kind !== b.dataset.scope) { sc.kind = b.dataset.scope; sc.keys = []; } rer(); }; });
        $('[data-scope-ch]')?.addEventListener('change', e => { sc.ch = e.target.value; sc.keys = []; rer(); });
        const pq = $('[data-pick-q]');
        if (pq) pq.oninput = () => { const q = pq.value.trim().toLowerCase(); host.querySelectorAll('.nw-pick-list .nw-check').forEach(l => { l.style.display = !q || l.dataset.name.includes(q) ? '' : 'none'; }); };
        $$('[data-pick]').forEach(cb => { cb.onchange = () => {
            const k = cb.dataset.pick, set = new Set((sc.keys || []).map(String));
            if (cb.checked) set.add(k); else set.delete(k);
            sc.keys = scopeItems.map(it => it.key).filter(x => set.has(String(x)));
            const n = host.querySelector('[data-pick-n]'); if (n) n.textContent = String(sc.keys.length);
        }; });
        $('[data-pick-all]')?.addEventListener('click', () => { sc.keys = scopeItems.filter(it => { const l = host.querySelector(`.nw-check[data-name] [data-pick="${CSS.escape(String(it.key))}"]`)?.closest('label'); return !l || l.style.display !== 'none'; }).map(it => it.key); rer(); });
        $('[data-pick-none]')?.addEventListener('click', () => { sc.keys = []; rer(); });
        $$('[data-back]').forEach(b => { b.onclick = () => { ui.editing = null; renderArticles(); }; });
        const save = andPublish => {
            if (!String(a.title || '').trim()) { showCustomAlert(i18n('sim.news.66')); return; }
            if (a.date && keyOf(a.date) == null) { showCustomAlert(i18n('sim.news.67')); return; }
            if (sc.kind !== 'national' && !(sc.keys || []).length && (a.effects || []).some(ef => ef.target === 'party')) { showCustomAlert(i18n('sim.news.68', { region: sc.kind === 'region' ? i18n('sim.mainContentNation.3') : i18n('sim.contentTerritory.1') })); return; }
            a.effects = (a.effects || []).filter(ef => Number(ef.delta));
            const i = N.articles.findIndex(x => x.id === a.id);
            if (i >= 0) {
                const old = N.articles[i];
                if (old.status === 'published') {
                    // 발행된 기사를 고치면 — 예전 효과를 되돌리고 새 효과로 다시
                    (old.applied || []).slice().reverse().forEach(revert);
                    a.status = 'draft'; a.applied = [];
                    N.articles[i] = a;
                    ui.editing = null;
                    publish(a, true, true);
                    toast(i18n('sim.news.69'));
                    return;
                }
                N.articles[i] = a;
            } else N.articles.push(a);
            ui.editing = null;
            if (andPublish) publish(a); else { toast(i18n('sim.news.70')); refresh(); }
        };
        $('[data-save]').onclick = () => save(false);
        $('[data-save-pub]')?.addEventListener('click', () => save(true));
    }

    function shrinkImage(file, max, done) {
        const fr = new FileReader();
        fr.onload = ev => {
            const img = new Image();
            img.onload = () => {
                const s = Math.min(1, max / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                let url = '';
                try { url = c.toDataURL('image/webp', 0.82); } catch (e) { /* 지원 안 함 */ }
                if (!url || !url.startsWith('data:image/webp')) { try { url = c.toDataURL('image/jpeg', 0.85); } catch (e) { url = ev.target.result; } }
                done(url);
            };
            img.onerror = () => showCustomAlert(i18n('sim.news.71'));
            img.src = ev.target.result;
        };
        fr.readAsDataURL(file);
    }

    // ---------------------------------------------------------------
    // 왼쪽: 국정 지지율
    // ---------------------------------------------------------------
    function renderApproval(migrant) {
        const host = document.getElementById(migrant ? 'elecSubMapproval' : 'elecSubApproval');
        if (!host) return;
        const val = migrant ? mig : cit, put = migrant ? setMig : setCit;
        const all = k => (cit(k) === mig(k) ? '' : esc(i18n('sim.news.apprAll', { all: head(k).toFixed(1), cit: cit(k).toFixed(1), mig: mig(k).toFixed(1) })));
        const tg = targets(), A = N.auto;
        const last = N.history[N.history.length - 1];
        const hasEcon = !!econ();
        host.innerHTML = `<div class="nw-wrap">
            <div class="nw-intro">${esc(i18n(migrant ? 'sim.news.apprMigIntro' : 'sim.news.73'))}</div>
            ${tg.map(t => {
                const v = val(t.key), was = last && ((last.by && last.by[migrant ? 'mig' : 'cit']) || last.appr);
                const prev = was ? Number(was[t.key]) : null;
                const d = prev != null ? r1(v - prev) : 0;
                return `<div class="nw-appr" data-appr="${t.key}">
                    <div class="nw-appr-head"><b>${esc(t.label)}</b>${t.name ? `<span class="nw-dim">${esc(t.name)}</span>` : ''}<span class="nw-grow"></span>
                        <span class="nw-appr-v">${v.toFixed(1)}%</span>${d ? `<span class="nw-delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</span>` : ''}</div>
                    <div class="nw-row"><input type="range" min="0" max="100" step="0.5" value="${v}" class="nw-grow" data-range><input class="nw-in nw-num" type="number" min="0" max="100" step="0.1" value="${v}" data-num></div>
                    <div class="nw-meter"><i style="width:${v}%"></i></div>
                    <div class="nw-dim nw-appr-all">${all(t.key)}</div>
                </div>`;
            }).join('')}
            <div class="nw-row"><button type="button" class="nw-btn" data-rec>${esc(i18n('sim.news.74'))}</button><button type="button" class="nw-btn" data-trend>${esc(i18n('sim.news.75'))}</button>
                <span class="nw-dim"><span>${esc(i18n('sim.legis.99'))}</span> ${N.history.length}</span>${N.history.length ? `<button type="button" class="nw-btn nw-danger" data-clear>${esc(i18n('sim.news.76'))}</button>` : ''}</div>
            ${migrant ? '' : `<div class="nw-sec">${esc(i18n('sim.news.77'))}</div>
            <label class="nw-check nw-switch"><input type="checkbox" data-auto ${A.on ? 'checked' : ''}> ${esc(i18n('sim.news.78'))}</label>
            <div class="nw-rules ${A.on ? '' : 'off'}">
                <div class="nw-rule"><span>${esc(i18n('sim.news.79'))}</span><input class="nw-in nw-num" type="number" min="0" max="3" step="0.1" data-rule="econ" value="${A.econ}"><span class="nw-dim">${hasEcon ? esc(i18n('sim.news.80')) : esc(i18n('sim.news.81'))}</span></div>
                <div class="nw-rule"><span>${esc(i18n('sim.news.82'))}</span><input class="nw-in nw-num" type="number" min="0" max="50" step="0.5" data-rule="decay" value="${A.decay}"><span class="nw-dim">${esc(i18n('sim.news.83'))}</span><input class="nw-in nw-num" type="number" min="0" max="100" step="1" data-rule="base" value="${A.base}"><span class="nw-dim">%</span></div>
                <div class="nw-rule"><span>${esc(i18n('sim.news.84'))}</span><input class="nw-in nw-num" type="number" min="0" max="100" step="5" data-rule="couple" value="${A.couple}"><span class="nw-dim">${esc(i18n('sim.news.85'))}</span></div>
                <div class="nw-rule"><span>${esc(i18n('sim.news.86'))}</span><input class="nw-in nw-num" type="number" min="0" max="30" step="1" data-rule="honeymoon" value="${A.honeymoon}"><span class="nw-dim">${esc(i18n('sim.news.87'))}</span></div>
                <div class="nw-dim nw-small">${esc(i18n('sim.news.88'))}</div>${['econ', 'ruling'].map(id => HemiPlay.note(id)).filter(Boolean).map(t => `<div class="nw-dim nw-small">${esc(t)}</div>`).join('')}
            </div>`}
        </div>`;
        host.querySelectorAll('[data-appr]').forEach(box => {
            const k = box.dataset.appr, rg = box.querySelector('[data-range]'), nu = box.querySelector('[data-num]');
            const set = (v, done) => {
                put(k, v); const now = val(k);
                rg.value = now; nu.value = now;
                box.querySelector('.nw-appr-v').textContent = now.toFixed(1) + '%';
                box.querySelector('.nw-meter i').style.width = now + '%';
                box.querySelector('.nw-appr-all').innerHTML = all(k);
                if (done) { snapshot(); if (dispActive()) renderDisp(); }
            };
            rg.oninput = () => set(rg.value, false); rg.onchange = () => set(rg.value, true);
            nu.onchange = () => set(nu.value, true);
        });
        host.querySelector('[data-rec]').onclick = () => { snapshot(); toast(i18n('sim.news.89')); refresh(); };
        host.querySelector('[data-trend]').onclick = () => { ui.view = 'trend'; showDisp(); };
        host.querySelector('[data-clear]')?.addEventListener('click', () => showCustomConfirm(i18n('sim.news.90'), () => { N.history = []; refresh(); }));
        if (migrant) return;
        host.querySelector('[data-auto]').onchange = e => { N.auto.on = e.target.checked; renderApproval(false); };
        host.querySelectorAll('[data-rule]').forEach(inp => { inp.onchange = () => { N.auto[inp.dataset.rule] = Number(inp.value) || 0; }; });
    }

    // ---------------------------------------------------------------
    // 오른쪽 시각 화면 "여론 · 기사"
    // ---------------------------------------------------------------
    (function addDisp() {
        const after = document.getElementById('dispTabEconomy') || document.getElementById('dispTabTimeline') || document.getElementById('dispTabCabinet');
        const ref = document.getElementById('dispPanelEconomy') || document.getElementById('dispPanelTimeline') || document.getElementById('dispPanelCabinet');
        if (!after || !ref) return;
        after.parentElement.insertBefore(el(`<button class="disp-tab-btn" id="dispTabNews" data-tab="news" onclick="switchDispTab('news')" style="display:none;"><span class="disp-tab-label">${esc(i18n('sim.news.91'))}</span><span data-ic class="disp-tab-close" onclick="event.stopPropagation();closeDispTab('news')">✕</span></button>`), after.nextSibling);
        ref.parentElement.insertBefore(el(`<div class="disp-panel" id="dispPanelNews"><div class="chamber-box nw-disp"><div class="nw-disp-bar" id="nwDispBar"></div><div id="nwDisp"></div></div></div>`), ref.nextSibling);
        bindSite(document.getElementById('nwDisp'));
    })();
    const dispActive = () => !!document.getElementById('dispPanelNews')?.classList.contains('active');
    function showDisp() {
        const btn = document.getElementById('dispTabNews');
        if (btn) btn.style.display = '';
        try { if (!dispActive()) switchDispTab('news'); else renderDisp(); } catch (e) { /* 화면 없음 */ }
    }
    const origDisp = window.switchDispTab;
    window.switchDispTab = function (tab) {
        const r = origDisp.apply(this, arguments);
        if (tab === 'news') setTimeout(renderDisp, 20);
        return r;
    };

    function renderDisp() {
        const bar = document.getElementById('nwDispBar'), box = document.getElementById('nwDisp');
        if (!bar || !box) return;
        bar.innerHTML = `<div class="nw-seg"><button type="button" data-view="paper" class="${ui.view === 'paper' ? 'on' : ''}">${esc(i18n('sim.news.92'))}</button><button type="button" data-view="trend" class="${ui.view === 'trend' ? 'on' : ''}">${esc(i18n('sim.news.93'))}</button>${media() ? `<button type="button" data-view="polls" class="${ui.view === 'polls' ? 'on' : ''}">${esc(i18n('sim.media.polls'))}</button>` : ''}</div>
            <span class="nw-grow"></span><button type="button" class="nw-btn" data-png>📷 <span>${esc(i18n('sim.news.95'))}</span></button>`;
        bar.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => { ui.view = b.dataset.view; renderDisp(); }; });
        bar.querySelector('[data-png]').onclick = () => (ui.view === 'trend' ? exportTrend() : ui.view === 'polls' ? media().exportPoll() : exportPaper());
        if (ui.view === 'trend') { box.innerHTML = trendHtml(); bindTrend(box); }
        else if (ui.view === 'polls' && media()) media().renderDisp(box);
        else box.innerHTML = paperHtml();
        if (nav.top != null) { const t = nav.top; nav.top = null; sitePanel().scrollTop = t; }
    }

    // ---------------------------------------------------------------
    // 신문 사이트 — 메인 · 언론사별 · 주제별 · 기사 전문을 오른쪽 화면 안에서 오간다.
    // 주소는 { k: 'home' | 'outlet' | 'type' | 'read', id }, 화면의 링크는 data-go="k:id"
    // ---------------------------------------------------------------
    const nk = s => String(s || '').trim().toLowerCase();
    const nav = { now: { k: 'home', id: '' }, back: [], fwd: [], top: null };
    const isPub = a => a.status === 'published';
    const newest = (a, b) => (keyOf(b.date) || 0) - (keyOf(a.date) || 0) || String(b.id).localeCompare(String(a.id));
    const allPublished = () => N.articles.filter(isPub).sort(newest);
    const articleById = id => N.articles.find(a => a.id === id) || null;
    const outletName = id => media()?.outlet(id)?.name || (N.articles.find(a => isPub(a) && nk(a.outlet) === id)?.outlet || '').trim();
    const validPage = p => p.k === 'home' || (p.k === 'type' ? !!TYPE_LABEL[p.id] && N.articles.some(a => isPub(a) && a.type === p.id) : p.k === 'outlet' ? !!outletName(p.id) : !!articleById(p.id));
    const samePage = (a, b) => a.k === b.k && a.id === b.id;
    // 지워진 기사 · 없어진 언론사 화면이면 메인으로 (세이브를 불러온 뒤에도)
    function page() { if (!validPage(nav.now)) nav.now = { k: 'home', id: '' }; return nav.now; }
    const sitePanel = () => document.getElementById('dispPanelNews');
    const leave = () => ({ ...nav.now, top: dispActive() && ui.view === 'paper' ? sitePanel().scrollTop : 0 });
    function goPage(k, id = '') {
        const to = { k, id: String(id) };
        if (!validPage(to)) return;
        if (!samePage(to, page())) { nav.back.push(leave()); if (nav.back.length > 60) nav.back.shift(); nav.fwd = []; nav.now = to; }
        ui.view = 'paper'; nav.top = 0;
        showDisp();
    }
    const canStep = list => list.some(p => validPage(p) && !samePage(p, nav.now));
    function step(from, to) {
        const was = leave();
        let p;
        do p = from.pop(); while (p && (!validPage(p) || samePage(p, was)));
        if (!p) return;
        to.push(was); nav.now = { k: p.k, id: p.id }; nav.top = p.top || 0;
        renderDisp();
    }
    const readArticle = a => goPage('read', a.id);
    const paperName = () => { const nation = document.getElementById('nationNameInput')?.value || ''; return nation ? i18n('sim.news.96', { nation }) : i18n('sim.news.97'); };
    const pageList = () => { const p = page(), all = allPublished(); return p.k === 'outlet' ? all.filter(a => nk(a.outlet) === p.id) : p.k === 'type' ? all.filter(a => a.type === p.id) : all; };
    // 언론사 — 기사를 낸 곳과, 등록해 두고 운영 중인 곳
    function siteOutlets() {
        const m = new Map();
        allPublished().forEach(a => { const k = nk(a.outlet); if (k) m.set(k, (m.get(k) || 0) + 1); });
        (media()?.names() || []).forEach(n => { if (!m.has(nk(n))) m.set(nk(n), 0); });
        return [...m].map(([id, n]) => ({ id, n, name: outletName(id) })).filter(o => o.name).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    }

    const go = (k, id, cls, html) => `<a class="nw-go ${cls || ''}" role="link" tabindex="0" data-go="${esc(k + ':' + (id || ''))}">${html}</a>`;
    const snippet = (s, n) => { const x = String(s || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
    const titleOf = a => a.title || i18n('sim.news.8');
    const typeTag = a => (validPage({ k: 'type', id: a.type }) ? go('type', a.type, 'nw-type', esc(TYPE_LABEL[a.type])).replace('role=', `style="--c:${TYPE_COLOR[a.type]}" role=`) : `<span class="nw-type" style="--c:${TYPE_COLOR[a.type] || '#888'}">${esc(TYPE_LABEL[a.type] || i18n('sim.news.10'))}</span>`);
    const outletLink = a => (nk(a.outlet) && validPage({ k: 'outlet', id: nk(a.outlet) }) ? go('outlet', nk(a.outlet), 'nw-by-outlet', esc(a.outlet)) : a.outlet ? `<span>${esc(a.outlet)}</span>` : '');
    const byline = (a, hideOutlet) => `<div class="nw-dim nw-by">${[hideOutlet ? '' : outletLink(a), a.reporter ? `<span>${esc(a.reporter)} ${esc(i18n('sim.news.22'))}</span>` : '', a.date ? `<span>${esc(labelOf(keyOf(a.date)))}</span>` : ''].filter(Boolean).join('<i>·</i>')}</div>`;
    const cardHtml = (a, o = {}) => `<article class="nw-item">${a.photo && !o.noPhoto ? go('read', a.id, 'nw-pic', `<img src="${esc(a.photo)}" alt="">`) : ''}
        ${o.noType ? '' : typeTag(a)}<h4>${go('read', a.id, '', esc(titleOf(a)))}</h4>${a.subtitle || a.body ? `<p>${esc(snippet(a.subtitle || a.body, 90))}</p>` : ''}${byline(a, o.noOutlet)}</article>`;
    const rowHtml = (a, noOutlet) => `<article class="nw-line"><div>${typeTag(a)}<h4>${go('read', a.id, '', esc(titleOf(a)))}</h4>${a.subtitle ? `<div class="nw-paper-sub">${esc(a.subtitle)}</div>` : ''}${a.body ? `<p>${esc(snippet(a.body, 160))}</p>` : ''}${byline(a, noOutlet)}</div>${a.photo ? go('read', a.id, 'nw-pic', `<img src="${esc(a.photo)}" alt="">`) : ''}</article>`;
    const leadHtml = (a, noOutlet) => `<article class="nw-lead">${a.photo ? go('read', a.id, 'nw-pic', `<img src="${esc(a.photo)}" alt="">`) : ''}<div>${typeTag(a)}
        <h3>${go('read', a.id, '', esc(titleOf(a)))}</h3>${a.subtitle ? `<div class="nw-paper-sub">${esc(a.subtitle)}</div>` : ''}${a.body ? `<p>${esc(snippet(a.body, 180))}</p>` : ''}${byline(a, noOutlet)}</div></article>`;
    const secHead = (label, color, more) => `<div class="nw-shead" style="--c:${color || 'currentColor'}"><b>${esc(label)}</b>${more || ''}</div>`;
    const mastHtml = (name, n, extra) => {
        const t = today();
        return `<header class="nw-mast">${name}${extra || ''}<div class="nw-mast-date">${t ? `<span>${esc(labelOf(t.key))}</span> · ` : ''}<span>${esc(i18n('sim.news.99'))}</span> ${n}</div>
            <div class="nw-mast-appr"><span>${esc(i18n('sim.news.11'))}</span>${targets().map(tg => `<span>${esc(tg.label)} <b>${head(tg.key).toFixed(1)}%</b></span>`).join('')}</div></header>`;
    };
    const emptyHtml = (key = 'sim.news.98') => `<div class="nw-empty">${esc(i18n(key))}</div>`;

    // 맨 위 — 뒤로 · 앞으로 · 메인과 지금 있는 곳
    function webBar() {
        const p = page(), a = p.k === 'read' ? articleById(p.id) : null;
        const ic = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
        const b = (act, label, d, on) => `<button data-ic type="button" class="nw-web-b" data-web="${act}" title="${esc(label)}" aria-label="${esc(label)}" ${on ? '' : 'disabled'}>${ic(d)}</button>`;
        const parts = [go('home', '', '', esc(paperName()))];
        if (p.k === 'outlet') parts.push(`<span>${esc(outletName(p.id))}</span>`);
        if (p.k === 'type') parts.push(`<span>${esc(TYPE_LABEL[p.id])}</span>`);
        if (a) { parts.push(outletLink(a) || (validPage({ k: 'type', id: a.type }) ? go('type', a.type, '', esc(TYPE_LABEL[a.type])) : '')); parts.push(`<span>${esc(titleOf(a))}</span>`); }
        return `<nav class="nw-web">${b('back', i18n('sim.news.siteBack'), 'M15 5l-7 7 7 7', canStep(nav.back))}${b('fwd', i18n('sim.news.siteFwd'), 'M9 5l7 7-7 7', canStep(nav.fwd))}${b('home', i18n('sim.news.siteHome'), 'M4 11l8-7 8 7M6 10v10h12V10', p.k !== 'home')}
            <div class="nw-crumb">${parts.filter(Boolean).join('<i>›</i>')}</div></nav>`;
    }
    function homeHtml() {
        const list = pageList(), outlets = siteOutlets(), md = media();
        const top = mastHtml(`<div class="nw-mast-name">${esc(paperName())}</div>`, list.length);
        const lead = list.find(a => a.photo) || list[0];
        const rest = list.filter(a => a !== lead), fresh4 = rest.slice(0, 4), later = rest.slice(4);
        const types = TYPES.filter(([k]) => list.some(a => a.type === k));
        const polls = md?.latestPolls ? md.latestPolls(3) : [];
        const side = `${outlets.length ? `<section>${secHead(i18n('sim.news.siteOutlets'))}${outlets.map(o => go('outlet', o.id, 'nw-olink', `${md ? md.logoOf(o.name) : ''}<span class="nw-grow">${esc(o.name)}</span><span class="nw-dim">${o.n}</span>`)).join('')}</section>` : ''}
            ${polls.length ? `<section>${secHead(i18n('sim.media.polls'))}${polls.map(x => `<a class="nw-go nw-plink" role="link" tabindex="0" data-poll="${esc(x.id)}"><span>${esc(x.title)}</span><span class="nw-dim">${esc([x.agency, labelOf(keyOf(x.date))].filter(Boolean).join(' · '))}</span></a>`).join('')}</section>` : ''}`;
        return `${top}
            ${types.length > 1 ? `<div class="nw-topics">${types.map(([k, l]) => go('type', k, '', esc(l))).join('')}</div>` : ''}
            <div class="nw-home ${side.trim() ? '' : 'solo'}"><div class="nw-main">
                ${lead ? leadHtml(lead) : emptyHtml()}
                ${fresh4.length ? `<div class="nw-cols">${fresh4.map(a => cardHtml(a)).join('')}</div>` : ''}
                ${types.map(([k, l]) => { const mine = later.filter(a => a.type === k); return mine.length ? `<section>${secHead(l, TYPE_COLOR[k], go('type', k, 'nw-more', esc(i18n('sim.news.siteMore'))))}<div class="nw-cols">${mine.slice(0, mine.length > 3 ? 4 : mine.length > 1 ? 2 : 1).map(a => cardHtml(a, { noType: true })).join('')}</div></section>` : ''; }).join('')}
                ${later.some(a => !TYPE_LABEL[a.type]) ? `<div class="nw-cols">${later.filter(a => !TYPE_LABEL[a.type]).map(a => cardHtml(a)).join('')}</div>` : ''}
            </div>${side.trim() ? `<aside class="nw-side">${side}</aside>` : ''}</div>`;
    }
    function listHtml() { // 언론사별 · 주제별
        const p = page(), list = pageList(), isOutlet = p.k === 'outlet';
        const o = isOutlet ? media()?.outlet(p.id) : null;
        const facts = o ? [o.type, o.founded && `${i18n('sim.media.founded')} ${labelOf(keyOf(o.founded)) || o.founded}`, o.hq].filter(Boolean) : [];
        const extra = o ? `${facts.length || o.statusText ? `<div class="nw-mast-date">${esc(facts.join(' · '))}${o.statusText ? ` <span class="md-badge bad">${esc(o.statusText)}</span>` : ''}</div>` : ''}${o.desc ? `<div class="nw-mast-desc">${esc(o.desc)}</div>` : ''}` : '';
        const name = `<div class="nw-mast-name">${o && o.logo ? `<img class="nw-mast-logo" src="${esc(o.logo)}" alt="">` : ''}<span>${esc(isOutlet ? outletName(p.id) : TYPE_LABEL[p.id])}</span></div>`;
        return `${mastHtml(name, list.length, extra)}
            ${list.length ? leadHtml(list[0], isOutlet) + list.slice(1).map(a => rowHtml(a, isOutlet)).join('') : emptyHtml(isOutlet ? 'sim.news.siteNoOutlet' : 'sim.news.98')}
            ${o && o.polls.length ? `<section>${secHead(i18n('sim.media.recPolls'))}${o.polls.map(x => `<a class="nw-go nw-plink" role="link" tabindex="0" data-poll="${esc(x.id)}"><span>${esc(x.title)}</span><span class="nw-dim">${esc(labelOf(keyOf(x.date)))}</span></a>`).join('')}</section>` : ''}`;
    }
    function storyHtml() {
        const a = articleById(page().id);
        const people = (window.HemiPeople && Array.isArray(window.HemiPeople.people) ? window.HemiPeople.people : []);
        const billList = (typeof bills !== 'undefined' ? bills : []);
        const links = [
            ...a.links.parties.map(id => partyById(id)).filter(Boolean).map(p => `<span class="nw-tag" style="border-color:${esc(p.color)}">${esc(p.name)}</span>`),
            ...(a.links.gov ? [`<span class="nw-tag">${esc(i18n('sim.coup.28'))}</span>`] : []),
            ...a.links.people.map(id => people.find(x => x.id === id)).filter(Boolean).map(pp => `<span class="nw-tag">${esc(pp.name)}</span>`),
            ...a.links.bills.map(id => billList.find(x => String(x.id) === String(id))).filter(Boolean).map(b => `<span class="nw-tag">📜 ${esc(b.title)}</span>`),
        ];
        // 관련 기사 — 같은 정당 · 인물 · 법안 · 정부를 다룬 기사
        const share = (x, y) => (x || []).filter(v => (y || []).map(String).includes(String(v))).length;
        const others = allPublished().filter(x => x.id !== a.id);
        const related = others.map(x => ({ x, s: ['parties', 'people', 'bills'].reduce((n, k) => n + share(a.links[k], x.links?.[k]), 0) * 2 + (a.links.gov && x.links?.gov ? 1 : 0) })).filter(r => r.s).sort((p, q) => q.s - p.s).slice(0, 3).map(r => r.x);
        const same = nk(a.outlet) ? others.filter(x => nk(x.outlet) === nk(a.outlet) && !related.includes(x)).slice(0, 3) : [];
        const more = related.length || same.length ? [] : others.slice(0, 3);
        const box = (label, list, o) => (list.length ? `<section>${secHead(label)}<div class="nw-cols">${list.map(x => cardHtml(x, o)).join('')}</div></section>` : '');
        const eff = effectText(a);
        return `<header class="nw-mini">${nk(a.outlet) ? outletLink(a) : go('home', '', '', esc(paperName()))}</header>
            <article class="nw-story">
                <div class="nw-card-top">${typeTag(a)}${isPub(a) ? '' : `<span class="nw-tag">${esc(i18n('sim.news.siteDraft'))}</span>`}</div>
                <h2 class="nw-read-title">${esc(titleOf(a))}</h2>
                ${a.subtitle ? `<div class="nw-read-sub">${esc(a.subtitle)}</div>` : ''}
                <div class="nw-story-by">${byline(a)}<button type="button" class="nw-btn" data-web="edit">${esc(i18n('sim.news.23'))}</button></div>
                ${a.photo ? `<img class="nw-read-photo" src="${esc(a.photo)}" alt="">` : ''}
                <div class="nw-read-body">${esc(a.body || '').split(/\n{2,}/).map(par => `<p>${par.replace(/\n/g, '<br>')}</p>`).join('')}</div>
                ${links.length ? `<div class="nw-row">${links.join('')}</div>` : ''}
                ${eff ? `<div class="nw-eff">📈 ${esc(eff)} · ${esc(scopeText(a.scope))}${isPub(a) ? '' : ' ' + esc(i18n('sim.news.72'))}</div>` : ''}
            </article>
            ${box(i18n('sim.news.siteRelated'), related)}${box(i18n('sim.news.siteSame', { outlet: a.outlet }), same, { noOutlet: true })}${box(i18n('sim.news.siteLatest'), more)}`;
    }
    function paperHtml() {
        const k = page().k;
        return `<div class="nw-paper" data-page="${k}">${webBar()}<div class="nw-page">${k === 'home' ? homeHtml() : k === 'read' ? storyHtml() : listHtml()}</div></div>`;
    }
    function editFromSite() {
        const a = articleById(page().id); if (!a || ui.editing?.draft.id === a.id) return;
        const open = () => { ui.editing = { draft: JSON.parse(JSON.stringify(a)), isNew: false }; switchMainTab('election'); elecSwitchSub('articles'); };
        if (ui.editing) showCustomConfirm(i18n('sim.news.siteEditAsk'), open); else open();
    }
    function bindSite(box) {
        const act = e => {
            const w = e.target.closest('[data-web]'), l = e.target.closest('[data-go]'), pl = e.target.closest('.nw-plink');
            if (w) { const k = w.dataset.web; if (k === 'back') step(nav.back, nav.fwd); else if (k === 'fwd') step(nav.fwd, nav.back); else if (k === 'home') goPage('home'); else if (k === 'edit') editFromSite(); }
            else if (l) { const s = l.dataset.go, i = s.indexOf(':'); goPage(s.slice(0, i), s.slice(i + 1)); }
            else if (pl) media()?.openPoll(pl.dataset.poll);
            else return;
            e.preventDefault();
        };
        box.addEventListener('click', act);
        box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.nw-go')) act(e); });
    }

    // ---- 여론 추이 그래프 (SVG) ----
    let trendSel = null; // 보이는 선: Set of 'p:<id>' | 'a:<key>'
    function trendData() {
        const H = N.history;
        const plist = realParties();
        const lastP = H.length ? H[H.length - 1].probs || {} : {};
        const top = plist.slice().sort((a, b) => (Number(lastP[b.id]) || probOf(b)) - (Number(lastP[a.id]) || probOf(a)));
        const series = [
            ...top.map(p => ({ id: 'p:' + p.id, name: p.name, color: p.color || '#888', dash: false, vals: H.map(h => (h.probs && h.probs[p.id] != null ? Number(h.probs[p.id]) : null)) })),
            ...targets().map((t, i) => ({ id: 'a:' + t.key, name: i18n('sim.news.100', { label: t.label }), color: ['#ffd166', '#f78c6b', '#c0c0c0'][i] || '#ccc', dash: true, vals: H.map(h => (h.appr && h.appr[t.key] != null ? Number(h.appr[t.key]) : null)) })),
            // 시민과 이민자가 달랐던 적이 있으면 따로 볼 수 있는 선도
            ...(H.some(h => h.by) ? targets().flatMap((t, i) => [['cit', 'sim.people.57', ['#ffe3a1', '#ffbfa8', '#e4e4e4'][i]], ['mig', 'sim.people.71', ['#b8860b', '#b5523a', '#7f8790'][i]]].map(([by, who, color]) => ({
                id: `a:${t.key}:${by}`, name: `${i18n('sim.news.100', { label: t.label })} (${i18n(who)})`, color: color || '#ccc', dash: true, vals: H.map(h => { const o = (h.by && h.by[by]) || h.appr; return o && o[t.key] != null ? Number(o[t.key]) : null; }) }))) : []),
        ];
        if (!trendSel) trendSel = new Set([...top.slice(0, 6).map(p => 'p:' + p.id), 'a:cabinet', ...targets().filter(t => t.key !== 'cabinet').slice(0, 1).map(t => 'a:' + t.key)]);
        return { H, series };
    }
    function trendSvg(W, H0, forExport) {
        const { H, series } = trendData();
        const shown = series.filter(s => trendSel.has(s.id));
        const padL = 40, padR = 16, padT = 16, padB = 34;
        const iw = W - padL - padR, ih = H0 - padT - padB;
        const xs = H.map(h => (h.key > 100000 ? dayNum(h.key) : h.key));
        const x0 = xs[0], x1 = xs[xs.length - 1];
        const X = v => padL + (x1 > x0 ? (v - x0) / (x1 - x0) * iw : iw / 2);
        let ymax = 10;
        shown.forEach(s => s.vals.forEach(v => { if (v != null && v > ymax) ymax = v; }));
        ymax = Math.min(100, Math.ceil(ymax / 10) * 10);
        const Y = v => padT + ih - v / ymax * ih;
        const pal = forExport || getPal();
        let g = `<rect x="0" y="0" width="${W}" height="${H0}" fill="${pal.bg}"/>`;
        for (let v = 0; v <= ymax; v += ymax > 50 ? 20 : 10) g += `<line x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}" stroke="${pal.grid}" stroke-width="1"/><text x="${padL - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="${pal.dim}">${v}%</text>`;
        // 날짜 눈금 (최대 6개)
        const nt = Math.min(6, H.length);
        for (let i = 0; i < nt; i++) { const j = nt === 1 ? 0 : Math.round(i * (H.length - 1) / (nt - 1)); g += `<text x="${X(xs[j])}" y="${H0 - 12}" text-anchor="${i === 0 ? 'start' : i === nt - 1 ? 'end' : 'middle'}" font-size="11" fill="${pal.dim}">${esc(shortLabel(H[j]))}</text>`; }
        // 기사 시점
        const pubs = N.articles.filter(a => a.status === 'published' && keyOf(a.date) != null);
        pubs.forEach(a => {
            const k = keyOf(a.date), xv = H.length && H[0].key > 100000 ? dayNum(k) : null;
            if (xv == null || xv < x0 || xv > x1) return;
            g += `<g class="nw-mark"><line x1="${X(xv)}" x2="${X(xv)}" y1="${padT}" y2="${padT + ih}" stroke="${TYPE_COLOR[a.type] || pal.dim}" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/><circle cx="${X(xv)}" cy="${padT + ih}" r="4" fill="${TYPE_COLOR[a.type] || pal.dim}"/><title>${esc(labelOf(k))} · ${esc(a.title)}</title></g>`;
        });
        shown.forEach(s => {
            let d = '', pen = false;
            s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(xs[i]).toFixed(1)},${Y(v).toFixed(1)}`; pen = true; });
            if (d) g += `<path d="${d}" fill="none" stroke="${esc(s.color)}" stroke-width="${s.dash ? 2 : 2.2}" ${s.dash ? 'stroke-dasharray="6 4"' : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
            const li = s.vals.map((v, i) => (v == null ? -1 : i)).filter(i => i >= 0).pop();
            if (li != null && li >= 0) g += `<circle cx="${X(xs[li])}" cy="${Y(s.vals[li])}" r="3" fill="${esc(s.color)}"><title>${esc(s.name)} ${s.vals[li]}%</title></circle>`;
        });
        return `<svg xmlns="http://www.w3.org/2000/svg" class="nw-chart" viewBox="0 0 ${W} ${H0}" width="${W}" height="${H0}" font-family="${esc(pal.font)}">${g}</svg>`;
    }
    const shortLabel = h => { if (!h) return ''; if (h.key > 100000) { const y = Math.floor(h.key / 10000), m = Math.floor(h.key / 100) % 100; return `${y}.${String(m).padStart(2, '0')}`; } return h.label; };
    function getPal() {
        const modern = root.getAttribute('data-theme-family') === 'modern';
        const cs = getComputedStyle(root);
        const v = (n, d) => (cs.getPropertyValue(n).trim() || d);
        return modern ? { bg: v('--m-surface', '#fff'), grid: v('--m-border', '#e4e4e7'), dim: v('--m-text-3', '#71717a'), text: v('--m-text', '#111'), font: getComputedStyle(document.body).fontFamily }
            : { bg: '#0b0d12', grid: '#1e252d', dim: '#7d8a90', text: '#e0e0e0', font: getComputedStyle(document.body).fontFamily };
    }
    function trendHtml() {
        if (N.history.length < 1) return `<div class="nw-empty">${esc(i18n('sim.news.101'))}</div>`;
        const { series } = trendData();
        const last = N.history[N.history.length - 1];
        return `<div class="nw-trend">
            <div class="nw-trend-head"><b>${esc(i18n('sim.news.93'))}</b><span class="nw-dim"><span>${esc(N.history[0].label)}</span> ~ <span>${esc(last.label)}</span> · <span>${esc(i18n('sim.legis.99'))}</span> ${N.history.length} · <span>${esc(i18n('sim.news.102'))}</span></span></div>
            <div class="nw-chart-wrap" id="nwChartWrap">${trendSvg(760, 340)}</div>
            <div class="nw-legend">${series.map(s => `<button type="button" class="nw-leg ${trendSel.has(s.id) ? 'on' : ''}" data-ser="${esc(s.id)}"><i style="background:${esc(s.color)}" class="${s.dash ? 'dash' : ''}"></i>${esc(s.name)}${s.vals.length && s.vals[s.vals.length - 1] != null ? ` <span class="nw-dim">${s.vals[s.vals.length - 1]}%</span>` : ''}</button>`).join('')}</div>
            ${N.history.length >= 2 ? changeTable() : ''}
        </div>`;
    }
    function changeTable() {
        const H = N.history, a = H[Math.max(0, H.length - 2)], b = H[H.length - 1];
        const rows = realParties().map(p => ({ name: p.name, color: p.color, v: Number(b.probs?.[p.id]) || 0, d: r1((Number(b.probs?.[p.id]) || 0) - (Number(a.probs?.[p.id]) || 0)) }))
            .sort((x, y) => y.v - x.v).slice(0, 10);
        return `<div class="nw-sec">${esc(i18n('sim.news.103'))}${esc(a.label)}${esc(i18n('sim.news.104'))}</div><div class="nw-change">${rows.map(r => `<div><i class="nw-dot" style="background:${esc(r.color)}"></i>${esc(r.name)}<span class="nw-grow"></span><b>${r.v}%</b>${r.d ? `<span class="nw-delta ${r.d > 0 ? 'up' : 'down'}">${r.d > 0 ? '▲' : '▼'}${Math.abs(r.d)}</span>` : '<span class="nw-delta">–</span>'}</div>`).join('')}</div>`;
    }
    function bindTrend(box) {
        box.querySelectorAll('[data-ser]').forEach(b => { b.onclick = () => { const id = b.dataset.ser; if (trendSel.has(id)) trendSel.delete(id); else trendSel.add(id); renderDisp(); }; });
    }

    // ---- 사진으로 저장 ----
    function download(canvas, name) {
        const go = href => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); };
        if (canvas.toBlob) canvas.toBlob(b => { if (!b) { go(canvas.toDataURL('image/png')); return; } const u = URL.createObjectURL(b); go(u); setTimeout(() => URL.revokeObjectURL(u), 3000); }, 'image/png');
        else go(canvas.toDataURL('image/png'));
    }
    const fileBase = () => (document.getElementById('nationNameInput')?.value || 'hemicycle').replace(/[\\/:*?"<>|]/g, '_');
    function exportTrend() {
        if (!N.history.length) { showCustomAlert(i18n('sim.news.105')); return; }
        const pal = getPal();
        const W = 1200, H0 = 560, legendH = 28 * Math.ceil(trendData().series.filter(s => trendSel.has(s.id)).length / 4) + 70;
        const svg = trendSvg(W, H0, pal);
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas'); c.width = W * 2; c.height = (H0 + legendH) * 2;
            const g = c.getContext('2d'); g.scale(2, 2);
            g.fillStyle = pal.bg; g.fillRect(0, 0, W, H0 + legendH);
            g.fillStyle = pal.text; g.font = `bold 20px ${pal.font}`; g.fillText(tr(i18n('sim.news.93')), 40, 36);
            g.drawImage(img, 0, 50, W, H0 - 50);
            let x = 40, y = H0 + 20; g.font = `14px ${pal.font}`;
            trendData().series.filter(s => trendSel.has(s.id)).forEach((s, i) => {
                if (i && i % 4 === 0) { x = 40; y += 28; }
                g.strokeStyle = s.color; g.lineWidth = 3; g.setLineDash(s.dash ? [6, 4] : []); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 24, y); g.stroke(); g.setLineDash([]);
                const lv = s.vals[s.vals.length - 1];
                g.fillStyle = pal.text; g.fillText(`${s.name.replace(/^국정 · /, tr(i18n('sim.news.11')) + ' · ')}${lv != null ? ` ${lv}%` : ''}`, x + 32, y + 5);
                x += 280;
            });
            g.fillStyle = pal.dim; g.font = `12px ${pal.font}`; g.fillText(`${tr(N.history[0].label)} ~ ${tr(N.history[N.history.length - 1].label)}`, 40, H0 + legendH - 16);
            download(c, i18n('sim.news.106', { fileBase: fileBase() }));
        };
        img.onerror = () => showCustomAlert(i18n('sim.news.107'));
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    // 낱말 단위로 줄을 바꾸고, 한 줄보다 긴 낱말만 글자에서 끊는다
    function wrapText(g, text, maxW, font) {
        g.font = font;
        const out = []; let line = '';
        String(text || '').replace(/\s+/g, ' ').trim().split(' ').forEach(word => {
            const t = line ? line + ' ' + word : word;
            if (g.measureText(t).width <= maxW) { line = t; return; }
            if (line) out.push(line);
            line = '';
            [...word].forEach(ch => { if (line && g.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch; });
        });
        if (line) out.push(line);
        return out;
    }
    // 기사 전문을 사진으로
    function exportStory(a) {
        const draw = photo => {
            const pal = getPal(), W = 800, pad = 48, inner = W - pad * 2, f = pal.font;
            const c = document.createElement('canvas'), g0 = c.getContext('2d');
            const ph = photo ? Math.min(420, Math.round(inner * photo.height / photo.width)) : 0;
            const tl = wrapText(g0, titleOf(a), inner, `bold 30px ${f}`), sl = wrapText(g0, a.subtitle, inner, `17px ${f}`);
            const paras = String(a.body || '').split('\n').map(x => (x.trim() ? wrapText(g0, x, inner, `16px ${f}`) : []));
            const h = 90 + 34 + tl.length * 40 + sl.length * 26 + 40 + (ph ? ph + 20 : 0) + paras.reduce((n, p) => n + (p.length ? p.length * 28 : 14), 0) + 40;
            c.width = W * 2; c.height = h * 2;
            const g = c.getContext('2d'); g.scale(2, 2);
            g.fillStyle = pal.bg; g.fillRect(0, 0, W, h);
            g.fillStyle = pal.text; g.textAlign = 'center'; g.font = `bold 24px ${f}`; g.fillText(a.outlet || paperName(), W / 2, 50);
            g.strokeStyle = pal.text; g.lineWidth = 2; g.beginPath(); g.moveTo(pad, 70); g.lineTo(W - pad, 70); g.stroke();
            g.textAlign = 'left';
            let y = 104;
            g.fillStyle = TYPE_COLOR[a.type] || pal.dim; g.font = `bold 14px ${f}`; g.fillText(TYPE_LABEL[a.type] || i18n('sim.news.10'), pad, y);
            g.fillStyle = pal.text; g.font = `bold 30px ${f}`; tl.forEach(l => { y += 40; g.fillText(l, pad, y); });
            g.fillStyle = pal.dim; g.font = `17px ${f}`; sl.forEach(l => { y += 26; g.fillText(l, pad, y); });
            y += 26; g.font = `14px ${f}`; g.fillText([a.reporter && a.reporter + ' ' + i18n('sim.news.22'), labelOf(keyOf(a.date))].filter(Boolean).join(' · '), pad, y);
            y += 14;
            if (ph) { const s = Math.max(inner / photo.width, ph / photo.height), sw = inner / s, sh = ph / s; g.drawImage(photo, (photo.width - sw) / 2, (photo.height - sh) / 2, sw, sh, pad, y + 6, inner, ph); y += ph + 20; }
            g.fillStyle = pal.text; g.font = `16px ${f}`;
            paras.forEach(p => { if (!p.length) { y += 14; return; } p.forEach(l => { y += 28; g.fillText(l, pad, y); }); });
            download(c, i18n('sim.news.109', { fileBase: String(titleOf(a)).replace(/[\\/:*?"<>|\n]/g, '_').slice(0, 60) }));
        };
        if (!a.photo) { draw(null); return; }
        const img = new Image(); img.onload = () => draw(img); img.onerror = () => draw(null); img.src = a.photo;
    }
    function exportPaper() {
        const p = page();
        if (p.k === 'read') { exportStory(articleById(p.id)); return; }
        const list = pageList();
        if (!list.length) { showCustomAlert(i18n('sim.news.108')); return; }
        const pal = getPal();
        const W = 1000, pad = 40;
        const c = document.createElement('canvas');
        const g0 = c.getContext('2d');
        const wrap = wrapText;
        const items = list.slice(0, 20);
        // 높이 미리 재기
        let h = 130;
        const blocks = items.map(a => {
            const tl = wrap(g0, a.title, W - pad * 2, `bold 22px ${pal.font}`);
            const bl = wrap(g0, a.subtitle || a.body, W - pad * 2, `15px ${pal.font}`).slice(0, 3);
            const bh = 30 + tl.length * 30 + bl.length * 22 + 34;
            h += bh;
            return { a, tl, bl, bh };
        });
        h += 40;
        c.width = W * 2; c.height = h * 2;
        const g = c.getContext('2d'); g.scale(2, 2);
        g.fillStyle = pal.bg; g.fillRect(0, 0, W, h);
        const t = today();
        g.fillStyle = pal.text; g.font = `bold 34px ${pal.font}`; g.textAlign = 'center';
        g.fillText(p.k === 'outlet' ? outletName(p.id) : p.k === 'type' ? `${paperName()} · ${TYPE_LABEL[p.id]}` : paperName(), W / 2, 62);
        g.font = `14px ${pal.font}`; g.fillStyle = pal.dim;
        g.fillText(`${t ? tr(labelOf(t.key)) : ''} · ${tr(i18n('sim.news.99'))} ${list.length} · ${tr(i18n('sim.news.11'))} ${targets().map(tg => `${tr(tg.label)} ${head(tg.key).toFixed(1)}%`).join(' · ')}`, W / 2, 92);
        g.textAlign = 'left';
        g.strokeStyle = pal.text; g.lineWidth = 2; g.beginPath(); g.moveTo(pad, 110); g.lineTo(W - pad, 110); g.stroke();
        let y = 130;
        blocks.forEach(({ a, tl, bl, bh }) => {
            g.fillStyle = TYPE_COLOR[a.type] || pal.dim; g.font = `bold 13px ${pal.font}`; const tl0 = tr(TYPE_LABEL[a.type] || i18n('sim.news.10')); g.fillText(tl0, pad, y + 18); const tlw = g.measureText(tl0).width;
            g.fillStyle = pal.dim; g.font = `13px ${pal.font}`; g.fillText([a.outlet, a.reporter && a.reporter + ' ' + tr(i18n('sim.news.22')), tr(labelOf(keyOf(a.date)))].filter(Boolean).join(' · '), pad + tlw + 12, y + 18);
            let yy = y + 30;
            g.fillStyle = pal.text; g.font = `bold 22px ${pal.font}`; tl.forEach(l => { yy += 28; g.fillText(l, pad, yy); });
            g.fillStyle = pal.dim; g.font = `15px ${pal.font}`; bl.forEach(l => { yy += 22; g.fillText(l, pad, yy); });
            g.strokeStyle = pal.grid; g.lineWidth = 1; g.beginPath(); g.moveTo(pad, y + bh - 8); g.lineTo(W - pad, y + bh - 8); g.stroke();
            y += bh;
        });
        download(c, i18n('sim.news.109', { fileBase: fileBase() }));
    }

    // ---------------------------------------------------------------
    // 다른 파일 · 스크립트 모드
    // ---------------------------------------------------------------
    window.HemiNews = {
        get state() { return N; },
        approval: (k, who) => (k in N.approval ? (who === 'citizen' ? cit : who === 'migrant' ? mig : head)(k) : null), // who를 안 적으면 전체
        setApproval(k, v) { if (!(k in N.approval)) return; setCit(k, v); setMig(k, v); snapshot(); refresh(); },
        addApproval(k, v) { if (!(k in N.approval)) return; shift(k, Number(v) || 0); snapshot(); refresh(); },
        syncMigrants() { N.approvalMig = { ...N.approval }; }, // "시민 / 이민자 따로 정하기"를 켜고 끌 때 — 시민과 같은 값에서 (js/people.js)
        // 스크립트 모드 "article" 효과 — { title, subtitle, body, outlet, reporter, type, effects:[{ party|approval, add }] }
        publishNew(o, partyRef) {
            if (!o || typeof o !== 'object') return null;
            const a = blank();
            ['title', 'subtitle', 'body', 'outlet', 'reporter'].forEach(k => { if (o[k] != null) a[k] = String(o[k]).slice(0, k === 'body' ? 5000 : 200); });
            if (TYPE_LABEL[o.type]) a.type = o.type;
            (Array.isArray(o.effects) ? o.effects : []).forEach(ef => {
                if (!ef) return;
                if (ef.approval) a.effects.push({ target: 'approval', which: String(ef.approval), delta: Number(ef.add) || 0 });
                else if (ef.party != null) { const p = (partyRef && partyRef(ef.party)) || partyById(ef.party); if (p) a.effects.push({ target: 'party', partyId: p.id, delta: Number(ef.add) || 0 }); }
            });
            N.articles.push(a);
            publish(a, true); // 언론사가 막혔거나 검열에 걸리면 초안으로 남는다
            return a.id;
        },
        publish: id => publish(N.articles.find(a => a.id === id)), unpublish: id => unpublish(N.articles.find(a => a.id === id)),
        // js/media.js가 함께 쓰는 것
        addSub, setView(v) { ui.view = v; showDisp(); }, openPage: goPage,
        compose(seed) { const a = Object.assign(blank(), seed || {}); ui.editing = { draft: a, isNew: true }; elecSwitchSub('articles'); return a; },
        util: { esc, el, r1, clamp, today, todayStr, keyOf, strOf, labelOf, dayNum, realParties, partyById, isGov, probOf, targets, chambers, chName, districtList, shrinkImage, readArticle, getPal, download, fileBase, effectText, TYPES, TYPE_LABEL, TYPE_COLOR },
        snapshot, showDisp, refresh, targets, chartSvg: (w, h) => trendSvg(w || 760, h || 340, getPal()),
    };

    // ---------------------------------------------------------------
    // 모양
    // ---------------------------------------------------------------
    const css = document.createElement('style');
    css.textContent = `
        .nw-wrap { font-size: .85rem; display: flex; flex-direction: column; gap: 8px; }
        .nw-intro { color: #8a94a3; font-size: .76rem; line-height: 1.6; }
        .nw-bar, .nw-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .nw-grow { flex: 1 1 auto; min-width: 0; }
        .nw-btn { cursor: pointer; font: inherit; font-size: .8rem; padding: 5px 10px; background: transparent; border: 1px solid #444; color: #ccc; }
        .nw-btn:hover { border-color: var(--tno-neon); color: var(--tno-neon); }
        .nw-btn.nw-primary { border-color: var(--tno-neon); color: var(--tno-neon); }
        .nw-btn.nw-danger:hover { border-color: #e5484d; color: #e5484d; }
        .nw-in { font: inherit; font-size: .82rem; padding: 5px 7px; background: #07090d; border: 1px solid #333; color: var(--tno-text, #ddd); min-width: 0; }
        .nw-in:focus { outline: none; border-color: var(--tno-neon); }
        .nw-num { width: 72px !important; flex: 0 0 auto; }
        .nw-row input[type=range] { flex: 1 1 auto; min-width: 80px; }
        .nw-title { font-size: 1rem; }
        .nw-body { resize: vertical; line-height: 1.6; }
        .nw-lab { color: #8a94a3; font-size: .74rem; margin-top: 4px; }
        .nw-editor .nw-in:not(.nw-num) { width: 100%; box-sizing: border-box; }
        .nw-editor .nw-row .nw-in, .nw-editor .nw-bar .nw-in { width: auto; }
        .nw-grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
        .nw-sec { color: var(--tno-gold, #ffd700); font-size: .8rem; letter-spacing: 1px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed #2a3138; }
        .nw-small { font-size: .72rem; line-height: 1.5; }
        .nw-dim { color: #7d8a90; font-size: .74rem; }
        .nw-empty { color: #777; padding: 20px 6px; line-height: 1.7; text-align: center; }
        .nw-types { display: flex; gap: 5px; flex-wrap: wrap; }
        .nw-chip { cursor: pointer; font: inherit; font-size: .78rem; padding: 3px 9px; background: transparent; border: 1px solid #3a3f46; color: #aaa; }
        .nw-chip.on { border-color: var(--c, var(--tno-neon)); color: #fff; background: color-mix(in srgb, var(--c, var(--tno-neon)) 25%, transparent); }
        .nw-chip:disabled { opacity: .4; cursor: not-allowed; }
        .nw-check { display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: .8rem; color: #ccc; }
        .nw-tag { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border: 1px solid #3a3f46; font-size: .75rem; color: #ccc; }
        .nw-tag button { background: none; border: none; color: #888; cursor: pointer; padding: 0; font: inherit; }
        .nw-x { cursor: pointer; background: none; border: 1px solid #3a3f46; color: #888; width: 26px; height: 26px; font: inherit; }
        .nw-eff-row { display: flex; align-items: center; gap: 6px; }
        .nw-pick { border: 1px solid #2a3138; padding: 6px; }
        .nw-pick-list { max-height: 200px; overflow: auto; scrollbar-gutter: stable; display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 2px 8px; margin-top: 6px; }
        .nw-photo { max-height: 70px; max-width: 120px; object-fit: cover; border: 1px solid #333; }
        .nw-foot { position: sticky; bottom: calc(-1 * var(--cc-y, 0px)); z-index: 2; margin: 6px calc(-1 * var(--cc-x, 0px)) calc(-1 * var(--cc-y, 0px)); padding: 10px var(--cc-x, 0px); background: var(--tno-panel, #1a1d26); border-top: 1px solid #2a3138; } /* 패널 바닥 · 양옆까지 꽉 채운다 — 아래로 내용이 비치지 않게 */
        .nw-card { display: flex; gap: 10px; padding: 9px; border: 1px solid #2a2f36; border-left: 3px solid #555; background: rgba(255,255,255,.015); }
        .nw-card.pub { border-left-color: var(--tno-neon); }
        .nw-card.draft { opacity: .88; }
        .nw-thumb { width: 74px; height: 74px; object-fit: cover; flex: 0 0 auto; border: 1px solid #333; }
        .nw-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .nw-card-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .nw-go.nw-type { color: var(--c); display: inline-block; }
        .nw-type { font-size: .68rem; padding: 0 6px; line-height: 1.6; border: 1px solid var(--c); color: var(--c); }
        .nw-status { font-size: .68rem; color: #9aa; }
        .nw-card.pub .nw-status { color: var(--tno-neon); }
        .nw-card-title { color: #eee; font-size: .95rem; line-height: 1.4; word-break: keep-all; }
        .nw-card-sub { color: #aab; font-size: .78rem; }
        .nw-eff { font-size: .74rem; color: #c9b458; }
        .nw-appr { border: 1px solid #2a2f36; padding: 8px 10px; display: flex; flex-direction: column; gap: 6px; }
        .nw-appr-head { display: flex; align-items: baseline; gap: 8px; }
        .nw-appr-v { font-size: 1.15rem; color: var(--tno-neon); }
        .nw-meter { height: 4px; background: #1c2128; } .nw-meter i { display: block; height: 100%; background: var(--tno-neon); }
        .nw-delta { font-size: .72rem; } .nw-delta.up { color: #3ecf8e; } .nw-delta.down { color: #ef6461; }
        .nw-rules { display: flex; flex-direction: column; gap: 6px; } .nw-rules.off { opacity: .5; }
        .nw-rule { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; } .nw-rule > span:first-child { min-width: 130px; color: #ccc; }
        .nw-read-title { margin: 8px 0 0; font-size: 1.75rem; line-height: 1.35; color: #fff; font-weight: normal; text-transform: none; word-break: keep-all; overflow-wrap: anywhere; }
        .nw-read-sub { color: #aab; font-size: 1.05rem; line-height: 1.5; margin-top: 8px; word-break: keep-all; }
        .nw-read-photo { display: block; width: 100%; max-height: 420px; object-fit: cover; border: 1px solid #333; margin-bottom: 16px; }
        .nw-read-body { line-height: 1.9; font-size: 1rem; color: #d6dbe0; overflow-wrap: anywhere; } .nw-read-body p { margin: 0 0 14px; }
        /* 오른쪽 화면 */
        .nw-disp { display: flex; flex-direction: column; gap: 10px; }
        .nw-disp-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .nw-seg { display: inline-flex; border: 1px solid #333; } .nw-seg button { cursor: pointer; font: inherit; font-size: .82rem; padding: 5px 12px; background: transparent; border: none; color: #999; }
        .nw-seg button.on { background: var(--tno-neon); color: #000; }
        #nwDisp { container: nwsite / inline-size; }
        .nw-page { overflow-wrap: anywhere; } .nw-page span, .nw-page a { min-width: 0; }
        .nw-paper { background: #0b0d12; border: 1px solid #2a3138; }
        .nw-page { padding: 18px 22px 24px; }
        .nw-go { cursor: pointer; color: inherit; text-decoration: none; }
        .nw-go:hover { color: var(--tno-neon); } .nw-go:focus-visible { outline: 1px solid var(--tno-neon); outline-offset: 2px; }
        .nw-web { position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 4px; padding: 6px 10px; background: #12161d; border-bottom: 1px solid #2a3138; }
        .nw-web-b { width: 28px; height: 28px; padding: 0; flex: 0 0 auto; background: none; border: 1px solid transparent; color: #aeb8c2; cursor: pointer; }
        .nw-web-b:hover:not(:disabled) { color: var(--tno-neon); border-color: #2a3138; } .nw-web-b:disabled { opacity: .3; cursor: default; }
        .nw-crumb { flex: 1 1 auto; min-width: 0; margin-left: 6px; padding: 4px 12px; background: #07090d; border: 1px solid #2a3138; color: #cfd6dd; font-size: .78rem; display: flex; gap: 7px; white-space: nowrap; overflow: hidden; }
        .nw-crumb > * { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; } .nw-crumb > i { flex: none; font-style: normal; color: #66717c; } .nw-crumb > .nw-go { flex-shrink: 0; color: #8a94a3; } .nw-crumb > .nw-go:hover { color: var(--tno-neon); }
        .nw-mast { text-align: center; border-bottom: 3px double #556; padding-bottom: 14px; margin-bottom: 16px; }
        .nw-mast-name { display: flex; align-items: center; justify-content: center; gap: 12px; font-size: 2.3rem; line-height: 1.25; letter-spacing: 3px; color: #f2f2f2; word-break: keep-all; }
        .nw-mast-logo { width: 46px; height: 46px; object-fit: contain; }
        .nw-mast-date, .nw-mast-appr { color: #8a94a3; font-size: .78rem; margin-top: 5px; } .nw-mast-appr span { display: inline-block; white-space: nowrap; margin: 0 6px; } .nw-mast-appr b { color: var(--tno-neon); font-weight: normal; }
        .nw-mast-desc { color: #aab; font-size: .85rem; margin-top: 6px; word-break: keep-all; }
        .nw-topics { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 20px; margin: -6px 0 16px; padding-bottom: 10px; border-bottom: 1px solid #2a3138; font-size: .86rem; color: #cfd6dd; }
        .nw-home { display: grid; grid-template-columns: minmax(0, 1fr) 210px; gap: 26px; } .nw-home.solo { grid-template-columns: minmax(0, 1fr); }
        .nw-side { display: flex; flex-direction: column; gap: 20px; }
        .nw-page section + section, .nw-cols + section, .nw-line + section, .nw-lead + section { margin-top: 22px; } .nw-side section + section { margin-top: 0; }
        .nw-shead { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; border-top: 2px solid var(--c); padding-top: 7px; margin-bottom: 10px; font-size: .9rem; color: #eee; } .nw-shead b { font-weight: normal; }
        .nw-more { font-size: .75rem; color: #8a94a3; }
        .nw-olink, .nw-plink { display: flex; align-items: center; gap: 8px; padding: 7px 2px; border-bottom: 1px solid #20262d; font-size: .86rem; color: #d6dbe0; } .nw-olink .md-logo { width: 24px; height: 24px; font-size: .75rem; }
        .nw-plink { flex-direction: column; align-items: flex-start; gap: 2px; word-break: keep-all; }
        .nw-pic { display: block; overflow: hidden; } .nw-pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
        .nw-lead { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 18px; padding-bottom: 18px; border-bottom: 1px solid #2a3138; margin-bottom: 16px; }
        .nw-lead:not(:has(img)) { grid-template-columns: 1fr; } .nw-lead .nw-pic { max-height: 300px; }
        @container nwsite (max-width: 1000px) { .nw-home .nw-lead { grid-template-columns: minmax(0, 1fr); gap: 12px; } .nw-home .nw-lead .nw-pic { aspect-ratio: 16 / 9; max-height: none; } }
        .nw-page h2, .nw-page h3, .nw-page h4 { border: none; padding: 0; background: none; letter-spacing: 0; }
        .nw-lead h3 { margin: 8px 0 6px; font-size: 1.55rem; line-height: 1.3; color: #fff; font-weight: normal; text-transform: none; word-break: keep-all; overflow-wrap: anywhere; }
        .nw-lead p, .nw-item p, .nw-line p { color: #b8c0c8; font-size: .86rem; line-height: 1.65; margin: 6px 0; overflow-wrap: anywhere; }
        .nw-paper-sub { color: #aab; font-size: .92rem; line-height: 1.5; word-break: keep-all; }
        .nw-by { display: flex; flex-wrap: wrap; gap: 2px 6px; margin-top: 6px; } .nw-by i { font-style: normal; } .nw-by-outlet { color: #aeb8c2; }
        .nw-cols { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 18px 22px; }
        @container nwsite (min-width: 641px) { .nw-main .nw-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        .nw-item { min-width: 0; } .nw-item .nw-pic { aspect-ratio: 16 / 9; margin-bottom: 8px; }
        .nw-item h4, .nw-line h4 { margin: 6px 0 0; font-size: 1.02rem; line-height: 1.4; color: #eee; font-weight: normal; text-transform: none; word-break: keep-all; overflow-wrap: anywhere; }
        .nw-line { display: flex; gap: 18px; justify-content: space-between; padding: 14px 0; border-bottom: 1px solid #20262d; } .nw-lead + .nw-line { padding-top: 0; } .nw-line > div { min-width: 0; } .nw-line h4 { font-size: 1.15rem; } .nw-line > .nw-pic { flex: 0 0 150px; height: 100px; }
        .nw-mini { text-align: center; font-size: 1.25rem; letter-spacing: 2px; color: #f2f2f2; border-bottom: 1px solid #556; padding-bottom: 10px; margin-bottom: 20px; }
        .nw-mini .nw-by-outlet { color: inherit; } .nw-mini .nw-go:hover { color: var(--tno-neon); }
        .nw-story { max-width: 700px; margin: 0 auto 26px; }
        .nw-story-by { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 12px 0 16px; padding-bottom: 12px; border-bottom: 1px solid #2a3138; } .nw-story-by .nw-by { margin: 0; font-size: .8rem; }
        .nw-story > .nw-eff { margin-top: 12px; }
        @container nwsite (max-width: 640px) {
            .nw-page { padding: 14px 14px 20px; } .nw-mast-name { font-size: 1.7rem; letter-spacing: 1px; }
            .nw-home, .nw-lead { grid-template-columns: minmax(0, 1fr); }
            .nw-line > .nw-pic { flex-basis: 100px; height: 75px; } .nw-read-title { font-size: 1.4rem; }
        }
        .nw-trend { display: flex; flex-direction: column; gap: 10px; }
        .nw-trend-head { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
        .nw-chart-wrap { width: 100%; overflow: hidden; border: 1px solid #2a3138; } .nw-chart { width: 100%; height: auto; display: block; }
        .nw-legend { display: flex; flex-wrap: wrap; gap: 4px 6px; }
        .nw-leg { cursor: pointer; font: inherit; font-size: .76rem; display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; background: transparent; border: 1px solid #2f353c; color: #777; }
        .nw-leg.on { color: #ddd; border-color: #555; }
        .nw-leg i { width: 14px; height: 3px; display: inline-block; } .nw-leg i.dash { background-image: linear-gradient(90deg, currentColor 60%, transparent 60%) !important; background-size: 6px 3px; }
        .nw-change { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 4px 14px; font-size: .8rem; }
        .nw-change > div { display: flex; align-items: center; gap: 6px; }
        .nw-dot { width: 8px; height: 8px; display: inline-block; border-radius: 50%; }
        /* 라이트 · 다크 */
        html[data-theme-family="modern"] .nw-intro, html[data-theme-family="modern"] .nw-lab, html[data-theme-family="modern"] .nw-dim { color: var(--m-text-3); }
        html[data-theme-family="modern"] .nw-btn { border-color: var(--m-border); color: var(--m-text); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .nw-btn:hover { border-color: var(--m-text-3); color: var(--m-text); }
        html[data-theme-family="modern"] .nw-btn.nw-primary { background: var(--m-accent); border-color: var(--m-accent); color: var(--m-on-accent, #fff); }
        html[data-theme-family="modern"] .nw-in { background: var(--m-surface); border-color: var(--m-border); color: var(--m-text); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .nw-in:focus { border-color: var(--m-text-3); }
        html[data-theme-family="modern"] .nw-sec { color: var(--m-text); font-weight: 700; letter-spacing: 0; border-top-color: var(--m-border); }
        html[data-theme-family="modern"] .nw-chip { border-color: var(--m-border); color: var(--m-text-2); border-radius: var(--m-radius-lg, 999px); }
        html[data-theme-family="modern"] .nw-chip.on { color: var(--m-text); background: color-mix(in srgb, var(--c, var(--m-accent)) 18%, transparent); border-color: var(--c, var(--m-accent)); }
        html[data-theme-family="modern"] .nw-check, html[data-theme-family="modern"] .nw-rule > span:first-child { color: var(--m-text); }
        html[data-theme-family="modern"] .nw-tag, html[data-theme-family="modern"] .nw-x { border-color: var(--m-border); color: var(--m-text-2); border-radius: var(--m-radius-lg, 999px); }
        html[data-theme-family="modern"] .nw-x { border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .nw-pick { border-color: var(--m-border); border-radius: var(--m-radius, 10px); }
        html[data-theme-family="modern"] .nw-foot { background: var(--m-surface); border-top-color: var(--m-border); }
        html[data-theme-family="modern"] .nw-card { background: var(--m-surface); border-color: var(--m-border); border-left-color: var(--m-border-strong); border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .nw-card.pub { border-left-color: var(--m-accent); }
        html[data-theme-family="modern"] .nw-card.pub .nw-status { color: var(--m-accent); }
        html[data-theme-family="modern"] .nw-card-title { color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .nw-card-sub { color: var(--m-text-2); }
        html[data-theme-family="modern"] .nw-type { border-radius: var(--m-radius-lg, 999px); border: none; background: color-mix(in srgb, var(--c) 16%, transparent); font-weight: 600; }
        html[data-theme-family="modern"] .nw-eff { color: color-mix(in srgb, #b8860b 80%, var(--m-text)); }
        html[data-theme-family="modern"] .nw-thumb, html[data-theme-family="modern"] .nw-photo { border-radius: var(--m-radius-sm, 8px); border-color: var(--m-border); }
        html[data-theme-family="modern"] .nw-appr { border-color: var(--m-border); border-radius: var(--m-radius-lg, 12px); background: var(--m-surface); }
        html[data-theme-family="modern"] .nw-appr-v { color: var(--m-text); font-weight: 700; }
        html[data-theme-family="modern"] .nw-meter { background: var(--m-surface-2); border-radius: var(--m-radius-sm, 4px); overflow: hidden; } html[data-theme-family="modern"] .nw-meter i { background: var(--m-accent); }
        html[data-theme-family="modern"] .nw-read-title { color: var(--m-text); font-weight: 800; }
        html[data-theme-family="modern"] .nw-read-sub, html[data-theme-family="modern"] .nw-paper-sub { color: var(--m-text-2); }
        html[data-theme-family="modern"] .nw-read-photo, html[data-theme-family="modern"] .nw-pic { border-radius: var(--m-radius, 10px); border: none; }
        html[data-theme-family="modern"] .nw-read-body { color: var(--m-text); }
        html[data-theme-family="modern"] .nw-seg { border: none; background: var(--m-surface-2); border-radius: var(--m-radius, 10px); padding: 3px; }
        html[data-theme-family="modern"] .nw-seg button { border-radius: var(--m-radius-sm, 7px); color: var(--m-text-3); font-weight: 600; }
        html[data-theme-family="modern"] .nw-seg button.on { background: var(--m-surface); color: var(--m-text); box-shadow: var(--m-shadow-sm); }
        html[data-theme-family="modern"] .nw-paper { background: var(--m-surface); border-color: var(--m-border); border-radius: var(--m-radius-lg, 14px); }
        html[data-theme-family="modern"] .nw-mast { border-bottom-color: var(--m-text); }
        html[data-theme-family="modern"] .nw-mast-name { color: var(--m-text); font-weight: 800; font-family: Georgia, 'Noto Serif KR', serif; letter-spacing: 1px; }
        html[data-theme-family="modern"] .nw-mast-date, html[data-theme-family="modern"] .nw-mast-appr { color: var(--m-text-3); } html[data-theme-family="modern"] .nw-mast-appr b { color: var(--m-text); font-weight: 700; }
        html[data-theme-family="modern"] .nw-go { color: inherit; } html[data-theme-family="modern"] .nw-go.nw-type { color: var(--c); } html[data-theme-family="modern"] .nw-lead h3 { font-size: 1.55rem; } html[data-theme-family="modern"] .nw-item h4 { font-size: 1.02rem; } html[data-theme-family="modern"] .nw-line h4 { font-size: 1.15rem; }
        html[data-theme-family="modern"] .nw-go:hover, html[data-theme-family="modern"] .nw-mini .nw-go:hover, html[data-theme-family="modern"] .nw-crumb > .nw-go:hover { color: var(--m-accent); } html[data-theme-family="modern"] .nw-go:focus-visible { outline-color: var(--m-accent); }
        html[data-theme-family="modern"] .nw-web { background: var(--m-surface-2); border-bottom-color: var(--m-border); border-radius: var(--m-radius-lg, 14px) var(--m-radius-lg, 14px) 0 0; }
        html[data-theme-family="modern"] .nw-web-b { color: var(--m-text-2); border: none; border-radius: var(--m-radius-sm, 8px); } html[data-theme-family="modern"] .nw-web-b:hover:not(:disabled) { color: var(--m-text); background: var(--m-surface); }
        html[data-theme-family="modern"] .nw-crumb { background: var(--m-surface); border-color: var(--m-border); border-radius: var(--m-radius-lg, 999px); color: var(--m-text); } html[data-theme-family="modern"] .nw-crumb > i, html[data-theme-family="modern"] .nw-crumb > .nw-go { color: var(--m-text-3); }
        html[data-theme-family="modern"] .nw-mast-desc { color: var(--m-text-2); } html[data-theme-family="modern"] .nw-topics { border-bottom-color: var(--m-border); color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .nw-shead { color: var(--m-text); } html[data-theme-family="modern"] .nw-shead b { font-weight: 700; } html[data-theme-family="modern"] .nw-more { color: var(--m-text-3); }
        html[data-theme-family="modern"] .nw-olink, html[data-theme-family="modern"] .nw-plink { border-bottom-color: var(--m-border); color: var(--m-text); }
        html[data-theme-family="modern"] .nw-lead, html[data-theme-family="modern"] .nw-line, html[data-theme-family="modern"] .nw-story-by { border-bottom-color: var(--m-border); } html[data-theme-family="modern"] .nw-by-outlet { color: var(--m-text-2); font-weight: 600; }
        html[data-theme-family="modern"] .nw-lead h3, html[data-theme-family="modern"] .nw-item h4, html[data-theme-family="modern"] .nw-line h4 { color: var(--m-text); font-weight: 700; } html[data-theme-family="modern"] .nw-lead h3 { font-weight: 800; }
        html[data-theme-family="modern"] .nw-lead p, html[data-theme-family="modern"] .nw-item p, html[data-theme-family="modern"] .nw-line p { color: var(--m-text-2); }
        html[data-theme-family="modern"] .nw-mini { color: var(--m-text); border-bottom-color: var(--m-text); font-weight: 800; font-family: Georgia, 'Noto Serif KR', serif; letter-spacing: 0; } html[data-theme-family="modern"] .nw-mini .nw-by-outlet { color: inherit; font-weight: inherit; }
        html[data-theme-family="modern"] .nw-chart-wrap { border-color: var(--m-border); border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .nw-leg { border-color: var(--m-border); color: var(--m-text-3); border-radius: var(--m-radius-lg, 999px); }
        html[data-theme-family="modern"] .nw-leg.on { color: var(--m-text); border-color: var(--m-text-3); }
        html[data-theme-family="modern"] .nw-empty { color: var(--m-text-3); }
    `;
    document.head.appendChild(css);
})();
