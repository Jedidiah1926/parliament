// ===== 이슈 목록 (1.7.9 미리보기) — 규칙만 적는다. 글은 lang/preview.js의 pv.iss.* =====
//   w     지금 형편에서 일어나기 쉬운 정도 (0이면 일어나지 않는다). c = { e: 경제 지표 | null, y: 연도, appr, tension: 거리의 긴장, area: 지역이 있는지, post: 장관이 있는지, party: 여당이 있는지 }
//   opts  [이름, 경제 방향, 사회 방향, 민심, 효과, 통할 가능성, 덧붙임]
//         방향은 js/preview/reaction.js와 같다 (경제 -1 나눔 ~ 1 시장, 사회 -1 자유 ~ 1 질서). 효과 = 경제 지표 + tension(거리의 긴장) + rate(기준금리)
//         덧붙임 bill: 법안을 내고 의회가 정한다 · protest: 통하지 않으면 시위가 난다 · fire: 그 장관이 물러난다 · unity: 여당 결속도
//   need  이 이슈의 글에 들어갈 것 — area(지역) · post(장관) · party(여당)
(function () {
    'use strict';
    const more = (v, from, k, top) => Math.max(0, Math.min(top, (v - from) * k)), base = (c, v) => (c.e ? 0 : v);
    window.HemiIssueList = [
        // 경제
        { id: 'prices', w: c => base(c, .4) + (c.e ? more(c.e.infl, 3.5, .5, 3) : 0), opts: [['control', -.8, .1, .35, { infl: -.4, growth: -.1 }, .45], ['rate', .4, 0, -.35, { rate: .5, infl: -.5 }, .7], ['aid', -.6, -.1, .45, { debt: .4 }, .6], ['wait', .8, 0, -.3, {}, .35]] },
        { id: 'layoffs', w: c => base(c, .4) + (c.e ? more(c.e.unemp, 4.5, .35, 2.5) : 0), opts: [['bail', -.1, .1, .1, { debt: .5, unemp: -.2 }, .5], ['train', -.5, -.1, .35, { debt: .2, unemp: -.1 }, .6], ['cut', .7, 0, -.1, { debt: .2, growth: .1 }, .5], ['let', .9, 0, -.5, { unemp: .1, growth: .1 }, .45, { protest: 1 }]] },
        { id: 'fuel', w: c => (c.y >= 1950 ? .5 + (c.e ? more(c.e.infl, 3, .15, 1) : 0) : 0), opts: [['cut', .4, 0, .35, { debt: .25, infl: -.2 }, .6], ['aid', -.4, 0, .2, { debt: .15 }, .65], ['hold', .3, 0, -.4, {}, .45, { protest: 1 }]] },
        { id: 'housing', w: () => .8, opts: [['build', -.6, -.1, .4, { debt: .4 }, .5], ['tax', -.75, 0, .1, { growth: -.05 }, .45], ['ease', .75, 0, .1, { growth: .05 }, .5], ['loan', -.1, .15, -.3, { growth: -.1 }, .65]] },
        { id: 'minwage', w: c => (c.y >= 1950 ? .6 : 0), opts: [['big', -.85, -.1, .3, { unemp: .1, mood: .5 }, .5], ['small', -.1, 0, .05, {}, .6], ['freeze', .85, 0, -.3, { growth: .05 }, .5]] },
        { id: 'pension', w: c => (c.y >= 1970 ? .4 + (c.e ? more(c.e.debt, 60, .01, .8) : 0) : 0), opts: [['pay', -.2, 0, -.5, { debt: -.5 }, .65], ['trim', .6, .1, -.6, { debt: -.6 }, .55, { protest: 1 }], ['pact', -.1, -.2, .15, { debt: -.3 }, .5, { bill: 1 }], ['later', 0, 0, -.15, { debt: .2 }, .3]] },
        { id: 'platform', w: c => (c.y >= 2008 ? .6 : 0), opts: [['rule', -.6, -.1, .25, {}, .55, { bill: 1 }], ['self', .75, 0, -.1, { growth: .05 }, .45], ['split', -.9, 0, .1, { growth: -.15 }, .4]] },
        { id: 'robots', w: c => (c.y >= 2018 ? .6 : 0), opts: [['train', -.3, -.1, .3, { debt: .15 }, .6], ['tax', -.75, 0, .1, { growth: -.1 }, .45], ['speed', .8, -.1, -.05, { growth: .15, unemp: .1 }, .5]] },
        { id: 'harvest', w: () => .5, opts: [['buy', -.5, .3, .15, { debt: .2 }, .6], ['open', .75, -.2, .1, { infl: -.1 }, .5, { protest: 1 }], ['help', -.3, .2, .15, { debt: .1 }, .6]] },
        { id: 'broke', need: 'area', w: c => (c.area ? .4 : 0), opts: [['bail', -.4, 0, .1, { debt: .3 }, .65], ['run', 0, .5, 0, { debt: .1 }, .55], ['own', .65, 0, -.2, {}, .4]] },
        // 삶
        { id: 'clinic', w: c => (c.y >= 1960 ? .7 : 0), opts: [['more', -.4, 0, .35, {}, .45, { protest: 1 }], ['pay', .1, 0, .15, { debt: .2 }, .6], ['open', -.7, -.1, .3, { debt: .4 }, .55], ['talk', 0, -.25, 0, {}, .45]] },
        { id: 'tuition', w: c => (c.y >= 1960 ? .5 : 0), opts: [['half', -.7, -.1, .4, { debt: .3 }, .6], ['grant', -.2, 0, .25, { debt: .1 }, .6], ['free', .75, 0, -.4, {}, .45, { protest: 1 }]] },
        { id: 'births', w: c => (c.y >= 1995 ? .5 : 0), opts: [['cash', -.4, .35, .2, { debt: .3 }, .4], ['care', -.6, -.4, .35, { debt: .25 }, .55], ['open', .1, -.85, -.25, { growth: .1 }, .5]] },
        { id: 'textbook', w: () => .4, opts: [['state', 0, .9, -.3, {}, .4, { protest: 1 }], ['panel', 0, -.25, .25, {}, .6], ['free', .2, -.65, .05, {}, .55]] },
        { id: 'climate', w: c => (c.y >= 1992 ? .5 : 0), opts: [['high', -.5, -.7, .1, { growth: -.15 }, .5], ['mid', -.05, -.15, .1, { growth: -.05 }, .6], ['low', .6, .5, -.15, { growth: .1 }, .45]] },
        { id: 'power', w: c => (c.y >= 1950 ? .45 : 0), opts: [['atom', .4, .35, .05, { debt: .3 }, .55], ['green', -.4, -.6, .15, { debt: .4 }, .5], ['save', -.2, .4, -.5, { growth: -.2 }, .8], ['price', .65, 0, -.6, { infl: .2, debt: -.2 }, .65]] },
        // 재난과 안전
        { id: 'flood', need: 'area', w: () => .9, opts: [['army', -.1, .3, .5, { debt: .3 }, .75], ['dam', -.35, .1, .3, { debt: .5 }, .6, { bill: 1 }], ['local', .4, 0, -.4, {}, .35]] },
        { id: 'accident', need: 'area', w: () => .7, opts: [['probe', -.1, -.4, .4, {}, .7], ['rule', -.5, 0, .3, { growth: -.05 }, .6, { bill: 1 }], ['sorry', 0, .1, .15, {}, .5], ['small', .2, .35, -.6, {}, .3, { protest: 1 }]] },
        { id: 'plague', w: () => .3, opts: [['lock', -.2, .75, 0, { growth: -.5 }, .7], ['test', -.4, 0, .45, { debt: .5 }, .65], ['open', .5, -.5, -.3, {}, .3]] },
        { id: 'crime', w: () => .7, opts: [['harsh', .1, .9, .35, {}, .5, { bill: 1 }], ['police', 0, .55, .3, { debt: .1 }, .6], ['care', -.5, -.6, .05, { debt: .1 }, .55]] },
        // 바깥
        { id: 'refugee', w: c => (c.y >= 1945 ? .5 : 0), opts: [['take', -.2, -.9, -.2, {}, .55], ['quota', 0, .1, .15, {}, .6], ['shut', .1, .95, .05, {}, .5]] },
        { id: 'border', w: () => .5, opts: [['force', .2, .9, .15, { debt: .1, mood: -.5 }, .5], ['talk', -.1, -.45, .1, {}, .55], ['ally', .1, .15, .25, {}, .6]] },
        // 정치
        { id: 'minister', need: 'post', w: c => (c.post ? .8 : 0), opts: [['fire', 0, 0, .25, {}, .7, { fire: 1 }], ['probe', 0, -.3, .3, {}, .5], ['back', 0, .15, -.5, {}, .35]] },
        { id: 'spying', w: () => .4, opts: [['probe', -.05, -.7, .35, {}, .6], ['reform', -.1, -.85, .3, {}, .55, { bill: 1 }], ['deny', 0, .65, -.45, {}, .3, { protest: 1 }]] },
        { id: 'ruling', w: () => .5, opts: [['respect', 0, -.45, .1, {}, .7], ['blame', 0, .6, -.1, {}, .4], ['reform', -.1, .1, .05, {}, .45, { bill: 1 }]] },
        { id: 'press', w: () => .5, opts: [['sorry', 0, -.3, .2, {}, .6], ['open', 0, -.5, .3, {}, .55], ['sue', 0, .65, -.35, {}, .35]] },
        { id: 'split', need: 'party', w: c => (c.party ? .6 : 0), opts: [['calm', 0, 0, .1, {}, .55, { unity: 3 }], ['vote', 0, -.35, .2, {}, .5, { unity: -1 }], ['purge', 0, .5, -.3, {}, .5, { unity: -4 }]] },
        { id: 'strike', w: c => (c.y >= 1900 ? .3 + more(c.tension, 10, .03, 1.5) + (c.e ? more(c.e.unemp, 6, .15, 1) : 0) : 0), opts: [['talk', -.5, -.4, .2, { tension: -8 }, .6], ['ban', .5, .7, -.05, { tension: 6 }, .5, { protest: 1 }], ['wait', 0, 0, -.25, { growth: -.1 }, .4]] },
    ];
})();
