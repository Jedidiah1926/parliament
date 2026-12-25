// ===== 미리보기 기능의 시나리오 조건 · 효과 (1.7.9) =====
// js/feature-rules.js의 표에 덧붙인다. 미리보기 화면과, 개발자 모드가 켜진 시나리오 · 챌린지 편집기(js/devmode.js)만 읽는다. 실제 동작은 각 기능 파일의 P.rule(…).
// 본편에 통합할 때는 그 버전의 줄을 js/feature-rules.js로 옮기고 ver를 지운다.
/* global i18n */
(function () {
    'use strict';
    const R = window.HemiFeatureRules; if (!R) return;
    R.add(i18n('pv.rule.group'), 'pv.rule.', ({ f }) => ({
        cond: {
            regime_count: { ver: '1.7.9', cmp: 2, fields: [] },
        },
        eff: {
            history_note: { ver: '1.7.9', fields: [f('title', 'text', null, ''), f('text', 'text', null, '')] },
        },
    }));
})();
