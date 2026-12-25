// ===== 시나리오 · 챌린지의 스크립트 (1.7.9 미리보기) =====
// 시나리오 · 챌린지의 scripts 칸 — [{ id, name, lang: 'js' | 'lua' | 'python', code, off }] — 에 든 코드를 격리된 곳(js/preview/sandbox.js)에서 돌린다.
//   날짜 · 선거 · 사건 · 결정 · 방향성마다 정해진 이름의 함수(on_month 같은)를 부르고, 돌아온 효과 목록을 게임의 시나리오 효과로 적용한다.
//   코드가 할 수 있는 일은 JSON으로 적는 효과와 똑같다. 오래 남길 값은 game.set_var로 적어야 세이브에 남는다 (코드 안 변수는 세이브를 다시 열면 처음 값).
/* global i18n, getAppState, elecApplyToParliament */
(function () {
    'use strict';
    const P = window.HemiKit, X = window.HemiSandbox, SM = window.HemiScriptMods; if (!P || !X || !SM) return;
    const L = (k, v) => i18n('pv.script.' + k, v), safe = v => String(v || 'untitled').replace(/[^a-z0-9_.-]/gi, '_').slice(0, 50), APPR = ['cabinet', 'president', 'pm', 'chair'], ECON = ['growth', 'infl', 'unemp', 'rate', 'yield', 'debt', 'balance', 'mood', 'conf', 'cur'];
    let st = {}, run = new Map(), chain = Promise.resolve(), last = null, waiting = 0; // st: 세이브에 남는 것 { started: { 스크립트 id: true } }
    const work = () => { const c = window.HemiCampaign && HemiCampaign.state, h = window.HemiChallenge && HemiChallenge.state; return c && c.data ? { id: 'campaign.' + safe(c.data.id), data: c.data } : h && h.data ? { id: 'challenge.' + safe(h.data.id), data: h.data } : null; };
    const list = () => { const w = work(); return w && Array.isArray(w.data.scripts) ? w.data.scripts.filter(s => s && s.id && !s.off && X.LANGS[s.lang]) : []; };
    const tell = () => window.dispatchEvent(new Event('hemi-scripts-changed'));

    function now() { const w = work(), c = w && window.HemiCampaign && HemiCampaign.scriptDate && HemiCampaign.scriptDate(w.id), t = c || P.today(); return t ? { y: t.y, m: t.m, d: t.d, key: t.key } : null; }
    const pad = n => String(n).padStart(2, '0');
    function snapshot() {
        const w = work(), t = now() || { y: 0, m: 1, d: 1 }, e = P.econ() || {}, ps = P.realParties().filter(p => p.status !== 'dissolved'), total = P.totalSeats ? P.totalSeats('house') : 0, copy = o => JSON.parse(JSON.stringify(o));
        const rows = ps.map(p => ({ id: p.id, name: p.name, short: p.abbr || '', seats: P.seatsOf(p, 'house'), support: Math.round(P.probOf(p, 'house') * 100) / 100, ruling: P.isGov(p), color: p.color })), all = total || rows.reduce((n, p) => n + p.seats, 0) || 1;
        rows.forEach(p => { p.share = Math.round(p.seats / all * 1000) / 10; });
        return { date: { y: t.y, m: t.m, d: t.d, text: `${t.y}-${pad(t.m)}-${pad(t.d)}` }, nation: (document.getElementById('nationNameInput') || {}).value || '', vars: copy(SM.vars(w.id)), flags: copy(SM.flags(w.id)), parties: rows,
            approval: Object.fromEntries(APPR.map(k => [k, window.HemiNews ? HemiNews.approval(k) : null]).filter(x => x[1] != null).map(([k, v]) => [k, Math.round(v * 10) / 10])), economy: Object.fromEntries(ECON.filter(k => Number.isFinite(Number(e[k]))).map(k => [k, Math.round(Number(e[k]) * 100) / 100])),
            ruling_seats: Math.round(rows.filter(p => p.ruling).reduce((n, p) => n + p.seats, 0) / all * 1000) / 10 };
    }

    // ---- 준비 — 코드가 바뀐 스크립트만 새로 읽는다 ----
    const words = r => (r.timeout ? L('timeout') : r.stopped ? L('stopped') : r.error || '');
    function note(s, r) {
        const t = run.get(s.id); if (!t) return; (r.logs || []).forEach(x => t.log.push(x)); if (t.log.length > 60) t.log.splice(0, t.log.length - 60);
        if (r.ok) return; t.error = words(r); t.line = r.line || 0; t.dead = !!(r.timeout || r.stopped);
        const text = L('failed', { name: s.name || s.id, line: r.line ? L('line', { n: r.line }) + ' ' : '', why: t.error }), m = work() && SM.mods.find(x => x.id === work().id); if (m && !m.log.includes(text)) m.log.push(text);
        if (t.told !== text && !window.HemiLive) { t.told = text; P.toast(text); }
    }
    async function boot(s) {
        const t = { sig: s.lang + '\n' + s.code, state: 'loading', hooks: [], log: [], error: '', line: 0 }; run.set(s.id, t); tell();
        const r = await X.boot(s.id, s.lang, s.code).catch(e => ({ ok: false, error: e.message, logs: [] })); if (run.get(s.id) !== t) return;
        t.state = r.ok ? 'ready' : 'error'; t.hooks = r.hooks || []; note(s, r); tell();
        if (r.ok && !(st.started || {})[s.id]) { (st.started = st.started || {})[s.id] = true; await call(s, 'on_start', []); }
    }
    function sync() {
        const l = list(), ids = new Set(l.map(s => s.id)); [...run.keys()].filter(id => !ids.has(id)).forEach(id => { run.delete(id); X.stop(id); }); if (!l.length) { last = now(); return chain; }
        if (!last) last = now(); l.forEach(s => { const t = run.get(s.id); if (!t || t.sig !== s.lang + '\n' + s.code) add(() => { const c = run.get(s.id); return c && c.sig === s.lang + '\n' + s.code ? null : boot(s); }); }); return chain;
    }
    const add = f => { waiting++; chain = chain.then(f).catch(e => console.error(e)).then(() => { waiting--; }); return chain; };

    // ---- 부르기 — 차례대로 하나씩. 돌아온 효과는 시나리오 효과로 ----
    async function call(s, hook, args) {
        const t = run.get(s.id), w = work(); if (!t || t.state !== 'ready' || t.dead || !t.hooks.includes(hook) || !w) return;
        const r = await X.call(s.id, hook, args, snapshot()); if (run.get(s.id) !== t) return; const n = work(); if (!n || n.id !== w.id) return; // 부르는 사이 다른 세이브를 열었으면 버린다
        if (r.ok) { t.error = ''; t.line = 0; } note(s, r); const l = Array.isArray(r.effects) ? r.effects.filter(e => e && typeof e === 'object' && !Array.isArray(e)).slice(0, 500) : [];
        if (l.length) { const ev = l.filter(e => 'fire_event' in e); if (ev.length < l.length) SM.run(l.filter(e => !('fire_event' in e)), w.id); ev.forEach(e => SM.fire(w.id, String((e.fire_event && e.fire_event.id) || e.fire_event))); } window.dispatchEvent(new CustomEvent('hemi-script-ran', { detail: { id: s.id, name: s.name || s.id, hook, ok: r.ok, effects: l, logs: r.logs || [], error: r.ok ? '' : words(r), line: r.line || 0 } }));
    }
    const fire = (hook, ...args) => { if (list().length) add(async () => { for (const s of list()) await call(s, hook, args); }); };

    // ---- 언제 부르나 ----
    let was = { taken: {}, done: {} };
    const marks = () => { const w = work(), c = window.HemiCampaign && HemiCampaign.state; return { taken: { ...(w ? SM.state.taken[w.id] : {}) }, done: { ...(c && c.focus ? c.focus.done : {}) } }; };
    function look() {
        const t = now(); if (!work() || !list().length) { last = t; was = marks(); return; }
        const m = marks(); Object.keys(m.taken).filter(k => was.taken[k] !== m.taken[k]).forEach(k => fire('on_decision', k)); Object.keys(m.done).filter(k => !(k in was.done)).forEach(k => fire('on_focus', k)); was = m;
        if (!t || !last || t.key === last.key) { last = last || t; return; } const a = last; last = t; if (t.key < a.key) return;
        const days = Math.max(1, Math.round(HemiCalendar.dayOfKey(t.key) - HemiCalendar.dayOfKey(a.key))), months = (t.y - a.y) * HemiCalendar.months() + t.m - a.m;
        fire('on_day', days); for (let i = 0; i < Math.min(months, 24); i++) fire('on_month'); for (let i = 0; i < Math.min(t.y - a.y, 10); i++) fire('on_year');
    }
    const later = () => setTimeout(look, 0);
    P.wrap('advanceNationDate', function (o, a) { const r = o.apply(this, a); later(); return r; }); window.addEventListener('hemi-campaign-ticked', later); window.addEventListener('hemi-script-effects-applied', later);
    P.wrap('elecApplyToParliament', function (o, a) { const r = o.apply(this, a); setTimeout(() => fire('on_election'), 20); return r; });
    const E = window.HemiCampaignEvents, show = E.show; E.show = (ev, o = {}) => show(ev, o.preview || !o.onChoose ? o : { ...o, onChoose: i => { o.onChoose(i); fire('on_event', String(ev.id || ''), i + 1); } });

    // ---- 세이브 ----
    const get = window.getAppState; window.getAppState = function () { const s = get.apply(this, arguments); if (s && typeof s === 'object' && st.started && list().length) s.pvScripts = JSON.parse(JSON.stringify(st)); return s; };
    const set = window.setAppState; window.setAppState = function (s) { [...run.keys()].forEach(id => X.stop(id)); run.clear(); last = null; const r = set.apply(this, arguments); st = s && s.pvScripts && typeof s.pvScripts === 'object' ? JSON.parse(JSON.stringify(s.pvScripts)) : {}; was = marks(); last = now(); sync(); return r; };
    window.addEventListener('hemi-campaign-changed', () => { was = marks(); sync(); });
    const H = window.HemiChallenge; if (H) ['attach', 'update'].forEach(k => { const f = H[k]; H[k] = function () { const r = f.apply(this, arguments); sync(); return r; }; });
    // 챌린지는 main.html의 부팅 도중 스스로 붙는다 — 화면이 준비되면 한 번 더 본다
    window.addEventListener('load', () => { let n = 0; const t = setInterval(() => { if (list().length) sync(); if (++n > 20) clearInterval(t); }, 500); });

    window.HemiScripts = { list, sync, fire, snapshot, get busy() { return waiting > 0; }, idle: () => chain, forget() { st = {}; [...run.keys()].forEach(id => X.stop(id)); run.clear(); last = now(); }, status: () => Object.fromEntries([...run].map(([id, t]) => [id, { state: t.dead ? 'stopped' : t.state, hooks: t.hooks, error: t.error, line: t.line, log: t.log.slice(-20) }])) };
})();
