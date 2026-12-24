// ===== 달력 — 날짜 계산은 모두 여기서 =====
// 실제 달력(윤년 포함)이 기본이고, 세이브마다 직접 만든 달력을 쓸 수 있다 (날짜 · 회기 설정 › 달력 — js/calendar-panel.js):
//   달 수와 달마다의 이름 · 날 수, 윤년, 하루의 시간, 한 시간의 분, 한 주의 날 수.
// 날짜 하나는 { y, m, d } 또는 숫자 key(연 × 10000 + 월 × 100 + 일)로 다룬다 — 그래서 달 수 · 날 수는 99까지.
// 날 번호(day)는 1970년 1월 1일이 0. 화면(DOM)에 기대지 않아 Node 시험에서도 그대로 쓴다.
(function (root) {
    'use strict';
    const DAY_MS = 86400000, MAX = { months: 99, days: 99, hours: 100, minutes: 100, week: 99, every: 9999 };
    const int = (v, d, a, b) => { const n = Math.round(Number(v)); return v !== '' && v != null && Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
    const REAL_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let cfg = null, before = [0], len = 365; // cfg가 null이면 실제 달력

    // 저장된 설정을 읽을 수 있는 모양으로. 실제 달력이면 null
    function normalize(src) {
        if (!src || typeof src !== 'object' || !Array.isArray(src.months) || !src.months.length) return null;
        const months = src.months.slice(0, MAX.months).map(x => ({ name: String((x && x.name) || '').trim().slice(0, 20), days: int(x && x.days, 30, 1, MAX.days) }));
        const L = src.leap, every = L ? int(L.every, 0, 0, MAX.every) : 0, at = L ? int(L.month, 1, 1, months.length) : 1;
        const add = every ? Math.min(MAX.days - months[at - 1].days, int(L.days, 1, 1, MAX.days)) : 0;
        return { months, leap: add > 0 ? { every, month: at, days: add } : null, hours: int(src.hours, 24, 1, MAX.hours), minutes: int(src.minutes, 60, 1, MAX.minutes), week: int(src.week, 7, 1, MAX.week) };
    }
    function set(src) {
        cfg = normalize(src);
        before = [0]; if (cfg) cfg.months.forEach((x, i) => { before[i + 1] = before[i] + x.days; });
        len = cfg ? before[cfg.months.length] : 365;
    }
    const get = () => (cfg ? JSON.parse(JSON.stringify(cfg)) : null);

    const utc = (y, m, d) => { const t = new Date(0); t.setUTCFullYear(y, m - 1, d); return t; }; // 0 ~ 99년도 그대로
    const months = () => (cfg ? cfg.months.length : 12);
    const longest = () => (cfg ? Math.max(...cfg.months.map((x, i) => x.days + (cfg.leap && cfg.leap.month === i + 1 ? cfg.leap.days : 0))) : 31); // 가장 긴 달
    const isLeap = y => (cfg ? !!cfg.leap && y % cfg.leap.every === 0 : (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
    // 그 달의 마지막 날. 연도를 모르면(비어 있으면) 윤년일 수 있다고 본다
    function dim(y, m) {
        m = Math.min(months(), Math.max(1, m));
        const maybe = y == null || y === '' || Number.isNaN(Number(y)) || isLeap(Number(y));
        if (!cfg) return m === 2 && maybe ? 29 : REAL_DAYS[m - 1];
        return cfg.months[m - 1].days + (cfg.leap && cfg.leap.month === m && maybe ? cfg.leap.days : 0);
    }
    const leapsBefore = y => (cfg.leap ? Math.floor((y - 1) / cfg.leap.every) + 1 : 0); // 0년부터 y년 앞까지 (음수 연도도)
    const yearStart = y => y * len + leapsBefore(y) * (cfg.leap ? cfg.leap.days : 0);
    // 없는 날(2월 31일)을 넣으면 그만큼 넘어간 날로 센다 — 예전 세이브의 날짜도 읽을 수 있게
    function toDay(y, m, d) {
        if (!cfg) return Math.round(utc(y, m, d).getTime() / DAY_MS);
        const n = months(), i = m - 1, yy = y + Math.floor(i / n), mm = ((i % n) + n) % n;
        return yearStart(yy) - yearStart(1970) + before[mm] + (cfg.leap && isLeap(yy) && mm + 1 > cfg.leap.month ? cfg.leap.days : 0) + d - 1;
    }
    function parts(day) {
        if (!cfg) { const t = new Date(day * DAY_MS); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
        const abs = day + yearStart(1970);
        let y = Math.floor(abs / (len + (cfg.leap ? cfg.leap.days / cfg.leap.every : 0)));
        while (yearStart(y) > abs) y--;
        while (yearStart(y + 1) <= abs) y++;
        let rest = abs - yearStart(y), m = 1;
        while (m < months() && rest >= dim(y, m)) rest -= dim(y, m++);
        return { y, m, d: rest + 1 };
    }
    const keyOf = p => p.y * 10000 + p.m * 100 + p.d;
    const split = key => ({ y: Math.floor(key / 10000), m: Math.floor(key / 100) % 100, d: key % 100 });
    const valid = (y, m, d) => [y, m, d].every(Number.isInteger) && m >= 1 && m <= months() && d >= 1 && d <= dim(y, m);
    const validKey = key => { const p = split(key); return valid(p.y, p.m, p.d); };
    const clamp = p => { const m = Math.min(months(), Math.max(1, p.m || 1)); return { y: p.y, m, d: Math.min(dim(p.y, m), Math.max(1, p.d || 1)) }; };
    const dayOfKey = key => { const p = split(key); return toDay(p.y, p.m, p.d); };
    const keyOfDay = day => keyOf(parts(day));
    const addDays = (key, n) => keyOfDay(dayOfKey(key) + n);
    // 달 단위 — 도착한 달에 그 날이 없으면 마지막 날 (1월 31일 + 한 달 = 2월 28일)
    const monthIndex = (y, m) => y * months() + m - 1;
    const ofMonthIndex = i => ({ y: Math.floor(i / months()), m: ((i % months()) + months()) % months() + 1 });
    function addMonths(key, n) { const p = split(key), q = ofMonthIndex(monthIndex(p.y, p.m) + n); return keyOf(clamp({ ...q, d: p.d })); }
    const yearLength = () => (cfg ? len + (cfg.leap ? cfg.leap.days / cfg.leap.every : 0) : 365.28);
    const monthLength = () => (cfg ? yearLength() / months() : 30.44); // 날 수를 달 수로 바꿀 때의 평균
    const quarterOf = m => Math.floor((m - 1) * 4 / months()); // 0 ~ 3

    // 달 이름을 지었으면 그 이름을 넣은 날짜 글자, 아니면 '' (부르는 쪽이 원래 글자를 쓴다)
    const monthName = m => (cfg && cfg.months[m - 1] && cfg.months[m - 1].name) || '';
    function named(y, m, d, era) { const month = monthName(Number(m)); return month ? root.i18n('sim.calendar.named', { era: era ? era + ' ' : '', y, month, d }) : ''; }
    // 날짜 글자에 든 달 이름을 숫자로 (js/preview/annals.js처럼 글자에서 날짜를 읽는 곳)
    function numeric(text) {
        let s = String(text || '');
        if (cfg) cfg.months.map((x, i) => [x.name, i + 1]).filter(x => x[0]).sort((a, b) => b[0].length - a[0].length).some(([n, i]) => { if (!s.includes(n)) return false; s = s.replace(n, ` ${i} `); return true; });
        return s;
    }

    const api = { MAX, normalize, set, get, get custom() { return !!cfg; }, get hours() { return cfg ? cfg.hours : 24; }, get minutes() { return cfg ? cfg.minutes : 60; }, get week() { return cfg ? cfg.week : 7; },
        months, dim, longest, isLeap, toDay, parts, keyOf, split, valid, validKey, clamp, dayOfKey, keyOfDay, addDays, addMonths, monthIndex, ofMonthIndex, yearLength, monthLength, quarterOf, monthName, named, numeric };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HemiCalendar = api;
})(typeof window === 'undefined' ? globalThis : window);
