// ===== 이슈 (1.7.9 미리보기) — 여론 › 이슈 =====
// 나라 형편에 맞는 이슈가 터지고, 정부가 어떻게 대처할지 고른다. 고르면 정당 지지율 · 국정 지지율 · 경제가 바로 움직이고, 얼마 뒤 통했는지 드러난다.
// 행동 연동(js/preview/reaction.js)의 세이브 칸 · 기록 · 정당 성향 화면도 여기서 맡는다. 이슈의 규칙은 js/preview/issue-list.js.
//   이슈: { id, kind, key, until, ctx, st: open(대처 기다림) · bill(법안 심의) · wait(결과 기다림), pick, due, stand: { 정당: 고른 대처 번호 } }
/* global i18n, cabinetMembers, simulate, refreshUI, renderCabinetDisplay */
(function () {
    'use strict';
    const P = window.HemiKit, R = window.HemiReaction, LIST = window.HemiIssueList; if (!P || !R || !LIST) return;
    const { H, esc, arr, obj, num, sum, clamp, r1, same, newId, signed } = P, BY = Object.fromEntries(LIST.map(d => [d.id, d])), T = (k, v) => i18n('pv.iss.' + k, v);
    const RATE = [0, .3, .7, 1.5], MOST = [0, 1, 2, 4], DIRS = [-.8, 0, .8], POPS = [-.4, 0, .4], MAXOPT = 4;
    const fresh = () => ({ re: R.fresh(), live: [], past: [], own: [], freq: 2, auto: false, popup: true });

    // ---- 이슈 하나 ----
    const defOf = x => (x.def ? { id: x.kind, w: () => 0, own: x.def, opts: x.def.opts.map((o, i) => [String(i), DIRS[o.x], DIRS[o.y], POPS[o.p], {}, .55]) } : BY[x.kind]);
    const titleOf = x => (x.def ? x.def.title : T(x.kind, x.ctx)), descOf = x => (x.def ? x.def.desc : T(x.kind + '_d', x.ctx)), optName = (x, i) => { if (i === -1) return L('ignored'); const d = defOf(x), o = d.opts[i]; return !o ? '?' : x.def ? x.def.opts[i].t : T(`${x.kind}_${o[0]}`, x.ctx); };
    const opt = (x, i) => { const o = defOf(x).opts[i]; return o ? { dir: [o[1], o[2]], pop: o[3], fx: o[4] || {}, ok: o[5], x: o[6] || {} } : null; }, find = id => D().live.find(x => same(x.id, id));
    const heat = x => { const n = P.nowKey(); return n && x.st === 'open' ? clamp(45 + 55 * P.between(x.key, n) / Math.max(1, P.between(x.key, x.until))) : 45; }, size = x => .8 + heat(x) / 250;
    const act = (x, i, k = 1) => { const o = opt(x, i); return { by: 'gov', dir: o.dir, pop: o.pop, size: size(x) * (o.x.bill ? .5 : 1) * k }; };
    // 정당마다 어느 대처를 미는지 — 성향에 가장 맞는 것. 직접 정한 것이 먼저고, 여당은 정부가 고른 것을 따른다
    const favor = (p, x) => { const d = defOf(x); let best = 0, top = -9; d.opts.forEach((_, i) => { const o = opt(x, i), v = R.fit(p, o.dir) + o.pop * .3; if (v > top) { top = v; best = i; } }); return best; };
    const standOf = (x, p) => (x.stand[p.id] != null && opt(x, x.stand[p.id]) ? x.stand[p.id] : x.pick != null && x.pick >= 0 && P.isGov(p) ? x.pick : favor(p, x));

    const year = () => { const k = P.nowKey(); return k ? Math.floor(k / 10000) : new Date().getFullYear(); }, civil = () => P.mods.civil, posts = () => arr(cabinetMembers).filter(m => m.name && m.position);
    const scene = () => ({ e: P.econ(), y: year(), appr: P.appr(), tension: civil() ? num(civil().D.tension) + civil().api.risk() * .3 : 0, area: P.areas()[0].unit !== 'nation', post: posts().length > 0, party: !!R.chief() });
    const any = l => l[Math.floor(Math.random() * l.length)];
    function context(d) {
        if (d.need === 'area') { const l = P.areas(); return { area: any(l).name }; } if (d.need === 'post') { const m = any(posts()); return m ? { name: m.name, post: m.position, cid: m.id } : null; }
        if (d.need === 'party') { const p = R.chief(); return p ? { party: p.name, pid: p.id } : null; } return {};
    }
    // 이슈를 일으킨다 — 이미 있는 이슈면 그대로 둔다
    function raise(kind, own, key) {
        const d = own || BY[kind], k = key || P.nowKey(); if (!d || !k || (!own && D().live.some(x => x.kind === kind))) return null; const ctx = own ? {} : context(d); if (!ctx) return null;
        const x = { id: newId('is'), kind: own ? 'own' : kind, key: k, until: P.keyAdd(k, own ? 45 : 35 + Math.floor(Math.random() * 20)), ctx, st: 'open', stand: {}, ...(own ? { def: P.copy(own) } : {}) }; D().live.push(x); M.log('start', titleOf(x), '', { iid: x.id }); M.touched = true; return x;
    }

    // 국정 지지율 — 이미 낮으면 덜 내려가고, 이미 높으면 덜 올라간다
    const approve = v => { if (v < 0) P.wearAppr(v); else P.addAppr(r1(v * clamp((100 - P.appr()) / 55, .15, 1))); };
    // 이슈가 부른 시위 — 한꺼번에 둘까지, 두 달쯤 지나면 흩어진다 (그 전에 대응하면 그대로 따른다)
    const crowds = () => civil().api.active().filter(p => p.iss != null);
    function takeStreet(x) { if (civil() && P.nowKey() && crowds().length < 2) civil().api.start({ name: L('protest', { t: titleOf(x) }), kind: 'rally', goal: 'policy', demand: titleOf(x), mood: 60, iss: x.id }); }
    function goHome(k) { if (civil()) crowds().filter(p => !p.start || P.between(p.start, k) > 60).forEach(p => civil().api.end(p, 'faded')); }

    // ---- 대처 ----
    const HARM = { debt: 1, unemp: 1, infl: 1 };
    // 나쁜 쪽은 고르자마자, 좋은 쪽은 통했을 때 나타난다
    function effects(fx, when) { R.quietly(() => Object.entries(fx).forEach(([k, v]) => { const bad = HARM[k] ? v > 0 : v < 0; if (k === 'tension') { if (when === 'now' && civil()) civil().D.tension = clamp(num(civil().D.tension) + v); return; } if (k === 'rate') { const e = window.HemiEconomy && HemiEconomy.state; if (when === 'now' && e && !e.settings.indep) P.addEcon('rate', v); return; } if (bad === (when === 'now')) P.addEcon(k, v); })); }
    function choose(x, i, key) {
        const o = opt(x, i), k = key || P.nowKey(); if (!o || x.st !== 'open') return false; const a = act(x, i), name = optName(x, i); x.pick = i; x.at = k;
        const e = R.once('issue:' + x.id, a, '', {}, { title: `${titleOf(x)} — ${name}`, ...(key ? { key } : {}) }); x.e = e ? P.copy(e.e) : {}; approve(o.pop * 1.6 * (o.x.bill ? .5 : 1));
        if (o.x.unity) unity(x.ctx.pid, o.x.unity); if (o.x.fire) sack(x);
        if (o.x.bill) { const b = P.bill('issues', 'law', { iid: x.id }, { title: L('billT', { t: name }), content: `${titleOf(x)}\n${descOf(x)}` }); x.st = 'bill'; x.billId = b.id; } else { effects(o.fx, 'now'); x.st = 'wait'; x.due = P.keyAdd(k, 25 + Math.floor(Math.random() * 40)); }
        M.log('pick', `${titleOf(x)} — ${name}`, '', { iid: x.id }); M.touched = true; return true;
    }
    function unity(pid, v) { const s = window.HemiPartyPolitics && HemiPartyPolitics.state.parties, q = s && s[pid]; if (q && Number.isFinite(q.cohesion)) q.cohesion = clamp(q.cohesion + v); }
    // 장관이 물러난다 — 자리는 비워 둔다
    function sack(x) { const m = arr(cabinetMembers).find(c => same(c.id, x.ctx.cid)); if (!m || m.name !== x.ctx.name) return; R.quietly(() => { Object.assign(m, { name: '', photo: '', partyId: null, linkedSeat: null }); renderCabinetDisplay(); }); }
    // end: good(통함) · bad(통하지 않음) · ignored(대처 없이 지나감)
    function finish(x, end, key) {
        const o = x.pick >= 0 ? opt(x, x.pick) : null, good = end === 'good', k = key || P.nowKey(), a = { by: 'gov', dir: [0, 0], pop: good ? .5 : end === 'bad' ? -.6 : -.8, size: end === 'ignored' ? 1 : .7 };
        // 처음부터 그 대처를 민 정당은 결과에 따라 함께 얻거나 잃는다
        if (o) { a.votes = Object.fromEntries(R.live().filter(p => !P.isGov(p)).map(p => { const s = opt(x, standOf(x, p)); return [p.id, standOf(x, p) === x.pick ? .6 : -Math.min(.6, Math.hypot(s.dir[0] - o.dir[0], s.dir[1] - o.dir[1]) / 2)]; })); }
        const e = R.once('issue:' + x.id + ':end', a, '', {}, { title: `${titleOf(x)} — ${L('end_' + end)}`, ...(key ? { key } : {}) }), all = { ...obj(x.e) }; if (e) Object.keys(e.e).forEach(id => { all[id] = [Math.round((num((all[id] || [])[0]) + e.e[id][0]) * 100) / 100, '']; });
        approve(good ? 1 : end === 'bad' ? -1.4 : -2); if (o && good) effects(o.fx, 'late');
        if (!good && (end === 'ignored' || o.x.protest) && Math.random() < (o ? .7 : .35)) takeStreet(x);
        D().live = D().live.filter(z => z !== x); D().past.unshift({ id: x.id, kind: x.kind, ctx: x.ctx, def: x.def, key: x.key, endKey: k, pick: x.pick == null ? -1 : x.pick, end, e: all }); D().past = D().past.slice(0, 120);
        M.log('end', `${titleOf(x)} — ${L('end_' + end)}`, '', { iid: x.id, how: end }); M.touched = true;
    }
    const chance = (x, i) => clamp(opt(x, i).ok + (P.appr() - 45) / 250, .1, .92);
    // 의회가 붙들고 있는 이슈 — 여덟 달이 지나도록 통과하지 않으면 흐지부지된다. 새 이슈를 막지는 않는다
    const BILLDAYS = 240, pending = () => D().live.filter(x => x.st === 'bill').length;
    // 정부가 알아서 고른다 — 이끄는 정당의 성향, 민심, 통할 가능성 순서로 무겁게
    function byItself(x, key) { const boss = R.chief(), d = defOf(x), jam = pending() > 1; let best = 0, top = -9; d.opts.forEach((_, i) => { const o = opt(x, i), v = (boss ? R.fit(boss, o.dir) * .9 : 0) + o.pop * .6 + o.ok * .4 + Math.random() * .3 - (jam && o.x.bill ? 9 : 0); if (v > top) { top = v; best = i; } }); choose(x, best, key); }

    // ---- 시간 ----
    // 시나리오 · 챌린지에서는 만든 사람이 넣은 이슈(start_issue)만 — 저절로 터지지 않는다
    const authored = () => !!((window.HemiCampaign && HemiCampaign.state) || (window.HemiChallenge && HemiChallenge.state));
    function step(k, days, jump) {
        goHome(k);
        D().live.slice().forEach(x => {
            if (x.st === 'open') { if (D().auto && P.between(x.key, k) >= 7) byItself(x, k); else if (k >= x.until) { if (jump || D().auto) byItself(x, k); else finish(x, 'ignored', k); } }
            else if (x.st === 'wait' && k >= x.due) finish(x, Math.random() < chance(x, x.pick) ? 'good' : 'bad', k);
            else if (x.st === 'bill' && (!P.billOf(x.billId) || (x.at && P.between(x.at, k) > BILLDAYS))) finish(x, 'bad', k);
        });
        const f = D().freq; if (!f || authored() || D().live.length - pending() >= MOST[f] || Math.random() > 1 - Math.exp(-RATE[f] * days / 30.4)) return null;
        const c = scene(), rest = id => D().live.some(x => x.kind === id) || D().past.some(x => x.kind === id && P.between(x.endKey, k) < 900), pool = LIST.map(d => [d, rest(d.id) ? 0 : num(d.w(c))]).filter(([, w]) => w > 0), all = sum(pool.map(x => x[1])); if (!all) return null;
        let r = Math.random() * all; const d = (pool.find(([, w]) => (r -= w) <= 0) || pool[0])[0]; return raise(d.id, null, k);
    }
    function day(c) {
        R.scan(); R.close(); const jump = c.days > 40; let left = Math.min(c.days, 1830), k = P.keyAdd(c.now, -left), born = null; R.fade(Math.min(c.days, 1830) / 30.4);
        while (left > 0) { const s = Math.min(left, 10); k = P.keyAdd(k, s); left -= s; born = step(k, s, jump) || born; } R.rebase();
        if (born && D().live.includes(born) && born.st === 'open' && !D().auto) { if (D().popup && !jump) setTimeout(() => popup(born), 0); else P.toast(L('newOne', { t: titleOf(born) })); }
    }

    // ---- 이슈 창 ----
    const busyWin = () => !window.HemiCampaignEvents || (window.HemiScriptMods && arr(obj(HemiScriptMods.state).queue).length) || [...document.querySelectorAll('.sm-overlay, .cp-overlay, .sc-overlay, .ca-overlay, .hemi-dialog-overlay, .tut-layer')].some(e => e.getClientRects().length);
    function popup(x) {
        if (!find(x.id) || x.st !== 'open') return; if (busyWin()) { P.toast(L('newOne', { t: titleOf(x) })); return; }
        const n = defOf(x).opts.length, w = HemiCampaignEvents.show({ kicker: L('kicker'), title: titleOf(x), desc: descOf(x) }, { choices: [...defOf(x).opts.map((_, i) => ({ o: { text: optName(x, i) }, i })), { o: { text: L('later') }, i: n }], onChoose: i => { if (i < n && find(x.id)) choose(x, i); M.done(); } });
        if (w && w.element) w.element.querySelectorAll('.sm-ev-opt').forEach((b, i) => { if (i < n) b.insertAdjacentHTML('beforeend', `<small class="is-hint">${forecast(x, i)}</small>`); });
    }

    // ---- 화면 조각 ----
    const pct = v => `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${Math.abs(v).toFixed(Math.abs(v) < .1 && v ? 2 : 1)}`, chip = (id, v, why) => { const p = P.partyById(id); return p ? `<span class="is-chip" ${why ? `title="${esc(why)}"` : ''}>${H.dot(p.color)}${esc(p.abbr || p.name)} <b class="${v > 0 ? 'up' : 'dn'}">${pct(v)}</b></span>` : ''; };
    const chips = (e, n = 6, why) => Object.entries(obj(e)).filter(([id, v]) => P.partyById(id) && Math.abs(v[0]) >= .03).sort((a, b) => Math.abs(b[1][0]) - Math.abs(a[1][0])).slice(0, n).map(([id, v]) => chip(id, v[0], why && because(v[1]))).join('');
    const because = c => String(c || '').match(/v|o|g|l|[fp][+-]/g)?.map(k => L('w_' + ({ 'f+': 'fu', 'f-': 'fd', 'p+': 'pu', 'p-': 'pd' }[k] || k))).join(' · ') || '';
    const FXN = ['debt', 'growth', 'infl', 'unemp', 'mood', 'rate', 'tension'], fxText = fx => FXN.filter(k => fx[k]).map(k => `${L('fx_' + k)} ${signed(fx[k], Math.abs(fx[k]) < .1 ? 2 : 1)}`).join(' · ');
    const forecast = (x, i) => { const o = opt(x, i), e = HemiPlay.on('action') ? R.react(act(x, i)) : null; return `${e ? chips(e, 4) : ''}<span class="is-fx">${esc([fxText(o.fx), L(o.ok >= .62 ? 'okHi' : o.ok >= .48 ? 'okMid' : 'okLo'), o.x.bill ? L('needsBill') : '', o.x.fire ? L('fires', { n: x.ctx.name || '' }) : ''].filter(Boolean).join(' · '))}</span>`; };
    const leftDays = x => { const n = P.nowKey(); return n ? Math.max(0, P.between(n, x.until)) : 0; };
    const stands = x => { const ps = R.live().slice().sort((a, b) => P.probOf(b, 'house') - P.probOf(a, 'house')).slice(0, 14), n = defOf(x).opts.length, sel = p => `<label class="is-stand"><span>${H.party(p)}</span><select class="nw-in" data-set="u/stand" data-x="${x.id}" data-p="${esc(p.id)}" aria-label="${esc(p.name)}">${[...Array(n).keys()].map(i => `<option value="${i}" ${standOf(x, p) === i ? 'selected' : ''}>${esc(optName(x, i))}</option>`).join('')}</select></label>`; return `<details data-k="st${x.id}"><summary>${esc(L('stands'))}</summary>${H.dim(L('standsHint'))}<div class="is-stands">${ps.map(sel).join('')}</div></details>`; };
    const cardOf = x => H.card(`<div class="nw-row"><b class="nw-grow">${esc(titleOf(x))}</b>${x.st === 'open' ? H.badge(L('left', { n: leftDays(x) }), leftDays(x) < 10 ? 'bad' : '') : H.badge(L('st_' + x.st))}</div><div class="is-desc">${esc(descOf(x))}</div>`
        + (x.st === 'open' ? `<div class="is-opts">${defOf(x).opts.map((_, i) => `<button type="button" class="is-opt" data-a="choose" data-v="${x.id}|${i}"><b>${i + 1}. ${esc(optName(x, i))}</b><span>${forecast(x, i)}</span></button>`).join('')}</div>`
            : `<div>${esc(L('picked', { o: optName(x, x.pick) }))}</div><div class="is-line">${chips(x.e)}</div>${x.st === 'bill' ? (x.at ? H.dim(L('billDue', { d: P.dateText(P.keyAdd(x.at, BILLDAYS)) })) : '') + H.row(H.btn('bill', L('toBill'))) : H.dim(L('soon', { d: P.dateText(x.due) }))}`) + stands(x) + H.row(H.btn('show', L('onMap'), '', x.id) + (x.st === 'open' ? H.btn('drop', L('drop'), '', x.id) : '')), 'is-card');
    const offNote = () => (HemiPlay.on('action') ? '' : H.card(`${H.dim(L('offT'))}${H.row(H.btn('turnOn', L('turnOn'), 'nw-primary'))}`));
    const word = v => L((Math.abs(v.x) < 15 ? 'mid' : v.x < 0 ? 'left' : 'right') + 'X') + ' · ' + L((Math.abs(v.y) < 15 ? 'mid' : v.y < 0 ? 'free' : 'order') + 'Y'), SPAN = 92, recent = () => { const n = P.nowKey(), re = D().re; return R.totals([...re.open, ...re.feed].filter(x => !n || !x.key || P.between(x.key, n) <= SPAN)); };

    const view = {
        now() {
            if (!P.nowKey()) return H.empty(L('needDate'), H.btn('date', L('setDate'), 'nw-primary')); const l = D().live.slice().sort((a, b) => (a.st === 'open' ? 0 : 1) - (b.st === 'open' ? 0 : 1) || a.until - b.until);
            return offNote() + (l.length ? l.map(cardOf).join('') : H.empty(L(authored() ? 'authored' : D().freq ? 'quiet' : 'freqOff'), H.btn('pickOne', L('raiseOne')))) + (D().past.length ? H.sec(L('pastT'), D().past.slice(0, 30).map(x => `<details class="pp-card pvk-card" data-k="p${x.id}"><summary>${esc(titleOf(x))} ${H.badge(L('end_' + x.end), x.end === 'good' ? 'good' : 'bad')} <span class="nw-dim">${esc(P.dateText(x.endKey))}</span></summary>${x.pick >= 0 ? `<div>${esc(L('picked', { o: optName(x, x.pick) }))}</div>` : ''}<div class="is-line">${chips(x.e, 8)}</div>${x.def ? '' : H.dim(T(`${x.kind}_${x.end === 'good' ? 'g' : 'b'}`, x.ctx))}</details>`).join('')) : '');
        },
        react() {
            const re = D().re, all = [...re.open, ...re.feed], t = recent(), top = Math.max(.5, ...t.map(([, v]) => Math.abs(v)));
            return offNote() + (t.length ? H.sec(L('recentT'), `<div class="is-net">${t.slice(0, 12).map(([id, v]) => `<div><span>${H.party(P.partyById(id))}</span><span class="is-bar"><i class="${v > 0 ? 'up' : 'dn'}" style="width:${Math.abs(v) / top * 50}%"></i></span><b>${signed(v, Math.abs(v) < .1 ? 2 : 1)}</b></div>`).join('')}</div>`) : '')
                + (all.length ? H.sec(L('listT'), all.slice(0, 80).map(x => `<div class="is-act"><div class="nw-row"><span class="nw-grow">${esc(R.text(x))}</span><small class="nw-dim">${esc(x.key ? P.dateText(x.key) : '')}</small>${H.x('forget', x.id)}</div><div class="is-line">${chips(x.e, 8, true)}</div>${H.dim(why(x))}</div>`).join('')) : H.empty(L('noAct')));
        },
        party() {
            const l = R.live().slice().sort((a, b) => P.probOf(b, 'house') - P.probOf(a, 'house')), t = Object.fromEntries(recent());
            return H.dim(L('partyHint')) + H.row(H.btn('disp', L('showMap'), 'nw-primary')) + l.map(p => { const v = R.lean(p), own = !!D().re.lean[p.id], path = 'u/lean/' + p.id; return `<details class="pp-card pvk-card" data-k="l${esc(p.id)}"><summary>${H.party(p)} <span class="nw-dim">${esc(word(v))}${t[p.id] ? ' · ' + signed(t[p.id]) : ''}${own ? ' · ' + esc(L('byHand')) : ''}</span></summary>${H.slide(path + '/x', L('axisX'), v.x, L('axisXh'), -100, 100)}${H.slide(path + '/y', L('axisY'), v.y, L('axisYh'), -100, 100)}${own ? H.row(H.btn('unlean', L('auto'), '', p.id)) : ''}</details>`; }).join('');
        },
        make() {
            const d = M.ui.draft || (M.ui.draft = blank()), k = M.ui.kind || LIST[0].id, seg = `<div class="pp-seg" role="group" aria-label="${esc(L('freqT'))}">${RATE.map((_, i) => `<button type="button" data-a="freq" data-v="${i}" class="${D().freq === i ? 'on' : ''}" aria-pressed="${D().freq === i}">${esc(L('fq' + i))}</button>`).join('')}</div>`;
            const row = (o, i) => `<div class="is-form">${H.txt(`u/draft/opts/${i}/t`, o.t, L('optN', { n: i + 1 }), L('optPh'))}${H.sel(`u/draft/opts/${i}/x`, o.x, [[0, L('leftX')], [1, L('midX')], [2, L('rightX')]], L('axisX'))}${H.sel(`u/draft/opts/${i}/y`, o.y, [[0, L('freeY')], [1, L('midY')], [2, L('orderY')]], L('axisY'))}${H.sel(`u/draft/opts/${i}/p`, o.p, [[0, L('pop0')], [1, L('pop1')], [2, L('pop2')]], L('popT'))}</div>`;
            const pow = `<div class="pp-seg" role="group" aria-label="${esc(L('powT'))}">${[0, 1, 2].map(i => `<button type="button" data-a="power" data-v="${i}" class="${D().re.power === i ? 'on' : ''}" aria-pressed="${D().re.power === i}">${esc(L('pw' + i))}</button>`).join('')}</div>`;
            return H.sec(L('linkT'), H.check('u/link', HemiPlay.on('action'), L('linkOn')) + (HemiPlay.on('action') ? `<span class="nw-lab">${esc(L('powT'))}</span>${pow}${H.check('d/re/toast', D().re.toast, L('toastT'))}` : '')) + H.sec(L('freqT'), (authored() ? H.dim(L('authored')) : seg) + H.check('d/popup', D().popup, L('popup')) + H.check('d/auto', D().auto, L('autoT'))) + H.sec(L('raiseT'), H.row(H.sel('u/kind', k, LIST.map(z => [z.id, T(z.id, { area: L('someArea'), name: L('someName'), post: L('somePost'), party: L('someParty') })]), L('issue')) + H.btn('raise', L('raise'), 'nw-primary')))
                + H.sec(L('ownT'), H.txt('u/draft/title', d.title, L('title'), L('titlePh')) + H.area('u/draft/desc', d.desc, L('desc'), 2) + d.opts.map(row).join('') + H.row((d.opts.length < MAXOPT ? H.btn('optAdd', L('optAdd')) : '') + (d.opts.length > 2 ? H.btn('optDel', L('optDel')) : '') + H.btn('ownSave', L(d.id ? 'ownFix' : 'ownSave'), 'nw-primary') + (d.id ? H.btn('ownNew', L('ownNew')) : '')))
                + (D().own.length ? H.sec(L('ownList'), D().own.map(o => H.card(H.row(`<b class="nw-grow">${esc(o.title)}</b>${H.btn('ownRaise', L('raise'), '', o.id)}${H.btn('ownEdit', L('edit'), '', o.id)}${H.x('ownDel', o.id)}`))).join('')) : '');
        },
    };
    const blank = () => ({ id: '', title: '', desc: '', opts: [{ t: '', x: 0, y: 1, p: 1 }, { t: '', x: 2, y: 1, p: 1 }] });
    // "나눔을 늘리는 쪽 · 국민이 반김"
    const why = x => { const [a, b] = x.a.dir, l = [a <= -.25 ? 'leftA' : a >= .25 ? 'rightA' : '', b <= -.25 ? 'freeA' : b >= .25 ? 'orderA' : ''].filter(Boolean).map(k => L(k)); return [l.length ? L('dirIs', { d: l.join(' · ') }) : '', x.a.pop >= .2 ? L('w_pu') : x.a.pop <= -.2 ? L('w_pd') : ''].filter(Boolean).join(' · '); };

    // 정당 성향 지도 — 가로 경제, 세로 사회. 원의 크기는 지지율, 화살표는 최근 석 달의 행동 때문에 움직인 만큼. 고른 이슈가 있으면 대처가 어느 쪽인지 마름모로
    function draw(box) {
        const W = 720, HH = 620, m = 46, X = v => m + (v + 100) / 200 * (W - m * 2), Y = v => HH - m - (v + 100) / 200 * (HH - m * 2), t = Object.fromEntries(recent()), ps = R.live().map(p => ({ p, v: R.lean(p), s: P.probOf(p, 'house') })).sort((a, b) => b.s - a.s), x = find(M.ui.sel), used = [];
        ps.forEach(o => { o.x = X(o.v.x); o.y = Y(o.v.y); o.r = 5 + Math.sqrt(Math.max(0, o.s)) * 4.2; });
        // 같은 자리에 선 정당은 겹치지 않게 조금 비켜 놓는다 — 큰 쪽은 제자리에 두고 작은 쪽이 비킨다 (정확한 성향은 풍선 도움말과 아래 표에)
        for (let n = 0; n < 40; n++) { let moved = false; ps.forEach((b, j) => ps.slice(0, j).forEach((a, i) => { let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); const need = a.r + b.r + 3; if (d >= need - .1) return; if (d < .5) { const k = (i + j * 2.4) * 1.9; dx = Math.cos(k); dy = Math.sin(k); d = 1; } b.x = clamp(a.x + dx / d * need, m + b.r, W - m - b.r); b.y = clamp(a.y + dy / d * need, m + b.r, HH - m - b.r); moved = true; })); if (!moved) break; }
        ps.forEach(o => used.push([o.x - o.r, o.y - o.r, o.x + o.r, o.y + o.r]));
        const dots = x ? defOf(x).opts.map((_, i) => { const d = opt(x, i).dir; return { i, x: X(d[0] * 80), y: Y(d[1] * 80) }; }) : []; dots.forEach(d => used.push([d.x - 11, d.y - 11, d.x + 11, d.y + 11]));
        const wide = s => sum([...s].map(c => (c.charCodeAt(0) > 255 ? 13 : 7.4))), hit = b => b[0] < 4 || b[2] > W - 4 || b[1] < 22 || b[3] > HH - 22 || used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]);
        const label = o => { const v = t[o.p.id], s = `${o.p.name}${v && Math.abs(v) >= .1 ? ' ' + pct(v) : ''}`, w = wide(s), spots = [[o.x + o.r + 5, o.y - 7], [o.x - o.r - 5 - w, o.y - 7], [o.x - w / 2, o.y - o.r - 19], [o.x - w / 2, o.y + o.r + 4], [o.x + o.r * .7 + 5, o.y - o.r * .7 - 14], [o.x + o.r * .7 + 5, o.y + o.r * .7]]; const at = spots.find(([a, b]) => !hit([a, b, a + w, b + 15])); if (!at) return ''; used.push([at[0], at[1], at[0] + w, at[1] + 15]); return `<text class="is-name" x="${r1(at[0])}" y="${r1(at[1] + 12)}">${esc(o.p.name)}${v && Math.abs(v) >= .1 ? ` <tspan class="${v > 0 ? 'up' : 'dn'}">${pct(v)}</tspan>` : ''}</text>`; };
        const names = ps.map(label).join('');
        box.innerHTML = `<h3>${esc(L('mapT'))}</h3><div class="nw-dim">${esc(L('mapHint'))}</div>${D().live.length ? H.row(`<span class="nw-lab">${esc(L('issue'))}</span><select class="nw-in" data-set="u/sel" aria-label="${esc(L('issue'))}"><option value="">${esc(L('noSel'))}</option>${D().live.map(z => `<option value="${z.id}" ${x === z ? 'selected' : ''}>${esc(titleOf(z))}</option>`).join('')}</select>`) : ''}
            <svg class="is-map" viewBox="0 0 ${W} ${HH}" role="img" aria-label="${esc(L('mapT'))}"><rect x="${m}" y="${m}" width="${W - m * 2}" height="${HH - m * 2}" class="is-field"/>${[-50, 50].map(v => `<line x1="${X(v)}" x2="${X(v)}" y1="${m}" y2="${HH - m}" class="is-grid"/><line y1="${Y(v)}" y2="${Y(v)}" x1="${m}" x2="${W - m}" class="is-grid"/>`).join('')}<line x1="${X(0)}" x2="${X(0)}" y1="${m}" y2="${HH - m}" class="is-axis"/><line y1="${Y(0)}" y2="${Y(0)}" x1="${m}" x2="${W - m}" class="is-axis"/>
            <text x="${W / 2}" y="${m - 14}" text-anchor="middle">${esc(L('orderY'))}</text><text x="${W / 2}" y="${HH - m + 24}" text-anchor="middle">${esc(L('freeY'))}</text><text transform="translate(${m - 14} ${HH / 2}) rotate(-90)" text-anchor="middle">${esc(L('leftX'))}</text><text transform="translate(${W - m + 14} ${HH / 2}) rotate(90)" text-anchor="middle">${esc(L('rightX'))}</text>
            ${ps.map(o => `<circle cx="${r1(o.x)}" cy="${r1(o.y)}" r="${r1(o.r)}" fill="${esc(o.p.color || '#888')}" class="is-ball ${P.isGov(o.p) ? 'gov' : ''}"><title>${esc(`${o.p.name} · ${r1(o.s)}% · ${word(o.v)}${t[o.p.id] ? ' · ' + L('recentT') + ' ' + signed(t[o.p.id]) : ''}`)}</title></circle>`).join('')}${names}
            ${dots.map(d => `<g class="is-way"><rect x="${r1(d.x - 8)}" y="${r1(d.y - 8)}" width="16" height="16" transform="rotate(45 ${r1(d.x)} ${r1(d.y)})"/><text x="${r1(d.x)}" y="${r1(d.y + 4)}" text-anchor="middle">${d.i + 1}</text><title>${esc(optName(x, d.i))}</title></g>`).join('')}</svg>
            ${x ? H.sec(titleOf(x), `<ol class="is-key">${dots.map(d => `<li>${esc(optName(x, d.i))} ${x.st === 'open' ? `<span class="is-line">${forecast(x, d.i)}</span>` : ''}</li>`).join('')}</ol>`) : ''}
            ${H.table([L('partyC'), L('supC'), L('recentT'), L('axisX'), L('axisY')], ps.map(o => [H.party(o.p), r1(o.s) + '%', t[o.p.id] ? signed(t[o.p.id]) : '–', esc(word(o.v).split(' · ')[0]), esc(word(o.v).split(' · ')[1])]))}`;
    }

    const two = v => String(v).split('|'), ownOf = id => D().own.find(o => same(o.id, id)), started = x => { if (x) { M.ui.view = 'now'; M.ui.sel = x.id; M.render(); } }, dated = f => { if (P.nowKey()) { f(); return; } P.askDate(() => { f(); M.done(); }); };
    const M = P.module({
        key: 'issues', main: 'election', sub: 'issues', after: 'elecSubTabOverview', fresh, views: ['now', 'react', 'party', 'make'], view, day, lock: 'opinion', count: v => (v === 'now' ? D().live.filter(x => x.st === 'open').length : 0), topic: b => { const x = find(obj(b.pv.args).iid), o = x && x.pick >= 0 && opt(x, x.pick); return o ? { dir: o.dir, pop: o.pop, id: '' } : null; },
        clean(d, f) { d.re = { ...f.re, ...obj(d.re) }; R.clean(d.re); d.freq = clamp(Math.round(num(d.freq, 2)), 0, 3); d.auto = !!d.auto; d.popup = d.popup !== false; const ok = x => x && x.id && (x.def ? arr(x.def.opts).length > 1 : BY[x.kind]); d.own = arr(d.own).filter(o => o && o.id && arr(o.opts).length > 1); ['live', 'past'].forEach(k => { d[k] = arr(d[k]).filter(ok).map(x => ({ ...x, ctx: obj(x.ctx), stand: obj(x.stand), st: ['open', 'bill', 'wait'].includes(x.st) ? x.st : 'open' })); }); },
        loaded() { R.bind(M.D.re); R.soon(); }, saved: d => ({ ...d, re: R.slim(d.re) }),
        play: p => p === 'd/re/toast' || p === 'd/popup',
        changed(path, val, old, elm) {
            if (path === 'u/stand') { const x = find(elm.dataset.x); if (x) { x.stand[elm.dataset.p] = +val; M.done(); } } const lean = /^u\/lean\/(.+)\/([xy])$/.exec(path); if (path === 'u/sel') M.drawDisp(); if (path === 'u/link') HemiPlay.setOwn('action', !!val); if (/^u\/draft\/opts\/\d\/[xyp]$/.test(path)) M.ui.draft.opts[+path.split('/')[3]][path.slice(-1)] = +val;
            if (lean) { M.ui.lean = leanUi(); if (M.blocked('d/lean')) return; const p = P.partyById(lean[1]); if (p) { D().re.lean[p.id] = { ...R.lean(p), [lean[2]]: +val }; M.done(); } }
        },
        bill: { law(a, ok, b) { const x = find(a.iid); if (!x || x.st !== 'bill') return; if (!ok) { finish(x, 'bad'); return; } effects(opt(x, x.pick).fx, 'now'); x.st = 'wait'; x.due = P.keyAdd(P.nowKey(), 25 + Math.floor(Math.random() * 40)); P.addAppr(.6); M.log('law', b.title, '', { iid: x.id }); } },
        on: {
            choose(v) { const [id, i] = two(v), x = find(id); if (x) choose(x, +i); }, drop(v) { showCustomConfirm(L('dropAsk'), () => { D().live = D().live.filter(x => !same(x.id, v)); M.done(); }); return false; }, show(v) { M.ui.sel = v; M.showDisp(); return false; }, disp() { M.showDisp(); return false; }, // eslint-disable-line no-undef
            bill() { switchMainTab('law'); return false; }, forget(v) { R.forget(v); }, turnOn() { HemiPlay.setOwn('action', true); }, date() { P.askDate(() => M.done()); return false; }, pickOne() { M.ui.view = 'make'; M.render(); return false; }, unlean(v) { if (M.blocked('d/lean')) return false; delete D().re.lean[v]; }, // eslint-disable-line no-undef
            freq(v) { if (M.blocked('d/freq')) return false; D().freq = +v; }, power(v) { if (M.blocked('d/re/power')) return false; D().re.power = +v; }, raise() { if (M.blocked('d/live')) return false; dated(() => { const k = M.ui.kind || LIST[0].id, x = raise(k); if (!x) P.toast(L(D().live.some(z => z.kind === k) ? 'already' : 'cannot')); started(x); }); },
            optAdd() { const d = M.ui.draft; if (d.opts.length < MAXOPT) d.opts.push({ t: '', x: 1, y: 1, p: 1 }); M.render(); return false; }, optDel() { M.ui.draft.opts.pop(); M.render(); return false; }, ownNew() { M.ui.draft = blank(); M.render(); return false; }, ownEdit(v) { M.ui.draft = P.copy(ownOf(v)); M.render(); return false; },
            ownSave() { const d = M.ui.draft, t = d.title.trim(), o = d.opts.filter(z => z.t.trim()); if (!t || o.length < 2) { P.toast(L('ownNeed')); return false; } if (M.blocked('d/own')) return false; const n = { ...P.copy(d), title: t, opts: o, id: d.id || newId('oi') }; if (ownOf(n.id)) D().own = D().own.map(z => (same(z.id, n.id) ? n : z)); else D().own.push(n); M.ui.draft = blank(); P.toast(L('saved')); },
            ownRaise(v) { if (M.blocked('d/live')) return false; dated(() => started(raise('own', ownOf(v)))); }, ownDel(v) { showCustomConfirm(L('ownDelAsk'), () => { D().own = D().own.filter(o => !same(o.id, v)); M.done(); }); return false; }, // eslint-disable-line no-undef
        },
        disp: { draw },
        ui: { lean: {} },
    });
    const D = () => M.D, L = M.L, leanUi = () => new Proxy({}, { get: () => ({}) }); // 슬라이더 값은 changed에서 바로 세이브 칸에 적는다
    M.ui.lean = leanUi(); R.bind(M.D.re); R.attach(M, { drawn: () => { M.touched = true; M.render(); } });
    P.rule('issues', { cond: { issue: v => P.cmp((!v.of || v.of === 'open' ? D().live : D().past.filter(x => x.end === v.of)).filter(x => !v.id || v.id === 'any' || x.kind === v.id).length, v) }, eff: { start_issue: v => { if (!P.nowKey()) return; const x = raise(v.id === 'any' || !v.id ? any(LIST.filter(d => d.w(scene()) > 0)).id : v.id); if (x && D().popup) setTimeout(() => popup(x), 400); M.done(); } } });
    P.css(`.is-desc { color: var(--pv-text); font-size: .84rem; line-height: 1.55; } .is-opts { display: flex; flex-direction: column; gap: 6px; } .is-opt { display: flex; flex-direction: column; align-items: flex-start; gap: 5px; text-align: left; padding: 9px 11px; background: var(--pv-soft); border: 1px solid var(--pv-line); color: var(--pv-text); font: inherit; font-size: .84rem; cursor: pointer; } .is-opt b { font-weight: 600; } .is-opt:hover, .is-opt:focus-visible { border-color: var(--pv-text); } html[data-theme-family="modern"] .is-opt { border-radius: var(--m-radius-sm, 8px); }
        .is-opt > span, .is-line { display: flex; flex-wrap: wrap; gap: 3px 10px; align-items: center; font-size: .76rem; } .is-chip { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; color: var(--pv-text); } .is-chip b { font-weight: 600; font-variant-numeric: tabular-nums; } .is-fx { color: var(--pv-dim); flex-basis: 100%; }
        :is(.pvk, .is-hint) .up { color: #2f9e6a; } :is(.pvk, .is-hint) .dn { color: #e5484d; } html[data-theme-mode="light"] :is(.pvk, .is-hint) .up { color: #1b7a4b; } html[data-theme-mode="light"] :is(.pvk, .is-hint) .dn { color: #c2272d; } .is-stands { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 6px 12px; margin-top: 6px; } .is-stand { display: flex; flex-direction: column; gap: 3px; font-size: .78rem; color: var(--pv-text); min-width: 0; }
        .is-act { padding: 9px 0; border-bottom: 1px solid var(--pv-line); display: flex; flex-direction: column; gap: 5px; font-size: .84rem; color: var(--pv-text); } .is-net { display: flex; flex-direction: column; gap: 5px; } .is-net > div { display: grid; grid-template-columns: minmax(90px, 1.2fr) 2fr 44px; gap: 10px; align-items: center; font-size: .8rem; color: var(--pv-text); } .is-net > div > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .is-net b { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
        .is-bar { position: relative; height: 8px; } .is-bar::before { content: ''; position: absolute; left: 50%; top: -3px; bottom: -3px; width: 1px; background: var(--pv-dim); } .is-bar i { position: absolute; top: 0; bottom: 0; } .is-bar i.up { left: 50%; background: #3987e5; border-radius: 0 4px 4px 0; } .is-bar i.dn { right: 50%; background: #e5604d; border-radius: 4px 0 0 4px; } .is-form { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 6px; align-items: end; } .is-form .pvk-wide { grid-column: auto; } @container (max-width: 460px) { .is-form { grid-template-columns: 1fr 1fr 1fr; } .is-form .pvk-wide { grid-column: 1 / -1; } } .pvk[data-pv="issues"] { container-type: inline-size; }
        .is-map { width: 100%; height: auto; flex: 0 0 auto; display: block; } .is-map text { fill: var(--pv-dim); font-size: 13px; font-family: inherit; } .is-field { fill: var(--pv-soft); stroke: var(--pv-line); } .is-grid { stroke: var(--pv-line); stroke-dasharray: 2 5; } .is-axis { stroke: var(--pv-dim); opacity: .55; } .is-ball { stroke: var(--is-bg, #0d1014); stroke-width: 2; paint-order: stroke; } html[data-theme-family="modern"] .is-ball { stroke: var(--m-surface); } .is-ball.gov { stroke: var(--pv-text); } .is-map .is-name { fill: var(--pv-text); } .is-map tspan.up { fill: #2f9e6a; } .is-map tspan.dn { fill: #e5484d; }
        .is-way rect { fill: var(--pv-text); stroke: var(--is-bg, #0d1014); stroke-width: 2; } .is-map .is-way text { fill: var(--is-bg, #0d1014); font-weight: 700; font-size: 11px; } html[data-theme-family="modern"] .is-way rect { stroke: var(--m-surface); } html[data-theme-family="modern"] .is-map .is-way text { fill: var(--m-surface); } .is-key { margin: 0; padding-left: 20px; color: var(--pv-text); font-size: .82rem; display: flex; flex-direction: column; gap: 6px; } .is-key .is-line { margin-top: 3px; }
        .is-hint { display: flex; flex-wrap: wrap; gap: 3px 10px; margin-top: 5px; font-size: .74rem; font-weight: 400; opacity: .9; } .is-hint .is-chip { color: inherit; } .is-hint .is-fx { color: inherit; opacity: .8; } .is-hint .pp-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }`);
    M.api = { raise, choose, finish, popup, titleOf, optName, opt, standOf, favor, act, step, scene, byItself };
})();
