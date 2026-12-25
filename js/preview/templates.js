// ===== 바로 해 볼 수 있는 예시 (1.7.9 미리보기 · 새 메이커) =====
// 템플릿(통째로) · 예시(사건 · 할 수 있는 일 · 스크립트 하나씩). 글은 lang/preview.js의 pv.tpl.*
/* global i18n */
(function () {
    'use strict';
    const T = (k, v) => i18n('pv.tpl.' + k, v), LIST = { campaign: ['reform', 'crisis', 'minority'], challenge: ['majority', 'comeback', 'economy'] };
    const over = (name, n) => ({ var: { name, gte: n } }), under = (name, n) => ({ var: { name, lte: n } }), more = (name, value) => ({ add_var: { name, value } }), appr = add => ({ approval: { of: 'cabinet', add } }), econ = (indicator, add) => ({ economy: { indicator, add } }), sup = (party, add) => ({ support: { party, add } });
    const opt = (k, ...effects) => ({ text: T(k), effects }), ev = (id, k, trigger, options, extra = {}) => ({ id, title: T(k), desc: T(k + 'D'), trigger, presentation: 'narrative', options, ...extra }), dc = (id, k, cooldown_days, effects, extra = {}) => ({ id, title: T(k), desc: T(k + 'D'), cooldown_days, effects, ...extra }), fc = (id, k, icon, x, y, prereq, effects, extra = {}) => ({ id, title: T(k), icon, x, y, days: 35, desc: T(k + 'D'), prereq, any: [], exclusive: [], effects, ...extra }), end = (id, k, condition) => ({ id, title: T(k), text: T(k + 'D'), condition });

    const MAKE = {
        reform() {
            const V = T('vReform'), A = T('vAnger');
            return { variables: { [V]: 0, [A]: 20 },
                focus: [fc('first', 'fFirst', '🏛', 2, 0, [], [more(V, 10)], { days: 14 }), fc('people', 'fPeople', '🤝', 0, 1, ['first'], [more(V, 15), more(A, -10), appr(3)], { exclusive: ['order'] }), fc('order', 'fOrder', '🛡', 4, 1, ['first'], [more(V, 20), more(A, 15)], { exclusive: ['people'] }), fc('law', 'fLaw', '📜', 2, 2, [], [more(V, 25)], { any: ['people', 'order'] })],
                events: [ev('pushback', 'ePush', over(V, 20), [opt('oListen', more(V, -5), more(A, -10)), opt('oPush', more(V, 10), more(A, 15), appr(-3))]), ev('streets', 'eStreet', over(A, 45), [opt('oTalk', more(A, -20), more(V, -5)), opt('oIgnore', appr(-6), more(A, 5))], { once: false }), ev('split', 'eSplit', { approval: { of: 'cabinet', lt: 35 } }, [opt('oApology', appr(5), more(V, -5)), opt('oStand', sup('ruling', -3))])],
                decisions: [dc('hearing', 'dHear', 90, [more(V, 5), more(A, 3)]), dc('meet', 'dMeet', 60, [more(A, -10)]), dc('speech', 'dSpeech', 90, [appr(3)])], endings: [end('done', 'nDone', over(V, 70)), end('fail', 'nFail', over(A, 90))] };
        },
        crisis() {
            const V = T('vPanic');
            return { variables: { [V]: 30 },
                focus: [fc('plan', 'fPlan', '📊', 1, 0, [], [more(V, -5)], { days: 14 }), fc('spend', 'fSpend', '💰', 0, 1, ['plan'], [econ('growth', 1), econ('debt', 3), more(V, -15)], { exclusive: ['cut'] }), fc('cut', 'fCut', '✂', 2, 1, ['plan'], [econ('debt', -3), econ('growth', -.5), more(V, 5)], { exclusive: ['spend'] })],
                events: [ev('bank', 'eBank', { date_after: '@0.2' }, [opt('oRescue', econ('debt', 2), more(V, -10)), opt('oLetFail', more(V, 20), econ('unemp', 1))]), ev('jobs', 'eJobs', over(V, 50), [opt('oWork', econ('debt', 1), econ('unemp', -.5), more(V, -10)), opt('oWait', appr(-5), more(V, 5))], { once: false }), ev('light', 'eLight', { all: [under(V, 25), { date_after: '@0.6' }] }, [opt('oThanks', appr(4), more(V, -10))])],
                decisions: [dc('calm', 'dCalm', 60, [more(V, -8)]), dc('stim', 'dStim', 120, [econ('growth', .5), econ('debt', 1)])], endings: [end('safe', 'nSafe', under(V, 5)), end('crash', 'nCrash', over(V, 95))] };
        },
        minority() {
            const V = T('vTrust');
            return { variables: { [V]: 50 },
                focus: [fc('reach', 'fReach', '🤝', 1, 0, [], [more(V, 10)], { days: 14 }), fc('deal', 'fDeal', '📜', 0, 1, ['reach'], [more(V, 15)], { exclusive: ['alone'] }), fc('alone', 'fAlone', '⚔', 2, 1, ['reach'], [more(V, -20), sup('ruling', 3)], { exclusive: ['deal'] })],
                events: [ev('budget', 'eBudget', { date_after: '@0.25' }, [opt('oShare', more(V, 15), econ('debt', 1)), opt('oForce', more(V, -20), appr(2))]), ev('motion', 'eMotion', under(V, 25), [opt('oPersuade', more(V, 15), appr(-3)), opt('oDare', more(V, -15), sup('ruling', 2))]), ev('praise', 'ePraise', over(V, 70), [opt('oThanks', appr(5))])],
                decisions: [dc('dinner', 'dDinner', 45, [more(V, 6)])], endings: [end('lasted', 'nLasted', { all: [{ date_after: '@2' }, over(V, 30)] }), end('fallen', 'nFallen', under(V, 0))] };
        },
        majority: ({ n }) => ({ deadline: '@4', goals: [{ id: 'win', condition: { ruling_seats: { share: true, gte: n } } }], failures: [{ id: 'hated', condition: { approval: { of: 'cabinet', lt: 15 } } }], events: [ev('rally', 'eRally', { date_after: '@0.5' }, [opt('oBig', sup('ruling', 2)), opt('oSmall', appr(2))])], decisions: [dc('tour', 'dTour', 90, [sup('ruling', 1)])] }),
        comeback: () => ({ deadline: '@2', goals: [{ id: 'loved', condition: { approval: { of: 'cabinet', gte: 60 } } }], failures: [{ id: 'out', condition: { approval: { of: 'cabinet', lt: 10 } } }], events: [ev('leak', 'eLeak', { date_after: '@0.3' }, [opt('oApology', appr(-2)), opt('oDeny', appr(3), { set_flag: T('fDenied') })]), ev('leak2', 'eLeak2', { flag: T('fDenied') }, [opt('oApology', appr(-8))], { chance: 40 })], decisions: [dc('speech', 'dSpeech', 60, [appr(2)])] }),
        economy: () => ({ deadline: '@4', goals: [{ id: 'grow', condition: { economy: { indicator: 'growth', gte: 3 } } }, { id: 'work', condition: { economy: { indicator: 'unemp', lte: 3 } }, required: false }], failures: [{ id: 'infl', condition: { economy: { indicator: 'infl', gte: 10 } } }], events: [ev('oil', 'eOil', { date_after: '@0.5' }, [opt('oSubsidy', econ('debt', 2)), opt('oWait', econ('infl', 1.5), appr(-3))])], decisions: [dc('stim', 'dStim', 120, [econ('growth', .5), econ('debt', 1)])] }),
    };
    // '@연수' → 시작 날짜에서 그만큼 뒤
    const later = (date, y) => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(date); if (!m) return date; const t = +m[1] * 12 + +m[2] - 1 + Math.round(y * 12); return `${String(Math.floor(t / 12)).padStart(4, '0')}-${String(t % 12 + 1).padStart(2, '0')}-01`; };
    const dates = (o, d) => JSON.parse(JSON.stringify(o), (k, v) => (typeof v === 'string' && /^@[\d.]+$/.test(v) ? later(d, +v.slice(1)) : v));
    function make(kind, id, { start, date, share }) {
        const n = Math.min(90, Math.max(50, Math.floor((share || 0) / 5) * 5 + 10)), o = dates(MAKE[id]({ n }), date), head = { format: `hemicycle-${kind}@1`, title: T('t_' + id), author: '', version: '1.0', description: T('n_' + id, { n }), scripts: [], variables: {} };
        return kind === 'campaign' ? { ...head, lore: T('l_' + id), starts: [{ id: 's1', name: '', desc: '', kind: 'preset', preset: 'builtin:tutorial', ...start }], time: { mode: 'turn', startDate: '', startHour: 0, defaultSpeed: 1 }, crises: [], articles: [], ...o } : { ...head, briefing: T('l_' + id, { n }), winText: T('win'), loseText: T('lose'), start, surviveToDeadline: false, ...o };
    }

    // ---- 하나씩 끼워 넣기 ----
    const ONE = {
        events: { scandal: () => ev('', 'eLeak', { approval: { of: 'cabinet', lt: 40 } }, [opt('oApology', appr(-3)), opt('oDeny', appr(2), { set_flag: T('fDenied') })]), slump: () => ev('', 'eJobs', { economy: { indicator: 'unemp', gte: 5 } }, [opt('oWork', econ('debt', 1), econ('unemp', -.5)), opt('oWait', appr(-5))]), random: () => ev('', 'eStorm', null, [opt('oRescueTeam', appr(3), econ('debt', .5)), opt('oWait', appr(-6))], { chance: 3, once: false }), seats: () => ev('', 'eMotion', { ruling_seats: { share: true, lt: 50 } }, [opt('oPersuade', appr(-3)), opt('oDare', sup('ruling', 2))]), won: () => ev('', 'eVictory', { ruling_seats: { share: true, gte: 50 } }, [opt('oThanks', appr(5))], { check: 'election' }) },
        decisions: { speech: () => dc('', 'dSpeech', 90, [appr(3)]), stim: () => dc('', 'dStim', 120, [econ('growth', .5), econ('debt', 1)]), tour: () => dc('', 'dTour', 90, [sup('ruling', 1)]), calm: () => dc('', 'dCalm', 60, [appr(1), econ('mood', 5)]) },
        scripts: { drift: () => 'drift', election: () => 'election', chain: () => 'chain' },
    };
    // 같은 일을 세 언어로 — 언어를 바꾸면 예시도 그 언어로 바뀐다
    const C = { js: '//', lua: '--', python: '#' };
    const CODE = {
        hello: { js: () => `function on_month() {\n  if (game.approval() < 30) {\n    game.change_support("ruling", -1);\n    game.notice("${T('cLow')}");\n  }\n}\n`, lua: () => `function on_month()\n  if game.approval() < 30 then\n    game.change_support("ruling", -1)\n    game.notice("${T('cLow')}")\n  end\nend\n`, python: () => `def on_month():\n    if game.approval() < 30:\n        game.change_support("ruling", -1)\n        game.notice("${T('cLow')}")\n` },
        drift: { js: () => `const NAME = "${T('vAnger')}";\n\nfunction on_month() {\n  const pain = game.economy("unemp") + game.economy("infl") - 6;\n  game.add_var(NAME, Math.round(pain));\n  if (game.var(NAME) > 100) game.set_var(NAME, 100);\n  if (game.var(NAME) < 0) game.set_var(NAME, 0);\n  print(game.date(), NAME, game.var(NAME));\n}\n`, lua: () => `local NAME = "${T('vAnger')}"\n\nfunction on_month()\n  local pain = game.economy("unemp") + game.economy("infl") - 6\n  game.add_var(NAME, math.floor(pain + 0.5))\n  if game.var(NAME) > 100 then game.set_var(NAME, 100) end\n  if game.var(NAME) < 0 then game.set_var(NAME, 0) end\n  print(game.date(), NAME, game.var(NAME))\nend\n`, python: () => `NAME = "${T('vAnger')}"\n\ndef on_month():\n    pain = game.economy("unemp") + game.economy("infl") - 6\n    game.add_var(NAME, round(pain))\n    if game.var(NAME) > 100:\n        game.set_var(NAME, 100)\n    if game.var(NAME) < 0:\n        game.set_var(NAME, 0)\n    print(game.date(), NAME, game.var(NAME))\n` },
        election: { js: () => `function on_election() {\n  const top = game.party("largest");\n  if (top.ruling) {\n    game.change_approval(5);\n    game.news("${T('cWonT')}", top.name + " — " + top.seats);\n  } else {\n    game.change_approval(-10);\n    game.news("${T('cLostT')}", top.name + " — " + top.seats);\n  }\n}\n`, lua: () => `function on_election()\n  local top = game.party("largest")\n  if top.ruling then\n    game.change_approval(5)\n    game.news("${T('cWonT')}", top.name .. " — " .. top.seats)\n  else\n    game.change_approval(-10)\n    game.news("${T('cLostT')}", top.name .. " — " .. top.seats)\n  end\nend\n`, python: () => `def on_election():\n    top = game.party("largest")\n    if top["ruling"]:\n        game.change_approval(5)\n        game.news("${T('cWonT')}", top["name"] + " — " + str(top["seats"]))\n    else:\n        game.change_approval(-10)\n        game.news("${T('cLostT')}", top["name"] + " — " + str(top["seats"]))\n` },
        chain: { js: () => `// ${T('cChain')}\nfunction on_event(id, choice) {\n  game.add_var("${T('vCount')}", 1);\n  if (choice === 2) game.change_approval(-1);\n  if (game.var("${T('vCount')}") === 3) game.message("${T('cThreeT')}", "${T('cThree')}");\n}\n`, lua: () => `-- ${T('cChain')}\nfunction on_event(id, choice)\n  game.add_var("${T('vCount')}", 1)\n  if choice == 2 then game.change_approval(-1) end\n  if game.var("${T('vCount')}") == 3 then game.message("${T('cThreeT')}", "${T('cThree')}") end\nend\n`, python: () => `# ${T('cChain')}\ndef on_event(id, choice):\n    game.add_var("${T('vCount')}", 1)\n    if choice == 2:\n        game.change_approval(-1)\n    if game.var("${T('vCount')}") == 3:\n        game.message("${T('cThreeT')}", "${T('cThree')}")\n` },
    };
    const known = code => { for (const [k, x] of Object.entries(CODE)) for (const l of Object.keys(C)) if (x[l]().trim() === String(code || '').trim()) return k; return String(code || '').trim() ? null : 'hello'; };
    const samples = sec => Object.keys(ONE[sec]).map(k => [k, T('s_' + sec + '_' + k)]);
    function sample(sec, key, { uid, vars }) {
        if (sec === 'scripts') return { id: uid('js'), name: T('s_scripts_' + key), lang: 'js', code: CODE[key].js() };
        const x = dates(ONE[sec][key](), '2000-01-01'); x.id = uid(sec === 'events' ? 'ev' : 'dc'); const walk = o => { if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { if (k === 'add_var' && !(v.name in vars)) vars[v.name] = 0; walk(v); }); }; walk(x); return x;
    }
    window.HemiStudioTemplates = { list: kind => LIST[kind].map(id => ({ id, title: T('t_' + id), note: T(id === 'majority' ? 'n_majority0' : 'n_' + id) })), make, samples, sample, hello: lang => CODE.hello[lang](), isKnown: code => !!known(code), convert: (code, lang) => { const k = known(code); return k ? CODE[k][lang]() : null; } };
})();
