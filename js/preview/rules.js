// ===== 미리보기 기능의 시나리오 조건 · 효과 (1.7.5 ~ 1.7.9) =====
// js/feature-rules.js의 표에 덧붙인다. 미리보기 화면과, 개발자 모드가 켜진 시나리오 · 챌린지 편집기(js/devmode.js)만 읽는다. 실제 동작은 각 기능 파일의 P.rule(…).
// 본편에 통합할 때는 그 버전의 줄을 js/feature-rules.js로 옮기고 ver를 지운다.
/* global i18n */
(function () {
    'use strict';
    const R = window.HemiFeatureRules; if (!R) return;
    R.add(i18n('pv.rule.group'), 'pv.rule.', ({ f, o, value }) => ({
        cond: {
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
        },
        eff: {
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
        },
    }));
})();
