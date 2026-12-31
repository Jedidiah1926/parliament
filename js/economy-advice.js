// ===== 경제 길잡이 (v1.7.8) =====
// 숫자를 "지금 어떤지 → 왜 그런지 → 뭘 하면 되는지"로 옮긴다. 계산만 하고 화면은 js/economy.js(개요)가 그린다.
//   verdict(c)      한 줄 진단 — 가장 나쁜 지표 하나를 골라 말한다
//   why(k, c)       지표가 그렇게 된 까닭 — 요인마다 몇 %p (step()이 남긴 분해를 지난 1년으로 모은다)
//   actions(c)      지금 할 일 — 금리 · 지출 · 세율을 한 칸씩 바꿔 1년 뒤를 미리 돌려 보고, 가장 나아지는 것부터 최대 셋
//   direction(...)  정책 방향(성장 · 일자리 · 물가 …)을 예산안 초안으로
// c = { E, project(mutate, n), items, taxes, statusOf, locked(path), year(1년이 몇 턴인지), safeInfl } — 모두 js/economy.js가 넘긴다
(function () {
    'use strict';

    const sq = x => (x > 0 ? x * x : 0), sum = a => a.reduce((x, y) => x + y, 0), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => Math.round(v * 100) / 100;

    // 지표마다 벌점 — 이만큼 아프다. 할 일은 1년 뒤 벌점 합이 가장 많이 줄어드는 것
    const PAIN = {
        growth: (n, c) => 1.3 * sq(1.4 - n.growth) + 0.5 * sq(n.growth - 6 - c.safeInfl),
        infl: (n, c) => 0.9 * sq(n.infl - 4 - c.safeInfl) + 0.9 * sq(0.8 - n.infl) + 0.05 * sq(n.infl - 2),
        unemp: n => 0.6 * sq(n.unemp - 5.8),
        balance: n => 0.45 * sq(-n.balance - 2.5) + 0.012 * sq((n.debt - 75) / 2),
        mood: n => 0.02 * sq(50 - n.mood),
    };
    const KEYS = Object.keys(PAIN);
    const pains = (n, c) => Object.fromEntries(KEYS.map(k => [k, PAIN[k](n, c)]));
    // 한 칸 바꿀 때 눈에 띄는 변화의 크기 — 효과를 고를 때의 잣대
    const NOTABLE = { growth: 0.3, infl: 0.3, unemp: 0.2, balance: 0.4, mood: 1 };
    const GOOD = { growth: 1, infl: -1, unemp: -1, balance: 1, mood: 1 };

    const effectsOf = (a, b) => KEYS.map(k => ({ k, d: b[k] - a[k], from: a[k], to: b[k] })).filter(e => Math.abs(e.d) >= (e.k === 'mood' ? 0.3 : 0.05))
        .map(e => ({ ...e, good: Math.sign(e.d) === GOOD[e.k], w: Math.abs(e.d) / NOTABLE[e.k] })).sort((x, y) => y.w - x.w);

    // 바꿀 것 하나 — 예측용 복사본에도, 실제 상태(또는 예산안 초안)에도 같은 방법으로
    function applyChange(S, ch) {
        if (ch.type === 'rate') { S.nat.rate = ch.to; }
        else if (ch.type === 'print') S.nat.print = ch.to;
        else if (ch.type === 'spend') S.spend[ch.id] = ch.to;
        else if (ch.type === 'tax') S.taxes[ch.id] = ch.to;
    }

    function actions(c, max = 3) {
        const { E, items, taxes } = c, base = c.project(null, c.year).nat, p0 = pains(base, c), total = sum(Object.values(p0)), cands = [];
        const add = (group, ch) => cands.push({ group, ch });
        if (!E.settings.indep && !c.locked('nat.rate')) [-2, -1, -0.5, 0.5, 1, 2].forEach(d => { const to = r2(clamp(E.nat.rate + d, 0, 40)); if (to !== E.nat.rate) add('rate', { type: 'rate', from: E.nat.rate, to }); });
        if (!c.locked('nat.print') && E.nat.print > 2.5) add('rate', { type: 'print', from: E.nat.print, to: 1.5 }); // 돈을 너무 찍고 있으면 그것부터
        if (!c.fiscalBusy) {
            items.filter(d => d.s0 >= 0.4 && !c.locked('spend.' + d.id)).forEach(d => { const v = E.spend[d.id] ?? d.s0; [-0.5, 0.5].forEach(x => { const to = r2(clamp(v + x, 0, d.max)); if (Math.abs(to - v) >= 0.3) add('spend', { type: 'spend', id: d.id, name: d.name, from: v, to }); }); });
            taxes.filter(t => t.base >= 0.1 && t.L > 40 && !c.locked('taxes.' + t.id)).forEach(t => { const v = E.taxes[t.id] ?? t.rate0; [-2, 2].forEach(x => { const to = r2(clamp(v + x, 0, t.max)); if (to !== v) add('tax', { type: 'tax', id: t.id, name: t.name, from: v, to }); }); });
        }
        cands.forEach(x => {
            const n = c.project(S => applyChange(S, x.ch), c.year).nat, p = pains(n, c);
            x.gain = total - sum(Object.values(p)); x.effects = effectsOf(base, n);
            if (c.muddle) x.gain += c.muddle(`${x.ch.type}:${x.ch.id || ''}:${x.ch.to}`) * Math.max(0.8, total * 0.5); // 서투른 장관은 엉뚱한 것도 좋다고 한다 (js/minister-report.js)
            x.aim = KEYS.map(k => [k, p0[k] - p[k]]).sort((a, b) => b[1] - a[1])[0][0]; // 가장 많이 덜어 주는 아픔
        });
        const best = new Map(), need = Math.max(0.1, total * 0.05);
        cands.filter(x => x.gain > need).sort((a, b) => b.gain - a.gain).forEach(x => { if (!best.has(x.group)) best.set(x.group, x); else if (c.twice === x.group && !best.has(x.group + 2) && best.get(x.group).ch.id !== x.ch.id) best.set(x.group + 2, x); });
        return [...best.values()].sort((a, b) => b.gain - a.gain).slice(0, max);
    }

    // 정책 방향 — 지출(GDP 대비 %p) · 세율(%p) 바꿈. 세기 0.5 약하게 · 1 보통 · 2 강하게
    const DIRECTIONS = {
        growth: { spend: { infra: 0.6, science: 0.3, education: 0.3, admin: -0.3 }, taxes: { corp: -2 } },
        jobs: { spend: { infra: 0.7, agri: 0.1, admin: 0.2 }, taxes: { income: -1 } },
        prices: { spend: { infra: -0.4, admin: -0.4, army: -0.2, science: -0.1 }, taxes: { income: 1, vat: -1 } },
        welfare: { spend: { welfare: 0.9, health: 0.5 }, taxes: { income: 2, property: 0.2 } },
        security: { spend: { army: 0.5, navy: 0.4, police: 0.2 }, taxes: { income: 1 } },
        debt: { scale: -0.05, spend: {}, taxes: { income: 1, vat: 1, corp: 1 } },
    };
    function direction(id, k, c) {
        const D = DIRECTIONS[id]; if (!D) return null;
        const spend = { ...c.E.spend }, taxes = { ...c.E.taxes };
        c.items.forEach(d => { const v = spend[d.id] ?? d.s0, x = (D.spend[d.id] || 0) * k + (D.scale ? v * D.scale * k : 0); if (x && !c.locked('spend.' + d.id)) spend[d.id] = r2(clamp(v + x, 0, d.max)); });
        c.taxes.forEach(t => { const v = taxes[t.id] ?? t.rate0, x = (D.taxes[t.id] || 0) * k; if (x && !c.locked('taxes.' + t.id)) taxes[t.id] = r2(clamp(v + x, 0, t.max)); });
        return { spend, taxes, temps: [] };
    }
    const compare = (c, mutate) => effectsOf(c.project(null, c.year).nat, c.project(mutate, c.year).nat);

    // ---- 진단 ---- 상태가 가장 나쁜 지표 → 같으면 앞의 것부터
    const RANK = { good: 0, warning: 1, serious: 2, critical: 3 };
    function rows(c) {
        const N = c.E.nat, st = (k, v) => c.statusOf(k, v);
        const worst = (a, b) => (RANK[a] >= RANK[b] ? a : b);
        const bal = N.balance < -9 ? 'serious' : N.balance < -5 ? 'warning' : 'good';
        return [
            { k: 'growth', v: N.growth, st: st('growth', N.growth), side: N.growth > 6 ? 'hi' : N.growth < 0 ? 'neg' : 'lo' },
            { k: 'infl', v: N.infl, st: st('infl', N.infl), side: N.infl < 0 ? 'lo' : 'hi' },
            { k: 'unemp', v: N.unemp, st: st('unemp', N.unemp), side: 'hi' },
            { k: 'balance', v: N.balance, st: worst(bal, st('debt', N.debt)), side: RANK[st('debt', N.debt)] >= RANK[bal] && st('debt', N.debt) !== 'good' ? 'debt' : 'lo' },
            { k: 'mood', v: N.mood, st: st('mood', N.mood), side: 'lo' },
        ];
    }
    function verdict(c) {
        const R = rows(c), bad = R.slice().sort((a, b) => RANK[b.st] - RANK[a.st])[0], conf = c.statusOf('conf', c.E.nat.conf);
        if (RANK[conf] > RANK[bad.st]) return { tone: conf, k: 'conf', side: 'lo', count: R.filter(x => x.st !== 'good').length + 1 };
        return { tone: bad.st, k: bad.st === 'good' ? 'ok' : bad.k, side: bad.st === 'good' ? '' : bad.side, count: R.filter(x => x.st !== 'good').length };
    }

    // ---- 왜 ---- 지난 1년의 기록을 모은다. { parts: [{ id, v }], unit, from, to }
    function why(k, c) {
        const H = c.E.hist, last = H[H.length - 1]; if (!last || !last.dec) return null;
        const t = i => (Number.isFinite(H[i].yr) ? H[i].yr : 0); let i0 = H.length - 1; while (i0 > 0 && H[i0 - 1].dec && t(H.length - 1) - t(i0 - 1) < 1 - 1e-6) i0--;
        const span = H.slice(i0), ago = H[Math.max(0, i0 - 1)], avg = (g, f) => sum(span.map(h => (h.dec[g] ? Number(h.dec[g][f]) || 0 : 0))) / span.length, tot = (g, f) => avg(g, f) * span.length;
        const tidy = list => list.map(([id, v]) => ({ id, v: r2(v) })).filter(x => Math.abs(x.v) >= 0.05).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 5);
        if (k === 'growth') return { parts: tidy([['pot', avg('g', 'pot')], ['fiscal', avg('g', 'fiscal')], ['tax', avg('g', 'tax')], ['rate', avg('g', 'monetary')], ['money', avg('g', 'money')], ['fx', avg('g', 'fx')], ['cycle', avg('g', 'cycle')], ['luck', avg('g', 'noise')], ['event', avg('g', 'event')]]), unit: '%p' };
        if (k === 'infl') { const p = last.dec.p; return { parts: tidy([['expect', p.exp], ['heat', p.gap], ['print', p.money], ['import', p.imp], ['cost', p.cost || 0], ['mix', p.mix || 0], ['policy', p.other]]), unit: '%p' }; }
        if (k === 'unemp') return last.dec.u ? { parts: tidy([['business', tot('u', 'cyc')], ['settle', tot('u', 'pull')]]), unit: '%p', delta: true } : null;
        if (k === 'mood') { const m = last.dec.m; return m ? { parts: tidy([['m_unemp', m.unemp], ['m_infl', m.infl], ['m_growth', m.growth], ['m_spend', m.spend], ['m_tax', m.tax], ['event', m.other]]), unit: '' } : null; }
        if (k === 'balance' && ago && ago.bud && last.bud) {
            const s = o => sum(Object.values(o || {})), a = ago.bud, b = last.bud;
            return { parts: tidy([['b_rev', s(b.rev) - s(a.rev)], ['b_spend', s(a.spend) - s(b.spend)], ['b_interest', (a.mand.interest || 0) - (b.mand.interest || 0)], ['b_pension', (a.mand.pension || 0) - (b.mand.pension || 0)], ['b_unemp', (a.mand.unemp || 0) - (b.mand.unemp || 0)]]), unit: '%p', delta: true };
        }
        return null;
    }

    window.HemiEcoAdvice = { actions, applyChange, direction, compare, rows, verdict, why, pains, DIRECTIONS: Object.keys(DIRECTIONS), GOOD };
})();
