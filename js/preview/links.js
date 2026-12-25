// ===== 연결 (1.7.9 미리보기) — 국가 › 연결 =====
// 경제 · 여론 · 시민사회 · 지방정부 · 연정 · 선거운동 · 정치인 · 사법 · 당내 정치 · 입법 · 언론 · 군이 서로 영향을 주고받게 잇는다.
//   흐름(read): 형편이 이어지는 동안 달마다 조금씩. 하루씩 넘겨도 같은 빠르기가 되게 날수만큼 모았다가 step을 넘으면 옮긴다
//   사건(on): 어느 기능이든 M.log(종류, …)로 기록을 남기면 그 순간 이어진 곳으로 번진다. 번진 곳이 또 기록을 남기면 거기서 다시 번진다(최대 4단계, 같은 연결은 한 번)
// 각 기능의 값은 그 기능의 api로만 바꾼다. 본편에 이미 있는 영향(BASE)은 겹쳐 주지 않고 그림에만 그린다.
/* global i18n, bills, elecRecords, cabinetMembers, president, pm, collectiveChair, govType, getBillOverallStatus, seatKeyFor */
(function () {
    'use strict';
    const P = window.HemiKit; if (!P) return;
    const { H, C, esc, arr, obj, num, sum, clamp, r1, same, newId, fmt, signed } = P;
    const NODES = ['econ', 'appr', 'party', 'vote', 'press', 'civil', 'local', 'court', 'army', 'people', 'inner', 'pact', 'law'], POWER = [.5, 1, 1.7], DEEP = 4;
    const BASE = [['econ', 'appr'], ['civil', 'appr'], ['civil', 'econ'], ['civil', 'party'], ['vote', 'party'], ['people', 'party'], ['appr', 'pact'], ['pact', 'appr'], ['local', 'econ'], ['local', 'appr'], ['court', 'appr'], ['court', 'people'], ['court', 'civil'], ['press', 'appr'], ['press', 'party'], ['local', 'civil'], ['law', 'pact'], ['law', 'vote'], ['civil', 'law'], ['inner', 'party']];
    const fresh = () => ({ on: true, power: 1, off: {}, feed: [], flow: {}, pend: {}, past: [] });

    // ---- 다른 기능 읽기 ----
    const mod = k => P.mods[k], pol = () => (mod('politicians') && mod('politicians').D.on ? mod('politicians').api : null), pacts = () => (mod('compact') ? mod('compact').api.live() : []), civil = () => mod('civil') && mod('civil').api, camp = () => (mod('campaigning') ? mod('campaigning').api.on() : null);
    const courtD = () => mod('court') && mod('court').D, indep = () => (courtD() && courtD().judges.length ? courtD().indep : null), recOf = id => { const s = window.HemiPartyPolitics && HemiPartyPolitics.state.parties; return (s && s[id]) || null; };
    const lead = () => P.rulers().sort((a, b) => P.seatsOf(b, 'house') - P.seatsOf(a, 'house'))[0] || null, rulersKey = () => P.rulers().map(q => q.id).sort().join(','), pn = id => (P.partyById(id) || {}).name || '';
    const headName = () => { try { const o = govType === 'collective' ? collectiveChair : govType === 'presidential' || !pm.name ? president : pm; return (o && o.name) || ''; } catch (e) { return ''; } };
    const who = n => { const a = pol(); return a && n ? a.byName(n) || null : null; }, leaderOf = p => (p ? who(p.leaderName) : null), exOf = p => (p ? pol().ex(p.id) : null);
    const minister = re => { const m = cabinetMembers.find(x => x.name && re.test(x.position || '')); return m ? who(m.name) : null; };
    const FIN = /재무|기획재정|경제|재정|finance|treasury|economy/i, INT = /내무|행정안전|행정자치|경찰|치안|interior|home/i;
    const locals = () => (mod('localgov') ? mod('localgov').api.list() : []), army = () => arr(window.HemiCoup && HemiCoup.military);
    // 견디기 어려운 정도 — 실업 6% · 물가 4%를 넘은 만큼과 가라앉은 소비 심리
    const pain = e => (e ? Math.max(0, num(e.unemp) - 6) * .5 + Math.max(0, num(e.infl) - 4) * .25 + Math.max(0, 40 - num(e.mood, 50)) * .06 : 0);

    // ---- 다른 기능 바꾸기 — 바꾼 만큼 돌려준다. 바꿀 곳이 없으면 0 ----
    const act = {
        appr: v => { P.addAppr(v); return v; }, mood: v => { if (!P.econ()) return 0; P.addEcon('mood', v); return v; }, prob: (v, pid) => { if (!P.partyById(pid)) return 0; P.addProb(pid, v); return v; },
        trust: (v, pid) => { let n = 0; pacts().forEach(x => { const hit = pid == null || same(x.lead, pid) ? Object.keys(x.trust) : Object.keys(x.trust).filter(k => same(k, pid)); hit.forEach(k => { x.trust[k] = r1(clamp(num(x.trust[k], 50) + v)); n++; }); }); return n ? v : 0; },
        cohesion: (v, pid) => { const r = recOf(pid); if (!r) return 0; r.cohesion = r1(clamp(num(r.cohesion, 70) + v)); return v; },
        anger: v => { const l = civil() ? civil().active() : []; l.forEach(p => { p.mood = clamp(p.mood + v); }); return l.length ? v : 0; },
        person: (v, p, ...ks) => { const e = exOf(p); if (!e) return 0; ks.forEach(k => { e[k] = r1(clamp(num(e[k], 50) + v)); }); return v; },
        heads: (v, f) => { const l = locals().filter(x => !f || f(x)); l.forEach(({ u }) => { u.head.fav = r1(clamp(num(u.head.fav, 50) + v)); }); return l.length ? v : 0; },
        loyal: v => { army().forEach(m => { m.loyalty = clamp(num(m.loyalty, 50) + v); }); return army().length ? v : 0; },
        indep: v => { const d = courtD(); if (!d || !d.judges.length) return 0; d.indep = r1(clamp(d.indep + v)); return v; },
    };
    // 같은 일이 한 달 안에 되풀이되면 갈수록 덜 놀란다 (emit이 정한다)
    let fade = 1; Object.keys(act).forEach(k => { const f = act[k]; act[k] = (v, ...a) => f(fade === 1 ? v : Math.round(v * fade * 100) / 100, ...a); });
    // 사건 하나를 언론사 이름으로 싣는다 — 한 번 번질 때 한 건만
    function print(title, tone, pid) { if (chain.some(n => n.press) || !arr(P.NW.state.outlets).length && !arr(P.NW.state.articles).length) return 0; chain[0].press = true; P.NW.publishNew({ title, type: 'politics', body: L('body', { t: title }), effects: pid && tone ? [{ party: pid, add: tone }] : [] }); return 1; }

    // 서로 끌어내리는 고리가 끝까지 치닫지 않게 — 50에서 멀어질수록, 더 멀어지는 쪽으로는 힘이 빠진다
    const ease = (v, at) => (v * (at - 50) > 0 ? v * Math.pow(1 - Math.min(1, Math.abs(at - 50) / 50), 1.5) : v);

    // ---- 연결 — a에서 b로. u는 바뀌는 것의 이름. 흐름은 read()가 한 달치, 사건은 run(기록)이 한 번치 ----
    const LINKS = [
        // 흐름
        { id: 'pain', a: 'econ', b: 'civil', u: 'anger', step: 1, read: () => Math.min(6, pain(P.econ()) * 1.2), put: act.anger, need: () => civil() && civil().active().length },
        { id: 'jobs', a: 'econ', b: 'local', u: 'heads', step: .5, read: () => { const e = P.econ(); return e ? clamp((num(e.growth) - 2) * .5, -2, 2) : 0; }, put: v => act.heads(v), need: () => locals().length },
        { id: 'purse', a: 'econ', b: 'vote', u: 'prob', step: .1, who: () => (lead() || {}).id, read: () => { const e = P.econ(); return e ? clamp((num(e.growth) - 2) * .2 - Math.max(0, num(e.infl) - 4) * .08 - Math.max(0, num(e.unemp) - 6) * .1, -1.5, 1) : 0; }, put: v => act.prob(v, (lead() || {}).id), need: () => camp() && lead() },
        { id: 'heads', a: 'local', b: 'appr', u: 'appr', step: .1, read: () => { const l = locals().filter(x => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})); return l.length ? ease(clamp((sum(l.map(x => x.u.head.fav)) / l.length - 50) * .02, -.4, .4), P.appr()) : 0; }, put: act.appr },
        { id: 'coat', a: 'appr', b: 'local', u: 'govHeads', step: .5, read: () => { const l = locals().filter(x => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})); return l.length ? ease(clamp((P.appr() - 50) * .03, -1, 1), sum(l.map(x => x.u.head.fav)) / l.length) : 0; }, put: v => act.heads(v, x => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})), need: () => locals().some(x => x.u.head.pid && P.isGov(P.partyById(x.u.head.pid) || {})) },
        { id: 'slump', a: 'party', b: 'inner', u: 'cohesion', step: .5, each: () => P.realParties().filter(p => recOf(p.id)), read: p => { const b = D().past[0]; if (!b || b.v[p.id] == null) return 0; const d = P.probOf(p, 'house') - b.v[p.id]; return Math.abs(d) < 2 ? 0 : clamp(d * .3, -3, 2); }, put: (v, p) => act.cohesion(v, p.id) },
        { id: 'rift', a: 'inner', b: 'pact', u: 'trust', step: .5, read: () => { const x = pacts()[0], r = x && recOf(x.lead); return r && r.cohesion < 45 ? -(45 - r.cohesion) * .08 : 0; }, put: v => act.trust(v), need: () => pacts().length },
        { id: 'org', a: 'inner', b: 'vote', u: 'prob', step: .1, each: () => P.realParties().filter(p => recOf(p.id)), read: p => clamp((num(recOf(p.id).org, 50) - 50) * .02, -.8, .8), put: (v, p) => act.prob(v, p.id), need: () => camp() },
        { id: 'charm', a: 'people', b: 'party', u: 'prob', step: .1, each: () => (pol() ? P.realParties().filter(p => leaderOf(p)) : []), read: p => { const e = pol().see(leaderOf(p).id), d = (e.favor + e.trust) / 2 - 50; return Math.abs(d) < 8 ? 0 : clamp(d * .012, -.4, .4) * Math.min(1, P.probOf(p, 'house') / 15); }, put: (v, p) => act.prob(v, p.id) },
        { id: 'head', a: 'people', b: 'appr', u: 'appr', step: .1, read: () => { const p = who(headName()); if (!p) return 0; const d = pol().see(p.id).trust - 50; return Math.abs(d) < 8 ? 0 : ease(clamp(d * .015, -.5, .5), P.appr()); }, put: act.appr },
        { id: 'mirror', a: 'appr', b: 'people', u: 'favor', step: .5, read: () => { const p = who(headName()); return p ? clamp((P.appr() - pol().see(p.id).favor) * .06, -2, 2) : 0; }, put: v => act.person(v, who(headName()), 'favor') },
        { id: 'judge', a: 'court', b: 'econ', u: 'mood', step: .2, read: () => (indep() != null && indep() < 40 ? -(40 - indep()) * .03 : 0), put: act.mood },
        { id: 'unrest', a: 'civil', b: 'army', u: 'loyal', step: 1, read: () => { const t = mod('civil') ? mod('civil').D.tension : 0; return t > 40 ? -(t - 40) * .05 : 0; }, put: act.loyal, need: () => army().length },
        { id: 'camp', a: 'civil', b: 'party', u: 'prob', step: .1, each: () => (mod('civil') ? P.realParties().filter(p => mod('civil').D.orgs.some(o => same(o.lean, p.id))) : []), read: p => Math.min(.3, sum(mod('civil').D.orgs.filter(o => same(o.lean, p.id)).map(o => num(o.members))) / P.nationPop() * 6), put: (v, p) => act.prob(v, p.id) },
        { id: 'shaky', a: 'pact', b: 'econ', u: 'mood', step: .2, read: () => { const t = pacts().filter(x => x.type !== 'bills').flatMap(x => Object.values(x.trust)); return t.length && Math.min(...t) < 35 ? -(35 - Math.min(...t)) * .04 : 0; }, put: act.mood },
        // 저절로 터지는 일 — 확률은 한 달치
        { id: 'bread', a: 'econ', b: 'civil', u: 'start', odds: () => (civil() && civil().active().length < 2 ? clamp((pain(P.econ()) - 1.5) * .06, 0, .4) : 0), title: () => L('rBread'), run: () => { const o = arr(mod('civil').D.orgs).find(x => x.kind === 'union'); civil().start({ kind: o ? 'strike' : 'rally', orgId: o ? o.id : '', name: L('nBread'), demand: L('dBread'), goal: 'policy', mood: 62 }); return { v: 1 }; } },
        { id: 'fed', a: 'appr', b: 'civil', u: 'start', odds: () => (civil() && P.rulers().length && !civil().active().some(p => p.goal === 'resign') ? clamp((28 - P.appr()) * .015, 0, .35) : 0), title: () => L('rFed', { v: r1(P.appr()) }), run: () => { civil().start({ kind: 'march', name: L('nFed'), goal: 'resign', rulers: rulersKey(), mood: 70 }); return { v: 1 }; } },
        // 정치인
        { id: 'caseTrust', a: 'people', b: 'pact', u: 'trust', on: 'politicians:case', run: e => { const p = partyOf(e.id); if (!p || !P.isGov(p)) return 0; const v = scale(e) * -1.2; return { v: act.trust(v, p.id), who: p.name }; } },
        { id: 'caseInner', a: 'people', b: 'inner', u: 'cohesion', on: 'politicians:case', run: e => { const p = partyOf(e.id); return p ? { v: act.cohesion(-scale(e), p.id), who: p.name } : 0; } },
        { id: 'caseVote', a: 'people', b: 'vote', u: 'appeal', on: 'politicians:case', run: e => { const c = camp(), p = pol() && pol().person(e.id); if (!c || !p) return 0; const k = Object.keys(c.faces).find(x => c.faces[x].name && c.faces[x].name === p.name); if (!k) return 0; const v = -scale(e) * 2; c.faces[k].appeal = r1(clamp(num(c.faces[k].appeal, 50) + v)); return { v, who: p.name }; } },
        { id: 'casePress', a: 'people', b: 'press', u: 'story', on: 'politicians:case', run: e => (e.sev >= 3 || ['trial', 'guilty'].includes(e.how) ? { v: print(e.title, 0) } : 0) },
        { id: 'caseFed', a: 'people', b: 'civil', u: 'start', on: 'politicians:case', run: e => { const p = pol() && pol().person(e.id); if (e.how !== 'guilty' || !p || p.name !== headName() || !civil() || P.appr() > 50 || civil().active().some(x => x.goal === 'resign')) return 0; civil().start({ kind: 'march', name: L('nFed'), goal: 'resign', rulers: rulersKey(), mood: 75 }); return { v: 1 }; } },
        { id: 'gone', a: 'people', b: 'appr', u: 'appr', on: 'politicians:leave', run: e => (arr(e.posts).includes('cabinet') && e.how !== 'back' ? { v: act.appr(-.6) } : 0) },
        // 시민사회
        { id: 'clashPact', a: 'civil', b: 'pact', u: 'trust', on: 'civil:clash', run: e => (e.hard >= .4 ? { v: act.trust(-3 * e.hard) } : 0) },
        { id: 'clashMan', a: 'civil', b: 'people', u: 'trustP', on: 'civil:clash', run: e => { const p = e.hard >= .4 && (minister(INT) || who(headName())); return p ? { v: act.person(-4 * e.hard, p, 'trust', 'favor'), who: p.name } : 0; } },
        { id: 'clashHeads', a: 'civil', b: 'local', u: 'oppHeads', on: 'civil:clash', run: e => (e.hard >= .4 ? { v: act.heads(1.5, x => x.u.head.pid && !P.isGov(P.partyById(x.u.head.pid) || {})) } : 0) },
        { id: 'clashPress', a: 'civil', b: 'press', u: 'story', on: 'civil:clash', run: e => (e.hard >= .9 ? { v: print(e.title, 0) } : 0) },
        { id: 'streetWin', a: 'civil', b: 'party', u: 'prob', on: 'civil:end', run: e => { const p = mod('civil').D.protests.find(x => same(x.id, e.pid)); return e.how === 'won' && p && p.lean ? { v: act.prob(.5, p.lean), who: pn(p.lean) } : 0; } },
        // 사법 · 탄핵
        { id: 'voidPact', a: 'court', b: 'pact', u: 'broken', on: 'review:case', run: e => { const c = struck(e); if (!c) return 0; let n = 0; pacts().forEach(x => x.items.forEach(i => { if (same(i.billId, c.ref) && i.status !== 'broken') { mod('compact').api.mark(x, i, 'broken'); n++; } })); return n ? { v: n } : 0; } },
        { id: 'voidVote', a: 'court', b: 'vote', u: 'broken', on: 'review:case', run: e => { const c = struck(e); if (!c || !mod('campaigning')) return 0; const l = mod('campaigning').D.pledges.filter(p => same(p.billId, c.ref) && p.status !== 'broken'); l.forEach(p => mod('campaigning').api.judge(p, 'broken')); return l.length ? { v: l.length } : 0; } },
        { id: 'voidCivil', a: 'court', b: 'civil', u: 'ended', on: 'review:case', run: e => { const c = struck(e); if (!c || !civil()) return 0; const l = civil().active().filter(p => p.goal === 'bill' && same(p.billId, c.ref)); l.forEach(p => civil().end(p, 'won')); return l.length ? { v: l.length } : 0; } },
        { id: 'impEcon', a: 'court', b: 'econ', u: 'mood', on: 'impeach:motion', run: e => (e.how === 'pass' && big(e) ? { v: act.mood(-3) } : 0) },
        { id: 'impPress', a: 'court', b: 'press', u: 'story', on: 'impeach:motion', run: e => (e.how === 'pass' ? { v: print(e.title, 0) } : 0) },
        { id: 'impInner', a: 'court', b: 'inner', u: 'cohesion', on: 'impeach:verdict', run: e => { const c = big(e); return e.how === 'removed' && c ? { v: act.cohesion(-10, c.pid), who: pn(c.pid) } : 0; } },
        { id: 'impPact', a: 'court', b: 'pact', u: 'trust', on: 'impeach:verdict', run: e => { const c = big(e); return e.how === 'removed' && c ? { v: act.trust(-15, c.pid) } : 0; } },
        // 지방정부
        { id: 'townParty', a: 'local', b: 'party', u: 'prob', on: 'localgov:election', run: e => { const g = gains(e); if (!g.length) return 0; g.forEach(([id, n]) => act.prob(clamp(n * .25, -1.2, 1.2), id)); return { v: clamp(g[0][1] * .25, -1.2, 1.2), who: pn(g[0][0]) }; } },
        { id: 'townInner', a: 'local', b: 'inner', u: 'cohesion', on: 'localgov:election', run: e => { const w = gains(e).filter(([, n]) => n < 0).sort((a, b) => a[1] - b[1])[0]; return w ? { v: act.cohesion(Math.max(-8, w[1] * 2), w[0]), who: pn(w[0]) } : 0; } },
        { id: 'townPact', a: 'local', b: 'pact', u: 'trust', on: 'localgov:election', run: e => { const l = lead(), g = l && gains(e).find(([id]) => same(id, l.id)); return g && g[1] < 0 ? { v: act.trust(Math.max(-6, g[1] * 1.5)) } : 0; } },
        { id: 'townDebt', a: 'local', b: 'appr', u: 'appr', on: 'localgov:budget', run: e => (e.how === 'debt' ? { v: act.appr(-.6) } : 0) },
        { id: 'seize', a: 'local', b: 'pact', u: 'trust', on: 'localgov:central', run: e => (['suspend', 'dissolve'].includes(e.how) ? { v: act.trust(-4) } : 0) },
        { id: 'seizeCourt', a: 'local', b: 'court', u: 'indep', on: 'localgov:central', run: e => (e.how === 'suspend' ? { v: act.indep(-2) } : 0) },
        // 연정
        { id: 'wordMan', a: 'pact', b: 'people', u: 'trustP', on: 'compact:promise', run: e => { const x = pactOf(e), p = x && leaderOf(P.partyById(x.lead)); return p && e.how ? { v: act.person(e.how === 'kept' ? 2 : -4, p, 'trust'), who: p.name } : 0; } },
        { id: 'wordParty', a: 'pact', b: 'party', u: 'prob', on: 'compact:promise', run: e => { const x = pactOf(e); return x && e.how === 'broken' ? { v: act.prob(-.4, x.lead), who: pn(x.lead) } : 0; } },
        { id: 'fallEcon', a: 'pact', b: 'econ', u: 'mood', on: 'compact:end', run: e => (e.how === 'collapsed' ? { v: act.mood(-3) } : 0) },
        { id: 'fallInner', a: 'pact', b: 'inner', u: 'cohesion', on: 'compact:end', run: e => { const x = pactOf(e); return x && e.how === 'collapsed' ? { v: act.cohesion(-5, x.lead), who: pn(x.lead) } : 0; } },
        { id: 'fallPress', a: 'pact', b: 'press', u: 'story', on: 'compact:end', run: e => (e.how === 'collapsed' ? { v: print(e.title, 0) } : 0) },
        // 선거운동
        { id: 'slip', a: 'vote', b: 'people', u: 'favor', on: 'campaigning:event', run: e => { const c = camp(), f = c && c.faces[e.party], p = f && who(f.name || (P.partyById(e.party) || {}).leaderName); if (!p) return 0; if (e.how === 'scandal') pol().newCase(p.id, { title: L('nCase'), sev: 2 }); return { v: act.person(-3, p, 'favor'), who: p.name }; } },
        { id: 'vowMan', a: 'vote', b: 'people', u: 'trustP', on: 'campaigning:pledge', run: e => { const p = leaderOf(P.partyById(e.party)); return p ? { v: act.person(e.how === 'kept' ? 3 : -5, p, 'trust'), who: p.name } : 0; } },
        { id: 'vowCivil', a: 'vote', b: 'civil', u: 'anger', on: 'campaigning:pledge', run: e => (P.isGov(P.partyById(e.party) || {}) ? { v: act.anger(e.how === 'kept' ? -6 : 8) } : 0) },
        { id: 'vowPact', a: 'vote', b: 'pact', u: 'trust', on: 'campaigning:pledge', run: e => (e.how === 'broken' && pacts().some(x => same(x.lead, e.party)) ? { v: act.trust(-3, e.party) } : 0) },
        // 입법 · 총선 · 경제 · 정변 · 기사 — scan()이 알린다
        { id: 'lost', a: 'law', b: 'inner', u: 'cohesion', on: 'law:failed', run: () => { const l = lead(); return l && P.shareOf(l) > 50 ? { v: act.cohesion(-3, l.id), who: l.name } : 0; } },
        { id: 'veto', a: 'law', b: 'pact', u: 'trust', on: 'law:vetoed', run: () => ({ v: act.trust(-2) }) },
        { id: 'pollInner', a: 'vote', b: 'inner', u: 'cohesion', on: 'vote:result', run: e => { e.diff.forEach(([id, d]) => act.cohesion(clamp(d * 40, -10, 6), id)); const w = e.diff.filter(([id]) => recOf(id)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; return w ? { v: clamp(w[1] * 40, -10, 6), who: pn(w[0]) } : 0; } },
        { id: 'pollMan', a: 'vote', b: 'people', u: 'favor', on: 'vote:result', run: e => { if (!pol()) return 0; let top = null; e.diff.forEach(([id, d]) => { const p = leaderOf(P.partyById(id)); if (!p) return; const v = clamp(d * 30, -8, 8); act.person(v, p, 'favor', 'fame'); if (!top || Math.abs(v) > Math.abs(top.v)) top = { v, who: p.name }; }); return top || 0; } },
        { id: 'pollPact', a: 'vote', b: 'pact', u: 'trust', on: 'vote:result', run: e => { const l = lead(), d = l && e.diff.find(([id]) => same(id, l.id)); return d && d[1] < -.03 ? { v: act.trust(-6, l.id) } : 0; } },
        { id: 'shockCivil', a: 'econ', b: 'civil', u: 'anger', on: 'econ:crisis', run: () => ({ v: act.anger(6) }) },
        { id: 'shockMan', a: 'econ', b: 'people', u: 'trustP', on: 'econ:crisis', run: () => { const p = minister(FIN); return p ? { v: act.person(-5, p, 'trust', 'favor'), who: p.name } : 0; } },
        { id: 'shockPact', a: 'econ', b: 'pact', u: 'trust', on: 'econ:crisis', run: () => ({ v: act.trust(-2) }) },
        { id: 'coupEcon', a: 'army', b: 'econ', u: 'mood', on: 'army:coup', run: () => ({ v: act.mood(-8) }) },
        { id: 'coupCourt', a: 'army', b: 'court', u: 'indep', on: 'army:coup', run: () => ({ v: act.indep(-12) }) },
        { id: 'coupCivil', a: 'army', b: 'civil', u: 'anger', on: 'army:coup', run: () => ({ v: act.anger(15) }) },
        { id: 'named', a: 'press', b: 'people', u: 'fame', on: 'press:article', run: e => { if (!pol()) return 0; const text = `${e.art.title} ${e.art.subtitle || ''}`, hit = P.people().filter(p => (p.name || '').length > 1 && text.includes(p.name)).slice(0, 5); hit.forEach(p => act.person(3, p, 'fame')); return hit.length ? { v: 3, who: hit.map(p => p.name).join(' · ') } : 0; } },
    ];
    const linkOf = Object.fromEntries(LINKS.map(l => [l.id, l])), awake = () => D().on && HemiPlay.on('flow'), isOn = l => awake() && !D().off[l.id], power = () => POWER[D().power] || 1;
    // 사건의 크기 — 심각도에 수사 · 재판 · 유죄를 곱한다. 무혐의면 되돌린다
    const scale = e => num(e.sev, 2) * ({ rumour: 1, probe: .7, trial: 1.2, guilty: 2, cleared: -1 }[e.how] ?? 0) * power();
    const partyOf = id => { const p = pol() && pol().person(id); return p ? P.partyById(p.partyId) || null : null; }, struck = e => (e.how === 'struck' ? mod('review').D.cases.find(c => same(c.id, e.cid)) : null), big = e => { const c = mod('impeach').D.cases.find(x => same(x.id, e.cid)); return c && ['president', 'pm'].includes(c.kind) ? c : null; };
    const pactOf = e => mod('compact').D.pacts.find(x => same(x.id, e.pid));
    // 지방선거에서 늘거나 줄어든 단체장 수
    function gains(e) { const r = mod('localgov').D.elections.find(x => same(x.id, e.eid)), c = {}; if (!r) return []; r.rows.forEach(x => { if (same(x.head, x.before)) return; if (x.head) c[x.head] = (c[x.head] || 0) + 1; if (x.before) c[x.before] = (c[x.before] || 0) - 1; }); return Object.entries(c).filter(([, n]) => n).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); }

    // ---- 번지기 ----
    let chain = [], quiet = false;
    function tally(l, v) { const m = monthOf(); const f = D().flow[l.id] || (D().flow[l.id] = {}); f[m] = Math.round((num(f[m]) + v) * 100) / 100; const ks = Object.keys(f); if (ks.length > 14) delete f[ks.sort((a, b) => a - b)[0]]; }
    const monthOf = () => { const k = P.nowKey(); return k ? P.monthIdx(k) : 0; };
    function emit(name, title, e, only) {
        if (quiet || !awake() || chain.length > DEEP) return; const top = !chain.length, node = top ? { id: newId('s'), key: P.nowKey(), from: name, title: String(title || '').slice(0, 160), kids: [] } : chain[chain.length - 1]; if (!top && title) node.said = [...arr(node.said), String(title).slice(0, 160)].slice(0, 4);
        const again = top && D().feed.slice(0, 12).find(n => n.from === name && n.title === node.title && P.between(n.key, node.key) < 31); if (top) { chain.push(node); fade = again ? 1 / (1 + num(again.n, 1) * .6) : 1; } const used = chain.map(n => n.link);
        try { (only ? [only] : LINKS.filter(l => l.on === name)).forEach(l => { if (!isOn(l) || used.includes(l.id)) return; const kid = { link: l.id, kids: [] }; chain.push(kid); let r = 0; try { r = l.run({ title, ...e }); } finally { chain.pop(); } if (!r || !r.v) return; kid.v = Math.round(r.v * 100) / 100; if (r.who) kid.who = r.who; node.kids.push(kid); tally(l, kid.v); }); }
        finally { if (top) { chain = []; fade = 1; } }
        if (!top || !node.kids.length) return; delete node.press; M.touched = true;
        if (again && merge(again.kids, node.kids)) { again.n = num(again.n, 1) + 1; again.last = node.key; D().feed = [again, ...D().feed.filter(n => n !== again)]; return; }
        D().feed.unshift(node); D().feed = D().feed.slice(0, 160);
    }
    // 되풀이된 일은 한 줄로 모은다
    function merge(a, b) { b.forEach(k => { const o = a.find(x => x.link === k.link); if (!o) { a.push(k); return; } o.v = Math.round((num(o.v) + num(k.v)) * 100) / 100; if (k.said) o.said = k.said; merge(o.kids, k.kids); }); return true; }
    const NAME = { politicians: 'people', civil: 'civil', review: 'court', impeach: 'court', court: 'court', localgov: 'local', compact: 'pact', campaigning: 'vote', law: 'law', vote: 'vote', econ: 'econ', army: 'army', press: 'press', appr: 'appr' };
    P.order.forEach(m => { const o = m.log; m.log = function (kind, title, text, extra) { const e = o.apply(this, arguments); emit(`${m.key}:${kind}`, title, extra || {}); return e; }; });

    // 기록을 따로 두는 곳 — 새로 생긴 것만 알린다. 세이브를 열거나 되돌리면 그때의 상태를 기준으로 다시 센다
    let seen = null;
    const st = b => { try { return getBillOverallStatus(b); } catch (e) { return ''; } }, artIds = () => arr(P.NW.state.articles).filter(a => a.status === 'published').map(a => String(a.id)), ecoEv = () => arr(window.HemiEconomy && HemiEconomy.state && HemiEconomy.state.events);
    const look = () => ({ bill: Object.fromEntries(bills.map(b => [b.id, st(b)])), rec: arr(elecRecords).map(r => String(r.id)), ecoN: ecoEv().length, coup: arr(window.HemiCoup && HemiCoup.log).length, art: artIds() });
    function scan() {
        if (chain.length) return; const n = look(), o = seen; seen = n; if (!o || !awake()) return;
        bills.forEach(b => { const s = n.bill[b.id]; if (o.bill[b.id] && o.bill[b.id] !== s && ['failed', 'vetoed', 'passed'].includes(s)) emit('law:' + s, L('law_' + s, { t: b.title }), { id: b.id }); });
        arr(elecRecords).filter(r => !o.rec.includes(String(r.id))).forEach(r => { const prev = arr(elecRecords).filter(x => o.rec.includes(String(x.id)) && (x.chamberType || 'house') === (r.chamberType || 'house'))[0], tot = l => sum(arr(l).map(p => p.seats)) || 1; if (!prev) return; const was = Object.fromEntries(arr(prev.parties).map(p => [p.id, num(p.seats) / tot(prev.parties)])); emit('vote:result', r.title || L('elec'), { diff: arr(r.parties).map(p => [String(p.id), num(p.seats) / tot(r.parties) - num(was[p.id])]).filter(([, d]) => Math.abs(d) > .01) }); });
        ecoEv().slice(o.ecoN).filter(v => v.kind === 'crisis' || (v.kind === 'cycle' && /slump/.test(v.key || ''))).slice(-2).forEach(v => emit('econ:crisis', (v.key ? i18n(v.key, v.vars) : v.label) || L('crisis'), {}));
        if (n.coup > o.coup) emit('army:coup', L('coup'), {}); arr(P.NW.state.articles).filter(a => n.art.includes(String(a.id)) && !o.art.includes(String(a.id))).slice(0, 3).forEach(a => emit('press:article', a.title, { art: a }));
        seen = look();
    }

    function day(c) {
        if (!awake()) return; const f = Math.min(c.days, 366) / 30.4, k = power();
        LINKS.forEach(l => {
            if (!isOn(l)) return;
            if (l.odds) { const p = l.odds(); if (p > 0 && Math.random() < 1 - Math.pow(1 - p, f * k)) emit(l.a + ':self', l.title(), {}, l); return; }
            if (!l.read || (l.need && !l.need())) return;
            (l.each ? l.each() : [null]).forEach(x => { const id = l.id + (x ? '|' + x.id : ''), v = num(D().pend[id]) + num(l.read(x)) * Math.min(f, 12) * k; if (Math.abs(v) < l.step) { if (v) D().pend[id] = v; else delete D().pend[id]; return; } const n = Math.trunc(v / l.step) * l.step; D().pend[id] = Math.round((v - n) * 1000) / 1000; if (l.put(r1(n), x)) tally(l, r1(n)); });
        });
        if (c.months || !D().past.length) { D().past.push({ m: monthOf(), v: Object.fromEntries(P.realParties().map(p => [p.id, P.probOf(p, 'house')])) }); D().past = D().past.slice(-4); }
        M.touched = true; scan();
    }

    // ---- 화면 ----
    const arrow = l => `<span class="lk-ar"><b>${esc(L('n_' + l.a))}</b><i aria-hidden="true">→</i><b>${esc(L('n_' + l.b))}</b></span>`, val = (l, v) => (['start', 'story', 'broken', 'ended'].includes(l.u) ? L('u_' + l.u, { n: v }) : `${L('u_' + l.u)} ${signed(v)}`), good = (l, v) => (['anger', 'start', 'broken'].includes(l.u) ? v < 0 : v > 0);
    const chip = (l, v, who) => `<span class="lk-v ${['story', 'ended'].includes(l.u) ? '' : good(l, v) ? 'up' : 'dn'}">${esc(val(l, v))}${who ? ` <small>${esc(who)}</small>` : ''}</span>`;
    // 지금 흐르고 있는 것 — 세기 순서로
    function live() {
        const out = []; LINKS.filter(l => l.read && isOn(l) && (!l.need || l.need())).forEach(l => (l.each ? l.each() : [null]).forEach(x => { const v = num(l.read(x)) * power(); if (Math.abs(v) >= .05) out.push({ l, v, who: x ? x.name : l.who ? pn(l.who()) : '', w: Math.abs(v) / l.step }); }));
        LINKS.filter(l => l.odds && isOn(l)).forEach(l => { const p = l.odds() * power(); if (p > .01) out.push({ l, odds: p, w: p * 30 }); }); return out.sort((a, b) => b.w - a.w);
    }
    const tree = (n, d) => `<li>${arrow(linkOf[n.link])}${chip(linkOf[n.link], n.v, n.who)}<div class="nw-dim">${esc(L('t_' + n.link))}</div>${arr(n.said).map(s => `<div class="lk-said">${esc(s)}</div>`).join('')}${n.kids.length ? `<ul>${n.kids.map(k => tree(k, d + 1)).join('')}</ul>` : ''}</li>`;
    const many = n => sum(n.kids.map(k => 1 + many(k)));
    const view = {
        now() {
            if (!awake()) return H.empty(L('offT'), H.btn('turn', L('turnOn'), 'nw-primary')); const l = live(), q = M.ui.node;
            const rows = q ? l.filter(x => x.l.a === q || x.l.b === q) : l;
            return H.row(H.btn('disp', L('showMap'), 'nw-primary') + (q ? H.btn('node', L('allNodes', { n: L('n_' + q) }), '', '') : '')) + (rows.length ? rows.slice(0, 40).map(x => `<div class="lk-row">${arrow(x.l)}${x.odds ? `<span class="lk-v dn">${esc(L('odds', { p: Math.round(x.odds * 100) }))}</span>` : chip(x.l, x.v, x.who)}<div class="nw-dim">${esc(L('t_' + x.l.id))}</div></div>`).join('') : H.empty(L('calm')));
        },
        spread() { const l = D().feed.filter(n => !M.ui.node || touches(n, M.ui.node)); return l.length ? l.slice(0, 60).map((n, i) => `<details class="pp-card pvk-card" data-k="s${n.id}" ${i < 3 ? 'open' : ''}><summary><span class="lk-src">${esc(L('n_' + (NAME[n.from.split(':')[0]] || 'econ')))}</span> ${esc(n.title)} <span class="nw-dim">${esc(P.dateText(n.last || n.key))}${n.n > 1 ? ' · ' + esc(L('times', { n: n.n })) : ''} · ${esc(L('reach', { n: many(n) }))}</span></summary><ul class="lk-tree">${n.kids.map(k => tree(k, 1)).join('')}</ul></details>`).join('') : H.empty(L('noSpread')); },
        all() {
            return H.check('d/on', D().on, L('onT')) + (HemiPlay.note('flow') ? H.dim(HemiPlay.note('flow')) : '') + H.sec(L('powerT'), `<div class="pp-seg">${POWER.map((_, i) => `<button type="button" data-a="power" data-v="${i}" class="${D().power === i ? 'on' : ''}" aria-pressed="${D().power === i}">${esc(L('p' + i))}</button>`).join('')}</div>`)
                + NODES.map(n => { const l = LINKS.filter(x => x.a === n); return l.length ? `<details class="pp-card pvk-card" data-k="n${n}"><summary>${esc(L('fromT', { n: L('n_' + n) }))} <span class="nw-dim">${l.filter(isOn).length}/${l.length}</span></summary>${l.map(x => `<label class="lk-row lk-ck"><input type="checkbox" data-set="u/tick" data-link="${x.id}" ${D().off[x.id] ? '' : 'checked'}>${arrow(x)}<div class="nw-dim">${esc(L('t_' + x.id))}</div></label>`).join('')}</details>` : ''; }).join('');
        },
    };
    const touches = (n, q) => (n.from && NAME[n.from.split(':')[0]] === q) || n.kids.some(k => linkOf[k.link].b === q || linkOf[k.link].a === q || touches(k, q));

    // 연결 그림 — 최근 석 달 동안 오간 양만큼 굵다
    function draw(box) {
        const W = 720, HH = 560, cx = W / 2, cy = HH / 2, rx = 268, ry = 212, q = M.ui.node || '', at = Object.fromEntries(NODES.map((n, i) => { const t = i / NODES.length * Math.PI * 2 - Math.PI / 2; return [n, [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]]; })), now = monthOf(), busy = {};
        LINKS.forEach(l => { const f = D().flow[l.id]; if (!f) return; const n = sum(Object.entries(f).filter(([m]) => now - m < 3).map(([, v]) => Math.abs(v))) / (l.step || 1.5); if (n) { const k = l.a + '|' + l.b; busy[k] = (busy[k] || 0) + n; } });
        const edges = [...new Set([...LINKS.filter(isOn).map(l => l.a + '|' + l.b), ...BASE.map(b => b.join('|'))])], top = Math.max(1, ...Object.values(busy)), seenBy = n => !q || n === q || edges.some(e => e === `${q}|${n}` || e === `${n}|${q}`);
        const path = e => { const [a, b] = e.split('|'), [x1, y1] = at[a], [x2, y2] = at[b], dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy) || 1, mx = (x1 + x2) / 2 + (cx - (x1 + x2) / 2) * .35 - dy / d * 14, my = (y1 + y2) / 2 + (cy - (y1 + y2) / 2) * .35 + dx / d * 14, ex = x2 - (x2 - mx) / Math.hypot(x2 - mx, y2 - my) * 34, ey = y2 - (y2 - my) / Math.hypot(x2 - mx, y2 - my) * 24, hot = busy[e], on = !q || a === q || b === q; return `<path d="M${r1(x1)} ${r1(y1)} Q${r1(mx)} ${r1(my)} ${r1(ex)} ${r1(ey)}" class="lk-e ${hot ? 'hot' : ''} ${on ? '' : 'off'}" stroke-width="${hot ? r1(1.6 + Math.sqrt(hot / top) * 4) : 1}" marker-end="url(#lk${hot ? 'H' : 'N'})"><title>${esc(L('n_' + a))} → ${esc(L('n_' + b))}</title></path>`; };
        const list = q ? LINKS.filter(l => l.a === q || l.b === q) : [];
        box.innerHTML = `<h3>${esc(L('mapT'))}</h3><div class="nw-dim">${esc(L('mapHint'))}</div><svg class="lk-svg" viewBox="0 0 ${W} ${HH}" role="group" aria-label="${esc(L('mapT'))}"><defs>${['N', 'H'].map(k => `<marker id="lk${k}" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="${k === 'H' ? 9 : 7}" markerHeight="${k === 'H' ? 9 : 7}" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L8 4L0 8Z" class="lk-m${k}"/></marker>`).join('')}</defs>${edges.sort((a, b) => (busy[a] || 0) - (busy[b] || 0)).map(path).join('')}
            ${NODES.map(n => `<g class="lk-n ${n === q ? 'on' : ''} ${seenBy(n) ? '' : 'off'}" data-a="node" data-v="${n}" role="button" tabindex="0" aria-pressed="${n === q}" transform="translate(${r1(at[n][0])} ${r1(at[n][1])})"><rect x="-46" y="-17" width="92" height="34"/><text text-anchor="middle" dy="4.5">${esc(L('n_' + n))}</text></g>`).join('')}</svg>
            ${q ? `<div class="lk-two">${[['a', 'outT'], ['b', 'inT']].map(([k, t]) => `<div>${H.sec(L(t, { n: L('n_' + q) }), list.filter(l => l[k] === q).map(l => `<div class="lk-row">${arrow(l)}<div class="nw-dim">${esc(L('t_' + l.id))}</div></div>`).join('') || H.dim(L('none')))}</div>`).join('')}</div>` : ''}`;
    }

    const M = P.module({
        key: 'links', main: 'nation', sub: 'links', after: 'subTabAnnals', fresh, views: ['now', 'spread', 'all'], view, day, lock: 'opinion', count: v => (v === 'spread' ? D().feed.filter(n => P.between(n.key, P.nowKey()) < 31).length : 0),
        clean(d) { d.on = d.on !== false; d.power = clamp(Math.round(num(d.power, 1)), 0, 2); ['off', 'flow', 'pend'].forEach(k => { d[k] = obj(d[k]); }); d.past = arr(d.past).filter(x => x && x.v); const ok = l => arr(l).filter(k => k && linkOf[k.link]).map(k => ({ ...k, kids: ok(k.kids) })); d.feed = arr(d.feed).filter(n => n && n.from).map(n => ({ ...n, kids: ok(n.kids) })); },
        loaded() { seen = null; chain = []; setTimeout(() => { seen = look(); }, 0); },
        changed(path, val, old, elm) { if (path !== 'u/tick') return; const id = elm.dataset.link; if (M.blocked('d/off')) return; if (val) delete D().off[id]; else D().off[id] = true; M.touched = true; if (typeof noteStateTouched === 'function') noteStateTouched(); }, // eslint-disable-line no-undef
        on: { turn() { D().on = true; HemiPlay.setOwn('flow', true); }, power(v) { if (M.blocked('d/power')) return false; D().power = +v; }, disp() { M.showDisp(); return false; }, node(v) { M.ui.node = M.ui.node === v ? '' : v; M.render(); return false; } },
        disp: { draw },
    });
    const D = () => M.D, L = M.L; HemiPlay.listen(id => { if (id === 'flow') M.render(); });
    document.getElementById('pvDispLinks').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const n = e.target.closest('.lk-n'); if (!n) return; e.preventDefault(); const v = n.dataset.v; M.def.on.node(v); const b = document.querySelector(`#pvDispLinks .lk-n[data-v="${v}"]`); if (b) b.focus(); });
    P.wrap('refreshUI', function (o, a) { const r = o.apply(this, a); scan(); return r; });
    P.css(`.lk-row { padding: 8px 0; border-bottom: 1px solid var(--pv-line); display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; } .lk-row > .nw-dim { flex: 1 0 100%; } .lk-ck { cursor: pointer; } .lk-ar { display: inline-flex; gap: 6px; align-items: center; color: var(--pv-text); font-size: .84rem; } .lk-ar b { font-weight: 600; } .lk-ar i { font-style: normal; color: var(--pv-dim); }
        .lk-v { font-size: .78rem; font-variant-numeric: tabular-nums; color: var(--pv-dim); } .lk-v.up { color: #2f9e6a; } .lk-v.dn { color: #e5484d; } .lk-v small { color: var(--pv-dim); } html[data-theme-mode="light"] .lk-v.up { color: #1b7a4b; } html[data-theme-mode="light"] .lk-v.dn { color: #c2272d; }
        .lk-src { font-size: .72rem; color: var(--pv-dim); border: 1px solid var(--pv-line); padding: 1px 6px; margin-right: 4px; } .lk-tree, .lk-tree ul { list-style: none; margin: 0; padding: 0; } .lk-tree ul { margin: 6px 0 0 4px; padding-left: 14px; border-left: 2px solid var(--pv-line); } .lk-tree li { padding: 6px 0; } .lk-tree .lk-v { margin-left: 10px; } .lk-said { font-size: .78rem; color: var(--pv-text); }
        .lk-svg { width: 100%; height: auto; flex: 0 0 auto; display: block; } .lk-e { fill: none; stroke: var(--pv-dim); opacity: .28; } .lk-e.hot { stroke: #3987e5; opacity: .9; } .lk-e.off { opacity: .06; } .lk-mN { fill: var(--pv-dim); } .lk-mH { fill: #3987e5; } .lk-n { cursor: pointer; } .lk-n rect { fill: var(--lk-bg, #14181d); stroke: var(--pv-line); stroke-width: 1.5; } html[data-theme-family="modern"] .lk-n rect { fill: var(--m-surface); rx: 6px; } .lk-n text { fill: var(--pv-text); font-size: 13px; font-family: inherit; } .lk-n.on rect { stroke: #3987e5; stroke-width: 2.5; } .lk-n.off { opacity: .35; } .lk-n:hover rect, .lk-n:focus-visible rect { stroke: var(--pv-text); } .lk-n:focus { outline: none; }
        .lk-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 6px 24px; }`);
    M.api = { LINKS, live, emit, scan, act, feed: () => D().feed, many };
})();
