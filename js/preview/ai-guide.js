// ===== AI에게 건네는 안내문 · game 기능 목록 (1.7.9 미리보기 · 새 메이커) =====
// 아무 AI에나 붙여 넣을 수 있는 글 한 장을 만든다 — 형식 · 쓸 수 있는 조건과 효과(표에서 자동으로) · 지금 이야기 · 부탁. 답은 메이커의 "AI로 만들기"에 붙여 넣는다.
/* global i18n */
(function () {
    'use strict';
    const L = (k, v) => i18n('pv.ai.' + k, v), PH = window.HemiPhrases;
    // [모양, 설명 열쇠(pv.studio.a_*)]
    const API = [['year(), month(), day(), date()', 'date'], ['nation()', 'nation'], ['approval(of)', 'approval'], ['change_approval(n, of)', 'change_approval'], ['party(ref)', 'party'], ['parties()', 'parties'], ['seats(ref), support(ref)', 'seats'], ['ruling_seats()', 'ruling'], ['change_support(ref, n)', 'change_support'], ['economy(key), change_economy(key, n)', 'economy'], ['var(name), set_var(name, n), add_var(name, n)', 'var'], ['flag(name), set_flag(name), clear_flag(name)', 'flag'], ['event(id)', 'event'], ['notice(text), message(title, text), news(title, body)', 'show'], ['chance(percent), random(a, b)', 'chance'], ['effect(object)', 'effect'], ['log(…), print(…)', 'log']];
    const line = (d, k) => `- ${JSON.stringify(PH.fresh(d.id, k, { date: '2001-01-01', var: 'x', flag: 'x', event: 'id', decision: 'id', focus: 'id' }))}  // ${PH.name(d, k)}`;
    const features = k => { const R = window.HemiFeatureRules; if (!R) return []; return R.groups(k).flatMap(([, l]) => l.map(([key, name]) => { const d = PH.byId('fr:' + key, k), o = Object.entries(d.f).filter(([, f]) => f.opts).map(([n, f]) => `${n}: ${f.opts.map(x => x[0]).join('|')}`).join(', '); return `- ${JSON.stringify(PH.fresh('fr:' + key, k, {}))}  // ${name}${o ? ` (${o})` : ''}`; })); };
    // 긴 그림 · 코드는 자리만
    const brief = o => JSON.stringify(o, (k, v) => (typeof v === 'string' && /^data:/.test(v) ? '(image)' : typeof v === 'string' && v.startsWith('~state:') ? undefined : v), 1);
    function text(kind, work, ask, ctx) {
        const c = kind === 'campaign', example = c ? { variables: { x: 0 }, events: [{ id: 'first_event', title: '…', desc: '…', trigger: { approval: { of: 'cabinet', lt: 40 } }, options: [{ text: '…', effects: [{ approval: { of: 'cabinet', add: 5 } }] }] }], decisions: [{ id: 'speech', title: '…', desc: '…', cooldown_days: 90, available: null, effects: [] }], focus: [{ id: 'start', title: '…', icon: '🏛', days: 35, x: 1, y: 0, desc: '…', prereq: [], any: [], exclusive: [], effects: [] }], endings: [{ id: 'good', title: '…', text: '…', condition: { var: { name: 'x', gte: 100 } } }] } : { deadline: '2005-01-01', goals: [{ id: 'win', text: '…', condition: { ruling_seats: { share: true, gte: 50 } }, required: true, hold: false }], failures: [{ id: 'out', text: '…', condition: { approval: { of: 'cabinet', lt: 10 } } }], events: [{ id: 'first_event', title: '…', desc: '…', trigger: { date_after: '2001-01-01' }, options: [{ text: '…', effects: [] }] }], decisions: [] };
        const P = window.HemiPhrases, list = k => [...(k === 'cond' ? P.COND : P.EFF).filter(d => !d.only || d.only === kind).map(d => line(d, k)), ...features(k)].join('\n');
        return [`# Hemicycle — ${L(kind)}`, L('role'), `## ${L('askT')}\n${(ask || '').trim() || L('askNone')}`,
            `## ${L('answerT')}\n${L('answer')}\n\n\`\`\`json\n${JSON.stringify(example, null, 1)}\n\`\`\``, `## ${L('rulesT')}\n${L(c ? 'rulesC' : 'rulesG')}`,
            `## ${L('condT')}\n${L('condH')}\n${list('cond')}\n- {"all":[…]}, {"any":[…]}, {"not":{…}}`, `## ${L('effT')}\n${L('effH')}\n${list('eff')}\n- {"if":{"condition":{…},"then":[…],"else":[…]}}`,
            `## ${L('valuesT')}\nparty: ruling | largest | opposition | ${L('partyName')}${ctx.parties.length ? ` (${ctx.parties.slice(0, 20).join(', ')})` : ''}\nof: cabinet | president | pm | chair\nindicator: growth | infl | unemp | rate | debt | balance | mood\nstatus: active | banned | dissolved`,
            `## ${L('scriptT')}\n${L('scriptH')}\n${JSON.stringify({ scripts: [{ id: 'monthly', name: '…', lang: 'js', code: 'function on_month() {\n  if (game.approval() < 30) game.change_support("ruling", -1);\n}' }] })}\n${window.HemiSandbox.HOOKS.map(h => `- ${h}: ${i18n(`pv.studio.h_${h}`)}`).join('\n')}\n${API.map(([s, k]) => `- game.${s.replace(/, (?=[a-z_]+\()/g, ', game.')}: ${i18n(`pv.studio.a_${k}`)}`).join('\n')}`,
            `## ${L('nowT')}\n\`\`\`json\n${brief(work)}\n\`\`\``].join('\n\n');
    }
    window.HemiStudioGuide = { API, text };
})();
