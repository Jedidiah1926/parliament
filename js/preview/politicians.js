// ===== 정치인 (1.7.8 미리보기) — 국가 › 정치인 =====
// 국가 › 사람에 있는 인물에 평가(인지도 · 호감도 · 신뢰도), 경력, 관계, 지역 영향력, 사건을 붙인다. "경력 기록"을 켜면 자리가 바뀔 때마다 경력이 저절로 이어진다.
/* global i18n, showCustomAlert, showCustomConfirm, vacateSeat, switchSubTab, refreshUI, simulate */
(function () {
    'use strict';
    const P = window.HemiPreview; if (!P || !window.HemiPeople) return;
    const { H, C, esc, arr, obj, num, clamp, r1, same, newId, fmt } = P, HP = window.HemiPeople;
    const RATE = ['fame', 'favor', 'trust'], REL = ['ally', 'rival', 'mentor', 'family'], ST = ['active', 'retired', 'dead'], SC = ['rumour', 'probe', 'trial', 'guilty', 'cleared'];
    const fresh = () => ({ on: false, ex: {}, snap: {}, vac: [], log: [] });
    const person = id => HP.people.find(p => same(p.id, id)), nm = id => (person(id) || {}).name || '?', byName = n => HP.people.find(p => p.name && p.name === n);
    const blank = () => ({ fame: 50, favor: 50, trust: 50, status: 'active', career: [], rel: [], infl: {}, cases: [], born: '', note: '' });
    const see = id => D().ex[id] || blank(), ex = id => D().ex[id] || (D().ex[id] = blank());
    // 사람마다 지금 맡은 자리 — 자리 목록은 의석 수만큼 길어 한 번에 모은다
    function posts() { const m = {}; HP.seats().forEach(s => { const id = s.obj[s.pidKey || 'personId']; if (id != null) (m[id] || (m[id] = [])).push(s); }); return m; }
    const RANK = { cabinet: 0, speaker: 1, leader: 2, floor: 3, local: 4, district: 5, list: 6, independent: 7, extra: 1 }, top = l => l.slice().sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9));

    // ---- 경력 ----
    let lastSync = '';
    function sync(first) {
        if (!D().on) return; const m = posts(), sig = Object.entries(m).map(([id, l]) => id + l.map(s => s.key).join()).join('|'); if (!first && sig === lastSync) return; lastSync = sig; const now = P.nowKey();
        const ids = new Set([...Object.keys(m), ...Object.keys(D().snap)]);
        ids.forEach(id => { if (!person(id)) { delete D().snap[id]; return; } const was = obj(D().snap[id]), is = Object.fromEntries((m[id] || []).map(s => [s.key, s.label])), e = Object.keys(is).length || Object.keys(was).length ? ex(id) : null; if (!e) return;
            Object.keys(was).forEach(k => { if (!(k in is)) { const c = e.career.find(x => x.k === k && !x.to); if (c) c.to = now || 1; } });
            Object.keys(is).forEach(k => { if (!(k in was)) { const s = m[id].find(x => x.key === k); e.career.unshift({ id: newId('c'), k, title: is[k], from: first ? null : now, to: null, kind: s.kind, pid: String(s.partyId ?? (person(id).partyId ?? '')) }); e.career = e.career.slice(0, 80); if (!first && s.kind === 'cabinet') { e.fame = clamp(e.fame + 6); M.log('post', L('lPost', { p: nm(id), t: is[k] }), '', { id }); } } });
            if (Object.keys(is).length) D().snap[id] = is; else delete D().snap[id]; });
        M.touched = true;
    }
    function rateAll() { const m = posts(); HP.people.forEach(p => { const l = m[p.id] || [], k = l.length ? RANK[top(l)[0].kind] ?? 9 : 9, party = P.partyById(p.partyId), e = ex(p.id), key = l.map(s => s.key); e.fame = Math.round(clamp((key.includes('c:president') ? 92 : key.includes('c:pm') ? 86 : [70, 62, 68, 58, 45, 28, 22, 24, 40, 15][k] ?? 15) + (Math.random() - .5) * 14)); const base = party && P.isGov(party) ? P.appr() : 50; e.favor = Math.round(clamp(30 + base * .35 + (Math.random() - .5) * 26)); e.trust = Math.round(clamp(28 + base * .35 + (Math.random() - .5) * 26)); }); }
    const score = id => { const e = see(id); return r1(e.fame * .4 + e.favor * .35 + e.trust * .25); };

    // ---- 신상 변화 ----
    function leave(id, keys, why) {
        const m = posts()[id] || [], out = m.filter(s => !keys || keys.includes(s.key));
        out.forEach(s => { D().vac.unshift({ id: newId('v'), key: s.key, label: s.label, was: nm(id), at: P.nowKey(), kind: s.kind }); HP.unassign(s.key); }); D().vac = D().vac.slice(0, 60);
        if (out.length) M.log('leave', L(why, { p: nm(id) }), out.map(s => s.label).join(' · '), { id }); return out.length;
    }
    function setStatus(id, st) { const e = ex(id); const left = st !== 'active' && leave(id, null, 'l_' + st); if (!left && e.status !== st) M.log(st === 'active' ? 'back' : st, L(st === 'active' ? 'l_back' : 'l_' + st, { p: nm(id) }), '', { id }); e.status = st; e.since = P.nowKey(); sync(); }

    // ---- 사건 ----
    function newCase(id, o) { const e = ex(id), c = { id: newId('sc'), title: L('caseT'), sev: 2, status: 'rumour', key: P.nowKey(), ...o }; e.cases.unshift(c); hurt(id, c, 1); M.log('case', L('lCase', { p: nm(id), t: c.title }), '', { id }); return c; }
    function hurt(id, c, k) { const e = ex(id), pp = P.partyById((person(id) || {}).partyId); e.trust = clamp(e.trust - c.sev * 3 * k); e.favor = clamp(e.favor - c.sev * 2 * k); e.fame = clamp(e.fame + c.sev); if (pp) P.addProb(pp.id, -r1(c.sev * .15 * k * (.5 + e.fame / 100))); }
    function move(id, c, st) {
        if (c.status === st) return; c.status = st; c.at = P.nowKey(); if (st === 'probe' || st === 'trial') hurt(id, c, .6); if (st === 'guilty') hurt(id, c, 1.5); if (st === 'cleared') { const e = ex(id); e.trust = clamp(e.trust + c.sev * 4); e.favor = clamp(e.favor + c.sev * 2); }
        if (st === 'trial' && P.mods.court) P.mods.court.api.trial(id, c); M.log('case', L('lMove', { p: nm(id), t: c.title, s: L('sc_' + st) }), '', { id });
    }
    function day(c) {
        if (!D().on) return; sync(); if (!c.months) return;
        Object.entries(D().ex).forEach(([id, e]) => { e.cases.forEach(k => { if (k.status === 'rumour' && Math.random() < .3) move(id, k, Math.random() < .55 ? 'probe' : 'cleared'); else if (k.status === 'probe' && Math.random() < .25) move(id, k, Math.random() < .4 + k.sev * .08 ? 'trial' : 'cleared'); }); if (e.status === 'active') { e.favor = clamp(e.favor + (50 - e.favor) * .01 * c.months); e.trust = clamp(e.trust + (50 - e.trust) * .01 * c.months); } });
    }

    // ---- 화면 ----
    const faceImg = p => (p.photo ? `<img class="pl-face" src="${esc(p.photo)}" alt="">` : `<span class="pl-face pl-none" aria-hidden="true">${esc((p.name || '?').slice(0, 1))}</span>`), pickId = () => (person(M.ui.id) ? M.ui.id : null);
    const begin = () => H.card(`<div>${esc(L('beginT'))}</div>${H.row(H.btn('begin', L('begin'), 'nw-primary'))}`);
    const view = {
        list() {
            const all = HP.people; if (!all.length) return begin(); const m = posts(), q = (M.ui.q || '').trim().toLowerCase(), pf = M.ui.party || '', s = M.ui.sort || 'score';
            const l = all.filter(p => (!q || (p.name || '').toLowerCase().includes(q)) && (!pf || same(p.partyId, pf))).map(p => ({ p, v: s === 'name' ? 0 : s === 'score' ? score(p.id) : see(p.id)[s] })).sort((a, b) => b.v - a.v || String(a.p.name).localeCompare(String(b.p.name)));
            return (D().on ? '' : begin()) + H.grid(H.txt('u/q', M.ui.q || '', L('find')) + H.sel('u/party', pf, [['', C('all')], ...P.realParties().map(x => [x.id, x.name])], C('party')) + H.sel('u/sort', s, ['score', ...RATE, 'name'].map(k => [k, L('r_' + k)]), L('sort'))) + H.row(H.btn('rate', L('rate')))
                + `<div class="pvk-list">${l.slice(0, 60).map(({ p }) => { const e = see(p.id), pt = P.partyById(p.partyId), t = top(m[p.id] || [])[0]; return `<button type="button" class="pl-row" data-a="open" data-v="${esc(p.id)}">${faceImg(p)}<span class="pl-main"><b>${esc(p.name || '—')}</b><small>${[pt ? H.dot(pt.color) + esc(pt.abbr || pt.name) : '', t ? esc(t.label) : '', e.status !== 'active' ? esc(L('st_' + e.status)) : ''].filter(Boolean).join(' · ')}</small></span><span class="pl-sc" title="${esc(RATE.map(k => `${L('r_' + k)} ${Math.round(e[k])}`).join(' · '))}">${score(p.id)}</span></button>`; }).join('')}</div>${l.length > 60 ? H.dim(L('more', { n: fmt(l.length - 60) })) : ''}`;
        },
        person() {
            const id = pickId(); if (!id) return H.empty(L('pick'), H.btn('list', L('toList'), 'nw-primary')); const p = person(id), e = see(id), has = !!D().ex[id], path = 'd/ex/' + id, m = posts()[id] || [], pt = P.partyById(p.partyId), others = HP.people.filter(x => x.id !== p.id);
            if (!has) D().ex[id] = e; // 입력 칸이 가리킬 자리 — 손대지 않으면 아래에서 지운다
            const html = H.card(`<div class="pl-top">${faceImg(p)}<div><b>${esc(p.name || '—')}</b><div class="nw-dim">${H.party(pt)}</div><div class="nw-dim">${m.length ? esc(top(m).map(s => s.label).join(' · ')) : esc(L('noPost'))}</div></div></div>${H.row(H.btn('disp', L('showCard')) + (e.status === 'active' ? H.btn('st', L('do_retired'), '', id + '|retired') + H.btn('st', L('do_dead'), 'nw-danger', id + '|dead') : H.badge(L('st_' + e.status), 'bad') + H.btn('st', L('do_active'), '', id + '|active')))}`)
                + H.sec(L('rateT'), RATE.map(k => H.slide(`${path}/${k}`, L('r_' + k), Math.round(e[k]))).join('') + H.grid(H.txt(path + '/born', e.born, L('born'), '1970-05-01') + H.area(path + '/note', e.note, C('note'), 2)))
                + H.sec(L('postT'), m.length ? m.map(s => H.row(`<span style="flex:1">${esc(s.label)}</span>${H.btn('resign', L('resign'), 'nw-danger', id + '|' + s.key)}`)).join('') : H.dim(L('noPost')))
                + H.sec(L('caseH'), H.row(`<input class="nw-in nw-grow" type="text" id="plCase" placeholder="${esc(L('casePh'))}" aria-label="${esc(L('caseH'))}" data-enter="addCase"><select class="nw-in" id="plSev" aria-label="${esc(L('sev'))}">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === 2 ? 'selected' : ''}>${esc(L('sevN', { n }))}</option>`).join('')}</select>${H.btn('addCase', C('add'), '', id)}`) + e.cases.map(c => H.card(`${H.row(`<b>${esc(c.title)}</b>${H.badge(L('sc_' + c.status), c.status === 'guilty' ? 'bad' : c.status === 'cleared' ? 'good' : 'mid')}<span style="flex:1"></span>${H.x('delCase', id + '|' + c.id)}`)}${H.row(SC.filter(s => s !== c.status).map(s => H.btn('case', L('sc_' + s), '', `${id}|${c.id}|${s}`)).join(''))}`)).join(''))
                + H.sec(L('relT'), H.row(`<input class="nw-in nw-grow" type="text" id="plRel" list="pvNames" placeholder="${esc(L('relPh'))}" aria-label="${esc(L('relT'))}" data-enter="addRel"><select class="nw-in" id="plRelK" aria-label="${esc(L('relKind'))}">${REL.map(k => `<option value="${k}">${esc(L('rel_' + k))}</option>`).join('')}</select>${H.btn('addRel', C('add'), '', id, !others.length)}`) + e.rel.map(r => H.row(`<span style="flex:1">${esc(nm(r.to))} ${H.badge(L('rel_' + r.kind), r.kind === 'rival' ? 'bad' : r.kind === 'ally' ? 'good' : '')}</span>${H.btn('open', L('open'), '', r.to)}${H.x('delRel', id + '|' + r.to)}`)).join(''))
                + H.sec(L('inflT'), H.dim(L('inflHint')) + H.row(`<select class="nw-in nw-grow" id="plArea" aria-label="${esc(L('inflT'))}">${P.areas().map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('')}</select>${H.btn('addInf', C('add'), '', id)}`) + Object.entries(e.infl).map(([a, v]) => H.row(`<div style="flex:1">${H.slide(`${path}/infl/${a}`, (P.areas().find(x => x.id === a) || {}).name || a, v)}</div>${H.x('delInf', id + '|' + a)}`)).join(''))
                + H.sec(L('carT'), H.row(`<input class="nw-in nw-grow" type="text" id="plCar" placeholder="${esc(L('carPh'))}" aria-label="${esc(L('carT'))}" data-enter="addCar"><input class="nw-in" type="text" id="plFrom" placeholder="${esc(L('from'))}" aria-label="${esc(L('from'))}"><input class="nw-in" type="text" id="plTo" placeholder="${esc(L('to'))}" aria-label="${esc(L('to'))}">${H.btn('addCar', C('add'), '', id)}`) + (e.career.length ? timeline(e, id) : H.dim(D().on ? L('noCar') : L('carOff'))));
            if (!has) delete D().ex[id]; return html;
        },
        vacancy() { const l = D().vac; return l.length ? H.dim(L('vacHint')) + l.map(v => H.card(`<div>${esc(v.label)}</div><div class="nw-dim">${esc(L('was', { p: v.was, d: P.dateText(v.at) }))}</div>${H.row(`<input class="nw-in nw-grow" type="text" id="plv_${v.id}" list="pvNames" placeholder="${esc(L('nextPh'))}" aria-label="${esc(L('next'))}" data-enter="fill">${H.btn('fill', L('fill'), 'nw-primary', v.id)}${v.kind === 'district' ? H.btn('byel', L('byel'), '', v.id) : ''}${H.x('delVac', v.id)}`)}`)).join('') : H.empty(L('noVac')); },
        log() { const l = D().log.slice().reverse().slice(0, 150); return l.length ? H.log(l) : H.empty(L('noLog')); },
    };
    const when = k => (!k || k === 1 ? '' : P.strOf(k)), span = c => (c.from || c.to ? `${when(c.from) || '?'} – ${c.to ? when(c.to) || '?' : L('now')}` : c.to === null ? L('sinceStart') : '');
    const timeline = (e, id) => `<div class="pl-tl">${e.career.slice(0, 40).map(c => `<div class="${c.to ? '' : 'on'}"><small>${esc(span(c))}</small><span>${esc(c.title)}</span>${id ? H.x('delCar', id + '|' + c.id) : ''}</div>`).join('')}</div>`;
    const cardData = id => { const p = person(id), e = see(id), pt = P.partyById(p.partyId); return { title: p.name || '—', sub: [pt && pt.name, e.born, L('st_' + e.status)].filter(Boolean).join(' · '), sections: [{ title: L('rateT'), lines: RATE.map(k => ({ l: L('r_' + k), r: String(Math.round(e[k])) })) }, ...(e.career.length ? [{ title: L('carT'), lines: e.career.slice(0, 30).map(c => ({ l: span(c) || '–', r: c.title })) }] : []), ...(e.rel.length ? [{ title: L('relT'), lines: e.rel.map(r => ({ l: L('rel_' + r.kind), r: nm(r.to) })) }] : []), ...(e.cases.length ? [{ title: L('caseH'), lines: e.cases.map(c => ({ l: L('sc_' + c.status), r: c.title })) }] : [])] }; };

    const parts = v => { const i = v.indexOf('|'); return [v.slice(0, i), v.slice(i + 1)]; };
    const M = P.module({
        key: 'politicians', main: 'nation', sub: 'politicians', after: 'subTabPeople', fresh, views: ['list', 'person', 'vacancy', 'log'], view, count: v => (v === 'vacancy' ? D().vac.length : 0), day, head: () => P.namesList(),
        clean(d) { d.on = !!d.on; d.snap = obj(d.snap); d.vac = arr(d.vac); d.ex = Object.fromEntries(Object.entries(obj(d.ex)).map(([k, e]) => [k, { ...blank(), ...obj(e), career: arr(e.career), rel: arr(e.rel), cases: arr(e.cases), infl: obj(e.infl) }])); lastSync = ''; },
        changed(path) { const m = path.match(/^d\/ex\/([^/]+)/); if (m && !D().ex[m[1]]) D().ex[m[1]] = blank(); },
        on: {
            begin() { if (!HP.people.length) HP.importFromSeats(); D().on = true; sync(true); rateAll(); M.log('begin', L('lBegin', { n: fmt(HP.people.length) })); }, rate() { rateAll(); }, open(v) { M.ui.id = v; M.ui.view = 'person'; M.render(); M.drawDisp(); return false; }, list() { M.ui.view = 'list'; M.render(); return false; }, disp() { M.showDisp(); return false; }, png(v) { P.cardImage(`${nm(v)}.png`, cardData(v)); return false; },
            st(v) { const [id, s] = parts(v), go = () => { setStatus(id, s); M.done(); }; if (s === 'active') { go(); return false; } showCustomConfirm(L('ask_' + s, { p: nm(id) }), go); return false; }, resign(v) { const [id, k] = parts(v); leave(id, [k], 'l_resign'); sync(); },
            addCase(v) { const i = document.getElementById('plCase'); newCase(v, { title: i.value.trim().slice(0, 100) || L('caseT'), sev: +document.getElementById('plSev').value }); i.value = ''; }, delCase(v) { const [id, c] = parts(v); ex(id).cases = ex(id).cases.filter(x => !same(x.id, c)); }, case(v) { const [id, r] = parts(v), [c, s] = parts(r); move(id, ex(id).cases.find(x => same(x.id, c)), s); },
            addRel(v) { const t = byName(document.getElementById('plRel').value.trim()), k = document.getElementById('plRelK').value; if (!t || same(t.id, v)) { showCustomAlert(L('noSuch')); return false; } [[v, t.id], [t.id, v]].forEach(([a, b]) => { const e = ex(a); e.rel = [...e.rel.filter(r => !same(r.to, b)), { to: b, kind: k }]; }); document.getElementById('plRel').value = ''; }, delRel(v) { const [a, b] = parts(v); [[a, b], [b, a]].forEach(([x, y]) => { ex(x).rel = ex(x).rel.filter(r => !same(r.to, y)); }); },
            addInf(v) { ex(v).infl[document.getElementById('plArea').value] = 60; }, delInf(v) { const [id, a] = parts(v); delete ex(id).infl[a]; }, addCar(v) { const t = document.getElementById('plCar').value.trim(); if (!t) return false; ex(v).career.unshift({ id: newId('c'), k: '', title: t.slice(0, 100), from: P.keyOf(document.getElementById('plFrom').value), to: P.keyOf(document.getElementById('plTo').value) || 1, kind: 'manual', pid: '' }); document.getElementById('plCar').value = ''; }, delCar(v) { const [id, c] = parts(v); ex(id).career = ex(id).career.filter(x => !same(x.id, c)); },
            fill(v) { const x = D().vac.find(y => same(y.id, v)), n = document.getElementById('plv_' + v).value.trim(), t = byName(n); if (!t) { showCustomAlert(L('noSuch')); return false; } HP.assign(t.id, x.key); D().vac = D().vac.filter(y => y !== x); M.log('fill', L('lFill', { p: t.name, t: x.label }), '', { id: t.id }); sync(); }, delVac(v) { D().vac = D().vac.filter(y => !same(y.id, v)); },
            byel(v) { const x = D().vac.find(y => same(y.id, v)), [, ch, ...k] = x.key.split(':'); vacateSeat(ch, k.join(':')); switchSubTab('setup', 'members'); return false; },
        },
        disp: { draw(box) { const id = pickId() || (HP.people[0] || {}).id; if (!id) { box.innerHTML = H.empty(L('pick')); return; } const p = person(id), e = see(id), pt = P.partyById(p.partyId); box.innerHTML = `<div class="pl-top pl-big">${faceImg(p)}<div><h3>${esc(p.name || '—')}</h3><div>${H.party(pt)}</div><div class="nw-dim">${esc([e.born, L('st_' + e.status)].filter(Boolean).join(' · '))}</div></div></div>${RATE.map(k => H.meter(e[k], L('r_' + k), e[k] < 35 ? 'bad' : e[k] < 55 ? 'mid' : 'good')).join('')}${e.career.length ? H.sec(L('carT'), timeline(e)) : ''}${e.rel.length ? H.sec(L('relT'), H.row(e.rel.map(r => H.btn('open', `${nm(r.to)} · ${L('rel_' + r.kind)}`, '', r.to)).join(''))) : ''}${H.row(H.btn('png', C('png'), '', id))}`; } },
    });
    const D = () => M.D, L = M.L;
    P.wrap('refreshUI', function (o, a) { const r = o.apply(this, a); sync(); return r; });
    P.css('.pl-row { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; font: inherit; color: var(--pv-text); background: none; border: 0; border-bottom: 1px solid var(--pv-line); padding: 6px 2px; cursor: pointer; } .pl-row:hover { background: var(--pv-soft); } .pvk-list:has(> .pl-row) { gap: 0; } .pl-face { width: 34px; height: 42px; object-fit: cover; flex: 0 0 auto; } .pl-none { display: grid; place-items: center; background: var(--pv-line); color: var(--pv-dim); } .pl-main { flex: 1; min-width: 0; display: flex; flex-direction: column; } .pl-main b { font-weight: 600; } .pl-main small { color: var(--pv-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .pl-sc { font-variant-numeric: tabular-nums; font-weight: 600; } .pl-top { display: flex; gap: 12px; align-items: center; } .pl-top b { color: var(--pv-text); font-size: 1rem; } .pl-big .pl-face { width: 74px; height: 92px; font-size: 1.6rem; } .pl-big { color: var(--pv-text); } .pl-tl { border-left: 2px solid var(--pv-line); margin-left: 5px; } .pl-tl > div { position: relative; padding: 5px 0 5px 16px; display: grid; grid-template-columns: 1fr auto; color: var(--pv-text); font-size: .84rem; } .pl-tl > div::before { content: ""; position: absolute; left: -6px; top: 11px; width: 10px; height: 10px; border-radius: 50%; background: var(--pv-line); } .pl-tl > .on::before { background: #3ecf8e; } .pl-tl small { grid-column: 1; color: var(--pv-dim); font-size: .72rem; } .pl-tl span { grid-column: 1; } .pl-tl .nw-x { grid-column: 2; grid-row: 1 / 3; align-self: center; }');
    M.api = { person, see, ex, score, newCase, move, setStatus, leave, sync, byName, posts };
    P.rule('politicians', { cond: { politician: v => { const p = byName(v.name); return !!p && P.cmp(see(p.id)[RATE.includes(v.of) ? v.of : 'fame'], v); } }, eff: { politician: v => { const p = byName(v.name); if (!p) return; const e = ex(p.id), k = RATE.includes(v.of) ? v.of : 'fame'; e[k] = clamp(e[k] + num(v.value)); M.done(); } } });
})();
