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
})();
