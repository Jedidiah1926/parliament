// ===== 장관 보고 — 경제를 맡은 장관의 능력에 따라 보이는 경제와 "지금 할 일"이 달라진다 =====
// 능력이 낮은 장관은 나쁜 숫자를 줄여 보고하고, 그 틀린 숫자 위에서 할 일을 고른다. 그래서 무너지는 경제를 두고도 "바꿀 것이 없습니다"가 나온다.
//   바뀌는 것   성장 · 물가 · 실업 · 민심과 그 그래프 · 예측 · 까닭 · 거기서 나온 경고, 할 일의 수와 효과
//   그대로인 것  나라 살림 · 빚(장부), 신용등급 · 시장 신뢰(시장이 본 것), 그리고 실제 경제 — 여론 · 위기 · 다른 기능은 늘 실제 값을 따른다
// 능력은 사람을 따라간다: 국가 › 정치인에 있는 사람이면 그 평가(skill), 아니면 경제 세이브의 E.aides[이름]. 정하지 않으면 65(정확한 보고).
// 끄기: 설정 › 진행 · 연출 › 연동 "장관 능력 → 경제 보고" (js/play-prefs.js aide). 화면은 js/economy.js가 그린다.
/* global cabinetMembers, deputyPms, president, pm, govType, effRoleLabel, i18n */
(function () {
    'use strict';
    const FAIR = 65, EXACT = 60, NONE = 15, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
    const MONEY = /재무|재정|財務|財政|financ|finanz|treasur|exchequer/i, ECON = /경제|経済|econom|wirtschaft/i;
    // 듣기 좋은 값 · 나쁜 쪽 · 이유 없이 흔들리는 폭
    const CALM = { growth: 2.2, infl: 2, unemp: 4.5, mood: 62 }, BAD = { growth: -1, infl: 1, unemp: 1, mood: -1 }, SWAY = { growth: 1, infl: 0.9, unemp: 0.8, mood: 5 }, RANGE = { growth: [-60, 60], infl: [-15, 5000], unemp: [0, 100], mood: [0, 100] };
    const KEYS = Object.keys(CALM);
    const chance = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return (h >>> 0) / 4294967296; }; // 같은 사람 · 같은 때면 늘 같은 값

    const staff = () => { try { return [...cabinetMembers, ...deputyPms].filter(m => m && (m.name || '').trim()); } catch (e) { return []; } };
    // 보고하는 사람 — 직접 고른 사람 → 재무 · 재정 → 경제 → 정부 수반
    function who(E) {
        const l = staff(), pick = E.aideId && l.find(m => String(m.id) === String(E.aideId)), m = pick || l.find(x => MONEY.test(x.position || '')) || l.find(x => ECON.test(x.position || ''));
        if (m) return { id: String(m.id), name: m.name.trim(), post: (m.position || '').trim() };
        try { const role = govType === 'presidential' ? 'president' : 'pm', o = role === 'pm' ? pm : president; if (o && (o.name || '').trim()) return { id: '', name: o.name.trim(), post: effRoleLabel(role) }; } catch (e) { /* 내각 화면 없음 */ }
        return { id: '', name: '', post: '' };
    }
    const file = name => { const P = window.HemiKit && HemiKit.mods.politicians, p = name && window.HemiPeople && HemiPeople.people.find(x => (x.name || '').trim() === name); return P && p ? { M: P, id: p.id } : null; };
    function skillOf(E, name) { const f = file(name), e = f && f.M.D.ex[f.id]; return clamp(Math.round(num(e && e.skill, num((E.aides || {})[name], FAIR))), 0, 100); }
    function setSkill(E, v) { const n = who(E).name, f = file(n); v = clamp(Math.round(num(v, FAIR)), 0, 100); if (f) f.M.api.rate(f.id, 'skill', v); else { E.aides = { ...(E.aides || {}) }; if (v === FAIR) delete E.aides[n]; else E.aides[n] = v; } }

    const on = () => HemiPlay.on('aide'), skill = E => skillOf(E, who(E).name), tier = v => (v >= 80 ? 4 : v >= EXACT ? 3 : v >= 40 ? 2 : v >= 20 ? 1 : 0);
    const blind = v => clamp((EXACT - v) / (EXACT - NONE), 0, 1), dim = E => (on() ? blind(skill(E)) : 0); // 0 정확 · 1 하나도 못 봄
    // 보고한 값 − 실제 값
    function gap(E, b) {
        const out = {}, who0 = who(E).name;
        KEYS.forEach(k => { const v = num(E.nat[k], CALM[k]), hide = (v - CALM[k]) * BAD[k] > 0 ? (CALM[k] - v) * 0.94 * b : 0, sway = (chance(`${who0}|${E.turn}|${k}`) * 2 - 1) * SWAY[k] * b; out[k] = Math.round((clamp(v + hide + sway, ...RANGE[k]) - v) * 100) / 100; });
        return out;
    }
    const add = (n, d) => ({ ...n, growth: n.growth + d.growth, growthQ: num(n.growthQ, 0) + d.growth, gq: num(n.gq, 0) + d.growth, infl: n.infl + d.infl, unemp: n.unemp + d.unemp, mood: n.mood + d.mood });
    // 까닭에서도 나쁜 몫을 줄여 말한다
    const soften = (o, bad, b) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number(v) * bad > 0 ? v * (1 - 0.92 * b) : v])) : o);
    const tell = (dec, b) => (dec ? { ...dec, g: soften(dec.g, -1, b), p: soften(dec.p, 1, b), u: soften(dec.u, 1, b), m: soften(dec.m, -1, b) } : dec);
    // 장관이 본 경제 — 복사본. 정확하면 null (실제를 그대로 보면 된다)
    function view(E) {
        const b = dim(E); if (!b) return null;
        const d = gap(E, b), last = E.hist.length - 1, n = add(E.nat, d); delete n.gq;
        // 성장률은 1년 전과 견준 값이라, 지난 1년의 지수도 보고한 성장에 맞춰 둔다 — 안 그러면 다음 예측이 실제 불황으로 뚝 떨어져 들통난다
        const now = num(E.clock, 0), gbuf = Array.isArray(E.gbuf) ? E.gbuf.map(x => ({ ...x, L: x.L - d.growth * (now - x.y) })) : E.gbuf;
        return { ...E, seen: true, nat: n, gbuf, wave: num(E.wave, 0) * (1 - b), cost: num(E.cost, 0) * (1 - b), dist: Object.fromEntries(Object.entries(E.dist).map(([k, x]) => [k, { ...x, unemp: clamp(x.unemp + d.unemp, 0, 100), mood: clamp(x.mood + d.mood, 0, 100) }])),
            hist: E.hist.map((h, i) => { const r = i === last ? d : h.rep; return r ? { ...h, n: add(h.n, r), dec: tell(h.dec, i === last ? b : num(h.rep.b, b)) } : h; }) };
    }
    // 날짜가 넘어갈 때 — 그때 보고한 값을 기록에 남기고, 나은 장관이 오면 지난 통계를 바로잡는다 (바로잡은 내용을 돌려준다)
    function keep(E) { const b = dim(E), h = E.hist[E.hist.length - 1]; if (b && h) h.rep = { ...gap(E, b), b: Math.round(b * 100) / 100 }; }
    function fix(E) {
        const h = E.hist[E.hist.length - 1], was = h && h.rep; if (!was || !on() || was.b - dim(E) < 0.25) return null;
        E.hist.forEach(x => { delete x.rep; }); const w = who(E);
        return Math.abs(was.growth) >= 1 || Math.abs(was.unemp) >= 1 || Math.abs(was.infl) >= 1 ? { name: w.name || i18n('econ.aide.nobody'), g0: (h.n.growth + was.growth).toFixed(1), g1: h.n.growth.toFixed(1), u0: (h.n.unemp + was.unemp).toFixed(1), u1: h.n.unemp.toFixed(1) } : null;
    }
    // 할 일 — 무능하면 없다고 하고, 서투르면 적게, 틀린 것도 섞어, 효과를 부풀려. 아주 유능하면 하나 더
    function advise(E, ctx, actions, max) {
        if (!on()) return actions(ctx, max);
        const v = skill(E), b = blind(v), t = tier(v), n = [0, 1, 2, 9, 9][t]; if (!n) return [];
        const list = actions({ ...ctx, twice: t === 4 && max < 9 ? 'tax' : '', muddle: b ? key => (chance(`${who(E).name}|${E.turn}|${key}`) * 2 - 1) * b : null }, Math.min(t === 4 && max < 9 ? 4 : max, n));
        if (b) list.forEach(x => { x.effects = x.effects.map(e => { const d = e.d * (e.good ? 1 + 0.9 * b : 1 - 0.9 * b); return { ...e, d, to: e.from + d }; }).filter(e => Math.abs(e.d) >= 0.05); });
        return list;
    }
    window.HemiAide = { FAIR, staff, who: () => who(HemiEconomy.state), skillOf: name => skillOf(HemiEconomy.state, name), of: who, skill, setSkill, tier, on, dim, gap, view, keep, fix, advise, chance };
})();
