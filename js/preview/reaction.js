// ===== 행동 연동 (1.7.9 미리보기) — 행동마다 정당 지지율이 반응한다 =====
// 행동 = { dir: [경제, 사회], pop, size, … }
//   dir  정책의 방향. 경제 -1(나눔 · 국가) ~ 1(시장), 사회 -1(자유 · 개방) ~ 1(질서 · 전통)
//   pop  성향과 상관없이 국민이 반기는 정도 -1 ~ 1
//   size 크기 — 지지율 30%인 정당이 가장 세게 반응할 때의 %p
// 한 쪽(정부 · 정당)이 얻으면 그만큼 다른 당이 잃는다. 떠난 표는 그 행동에 반대하는 당으로, 새로 온 표는 생각이 가까운 당에서.
//
// 하루의 시작(base)과 지금을 견줘 바뀐 것만 본다. 같은 날 세율을 열 번 고쳐도 한 번이고, 되돌리면 반응도 되돌아간다.
// 켜고 끄기는 기기 설정(설정 › 진행 · 연출 › 연동, js/play-prefs.js의 action) — 기본은 켜짐. 화면과 세이브 칸은 js/preview/issues.js가 맡는다.
/* global i18n, bills, ideologies, findIdeology, president, pm, collectiveChair, cabinetMembers, emergencyPowers, govType, getBillOverallStatus, dotCache, voteState, activeBillId, parties */
(function () {
    'use strict';
    const P = window.HemiKit; if (!P) return;
    const { arr, obj, num, sum, clamp, r1, same, newId } = P, L = (k, v) => i18n('pv.react.' + k, v), r2 = v => Math.round(v * 100) / 100;
    const on = () => HemiPlay.on('action');
    let D = null, host = null; // issues 모듈의 세이브 칸과 화면

    // ---- 정당 성향 — 이념 이름에서 짐작하고, 이름을 모르면 이념 목록의 순서(왼쪽 → 오른쪽)로. 직접 고친 값(D.lean)이 먼저 ----
    const LEAN = [
        [/국가사회주의|나치|파시|nazi|fasc|national social/i, 10, 95], [/무정부|아나키|anarch/i, -70, -90], [/자유지상적 사회|좌파 자유지상|libertarian social|left.libert/i, -60, -70], [/전체주의적|권위주의적 사회|stalin/i, -85, 75],
        [/공산|볼셰|마르크스|혁명적 사회|변혁적 사회|communis|marx|revolutionary soc|共産/i, -95, 15], [/민주사회|democratic social/i, -70, -35], [/사회민주|social.?democ|社会民主/i, -45, -30], [/좌익 (내|민)|left.{0,6}national/i, -55, 35], [/국가주의|statis/i, -10, 60], [/사회주의|socialis|社会主義/i, -80, -5],
        [/기본소득|basic income/i, -55, -45], [/녹색 자유|green lib/i, 5, -50], [/생태|녹색|환경|green|ecolog/i, -35, -55], [/좌익중도|중도좌|centre.left|center.left/i, -25, -15], [/진보 빅|progressive big/i, -30, -30],
        [/신자유|neo.?lib/i, 60, -5], [/고전적 자유|시장자유|자유시장|classical lib|free.market|market lib/i, 55, -20], [/자유지상|libertarian/i, 75, -60], [/사회자유|개혁자유|현대자유|입헌자유|social lib|modern lib|reform lib/i, -12, -35], [/진보|민중민주|progressiv|革新/i, -45, -50], [/디지털 민주|digital/i, 0, -45],
        [/기독교 민주|christian dem/i, 15, 25], [/불교|종교|국교회|buddh|church|relig/i, -5, 25], [/개혁적 보수|온건 ?보수|moderate cons|reform cons/i, 25, 20], [/신보수|neo.?con/i, 55, 40], [/사회보수|social cons/i, 20, 60], [/반공|anti.?commun/i, 35, 65], [/국민보수|national cons/i, 30, 62], [/보수 빅|conservative big/i, 25, 25],
        [/트럼프|trump/i, 35, 65], [/좌익 ?대중|left.{0,6}populis/i, -50, 0], [/대중주의|포퓰|populis/i, 18, 65], [/내[셔서]널|내서녈|민족|국수|제일주의|nationalis|america first|japan first/i, 20, 70], [/군부|군국|권위|독재|militar|authorit|dictator/i, 20, 88], [/왕당|군주|monarch|royalis/i, 30, 75], [/보수|conserv|保守/i, 38, 42], [/자유|liberal|自由/i, 15, -28], [/중도|온건|빅텐트|centr|moderate|big tent/i, 2, 0], [/지역|단일쟁점|region|single.issue/i, 0, 5],
    ];
    function guess(p) {
        const f = (() => { try { return findIdeology(p.ideologyId); } catch (e) { return null; } })(), names = f ? [f.name, f.parentName] : [];
        for (const n of names) { const hit = n && LEAN.find(([re]) => re.test(n)); if (hit) return { x: hit[1], y: hit[2] }; }
        const l = arr(ideologies).filter(i => i.id !== 9999), at = l.findIndex(i => same(i.id, f && f.parentId != null ? f.parentId : p.ideologyId)), t = at < 0 || l.length < 2 ? .5 : at / (l.length - 1); return { x: Math.round(-80 + t * 160), y: Math.round(-20 + t * 80) };
    }
    const lean = p => (D && D.lean[p.id]) || guess(p), fit = (p, dir) => { const v = lean(p); return clamp((dir[0] * v.x + dir[1] * v.y) / 100, -1, 1); }, near = (a, b) => { const u = lean(a), v = lean(b); return 1 - Math.min(1, Math.hypot(u.x - v.x, u.y - v.y) / 200); };

    // ---- 반응 계산 ----
    const pr = p => P.probOf(p, 'house'), live = () => P.realParties().filter(p => p.status !== 'dissolved' && p.status !== 'banned' && (pr(p) > 0 || P.seatsOf(p) > 0));
    const POWER = [.8, 1.5, 2.6], force = () => (D ? POWER[D.power] || POWER[1] : POWER[1]); // 약하게 · 보통 · 강하게
    const heft = p => clamp(Math.sqrt(Math.max(pr(p), .5) / 30), .12, 1.25); // 작은 당은 작게 움직인다
    const chief = () => { const l = P.rulers().filter(p => p.status !== 'dissolved'); return l.sort((a, b) => P.seatsOf(b, 'house') - P.seatsOf(a, 'house') || pr(b) - pr(a))[0] || null; };
    // a: { by: 'gov' | [정당 id], dir, pop, size, votes: { 정당: -1 ~ 1 }, own: { 정당: %p } } → { 정당: [바뀜, 까닭] } | null
    // 까닭: f(지지층) · p(국민)에 + - 를 붙이고, 남의 표가 오간 당은 g(얻음) · l(내줌)
    function react(a) {
        const ps = live(), tot = sum(ps.map(pr)), dir = a.dir || [0, 0], pop = num(a.pop), size = num(a.size, 1) * force(), e = {}; if (tot <= 0) return null;
        const code = (f, v) => (Math.abs(f) >= .12 ? (f > 0 ? 'f+' : 'f-') : '') + (Math.abs(v) >= .1 ? (v > 0 ? 'p+' : 'p-') : ''), put = (p, v, c) => { if (Math.abs(v) < .004) return; const o = e[p.id]; e[p.id] = [(o ? o[0] : 0) + v, c]; };
        if (a.votes) ps.forEach(p => { const s = a.votes[p.id]; if (s) { const f = fit(p, dir) * s, v = pop * s; put(p, size * (.4 * v + .5 * f) * heft(p), 'v' + code(f, v)); } });
        if (a.own) ps.forEach(p => { if (a.own[p.id]) put(p, a.own[p.id] * heft(p) * force(), 'o'); });
        if (a.by) { const boss = chief(); ps.filter(p => (a.by === 'gov' ? P.isGov(p) : a.by.some(id => same(id, p.id)))).forEach(p => { const f = fit(p, dir); put(p, size * (.55 * pop + .45 * f) * (a.by !== 'gov' || same(p.id, (boss || {}).id) ? 1 : .6) * heft(p), code(f, pop)); }); }
        const act = Object.keys(e); if (!act.length) return null; act.forEach(id => { e[id][0] = clamp(e[id][0], -pr(P.partyById(id)) * .4, 6); });
        // 남은 당이 거꾸로 움직인다. 표결처럼 모두가 나선 일은 다 함께 조금씩 맞춘다
        const net = sum(act.map(id => e[id][0])), rest = ps.filter(p => !e[p.id]), pool = rest.length ? rest : ps, way = a.own ? ps.find(p => a.own[p.id]) : null;
        const w = pool.map(p => Math.max(pr(p), net < 0 ? .5 : 0) * Math.max(.1, way ? near(way, p) : 1 + (net < 0 ? -1 : 1) * .9 * fit(p, dir))), all = sum(w); if (all <= 0) return e;
        pool.forEach((p, i) => { const v = clamp(-net * w[i] / all, -pr(p) * .4, 6); if (e[p.id]) e[p.id][0] += v; else if (Math.abs(v) >= .004) e[p.id] = [v, v > 0 ? 'g' : 'l']; });
        // 찬반이 엇비슷하게 갈려 거의 지워진 일도 화면에서 보일 만큼은 움직인다 (누가 얻고 잃는지는 그대로)
        const top = Math.max(...Object.values(e).map(v => Math.abs(v[0]))), least = .1 * clamp(num(a.size, 1) / .3, .3, 1.5) * force() / POWER[1]; if (top >= .004 && top < least) Object.keys(e).forEach(id => { e[id][0] *= least / top; });
        Object.keys(e).forEach(id => { e[id][0] = r2(e[id][0]); if (!e[id][0]) delete e[id]; });
        return Object.keys(e).length ? e : null;
    }
    // 지지율은 0.1 단위라 남는 끝수는 모아 둔다. mem은 아직 잊히지 않은 몫 — 달마다 조금씩 되돌아간다
    function shift(pid, v, keep) { const p = P.partyById(pid); if (!p || !v) return; D.carry[pid] = num(D.carry[pid]) + v; const n = Math.trunc(r2(D.carry[pid]) * 10) / 10; if (n) { P.addProb(pid, n); D.carry[pid] = r2(D.carry[pid] - n); } if (!keep) D.mem[pid] = r2(num(D.mem[pid]) + v); }
    const apply = (e, s = 1) => Object.keys(e).forEach(id => shift(id, e[id][0] * s));
    function fade(months) { const k = 1 - Math.pow(.92, months); Object.keys(D.mem).forEach(id => { const v = D.mem[id] * k; if (!P.partyById(id) || Math.abs(D.mem[id]) < .02) { delete D.mem[id]; return; } shift(id, -v, true); D.mem[id] = r2(D.mem[id] - v); }); }

    // ---- 지금 모습 — 행동으로 바뀌는 것만 ----
    const eco = () => { const e = window.HemiEconomy; return e && e.ready ? e.state : null; }, st = b => { try { return getBillOverallStatus(b); } catch (x) { return ''; } }, name = o => (o && o.name) || '';
    const mod = k => P.mods[k], hist = () => obj(window.HemiPartyPolitics && HemiPartyPolitics.state.parties), media = () => (window.HemiMedia ? HemiMedia.state : null);
    const map = (l, k, v) => Object.fromEntries(l.map(x => [k(x), v(x)]));
    function look() {
        const E = eco(), m = media(), cv = mod('civil');
        return { bill: map(arr(bills), b => b.id, b => ({ passed: 'y', failed: 'n', vetoed: 'v' }[st(b)] || '')), eco: E ? { rate: E.settings.indep ? null : E.nat.rate, print: E.nat.print, sys: E.sys, indep: !!E.settings.indep, spend: { ...E.spend }, tax: { ...E.taxes }, temp: arr(E.temps).filter(t => ['qe', 'qt', 'taxcut', 'taxhike'].includes(t.type)).length } : null,
            cab: map(arr(cabinetMembers), c => c.id, c => [c.position || '', name(c)]), gov: P.rulers().map(p => String(p.id)).sort(), type: govType, emer: Object.keys(emergencyPowers).filter(k => emergencyPowers[k].active), party: map(P.realParties(), p => p.id, p => [p.status || '', p.leaderName || '']),
            press: m ? { censor: !!m.press.censor.on, free: num(m.press.freedom, 70), shut: arr(m.outlets).filter(o => o.status === 'shut').length } : null, civil: cv ? { stance: map(cv.api.active(), p => p.id, p => p.stance), law: { ...cv.D.law } } : null, hist: map(Object.keys(hist()), k => k, k => (arr(hist()[k].history).slice(-1)[0] || {}).id || ''), lost: P.keysOf().length };
    }

    // ---- 바뀐 것 → 행동 ----
    const flip = d => [-d[0], -d[1]], size = (d, base, a, b, max) => clamp(a + Math.abs(d) / Math.max(.4, base) * b, a, max);
    // 올릴 때의 [경제, 사회, 민심]
    const TAX = { income: [-.7, 0, -.7], corp: [-.8, 0, -.05], vat: [.25, 0, -.85], social: [-.2, 0, -.5], tariff: [0, .5, -.15], property: [-.9, 0, -.25] }, SPEND = { army: [.25, .8, 0], navy: [.25, .8, 0], science: [0, -.1, .15], education: [-.45, -.15, .45], infra: [-.3, 0, .35], admin: [-.3, .1, -.3], police: [.05, .7, .2], agri: [-.15, .25, .2], welfare: [-.9, -.1, .5], health: [-.6, -.1, .6], royal: [.15, .9, -.4] };
    const TAGGED = { 안보: [.2, .8, 0], 복지: [-.8, -.1, .5], 과학: [0, -.1, .15], 교육: [-.4, -.1, .4], 산업: [-.1, 0, .25], 농업: [-.1, .2, .2], 환경: [-.4, -.4, .2], 국가위신: [.1, .7, -.1] };
    // 법안의 성격 — 태그와 제목에서 읽는다. [찾을 말, 경제, 사회, 민심]
    const TOPIC = [[/감세|세금.{0,6}(인하|감면)|tax (cut|relief)/i, .8, 0, .35, 'cut'], [/증세|세율.{0,4}인상|tax (rise|hike|increase)/i, -.6, 0, -.4, 'tax'], [/규제 ?완화|민영화|자유무역|fta|deregul|privati[sz]|free trade/i, .9, 0, -.05, 'market'], [/국유화|공공 ?임대|nationali[sz]/i, -.9, .05, .1, 'state'], [/최저임금|노동|근로|노조|labou?r|wage|union/i, -.8, -.2, .2, 'work'], [/복지|연금|기초생활|보육|welfare|pension|childcare/i, -.85, -.15, .4, 'welfare'], [/보건|의료|건강|병원|health|medical|hospital/i, -.5, -.1, .35, 'health'],
        [/(이민|난민).{0,8}(제한|금지|추방|강화)|추방|deport|(immigra|asylum).{0,14}(limit|ban|restrict)/i, .1, .85, .05, 'border'], [/이민|난민|귀화|immigra|refugee|asylum|naturali/i, -.2, -.8, -.15, 'migrant'], [/계엄|비상|martial|emergency/i, .1, .9, -.3, 'order'], [/치안|경찰|형법|범죄|처벌|테러|police|crim|penal|terror/i, .1, .8, .2, 'crime'], [/국방|안보|병역|징병|군사|재무장|defen[cs]e|militar|conscript|rearm|security/i, .25, .75, 0, 'arms'], [/인권|평등|차별|표현의 자유|집회|rights|equalit|discriminat|free speech|assembly/i, -.15, -.85, .05, 'rights'], [/반부패|부패|청렴|투명|corrupt|transparen|ethics/i, 0, -.25, .45, 'clean'],
        [/환경|기후|탄소|녹색|에너지|climate|carbon|environment|green|energy/i, -.45, -.5, .1, 'green'], [/주택|부동산|주거|housing|rent|property/i, -.45, 0, .2, 'home'], [/교육|학교|대학|educat|school|universit/i, -.35, -.1, .3, 'school'], [/농업|농민|농촌|어업|farm|agricult|fisher/i, -.1, .3, .15, 'farm'], [/전통|가족|종교|국기|국가 정체성|famil|relig|tradition|flag/i, .1, .75, 0, 'custom'], [/지방|자치|분권|local|devol|autonom/i, 0, -.3, .1, 'local'], [/헌법|개헌|선거제|constitution|electoral/i, 0, 0, 0, 'rule'], [/예산|budget/i, 0, 0, .05, 'budget'], [/경제|산업|기업|투자|재건|econom|industr|business|invest|reconstruct/i, .3, 0, .2, 'growth']];
    function topic(b) { const text = `${arr(b.tags).join(' ')} ${b.title || ''}`, t = TOPIC.find(([re]) => re.test(text)); return t ? { dir: [t[1], t[2]], pop: t[3], id: t[4] } : { dir: [0, 0], pop: .05, id: '' }; }
    const lawOf = b => { const f = b.pv && P.mods[b.pv.mod] && P.mods[b.pv.mod].def.topic; return (f && f(b)) || topic(b); };

    function diff(a, b) {
        const out = [], add = (k, sig, act, t, v) => out.push({ k, sig: String(sig), a: act, t, v: v || {} }), gov = (dir, pop, size, x) => ({ by: 'gov', dir, pop, size, ...x });
        // 법안 — 정부의 성패, 그리고 표결에서 어느 쪽에 섰는지
        arr(bills).forEach(x => {
            const s = b.bill[x.id], was = a.bill[x.id] || ''; if (!s || was) return; const t = lawOf(x), votes = D.votes[x.id], g = P.rulers(), side = votes && g.length ? sum(g.map(p => num(votes[p.id]) * Math.max(1, P.seatsOf(p, 'house')))) / sum(g.map(p => Math.max(1, P.seatsOf(p, 'house')))) : 0, mine = x.pv && x.pv.mod === 'issues', v = { t: x.title };
            const pass = s === 'y', put = { dir: pass ? t.dir : flip(t.dir), pop: pass ? t.pop : -t.pop };
            if (votes && Object.values(votes).some(Boolean)) add('vote:' + x.id, s, { votes: pass ? votes : map(Object.keys(votes), k => k, k => -votes[k]), ...put, size: x.isNoConfidence ? .9 : .7 }, pass ? 'votedY' : 'votedN', v);
            if (mine) return;
            if (x.isNoConfidence) { add('law:' + x.id, s, gov([0, 0], pass ? -.9 : .3, 1), pass ? 'ncY' : 'ncN', v); return; }
            if (s === 'v') add('law:' + x.id, s, gov(flip(t.dir), -.15 - t.pop, .6), 'veto', v);
            else if (pass && side >= 0) add('law:' + x.id, s, gov(t.dir, .15 + t.pop, .5), 'lawY', v); else if (pass) add('law:' + x.id, s, gov([0, 0], -.4, .6), 'lawL', v); else if (side > 0) add('law:' + x.id, s, gov([0, 0], -.6, .6), 'lawN', v);
        });
        // 경제
        const x = a.eco, y = b.eco, E = eco(); if (x && y) {
            const it = k => arr(E.defs && E.defs.items).find(i => i.id === k), tx = k => arr(E.defs && E.defs.taxes).find(i => i.id === k), lab = (kind, k) => { const c = (kind === 'tax' ? tx : it)(k); return c && c.name ? c.name : L((kind === 'tax' ? 'x_' : 's_') + k); };
            Object.keys(y.tax).forEach(k => { const d = r2(num(y.tax[k]) - num(x.tax[k], num(y.tax[k]))); if (Math.abs(d) < .01) return; const [c, s, p] = TAX[k] || [-.4, 0, -.4], base = Math.max(1, num(x.tax[k])); add('tax:' + k, d, gov(d > 0 ? [c, s] : flip([c, s]), d > 0 ? p : -p * .6, size(d, base, .15, 1.8, 1.6)), d > 0 ? 'taxUp' : 'taxDn', { n: lab('tax', k), a: r2(x.tax[k]), b: r2(y.tax[k]) }); });
            Object.keys(y.spend).forEach(k => { const d = r2(num(y.spend[k]) - num(x.spend[k], num(y.spend[k]))); if (Math.abs(d) < .01) return; const c0 = it(k), [c, s, p] = SPEND[k] || TAGGED[arr(c0 && c0.tags)[0]] || [-.3, 0, .1], base = Math.max(1, num(x.spend[k])); add('spend:' + k, d, gov(d > 0 ? [c, s] : flip([c, s]), d > 0 ? p : -p * 1.25, size(d, base, .15, 1.5, 1.6)), d > 0 ? 'spUp' : 'spDn', { n: lab('spend', k), a: r2(x.spend[k]), b: r2(y.spend[k]) }); });
            if (x.rate != null && y.rate != null && Math.abs(y.rate - x.rate) >= .01) { const d = r2(y.rate - x.rate); add('rate', d, gov(d > 0 ? [.4, 0] : [-.3, 0], d > 0 ? -.35 : .25, clamp(.1 + Math.abs(d) * .18, .1, 1.2)), d > 0 ? 'rateUp' : 'rateDn', { a: r2(x.rate), b: r2(y.rate) }); }
            if (Math.abs(y.print - x.print) >= .5) { const d = r2(y.print - x.print); add('print', d, gov(d > 0 ? [-.4, 0] : [.4, 0], d > 0 ? -.2 : 0, clamp(.1 + Math.abs(d) * .06, .1, 1)), d > 0 ? 'prUp' : 'prDn', {}); }
            if (Math.abs(y.sys - x.sys) >= .04) { const d = r2(y.sys - x.sys); add('sys', d, gov(d > 0 ? [1, 0] : [-1, .1], -.05, clamp(.3 + Math.abs(d) * 2, .3, 1.8)), d > 0 ? 'sysUp' : 'sysDn', {}); }
            if (y.indep !== x.indep) add('indep', y.indep, gov(y.indep ? [.4, -.2] : [-.3, .2], y.indep ? .1 : -.1, .4), y.indep ? 'indY' : 'indN', {});
            if (y.temp > x.temp) { const t = arr(E.temps).filter(z => ['qe', 'qt', 'taxcut', 'taxhike'].includes(z.type)).slice(-1)[0].type, m = { qe: [[-.4, 0], .1], qt: [[.5, 0], -.35], taxcut: [[.5, 0], .5], taxhike: [[-.4, 0], -.6] }[t]; add('temp', t + y.temp, gov(m[0], m[1], .6), 'tp_' + t, {}); }
        }
        // 정부 — 정권 · 연정 · 장관
        const inn = b.gov.filter(i => !a.gov.includes(i)), out2 = a.gov.filter(i => !b.gov.includes(i)), nm = i => (P.partyById(i) || {}).name || '?', kept = a.gov.some(i => b.gov.includes(i));
        if (inn.length && !kept && a.gov.length) add('gov', b.gov.join(), gov([0, 0], .8, 1), 'govNew', { n: nm(String((chief() || {}).id)) });
        else if (kept) { const boss = chief(); inn.forEach(i => { const p = P.partyById(i); if (p && boss && !same(p.id, boss.id)) add('gov+' + i, 1, { own: { [i]: .7 - (1 - near(p, boss)) * 2.2 } }, 'govIn', { n: nm(i), l: boss.name }); }); out2.forEach(i => { if (boss && P.partyById(i)) add('gov-' + i, 1, { own: { [boss.id]: -.6 } }, 'govOut', { n: nm(i) }); }); }
        const cs = Object.keys({ ...a.cab, ...b.cab }).map(k => [a.cab[k] || ['', ''], b.cab[k] || ['', '']]).filter(([o, n]) => o[1] !== n[1]).filter(([o]) => !D.quit.includes(o[1]) || !o[1]), moved = new Set(Object.values(b.cab).map(c => c[1]).filter(Boolean)), sacked = cs.filter(([o]) => o[1] && !moved.has(o[1])), named = cs.filter(([, n]) => n[1]);
        if (cs.length && kept) { const pol = mod('politicians'), tr = n => { const q = pol && pol.D.on && pol.api.byName(n); return q ? pol.api.see(q.id).trust - 50 : 0; }, d = sum(named.map(([, n]) => tr(n[1]))) - sum(sacked.map(([o]) => tr(o[1]))); add('cab', cs.map(c => c.map(z => z[1]).join('>')).join(), gov([0, 0], clamp((P.appr() < 45 && sacked.length ? .2 : -.05) + d / 100 - (sacked.length > named.length ? .2 : 0), -.8, .8), clamp(.25 + cs.length * .07, .25, 1)), sacked.length && named.length ? 'cabSwap' : named.length ? 'cabIn' : 'cabOut', { n: (named[0] || sacked[0])[named.length ? 1 : 0][1], p: (named[0] || sacked[0])[named.length ? 1 : 0][0], c: cs.length }); }
        if (a.type !== b.type) add('type', b.type, gov([0, .1], -.15, .8), 'type', {});
        // 비상조치 · 정당 · 언론
        const EM = { martialLaw: [[.1, 1], -.8, 1.7], stateOfEmergency: [[0, .7], -.1, .7], dissolution: [[0, .1], -.3, .8], dissolutionSenate: [[0, .1], -.2, .5], dissolutionHouse: [[0, .1], -.3, .7] };
        b.emer.filter(k => !a.emer.includes(k)).forEach(k => EM[k] && add('emer:' + k, 1, gov(...EM[k]), 'em_' + k, {})); a.emer.filter(k => !b.emer.includes(k) && ['martialLaw', 'stateOfEmergency'].includes(k)).forEach(k => add('emer:' + k, 0, gov([0, -.4], .35, .7), 'emOff', { n: L('en_' + k) }));
        Object.keys(b.party).forEach(k => { const o = a.party[k], n = b.party[k]; if (!o) return; if (n[0] === 'banned' && o[0] !== 'banned') add('ban:' + k, 1, gov([.05, .9], -.35, 1), 'ban', { n: nm(k) }); else if (n[1] && o[1] && n[1] !== o[1]) add('lead:' + k, n[1], { own: { [k]: .45 } }, 'lead', { n: n[1], p: nm(k) }); });
        const u = a.press, w = b.press; if (u && w) { if (u.censor !== w.censor) add('censor', w.censor, gov(w.censor ? [0, .9] : [0, -.7], w.censor ? -.6 : .35, .9), w.censor ? 'cenOn' : 'cenOff', {}); if (w.shut > u.shut) add('shut', w.shut, gov([0, .9], -.55, .7), 'shut', {}); if (Math.abs(w.free - u.free) >= 3 && u.censor === w.censor && w.shut === u.shut) add('free', w.free, gov(w.free < u.free ? [0, .8] : [0, -.6], w.free < u.free ? -.4 : .2, clamp(Math.abs(w.free - u.free) / 25, .2, 1)), w.free < u.free ? 'freeDn' : 'freeUp', {}); }
        // 시민사회 — 대응을 바꾼 것과 집회법 · 노동법
        const c = a.civil, d = b.civil; if (c && d) {
            const ST = { watch: [[0, -.1], 0], talk: [[-.2, -.6], .3], restrict: [[.1, .7], -.1], disperse: [[.2, 1], -.55] };
            Object.keys(d.stance).forEach(k => { const was = c.stance[k] || 'watch', p = mod('civil').api.active().find(z => same(z.id, k)); if (was !== d.stance[k] && p) add('civil:' + k, d.stance[k], gov(...ST[d.stance[k]], clamp(.35 + p.size / P.nationPop() * 40, .35, 1.4)), 'cv_' + d.stance[k], { n: p.name }); });
            ['assembly', 'labour'].forEach(k => { const q = num(d.law[k]) - num(c.law[k]); if (q) add('claw:' + k, d.law[k], gov(k === 'labour' ? [q > 0 ? .8 : -.8, q > 0 ? .4 : -.3] : [0, q > 0 ? .95 : -.8], q > 0 ? -.25 : .15, clamp(.4 + Math.abs(q) * .25, .4, 1.4)), q > 0 ? 'clUp' : 'clDn', { n: L('cl_' + k) }); });
        }
        if (b.lost > a.lost) add('land', b.lost, gov([.1, .6], .9, 1.3), 'landUp', { n: b.lost - a.lost }); else if (b.lost < a.lost) add('land', b.lost, gov([0, 0], -.9, 1.3), 'landDn', { n: a.lost - b.lost });
        // 당내 정치 — 새로 생긴 기록
        const PH = { expel: [-.25, 'phExpel'], left: [-.35, 'phLeft'], resign: [-.2, 'phResign'], elect: [.4, 'phElect'] };
        Object.keys(b.hist).forEach(k => { const l = arr(hist()[k] && hist()[k].history), i = l.findIndex(h => h.id === a.hist[k]); if (!P.partyById(k) || (a.hist[k] && i < 0)) return; l.slice(i + 1).forEach(h => { const r = PH[h.kind]; if (!r || out.some(z => z.k === 'lead:' + k)) return; add(`hist:${k}:${h.id}`, 1, { own: { [k]: r[0] } }, r[1], { n: h.name || h.title || '', p: nm(k) }); }); });
        return out;
    }

    // ---- 바뀔 때마다 — 하루가 끝나기 전에는 고쳐 쓴다 ----
    let busy = false, timer = 0;
    const tired = k => { const kind = k.split(':')[0], now = P.nowKey(), n = D.feed.slice(0, 60).filter(x => x.k.split(':')[0] === kind && (!now || !x.key || P.between(x.key, now) < 60)).length; return 1 / (1 + n * (['vote', 'law', 'issue'].includes(kind) ? .12 : .4)); };
    function record(k, a, t, v, extra) { const e = on() ? react({ ...a, size: num(a.size, 1) * tired(k) }) : null; if (!e) return null; const x = { id: newId('r'), k, key: P.nowKey(), t, v: v || {}, a: { dir: a.dir || [0, 0], pop: r2(num(a.pop)) }, e, ...(extra || {}) }; apply(e); return x; }
    function scan() {
        clearTimeout(timer); timer = 0; if (busy || !D) return; busy = true;
        try {
            if (!D.base) { D.base = look(); return; } if (!on()) { close(); return; }
            const list = diff(D.base, look()), fresh = []; let gone = 0;
            D.open = D.open.filter(o => { if (o.once) return true; const n = list.find(x => x.k === o.k); if (n && n.sig === o.sig) return true; apply(o.e, -1); gone++; return false; });
            list.forEach(n => { if (D.open.some(o => o.k === n.k) || D.none[n.k] === n.sig) return; const x = record(n.k, n.a, n.t, n.v, { sig: n.sig }); if (x) { D.open.unshift(x); fresh.push(x); } else D.none[n.k] = n.sig; });
            if (fresh.length || gone) tell(fresh);
        } finally { busy = false; }
    }
    // 곧바로 일어나고 되돌릴 수 없는 일 (이슈 대처 · 재판 · 탄핵 …)
    function once(k, a, t, v, more) { if (!D) return null; scan(); const x = record(k, a, t, v, { once: 1, ...(more || {}) }); if (x) { D.open.unshift(x); tell([x]); } return x; }
    function close() { D.feed = [...D.open.map(({ sig, ...x }) => x), ...D.feed].slice(0, 160); D.open = []; D.none = {}; D.quit = []; D.base = look(); const ids = new Set(arr(bills).map(b => String(b.id))); Object.keys(D.votes).forEach(k => { if (!ids.has(k)) delete D.votes[k]; }); }
    const rebase = () => { if (!D || !D.base) return; const seen = new Set(D.open.filter(o => !o.once).map(o => o.k)); D.open.forEach(o => { if (seen.has(o.k)) { o.once = 1; delete o.sig; } }); D.base = look(); D.none = {}; };
    // 이 일이 하는 변화는 행동으로 치지 않는다 (이슈의 효과 · 시나리오의 효과)
    function quietly(f) { scan(); busy = true; try { return f(); } finally { busy = false; rebase(); } }
    function forget(id) { const l = D.open.some(x => x.id === id) ? 'open' : 'feed', x = D[l].find(z => z.id === id); if (!x) return; apply(x.e, -1); if (x.sig) D.none[x.k] = x.sig; D[l] = D[l].filter(z => z !== x); }
    function tell(fresh) {
        if (typeof noteStateTouched === 'function') noteStateTouched(); // eslint-disable-line no-undef
        if (fresh.length && D.toast) { const s = totals(fresh).filter(([, v]) => Math.abs(v) >= .1).slice(0, 3); if (s.length) P.toast(`${text(fresh[0])}${fresh.length > 1 ? ' ' + L('more', { n: fresh.length - 1 }) : ''} — ${s.map(([id, v]) => `${(P.partyById(id) || {}).name} ${P.signed(v)}`).join(' · ')}`); }
        host.drawn(); try { if (document.getElementById('elecSubProb').classList.contains('active')) elecRenderList(); } catch (e) { /* 화면 없음 */ } // eslint-disable-line no-undef
    }
    const totals = l => { const t = {}; l.forEach(x => Object.keys(x.e).forEach(id => { t[id] = r2(num(t[id]) + x.e[id][0]); })); return Object.entries(t).filter(([id]) => P.partyById(id)).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); };
    const text = x => (x.title ? x.title : L('a_' + x.t, x.v)), soon = () => { if (!timer && D) timer = setTimeout(scan, 60); };

    // ---- 게임과 잇기 ----
    function attach(module, on2) {
        host = { drawn: on2.drawn };
        P.wrap('noteStateTouched', function (o, a) { const r = o.apply(this, a); if (!busy) soon(); return r; }); P.wrap('refreshUI', function (o, a) { const r = o.apply(this, a); if (!busy) soon(); return r; });
        // 표결 — 정당마다 찬성 쪽(+1)인지 반대 쪽(-1)인지. 두 원을 거치면 평균
        P.wrap('finalizeChamberVote', function (o, a) {
            const b = activeBillId ? P.billOf(activeBillId) : null, n = b ? arr(b.voteHistory).length : 0, c = {}; if (b && D) arr(dotCache[a[0]]).forEach((d, i) => { const v = (voteState[a[0]] || {})[i]; if (d && d.partyId != null && (v === 'yea' || v === 'nay' || v === 'abs')) { const x = c[d.partyId] || (c[d.partyId] = [0, 0]); x[0] += v === 'yea' ? 1 : v === 'nay' ? -1 : 0; x[1]++; } });
            const r = o.apply(this, a); if (b && D && arr(b.voteHistory).length > n) { const s = D.votes[b.id] || (D.votes[b.id] = {}); Object.keys(c).forEach(id => { const v = c[id][0] / c[id][1]; s[id] = r2(s[id] == null ? v : (s[id] + v) / 2); }); soon(); } return r;
        });
        window.addEventListener('hemi-economy-ready', () => { if (D && D.base && !D.base.eco) D.base.eco = look().eco; });
        window.addEventListener('hemi-script-effects-applied', () => { clearTimeout(timer); timer = 0; rebase(); }); // 시나리오 이벤트의 효과는 만든 사람이 정한 대로
        // 지지율을 따로 바꾸지 않는 기록들 — [방향, 민심, 크기] 또는 정당 하나
        const lead = () => (chief() || {}).id, own = (id, v) => (id == null ? null : { own: { [id]: v } }), gov = (dir, pop, size) => ({ by: 'gov', dir, pop, size }), LOG = {
            'localgov:central': e => ({ suspend: gov([0, .9], -.35, .8), dissolve: gov([0, 1], -.5, 1), restore: gov([0, -.4], .2, .4) })[e.how] || gov([0, .5], -.2, .4), 'localgov:budget': e => (e.how === 'debt' ? null : gov([-.3, -.1], .2, .3)), 'localgov:power': () => gov([0, -.3], .05, .4),
            'civil:end': e => ({ won: gov([-.2, -.5], .1, .8), deal: gov([-.1, -.4], .4, .6) })[e.how], 'compact:leave': () => own(lead(), -.4), 'compact:end': e => (e.how === 'collapsed' ? own(lead(), -.6) : null), 'compact:promise': e => (e.how === 'kept' ? own(lead(), .25) : null),
            'review:case': e => (e.how === 'struck' ? gov([0, 0], -.5, .7) : null), 'impeach:motion': e => imp(e, e.how === 'pass' ? -.7 : .4), 'impeach:verdict': e => imp(e, e.how === 'removed' ? -1.6 : .9), 'court:nominate': () => gov([0, .1], .05, .3),
        }, imp = (e, v) => { const c = arr(mod('impeach') && mod('impeach').D.cases).find(x => same(x.id, e.cid)); return c && c.pid != null && c.pid !== '' ? own(c.pid, v) : gov([0, 0], v * .7, 1); };
        P.order.forEach(m => { const o = m.log; m.log = function (kind, title, body, extra) { const r = o.apply(this, arguments), e = extra || {}; if (m.key === 'politicians' && kind === 'leave' && D) { const q = m.api.person(e.id); if (q) D.quit.push(q.name); } const f = LOG[`${m.key}:${kind}`], a = f && D && D.base && on() && f(e); if (a) { const x = once(`${m.key}.${kind}:${r.id}`, a, '', {}); if (x) x.title = title; } return r; }; });
        HemiPlay.listen(id => { if (id === 'action') switched(); });
    }
    function switched() { if (D && D.base) { clearTimeout(timer); timer = 0; close(); } if (host) host.drawn(); }

    window.HemiReaction = { on, lean, guess, fit, near, live, chief, react, apply, record, once, scan, soon, close, rebase, quietly, forget, fade, totals, text, topic, look, diff, attach, get data() { return D; },
        fresh: () => ({ lean: {}, mem: {}, carry: {}, base: null, open: [], feed: [], none: {}, votes: {}, quit: [], toast: true, power: 1 }),
        bind(d) { clearTimeout(timer); timer = 0; D = d; },
        // 세이브에 담을 모습 — 오늘 반응한 일이 없으면 견줄 바탕(base)은 적지 않는다. 열 때 다시 재면 같다
        slim: d => (d.base && !d.open.length && !Object.keys(d.none).length && (!timer || JSON.stringify(d.base) === JSON.stringify(look())) ? { ...d, base: null, quit: [] } : d),
        clean(d) { ['lean', 'mem', 'carry', 'none', 'votes'].forEach(k => { d[k] = obj(d[k]); }); ['open', 'feed'].forEach(k => { d[k] = arr(d[k]).filter(x => x && x.k && x.e && typeof x.e === 'object'); }); d.quit = arr(d.quit); d.base = d.base && d.base.bill && d.base.party ? d.base : null; d.toast = d.toast !== false; d.power = clamp(Math.round(num(d.power, 1)), 0, 2); Object.keys(d.lean).forEach(k => { const v = obj(d.lean[k]); d.lean[k] = { x: clamp(num(v.x), -100, 100), y: clamp(num(v.y), -100, 100) }; }); } };
})();
