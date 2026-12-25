// ===== 연정 협상 (1.7.6) — 의회 › 연정 협상 =====
// 협상(연정 · 신임공급 · 법안 협력)에 정당 · 대표 · 의제 · 직책을 올리고 차례를 거듭해 타결하면, 집권 연정 · 각외협력 · 내각에 반영하고 합의서를 남긴다.
// 합의는 이행을 지켜본다 — 지키면 신뢰도가 오르고, 어기거나 기한을 넘기면 떨어지며, 낮아지면 정당이 떠난다.
/* global i18n, coalitions, cabinetMembers, pm, setRuling, toggleCoalitionMember, toggleCoalitionExternalSupport, simulate, refreshUI, renderCabinetMembersList, renderCabinetDisplay, renderPmSection, submitNoConfidenceBill,
   switchSubTab, switchMainTab, elecSwitchSub, showCustomConfirm, showCustomAlert */
(function () {
    'use strict';
    const P = window.HemiKit; if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt } = P;
    const TYPE = ['coalition', 'confidence', 'bills'], KIND = ['policy', 'bill', 'budget', 'constitution'], MIN = ['finance', 'foreign', 'interior', 'justice', 'defence', 'economy', 'labour', 'education', 'health', 'environment'];
    const fresh = () => ({ talks: [], pacts: [], log: [] });
    const talk = id => D().talks.find(t => same(t.id, id)), pact = id => D().pacts.find(t => same(t.id, id)), pt = id => P.partyById(id), pn = id => (pt(id) || {}).name || '?', live = () => D().pacts.filter(p => p.status === 'live');
    const own = (x, id) => String(x).split('__')[0] === String(id); // 파벌만 연정에 든 정당은 "정당__파벌"로 적혀 있다
    const seats = ids => sum(ids.map(id => (pt(id) ? P.seatsOf(pt(id), 'house') : 0))), need = () => Math.floor(P.totalSeats('house') / 2) + 1;

    // ---- 협상 ----
    function newTalk(o) {
        const lead = P.lead(p => P.seatsOf(p, 'house')), t = { id: newId('t'), title: '', type: 'coalition', lead: lead ? String(lead.id) : '', members: [], items: [], posts: [], round: 0, status: 'open', start: P.nowKey(), rule: true, cabinet: true, hist: [], ...o };
        if (!t.title) t.title = L('tTitle', { type: L('t_' + t.type), n: D().talks.length + 1 }); if (t.lead) join(t, t.lead); D().talks.unshift(t); return t;
    }
    const join = (t, pid) => { if (!t.members.some(m => same(m.pid, pid))) t.members.push({ pid: String(pid), neg: (pt(pid) || {}).leaderName || '', ask: 50, sat: 50 }); };
    // 만족도 — 의석 몫보다 많은 직책, 자기 의제 채택, 싫은 의제가 빠진 만큼
    function satOf(t, m) {
        const all = seats(t.members.map(x => x.pid)) || 1, fair = seats([m.pid]) / all, mine = t.posts.length ? sum(t.posts.filter(p => same(p.pid, m.pid)).map(p => (p.id === 'pm' ? 3 : 1))) / sum(t.posts.map(p => (p.id === 'pm' ? 3 : 1))) : fair;
        let v = 50 + clamp((mine - fair) * 120, -35, 35) - (m.ask - 50) * .4;
        t.items.forEach(i => { const w = i.status === 'agreed' ? 1 : i.status === 'dropped' ? -1 : 0, own = same(i.by, m.pid), pos = i.pos[m.pid] || (own ? 'yes' : 'maybe'); if (own || pos === 'yes') v += w * (own ? 12 : 5); if (pos === 'no') v -= w * 12; });
        return clamp(v);
    }
    function round(t) {
        t.round++; const said = [];
        t.items.filter(i => i.status === 'open').forEach(i => {
            let y = 0, n = 0; t.members.forEach(m => { const pos = same(i.by, m.pid) ? 'yes' : i.pos[m.pid] || 'maybe', w = Math.sqrt(seats([m.pid]) || 1); if (pos === 'yes') y += w; if (pos === 'no') n += w; });
            const go = (y + .5) / (y + n + 1), roll = Math.random(); if (roll < go * .7) { i.status = 'agreed'; said.push(L('hAgree', { x: i.text })); } else if (n > y && roll > .85) { i.status = 'dropped'; said.push(L('hDrop', { x: i.text })); }
        });
        t.members.forEach(m => { m.ask = clamp(m.ask + (satOf(t, m) < 40 ? -4 : -2) + (Math.random() - .5) * 4, 10, 90); m.sat = r1(satOf(t, m)); });
        const mad = t.members.filter(m => m.sat < 22 && !same(m.pid, t.lead)); if (mad.length && t.round > 2 && Math.random() < .35) { const m = mad[0]; t.members = t.members.filter(x => x !== m); t.posts.forEach(p => { if (same(p.pid, m.pid)) p.pid = ''; }); said.push(L('hLeave', { p: pn(m.pid) })); }
        t.hist.unshift({ n: t.round, key: P.nowKey(), text: said.join(' · ') || L('hNone') }); if (t.members.length < 2) close(t, 'broken');
    }
    const blockers = t => [t.members.length < 2 ? L('bTwo') : '', t.items.some(i => i.status === 'open') ? L('bOpen', { n: t.items.filter(i => i.status === 'open').length }) : '', ...t.members.filter(m => satOf(t, m) < 40).map(m => L('bSat', { p: pn(m.pid) }))].filter(Boolean);
    function close(t, how) { t.status = how; t.end = P.nowKey(); M.log('talk', L('l_' + how, { title: t.title }), t.members.map(m => pn(m.pid)).join(' · '), { tid: t.id, how }); }

    // 직책을 의석 비율대로 (총리는 이끄는 정당)
    function share(t) { const w = Object.fromEntries(t.members.map(m => [m.pid, seats([m.pid]) || .1])), rest = t.posts.filter(p => p.id !== 'pm'), n = P.allot(w, rest.length); const q = []; Object.entries(n).forEach(([k, v]) => { for (let i = 0; i < v; i++) q.push([k, (i + .5) / v]); }); q.sort((a, b) => a[1] - b[1]); rest.forEach((p, i) => { p.pid = q[i] ? q[i][0] : ''; }); t.posts.filter(p => p.id === 'pm').forEach(p => { p.pid = t.lead; }); }
    function settle(t) {
        const ids = t.members.map(m => m.pid), lead = t.lead; let coal = null;
        if (t.type !== 'bills') {
            coal = coalitions.find(c => c.members.some(x => own(x, lead)) && c.members.every(x => ids.some(i => own(x, i)))) || null;
            if (!coal) { coal = { id: 'c' + Date.now(), name: t.title, color: (pt(lead) || {}).color || '#888888', members: [], isRuling: false, leadPartyId: null, externalSupporters: [], externalSupportLabel: L('t_confidence') }; coalitions.push(coal); }
            coal.leadPartyId = pt(lead) ? pt(lead).id : null; if (!coal.externalSupporters) coal.externalSupporters = [];
            ids.forEach(i => { const p = pt(i); if (!p) return; if (t.type === 'coalition' || same(i, lead)) { const was = [...new Set(coalitions.flatMap(c => c.members.filter(x => own(x, p.id))))]; coalitions.forEach(c => { c.members = c.members.filter(x => !own(x, p.id)); c.externalSupporters = arr(c.externalSupporters).filter(x => !same(x, p.id)); }); coal.members.push(...(was.length ? was : [p.id])); } else if (!coal.externalSupporters.some(x => same(x, p.id))) coal.externalSupporters.push(p.id); });
            if (t.rule) setRuling('coalition', coal.id);
            if (t.cabinet) t.posts.forEach(x => { const p = pt(x.pid); if (!p) return; if (x.id === 'pm') { if (!same(pm.partyId, p.id) || (x.name && pm.name !== x.name)) { pm.linkedSeat = null; pm.partyId = p.id; pm.name = x.name || (same(pm.partyId, p.id) && p.leaderName) || ''; } return; } let m = cabinetMembers.find(c => (c.position || '').trim() === x.title.trim()); if (!m) { m = { id: 'cm_' + newId('pv'), name: '', position: x.title, photo: '', partyId: null, linkedSeat: null }; cabinetMembers.push(m); } if (!same(m.partyId, p.id) || (x.name && m.name !== x.name)) { m.linkedSeat = null; m.photo = ''; m.partyId = p.id; m.name = x.name || ''; } });
        }
        const x = { id: newId('p'), title: t.title, type: t.type, lead, members: ids, start: P.nowKey(), end: null, status: 'live', coal: coal ? coal.id : '', trust: Object.fromEntries(t.members.filter(m => !same(m.pid, lead)).map(m => [m.pid, Math.round(45 + satOf(t, m) * .4)])), items: t.items.filter(i => i.status === 'agreed').map(i => ({ id: i.id, text: i.text, kind: i.kind, billId: i.billId || '', by: i.by, note: i.note || '', due: i.due || null, status: 'todo' })), posts: P.copy(t.posts), text: t.text || '' };
        D().pacts.unshift(x); close(t, 'done'); D().talks = D().talks.filter(y => y !== t); renderCabinetMembersList(); renderPmSection(); renderCabinetDisplay(); M.done(); simulate(); refreshUI(); return x;
    }

    // ---- 이행 ----
    function mark(x, i, how) { if (i.status === how) return; i.status = how; i.key = P.nowKey(); const d = how === 'kept' ? 8 : how === 'broken' ? -15 : 0; Object.keys(x.trust).forEach(k => { x.trust[k] = clamp(x.trust[k] + d * (same(i.by, k) ? 1.5 : .8)); }); if (how !== 'todo') M.log('promise', L(how === 'kept' ? 'lKept' : 'lBroken', { x: i.text }), x.title, { pid: x.id, how, by: i.by }); }
    function leave(x, pid, why) {
        const p = pt(pid), c = coalitions.find(y => y.id === x.coal); delete x.trust[pid]; x.members = x.members.filter(m => !same(m, pid));
        if (c && p) { c.members.filter(m => own(m, p.id)).forEach(m => toggleCoalitionMember(c.id, m, false)); if (arr(c.externalSupporters).some(m => same(m, p.id))) toggleCoalitionExternalSupport(c.id, p.id, false); }
        if (c) cabinetMembers.forEach(m => { if (p && same(m.partyId, p.id) && x.type === 'coalition') { m.partyId = null; m.name = ''; m.linkedSeat = null; m.photo = ''; } });
        M.log('leave', L('lLeave', { p: p ? p.name : '?', title: x.title }), why || '', { pid: x.id, party: pid }); P.addAppr(-1.5, 'affair'); if (x.members.length < 2) end(x, 'collapsed');
        renderCabinetMembersList(); renderCabinetDisplay();
    }
    function end(x, why) { if (x.status !== 'live') return; x.status = 'ended'; x.why = why; x.end = P.nowKey(); M.log('end', L('lEnd_' + why, { title: x.title }), '', { pid: x.id, how: why }); if (why === 'collapsed') P.addAppr(-2, 'affair'); }
    function day(c) {
        live().forEach(x => {
            x.items.forEach(i => { if (i.status === 'todo' && i.due && i.due < c.now) mark(x, i, 'broken'); });
            if (!c.months) return; Object.keys(x.trust).forEach(k => { const tall = P.appr() < 30 ? -1.2 : P.appr() > 55 ? .4 : -.2; x.trust[k] = clamp(x.trust[k] + (tall + (Math.random() - .5) * 2) * c.months); if (x.status === 'live' && x.trust[k] < 20 && Math.random() < 1 - Math.pow(.75, c.months)) leave(x, k, L('whyTrust')); });
        });
    }
    // 법안이 정해지면 그 법안을 약속한 합의를 채운다 — 표결 화면에서 직접 고른 법안도 함께
    function watch() { live().forEach(x => x.items.forEach(i => { if (i.status !== 'todo' || !i.billId) return; const b = P.billOf(i.billId); if (!b) return; const s = getBillOverallStatus(b); if (s === 'passed') { mark(x, i, 'kept'); M.touched = true; } else if (s === 'failed' || s === 'vetoed') { mark(x, i, 'broken'); M.touched = true; } })); } // eslint-disable-line no-undef

    // ---- 화면 ----
    const mathBar = (ids, extra) => { const t = P.totalSeats('house') || 1, n = seats(ids) + seats(extra || []), ok = n >= need(); return `<div class="cp-math"><div class="nw-row"><span class="nw-dim" style="flex:1">${esc(L('math', { n: fmt(n), need: fmt(need()) }))}</span>${H.badge(L(ok ? 'major' : 'minor'), ok ? 'good' : 'mid')}</div>${H.bar([...ids, ...(extra || [])].map(id => ({ name: pn(id), v: seats([id]) / t * 100, color: (pt(id) || {}).color || '#888' })), L('mathT'))}<i class="cp-half"></i></div>`; };
    const partyPick = (a, v, ids) => { const rest = P.realParties().filter(p => p.status !== 'dissolved' && p.status !== 'banned' && !ids.some(i => same(i, p.id))).sort((x, y) => P.seatsOf(y, 'house') - P.seatsOf(x, 'house')); return rest.length ? `<div class="nw-row">${rest.slice(0, 40).map(p => `<button type="button" class="nw-btn" data-a="${a}" data-v="${v}|${p.id}">+ ${H.dot(p.color)}${esc(p.name)} <small class="nw-dim">${P.seatsOf(p, 'house')}</small></button>`).join('')}</div>` : ''; };
    const view = {
        talks() {
            const on = D().talks; return H.row(TYPE.map(k => H.btn('new', '+ ' + L('t_' + k), k === 'coalition' ? 'nw-primary' : '', k)).join('')) + (on.length ? on.map(talkCard).join('') : H.empty(L('noTalk')));
        },
        pacts() { const on = D().pacts; return on.length ? on.map(pactCard).join('') : H.empty(L('noPact')); },
        log() { const l = D().log.slice().reverse().slice(0, 150); return l.length ? H.log(l) : H.empty(L('noLog')); },
    };
    function talkCard(t) {
        const path = `d/talks/#${t.id}/`, ids = t.members.map(m => m.pid), bl = blockers(t), mo = [['', C('noParty')], ...ids.map(i => [i, pn(i)])], bs = P.openBills();
        if (t.status === 'broken') return H.card(`${H.row(`<b>${esc(t.title)}</b>${H.badge(L('st_broken'), 'bad')}<span style="flex:1"></span>${H.btn('reopen', L('reopen'), '', t.id)}${H.x('delTalk', t.id)}`)}`);
        return `<details class="pp-card pvk-card" data-k="t${t.id}" ${D().talks[0] === t ? 'open' : ''}><summary>${esc(t.title)} <span class="nw-dim">${esc(L('t_' + t.type))} · ${esc(L('round', { n: t.round }))}${t.status === 'paused' ? ' · ' + esc(L('st_paused')) : ''}</span></summary>
            ${H.grid(H.txt(path + 'title', t.title, L('title')) + H.sel(path + 'type', t.type, TYPE.map(k => [k, L('t_' + k)]), L('type')) + H.sel(path + 'lead', t.lead, mo, L('lead')))}${mathBar(ids)}
            ${H.sec(L('membersT'), t.members.map((m, i) => { const s = satOf(t, m); return `<div class="cp-mem">${H.row(`<span style="flex:1">${H.party(pt(m.pid))} <small class="nw-dim">${seats([m.pid])}</small></span>${same(m.pid, t.lead) ? H.badge(L('lead')) : H.x('outTalk', t.id + '|' + m.pid)}`)}${H.row(`<input class="nw-in nw-grow" type="text" list="pvNames" value="${esc(m.neg)}" placeholder="${esc(L('neg'))}" data-set="${path}members/${i}/neg" aria-label="${esc(L('neg'))}">`)}${H.slide(`${path}members/${i}/ask`, L('ask'), Math.round(m.ask))}${H.meter(s, L('sat'), s < 40 ? 'bad' : s < 55 ? 'mid' : 'good')}</div>`; }).join('') + partyPick('inTalk', t.id, ids))}
            ${H.sec(L('itemsT'), t.items.map((i, n) => `<div class="cp-item">${H.row(`<input class="nw-in nw-grow" type="text" value="${esc(i.text)}" data-set="${path}items/${n}/text" aria-label="${esc(L('item'))}">${H.badge(L('i_' + i.status), i.status === 'agreed' ? 'good' : i.status === 'dropped' ? 'bad' : '')}${H.x('delItem', t.id + '|' + i.id)}`)}
                ${H.grid(H.sel(`${path}items/${n}/kind`, i.kind, KIND.map(k => [k, L('k_' + k)]), L('kind')) + H.sel(`${path}items/${n}/by`, i.by, mo, L('by')) + H.date(`${path}items/${n}/due`, i.due, L('due')) + (i.kind === 'policy' ? '' : H.sel(`${path}items/${n}/billId`, i.billId || '', [['', L('billLater')], ...bs.map(b => [b.id, b.title])], L('bill'))))}
                <div class="pvk-list">${t.members.filter(m => !same(m.pid, i.by)).map(m => H.row(`<span style="flex:1">${H.party(pt(m.pid))}</span><div class="pp-seg">${['yes', 'maybe', 'no'].map(v => `<button type="button" data-a="pos" data-v="${t.id}|${i.id}|${m.pid}|${v}" class="${(i.pos[m.pid] || 'maybe') === v ? 'on' : ''}" aria-pressed="${(i.pos[m.pid] || 'maybe') === v}">${esc(L('v_' + v))}</button>`).join('')}</div>`)).join('')}</div>
                ${H.txt(`${path}items/${n}/note`, i.note || '', L('noteT'), L('notePh'))}${H.row(['agreed', 'dropped', 'open'].filter(s => s !== i.status).map(s => H.btn('item', L('do_' + s), '', `${t.id}|${i.id}|${s}`)).join(''))}</div>`).join('') + H.row(`<input class="nw-in nw-grow" type="text" id="cpItem_${t.id}" placeholder="${esc(L('itemPh'))}" aria-label="${esc(L('item'))}" data-enter="addItem">${H.btn('addItem', L('addItem'), '', t.id)}`))}
            ${t.type === 'bills' ? '' : H.sec(L('postsT'), (t.posts.length ? t.posts.map((x, n) => H.post(`<input class="nw-in" title="${esc(x.title)}" type="text" value="${esc(x.title)}" data-set="${path}posts/${n}/title" aria-label="${esc(L('post'))}"><select class="nw-in" data-set="${path}posts/${n}/pid" aria-label="${esc(x.title)} ${esc(C('party'))}">${mo.map(([k, l]) => `<option value="${esc(k)}" ${same(k, x.pid) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><input class="nw-in nw-grow" type="text" list="pvNames" value="${esc(x.name || '')}" placeholder="${esc(L('postName'))}" data-set="${path}posts/${n}/name" aria-label="${esc(x.title)} ${esc(L('postName'))}">${H.x('delPost', t.id + '|' + x.id)}`)).join('') + shareTable(t) : H.dim(L('noPosts'))) + H.row((t.posts.length ? '' : H.btn('basePosts', L('basePosts'), '', t.id)) + H.btn('addPost', L('addPost'), '', t.id) + (t.posts.length ? H.btn('share', L('share'), '', t.id) : '')))}
            ${H.sec(L('endT'), (bl.length ? H.dim(L('blocked') + ' ' + bl.join(' · ')) : H.dim(L('ready'))) + (t.type === 'bills' ? '' : H.row(H.check(path + 'rule', t.rule, L('rule')) + H.check(path + 'cabinet', t.cabinet, L('cabinet')))) + H.row((t.status === 'paused' ? H.btn('resume', L('resume'), 'nw-primary', t.id) : H.btn('round', L('doRound'), '', t.id) + H.btn('settle', L('settle'), 'nw-primary', t.id) + H.btn('pause', L('pause'), '', t.id)) + H.btn('break', L('break'), 'nw-danger', t.id)))}
            ${t.hist.length ? H.sec(L('histT'), t.hist.slice(0, 20).map(h => `<div class="nw-dim">${esc(L('round', { n: h.n }))} — ${esc(h.text)}</div>`).join('')) : ''}</details>`;
    }
    const shareTable = t => { const all = seats(t.members.map(m => m.pid)) || 1, n = t.posts.length; return H.table([C('party'), L('seatShare'), L('postShare')], t.members.map(m => { const c = t.posts.filter(p => same(p.pid, m.pid)).length; return [H.party(pt(m.pid)), r1(seats([m.pid]) / all * 100) + '%', `${c} (${r1(c / n * 100)}%)`]; })); };
    const kept = x => { const d = x.items.filter(i => i.status !== 'todo'); return { done: x.items.filter(i => i.status === 'kept').length, broken: x.items.filter(i => i.status === 'broken').length, all: x.items.length, judged: d.length }; };
    function pactCard(x) {
        const k = kept(x), on = x.status === 'live', c = coalitions.find(y => y.id === x.coal), lost = on && x.type !== 'bills' && c && c.isRuling && seats(x.members) < need();
        return `<details class="pp-card pvk-card" data-k="p${x.id}" ${on && D().pacts[0] === x ? 'open' : ''}><summary>${esc(x.title)} ${on ? H.badge(L('live'), 'good') : H.badge(L('why_' + x.why), 'bad')} <span class="nw-dim">${esc(P.dateText(x.start))}${x.end ? ' – ' + esc(P.dateText(x.end)) : ''}</span></summary>
            ${H.stat([[L('keptN'), `${k.done}/${k.all}`], [L('brokenN'), fmt(k.broken)]])}${mathBar(x.members)}${lost ? H.card(H.dim(L('lost')) + H.row(H.btn('nc', L('toNc')) + H.btn('snap', L('toSnap')) + H.btn('redo', L('redo'), 'nw-primary', x.id))) : ''}
            ${H.sec(L('trustT'), Object.entries(x.trust).map(([id, v]) => `<div class="cp-mem">${H.meter(v, pn(id), v < 25 ? 'bad' : v < 50 ? 'mid' : 'good')}${on ? H.row(H.btn('leave', L('leave'), 'nw-danger', x.id + '|' + id)) : ''}</div>`).join(''))}
            ${H.sec(L('promT'), x.items.length ? x.items.map(i => `<div class="cp-item">${H.row(`<span style="flex:1">${esc(i.text)}</span>${H.badge(L('pr_' + i.status), i.status === 'kept' ? 'good' : i.status === 'broken' ? 'bad' : '')}`)}<div class="nw-dim">${esc(L('k_' + i.kind))} · ${esc(pn(i.by))}${i.due ? ' · ' + esc(L('until', { d: P.dateText(i.due) })) : ''}${i.note ? ' · ' + esc(i.note) : ''}</div>${on ? H.row((i.status === 'todo' ? (i.kind !== 'policy' && !P.billOf(i.billId) ? H.btn('toBill', L('toBill'), '', x.id + '|' + i.id) : i.billId ? H.btn('goVote', C('vote'), '', i.billId) : '') + H.btn('mark', L('do_kept'), '', `${x.id}|${i.id}|kept`) + H.btn('mark', L('do_broken'), '', `${x.id}|${i.id}|broken`) : H.btn('mark', L('do_undo'), '', `${x.id}|${i.id}|todo`))) : ''}</div>`).join('') : H.dim(L('noItems')))}
            ${H.row(H.btn('doc', L('doc'), '', x.id) + (on ? H.btn('redo', L('redo'), '', x.id) + H.btn('reshuffle', L('reshuffle')) + H.btn('endPact', L('endPact'), 'nw-danger', x.id) : H.btn('delPact', C('remove'), 'nw-danger', x.id)))}</details>`;
    }
    // 합의서
    const docRows = x => ({ title: x.title, sub: `${L('t_' + x.type)} · ${P.dateText(x.start)}`, sections: [{ title: L('membersT'), lines: x.members.map(i => ({ l: pn(i), r: `${seats([i])}${same(i, x.lead) ? ' · ' + L('lead') : ''}`, color: (pt(i) || {}).color })) }, { title: L('itemsT'), lines: x.items.map((i, n) => `${n + 1}. ${i.text}${i.note ? ` — ${i.note}` : ''}${i.due ? ` (${L('until', { d: P.dateText(i.due) })})` : ''}`) }, ...(x.posts.length ? [{ title: L('postsT'), lines: x.posts.filter(p => p.pid).map(p => ({ l: p.title, r: `${pn(p.pid)}${p.name ? ' · ' + p.name : ''}`, color: (pt(p.pid) || {}).color })) }] : [])] });
    const docHtml = x => { const d = docRows(x); return `<h3>${esc(d.title)}</h3><div class="nw-dim">${esc(d.sub)}</div>${d.sections.map(s => `<section class="pvk-sec"><div class="nw-sec">${esc(s.title)}</div>${s.lines.map(l => (typeof l === 'string' ? `<div>${esc(l)}</div>` : `<div class="cp-dl">${H.dot(l.color)}<span>${esc(l.l)}</span><b>${esc(l.r)}</b></div>`)).join('')}</section>`).join('')}`; };
    const page = x => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(x.title)}</title><style>body{font-family:sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.7;color:#111}h3{font-size:1.6rem;margin:0}section{border-top:1px solid #ccc;margin-top:20px;padding-top:12px}.nw-sec{font-weight:bold;margin-bottom:6px}.nw-dim{color:#666}.cp-dl{display:flex;gap:8px;align-items:center}.cp-dl span{min-width:140px;color:#555}.cp-dl b{font-weight:normal}.pp-dot{display:inline-block;width:10px;height:10px}</style></head><body>${docHtml(x)}</body></html>`;

    const parts = v => v.split('|'), itemOf = v => { const [t, i] = parts(v); return talk(t).items.find(x => same(x.id, i)); };
    const M = P.module({
        key: 'compact', text: 'sim.compact.', main: 'setup', sub: 'compact', after: 'subTabCoalition', fresh, views: ['talks', 'pacts', 'log'], view, count: v => (v === 'talks' ? D().talks.filter(t => t.status === 'open').length : v === 'pacts' ? live().filter(x => Object.values(x.trust).some(t => t < 25)).length : 0), day, lock: 'government', play: () => true, head: () => P.namesList(),
        clean(d) { d.talks = arr(d.talks).filter(t => t && t.id).map(t => ({ round: 0, status: 'open', ...t, members: arr(t.members), items: arr(t.items).map(i => ({ ...i, pos: obj(i.pos) })), posts: arr(t.posts), hist: arr(t.hist) })); d.pacts = arr(d.pacts).filter(t => t && t.id).map(t => ({ status: 'live', ...t, members: arr(t.members).map(String), items: arr(t.items), posts: arr(t.posts), trust: obj(t.trust) })); },
        changed(path, val) { const m = path.match(/^d\/talks\/#([^/]+)\/lead$/); if (m && val) join(talk(m[1]), val); },
        bill: { item(a, ok, b) { const x = pact(a.pact), i = x && x.items.find(y => same(y.id, a.item)); if (i && i.status === 'todo') { mark(x, i, ok ? 'kept' : 'broken'); M.done(); } if (!i && b) M.log('promise', b.title); } },
        on: {
            new(v) { newTalk({ type: v }); }, delTalk(v) { D().talks = D().talks.filter(t => !same(t.id, v)); }, reopen(v) { const t = talk(v); t.status = 'open'; }, inTalk(v) { const [t, p] = parts(v); join(talk(t), p); }, outTalk(v) { const [t, p] = parts(v), x = talk(t); x.members = x.members.filter(m => !same(m.pid, p)); x.posts.forEach(q => { if (same(q.pid, p)) q.pid = ''; }); },
            addItem(v) { const i = document.getElementById('cpItem_' + v), s = i.value.trim(); if (!s) { showCustomAlert(L('needItem')); return false; } talk(v).items.push({ id: newId('i'), text: s.slice(0, 160), kind: 'policy', by: talk(v).lead, pos: {}, status: 'open', note: '', due: null, billId: '' }); i.value = ''; }, delItem(v) { const [t, i] = parts(v); talk(t).items = talk(t).items.filter(x => !same(x.id, i)); },
            pos(v) { const [, , p, x] = parts(v); itemOf(v).pos[p] = x; }, item(v) { itemOf(v).status = parts(v)[2]; },
            basePosts(v) { const t = talk(v), have = cabinetMembers.map(m => m.position).filter(Boolean); t.posts = [{ id: 'pm', title: L('pmPost'), pid: t.lead, name: '' }, ...(have.length ? have : MIN.map(k => L('m_' + k))).slice(0, 40).map(x => ({ id: newId('q'), title: x, pid: '', name: '' }))]; share(t); }, addPost(v) { talk(v).posts.push({ id: newId('q'), title: L('newPost'), pid: '', name: '' }); }, delPost(v) { const [t, i] = parts(v); talk(t).posts = talk(t).posts.filter(x => !same(x.id, i)); }, share(v) { share(talk(v)); },
            round(v) { round(talk(v)); }, pause(v) { const t = talk(v); t.status = 'paused'; M.log('talk', L('l_paused', { title: t.title })); }, resume(v) { talk(v).status = 'open'; }, break(v) { const t = talk(v); close(t, 'broken'); },
            settle(v) { const t = talk(v), bl = blockers(t), run = () => { const x = settle(t); M.ui.view = 'pacts'; M.ui.doc = x.id; M.render(); M.showDisp(); }; if (t.members.length < 2) { showCustomAlert(L('bTwo')); return false; } if (bl.length) showCustomConfirm(L('forceAsk', { why: bl.join('\n') }), run); else run(); return false; },
            mark(v) { const [x, i, s] = parts(v), q = pact(x); mark(q, q.items.find(y => same(y.id, i)), s); }, toBill(v) { const [x, i] = parts(v), q = pact(x), it = q.items.find(y => same(y.id, i)), con = it.kind === 'constitution'; it.billId = P.bill('compact', 'item', { pact: x, item: i }, { title: it.text, content: it.note || q.title, kind: con ? 'constitution' : 'law', threshold: con ? 2 / 3 : .5, tags: [L('k_' + it.kind)] }).id; },
            goVote(v) { if (typeof selectBillForVote === 'function') selectBillForVote(v); switchSubTab('law', 'vote'); return false; }, leave(v) { const [x, p] = parts(v); showCustomConfirm(L('leaveAsk', { p: pn(p) }), () => { leave(pact(x), p); M.done(); }); return false; }, endPact(v) { showCustomConfirm(L('endAsk'), () => { end(pact(v), 'ended'); M.done(); }); return false; }, delPact(v) { D().pacts = D().pacts.filter(x => !same(x.id, v)); }, // eslint-disable-line no-undef
            redo(v) { const x = pact(v), t = newTalk({ type: x.type, title: L('again', { title: x.title }), lead: x.lead, posts: P.copy(x.posts), items: x.items.filter(i => i.status !== 'kept').map(i => ({ id: newId('i'), text: i.text, kind: i.kind, by: i.by, pos: {}, status: 'open', note: i.note, due: null, billId: '' })) }); x.members.forEach(p => join(t, p)); if (x.status === 'live') end(x, 'ended'); M.ui.view = 'talks'; },
            nc() { submitNoConfidenceBill(); return false; }, snap() { switchMainTab('election'); elecSwitchSub('overview'); return false; }, reshuffle() { switchSubTab('cabinet', 'cabinetmembers'); return false; }, doc(v) { M.ui.doc = v; M.showDisp(); return false; },
            html(v) { const x = pact(v); P.save(`${P.fileBase()}_${x.title}.html`, page(x), 'text/html;charset=utf-8'); return false; }, png(v) { const x = pact(v); P.cardImage(`${x.title}.png`, docRows(x)); return false; }, pick(v) { M.ui.doc = v; M.drawDisp(); return false; },
        },
        disp: { draw(box) { const x = pact(M.ui.doc) || D().pacts[0]; box.innerHTML = x ? `${D().pacts.length > 1 ? `<div class="pp-seg">${D().pacts.slice(0, 12).map(p => `<button type="button" data-a="pick" data-v="${p.id}" class="${p === x ? 'on' : ''}">${esc(p.title)}</button>`).join('')}</div>` : ''}${docHtml(x)}${H.row(H.btn('html', C('html'), '', x.id) + H.btn('png', C('png'), '', x.id))}` : H.empty(L('noPact')); } },
    });
    const D = () => M.D, L = M.L;
    P.wrap('refreshUI', function (o, a) { const r = o.apply(this, a); watch(); return r; });
    P.css('.cp-math { position: relative; } .cp-half { position: absolute; left: 50%; bottom: -3px; width: 2px; height: 16px; background: var(--pv-text); } .cp-math .pp-bar { flex: 0 0 10px; } .cp-math > .nw-row { margin-bottom: 5px; } .cp-mem, .cp-item { border-bottom: 1px solid var(--pv-line); padding: 8px 0; display: flex; flex-direction: column; gap: 7px; } .cp-mem:last-child, .cp-item:last-child { border-bottom: 0; } .cp-dl { display: flex; align-items: center; gap: 4px; color: var(--pv-dim); } .cp-dl span { flex: 0 0 min(46%, 320px); } .cp-dl b { font-weight: 500; color: var(--pv-text); } .pvk-disp section > div { color: var(--pv-text); }');
    M.api = { newTalk, join, round, settle, satOf, blockers, share, mark, leave, end, live, talk, pact };
    P.rule('compact', {
        cond: { pact: v => P.cmp(live().filter(x => !v.of || v.of === 'pact_any' || x.type === v.of).length, v), pact_trust: v => { const t = live().flatMap(x => Object.values(x.trust)); return !!t.length && P.cmp(sum(t) / t.length, v); } },
        eff: { pact_trust: v => { live().forEach(x => Object.keys(x.trust).forEach(k => { x.trust[k] = clamp(x.trust[k] + num(v.value)); })); M.done(); }, break_pact: () => { const x = live()[0]; if (x) { end(x, 'collapsed'); M.done(); } } },
    });
})();
