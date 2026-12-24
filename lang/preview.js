// ===== 미리보기(1.7.9) 글자 =====
// teaserNN.html과 개발자 모드의 시나리오 · 챌린지 편집기만 읽는다 — 본 게임은 읽지 않는다. 한국어 · 영어를 한 줄에 나란히 적는다: 이름: ['한국어', 'English'].
// 본편에 통합할 때는 이 글자를 lang/kr.js · lang/en.js로 옮긴다. 검사는 tools/i18n-check.js가 함께 한다.
(function () {
    'use strict';
    const packs = window.HemiLangPacks || {};
    function add(prefix, o) {
        ['kr', 'en'].forEach((code, i) => { const p = packs[code]; if (!p || !p.keys) return; Object.keys(o).forEach(k => { p.keys[prefix + '.' + k] = o[k][i]; }); delete p._keys; });
    }

    // ---- 시나리오 · 챌린지의 조건과 효과 ----
    add('pv.rule', {
        c_regime_count: ['거쳐 간 정권 수', 'Governments so far'],
        e_history_note: ['역사에 기록 남기기', 'Add a history note'],
        group: ['미리보기 기능 (개발자 모드)', 'Preview features (developer mode)'],
        note: ['미리보기 기능을 썼어요. "시험 플레이"를 누르면 {ver} 미리보기 화면에서 열립니다. 본편에서는 이 조건과 효과가 작동하지 않아요.', 'This uses preview features. Test play opens in the {ver} preview. These rules do not work in the main game.'],
    });

    // ---- 1.7.9 역사 ----
    add('pv.annals', {
        tab: ['역사', 'History'], disp: ['역사', 'History'], intro: ['선거 · 법안 · 정변 · 기사 · 경제 기록을 연표 하나로 모으고 정권마다 성적을 비교합니다.', 'Brings elections, bills, upheavals, articles and the economy into one timeline and compares each government.'],
        v_timeline: ['연표', 'Timeline'], v_regimes: ['정권', 'Governments'], v_people: ['역대 인물', 'Office holders'], v_when: ['그날', 'On a date'], v_report: ['보고서', 'Report'],
        beginT: ['켜 두면 정권이 바뀐 때와 달마다의 지지율 · 경제 · 의석을 적어 둡니다.', 'Records changes of government plus monthly approval, economy and seats.'], begin: ['역사 기록 시작', 'Start recording'], c_election: ['선거', 'Elections'], c_gov: ['정부', 'Government'], c_party: ['정당', 'Parties'], c_law: ['법안', 'Bills'], c_econ: ['경제', 'Economy'], c_society: ['사회', 'Society'], c_court: ['사법', 'Courts'], c_news: ['언론', 'Press'], c_note: ['메모', 'Notes'], cat: ['분류', 'Category'],
        find: ['찾기', 'Search'], from: ['시작', 'From'], to: ['끝', 'To'], now: ['현재', 'present'], count: ['{n}건', '{n} entries'], more: ['더 보기', 'Show more'], noTl: ['기록이 없어요.', 'Nothing here.'], unhide: ['숨긴 기록 {n}건 되살리기', 'Restore {n} hidden'], year: ['{y}년', '{y}'], noteT: ['직접 적기', 'Add an entry'], notePh: ['사건 이름', 'Event'], textPh: ['설명', 'Details'], needNote: ['사건 이름을 적어 주세요.', 'Enter a name for the event.'], titleC: ['사건', 'Event'],
        elec: ['선거', 'Election'], won: ['{n} 당선', '{n} elected'], elected: ['{n} 당선', '{n} elected'], law_passed: ['"{t}" 가결', '“{t}” passed'], law_failed: ['"{t}" 부결', '“{t}” failed'], law_vetoed: ['"{t}" 거부권 행사', '“{t}” vetoed'], seatsT: ['의석 변화', 'Seat change'], coup_ok: ['{n} 쿠데타 성공', 'Coup by {n} succeeds'], coup_no: ['{n} 쿠데타 실패', 'Coup by {n} fails'], revo_ok: ['{n} 혁명 성공', 'Revolution by {n} succeeds'], revo_no: ['{n} 혁명 실패', 'Revolution by {n} fails'], royal_ok: ['{n} 왕정 관련 정변', 'Royal upheaval: {n}'], royal_no: ['{n} 왕정복고 시도 실패', 'Restoration of {n} fails'], transfer: ['군정에서 민정 이양', 'Return to civilian rule'], plebiscite: ['찬반 투표', 'Plebiscite'],
        noGov: ['기록된 정권이 없어요.', 'No governments recorded.'], noHead: ['이름 없음', 'Unnamed'], head: ['이끈 사람', 'Led by'], mainParty: ['여당', 'Ruling party'], withP: ['함께한 정당: {p}', 'With {p}'], rg_junta: ['군사 정권', 'Junta'], rg_absolute: ['전제 군주정', 'Absolute monarchy'], rg_martial: ['계엄', 'Martial law'], appr: ['지지율', 'Approval'], laws: ['가결 법안', 'Laws passed'], pledges: ['지킨 공약', 'Pledges kept'], ind: ['지표', 'Indicator'], atStart: ['시작', 'Start'], atEnd: ['끝', 'End'], mean: ['평균', 'Mean'], i_growth: ['성장률', 'Growth'], i_infl: ['인플레이션', 'Inflation'], i_unemp: ['실업률', 'Unemployment'], i_balance: ['재정수지', 'Balance'], i_debt: ['국가채무', 'Debt'], verdict: ['평가', 'Verdict'], during: ['이때의 사건 {n}건', 'Events then ({n})'], addG: ['이전 정권 추가', 'Add earlier government'], chart: ['장기 그래프', 'Long-term charts'], yr: ['{y}년 {m}개월', '{y}y {m}m'], mo: ['{m}개월', '{m} months'], dy: ['{d}일', '{d} days'],
        headsT: ['재임 기간', 'Time in office'], nameC: ['이름', 'Name'], terms: ['횟수', 'Terms'], tenure: ['기간', 'Length'], nowT: ['지금 정부', 'Current government'], post: ['직책', 'Post'], carT: ['내각 경력', 'Cabinet careers'],
        whenT: ['날짜', 'Date'], whenHint: ['그날의 의석 · 정부 · 여론을 보여 줍니다.', 'Shows seats, government and opinion on that day.'], noSnap: ['그때의 기록이 없어요. 역사 기록을 켠 뒤부터 볼 수 있습니다.', 'No record for that date. Records begin once recording is on.'], seats: ['의석', 'Seats'], prob: ['지지율', 'Support'], asOf: ['{d} 기록 기준', 'From the record of {d}'], around: ['그 무렵의 사건', 'Events around then'],
        repHint: ['연표에서 고른 분류와 기간대로 이미지와 표를 만듭니다. 보고서(HTML)에는 전체 기록이 들어갑니다.', 'The image and table follow the timeline filters. The HTML report includes everything.'], repTitle: ['보고서 제목', 'Report title'], repPh: ['국가 정치사', 'Political history'], html: ['보고서 저장 (HTML)', 'Save report (HTML)'], recT: ['기록', 'Recording'], recOn: ['역사 기록', 'Record history'], snapN: ['달마다의 기록 {n}개', '{n} monthly records'], snapNow: ['지금 상태 적어 두기', 'Record now'], wipe: ['정권 · 달마다 기록 지우기', 'Clear governments and monthly records'], wipeAsk: ['정권과 달마다의 기록을 모두 지울까요? 직접 적은 메모는 남아요.', 'Clear all governments and monthly records? Your own notes stay.'],
        ch_prob: ['지지율', 'Support'], ch_seats: ['의석', 'Seats'], ch_appr: ['국정 지지율', 'Approval'], ch_econ: ['경제', 'Economy'], chartSoon: ['날짜를 넘기면 달마다 쌓여 그래프가 됩니다.', 'Builds up month by month as you move the date.'], bandHint: ['바탕색은 그때의 여당이에요.', 'The background shows the ruling party of the time.'], lGov: ['{n} 정부 출범', '{n} government takes office'],
    });

    // ---- 1.7.9 연결 ----
    add('pv.links', {
        tab: ['연결', 'Connections'], disp: ['연결', 'Connections'], intro: ['나라의 일은 서로 이어져 있습니다. 한 곳에서 일어난 일이 어디로 번지는지 봅니다.', 'Everything in a country is connected. See how one event spreads to the next.'], v_now: ['지금', 'Right now'],
        v_spread: ['번진 사건', 'Ripples'], v_all: ['모든 연결', 'All connections'], offT: ['연결이 꺼져 있어요.', 'Connections are off.'], turnOn: ['연결 켜기', 'Turn on'], onT: ['기능끼리 영향을 주고받기', 'Let systems affect each other'], powerT: ['세기', 'Strength'], p0: ['약하게', 'Light'],
        p1: ['보통', 'Normal'], p2: ['강하게', 'Strong'], fromT: ['{n}에서', 'From {n}'], showMap: ['그림으로 보기', 'Show map'], allNodes: ['{n}만 보는 중 · 모두 보기', 'Only {n} · show all'],
        calm: ['지금은 잔잔해요. 날짜를 넘기거나 일이 생기면 여기에 나타납니다.', 'All calm. Move the date or make something happen.'], odds: ['한 달 안에 {p}%', '{p}% within a month'], noSpread: ['아직 번진 사건이 없어요.', 'Nothing has spread yet.'], times: ['{n}번', '{n} times'], reach: ['{n}곳으로 번짐', 'spread to {n}'],
        mapT: ['연결 그림', 'Connection map'], mapHint: ['굵은 선은 최근 석 달 동안 영향이 컸던 곳입니다. 이름을 누르면 그곳만 보입니다.', 'Thick lines carried the most influence in the last three months. Select a name to focus on it.'], outT: ['{n}에서 나가는 영향', 'What {n} affects'],
        inT: ['{n}에 들어오는 영향', 'What affects {n}'], none: ['없음', 'None'], rBread: ['살림이 어려워 사람들이 거리로 나옴', 'Hard times bring people into the streets'], rFed: ['국정 지지율이 {v}%까지 떨어짐', 'Approval falls to {v}%'], nBread: ['생계 집회', 'Cost-of-living protest'],
        dBread: ['민생 대책 마련', 'Relief for living costs'], nFed: ['정권 퇴진 행진', 'March for resignation'], nCase: ['선거운동 중 불거진 의혹', 'Campaign scandal'], law_passed: ['"{t}" 가결', '“{t}” passed'], law_failed: ['"{t}" 부결', '“{t}” failed'],
        law_vetoed: ['"{t}" 거부권 행사', '“{t}” vetoed'], elec: ['총선', 'Election'], crisis: ['경제 위기', 'Economic crisis'], coup: ['정변', 'Coup'], body: ['{t}. 정치권은 파장을 주시하고 있다.', '{t}. Political circles are watching the fallout.'], n_econ: ['경제', 'Economy'],
        n_appr: ['국정 지지율', 'Approval'], n_party: ['정당 지지율', 'Party support'], n_vote: ['선거운동', 'Campaign'], n_press: ['언론', 'Press'], n_civil: ['시민사회', 'Civil society'], n_local: ['지방정부', 'Local gov.'], n_court: ['사법', 'Courts'], n_army: ['군부', 'Military'],
        n_people: ['정치인', 'Politicians'], n_inner: ['당내 정치', 'Party unity'], n_pact: ['연정', 'Coalition'], n_law: ['입법', 'Legislation'], u_anger: ['거리의 분노', 'Street anger'], u_heads: ['단체장 지지율', 'Local leaders'],
        u_govHeads: ['여당 단체장 지지율', 'Ruling-party local leaders'], u_oppHeads: ['야당 단체장 지지율', 'Opposition local leaders'], u_prob: ['정당 지지율', 'Party support'], u_appr: ['국정 지지율', 'Approval'], u_cohesion: ['결속도', 'Unity'], u_trust: ['연정 신뢰도', 'Coalition trust'],
        u_trustP: ['신뢰도', 'Trust'], u_favor: ['호감도', 'Favour'], u_fame: ['인지도', 'Fame'], u_mood: ['소비 심리', 'Confidence'], u_loyal: ['군 충성도', 'Military loyalty'], u_indep: ['사법부 독립성', 'Judicial independence'], u_appeal: ['후보 매력', 'Candidate appeal'],
        u_start: ['시위가 시작됨', 'A protest began'], u_story: ['기사로 나감', 'Made the news'], u_broken: ['약속 {n}개가 깨짐', '{n} promises broken'], u_ended: ['시위 {n}건이 끝남', '{n} protests ended'],
        t_pain: ['실업과 물가가 견디기 어려울수록 거리의 분노가 커집니다.', 'Joblessness and rising prices feed anger in the streets.'], t_jobs: ['경기가 좋으면 단체장의 인기가 오르고, 나쁘면 떨어집니다.', 'Good times lift local leaders. Bad times sink them.'],
        t_purse: ['선거운동 중에는 경제 성적이 여당 표로 돌아옵니다.', 'During a campaign, the economy counts for or against the ruling party.'], t_heads: ['여당 단체장이 인기 있으면 정부 평가도 올라갑니다.', 'Popular ruling-party local leaders help the government.'],
        t_coat: ['정부 인기가 여당 단체장에게 옮겨 갑니다.', 'Government approval rubs off on ruling-party local leaders.'], t_slump: ['지지율이 석 달 새 크게 움직이면 당 안의 결속이 달라집니다.', 'A big swing in support over three months changes party unity.'],
        t_rift: ['이끄는 정당이 안에서 흔들리면 연정 상대가 불안해합니다.', 'Partners worry when the leading party is divided.'], t_org: ['조직이 튼튼한 정당일수록 선거운동의 힘이 셉니다.', 'Well-organised parties campaign better.'],
        t_charm: ['당대표의 호감과 신뢰가 정당 지지율을 끌고 갑니다.', 'A leader’s favour and trust pull party support along.'], t_head: ['국정을 이끄는 사람의 신뢰도가 정부 평가에 배어듭니다.', 'Trust in the head of government shapes approval.'],
        t_mirror: ['정부 평가가 국정을 이끄는 사람의 호감도를 바꿉니다.', 'Approval changes how people see the head of government.'], t_judge: ['법원이 독립을 잃으면 투자와 소비 심리가 식습니다.', 'When courts lose independence, confidence cools.'],
        t_unrest: ['거리의 긴장이 오래가면 군의 충성이 흔들립니다.', 'Long unrest shakes military loyalty.'], t_camp: ['정당과 가까운 단체가 그 정당의 표를 모읍니다.', 'Allied groups gather votes for their party.'],
        t_shaky: ['연정이 깨질 듯하면 경제가 눈치를 봅니다.', 'A shaky coalition makes the economy nervous.'], t_bread: ['살기 어려워지면 파업과 집회가 저절로 일어날 수 있습니다.', 'Hard times can set off strikes and rallies.'],
        t_fed: ['국정 지지율이 28% 아래면 퇴진 요구가 터질 수 있습니다.', 'Below 28% approval, calls to resign can break out.'], t_caseTrust: ['여당 정치인의 의혹은 연정 상대의 신뢰를 깎습니다.', 'Allegations in the ruling party cost partners’ trust.'],
        t_caseInner: ['소속 정치인의 의혹이 당 안을 갈라놓습니다.', 'Allegations divide the politician’s own party.'], t_caseVote: ['의혹에 휘말린 후보는 매력을 잃습니다.', 'A candidate under suspicion loses appeal.'],
        t_casePress: ['큰 의혹과 재판은 기사로 나갑니다.', 'Serious allegations and trials make the news.'], t_caseFed: ['국정을 이끄는 사람이 유죄를 받으면 퇴진 시위가 일어납니다.', 'A conviction at the top brings people out to demand resignation.'],
        t_gone: ['장관이 물러나면 정부 평가가 흔들립니다.', 'A minister leaving dents approval.'], t_clashPact: ['강경 진압은 연정 상대를 멀어지게 합니다.', 'Harsh policing pushes partners away.'],
        t_clashMan: ['충돌의 책임은 치안을 맡은 장관이나 국정을 이끄는 사람에게 돌아갑니다.', 'Clashes are blamed on the interior minister or the head of government.'], t_clashHeads: ['진압이 거셀수록 야당 단체장에게 힘이 실립니다.', 'Crackdowns strengthen opposition local leaders.'],
        t_clashPress: ['큰 충돌은 기사로 나갑니다.', 'Major clashes make the news.'], t_streetWin: ['시위가 이기면 함께한 정당이 덕을 봅니다.', 'When a protest wins, the party beside it gains.'],
        t_voidPact: ['위헌으로 사라진 법은 연정의 어긴 약속이 됩니다.', 'A struck-down law becomes a broken coalition promise.'], t_voidVote: ['위헌으로 사라진 법은 못 지킨 공약이 됩니다.', 'A struck-down law becomes a broken pledge.'],
        t_voidCivil: ['반대하던 법이 위헌이 되면 시위가 끝납니다.', 'Protests end when the law they oppose is struck down.'], t_impEcon: ['대통령이나 총리의 탄핵안이 가결되면 경제가 얼어붙습니다.', 'Impeaching a president or prime minister chills the economy.'],
        t_impPress: ['탄핵안 가결은 기사로 나갑니다.', 'A passed impeachment makes the news.'], t_impInner: ['파면된 사람의 정당은 안에서 흔들립니다.', 'Removal from office shakes that person’s party.'], t_impPact: ['이끌던 사람이 파면되면 연정이 흔들립니다.', 'Removal at the top shakes the coalition.'],
        t_townParty: ['지방선거에서 이긴 정당이 기세를 탑니다.', 'Local wins build momentum.'], t_townInner: ['단체장을 잃은 정당은 책임을 두고 다툽니다.', 'Parties that lose local leaders turn on each other.'],
        t_townPact: ['여당이 지방선거에서 지면 연정 상대가 거리를 둡니다.', 'Partners step back when the ruling party loses local elections.'], t_townDebt: ['지방이 빚더미에 앉으면 정부도 욕을 먹습니다.', 'Local debt crises hurt the government too.'],
        t_seize: ['지방의회 해산과 자치 정지는 연정 상대의 반발을 부릅니다.', 'Partners object when local self-rule is suspended.'], t_seizeCourt: ['자치를 멈추면 법치에 대한 믿음이 깎입니다.', 'Suspending self-rule wears down the rule of law.'],
        t_wordMan: ['연정의 약속은 이끄는 정당 대표의 신뢰가 됩니다.', 'Coalition promises become the leader’s credibility.'], t_wordParty: ['약속을 어기면 이끄는 정당의 지지율이 떨어집니다.', 'Broken promises cost the leading party support.'],
        t_fallEcon: ['연정이 무너지면 소비 심리가 꺾입니다.', 'A coalition collapse hurts confidence.'], t_fallInner: ['연정이 무너지면 이끌던 정당 안에서 책임을 묻습니다.', 'After a collapse, the leading party looks for someone to blame.'],
        t_fallPress: ['연정 붕괴는 기사로 나갑니다.', 'A coalition collapse makes the news.'], t_slip: ['선거운동 중의 실언과 스캔들이 그 사람에게 남습니다.', 'Campaign gaffes and scandals stick to the person.'],
        t_vowMan: ['공약을 지켰는지가 당대표의 신뢰를 바꿉니다.', 'Keeping or breaking pledges changes trust in the leader.'], t_vowCivil: ['여당이 공약을 어기면 거리의 분노가 커집니다.', 'Broken government pledges anger the streets.'],
        t_vowPact: ['이끄는 정당이 공약을 어기면 연정 상대도 믿지 않습니다.', 'Partners lose faith when the leading party breaks its pledges.'], t_lost: ['과반인 여당이 표결에서 지면 당 안이 시끄러워집니다.', 'Losing a vote with a majority unsettles the ruling party.'],
        t_veto: ['거부권 행사는 연정에 금을 냅니다.', 'A veto cracks the coalition.'], t_pollInner: ['총선 결과가 당의 결속을 바꿉니다.', 'Election results change party unity.'], t_pollMan: ['총선 성적이 당대표의 평판이 됩니다.', 'Election results make or break leaders.'],
        t_pollPact: ['여당이 총선에서 지면 연정 상대가 떠날 준비를 합니다.', 'Partners prepare to leave a ruling party that loses.'], t_shockCivil: ['경제 위기는 시위에 기름을 붓습니다.', 'An economic crisis fuels protest.'],
        t_shockMan: ['경제 위기의 책임은 경제 장관에게 돌아갑니다.', 'The economy minister is blamed for a crisis.'], t_shockPact: ['경제 위기가 연정을 시험합니다.', 'An economic crisis tests the coalition.'], t_coupEcon: ['정변이 일어나면 경제가 얼어붙습니다.', 'A coup freezes the economy.'],
        t_coupCourt: ['정변은 법원의 독립을 무너뜨립니다.', 'A coup breaks judicial independence.'], t_coupCivil: ['정변에 맞서 거리의 분노가 치솟습니다.', 'People rise up in anger against a coup.'], t_named: ['기사 제목에 나온 사람은 이름이 알려집니다.', 'People named in headlines become better known.'],
    });
})();
