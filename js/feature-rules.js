// ===== 기능별 시나리오 조건 · 효과 (1.7.4 시민사회부터) =====
// 이름 · 칸 · 검사만 적은 표. 게임 화면과 시나리오 · 챌린지 편집기가 함께 읽는다. 실제 동작은 각 기능 파일의 HemiKit.rule(…).
//   값은 언제나 묶음({ … })이다. 조건의 cmp는 gte · lte · gt · lt · eq · ne 가운데 하나로 견준다. 칸 종류(t): sel(고르기) · text(글자) · party(정당) · num(숫자)
//   다음 업데이트의 조건 · 효과는 js/preview/rules.js가 add()로 덧붙인다 — 그쪽에는 ver(필요한 버전)가 있고, 개발자 모드에서만 읽는다.
/* global i18n */
(function () {
    'use strict';
    const COND = {}, EFF = {}, groups = [];
    const L = (k, v) => i18n('sim.rules.' + k, v);
    // text: 이름(c_ · e_)과 고르기 값(o_)의 글자 자리. 칸 이름(f_)은 모두 여기 것을 쓴다
    function add(title, text, define) {
        const T = k => i18n(text + k), g = { title, cond: [], eff: [] }; groups.push(g);
        const f = (k, t, opts, def) => ({ k, t, opts, def, label: L('f_' + k) }), o = (...ks) => ks.map(k => [k, T('o_' + k)]);
        const d = define({ f, o, value: (def, label) => ({ ...f('value', 'num', null, def), ...(label ? { label: L('f_' + label) } : {}) }) });
        [['cond', COND, 'c_'], ['eff', EFF, 'e_']].forEach(([kind, table, p]) => Object.entries(d[kind]).forEach(([k, x]) => { table[k] = { ...x, name: T(p + k) }; g[kind].push(k); }));
    }
    add(i18n('sim.civil.tab'), 'sim.rules.', ({ f, o, value }) => ({
        cond: {
            protest: { cmp: 100000, fields: [f('of', 'sel', o('size', 'count', 'risk'), 'size')] },
            civil_law: { cmp: 2, fields: [f('of', 'sel', o('assembly', 'labour'), 'assembly')] },
        },
        eff: {
            start_protest: { fields: [f('name', 'text', null, ''), f('kind', 'sel', o('rally', 'march', 'sitin', 'strike', 'general'), 'rally'), f('goal', 'sel', o('policy', 'resign', 'election'), 'policy'), value(60, 'anger')] },
            protest_mood: { fields: [value(10)] },
            end_protest: { fields: [] },
        },
    }));
    add(i18n('sim.localgov.tab'), 'sim.rules.', ({ f, value }) => ({
        cond: {
            local_autonomy: { cmp: 50, fields: [] },
            local_heads: { cmp: 1, fields: [f('party', 'party', null, 'ruling')] },
        },
        eff: {
            autonomy: { fields: [value(5)] },
            dissolve_council: { fields: [f('name', 'text', null, '')] },
        },
    }));
    add(i18n('sim.compact.tab'), 'sim.rules.', ({ f, o, value }) => ({
        cond: {
            pact: { cmp: 1, fields: [f('of', 'sel', o('pact_any', 'coalition', 'confidence', 'bills'), 'pact_any')] },
            pact_trust: { cmp: 50, fields: [] },
        },
        eff: {
            pact_trust: { fields: [value(-10)] },
            break_pact: { fields: [] },
        },
    }));
    add(i18n('sim.campaigning.tab'), 'sim.rules.', ({ f, value }) => ({
        cond: {
            campaign_funds: { cmp: 1000, fields: [f('party', 'party', null, 'ruling')] },
            pledges_kept: { cmp: 1, fields: [f('party', 'party', null, 'ruling')] },
        },
        eff: {
            campaign_funds: { fields: [f('party', 'party', null, 'ruling'), value(500)] },
            campaign_scandal: { fields: [f('party', 'party', null, 'ruling'), value(3)] },
        },
    }));
    add(i18n('sim.politicians.tab'), 'sim.rules.', ({ f, o, value }) => ({
        cond: {
            politician: { cmp: 50, fields: [f('name', 'text', null, ''), f('of', 'sel', o('fame', 'favor', 'trust'), 'fame')] },
        },
        eff: {
            politician: { fields: [f('name', 'text', null, ''), f('of', 'sel', o('fame', 'favor', 'trust'), 'favor'), value(-10)] },
        },
    }));
    add(i18n('sim.court.menu'), 'sim.rules.', ({ f, o, value }) => ({
        cond: {
            impeached: { cmp: 1, fields: [f('of', 'sel', o('any', 'president', 'pm', 'minister', 'judge'), 'any')] },
            court_independence: { cmp: 50, fields: [] },
        },
        eff: {
            impeach: { fields: [f('of', 'sel', o('president', 'pm'), 'president')] },
            court_independence: { fields: [value(-10)] },
        },
    }));

    const OPS = ['gte', 'lte', 'gt', 'lt', 'eq', 'ne'], table = kind => (kind === 'cond' ? COND : EFF);
    const isNum = v => v !== '' && v != null && typeof v !== 'boolean' && Number.isFinite(Number(v));
    const label = (key, kind) => { const d = table(kind)[key]; return d.ver ? `${d.name} (${d.ver})` : d.name; };
    function defaults(key, kind) { const d = table(kind)[key], v = {}; d.fields.forEach(x => { if (x.def !== '') v[x.k] = x.def; }); if (kind === 'cond') v.gte = d.cmp; return v; }
    // 문제가 없으면 '' — 있으면 까닭
    function check(key, v, kind) {
        const d = table(kind)[key]; if (!d) return '';
        if (!v || typeof v !== 'object' || Array.isArray(v)) return L('badShape');
        const extra = Object.keys(v).find(k => !d.fields.some(x => x.k === k) && !(kind === 'cond' && OPS.includes(k))); if (extra) return L('badField', { v: extra });
        if (kind === 'cond' && !OPS.some(k => k in v && isNum(v[k]))) return L('badCmp');
        for (const x of d.fields) {
            const y = v[x.k]; if (y == null) continue;
            if (x.t === 'sel' && !x.opts.some(z => z[0] === y)) return L('badOpt', { name: x.label, v: String(y) });
            if (x.t === 'num' && !isNum(y)) return L('badNum', { name: x.label });
            if ((x.t === 'text' || x.t === 'party') && typeof y !== 'string') return L('badText', { name: x.label });
        }
        return '';
    }
    // 사람이 읽는 한 줄 — 챌린지 목표의 기본 글
    const say = (key, v, op, partyName) => { const d = COND[key], bits = d.fields.map(x => { const y = v[x.k]; return x.t === 'sel' ? (x.opts.find(z => z[0] === (y || x.def)) || ['', ''])[1] : x.t === 'party' ? partyName(y || x.def) : y || ''; }).filter(Boolean); return L('say', { what: d.name + (bits.length ? ` (${bits.join(' · ')})` : ''), n: Number(v.n) || 0, op }); };
    window.HemiFeatureRules = { COND, EFF, OPS, add, label, defaults, check, say, list: kind => Object.keys(table(kind)),
        // 고르기 칸의 묶음 — [묶음 이름, [[이름, 보이는 글자], …]]
        groups: kind => groups.filter(g => g[kind].length).map(g => [g.title, g[kind].map(k => [k, label(k, kind)])]) };
})();
