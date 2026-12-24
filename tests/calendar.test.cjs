require('./fixtures/i18n-node.cjs');
const { test } = require('node:test'), assert = require('node:assert/strict');
const C = require('../js/calendar.js');
const real = () => C.set(null);
test('실제 달력은 자바스크립트 날짜와 하루도 어긋나지 않는다', () => {
    real();
    for (let day = -800000; day < 200000; day += 37) { const t = new Date(day * 864e5), p = C.parts(day); assert.deepEqual(p, { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }); assert.equal(C.toDay(p.y, p.m, p.d), day); assert.ok(C.valid(p.y, p.m, p.d)); }
    for (const [y, m, d] of [[2025, 2, 29], [2026, 13, 1], [2026, 2, 31], [2026, 4, 31], [1900, 2, 29], [2026, 0, 1], [2026, 1, 0]]) assert.equal(C.valid(y, m, d), false);
    assert.equal(C.dim(2024, 2), 29); assert.equal(C.dim('', 2), 29); assert.equal(C.dim(2025, 2), 28);
    assert.equal(C.addMonths(20250131, 1), 20250228); assert.equal(C.addMonths(20251231, 2), 20260228); assert.equal(C.addMonths(20250115, -1), 20241215); assert.equal(C.addDays(20251231, 1), 20260101);
    assert.deepEqual(C.clamp({ y: 2025, m: 13, d: 31 }), { y: 2025, m: 12, d: 31 });
});
test('직접 만든 달력 — 하루씩 넘겨도, 번호로 건너뛰어도 같은 날', () => {
    for (const cfg of [
        { months: [{ name: '서리달', days: 40 }, { days: 1 }, { days: 99 }], leap: { every: 5, month: 2, days: 3 }, hours: 10, minutes: 100, week: 9 },
        { months: Array(13).fill({ days: 28 }) }, { months: [{ days: 7 }] }, { months: Array(99).fill({ days: 3 }), leap: { every: 1, month: 99, days: 1 } }]) {
        C.set(cfg);
        let p = { y: -7, m: 1, d: 1 }, day = C.toDay(-7, 1, 1);
        for (let i = 0; i < 4000; i++) { assert.deepEqual(C.parts(day), p); assert.equal(C.toDay(p.y, p.m, p.d), day); day++; p = p.d < C.dim(p.y, p.m) ? { ...p, d: p.d + 1 } : p.m < C.months() ? { y: p.y, m: p.m + 1, d: 1 } : { y: p.y + 1, m: 1, d: 1 }; }
        assert.equal(C.keyOfDay(0), 19700101);
    }
    real();
});
test('설정 다듬기 — 범위를 벗어난 값 · 이상한 값', () => {
    assert.equal(C.normalize(null), null); assert.equal(C.normalize({ months: [] }), null); assert.equal(C.normalize({ months: 'x' }), null);
    const n = C.normalize({ months: Array(300).fill({ days: 500, name: '가'.repeat(50) }), leap: { every: 4, month: 400, days: 5 }, hours: 0, minutes: 'x', week: -3 });
    assert.equal(n.months.length, 99); assert.equal(n.months[0].days, 99); assert.equal(n.months[0].name.length, 20); assert.equal(n.leap, null); assert.deepEqual([n.hours, n.minutes, n.week], [1, 60, 1]);
    assert.deepEqual(C.normalize({ months: [{ days: 97 }], leap: { every: 4, month: 1, days: 9 } }).leap, { every: 4, month: 1, days: 2 });
});
test('달 이름이 든 날짜 글자', () => {
    C.set({ months: [{ name: '서리달', days: 30 }, { name: '서리', days: 30 }, { days: 30 }] });
    assert.equal(C.named(12, 1, 5, '용력'), '용력 12년 서리달 5일'); assert.equal(C.named(12, 3, 5), ''); assert.deepEqual(C.numeric('12년 서리달 5일').match(/\d+/g), ['12', '1', '5']);
    real();
});
