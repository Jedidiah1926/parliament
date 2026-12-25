// ===== 미리보기 기능의 시나리오 조건 · 효과 (1.7.9) =====
// js/feature-rules.js의 표에 덧붙인다. 미리보기 화면과, 개발자 모드가 켜진 시나리오 · 챌린지 편집기(js/devmode.js)만 읽는다. 실제 동작은 각 기능 파일의 P.rule(…).
// 본편에 통합할 때는 그 버전의 줄을 js/feature-rules.js로 옮기고 ver를 지운다.
/* global i18n */
(function () {
    'use strict';
    const R = window.HemiFeatureRules; if (!R) return;
    // 이슈 이름 — js/preview/issue-list.js와 같은 순서 (tests/issues.browser.cjs가 견준다)
    const ISSUES = ['prices', 'layoffs', 'fuel', 'housing', 'minwage', 'pension', 'platform', 'robots', 'harvest', 'broke', 'clinic', 'tuition', 'births', 'textbook', 'climate', 'power', 'flood', 'accident', 'plague', 'crime', 'refugee', 'border', 'minister', 'spying', 'ruling', 'press', 'split', 'strike'];
    window.HemiIssueIds = ISSUES;
    const plain = id => i18n('pv.iss.' + id, { area: i18n('pv.issues.someArea'), name: i18n('pv.issues.someName'), post: i18n('pv.issues.somePost'), party: i18n('pv.issues.someParty') });
    R.add(i18n('pv.rule.group'), 'pv.rule.', ({ f, o }) => {
        const issue = { k: 'id', t: 'sel', opts: [['any', i18n('pv.rule.o_any')], ...ISSUES.map(k => [k, plain(k)])], def: 'any', label: i18n('pv.rule.f_issue') };
        return {
            cond: {
                issue: { ver: '1.7.9', cmp: 1, fields: [f('of', 'sel', o('open', 'good', 'bad', 'ignored'), 'open'), issue] },
                regime_count: { ver: '1.7.9', cmp: 2, fields: [] },
            },
            eff: {
                start_issue: { ver: '1.7.9', fields: [issue] },
                history_note: { ver: '1.7.9', fields: [f('title', 'text', null, ''), f('text', 'text', null, '')] },
            },
        };
    });
})();
