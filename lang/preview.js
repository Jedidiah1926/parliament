// ===== 미리보기(1.7.4 ~ 1.7.9) 글자 =====
// teaserNN.html과 개발자 모드의 시나리오 · 챌린지 편집기만 읽는다 — 본 게임은 읽지 않는다. 한국어 · 영어를 한 줄에 나란히 적는다: 이름: ['한국어', 'English'].
// 본편에 통합할 때는 이 글자를 lang/kr.js · lang/en.js로 옮긴다. 검사는 tools/i18n-check.js가 함께 한다.
(function () {
    'use strict';
    const packs = window.HemiLangPacks || {};
    function add(prefix, o) {
        ['kr', 'en'].forEach((code, i) => { const p = packs[code]; if (!p || !p.keys) return; Object.keys(o).forEach(k => { p.keys[prefix + '.' + k] = o[k][i]; }); delete p._keys; });
    }

    // ---- 함께 쓰는 글자 ----
    add('pv.c', {
        noDate: ['날짜 없음', 'No date'], nation: ['전국', 'Nationwide'], remove: ['지우기', 'Remove'], noParty: ['무소속 · 없음', 'None'], badDate: ['날짜를 2026-05-01처럼 적어 주세요.', 'Enter the date like 2026-05-01.'],
        noMap: ['지도가 없어요. 국가 › 지역에서 지도를 올리면 여기에 색이 칠해집니다.', 'There is no map yet. Add one under Nation › Regions and it will be coloured here.'],
        billMade: ['법안을 냈습니다: {title}', 'Bill submitted: {title}'], save: ['저장', 'Save'], cancel: ['취소', 'Cancel'], add: ['추가', 'Add'], note: ['메모', 'Note'], date: ['날짜', 'Date'], party: ['정당', 'Party'], person: ['사람', 'Person'], result: ['결과', 'Result'], all: ['전체', 'All'],
        png: ['이미지로 저장', 'Save as image'], html: ['문서로 저장', 'Save as document'], csv: ['표로 저장 (CSV)', 'Save as table (CSV)'], openDisp: ['시각 화면에서 보기', 'Show on the display'], vote: ['표결하러 가기', 'Go to the vote'],
    });

    // ---- 시나리오 · 챌린지의 조건과 효과 ----
    add('pv.rule', {
        c_protest: ['집회 · 파업', 'Protests'], c_civil_law: ['집회법 · 노동법 단계', 'Assembly / labour law level'], c_local_autonomy: ['지방 자치도 평균', 'Average local autonomy'], c_local_heads: ['지방정부 수반 수', 'Local heads held'], c_pact: ['맺은 합의 수', 'Pacts in force'], c_pact_trust: ['연정 신뢰도', 'Coalition trust'], c_campaign_funds: ['선거 자금', 'Campaign funds'], c_pledges_kept: ['지킨 공약 수', 'Pledges kept'], c_impeached: ['파면된 수', 'Removed by impeachment'], c_court_independence: ['사법부 독립성', 'Judicial independence'], c_politician: ['정치인 평가', 'Politician rating'], c_regime_count: ['거쳐 간 정권 수', 'Governments so far'],
        e_start_protest: ['집회 · 파업 시작', 'Start a protest'], e_protest_mood: ['시위대 분노 바꾸기', 'Change protesters’ anger'], e_end_protest: ['모든 집회 끝내기', 'End all protests'], e_autonomy: ['지방 자치도 바꾸기', 'Change local autonomy'], e_dissolve_council: ['지방의회 해산', 'Dissolve a local council'], e_pact_trust: ['연정 신뢰도 바꾸기', 'Change coalition trust'], e_break_pact: ['연정 합의 깨기', 'Break the pact'], e_campaign_funds: ['선거 자금 주기', 'Give campaign funds'], e_campaign_scandal: ['선거 스캔들', 'Campaign scandal'], e_impeach: ['탄핵안 내기', 'Submit an impeachment'], e_court_independence: ['사법부 독립성 바꾸기', 'Change judicial independence'], e_politician: ['정치인 평가 바꾸기', 'Change a politician’s rating'], e_history_note: ['역사에 기록 남기기', 'Add a history note'],
        f_of: ['기준', 'Measure'], f_party: ['정당', 'Party'], f_name: ['이름', 'Name'], f_kind: ['종류', 'Type'], f_goal: ['목표', 'Goal'], f_value: ['값', 'Value'], f_anger: ['분노 (0 ~ 100)', 'Anger (0–100)'], f_title: ['제목', 'Title'], f_text: ['내용', 'Text'],
        o_size: ['참가자 수', 'Participants'], o_count: ['열린 수', 'Number'], o_risk: ['정권 위기 (0 ~ 100)', 'Regime risk (0–100)'], o_assembly: ['집회법 (0 자유 ~ 4 금지)', 'Assembly (0 free – 4 banned)'], o_labour: ['노동법 (0 자유 ~ 3 금지)', 'Labour (0 free – 3 banned)'], o_pact_any: ['모든 합의', 'Any pact'], o_coalition: ['연정', 'Coalition'], o_confidence: ['신임공급', 'Confidence and supply'], o_bills: ['법안 협력', 'Bill by bill'], o_any: ['모두', 'Anyone'], o_president: ['대통령', 'President'], o_pm: ['총리', 'Prime minister'], o_minister: ['장관', 'Minister'], o_judge: ['재판관', 'Judge'], o_fame: ['인지도', 'Fame'], o_favor: ['호감도', 'Favourability'], o_trust: ['신뢰도', 'Trust'], o_rally: ['집회', 'Rally'], o_march: ['행진', 'March'], o_sitin: ['농성', 'Sit-in'], o_strike: ['파업', 'Strike'], o_general: ['총파업', 'General strike'], o_policy: ['정책 변경', 'Policy change'], o_resign: ['정권 퇴진', 'Government resignation'], o_election: ['조기 선거', 'Early election'],
        badShape: ['값을 { } 묶음으로 적어 주세요.', 'Write the value as an object.'], badField: ['알 수 없는 칸입니다: {v}', 'Unknown field: {v}'], badCmp: ['견줄 숫자(gte · lte …)를 적어 주세요.', 'Add a number to compare with (gte, lte …).'], badOpt: ['{name}에 쓸 수 없는 값입니다: {v}', 'Not a valid {name}: {v}'], badNum: ['{name}에 숫자를 적어 주세요.', '{name} needs a number.'], badText: ['{name}에 글자를 적어 주세요.', '{name} needs text.'], say: ['{what} {n} {op}', '{what} {n} {op}'],
        group: ['미리보기 기능 (개발자 모드)', 'Preview features (developer mode)'], note: ['미리보기 기능을 썼어요. "시험 플레이"를 누르면 {ver} 미리보기 화면에서 열립니다. 본편에서는 이 조건과 효과가 작동하지 않아요.', 'This uses preview features. Test play opens in the {ver} preview. These rules do not work in the main game.'],
    });

    // ---- 1.7.4 경제 예측 막대 ----
    add('pv.fc', {
        growth: ['성장률', 'Growth'], infl: ['인플레이션', 'Inflation'], unemp: ['실업률', 'Unemployment'], balance: ['재정수지', 'Balance'], debt: ['국가채무', 'Debt'], mood: ['민심', 'Mood'],
        now: ['지금', 'Now'], next: ['다음', 'Next'], r50: ['50% 범위', '50% range'], r90: ['90% 범위', '90% range'], row: ['{name}: {a} → {b} (90% 범위 {lo} ~ {hi})', '{name}: {a} → {b} (90% range {lo} to {hi})'],
    });

    // ---- 1.7.4 시민사회 ----
    add('pv.civil', {
        tab: ['시민사회', 'Civil society'], disp: ['시민사회', 'Civil society'], intro: ['단체와 집회 · 파업을 다룹니다. 날짜를 넘기면 규모가 변하고, 지지율과 경제에 영향을 줍니다.', 'Organisations, rallies and strikes. As days pass, crowds grow or fade and move approval and the economy.'],
        v_now: ['집회 · 파업', 'Protests'], v_orgs: ['단체', 'Organisations'], v_law: ['집회법 · 노동법', 'Assembly & labour law'], v_log: ['기록', 'Log'],
        nOn: ['진행 중', 'Under way'], nPeople: ['참가자', 'Participants'], nShare: ['인구 대비', 'Of population'], tension: ['긴장도', 'Tension'], risk: ['정권 위기', 'Regime risk'],
        riskHint: ['정권이 흔들리고 있어요. 다음 단계로 이어 갈 수 있습니다.', 'The government is shaking. You can take it further.'], toRev: ['혁명 열기', 'Open Revolution'], toCoup: ['쿠데타 열기', 'Open Coup'],
        newProtest: ['+ 집회 · 파업 열기', '+ Start a protest'], openMap: ['지도로 보기', 'Show on map'], noProtest: ['진행 중인 집회나 파업이 없어요.', 'No protests or strikes under way.'],
        k_rally: ['집회', 'Rally'], k_march: ['행진', 'March'], k_sitin: ['농성', 'Sit-in'], k_strike: ['파업', 'Strike'], k_general: ['총파업', 'General strike'],
        g_bill: ['법안 반대', 'Oppose a bill'], g_resign: ['정권 퇴진', 'Government resignation'], g_election: ['조기 선거', 'Early election'], g_policy: ['정책 변경', 'Policy change'], goalBill: ['법안 반대: {title}', 'Against the bill: {title}'],
        o_civic: ['시민단체', 'Civic group'], o_union: ['노동조합', 'Trade union'], o_student: ['학생 단체', 'Student group'], o_interest: ['이익집단', 'Interest group'],
        seed_civic: ['시민연대', 'Citizens’ Coalition'], seed_union: ['전국노동조합', 'National Trade Union'], seed_student: ['전국학생회', 'National Student Union'], seed_interest: ['경영자 협회', 'Employers’ Association'],
        addOrg: ['+ 단체 추가', '+ Add organisation'], seedOrg: ['기본 단체 넣기', 'Add common ones'], newOrg: ['새 단체', 'New organisation'], noOrg: ['단체가 없어요. 단체가 없어도 시민이 직접 집회를 엽니다.', 'No organisations. Citizens can still protest on their own.'], orgName: ['단체 이름', 'Name'], orgArea: ['활동 지역:', 'Active in:'],
        kind: ['종류', 'Type'], members: ['회원 수', 'Members'], lean: ['가까운 정당', 'Closest party'], org: ['주최', 'Organiser'], citizens: ['시민', 'Citizens'], autoName: ['{org} {kind}', '{org} {kind}'],
        people: ['명', 'people'], since: ['{date}부터 {d}일째', 'Since {date}, day {d}'], hurtArrest: ['부상 {hurt} · 체포 {arrest}', '{hurt} injured · {arrest} arrested'], peak: ['최대', 'Peak'], trend: ['참가자 변화', 'Participants over time'],
        answer: ['정부 대응', 'Government response'], s_watch: ['방관', 'Watch'], s_talk: ['대화', 'Talk'], s_restrict: ['집회 제한', 'Restrict'], s_disperse: ['강제 해산', 'Disperse'],
        sd_watch: ['그대로 둡니다. 대개 천천히 가라앉아요.', 'Leave it alone. It usually fades slowly.'], sd_talk: ['분노가 빨리 가라앉고 협상이 쉬워집니다.', 'Anger falls faster and a deal gets easier.'], sd_restrict: ['장소와 시간을 막습니다. 충돌이 조금 늘어요.', 'Limits place and time. Clashes rise a little.'], sd_disperse: ['경찰을 투입합니다. 규모는 바로 줄지만 부상자와 분노, 긴장도가 늘어요.', 'Send in the police. The crowd shrinks at once, but injuries, anger and tension rise.'],
        offer: ['협상안 내기', 'Offer a deal'], yield: ['요구 들어주기', 'Concede'], stop: ['끝내기', 'End it'], news: ['기사 쓰기', 'Write an article'], dealOk: ['협상이 타결됐습니다.', 'A deal was reached.'], dealNo: ['협상안이 거부됐습니다.', 'The offer was rejected.'],
        yieldAsk_bill: ['"{title}" 법안을 철회하고 {name}의 요구를 들어줄까요?', 'Withdraw the bill “{title}” and concede to {name}?'], yieldAsk_resign: ['지금 정부가 물러납니다. 집권 정당이 없는 상태가 돼요. 계속할까요?', 'The government will step down and no party will be in power. Continue?'], yieldAsk_election: ['조기 선거를 약속하고 선거 화면으로 갈까요?', 'Promise an early election and go to the election screen?'], yieldAsk_policy: ['{name}의 요구를 담은 법안을 낼까요?', 'Submit a bill with the demands of {name}?'],
        y_bill: ['법안을 철회했습니다.', 'The bill was withdrawn.'], y_resign: ['정부가 물러났습니다.', 'The government stepped down.'], y_election: ['조기 선거를 약속했습니다.', 'An early election was promised.'], y_policy: ['요구를 담은 법안을 냈습니다.', 'A bill with the demands was submitted.'], policyBill: ['{name} 요구 수용 법안', 'Bill accepting the demands of {name}'],
        w_won: ['요구 관철', 'Demands met'], w_deal: ['협상 타결', 'Deal reached'], w_faded: ['흐지부지 끝남', 'Faded out'], w_called: ['종료', 'Ended'],
        edit: ['자세히 고치기', 'Edit details'], pName: ['이름', 'Name'], goal: ['목표', 'Goal'], bill: ['반대할 법안', 'Bill to oppose'], pickBill: ['법안 고르기', 'Choose a bill'], demand: ['요구 (법안 이름)', 'Demand (bill title)'], demandPh: ['최저임금 인상법', 'Minimum Wage Increase Act'],
        mood: ['분노', 'Anger'], moodHint: ['높을수록 커지고 협상이 어려워요', 'Higher means bigger crowds and harder talks'], join: ['참여도', 'Turnout'], joinHint: ['50이 보통', '50 is normal'], byArea: ['지역별 참가자', 'Participants by region'], area: ['지역', 'Region'], manual: ['직접 입력', 'Set by hand'], where: ['열리는 지역 고르기 (고르지 않으면 전국)', 'Choose regions (none = nationwide)'],
        law_assembly: ['집회의 자유', 'Freedom of assembly'], law_labour: ['파업권', 'Right to strike'], asm0: ['완전 자유', 'Free'], asm1: ['신고제', 'Notice'], asm2: ['허가제', 'Permit'], asm3: ['제한', 'Restricted'], asm4: ['금지', 'Banned'], asmd0: ['누구나 언제든 모일 수 있어요. 참가자가 늘어납니다.', 'Anyone can gather at any time. Crowds are larger.'], asmd1: ['미리 알리면 열 수 있어요.', 'Allowed after giving notice.'], asmd2: ['허가를 받아야 해서 참가자가 줄어요.', 'Needs a permit, so crowds are smaller.'], asmd3: ['장소와 시간을 크게 막습니다.', 'Place and time are tightly limited.'], asmd4: ['모든 집회가 불법이에요.', 'All assemblies are illegal.'],
        lab0: ['폭넓게 보장', 'Broad'], lab1: ['보장', 'Protected'], lab2: ['제한', 'Limited'], lab3: ['금지', 'Banned'], labd0: ['연대 파업과 정치 파업도 할 수 있어요.', 'Sympathy and political strikes are allowed.'], labd1: ['절차를 지키면 파업할 수 있어요.', 'Strikes are allowed after due process.'], labd2: ['필수 분야는 파업할 수 없어요.', 'Essential sectors may not strike.'], labd3: ['모든 파업이 불법이에요.', 'All strikes are illegal.'],
        lawByBill: ['바꾸려면 법안이 통과돼야 해요. 단계를 고르면 법안을 냅니다.', 'Changes need a bill to pass. Pick a level to submit one.'], lawDirect: ['지금은 의회 없이 바로 바꿀 수 있어요.', 'Right now you can change this without parliament.'], lawBill: ['{law} 개정안 ({to})', '{law} Amendment ({to})'], lawDesc: ['{to}(으)로 바꾼다.', 'Changes the level to {to}.'], lawWait: ['표결을 기다리는 법안', 'Bills waiting for a vote'], toVote: ['표결하기', 'Go to vote'], linkT: ['영향', 'Effects'], link: ['지지율과 경제에 영향 주기', 'Affect approval and the economy'], martialOn: ['계엄 중이라 참가자가 크게 줄어듭니다.', 'Martial law sharply reduces crowds.'],
        lStart: ['{name} 시작 — {n}명', '{name} began — {n} people'], lEnd: ['{name} 끝 — {why}', '{name} ended — {why}'], lClash: ['{name}에서 충돌', 'Clash at {name}'], lClashT: ['부상 {hurt}명 · 체포 {arrest}명', '{hurt} injured, {arrest} arrested'], lStance: ['{name}: {how}', '{name}: {how}'], lReject: ['{name}: 협상안 거부', '{name}: offer rejected'], lLaw: ['{law} → {to}', '{law} → {to}'], lPolicy: ['{title} 통과', '{title} passed'], lPolicyNo: ['{title} 부결', '{title} failed'], again: ['{name} 2차', '{name} (second round)'], noLog: ['아직 기록이 없어요.', 'Nothing recorded yet.'],
        artT: ['{name}, {n}명 모여', '{name} draws {n}'], artEndT: ['{name} 마무리… 최대 {n}명 참가', '{name} ends after peak of {n}'], artB: ['{date}에 시작된 {name}에 {n}명이 참가했다. 목표는 "{goal}"이다.', '{n} people have joined {name}, which began on {date}. The goal: “{goal}”.'], artB2: ['지금까지 {hurt}명이 다치고 {arrest}명이 체포됐다.', 'So far {hurt} people have been injured and {arrest} arrested.'],
        dispT: ['집회 · 파업 지도', 'Protest map'], dispHint: ['인구 1,000명당 참가자가 많을수록 진해요.', 'Darker means more participants per 1,000 people.'], all: ['모두', 'All'], few: ['적음', 'Few'], per1000: ['1,000명당', 'Per 1,000'],
    });
})();
