// ===== 지방정부 (1.7.5 미리보기) — 국가 › 지방정부 =====
// 권역(없으면 지역구)마다 의회 · 단체장 · 부단체장 · 집행부 · 조례 · 예산을 둔다. 권한 배분(중앙 · 공동 · 지방)과 국가 구조(단일 · 지역자치 · 연방)가 자치도를 정한다.
//   돈은 그 지역 경제 규모(GDP × 인구 비중)에 대한 %로 다룬다 — 세금 + 교부금 − 지출이 달마다 지방채에 쌓이고, 평소보다 많은 교부금과 특별 지원은 국가채무로 간다.
/* global i18n, bills, showCustomConfirm, showCustomAlert, switchSubTab, refreshUI */
(function () {
    'use strict';
    const P = window.HemiPreview; if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt } = P;
    const DOM = ['edu', 'police', 'health', 'transport', 'tax', 'culture'], LV = ['central', 'shared', 'local'], SYS = { unitary: 15, regional: 35, federal: 55 };
    const SPEND = ['admin', 'edu', 'welfare', 'transport', 'safety'], ORD = ['welfare', 'business', 'environment', 'order', 'tax'], POST = ['finance', 'edu', 'welfare', 'transport'];
    const fresh = () => ({ sys: 'unitary', powers: { edu: 'shared', police: 'central', health: 'shared', transport: 'shared', tax: 'central', culture: 'local' }, units: {}, vote: { threshold: 5, noise: 5, headBy: 'people', turnout: 55, term: 48 }, elections: [], log: [] });
    const areas = () => P.areas(), U = id => D().units[id], list = () => areas().filter(a => U(a.id)).map(a => ({ a, u: U(a.id), name: U(a.id).name || a.name }));
    const nameOf = id => (U(id) && U(id).name) || (areas().find(a => a.id === id) || {}).name || id;
    const comp = u => P.realParties().filter(p => u.comp[p.id] > 0).map(p => ({ p, n: u.comp[p.id] })).sort((a, b) => b.n - a.n);
    const councilSeats = u => sum(Object.values(u.comp));
    const canWrite = u => u.status === 'normal';

    // ---- 자치도 ----
    function autonomy(u) { if (u && u.status === 'suspended') return 0; const p = sum(DOM.map(d => LV.indexOf(D().powers[d]))) / (DOM.length * 2) * 40; return clamp(SYS[D().sys] + p + (u ? u.extra + (u.status === 'dissolved' ? -20 : 0) : 0)); }
    const autoAvg = () => { const l = list(); return l.length ? sum(l.map(x => autonomy(x.u))) / l.length : autonomy(null); };

    // ---- 만들기 · 선거 ----
    function make(a) {
        const n = clamp(Math.round(Math.cbrt(P.areaPop(a)) / 2.2), 15, 201), size = n % 2 ? n : n + 1;
        const u = D().units[a.id] = { name: '', seats: size, comp: {}, head: { name: '', pid: '', fav: 50 }, deputy: { name: '', pid: '' }, chair: { name: '', pid: '' }, posts: POST.map(k => ({ id: newId('lp'), title: L('post_' + k), name: '', pid: '' })), ords: [], status: 'normal', extra: 0, title: '', parl: '', charter: '', until: null,
            budget: { tax: 4, transfer: 3, debt: 18, spend: { admin: 1.2, edu: 2.2, welfare: 1.8, transport: 1, safety: .8 } } };
        elect(a, u); return u;
    }
    function elect(a, u) {
        const base = P.supportIn(a.keys), noise = num(D().vote.noise, 5), votes = {};
        Object.entries(base).forEach(([pid, v]) => { const home = same(u.head.pid, pid) ? (u.head.fav - 50) * .12 : 0; votes[pid] = v > 0 ? Math.max(0, v + home + (Math.random() - .5) * 2 * noise * Math.min(1, v / 10)) : 0; });
        const all = sum(Object.values(votes)) || 1; Object.keys(votes).forEach(k => { votes[k] = votes[k] / all * 100; });
        const pass = Object.fromEntries(Object.entries(votes).filter(([, v]) => v >= num(D().vote.threshold, 5))), use = Object.keys(pass).length ? pass : votes;
        u.comp = P.allot(use, u.seats);
        const best = Object.entries(D().vote.headBy === 'people' ? votes : u.comp).sort((x, y) => y[1] - x[1])[0], old = u.head.pid;
        if (best && !same(old, best[0])) u.head = { name: '', pid: best[0], fav: 52 };
        const second = comp(u).find(x => !same(x.p.id, u.head.pid)), chair = comp(u)[0]; u.chair = { name: same(u.chair.pid, chair && chair.p.id) ? u.chair.name : '', pid: chair ? String(chair.p.id) : '' };
        if (!u.deputy.pid || !same(old, u.head.pid)) u.deputy = { name: '', pid: String(u.head.pid || (second && second.p.id) || '') };
        u.posts.forEach(x => { if (!same(old, u.head.pid)) { x.pid = String(u.head.pid); x.name = ''; } });
        if (u.status === 'dissolved') u.status = 'normal'; const now = P.nowKey(); u.until = now ? addMonths(now, num(D().vote.term, 48)) : null;
        return votes;
    }
    const addMonths = (k, m) => { const i = P.monthIdx(k) - 1 + m, y = Math.floor(i / 12), mo = i % 12 + 1; return y * 10000 + mo * 100 + Math.min(k % 100, new Date(y, mo, 0).getDate()); };
    function electAll(ids) {
        const as = areas().filter(a => U(a.id) && (!ids || ids.includes(a.id))), rec = { id: newId('le'), key: P.nowKey(), title: ids ? L('elBy', { name: as.map(a => nameOf(a.id)).join(', ') }) : L('elTitle', { y: P.nowKey() ? Math.floor(P.nowKey() / 10000) : '' }).trim(), turnout: r1(clamp(num(D().vote.turnout, 55) + (Math.random() - .5) * 6)), rows: [] };
        as.forEach(a => { const u = U(a.id), before = u.head.pid, votes = elect(a, u); rec.rows.push({ id: a.id, name: nameOf(a.id), votes, comp: { ...u.comp }, head: u.head.pid, before }); if (window.PopVote && a.unit !== 'nation') try { window.PopVote.setHolder(`${a.unit}:house:${a.id}`, 'partyId', String(u.head.pid)); } catch (e) { /* 지방선거 화면 없음 */ } });
        D().elections.unshift(rec); D().elections = D().elections.slice(0, 40); M.log('election', rec.title, heads(rec.rows).map(x => `${x.p.name} ${x.n}`).join(' · '), { eid: rec.id }); return rec;
    }
    const heads = rows => { const c = {}; rows.forEach(r => { if (r.head) c[r.head] = (c[r.head] || 0) + 1; }); return P.realParties().filter(p => c[p.id]).map(p => ({ p, n: c[p.id] })).sort((a, b) => b.n - a.n); };
    // 여론 › 지방선거에서 정한 단체장을 가져온다
    function pull() { let hs = {}; try { const s = window.PopVote.getState(); hs = obj((s.local || s).holders); } catch (e) { return 0; } let n = 0; list().forEach(({ a, u }) => { const h = hs[`${a.unit}:house:${a.id}`]; if (h && (h.partyId || h.name)) { u.head = { name: h.name || '', pid: String(h.partyId || ''), fav: u.head.fav }; n++; } }); return n; }

    // ---- 조례 ----
    const sides = (u, o) => { const own = P.partyById(o.by); return comp(u).map(x => { const friend = same(x.p.id, o.by) || (own && P.isGov(own) === P.isGov(x.p)); return { ...x, v: o.votes[x.p.id] || (friend ? 'yes' : 'no') }; }); };
    function voteOrd(id, o) {
        const u = U(id), s = sides(u, o), y = sum(s.filter(x => x.v === 'yes').map(x => x.n)), n = sum(s.filter(x => x.v === 'no').map(x => x.n)); o.y = y; o.n = n; o.key = P.nowKey();
        const ok = y > n; if (o.repeal) { const t = u.ords.find(x => same(x.id, o.repeal)); if (ok && t) t.status = 'repealed'; } else if (o.amends && ok) { const t = u.ords.find(x => same(x.id, o.amends)); if (t) t.status = 'amended'; }
        o.status = ok ? (o.repeal ? 'done' : 'law') : 'failed'; if (ok && !o.repeal) effect(u, o, 1); if (ok && o.repeal) { const t = u.ords.find(x => same(x.id, o.repeal)); if (t) effect(u, t, -1); }
        M.log('ordinance', L(ok ? 'lOrdOk' : 'lOrdNo', { area: nameOf(id), title: o.title }), `${L('yes')} ${y} · ${L('no')} ${n}`, { area: id });
    }
    function effect(u, o, s) { const sp = u.budget.spend; if (o.kind === 'welfare') { sp.welfare = r1(clamp(sp.welfare + .3 * s, 0, 20)); u.head.fav = clamp(u.head.fav + 2 * s); } if (o.kind === 'business') { u.budget.tax = r1(clamp(u.budget.tax - .2 * s, 0, 30)); P.addEcon('growth', .02 * s); } if (o.kind === 'environment') { sp.admin = r1(clamp(sp.admin + .1 * s, 0, 20)); u.head.fav = clamp(u.head.fav + s); } if (o.kind === 'order') { sp.safety = r1(clamp(sp.safety + .2 * s, 0, 20)); } if (o.kind === 'tax') { u.budget.tax = r1(clamp(u.budget.tax + .5 * s, 0, 30)); u.head.fav = clamp(u.head.fav - 2 * s); } }

    // ---- 예산 ----
    const outlay = u => sum(SPEND.map(k => u.budget.spend[k])), balance = u => u.budget.tax + u.budget.transfer - outlay(u);
    const gdpOf = a => { const e = P.econ(); return e ? e.gdp * P.areaPop(a) / P.nationPop() : 0; };
    const money = v => { try { return window.HemiEconomy.amount(v); } catch (e) { return r1(v) + '%'; } };
    function month(m) {
        let extra = 0;
        list().forEach(({ a, u }) => {
            const b = u.budget; b.debt = Math.max(0, Math.round((b.debt - balance(u) / 12 * m + b.debt * .02 / 12 * m) * 100) / 100); extra += (b.transfer - 3) * P.areaPop(a) / P.nationPop();
            const want = 50 + (b.spend.welfare - 1.8) * 5 + (b.spend.edu - 2.2) * 3 - (b.tax - 4) * 4 - Math.max(0, b.debt - 40) * .3; u.head.fav = r1(clamp(u.head.fav + (want - u.head.fav) * Math.min(1, .06 * m) + (Math.random() - .5) * 2));
            if (b.debt > 80 && !u.warned) { u.warned = true; M.log('budget', L('lDebt', { area: nameOf(a.id), n: Math.round(b.debt) }), '', { area: a.id }); } if (b.debt < 60) u.warned = false;
        });
        if (Math.abs(extra) > .001) P.addEcon('debt', extra / 12 * m);
    }

    // ---- 중앙 ----
    function central(id, act) {
        const u = U(id), name = nameOf(id), run = () => {
            u.status = { suspend: 'suspended', dissolve: 'dissolved', restore: 'normal' }[act]; if (act === 'dissolve') u.comp = {};
            M.log('central', L('l_' + act, { area: name }), '', { area: id });
            if (act !== 'restore') { P.addAppr(D().sys === 'federal' ? -3 : -1.5); u.head.fav = clamp(u.head.fav + 6); const c = P.mods.civil; if (c && u.head.pid && !P.isGov(P.partyById(u.head.pid))) c.api.start({ name: L('protest', { area: name }), kind: 'rally', goal: 'policy', demand: L('restoreBill', { area: name }), areas: [id], lean: u.head.pid, mood: 70 }); }
            M.done(); refreshUI();
        };
        if (act === 'restore') run(); else showCustomConfirm(L('ask_' + act, { area: name }), run);
    }
    // 권한 · 국가 구조 — 의회를 거친다 (연방제로 바꾸거나 연방에서 바꾸면 헌법 개정). 계엄 · 군정이면 바로
    function change(o) {
        const what = o.sys ? L('sysBill', { to: L('s_' + o.sys) }) : L('powBill', { dom: L('d_' + o.dom), to: L('p_' + o.level) });
        if (P.martial() || P.regime()) { apply(o); return; }
        const con = !!o.sys || D().sys === 'federal'; P.bill('localgov', 'change', o, { title: what, kind: con ? 'constitution' : 'law', threshold: con ? 2 / 3 : .5, content: L('billText') });
    }
    function apply(o) { if (o.sys) D().sys = o.sys; else D().powers[o.dom] = o.level; M.log('power', o.sys ? L('lSys', { to: L('s_' + o.sys) }) : L('lPow', { dom: L('d_' + o.dom), to: L('p_' + o.level) })); M.done(); }

    // ---- 화면 ----
    const who = (path, o, title) => H.row(`<span style="flex:0 0 86px" class="nw-dim">${esc(title)}</span><input class="nw-in nw-grow" type="text" list="pvNames" value="${esc(o.name)}" placeholder="${esc(L('nobody'))}" data-set="${path}/name" aria-label="${esc(title)}"><select class="nw-in" data-set="${path}/pid" aria-label="${esc(title)} ${esc(C('party'))}">${H.partyOpts().map(([k, l]) => `<option value="${esc(k)}" ${same(k, o.pid) || (!k && !o.pid) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
    const compBar = u => { const n = councilSeats(u) || 1; return H.bar(comp(u).map(x => ({ name: x.p.name, v: x.n / n * 100, color: x.p.color })), L('council')); };
    const pickRow = () => H.sel('u/area', M.ui.area, list().map(x => [x.a.id, x.name]), L('area'));
    const empty = () => H.empty(L('none'), H.btn('makeAll', L('makeAll'), 'nw-primary'));
    const view = {
        list() {
            const l = list(); if (!l.length) return empty();
            const hs = heads(l.map(x => ({ head: x.u.head.pid }))), miss = areas().length - l.length, q = (M.ui.q || '').trim().toLowerCase(), shown = l.filter(x => !q || x.name.toLowerCase().includes(q));
            return H.stat([[L('nUnits'), fmt(l.length)], [L('autonomy'), r1(autoAvg())], [L('avgDebt'), r1(sum(l.map(x => x.u.budget.debt)) / l.length) + '%'], [L('system'), L('s_' + D().sys)]])
                + H.sec(L('headsBy'), H.bar(hs.map(x => ({ name: x.p.name, v: x.n / l.length * 100, color: x.p.color }))) + `<div class="nw-row">${hs.map(x => `<span>${H.party(x.p)} <b>${x.n}</b></span>`).join('')}</div>`)
                + H.row(H.btn('disp', L('openMap')) + (miss > 0 ? H.btn('makeAll', L('makeRest', { n: miss })) : '')) + (l.length > 12 ? H.txt('u/q', M.ui.q || '', '', L('find')) : '')
                + shown.slice(0, 80).map(({ a, u, name }) => H.card(`${H.row(`<b>${esc(name)}</b>${u.status !== 'normal' ? H.badge(L('st_' + u.status), 'bad') : ''}<span style="flex:1"></span>${H.btn('open', L('open'), '', a.id)}`)}<div class="nw-dim">${H.party(P.partyById(u.head.pid))}${u.head.name ? ' · ' + esc(u.head.name) : ''} · ${esc(L('autonomy'))} ${r1(autonomy(u))} · ${esc(L('fav'))} ${r1(u.head.fav)}</div>${compBar(u)}`)).join('') + (shown.length > 80 ? H.dim(L('more', { n: shown.length - 80 })) : '');
        },
        unit() {
            if (!list().length) return empty(); if (!U(M.ui.area)) M.ui.area = list()[0].a.id;
            const id = M.ui.area, a = areas().find(x => x.id === id), u = U(id), path = 'd/units/' + id, b = u.budget, gdp = gdpOf(a), g = v => (gdp ? `${v}% · ${money(gdp * v / 100)}` : v + '%'), bal = r1(balance(u)), left = u.seats - councilSeats(u);
            const od = o => `<div class="pp-card pvk-card">${H.row(`<b>${esc(o.title)}</b>${H.badge(L('os_' + o.status), o.status === 'law' ? 'good' : o.status === 'failed' || o.status === 'annulled' ? 'bad' : '')}<span style="flex:1"></span>${H.x('ordDel', id + '|' + o.id)}`)}${o.status === 'open' ? `<div class="pvk-list">${sides(u, o).map(x => H.row(`<span style="flex:1">${H.party(x.p)} ${x.n}</span><div class="pp-seg">${['yes', 'no', 'abs'].map(v => `<button type="button" data-a="ordVote" data-v="${id}|${o.id}|${x.p.id}|${v}" class="${x.v === v ? 'on' : ''}" aria-pressed="${x.v === v}">${esc(L(v))}</button>`).join('')}</div>`)).join('')}</div>${H.row(H.btn('ordRun', L('runVote'), 'nw-primary', id + '|' + o.id, !canWrite(u)))}` : `<div class="nw-dim">${o.key ? esc(P.dateText(o.key)) + ' · ' : ''}${esc(L('yes'))} ${o.y ?? '–'} · ${esc(L('no'))} ${o.n ?? '–'}</div>${o.status === 'law' ? H.row(H.btn('ordAmend', L('amend'), '', id + '|' + o.id) + H.btn('ordRepeal', L('repeal'), '', id + '|' + o.id) + H.btn('ordAnnul', L('annul'), 'nw-danger', id + '|' + o.id)) : ''}`}</div>`;
            return pickRow() + H.stat([[L('autonomy'), r1(autonomy(u))], [L('fav'), r1(u.head.fav)], [L('debt'), r1(b.debt) + '%'], [L('balance'), P.signed(bal) + '%']])
                + (u.status !== 'normal' ? H.card(H.row(`${H.badge(L('st_' + u.status), 'bad')}<span class="nw-dim" style="flex:1">${esc(L('std_' + u.status))}</span>${H.btn('restore', L('restore'), 'nw-primary', id)}${u.status === 'dissolved' ? H.btn('elOne', L('elOne'), '', id) : ''}`)) : '')
                + H.sec(L('execT'), who(path + '/head', u.head, u.title || L('head')) + who(path + '/deputy', u.deputy, L('deputy')) + u.posts.map((x, i) => H.row(`<input class="nw-in" style="flex:0 0 86px" type="text" value="${esc(x.title)}" data-set="${path}/posts/${i}/title" aria-label="${esc(L('postName'))}"><input class="nw-in nw-grow" type="text" list="pvNames" value="${esc(x.name)}" placeholder="${esc(L('nobody'))}" data-set="${path}/posts/${i}/name" aria-label="${esc(x.title)}"><select class="nw-in" data-set="${path}/posts/${i}/pid" aria-label="${esc(x.title)} ${esc(C('party'))}">${H.partyOpts().map(([k, l]) => `<option value="${esc(k)}" ${same(k, x.pid) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${H.x('postDel', id + '|' + x.id)}`)).join('') + H.row(H.btn('postAdd', L('postAdd'), '', id)))
                + H.sec(L('council') + ` · ${councilSeats(u)}/${u.seats}`, compBar(u) + who(path + '/chair', u.chair, L('chair')) + H.grid(H.num(path + '/seats', u.seats, 3, 999, 1, L('seats')) + P.realParties().filter(p => p.status !== 'dissolved').map(p => H.num(`${path}/comp/${p.id}`, u.comp[p.id] || 0, 0, 999, 1, p.name)).join('')) + (left ? H.dim(left > 0 ? L('left', { n: left }) : L('over', { n: -left })) : ''))
                + H.sec(L('ords'), H.row(`<input class="nw-in nw-grow" type="text" id="lgOrd" placeholder="${esc(L('ordPh'))}" aria-label="${esc(L('ordName'))}" data-enter="ordAdd"><select class="nw-in" id="lgKind" aria-label="${esc(L('ordKind'))}">${ORD.map(k => `<option value="${k}">${esc(L('or_' + k))}</option>`).join('')}</select>${H.btn('ordAdd', L('ordAdd'), 'nw-primary', id, !canWrite(u))}`) + u.ords.slice().reverse().map(od).join(''))
                + H.sec(L('budget'), H.dim(L('budgetHint')) + H.slide(path + '/budget/tax', L('tax'), b.tax, g(b.tax), 0, 20, '%') + H.slide(path + '/budget/transfer', L('transfer'), b.transfer, g(b.transfer), 0, 20, '%') + SPEND.map(k => H.slide(`${path}/budget/spend/${k}`, L('sp_' + k), b.spend[k], '', 0, 10, '%')).join('') + H.stat([[L('balance'), P.signed(bal) + '%', bal < 0 ? L('bondsUp') : L('bondsDown')], [L('debt'), r1(b.debt) + '%', gdp ? money(gdp * b.debt / 100) : '']]) + H.row(H.num('u/aid', M.ui.aid || 1, 0, 50, .5, L('aid'), '%') + H.btn('aid', L('giveAid'), '', id)))
                + H.sec(L('constT'), (D().sys === 'unitary' ? H.dim(L('constNo')) : H.grid(H.txt(path + '/name', u.name, L('unitName'), a.name) + H.txt(path + '/title', u.title, L('headTitle'), L('head')) + H.txt(path + '/parl', u.parl, L('parlName'), L('council')) + H.area(path + '/charter', u.charter, L('charter'), 4))))
                + H.sec(L('centralT'), H.dim(L('centralHint')) + H.row(H.btn('suspend', L('suspend'), 'nw-danger', id, u.status === 'suspended') + H.btn('dissolve', L('dissolve'), 'nw-danger', id, u.status !== 'normal')) + H.slide(path + '/extra', L('extra'), u.extra, L('extraHint'), -30, 30));
        },
        powers() {
            const seg = (a, k, opts, cur) => `<div class="pp-seg" role="group">${opts.map(([v, l]) => `<button type="button" data-a="${a}" data-v="${k}${v}" class="${cur === v ? 'on' : ''}" aria-pressed="${cur === v}">${esc(l)}</button>`).join('')}</div>`, wait = bills.filter(b => b.pv && b.pv.mod === 'localgov' && !b.pv.done);
            return H.dim(P.martial() || P.regime() ? L('direct') : L('byBill')) + H.sec(L('system'), seg('sys', '', Object.keys(SYS).map(k => [k, L('s_' + k)]), D().sys) + H.dim(L('sd_' + D().sys))) + H.sec(L('powers'), DOM.map(d => H.row(`<span style="flex:0 0 76px">${esc(L('d_' + d))}</span>${seg('pow', d + '|', LV.map(v => [v, L('p_' + v)]), D().powers[d])}`)).join('')) + H.meter(autoAvg(), L('autonomy'))
                + (wait.length ? H.sec(L('waiting'), wait.map(b => H.row(`<span style="flex:1">${esc(b.title)}</span>${H.btn('goVote', C('vote'), '', b.id)}`)).join('')) : '');
        },
        elect() {
            if (!list().length) return empty(); const v = D().vote;
            return H.grid(H.num('d/vote/threshold', v.threshold, 0, 30, .5, L('threshold'), '%') + H.num('d/vote/noise', v.noise, 0, 30, 1, L('noise')) + H.num('d/vote/turnout', v.turnout, 0, 100, 1, L('turnout'), '%') + H.num('d/vote/term', v.term, 1, 120, 1, L('term'), L('months')) + H.sel('d/vote/headBy', v.headBy, [['people', L('by_people')], ['council', L('by_council')]], L('headBy')))
                + H.row(H.btn('elAll', L('elAll'), 'nw-primary') + H.btn('pull', L('pull')))
                + (D().elections.length ? D().elections.map((r, i) => `<details class="pp-card pvk-card" data-k="e${r.id}" ${i ? '' : 'open'}><summary>${esc(r.title)} <span class="nw-dim">${esc(P.dateText(r.key))} · ${esc(L('turnout'))} ${r.turnout}%</span></summary>${H.bar(heads(r.rows).map(x => ({ name: x.p.name, v: x.n / r.rows.length * 100, color: x.p.color })))}${H.table([L('area'), L('head'), L('council')], r.rows.slice(0, 120).map(x => [esc(x.name), H.party(P.partyById(x.head)) + (!same(x.before, x.head) && x.before ? ' ' + H.badge(L('flip'), 'mid') : ''), P.realParties().filter(p => x.comp[p.id]).sort((p, q) => x.comp[q.id] - x.comp[p.id]).slice(0, 4).map(p => `<span class="pvk-nb">${H.dot(p.color)}${x.comp[p.id]}</span>`).join('')]))}</details>`).join('') : H.empty(L('noElect')));
        },
        log() { const l = D().log.slice().reverse().slice(0, 150); return l.length ? H.log(l) : H.empty(L('noLog')); },
    };
    const parts = v => v.split('|'), ordOf = v => { const [id, oid] = parts(v); return U(id).ords.find(o => same(o.id, oid)); };
    function addOrd(id, o) { const u = U(id); const x = { id: newId('od'), title: '', kind: 'welfare', by: String(u.head.pid || ''), status: 'open', votes: {}, ...o }; u.ords.push(x); return x; }
    const M = P.module({
        key: 'localgov', main: 'nation', sub: 'localgov', after: 'subTabRegions', fresh, views: ['list', 'unit', 'powers', 'elect', 'log'], view, lock: 'government', play: p => /budget|votes/.test(p), head: () => P.namesList(),
        clean(d, f) { const us = {}; Object.entries(obj(d.units)).forEach(([k, u]) => { if (!u || typeof u !== 'object') return; const b = obj(u.budget); us[k] = { name: '', seats: 31, status: 'normal', extra: 0, title: '', parl: '', charter: '', until: null, ...u, comp: obj(u.comp), head: { name: '', pid: '', fav: 50, ...obj(u.head) }, deputy: { name: '', pid: '', ...obj(u.deputy) }, chair: { name: '', pid: '', ...obj(u.chair) }, posts: arr(u.posts), ords: arr(u.ords).map(o => ({ ...o, votes: obj(o.votes) })), budget: { tax: num(b.tax, 4), transfer: num(b.transfer, 3), debt: num(b.debt, 18), spend: { ...f_spend, ...obj(b.spend) } } }; }); d.units = us; if (!SYS[d.sys]) d.sys = 'unitary'; const pw = obj(d.powers); d.powers = Object.fromEntries(DOM.map(k => [k, LV.includes(pw[k]) ? pw[k] : f.powers[k]])); d.vote = { ...f.vote, ...obj(d.vote) }; d.elections = arr(d.elections); },
        day(c) {
            if (c.months > 0 && list().length) month(Math.min(c.months, 240));
            const due = list().filter(x => x.u.until && x.u.until <= c.now); if (due.length && due.length === list().length) electAll(); else if (due.length) electAll(due.map(x => x.a.id));
        },
        bill: { change(a, ok, b) { if (ok) apply(a); else M.log('power', L('lBillNo', { title: b.title })); } },
        on: {
            makeAll() { areas().forEach(a => { if (!U(a.id)) make(a); }); M.log('make', L('lMake', { n: areas().length })); }, open(v) { M.ui.area = v; M.ui.view = 'unit'; M.render(); return false; }, disp() { M.showDisp(); return false; }, mode(v) { M.ui.mode = v; M.drawDisp(); return false; },
            postAdd(v) { U(v).posts.push({ id: newId('lp'), title: L('newPost'), name: '', pid: String(U(v).head.pid || '') }); }, postDel(v) { const [id, p] = parts(v); U(id).posts = U(id).posts.filter(x => !same(x.id, p)); },
            ordAdd(v) { const t = document.getElementById('lgOrd').value.trim(); if (!t) { showCustomAlert(L('needTitle')); return false; } addOrd(v, { title: t.slice(0, 100), kind: document.getElementById('lgKind').value }); document.getElementById('lgOrd').value = ''; },
            ordVote(v) { const [id, , pid, x] = parts(v); ordOf(v).votes[pid] = x; return !!id; }, ordRun(v) { voteOrd(parts(v)[0], ordOf(v)); }, ordDel(v) { const [id, o] = parts(v); U(id).ords = U(id).ords.filter(x => !same(x.id, o)); },
            ordAmend(v) { const o = ordOf(v); addOrd(parts(v)[0], { title: L('amended', { title: o.title }), kind: o.kind, amends: o.id }); }, ordRepeal(v) { const o = ordOf(v); addOrd(parts(v)[0], { title: L('repealed', { title: o.title }), kind: o.kind, repeal: o.id }); },
            ordAnnul(v) { const id = parts(v)[0], o = ordOf(v), run = () => { o.status = 'annulled'; effect(U(id), o, -1); U(id).head.fav = clamp(U(id).head.fav + 3); P.addAppr(-.5); M.log('central', L('lAnnul', { area: nameOf(id), title: o.title }), '', { area: id }); M.done(); }; if (D().powers[o.kind === 'tax' ? 'tax' : o.kind === 'order' ? 'police' : 'culture'] === 'local' && !P.martial() && !P.regime() && D().sys !== 'unitary') { showCustomAlert(L('annulNo')); return false; } showCustomConfirm(L('annulAsk', { title: o.title }), run); return false; },
            aid(v) { const n = num(M.ui.aid, 1, 0, 50), a = areas().find(x => x.id === v), u = U(v); if (!n) return false; u.budget.debt = Math.max(0, r1(u.budget.debt - n)); u.head.fav = clamp(u.head.fav + Math.min(5, n)); P.addEcon('debt', n * P.areaPop(a) / P.nationPop()); M.log('budget', L('lAid', { area: nameOf(v), n }), '', { area: v }); },
            suspend(v) { central(v, 'suspend'); return false; }, dissolve(v) { central(v, 'dissolve'); return false; }, restore(v) { central(v, 'restore'); return false; }, elOne(v) { electAll([v]); }, elAll() { electAll(); }, pull() { P.toast(L('pulled', { n: pull() })); },
            sys(v) { if (v === D().sys) return false; change({ sys: v }); }, pow(v) { const [dom, level] = parts(v); if (D().powers[dom] === level) return false; change({ dom, level }); }, goVote(v) { if (typeof selectBillForVote === 'function') selectBillForVote(v); switchSubTab('law', 'vote'); return false; }, // eslint-disable-line no-undef
        },
        disp: { draw(box) {
            const mode = M.ui.mode || 'party', by = {}; list().forEach(x => x.a.keys.forEach(k => { by[k] = x; })); const val = { autonomy: x => autonomy(x.u), debt: x => x.u.budget.debt, fav: x => x.u.head.fav }[mode], l = list(), hi = val ? Math.max(1, ...l.map(val)) : 0;
            const col = x => (mode === 'party' ? (P.partyById(x.u.head.pid) || {}).color || '#888' : P.ramp(clamp(val(x) / hi, 0, .99))), txt = x => (mode === 'party' ? (P.partyById(x.u.head.pid) || {}).name || C('noParty') : r1(val(x)) + (mode === 'debt' ? '%' : ''));
            box.innerHTML = `<h3>${esc(L('dispT'))}</h3><div class="pp-seg" role="group">${['party', 'autonomy', 'debt', 'fav'].map(m => `<button type="button" data-a="mode" data-v="${m}" class="${m === mode ? 'on' : ''}" aria-pressed="${m === mode}">${esc(L('m_' + m))}</button>`).join('')}</div>${l.length ? H.dim(L('dispHint')) : ''}<div data-map></div>
                ${mode === 'party' ? P.legend(heads(l.map(x => ({ head: x.u.head.pid }))).map(x => [x.p.color, `${x.p.name} ${x.n}`])) : P.legend([[P.ramp(0), '0'], [P.ramp(.5), String(r1(hi / 2))], [P.ramp(.99), String(r1(hi))]])}${l.length ? H.table([L('area'), L('m_party'), L('autonomy'), L('debt'), L('fav')], l.slice(0, 60).map(x => [esc(x.name), H.party(P.partyById(x.u.head.pid)), r1(autonomy(x.u)), r1(x.u.budget.debt) + '%', r1(x.u.head.fav)])) : H.empty(L('none'))}`;
            P.map(box.querySelector('[data-map]'), { fill: k => (by[k] ? col(by[k]) : 'rgba(128,128,128,.18)'), title: k => (by[k] ? `${by[k].name} — ${txt(by[k])}` : P.nameOf(k)), click: k => { if (by[k]) { M.ui.area = by[k].a.id; M.go('unit'); } } });
        } },
    });
    const f_spend = { admin: 1.2, edu: 2.2, welfare: 1.8, transport: 1, safety: .8 };
    const D = () => M.D, L = M.L;
    M.api = { make, electAll, autonomy, autoAvg, central, list, balance, change, apply };
    P.rule('localgov', {
        cond: { local_autonomy: v => P.cmp(autoAvg(), v), local_heads: v => { const p = P.partyRef(v.party); return !!p && P.cmp(list().filter(x => same(x.u.head.pid, p.id)).length, v); } },
        eff: { autonomy: v => { list().forEach(x => { x.u.extra = clamp(x.u.extra + num(v.value), -60, 60); }); M.done(); }, dissolve_council: v => { const x = list().find(y => y.name === v.name || y.a.id === v.name) || list()[0]; if (x) { x.u.status = 'dissolved'; x.u.comp = {}; M.log('central', L('l_dissolve', { area: x.name }), '', { area: x.a.id }); M.done(); } } },
    });
})();
