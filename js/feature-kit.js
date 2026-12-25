// ===== 새 기능 공용 도구 (1.7.4부터) =====
// 본 게임의 js/civil.js(시민사회)와, 다음 업데이트 미리보기(js/preview/ — 개발자 모드에서만 열리는 teaserNN.html)가 함께 쓴다.
// HemiKit.module({ … })이 하위 탭 · 세이브 칸(pv<이름>) · 화면 다시 그리기 · 칸 입력 · 날짜 진행 · 법안 결과를 맡고, 각 파일은 규칙과 화면 글만 적는다.
//   칸: data-set="d/경로"(세이브) · "u/경로"(보는 중인 화면) — 목록은 번호 또는 #id로 짚는다 (d/orgs/#o1/name)
//   버튼: data-a="동작" data-v="값" — def.on[동작](값, 요소) · 화면(views)은 사이드바의 하위 항목이 된다
/* global parties, coalitions, bills, elecStore, districtGrid, districtPopulation, districtNames, districtRegionMap, regions, districtTendencyFor, renderDistrictSvgInto, seatKeyFor, getBillOverallStatus,
   IND_IDEOLOGY_ID, renderBillList, syncBillSelect, currentSubTab, currentMainTab, switchSubTab, switchMainTab, elecSwitchSub, switchDispTab, showCustomAlert, showCustomConfirm, showKbdToast,
   noteStateTouched, refreshUI, simulate, i18n */
