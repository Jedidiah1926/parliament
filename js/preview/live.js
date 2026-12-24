// ===== 실시간 테스트 — 게임 쪽 (1.7.9 미리보기) =====
// 새 메이커(studio.html)가 teaser79.html?live=1을 화면 안에 띄우고 편지(postMessage)로 부린다. 앱(file://)에서는 화면끼리 직접 만질 수 없어 편지만 쓴다.
//   - 이 화면에서는 아무것도 저장하지 않는다 (저장 없이 연 상태 unsavedPlay)
//   - 고친 내용은 update()로 진행을 그대로 둔 채 바꿔 끼운다. "처음부터"는 시작 상태를 기억해 두었다가 되돌린다
//   - 자동 시험(trial)은 아무 선택이나 하며 여러 번 끝까지 돌려 보고, 한 번도 일어나지 않은 사건을 알려 준다
/* global i18n, getAppState, applyStateFromScratch, simulate, refreshUI, parties, setNoOpenTab, renderSaveTabUI, currentMainTab, currentSubTab, switchSubTab, advanceNationDate */
(function () {
    'use strict';
    if (window.parent === window || new URLSearchParams(location.search).get('live') !== '1') return;
    const P = window.HemiKit, SM = window.HemiScriptMods, S = window.HemiScripts, up = m => window.parent.postMessage({ hemiLive: 1, ...m }, '*'), sleep = ms => new Promise(r => setTimeout(r, ms)), L = (k, v) => i18n('pv.live.' + k, v);
    const safe = v => String(v || 'untitled').replace(/[^a-z0-9_.-]/gi, '_').slice(0, 50), C = () => window.HemiCampaign.state, H = () => window.HemiChallenge.state, OPS = ['gte', 'lte', 'gt', 'lt', 'eq', 'ne'];
    let base = null, kind = '', data = null, startId = null, conds = {}, sent = '', auto = false, busy = false, log = [], seen = null, stop = false;
    const modId = () => (kind === 'campaign' ? 'campaign.' : 'challenge.') + safe(data && data.id);

    window.createNamedSlotFromCurrentState = function () { unsavedPlay = true; activeSlotId = null; setNoOpenTab(false); renderSaveTabUI(); setTimeout(() => up({ push: 'hello' }), 30); }; // eslint-disable-line no-global-assign, no-undef
    window.addEventListener('pagehide', () => up({ push: 'bye' }));

    // ---- 창 — 사건 · 소개 · 결과 · 알림 ----
    const WIN = '.sm-overlay, .cp-overlay, .sc-overlay, .ca-overlay, .hemi-dialog-overlay', opened = () => [...document.querySelectorAll(WIN)].find(e => e.getClientRects().length);
    function dismiss() { // 자동으로 넘길 때 — 사건이면 아무 선택, 나머지는 확인
        for (let i = 0; i < 12; i++) { const w = opened(); if (!w) return; const o = [...w.querySelectorAll('.sm-ev-opt')], b = o.length ? o[Math.floor(Math.random() * o.length)] : ['.cp-end .cp-primary', '.sc-primary', '.ca-close', '.hemi-dialog-btn.ok'].map(q => w.querySelector(q)).find(Boolean); if (b) b.click(); else w.remove(); if (w.isConnected && w === opened()) w.remove(); }
    }

    // 엔딩 · 결과 창의 "편집기로"는 이미 편집기 안이므로 창만 닫는다
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.cp-end [data-i="0"], .sc-end [data-i="0"]'); if (!b || b.parentElement.children.length < 2 || b.matches('.cp-primary, .sc-primary')) return; e.preventDefault(); e.stopImmediatePropagation(); b.closest('.cp-overlay, .sc-overlay').remove(); }, true);

    // ---- 시작 · 처음부터 · 바꿔 끼우기 ----
    const attach = () => { if (S) S.forget(); if (kind === 'campaign') HemiCampaign.attach(data, startId); else HemiChallenge.attach(data); };
    async function begin(a) { kind = a.kind; data = a.data; startId = a.startId || null; conds = a.conds || {}; if (a.state) { applyStateFromScratch(a.state); simulate(); refreshUI(); } base = JSON.stringify(getAppState()); await restart(a.quiet); return info(); }
    async function restart(quiet) { if (!base) return; const s = JSON.parse(base); if (window.HemiCampaignEvents) HemiCampaignEvents.dismiss(); document.querySelectorAll(WIN).forEach(e => e.remove()); if (C() || H()) { applyStateFromScratch(s); simulate(); refreshUI(); } log = []; seen = null; attach(); if (quiet) { await sleep(0); dismiss(); } if (S) await S.idle(); note('start'); push(true); }
    function apply(a) {
        const old = data; data = a.data; conds = a.conds || conds; if (!(kind === 'campaign' ? C() : H())) return;
        (kind === 'campaign' ? HemiCampaign : HemiChallenge).update(data);
        // 시작 값을 고쳤는데 아직 그 값 그대로면 지금 값도 함께 바꾼다. 지운 값은 치운다
        const v = SM.vars(modId()), a0 = (old && old.variables) || {}, a1 = data.variables || {}; Object.keys(a1).forEach(k => { if (k in a0 && v[k] === a0[k]) v[k] = Number(a1[k]) || 0; }); Object.keys(a0).forEach(k => { if (!(k in a1)) delete v[k]; });
        try { if (typeof currentMainTab !== 'undefined' && currentMainTab === 'campaign') switchSubTab('campaign', currentSubTab.campaign); } catch (e) { /* 화면이 없으면 그만 */ } seen = mark(); push(true); // 고쳐서 달라진 것은 기록하지 않는다
    }

    // ---- 지금 상태 ----
    const strip = c => JSON.parse(JSON.stringify(c), (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && 'chance' in v ? { ...Object.fromEntries(Object.entries(v).filter(([x]) => x !== 'chance')), always: true } : v)); // 확률은 맞은 것으로 본다
    const test = c => { try { return c == null ? true : !!SM.test(strip(c), modId()); } catch (e) { return false; } };
    const near = n => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null);
    // 조건이 견주는 지금 값
    function nowOf(rule) {
        const k = Object.keys(rule || {})[0], v = rule && rule[k]; if (!k) return null; if (k === 'not') return nowOf(v); const snap = S ? S.snapshot() : null, op = v && typeof v === 'object' && OPS.find(o => o in v);
        if (k === 'date_after' || k === 'date_before') return snap && snap.date.text; if (k === 'var') return near(Number(SM.vars(modId())[v.name]) || 0); if (k === 'approval') return snap && snap.approval[v.of || 'cabinet']; if (k === 'economy') return snap && snap.economy[v.indicator]; if (!op) return null;
        // 나머지는 "n 이상인가"를 되물어 값을 좁힌다
        const { [op]: _n, ...rest } = v, ask = n => { try { return !!SM.test({ [k]: { ...rest, gte: n } }, modId()); } catch (e) { return false; } }; let a = -1e7, b = 1e10; if (!ask(a) || ask(b)) return null; for (let i = 0; i < 52 && b - a > .04; i++) { const m = (a + b) / 2; if (ask(m)) a = m; else b = m; } return near(Math.abs(a) > 1000 ? Math.round(a) : a);
    }
    function info() {
        const m = SM.mods.find(x => x.id === modId()), T = SM.state, R = C(), G = H(), snap = S ? S.snapshot() : { date: { text: '' }, parties: [] }; if (!m) return { ready: false };
        return { ready: true, kind, date: snap.date.text, nation: snap.nation, vars: { ...SM.vars(m.id) }, flags: Object.keys(SM.flags(m.id)), parties: snap.parties.map(p => ({ id: p.id, name: p.name, color: p.color, seats: p.seats, support: p.support, ruling: p.ruling })), approval: snap.approval, economy: snap.economy, ruling: snap.ruling_seats,
            events: m.events.map(e => ({ id: e.id, n: (T.fired[m.id] || {})[e.id] || 0, ok: e.trigger_only ? null : test(e.trigger) })), decisions: m.decisions.map(d => ({ id: d.id, taken: (T.taken[m.id] || {})[d.id] != null, block: test(d.visible) ? SM.decisionBlock(m.id, d.id) : L('hidden') })),
            focus: R && R.focus ? { cur: R.focus.cur ? { id: R.focus.cur.id } : null, done: Object.keys(R.focus.done) } : null, ending: R && R.ending ? R.ending.id : null, crises: R ? Object.fromEntries(Object.entries(R.crises || {}).map(([k, x]) => [k, x.status])) : {},
            goals: G ? Object.fromEntries((G.data.goals || []).map(g => [g.id, test(g.condition)])) : null, fails: G ? Object.fromEntries((G.data.failures || []).map(g => [g.id, test(g.condition)])) : null, result: G ? G.status : null, reason: G && G.result ? G.result.reason : '',
            conds: Object.fromEntries(Object.entries(conds).map(([p, l]) => [p, l.map(r => ({ ok: r && typeof r === 'object' && 'chance' in r ? null : test(r), now: nowOf(r) }))])), scripts: S ? S.status() : {}, warn: m.log.slice(-20), win: !!opened(), busy };
    }
    // ---- 기록 — 무엇이 언제 바뀌었나 ----
    const mark = () => { const i = info(); return { vars: i.vars, flags: i.flags, approval: i.approval.cabinet, sup: Object.fromEntries(i.parties.map(p => [p.name, p.support])), seats: Object.fromEntries(i.parties.map(p => [p.name, p.seats])), ev: Object.fromEntries(i.events.map(e => [e.id, e.n])), dc: i.decisions.filter(d => d.taken).map(d => d.id), fd: i.focus ? i.focus.done : [], date: i.date, ending: i.ending, result: i.result }; };
    function note(what, extra) {
        if (auto || !SM.mods.some(x => x.id === modId())) return; const b = mark(), a = seen; seen = b; const ch = []; if (a) {
            Object.keys({ ...a.vars, ...b.vars }).forEach(k => { if (a.vars[k] !== b.vars[k]) ch.push({ t: 'var', k, a: near(a.vars[k] || 0), b: near(b.vars[k] || 0) }); }); b.flags.filter(f => !a.flags.includes(f)).forEach(k => ch.push({ t: 'flag', k })); a.flags.filter(f => !b.flags.includes(f)).forEach(k => ch.push({ t: 'unflag', k }));
            if (near(a.approval) !== near(b.approval)) ch.push({ t: 'approval', a: near(a.approval), b: near(b.approval) }); Object.keys(b.sup).forEach(k => { if (Math.abs((a.sup[k] || 0) - b.sup[k]) >= .5) ch.push({ t: 'support', k, a: near(a.sup[k] || 0), b: near(b.sup[k]) }); }); Object.keys(b.seats).forEach(k => { if ((a.seats[k] || 0) !== b.seats[k]) ch.push({ t: 'seats', k, a: a.seats[k] || 0, b: b.seats[k] }); });
            Object.keys(b.ev).forEach(k => { if (b.ev[k] > (a.ev[k] || 0)) ch.unshift({ t: 'event', k }); }); b.dc.filter(k => !a.dc.includes(k)).forEach(k => ch.unshift({ t: 'decision', k })); b.fd.filter(k => !a.fd.includes(k)).forEach(k => ch.unshift({ t: 'focus', k })); if (b.ending && b.ending !== a.ending) ch.push({ t: 'ending', k: b.ending }); if (b.result && b.result !== a.result && b.result !== 'playing') ch.push({ t: b.result });
        }
        if (!ch.length && what !== 'start' && !extra) return; log.unshift({ at: b.date, what, ch: ch.slice(0, 14), ...(extra || {}) }); if (log.length > 120) log.length = 120;
    }
    function push(force) { if (auto || !data) return; const s = info(); s.log = log.slice(0, 60); const t = JSON.stringify(s); if (!force && t === sent) return; sent = t; up({ push: 'state', state: s }); }
    window.addEventListener('hemi-script-effects-applied', () => setTimeout(() => { if (data) { note('do'); push(); } }, 0));
    window.addEventListener('hemi-script-ran', e => { const d = e.detail; if (d.effects.length || d.logs.length || !d.ok) { note('script', { name: d.name, hook: d.hook, logs: d.logs.slice(0, 5), error: d.error, line: d.line }); push(); } }); window.addEventListener('hemi-scripts-changed', () => push());
    setInterval(() => { if (data && !busy && !auto) { note('do'); push(); } }, 700);

    // ---- 시간 넘기기 ----
    // 하루(시나리오) 또는 한 번(챌린지) — 넘어갔으면 true
    async function tick(unit, quick) {
        const R = C(); if (R && R.clock) { const m = R.clock.mode; if (m !== 'turn') R.clock.mode = 'turn'; if (quick) R.clock.day += quick - 1; const ok = HemiCampaign.nextTurn(); const n = C(); if (n && n.clock && m !== 'turn') { n.clock.mode = m; n.clock.paused = true; } return ok; }
        const a = P.nowKey(); advanceNationDate(1, unit); return P.nowKey() !== a;
    }
    async function step(a) {
        if (busy) return; busy = true; stop = false; const camp = !!(C() && C().clock), n = camp ? { day: 1, month: 30, year: 365 }[a.unit] : a.unit === 'year' ? 12 : 1; let why = '';
        for (let i = 0; i < n && !stop; i++) { if (opened()) { why = 'window'; break; } if (!await tick(a.unit === 'day' ? 'day' : 'month')) { why = opened() ? 'window' : 'blocked'; break; } if (!camp || i % 5 === 4) await sleep(0); if (S) await S.idle(); if (!camp) await sleep(15); if (C() && C().ending) break; }
        busy = false; note('time'); push(true); return { why };
    }
    // 자동 시험 — 아무 선택이나 하며 끝까지. 원래 진행은 끝난 뒤 되돌린다
    async function trial(a) {
        if (busy) return null; busy = auto = true; stop = false; const keep = JSON.stringify(getAppState()), lang = window.showCustomAlert, runs = [], errs = new Set(), t0 = performance.now(); window.showCustomAlert = () => {}; if (S) S.forget();
        try {
            for (let r = 0; r < a.runs && !stop; r++) {
                applyStateFromScratch(JSON.parse(base)); simulate(); refreshUI(); attach(); await sleep(0); dismiss(); if (S) await S.idle(); const first = {}, x = { events: {}, end: null, at: '', dec: 0 }, camp = !!(C() && C().clock), total = camp ? a.months * 6 : a.months;
                for (let i = 0; i < total && !stop; i++) {
                    for (let g = 0; g < 40 && (opened() || SM.state.queue.length); g++) { dismiss(); await sleep(SM.state.queue.length ? 25 : 0); }
                    if (Math.random() < (camp ? .05 : .2)) { const l = SM.decisions(modId()).filter(d => !d.block); if (l.length) { SM.take(modId(), l[Math.floor(Math.random() * l.length)].id); x.dec++; } }
                    if (C() && C().focus && !C().focus.cur) for (const f of (data.focus || []).slice().sort(() => Math.random() - .5)) { HemiCampaign.startFocus(f.id); if (C().focus.cur) break; }
                    await tick('month', 5); if (S) await S.idle(); await sleep(0); Object.entries(SM.state.fired[modId()] || {}).forEach(([k, n]) => { if (n && !first[k]) first[k] = P.nowKey(); }); if (i % 6 === 0) up({ push: 'trial', at: (r + i / total) / a.runs });
                    const end = C() ? C().ending && C().ending.id : H() && H().status !== 'playing' ? H().status : null; if (end) { x.end = end; x.at = P.strOf(P.nowKey()); x.why = H() && H().result ? H().result.reason : ''; break; }
                }
                x.events = Object.fromEntries(Object.entries(first).map(([k, v]) => [k, P.strOf(v)])); runs.push(x); const m = SM.mods.find(z => z.id === modId()); if (m) m.log.forEach(z => errs.add(z));
            }
        } finally { await sleep(450); document.querySelectorAll(WIN).forEach(e => e.remove()); applyStateFromScratch(JSON.parse(keep)); simulate(); refreshUI(); window.showCustomAlert = lang; await sleep(0); auto = busy = false; seen = null; push(true); }
        return { runs, errors: [...errs], ms: Math.round(performance.now() - t0), stopped: stop, all: (SM.mods.find(z => z.id === modId()) || { events: [] }).events.map(e => e.id) };
    }

    const OP = {
        begin, restart: a => restart(a && a.quiet), apply, step, trial, info,
        stop() { stop = true; }, conds(a) { conds = a; push(true); }, intro() { (kind === 'campaign' ? HemiCampaign.showIntro : HemiChallenge.showBrief)(); },
        fire(id) { SM.fire(modId(), id); }, take(id) { const why = SM.decisionBlock(modId(), id); if (!why) SM.take(modId(), id); return why; },
        focus(id) { const f = (data.focus || []).find(x => x.id === id), R = C(); if (!f || !R || R.focus.done[id]) return; R.focus.cur = { id, started: HemiCampaign.nowDay() - 1e6, days: 0 }; HemiCampaign.tick(); },
        setvar(a) { SM.run([{ set_var: { name: a.name, value: Number(a.value) || 0 } }], modId()); }, flag(a) { SM.run([a.on ? { set_flag: a.name } : { clear_flag: a.name }], modId()); }, run(list) { SM.run(list, modId()); }, event(ev) { if (window.HemiCampaignEvents) HemiCampaignEvents.show({ presentation: 'narrative', ...ev }, { preview: true, fill: t => SM.fill(t, modId()) }); },
    };
    window.addEventListener('message', async e => {
        if (e.source !== window.parent || !e.data || e.data.hemiLive !== 1 || !OP[e.data.op]) return; const { id, op, a } = e.data;
        try { const r = await OP[op](a); up({ re: id, ok: true, r }); } catch (x) { console.error(x); up({ re: id, ok: false, error: x.message }); }
    });
    window.HemiLive = { info };
})();
