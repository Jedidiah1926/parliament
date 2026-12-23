// ===== 미리보기 기능의 시나리오 조건 · 효과 (1.7.4 ~ 1.7.9) =====
// 이름 · 칸 · 검사만 적은 표. 미리보기 화면과, 개발자 모드가 켜진 시나리오 · 챌린지 편집기(js/devmode.js의 editorRules)가 함께 읽는다. 실제 동작은 각 기능 파일의 P.rule(…).
//   값은 언제나 묶음({ … })이다. 조건의 cmp는 gte · lte · gt · lt · eq · ne 가운데 하나로 견준다. 칸 종류(t): sel(고르기) · text(글자) · party(정당) · num(숫자)
/* global i18n */
(function () {
    'use strict';
    const L = k => i18n(`pv.rule.${k}`), o = (...ks) => ks.map(k => [k, L('o_' + k)]);
    const f = (k, t, opts, def) => ({ k, t, opts, def, label: L('f_' + k) }), value = def => f('value', 'num', null, def);
    const COND = {
        protest: { ver: '1.7.4', cmp: 100000, fields: [f('of', 'sel', o('size', 'count', 'risk'), 'size')] },
        civil_law: { ver: '1.7.4', cmp: 2, fields: [f('of', 'sel', o('assembly', 'labour'), 'assembly')] },
        local_autonomy: { ver: '1.7.5', cmp: 50, fields: [] },
        local_heads: { ver: '1.7.5', cmp: 1, fields: [f('party', 'party', null, 'ruling')] },
        pact: { ver: '1.7.6', cmp: 1, fields: [f('of', 'sel', o('pact_any', 'coalition', 'confidence', 'bills'), 'pact_any')] },
        pact_trust: { ver: '1.7.6', cmp: 50, fields: [] },
        campaign_funds: { ver: '1.7.7', cmp: 1000, fields: [f('party', 'party', null, 'ruling')] },
        pledges_kept: { ver: '1.7.7', cmp: 1, fields: [f('party', 'party', null, 'ruling')] },
        impeached: { ver: '1.7.8', cmp: 1, fields: [f('of', 'sel', o('any', 'president', 'pm', 'minister', 'judge'), 'any')] },
        court_independence: { ver: '1.7.8', cmp: 50, fields: [] },
        politician: { ver: '1.7.8', cmp: 50, fields: [f('name', 'text', null, ''), f('of', 'sel', o('fame', 'favor', 'trust'), 'fame')] },
        regime_count: { ver: '1.7.9', cmp: 2, fields: [] },
    };
    const EFF = {
        start_protest: { ver: '1.7.4', fields: [f('name', 'text', null, ''), f('kind', 'sel', o('rally', 'march', 'sitin', 'strike', 'general'), 'rally'), f('goal', 'sel', o('policy', 'resign', 'election'), 'policy'), { ...value(60), label: L('f_anger') }] },
        protest_mood: { ver: '1.7.4', fields: [value(10)] },
        end_protest: { ver: '1.7.4', fields: [] },
        autonomy: { ver: '1.7.5', fields: [value(5)] },
        dissolve_council: { ver: '1.7.5', fields: [f('name', 'text', null, '')] },
        pact_trust: { ver: '1.7.6', fields: [value(-10)] },
        break_pact: { ver: '1.7.6', fields: [] },
        campaign_funds: { ver: '1.7.7', fields: [f('party', 'party', null, 'ruling'), value(500)] },
        campaign_scandal: { ver: '1.7.7', fields: [f('party', 'party', null, 'ruling'), value(3)] },
        impeach: { ver: '1.7.8', fields: [f('of', 'sel', o('president', 'pm'), 'president')] },
        court_independence: { ver: '1.7.8', fields: [value(-10)] },
        politician: { ver: '1.7.8', fields: [f('name', 'text', null, ''), f('of', 'sel', o('fame', 'favor', 'trust'), 'favor'), value(-10)] },
        history_note: { ver: '1.7.9', fields: [f('title', 'text', null, ''), f('text', 'text', null, '')] },
    };
    const OPS = ['gte', 'lte', 'gt', 'lt', 'eq', 'ne'], table = kind => (kind === 'cond' ? COND : EFF);
    const isNum = v => v !== '' && v != null && typeof v !== 'boolean' && Number.isFinite(Number(v));
    const label = (key, kind) => `${L((kind === 'cond' ? 'c_' : 'e_') + key)} (${table(kind)[key].ver})`;
    function defaults(key, kind) { const d = table(kind)[key], v = {}; d.fields.forEach(x => { if (x.def !== '') v[x.k] = x.def; }); if (kind === 'cond') v.gte = d.cmp; return v; }
    // 문제가 없으면 '' — 있으면 까닭
    function check(key, v, kind) {
        const d = table(kind)[key]; if (!d) return '';
        if (!v || typeof v !== 'object' || Array.isArray(v)) return L('badShape');
        const extra = Object.keys(v).find(k => !d.fields.some(x => x.k === k) && !(kind === 'cond' && OPS.includes(k))); if (extra) return i18n('pv.rule.badField', { v: extra });
        if (kind === 'cond' && !OPS.some(k => k in v && isNum(v[k]))) return L('badCmp');
        for (const x of d.fields) { const y = v[x.k]; if (y == null) continue; if (x.t === 'sel' && !x.opts.some(z => z[0] === y)) return i18n('pv.rule.badOpt', { name: x.label, v: String(y) }); if (x.t === 'num' && !isNum(y)) return i18n('pv.rule.badNum', { name: x.label }); if ((x.t === 'text' || x.t === 'party') && typeof y !== 'string') return i18n('pv.rule.badText', { name: x.label }); }
        return '';
    }
    // 사람이 읽는 한 줄 — 챌린지 목표의 기본 글
    const say = (key, v, op, partyName) => { const d = COND[key], bits = d.fields.map(x => { const y = v[x.k]; return x.t === 'sel' ? (x.opts.find(z => z[0] === (y || x.def)) || ['', ''])[1] : x.t === 'party' ? partyName(y || x.def) : y || ''; }).filter(Boolean); return i18n('pv.rule.say', { what: L('c_' + key) + (bits.length ? ` (${bits.join(' · ')})` : ''), n: Number(v.n) || 0, op }); };
    window.HemiPreviewRules = { COND, EFF, OPS, label, defaults, check, say, list: kind => Object.keys(table(kind)) };
})();