(function () {
    'use strict';
    const NW = window.HemiNews;
    if (!NW || !NW.util) return;
    const { esc, el, r1, clamp, today, keyOf, strOf, labelOf, dayNum, realParties, partyById, isGov, probOf, chambers, chName } = NW.util;
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    const arr = v => (Array.isArray(v) ? v : []), obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    const num = (v, d = 0, a = -1e15, b = 1e15) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? clamp(n, a, b) : d; };
    const same = (a, b) => a != null && b != null && String(a) === String(b);
    const sum = a => a.reduce((s, x) => s + (Number(x) || 0), 0);
    const copy = o => JSON.parse(JSON.stringify(o));
    const C = (k, v) => i18n('sim.kit.' + k, v);
    const CE = (k, v) => esc(C(k, v));
    const toast = t => { if (typeof showKbdToast === 'function') showKbdToast(t); };
    let seq = 0;
    const newId = p => `${p}_${Date.now().toString(36)}${(++seq).toString(36)}${Math.random().toString(36).slice(2, 4)}`;
    const fmt = n => Math.round(Number(n) || 0).toLocaleString();
    const signed = (n, d = 1) => { const v = Number(n) || 0; return (v > 0 ? '+' : '') + v.toFixed(d); };

    // ---- 날짜 ----
    const nowKey = () => { const t = today(); return t ? t.key : null; };
    // 게임 날짜가 없으면 오늘 날짜로 정할지 묻고 이어서 한다
    const askDate = then => showCustomConfirm(C('dateAsk'), () => { const d = new Date(); [['nationDateEra', ''], ['nationDateYear', d.getFullYear()], ['nationDateMonth', d.getMonth() + 1], ['nationDateDay', d.getDate()]].forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.value = v; }); updateDispInfoBar(); then(); }); // eslint-disable-line no-undef
    const dateText = k => (k ? labelOf(k) : C('noDate'));
    const keyAdd = (key, days) => HemiCalendar.addDays(key, days);
    const monthIdx = k => HemiCalendar.monthIndex(Math.floor(k / 10000), Math.floor(k / 100) % 100) + 1;
    const between = (a, b) => (a && b ? dayNum(b) - dayNum(a) : 0);

    // ---- 나라 상태 ----
    const seatsOf = (p, ch) => (ch ? Number(p[seatKeyFor(ch)]) || 0 : sum(chambers().map(c => p[seatKeyFor(c)])));
    const totalSeats = ch => sum(realParties().map(p => seatsOf(p, ch)));
    const shareOf = (p, ch = 'house') => (totalSeats(ch) ? seatsOf(p, ch) / totalSeats(ch) * 100 : 0);
    const rulers = () => realParties().filter(isGov);
    const appr = k => { const v = NW.approval(k || 'cabinet'); return v == null ? 50 : v; };
    // via — 이 변화가 어느 연동인지 (js/play-prefs.js). 설정에서 끈 연동이면 바꾸지 않는다
    const passes = via => !via || HemiPlay.on(via);
    // 국정 지지율(대통령 · 총리 · 내각 가운데 지금 있는 자리)에 함께 더한다
    const addAppr = (v, via) => { if (v && passes(via)) NW.targets().forEach(t => NW.addApproval(t.key, r1(v))); };
    // 국정 지지율을 오래 깎는 일(시위 등) — 40%보다 낮을수록 덜 깎여 굳은 지지층(8%)은 남는다. v는 음수. 움직인 자리가 하나도 없으면 false (모아 두었다가 다시)
    function wearAppr(v) {
        const cut = k => { let a = appr(k); const was = a; for (let left = -v; left > 0; left--) a -= Math.min(1, left) * clamp((a - 8) / 32, 0, 1); return r1(a - was); };
        const l = NW.targets().map(t => [t.key, cut(t.key)]).filter(([, d]) => d); l.forEach(([k, d]) => NW.addApproval(k, d)); return l.length > 0;
    }
    // 정당 지지율 — 모든 원에 같은 만큼
    function addProb(pid, v, via) {
        const p = partyById(pid); if (!p || !v || !passes(via)) return;
        chambers().forEach(ch => { const st = elecStore[ch] || (elecStore[ch] = {}), c = st[p.id] || (st[p.id] = { prob: 0, err: 0 }); c.prob = r1(clamp((Number(c.prob) || 0) + v)); });
    }
    const econ = () => { const e = window.HemiEconomy; try { if (e) e.ensureInit(); } catch (x) { return null; } return e && e.state && e.state.nat ? e.state.nat : null; };
    const addEcon = (k, v, via) => { const n = passes(via) ? econ() : null; if (n && Number.isFinite(n[k])) n[k] = Math.round((n[k] + v) * 100) / 100; };
    const martial = () => { try { return !!emergencyPowers.martialLaw.active; } catch (e) { return false; } }; // eslint-disable-line no-undef
    const regime = () => { try { const r = window.HemiFraudRegime.regime(); return r === 'normal' ? '' : r || ''; } catch (e) { return ''; } };
    const lead = f => { const l = realParties().slice().sort((a, b) => f(b) - f(a)); return l[0] || null; };

    // ---- 지역 ----
    const out = k => (typeof window.isDistrictUnrecovered === 'function' && window.isDistrictUnrecovered(k)) || (typeof window.isDistrictVassal === 'function' && window.isDistrictVassal(k));
    const keysOf = (ch = 'house') => Object.keys(districtGrid[ch] || {}).filter(k => !out(k));
    const popOf = k => Number(districtPopulation.house?.[k]) || Number(districtPopulation.senate?.[k]) || 100000;
    const nameOf = k => districtNames.house?.[k] || districtNames.senate?.[k] || k;
    // 권역 — 권역을 만들지 않은 나라는 지역구 하나하나, 지도도 없으면 전국 하나
    function areas(ch = 'house') {
        const keys = keysOf(ch), rs = (regions[ch] || []).map(r => ({ id: String(r.id), name: r.name, color: r.color, unit: 'region', keys: keys.filter(k => districtRegionMap[ch]?.[k] === r.id) })).filter(r => r.keys.length);
        if (rs.length) return rs;
        return keys.length ? keys.map(k => ({ id: String(k), name: nameOf(k), color: '', unit: 'district', keys: [k] })) : [{ id: 'nation', name: C('nation'), color: '', unit: 'nation', keys: [] }];
    }
    const areaPop = a => (a.keys.length ? sum(a.keys.map(popOf)) : 10000000);
    const nationPop = () => { const k = keysOf(); return k.length ? sum(k.map(popOf)) : 10000000; };
    // 지역의 정당별 지지율(합 100) — 지역구 성향이 있으면 그것, 없으면 전국 지지율
    function supportIn(keys, ch = 'house') {
        const acc = {}, ps = realParties().filter(p => p.status !== 'banned'), nat = Object.fromEntries(ps.map(p => [p.id, probOf(p, ch)]));
        const add = (v, w) => { const t = sum(ps.map(p => v[p.id])); if (t > 0) ps.forEach(p => { acc[p.id] = (acc[p.id] || 0) + (Number(v[p.id]) || 0) / t * w; }); };
        if (!keys.length) add(nat, 1);
        keys.forEach(k => { const t = districtTendencyFor(k, ch).values || {}; add(ps.some(p => Number(t[p.id]) > 0) ? t : nat, popOf(k)); });
        const all = sum(Object.values(acc)) || 1; Object.keys(acc).forEach(k => { acc[k] = acc[k] / all * 100; });
        return acc;
    }
    // 지역 지지율 바꾸기 — 성향을 정한 지역구만 (없는 곳은 전국 지지율을 따르므로 그대로)
    function nudge(keys, pid, v, ch = 'house') { keys.forEach(k => { const t = window.HemiKitTend(k); if (!t) return; const row = t[ch] || (t[ch] = {}); if (Object.values(row).some(x => Number(x) > 0)) row[pid] = r1(clamp((Number(row[pid]) || 0) + v)); }); }
    // 최대 나머지 방식으로 자리 나누기
    function allot(weights, total) {
        const all = sum(Object.values(weights)); if (!(all > 0) || total <= 0) return {};
        const rows = Object.entries(weights).map(([id, w]) => { const q = w / all * total; return { id, n: Math.floor(q), r: q - Math.floor(q) }; });
        let left = total - sum(rows.map(r => r.n)); rows.slice().sort((a, b) => b.r - a.r).forEach(r => { if (left-- > 0) r.n++; });
        return Object.fromEntries(rows.filter(r => r.n > 0).map(r => [r.id, r.n]));
    }

    // ---- 화면 조각 (여론 › 기사 · 의회 › 당내 정치와 같은 모양을 쓴다) ----
    const opt = (v, l, c) => `<option value="${esc(v)}" ${String(v) === String(c ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
    const H = {
        num: (path, v, a, b, step, label, unit) => `<label class="pvk-f"><span>${esc(label || '')}</span><span class="pvk-u"><input class="nw-in nw-num" type="number" min="${a}" max="${b}" step="${step || 1}" value="${esc(v)}" data-set="${esc(path)}" aria-label="${esc(label || '')}">${unit ? `<small>${esc(unit)}</small>` : ''}</span></label>`,
        txt: (path, v, label, ph, extra) => `<label class="pvk-f pvk-wide"><span>${esc(label || '')}</span><input class="nw-in" type="text" value="${esc(v)}" placeholder="${esc(ph || '')}" data-set="${esc(path)}" aria-label="${esc(label || ph || '')}" ${extra || ''}></label>`,
        area: (path, v, label, rows = 3) => `<label class="pvk-f pvk-full"><span>${esc(label || '')}</span><textarea class="nw-in nw-body" rows="${rows}" data-set="${esc(path)}" aria-label="${esc(label || '')}">${esc(v)}</textarea></label>`,
        date: (path, v, label) => `<label class="pvk-f"><span>${esc(label || '')}</span><input class="nw-in" type="text" value="${esc(v ? strOf(v) : '')}" placeholder="${esc(strOf(nowKey()) || 'YYYY-MM-DD')}" data-set="${esc(path)}" data-kind="date" aria-label="${esc(label || '')}"></label>`,
        sel: (path, v, opts, label) => `<label class="pvk-f"><span>${esc(label || '')}</span><select class="nw-in" data-set="${esc(path)}" aria-label="${esc(label || '')}">${opts.map(([k, l]) => opt(k, l, v)).join('')}</select></label>`,
        check: (path, v, label) => `<label class="nw-check"><input type="checkbox" data-set="${esc(path)}" ${v ? 'checked' : ''}> ${esc(label)}</label>`,
        slide: (path, label, v, hint, a = 0, b = 100, unit = '') => `<div class="pp-slide"><span class="nw-lab">${esc(label)}</span><input type="range" min="${a}" max="${b}" value="${v}" data-set="${esc(path)}" aria-label="${esc(label)}"><output data-unit="${esc(unit)}">${v}${esc(unit)}</output>${hint ? `<small class="nw-dim">${esc(hint)}</small>` : ''}</div>`,
        btn: (a, label, cls, v, off) => `<button type="button" class="nw-btn ${cls || ''}" data-a="${a}" ${v != null ? `data-v="${esc(v)}"` : ''} ${off ? 'disabled' : ''}>${esc(label)}</button>`,
        x: (a, v) => `<button data-ic type="button" class="nw-x" data-a="${a}" data-v="${esc(v)}" aria-label="${CE('remove')}">✕</button>`,
        sec: (label, body, hint) => `<section class="pvk-sec"><div class="nw-sec">${esc(label)}</div>${hint ? `<div class="nw-dim">${esc(hint)}</div>` : ''}${body}</section>`,
        post: html => `<div class="pvk-post">${html}</div>`, grid: html => `<div class="pvk-grid">${html}</div>`, row: html => `<div class="nw-row">${html}</div>`, card: (html, cls) => `<div class="pp-card pvk-card ${cls || ''}">${html}</div>`,
        dot: c => `<i class="pp-dot" style="background:${esc(c || '#888')}"></i>`,
        badge: (t, tone) => `<span class="pp-badge ${tone || ''}">${esc(t)}</span>`,
        dim: t => `<div class="nw-dim">${esc(t)}</div>`,
        empty: (t, action) => `<div class="nw-empty">${esc(t)}${action ? `<br><br>${action}` : ''}</div>`,
        bar: (parts, label) => `<div class="pp-bar" role="img" aria-label="${esc(`${label || ''} ${parts.map(x => `${x.name} ${r1(x.v)}%`).join(', ')}`)}">${parts.filter(x => x.v > 0).map(x => `<i style="width:${x.v}%;background:${esc(x.color)}" title="${esc(x.name)} ${r1(x.v)}%"></i>`).join('')}</div>`,
        meter: (v, label, tone) => `<div class="pvk-meter ${tone || ''}"><div><span>${esc(label)}</span><b>${r1(v)}</b></div><div class="nw-meter"><i style="width:${clamp(v)}%"></i></div></div>`,
        stat: rows => `<div class="pvk-stats c${rows.length % 3 ? 2 : 3}">${rows.map(([l, v, d]) => `<div><span>${esc(l)}</span><b>${esc(v)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div>`).join('')}</div>`,
        table: (heads, rows) => `<div class="pvk-scroll"><table class="pp-table"><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
        log: rows => rows.map(r => `<div class="pp-hist"><small class="nw-dim">${esc(dateText(r.key))}</small><div>${esc(r.title)}${r.text ? `<div class="nw-dim">${esc(r.text)}</div>` : ''}</div>${r.actions || ''}</div>`).join(''),
        party: p => (p ? `${H.dot(p.color)}${esc(p.name)}` : `<span class="nw-dim">${CE('noParty')}</span>`),
        partyOpts: (none = true, list) => [...(none ? [['', C('noParty')]] : []), ...(list || realParties()).map(p => [p.id, p.name])],
    };
    // 이름 입력 칸에 뜨는 사람 목록 (국가 › 사람)
    const people = () => (window.HemiPeople ? window.HemiPeople.people : []);
    const namesList = () => `<datalist id="pvNames">${[...new Set(people().map(p => p.name).filter(Boolean))].slice(0, 400).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`;

    // ---- 지도 ----
    function map(box, o) {
        if (!box) return;
        if (!keysOf().length || typeof renderDistrictSvgInto !== 'function') { box.innerHTML = `<div class="nw-empty">${CE('noMap')}</div>`; return; }
        box.classList.add('pvk-map');
        renderDistrictSvgInto(box, { chamber: 'house', getFill: k => o.fill(k) || 'transparent', title: k => o.title(k), clickable: !!o.click, onClickKey: o.click, noZoom: true });
    }
    const RAMP = ['#fde8c8', '#f9c98a', '#f2a154', '#e5762f', '#c74a1c', '#8f2b10'];
    const ramp = t => RAMP[clamp(Math.floor(t * RAMP.length), 0, RAMP.length - 1)];
    const legend = rows => `<div class="nw-legend pvk-legend">${rows.map(([c, l]) => `<span class="nw-leg on"><i style="background:${esc(c)}"></i>${esc(l)}</span>`).join('')}</div>`;

    // ---- 내보내기 ----
    const fileBase = () => (NW.util.fileBase ? NW.util.fileBase() : 'hemicycle');
    function save(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && !Number.isFinite(Number(s))) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    // 그래프 선 — 바탕에 묻히는 색(아주 어둡거나 밝은 정당 색)에는 옅은 테두리를 깐다
    function line(pts, color, w = 2.2) {
        const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(color || ''), lum = m ? .3 * parseInt(m[1], 16) + .59 * parseInt(m[2], 16) + .11 * parseInt(m[3], 16) : 128, d = `points="${pts}" fill="none" stroke-linejoin="round"`;
        return `${lum < 45 || lum > 225 ? `<polyline ${d} stroke="currentColor" stroke-width="${w + 2}" opacity=".55"/>` : ''}<polyline ${d} stroke="${esc(color)}" stroke-width="${w}"/>`;
    }
    const csv = (name, rows) => save(`${fileBase()}_${name}.csv`, '\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv;charset=utf-8');
    // 글로 된 카드 그림 — sections: [{ title, lines: [글 | { l, r, color }] }]
    function cardImage(name, o) {
        const pal = NW.util.getPal(), W = 900, pad = 44, c = document.createElement('canvas'), m = c.getContext('2d'), font = (px, b) => `${b ? 'bold ' : ''}${px}px ${pal.font}`;
        const wrap = (t, w, f) => { m.font = f; const rows = []; String(t).split('\n').forEach(par => { let line = ''; [...par].forEach(ch => { if (m.measureText(line + ch).width > w && line) { rows.push(line); line = ch; } else line += ch; }); rows.push(line); }); return rows; };
        const ops = []; let y = pad + 26;
        const put = (t, px, col, b, x = pad, w = W - pad * 2) => wrap(t, w, font(px, b)).forEach(l => { ops.push(g => { g.font = font(px, b); g.fillStyle = col; g.fillText(l, x, 0); }, y); y += px * 1.5; });
        put(o.title, 30, pal.text, true); if (o.sub) put(o.sub, 15, pal.dim);
        (o.sections || []).forEach(s => {
            y += 16; ops.push(g => { g.fillStyle = pal.grid; g.fillRect(pad, -26, W - pad * 2, 1); }, y); if (s.title) put(s.title, 18, pal.text, true);
            s.lines.forEach(l => { if (typeof l === 'string') { put(l, 15, pal.text); return; } const at = y; put(l.l, 15, pal.dim, false, pad + (l.color ? 18 : 0), 230); const low = y; y = at; if (l.color) ops.push(g => { g.fillStyle = l.color; g.fillRect(pad, -10, 10, 10); }, at); put(l.r, 15, pal.text, false, pad + 260, W - pad * 2 - 260); y = Math.max(y, low); });
        });
        const HH = Math.min(8000, y + pad - 20); c.width = W * 2; c.height = HH * 2; const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = pal.bg; g.fillRect(0, 0, W, HH);
        for (let i = 0; i < ops.length; i += 2) { g.save(); g.translate(0, ops[i + 1]); ops[i](g); g.restore(); }
        NW.util.download(c, `${fileBase()}_${name}`);
    }

    // ---- 법안 ----
    // 이 도구를 쓰는 기능이 낸 법안(bill.pv) — 가결 · 부결이 정해지면 on.bill[동작](인자, 가결 여부, 법안)을 한 번 부른다
    function bill(mod, act, args, o) {
        const b = { id: 'b' + Date.now() + Math.floor(Math.random() * 1000), title: o.title, content: o.content || '', articles: [], kind: o.kind || 'law', threshold: o.threshold || 0.5, numer: null, denom: null, chamberThresholds: null, tags: o.tags || [],
            houseStatus: 'pending', senateStatus: 'pending', thirdStatus: 'pending', houseVote: null, senateVote: null, thirdVote: null, version: 1, parentBillId: null, isAmendment: false, voteHistory: [], tabledTo: 'parliament', committeeId: null, committeeStatus: null, committeeVote: null,
            pv: { mod, act, args: args || {}, done: false } };
        bills.push(b); renderBillList(); syncBillSelect(); toast(C('billMade', { title: b.title }));
        return b;
    }
    const billOf = id => bills.find(b => same(b.id, id)) || null;
    const openBills = () => bills.filter(b => ['pending', 'awaiting_veto'].includes(getBillOverallStatus(b)));
    const dropBill = b => { ['house', 'senate', 'third'].forEach((c, i) => { if (b[c + 'Status'] === 'pending') b[c + 'Status'] = i ? 'skip' : 'fail'; }); if (b.houseStatus === 'pass') b.vetoStatus = 'vetoed'; renderBillList(); };
    let settling = false;
    function settle() {
        if (settling) return; settling = true;
        try { bills.forEach(b => { if (!b.pv || b.pv.done) return; const s = getBillOverallStatus(b); if (s !== 'passed' && s !== 'failed' && s !== 'vetoed') return; b.pv.done = true; const m = mods[b.pv.mod], f = m && m.def.bill && m.def.bill[b.pv.act]; if (f) f(b.pv.args || {}, s === 'passed', b); }); } finally { settling = false; }
    }

    // ---------------------------------------------------------------
    // 모듈
    // ---------------------------------------------------------------
    const mods = {}, order = [];
    // 글을 쓰고 바로 다른 칸 · 버튼을 누르면 change가 먼저 와서 화면이 다시 그려지고, 누르려던 것이 사라져 누름이 무시된다.
    // 그래서 누르고 있는 동안과 글 칸을 막 벗어난 순간에는 다시 그리기를 잠깐 미룬다 (누름이 끝나면 바로)
    let pressing = false, leaving = false; const late = new Set();
    const flush = () => { if (pressing) return; const l = [...late]; late.clear(); l.forEach(m => m.render()); };
    document.addEventListener('pointerdown', () => { pressing = true; }, true);
    ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => setTimeout(() => { pressing = false; flush(); }, 0), true));
    document.addEventListener('click', () => { pressing = false; if (late.size) setTimeout(flush, 0); }, true);
    window.addEventListener('blur', () => { pressing = false; flush(); }); // 창 밖에서 뗀 누름
    const css = document.createElement('style'); document.head.appendChild(css);
    const lockWhy = c => { try { return (c && window.HemiCampaign && window.HemiCampaign.lockReason && window.HemiCampaign.lockReason(c)) || ''; } catch (e) { return ''; } };
    function pathOf(root, ks) { let o = root; for (const k of ks) { if (o == null) return undefined; o = k[0] === '#' ? arr(o).find(x => same(x.id, k.slice(1))) : o[k]; } return o; }

    // def: { key, text(글자 자리 — 없으면 미리보기 글자 'pv.<key>.'), main, sub, after, label, fresh, clean, views, view, on, changed, day, bill, disp: { label, draw }, lock, play, events }
    function module(def) {
        const key = def.key, stKey = 'pv' + cap(key), P = def.text || 'pv.' + key + '.', L = (k, v) => i18n(P + k, v), E = (k, v) => esc(L(k, v));
        const M = { def, key, D: def.fresh(), ui: { view: def.views[0], ...(def.ui || {}) }, L, E, touched: false };
        mods[key] = M; order.push(M);
        const isVote = def.main === 'election', btnId = isVote ? 'elecSubTab' + cap(def.sub) : 'subTab' + cap(def.sub), boxId = isVote ? 'elecSub' + cap(def.sub) : 'content' + cap(def.sub);
        const box = () => document.getElementById(boxId);
        M.log = (kind, title, text, extra) => { const e = { id: newId('l'), key: nowKey(), kind, title, text: text || '', ...(extra || {}) }; M.D.log = arr(M.D.log); M.D.log.push(e); if (M.D.log.length > 1200) M.D.log.splice(0, M.D.log.length - 1200); return e; };
        let drawing = false;
        M.render = function () {
            const b = box(); if (drawing || !b) return;
            if (leaving || pressing) { late.add(M); if (!pressing) setTimeout(flush, 0); return; }
            late.delete(M);
            if (window.HemiSideNav) window.HemiSideNav.refresh();
            if (b.classList.contains('active') && (b.checkVisibility ? b.checkVisibility() : b.getClientRects().length)) {
                drawing = true;
                try {
                    const f = document.activeElement, open = new Set([...b.querySelectorAll('details[data-k]')].filter(d => d.open).map(d => d.dataset.k)), shut = new Set([...b.querySelectorAll('details[data-k]')].filter(d => !d.open).map(d => d.dataset.k));
                    const fk = b.contains(f) && ['set', 'a'].filter(k => f.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(f.dataset[k])}"]`).join('') + (f.dataset.v != null ? `[data-v="${CSS.escape(f.dataset.v)}"]` : '');
                    // 쓰던 글 — 아직 확정(change)하지 않은 글자와 커서 자리를 다시 그린 뒤에 되돌린다
                    const pen = fk && (f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && /^(text|number)$/.test(f.type))) ? { v: f.value, typed: f.value !== f.defaultValue, s: f.selectionStart, e: f.selectionEnd } : null;
                    if (!def.views.includes(M.ui.view)) M.ui.view = def.views[0];
                    b.innerHTML = `<div class="nw-wrap pp-wrap pvk" data-pv="${key}">${M.ui.view === def.views[0] ? `<div class="nw-intro">${E('intro')}</div>` : ''}${def.head ? def.head(M) : ''}
                        ${def.view[M.ui.view](M)}</div>`;
                    b.querySelectorAll('details[data-k]').forEach(d => { if (open.has(d.dataset.k)) d.open = true; else if (shut.has(d.dataset.k)) d.open = false; });
                    if (fk) { const n = b.querySelector(fk); if (n) { n.focus({ preventScroll: true }); if (pen) { if (pen.typed) { n.value = pen.v; n.dataset.typed = '1'; } try { n.setSelectionRange(pen.s, pen.e); } catch (e) { /* 숫자 칸은 커서 자리가 없다 */ } } } }
                    if (def.drawn) def.drawn(b, M);
                } finally { drawing = false; }
            }
            M.drawDisp();
        };
        M.done = function () { M.touched = true; if (typeof noteStateTouched === 'function') noteStateTouched(); M.render(); };
        M.go = v => { if (v) M.ui.view = v; if (isVote) { switchMainTab('election'); elecSwitchSub(def.sub); } else switchSubTab(def.main, def.sub); M.render(); };
        const blocked = path => { if (!def.lock || (def.play && def.play(path))) return false; const w = lockWhy(def.lock); if (w) { toast('🔒 ' + w); M.render(); } return !!w; };
        M.blocked = blocked;
        M.set = function (path, val, elm) {
            const [root, ...ks] = path.split('/'), last = ks.pop();
            if (root === 'd' && blocked(path)) return;
            if (root === 'd' && def.need) def.need(path); // 아직 세이브에 없는 자리는 고칠 때 만든다
            const o = pathOf(root === 'd' ? M.D : M.ui, ks); if (!o) return;
            const old = o[last]; o[last] = val;
            if (def.changed) def.changed(path, val, old, elm);
            if (root === 'd') M.done(); else M.render();
        };
        // 화면이 여러 장이면 사이드바에서 이 탭 아래의 하위 항목으로 고른다 — 패널 안에 탭을 만들지 않는다 (js/sidenav.js)
        if (def.views.length > 1) (window.HemiSideViews = window.HemiSideViews || {})[btnId] = { list: () => def.views.map(v => ({ id: v, label: L('v_' + v), count: (def.count && def.count(v)) || 0 })), now: () => M.ui.view, go: v => { M.ui.view = v; M.render(); } };
        // 탭 만들기
        (function build() {
            const main = document.getElementById('mainContent' + cap(def.main)), bar = main && main.querySelector(':scope > .sub-tab-container'); if (!bar) return;
            const after = document.getElementById(def.after), b = el(`<button class="sub-tab-btn" id="${btnId}">${E('tab')}</button>`);
            b.setAttribute('onclick', isVote ? `elecSwitchSub('${def.sub}')` : `switchSubTab('${def.main}','${def.sub}')`);
            bar.insertBefore(b, after && after.parentElement === bar ? after.nextSibling : null);
            const c = el(`<div id="${boxId}" class="sub-tab-content"></div>`); main.appendChild(c);
            if (!bar.querySelector('.active')) { b.classList.add('active'); c.classList.add('active'); }
            c.addEventListener('click', e => {
                const a = e.target.closest('[data-a]'); if (!a || a.disabled) return;
                const f = def.on[a.dataset.a]; if (f && f(a.dataset.v, a) !== false) M.done();
            });
            c.addEventListener('input', e => { if (e.target.type === 'range') { const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = e.target.value + (o.dataset.unit || ''); } });
            c.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.enter) { e.preventDefault(); e.stopPropagation(); e.target.closest('.nw-row,.pp-card,.pvk-sec').querySelector(`[data-a="${e.target.dataset.enter}"]`)?.click(); } });
            // 되돌려 놓은 글은 브라우저가 바뀐 것으로 치지 않는다 — 칸을 벗어날 때 직접 알린다
            c.addEventListener('focusout', e => { const t = e.target; if (!drawing && t.dataset && t.dataset.typed) t.dispatchEvent(new Event('change', { bubbles: true })); });
            c.addEventListener('change', e => {
                if (drawing) return; const t = e.target; if (t.dataset) delete t.dataset.typed; if (!t.dataset || t.dataset.set == null) return;
                let v = t.type === 'checkbox' ? t.checked : t.value;
                if (t.dataset.kind === 'date') { v = keyOf(v); if (v == null && t.value.trim()) { showCustomAlert(C('badDate')); M.render(); return; } }
                if (t.type === 'number' || t.type === 'range') { if (t.value === '' || !Number.isFinite(+t.value)) { M.render(); return; } v = clamp(+t.value, +t.min, +t.max); }
                leaving = t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && /^(text|number)$/.test(t.type));
                try { M.set(t.dataset.set, v, t); } finally { leaving = false; }
            });
        })();
        // 오른쪽 시각 화면
        const D = def.disp ? 'pv' + cap(key) : null;
        if (D) {
            const tabs = document.querySelector('.disp-tab-bar') || document.getElementById('dispTabHouse').parentElement, ref = document.getElementById('dispPanelNews') || document.getElementById('dispPanelHouse');
            const add = document.getElementById('dispTabNews');
            tabs.insertBefore(el(`<button class="disp-tab-btn" id="dispTab${cap(D)}" data-tab="${D}" onclick="switchDispTab('${D}')" style="display:none;"><span class="disp-tab-label">${E('disp')}</span><span data-ic class="disp-tab-close" onclick="event.stopPropagation();closeDispTab('${D}')">✕</span></button>`), add && add.parentElement === tabs ? add.nextSibling : null);
            ref.parentElement.insertBefore(el(`<div class="disp-panel" id="dispPanel${cap(D)}"><div class="chamber-box nw-disp pvk pvk-disp" id="pvDisp${cap(key)}"></div></div>`), ref.nextSibling);
            const db = document.getElementById('pvDisp' + cap(key));
            db.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; const f = def.on[a.dataset.a]; if (f && f(a.dataset.v, a) !== false) M.done(); });
            db.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.set) M.set(t.dataset.set, t.type === 'checkbox' ? t.checked : t.type === 'number' || t.type === 'range' ? +t.value : t.value, t); });
        }
        M.drawDisp = function () { if (!D) return; const p = document.getElementById('dispPanel' + cap(D)); if (p && p.classList.contains('active')) def.disp.draw(document.getElementById('pvDisp' + cap(key)), M); };
        M.showDisp = function () { if (!D) return; document.getElementById('dispTab' + cap(D)).style.display = ''; if (!document.getElementById('dispPanel' + cap(D)).classList.contains('active')) switchDispTab(D); setTimeout(M.drawDisp, 20); };
        // 세이브 — 손대지 않았으면 칸을 만들지 않는다
        const base = JSON.stringify(def.fresh());
        M.dump = () => { const s = JSON.stringify(def.saved ? def.saved(M.D) : M.D); return s === base ? null : JSON.parse(s); };
        M.load = src => { const f = def.fresh(); M.D = src ? { ...f, ...copy(obj(src)) } : f; if (def.clean) def.clean(M.D, f); M.D.log && (M.D.log = arr(M.D.log)); };
        M.stKey = stKey;
        return M;
    }

    // ---- 게임과 잇기 (모듈이 몇 개든 한 번만 감싼다) ----
    const wrap = (name, f) => { const o = window[name]; if (typeof o === 'function') window[name] = function () { return f.call(this, o, arguments); }; };
    wrap('getAppState', function (o, a) { const st = o.apply(this, a); if (st && typeof st === 'object') order.forEach(m => { const d = m.dump(); if (d) st[m.stKey] = d; }); return st; });
    wrap('setAppState', function (o, a) { const r = o.apply(this, a), st = a[0] || {}; order.forEach(m => { m.load(st[m.stKey]); if (m.def.loaded) m.def.loaded(); }); renderAll(); return r; });
    wrap('advanceNationDate', function (o, a) {
        const before = nowKey(), r = o.apply(this, a), t = nowKey();
        if (before != null && t != null && t > before) { const c = { before, now: t, days: between(before, t), months: monthIdx(t) - monthIdx(before) }; settle(); order.forEach(m => { if (m.def.day) m.def.day(c); }); NW.refresh(); renderAll(); }
        return r;
    });
    const renderAll = () => order.forEach(m => m.render());
    wrap('refreshUI', function (o, a) { const r = o.apply(this, a); settle(); renderAll(); return r; });
    wrap('finalizeChamberVote', function (o, a) { const r = o.apply(this, a); settle(); renderAll(); return r; });
    wrap('signBill', function (o, a) { const r = o.apply(this, a); settle(); renderAll(); return r; });
    wrap('elecSwitchSub', function (o, a) {
        const m = order.find(x => x.def.main === 'election' && x.def.sub === a[0]), ids = order.filter(x => x.def.main === 'election').map(x => cap(x.def.sub));
        if (!m) { const r = o.apply(this, a); ids.forEach(i => { document.getElementById('elecSubTab' + i)?.classList.remove('active'); document.getElementById('elecSub' + i)?.classList.remove('active'); }); return r; }
        o.call(this, 'overview');
        document.querySelectorAll('#mainContentElection > .sub-tab-container .sub-tab-btn').forEach(b => b.classList.toggle('active', b.id === 'elecSubTab' + cap(a[0])));
        document.querySelectorAll('#mainContentElection > .sub-tab-content').forEach(b => b.classList.toggle('active', b.id === 'elecSub' + cap(a[0])));
        m.render(); if (m.def.shown) m.def.shown();
    });
    wrap('switchSubTab', function (o, a) { const r = o.apply(this, a); const m = order.find(x => x.def.main === a[0] && x.def.sub === a[1]); if (m) { m.render(); if (m.def.shown) m.def.shown(); } return r; });
    wrap('switchDispTab', function (o, a) { const r = o.apply(this, a); order.forEach(m => { if (a[0] === 'pv' + cap(m.key)) setTimeout(m.drawDisp, 20); }); return r; });

    // 시나리오 · 챌린지의 조건 · 효과 (이름과 칸은 js/feature-rules.js, 여기는 실제 동작)
    const CMP = { gt: (a, b) => a > b, gte: (a, b) => a >= b, lt: (a, b) => a < b, lte: (a, b) => a <= b, eq: (a, b) => a === b, ne: (a, b) => a !== b };
    const cmp = (n, spec) => { const ks = Object.keys(CMP).filter(k => k in obj(spec)); return ks.length ? ks.every(k => CMP[k](Number(n) || 0, Number(spec[k]) || 0)) : (Number(n) || 0) > 0; };
    const ruleFns = { cond: {}, eff: {} };
    function rule(mod, o) { const S = window.HemiScriptMods; ['cond', 'eff'].forEach(t => Object.entries(o[t] || {}).forEach(([k, f]) => { ruleFns[t][k] = f; if (S) (t === 'cond' ? S.registerCondition : S.registerEffect)(k, v => f(obj(v))); })); }
    // "ruling" · "largest" · "opposition" 또는 정당 이름 · 약칭
    const partyRef = r => (r === 'ruling' ? rulers()[0] : r === 'opposition' ? lead(p => (isGov(p) ? -1 : seatsOf(p))) : r === 'largest' || !r ? lead(p => seatsOf(p)) : realParties().find(p => same(p.id, r) || p.name === r || p.abbr === r)) || null;

    // 새 메인 메뉴 (사법부) — 경제 메뉴와 같은 방식
    function mainMenu(key, label, afterId, first) {
        const ref = document.getElementById(afterId), cont = document.getElementById(afterId.replace('mainTab', 'mainContent')); if (!ref || !cont) return;
        const b = el(`<button class="main-tab-btn" id="mainTab${cap(key)}" onclick="switchMainTab('${key}')">${esc(label)}</button>`); ref.parentElement.insertBefore(b, ref.nextSibling);
        cont.parentElement.insertBefore(el(`<div id="mainContent${cap(key)}" class="main-tab-content"><div class="sub-tab-container"></div></div>`), cont.nextSibling);
        currentSubTab[key] = currentSubTab[key] || first;
    }

    css.textContent = `
        .pvk { --pv-line: #2a3138; --pv-dim: #8a94a3; --pv-text: #ddd; --pv-soft: rgba(255,255,255,.02); } html[data-theme-family="modern"] .pvk { --pv-line: var(--m-border); --pv-dim: var(--m-text-3); --pv-text: var(--m-text); --pv-soft: var(--m-surface-2); }
        .pvk-sec { display: flex; flex-direction: column; gap: 7px; } .pvk-sec > .nw-sec { margin-bottom: 0; }
        .pvk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px 10px; align-items: end; }
        .pvk-f { display: flex; flex-direction: column; gap: 3px; min-width: 0; color: var(--pv-dim); font-size: .74rem; } .pvk .pvk-f .nw-in { width: 100% !important; box-sizing: border-box; font-size: .82rem; } .pvk-wide { grid-column: span 2; } .pvk-full { grid-column: 1 / -1; }
        .pvk-u { display: flex; align-items: center; gap: 5px; } .pvk-u small { flex: 0 0 auto; color: var(--pv-dim); }
        .pvk .pvk-u .nw-in { flex: 1 1 0; width: auto !important; min-width: 0; } .pvk :is(.pvk-card, .pvk-sec, .pvk-list, .pvk-disp) > .pp-bar, .pvk > .pp-bar, .pvk details > .pp-bar { flex: 0 0 10px; } .pvk .nw-row:has(> .pvk-f) { align-items: flex-end; } .pvk .pvk-post { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 5px; align-items: center; } .pvk .pvk-post > * { min-width: 0; width: 100%; box-sizing: border-box; } .pvk .pvk-post > .nw-x { width: auto; } .pvk-nb { white-space: nowrap; margin-right: 8px; }
        .pvk-card { display: flex; flex-direction: column; gap: 8px; padding: 10px; } .pvk-card > .nw-row > b { color: var(--pv-text); }
        .pvk-stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; } .pvk-stats.c3 { grid-template-columns: repeat(3, minmax(0, 1fr)); } .pvk-disp .pvk-stats { grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); } .pvk-stats > div { border: 1px solid var(--pv-line); background: var(--pv-soft); padding: 7px 9px; display: flex; flex-direction: column; gap: 2px; min-width: 0; } .pvk-stats span, .pvk-stats small { color: var(--pv-dim); font-size: .7rem; } .pvk-stats b { color: var(--pv-text); font-size: 1rem; font-weight: 600; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
        .pvk-meter > div:first-child { display: flex; justify-content: space-between; font-size: .74rem; color: var(--pv-dim); margin-bottom: 3px; } .pvk-meter b { color: var(--pv-text); font-weight: 600; } .pvk-meter.bad .nw-meter i { background: #e5484d; } .pvk-meter.mid .nw-meter i { background: #d9a441; } .pvk-meter.good .nw-meter i { background: #3ecf8e; }
        .pvk-scroll { overflow-x: auto; } .pvk .pp-table th { white-space: nowrap; } .pvk .pp-table td { font-variant-numeric: tabular-nums; vertical-align: middle; } .pvk-disp .pp-table td { color: var(--pv-text); }
        .pvk details > summary { cursor: pointer; color: var(--pv-text); font-size: .84rem; } .pvk details[open] > summary { margin-bottom: 8px; } .pvk details.pvk-card { display: block; } .pvk details.pvk-card > * + * { margin-top: 8px; }
        .pvk .nw-row > .pvk-f { flex: 1 1 120px; } .pvk-map { width: 100%; height: min(58vh, 620px); } .pvk-legend i { height: 10px !important; } .pvk .pvk-legend .nw-leg { cursor: default; border: 0; padding: 3px 6px 3px 0; background: none; }
        .pvk-list { display: flex; flex-direction: column; gap: 8px; } .pvk-disp { gap: 12px; overflow: auto; scrollbar-gutter: stable; } .pvk-disp h3 { margin: 0; font-size: 1.05rem; color: var(--pv-text); font-weight: 600; } .pvk-quote { border-left: 3px solid var(--pv-line); padding: 4px 0 4px 10px; color: var(--pv-dim); font-size: .8rem; }
        html[data-theme-family="modern"] .pvk-stats > div { border-radius: var(--m-radius-sm, 8px); } .pvk .nw-btn:disabled { opacity: .45; cursor: not-allowed; }
        .pvk-svg { width: 100%; height: auto; display: block; } .pvk-svg text { fill: var(--pv-dim); font-size: 11px; font-family: inherit; }
    `;
    window.HemiKit = { version: Number(document.documentElement.getAttribute('data-teaser')) || 0, mods, order, module, mainMenu, rule, ruleFns, cmp, partyRef, H, C, CE, esc, el, r1, clamp, num, arr, obj, sum, copy, same, cap, newId, fmt, signed, toast, today, nowKey, askDate, keyOf, strOf, dateText, keyAdd, monthIdx, between, dayNum,
        realParties, partyById, isGov, probOf, chambers, chName, seatsOf, totalSeats, shareOf, rulers, lead, appr, addAppr, wearAppr, addProb, econ, addEcon, martial, regime, keysOf, popOf, nameOf, areas, areaPop, nationPop, supportIn, nudge, allot, people, namesList, map, ramp, line, legend, save, csv, cardImage, fileBase, bill, billOf, openBills, dropBill, settle, renderAll, wrap, NW, lockWhy, css: t => { css.textContent += t; } };
    // 본편의 잠긴 탭을 눌러 왔으면 세이브가 열린 뒤 그 탭을 바로 연다 (js/devmode.js openCopy)
    window.addEventListener('load', () => {
        let id = ''; try { id = sessionStorage.getItem('hemiPreviewOpenTab') || ''; sessionStorage.removeItem('hemiPreviewOpenTab'); } catch (e) { return; }
        if (!id) return; let n = 0;
        const t = setInterval(() => {
            if (++n > 150) { clearInterval(t); return; }
            if (!(activeSlotId || unsavedPlay) || document.getElementById('hemiLoad')) return; clearInterval(t);
            const b = document.getElementById(id), c = b && b.closest('.main-tab-content'), m = c && document.getElementById(c.id.replace('mainContent', 'mainTab')); if (!m) return; // eslint-disable-line no-undef
            m.click(); b.click();
        }, 200);
    });
})();
// 지역구 성향 표는 main.js의 let이라 전역 이름으로만 닿는다
window.HemiKitTend = k => { try { return districtSvgTendency[k] || null; } catch (e) { return null; } }; // eslint-disable-line no-undef
