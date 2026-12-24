// ===== 달력 설정 창 (날짜 · 회기 설정 › 달력 설정) =====
// 실제 달력을 그대로 쓰거나, 달 수 · 달마다의 이름과 날 수 · 윤년 · 하루의 시간 · 한 시간의 분 · 한 주의 날 수를 직접 정한다.
// 계산은 js/calendar.js, 세이브에는 config.nationCalendar로 남는다 (실제 달력이면 null).
/* global clampNationDate, updateDispInfoBar, refreshUI, showKbdToast, showCustomAlert */
(function () {
    'use strict';
    const C = window.HemiCalendar, L = (k, v) => i18n('sim.calendar.' + k, v);
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const same = (n, days) => Array.from({ length: n }, () => ({ name: '', days }));
    const earth = () => [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(days => ({ name: '', days }));
    const TEMPLATES = {
        earth: () => ({ months: earth(), leap: { every: 4, month: 2, days: 1 }, hours: 24, minutes: 60, week: 7 }),
        even: () => ({ months: same(12, 30), leap: null, hours: 24, minutes: 60, week: 6 }),
        moon: () => ({ months: same(13, 28), leap: null, hours: 24, minutes: 60, week: 7 }),
        ten: () => ({ months: same(10, 36), leap: null, hours: 10, minutes: 100, week: 9 }),
    };
    let ov = null, draft = null, custom = false, back = null;

    const num = (v, d, a, b) => { const n = Math.round(Number(v)); return v !== '' && Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
    const monthLabel = i => (draft.months[i].name || i18n('sim.calendar.monthNo', { n: i + 1 }));
    const inp = (key, value, min, max) => `<input type="number" data-k="${key}" value="${value}" min="${min}" max="${max}">`;

    function close() { if (!ov) return; ov.remove(); ov = null; document.removeEventListener('keydown', onKey, true); if (back && back.isConnected) back.focus({ preventScroll: true }); }
    function onKey(e) {
        if (!ov || document.querySelector('.hemi-pop')) return; // 고르기 목록이 떠 있으면 그쪽이 먼저
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
        if (e.key !== 'Tab') return;
        const f = [...ov.querySelectorAll('button, input, select')].filter(x => !x.disabled && x.getClientRects().length), i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
    function open() {
        if (ov) return;
        if (window.HemiCampaign?.state) { showCustomAlert(L('campaign')); return; } // 시나리오의 기간 · 임무는 그 시나리오의 달력으로 센다
        back = document.activeElement; custom = C.custom; draft = C.get() || TEMPLATES.earth();
        ov = document.createElement('div'); ov.className = 'hemi-dialog-overlay cal-overlay';
        ov.innerHTML = `<div class="hemi-dialog cal-win" role="dialog" aria-modal="true" aria-label="${esc(L('open'))}">
            <div class="hemi-dialog-title">${esc(L('open'))}</div>
            <div class="nw-seg cal-kind"><button type="button" data-kind="real">${esc(L('real'))}</button><button type="button" data-kind="custom">${esc(L('custom'))}</button></div>
            <div class="cal-body"></div>
            <div class="cal-sum" aria-live="polite"></div>
            <div class="hemi-dialog-actions"><button type="button" class="hemi-dialog-btn cancel" data-act="cancel">${esc(L('cancel'))}</button><button type="button" class="hemi-dialog-btn" data-act="apply">${esc(L('apply'))}</button></div></div>`;
        document.body.appendChild(ov);
        ov.addEventListener('click', onClick); ov.addEventListener('change', onChange); ov.addEventListener('input', onInput);
        document.addEventListener('keydown', onKey, true);
        draw(); ov.querySelector('.cal-kind .on').focus({ preventScroll: true });
    }
    function draw() {
        ov.querySelectorAll('[data-kind]').forEach(b => { const on = (b.dataset.kind === 'custom') === custom; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
        const body = ov.querySelector('.cal-body'), at = body.scrollTop, M = C.MAX, lp = draft.leap;
        body.innerHTML = !custom ? `<p class="cal-note">${esc(L('realNote'))}</p>` : `
            <div class="cal-row"><span class="cal-label">${esc(L('template'))}</span><select data-k="template"><option value="">${esc(L('templatePick'))}</option>${Object.keys(TEMPLATES).map(k => `<option value="${k}">${esc(L('t_' + k))}</option>`).join('')}</select></div>
            <div class="cal-row"><span class="cal-label">${esc(L('months'))}</span>${inp('count', draft.months.length, 1, M.months)}<span class="cal-label cal-gap">${esc(L('all'))}</span>${inp('all', Math.max(...draft.months.map(x => x.days)), 1, M.days)}<button type="button" class="add-btn cal-small" data-act="all">${esc(L('allDo'))}</button></div>
            <div class="cal-months">${draft.months.map((x, i) => `<div class="cal-month"><b>${i + 1}</b><input type="text" data-k="name" data-i="${i}" maxlength="20" value="${esc(x.name)}" placeholder="${esc(i18n('sim.calendar.monthNo', { n: i + 1 }))}" aria-label="${esc(L('nameOf', { n: i + 1 }))}"><input type="number" data-k="days" data-i="${i}" value="${x.days}" min="1" max="${M.days}" aria-label="${esc(L('daysOf', { n: i + 1 }))}"><span>${esc(L('day'))}</span></div>`).join('')}</div>
            <div class="cal-row"><label class="cal-check"><input type="checkbox" data-k="leap" ${lp ? 'checked' : ''}> ${esc(L('leap'))}</label>${lp ? `${inp('every', lp.every, 1, M.every)}<span>${esc(L('every'))}</span><select data-k="leapMonth">${draft.months.map((x, i) => `<option value="${i + 1}" ${lp.month === i + 1 ? 'selected' : ''}>${esc(monthLabel(i))}</option>`).join('')}</select>${inp('leapDays', lp.days, 1, M.days)}<span>${esc(L('leapDays'))}</span>` : ''}</div>
            <div class="cal-row cal-units"><span class="cal-label">${esc(L('hours'))}</span>${inp('hours', draft.hours, 1, M.hours)}<span class="cal-label cal-gap">${esc(L('minutes'))}</span>${inp('minutes', draft.minutes, 1, M.minutes)}<span class="cal-label cal-gap">${esc(L('week'))}</span>${inp('week', draft.week, 1, M.week)}</div>`;
        body.scrollTop = at; summary();
    }
    // 이 달력으로 바꾸면 한 해가 며칠이고 지금 날짜가 어떻게 되는지
    function summary() {
        const cfg = C.normalize(custom ? draft : null), days = cfg ? cfg.months.reduce((n, x) => n + x.days, 0) : 365, val = id => document.getElementById(id)?.value;
        const list = [cfg && !cfg.leap ? L('sumYear', { days }) : L('sumYearLeap', { days, leap: days + (cfg ? cfg.leap.days : 1) }), L('sumDay', { h: cfg ? cfg.hours : 24, m: ((cfg ? cfg.hours * cfg.minutes : 1440)).toLocaleString() })];
        const y = parseInt(val('nationDateYear'), 10), m = parseInt(val('nationDateMonth'), 10), d = parseInt(val('nationDateDay'), 10);
        if (y && m && d) {
            const keep = C.get(); C.set(cfg);
            try { const p = C.clamp({ y, m, d }); list.push(L(p.m === m && p.d === d ? 'sumNow' : 'sumMove', { date: C.named(p.y, p.m, p.d) || i18n('sim.auto.3', { era: '', y: p.y, m: p.m, v: p.d }) })); } finally { C.set(keep); }
        }
        ov.querySelector('.cal-sum').textContent = list.join(' · ');
    }
    function resize(n) { while (draft.months.length < n) draft.months.push({ name: '', days: draft.months[draft.months.length - 1].days }); draft.months.length = n; if (draft.leap) draft.leap.month = Math.min(n, draft.leap.month); }
    // 칸 하나의 값을 초안에. 틀린 값은 범위 안으로
    function take(el) {
        const k = el.dataset.k, i = Number(el.dataset.i), M = C.MAX, n = (d, max) => num(el.value, d, 1, max);
        if (k === 'name') draft.months[i].name = el.value.trim();
        else if (k === 'days') draft.months[i].days = n(draft.months[i].days, M.days);
        else if (k === 'every') draft.leap.every = n(draft.leap.every, M.every);
        else if (k === 'leapDays') draft.leap.days = n(draft.leap.days, M.days);
        else if (k === 'hours' || k === 'minutes' || k === 'week') draft[k] = n(draft[k], M[k]);
    }
    function onInput(e) { const k = e.target.dataset.k; if (k && e.target.value !== '' && !['count', 'all', 'template', 'leap', 'leapMonth'].includes(k)) { take(e.target); summary(); } }
    function onChange(e) {
        const el = e.target, k = el.dataset.k; if (!k || k === 'all') return;
        if (k === 'template') { if (!TEMPLATES[el.value]) return; draft = TEMPLATES[el.value](); }
        else if (k === 'count') resize(num(el.value, draft.months.length, 1, C.MAX.months));
        else if (k === 'leap') draft.leap = el.checked ? { every: 4, month: Math.min(2, draft.months.length), days: 1 } : null;
        else if (k === 'leapMonth') draft.leap.month = Number(el.value);
        else { take(el); const v = k === 'name' ? draft.months[el.dataset.i].name : k === 'days' ? draft.months[el.dataset.i].days : k === 'every' ? draft.leap.every : k === 'leapDays' ? draft.leap.days : draft[k]; el.value = v; if (k === 'name' && draft.leap) { const o = ov.querySelector(`[data-k="leapMonth"] option[value="${+el.dataset.i + 1}"]`); if (o) o.textContent = monthLabel(+el.dataset.i); } summary(); return; }
        draw(); const next = ov.querySelector(`[data-k="${k}"]`); if (next) next.focus({ preventScroll: true });
    }
    function onClick(e) {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.kind) { custom = b.dataset.kind === 'custom'; draw(); }
        else if (b.dataset.act === 'all') { const v = num(ov.querySelector('[data-k="all"]').value, 30, 1, C.MAX.days); draft.months.forEach(x => { x.days = v; }); draw(); }
        else if (b.dataset.act === 'cancel') close();
        else if (b.dataset.act === 'apply') { const cfg = custom ? draft : null; close(); apply(cfg); }
    }
    function apply(cfg) {
        const el = k => document.getElementById('nationDate' + k), y = parseInt(el('Year').value, 10), m = parseInt(el('Month').value, 10), d = parseInt(el('Day').value, 10);
        C.set(cfg);
        // 날짜 칸을 먼저 새 달력에 맞춘 뒤 알린다 — 실시간 시계(js/world-time.js)가 이 칸에서 날 번호를 다시 센다
        if (y && m && d) { const p = C.clamp({ y, m, d }); el('Month').value = p.m; el('Day').value = p.d; }
        window.dispatchEvent(new Event('hemi-calendar-changed'));
        clampNationDate(); updateDispInfoBar();
        try { refreshUI(); } catch (e) { /* 화면 준비 전 */ }
        showKbdToast(L(C.custom ? 'applied' : 'appliedReal'));
    }

    const css = document.createElement('style');
    css.textContent = `
.cal-overlay { z-index: 100000; }
.hemi-dialog.cal-win { width: 680px; display: flex; flex-direction: column; max-height: calc(100vh - 32px); box-sizing: border-box; }
.cal-kind { align-self: flex-start; margin-bottom: 12px; }
.cal-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; font-size: .9rem; }
.cal-note { margin: 0; line-height: 1.6; word-break: keep-all; }
.cal-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 0 0 12px; }
.cal-row input[type="number"], .cal-month input[type="number"] { width: 64px; margin: 0; box-sizing: border-box; text-align: center; }
.cal-row select { width: auto; min-width: 120px; max-width: 100%; margin: 0; }
.cal-label { opacity: .8; } .cal-gap { margin-left: 10px; }
.cal-check { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; margin: 0; }
.cal-small.add-btn { width: auto; margin: 0; padding: 5px 12px; }
.cal-months { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 6px 14px; margin: 0 0 14px; }
.cal-month { display: grid; grid-template-columns: 22px minmax(0, 1fr) 52px auto; align-items: center; gap: 6px; }
.cal-month b { text-align: right; font-weight: 400; opacity: .6; font-variant-numeric: tabular-nums; }
.cal-month input { width: 100% !important; min-width: 0; padding-left: 6px !important; padding-right: 6px !important; margin: 0; box-sizing: border-box; }
.cal-sum { flex: 0 0 auto; margin-top: 12px; font-size: .85rem; line-height: 1.5; opacity: .85; word-break: keep-all; }
.cal-win .hemi-dialog-actions { margin-top: 14px; }
@media (max-width: 560px) { .cal-gap { margin-left: 0; } }`;
    document.head.appendChild(css);

    window.HemiCalendarPanel = { open, close, apply };
})();
