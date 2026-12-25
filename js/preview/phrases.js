// ===== 조건 · 효과를 문장으로 (1.7.9 미리보기 · 새 메이커) =====
// 시나리오 · 챌린지의 조건과 효과(JSON)를 "[여당] 의석이 전체의 [50]% [미만]" 같은 문장으로 읽고 다시 JSON으로 적는다. 파일 형식은 그대로다.
//   문장은 lang/preview.js의 pv.ph.c_이름 · e_이름 — {칸} 자리에 고르는 칸이 들어간다. 칸 종류(t): party · of · econ · num · text · date · var · flag · event · decision · focus · status · color
//   한 문장으로 옮길 수 없는 것(묶음 · 만약 · 무작위 · 확장)은 read()가 null을 준다 — 화면은 "직접 쓴 것"으로 그대로 둔다.
/* global i18n */
(function () {
    'use strict';
    const T = (k, v) => i18n('pv.ph.' + k, v), R = () => window.HemiFeatureRules, OPS = ['gte', 'lte', 'gt', 'lt', 'eq', 'ne'], isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    const ECON = ['growth', 'infl', 'unemp', 'rate', 'debt', 'balance', 'mood'], SEATS = ['cabinet', 'president', 'pm', 'chair'];
    const party = { t: 'party', def: 'ruling' }, of = { t: 'of', def: 'cabinet' }, indicator = { t: 'econ', def: 'growth' };
    // { id, key, g: 묶음, f: 칸, one: 값이 칸 하나, cmp: 견주는 기본값, amount: 더하는 자리('add' · 'value') 또는 { set }, fixed: 늘 붙는 값, not: 아님, n: 기본 수 }
    const COND = [
        { id: 'date_after', key: 'date_after', g: 'when', one: 'date', f: { date: { t: 'date', def: '' } } }, { id: 'date_before', key: 'date_before', g: 'when', one: 'date', f: { date: { t: 'date', def: '' } } }, { id: 'chance', key: 'chance', g: 'when', one: 'pct', f: { pct: { t: 'num', def: 30, min: 0, max: 100 } } },
        { id: 'ruling_share', key: 'ruling_seats', g: 'seats', fixed: { share: true }, cmp: 50, f: {} }, { id: 'ruling_seats', key: 'ruling_seats', g: 'seats', cmp: 150, f: {} }, { id: 'party_share', key: 'party_seats', g: 'seats', fixed: { share: true }, cmp: 30, f: { party } }, { id: 'party_seats', key: 'party_seats', g: 'seats', cmp: 100, f: { party } },
        { id: 'ruling', key: 'ruling', g: 'seats', one: 'party', f: { party: { t: 'party', def: 'largest' } } }, { id: 'not_ruling', key: 'ruling', not: true, g: 'seats', one: 'party', f: { party: { t: 'party', def: 'largest' } } }, { id: 'party_status', key: 'party_status', g: 'seats', f: { party, is: { t: 'status', def: 'dissolved' } } },
        { id: 'approval', key: 'approval', g: 'people', cmp: 40, op: 'lt', f: { of } }, { id: 'party_support', key: 'party_support', g: 'people', cmp: 30, f: { party } }, { id: 'economy', key: 'economy', g: 'people', cmp: 2, f: { indicator } },
        { id: 'var', key: 'var', g: 'story', cmp: 50, f: { name: { t: 'var', def: '' } } }, { id: 'event_fired', key: 'event_fired', g: 'story', one: 'event', f: { event: { t: 'event', def: '' } } }, { id: 'decision_taken', key: 'decision_taken', g: 'story', one: 'decision', f: { decision: { t: 'decision', def: '' } } },
        { id: 'focus_done', key: 'flag', g: 'story', one: 'focus', only: 'campaign', f: { focus: { t: 'focus', def: '' } }, pre: 'focus_' }, { id: 'flag', key: 'flag', g: 'story', one: 'flag', f: { flag: { t: 'flag', def: '' } } }, { id: 'not_flag', key: 'not_flag', g: 'story', one: 'flag', f: { flag: { t: 'flag', def: '' } } },
    ];
    const EFF = [
        { id: 'approval', key: 'approval', g: 'people', amount: 'add', n: 5, f: { of } }, { id: 'support', key: 'support', g: 'people', amount: 'add', n: 3, f: { party } }, { id: 'economy', key: 'economy', g: 'people', amount: 'add', n: 1, f: { indicator } },
        { id: 'support_set', key: 'support', g: 'people', amount: { set: 1 }, n: 20, f: { party } }, { id: 'approval_set', key: 'approval', g: 'people', amount: { set: 1 }, n: 50, f: { of } },
        { id: 'add_var', key: 'add_var', g: 'story', amount: 'value', n: 10, f: { name: { t: 'var', def: '' } } }, { id: 'set_var', key: 'set_var', g: 'story', amount: { value: 1 }, n: 0, f: { name: { t: 'var', def: '' } } }, { id: 'set_flag', key: 'set_flag', g: 'story', one: 'flag', f: { flag: { t: 'flag', def: '' } } }, { id: 'clear_flag', key: 'clear_flag', g: 'story', one: 'flag', f: { flag: { t: 'flag', def: '' } } }, { id: 'fire_event', key: 'fire_event', g: 'story', one: 'event', f: { event: { t: 'event', def: '' } } },
        { id: 'toast', key: 'toast', g: 'show', one: 'text', f: { text: { t: 'text', def: '' } } }, { id: 'message', key: 'message', g: 'show', f: { title: { t: 'text', def: '' }, text: { t: 'text', def: '', wide: true } } }, { id: 'article', key: 'article', g: 'show', f: { title: { t: 'text', def: '' }, body: { t: 'text', def: '', wide: true } } },
        { id: 'party_status', key: 'party_status', g: 'party', f: { party, to: { t: 'status', def: 'dissolved' } } }, { id: 'rename_party', key: 'rename_party', g: 'party', f: { party, name: { t: 'text', def: '' } } }, { id: 'party_color', key: 'party_color', g: 'party', f: { party, color: { t: 'color', def: '#3b82f6' } } }, { id: 'nation_name', key: 'nation_name', g: 'party', one: 'text', f: { text: { t: 'text', def: '' } } },
    ];
    // 기능별 조건 · 효과(js/feature-rules.js)는 표에서 문장을 만든다
    const feature = (key, kind) => { const d = R() && (kind === 'cond' ? R().COND : R().EFF); if (!d || !has(d, key)) return null; const x = d[key], num = kind === 'eff' && x.fields.find(f => f.t === 'num' && f.k === 'value'); return { id: 'fr:' + key, key, feature: x, cmp: kind === 'cond' ? x.cmp : null, amount: num ? { value: 1 } : null, n: num ? num.def : 0, num, f: Object.fromEntries(x.fields.filter(f => f !== num).map(f => [f.k, { t: f.t === 'sel' ? 'sel' : f.t, def: f.def, opts: f.opts, label: f.label }])) }; };
    const table = kind => (kind === 'cond' ? COND : EFF), byId = (id, kind) => (/^fr:/.test(id) ? feature(id.slice(3), kind) : table(kind).find(d => d.id === id) || null);

    // JSON 하나 → { def, v } 또는 null
    function match(d, x) {
        const v = {}; if (d.one) { const f = d.f[d.one]; if (f.t === 'num' ? !Number.isFinite(Number(x)) || typeof x === 'object' : typeof x !== 'string' && typeof x !== 'number') return null; if (d.pre) { if (!String(x).startsWith(d.pre)) return null; v[d.one] = String(x).slice(d.pre.length); } else v[d.one] = f.t === 'num' ? Number(x) : String(x); return v; }
        if (!isObj(x)) return null; const keys = Object.keys(x), fixed = d.fixed || {}, am = d.amount ? (typeof d.amount === 'string' ? d.amount : Object.keys(d.amount)[0]) : null, ops = keys.filter(k => OPS.includes(k)), cmp = d.cmp != null;
        if (keys.some(k => !has(d.f, k) && !has(fixed, k) && !(cmp && OPS.includes(k)) && k !== am) || Object.entries(fixed).some(([k, y]) => x[k] !== y) || (cmp && (ops.length !== 1 || !Number.isFinite(Number(x[ops[0]])))) || (am && !Number.isFinite(Number(x[am])))) return null;
        for (const k of Object.keys(d.f)) { const y = x[k]; if (y != null && typeof y === 'object') return null; v[k] = y == null ? d.f[k].def : y; }
        if (cmp) { v.op = ops[0]; v.n = Number(x[ops[0]]); } if (am) { const n = Number(x[am]); if (typeof d.amount === 'string') { v.n = Math.abs(n); v.dir = n < 0 ? 'down' : 'up'; } else v.n = n; } return v;
    }
    function read(rule, kind) {
        if (!isObj(rule)) return null; const ks = Object.keys(rule); if (ks.length !== 1) return null; let key = ks[0], x = rule[key], not = false; if (kind === 'cond' && key === 'not' && isObj(x) && Object.keys(x).length === 1) { not = true; key = Object.keys(x)[0]; x = x[key]; }
        for (const d of table(kind)) if (d.key === key && !!d.not === not) { const v = match(d, x); if (v) return { def: d, v }; } if (not) return null; const d = feature(key, kind), v = d && match(d, x); return v ? { def: d, v } : null;
    }
    function write(d, v) {
        let x; if (d.one) x = d.pre ? d.pre + v[d.one] : d.f[d.one].t === 'num' ? Number(v[d.one]) || 0 : v[d.one]; else {
            x = {}; Object.entries(d.f).forEach(([k, f]) => { const y = v[k] == null ? f.def : v[k]; if (y !== '' || !d.feature) x[k] = y; }); Object.assign(x, d.fixed || {}); if (d.cmp != null) x[v.op || 'gte'] = Number(v.n) || 0;
            if (d.amount) { const n = Number(v.n) || 0; if (typeof d.amount === 'string') x[d.amount] = v.dir === 'down' ? -Math.abs(n) : Math.abs(n); else x[Object.keys(d.amount)[0]] = n; }
        } const r = { [d.key]: x }; return d.not ? { not: r } : r;
    }
    const fresh = (id, kind, first = {}) => { const d = byId(id, kind), v = {}; Object.entries(d.f).forEach(([k, f]) => { v[k] = f.def === '' && first[f.t] ? first[f.t] : f.def; }); if (d.cmp != null) { v.n = d.cmp; v.op = d.op || 'gte'; } if (d.amount) { v.n = d.n; v.dir = 'up'; } return write(d, v); };
    // 문장 틀 — ['글자', { k: 칸 이름 }, …]
    function parts(d, kind) { const t = d.feature ? T(kind === 'cond' ? 'frCond' : d.amount ? 'frEffN' : 'frEff', { name: d.feature.name + (d.feature.ver ? ` (${d.feature.ver})` : ''), fields: Object.keys(d.f).map(k => `[${k}]`).join(' '), label: d.num ? d.num.label : '' }) : T((kind === 'cond' ? 'c_' : 'e_') + d.id); return t.split(/(\[\w+\])/).filter(x => x !== '').map(x => (/^\[\w+\]$/.test(x) ? { k: x.slice(1, -1) } : x)); }
    const name = (d, kind) => (d.feature ? d.feature.name + (d.feature.ver ? ` (${d.feature.ver})` : '') : T((kind === 'cond' ? 'cn_' : 'en_') + d.id));
    // 고르기 목록 — [묶음 이름, [[id, 이름], …]]. 기능별 묶음은 전체 모드에서
    function menu(kind, full, work) { const g = kind === 'cond' ? ['when', 'seats', 'people', 'story'] : ['people', 'story', 'show', 'party'], out = g.map(k => [T('g_' + k), table(kind).filter(d => d.g === k && (!d.only || d.only === work)).map(d => [d.id, name(d, kind)])]); if (full && R()) R().groups(kind).forEach(([t, l]) => out.push([t, l.map(([k, n]) => ['fr:' + k, n])])); return out; }
    // 칸 종류마다 고를 것 — ctx: { parties, vars, flags, events, decisions, focus }
    const labels = { of: SEATS.map(k => [k, () => T('of_' + k)]), econ: ECON.map(k => [k, () => T('ec_' + k)]), status: ['active', 'banned', 'dissolved'].map(k => [k, () => T('st_' + k)]), op: OPS.map(k => [k, () => T('op_' + k)]), dir: ['up', 'down'].map(k => [k, () => T('dir_' + k)]) };
    function options(f, ctx) {
        if (f.t === 'sel') return f.opts; if (labels[f.t]) return labels[f.t].map(([k, t]) => [k, t()]); if (f.t === 'party') return [['ruling', T('p_ruling')], ['largest', T('p_largest')], ['opposition', T('p_opposition')], ...(ctx.parties || []).map(p => [p, p])];
        if (f.t === 'var') return (ctx.vars || []).map(x => [x, x]); if (f.t === 'flag') return (ctx.flags || []).map(x => [x, x]); if (f.t === 'event' || f.t === 'decision' || f.t === 'focus') return (ctx[f.t + 's'] || []).map(x => [x.id, x.title || x.id]); return null;
    }
    const fieldOf = (d, k) => (k === 'n' ? { t: 'num' } : k === 'op' || k === 'dir' ? { t: k } : d.f[k]);
    // 사람이 읽는 한 줄
    function say(rule, kind, ctx) {
        const r = read(rule, kind); if (!r) { const k = isObj(rule) ? Object.keys(rule)[0] : ''; if (kind === 'cond' && (k === 'any' || k === 'all') && Array.isArray(rule[k])) return T('group', { list: rule[k].map(x => say(x, kind, ctx)).join(T(k === 'any' ? 'or' : 'and')) }); if (k === 'not') return T('notX', { x: say(rule.not, kind, ctx) }); return T('raw', { k: k || '?' }); }
        return parts(r.def, kind).map(p => { if (typeof p === 'string') return p; const f = fieldOf(r.def, p.k), y = r.v[p.k], o = options(f, ctx || {}), hit = o && o.find(x => x[0] === String(y)); return hit ? hit[1] : y === '' || y == null ? '…' : String(y); }).join('').replace(/\s+/g, ' ').trim();
    }
    // 조건 칸 하나(빈 값 · 하나 · 배열 · all · any) ↔ 목록
    function rows(v, kind) { if (v == null || (isObj(v) && !Object.keys(v).length)) return { items: [], join: 'all' }; if (Array.isArray(v)) return { items: v, join: 'all' }; if (kind === 'cond' && Object.keys(v).length === 1 && (Array.isArray(v.all) || Array.isArray(v.any))) return { items: v.all || v.any, join: v.any ? 'any' : 'all' }; if (kind === 'cond' && Object.keys(v).length > 1) return { items: Object.entries(v).map(([k, x]) => ({ [k]: x })), join: 'all' }; return { items: [v], join: 'all' }; }
    const pack = (items, join, kind) => (kind !== 'cond' ? items : !items.length ? null : items.length === 1 ? items[0] : { [join]: items });
    const sayAll = (v, kind, ctx) => { const r = rows(v, kind); return r.items.map(x => say(x, kind, ctx)).join(kind === 'cond' ? T(r.join === 'any' ? 'or' : 'and') : ' · '); };

    // 챌린지 메이커의 칸(kind · p)으로도 읽히게 — 옛 화면에서 열어도 그대로 고칠 수 있다
    function toKind(c) {
        const r = read(c, 'cond'), op = r && r.v.op, raw = { kind: 'custom', p: { json: JSON.stringify(c || {}, null, 1) } }; if (!r || op === 'ne') return raw; const v = r.v, n = { n: v.n, op };
        const m = { ruling: () => ({ party: v.party }), not_ruling: () => ({ party: v.party }), party_share: () => ({ party: v.party, share: true, ...n }), party_seats: () => ({ party: v.party, ...n }), party_support: () => ({ party: v.party, ...n }), ruling_share: () => ({ share: true, ...n }), approval: () => ({ of: v.of, ...n }), economy: () => ({ indicator: v.indicator, ...n }), date_after: () => ({ date: v.date }), party_status: () => ({ party: v.party, is: v.is }), flag: () => ({ flag: v.flag }), var: () => ({ name: v.name, ...n }) }[r.def.id];
        if (m) return { kind: { party_share: 'party_seats', ruling_share: 'ruling_seats' }[r.def.id] || r.def.id, p: m() }; if (r.def.feature) { const { op: _o, n: _n, ...rest } = v; return { kind: 'pv:' + r.def.key, p: { ...rest, ...n } }; } return raw;
    }
    window.HemiPhrases = { COND, EFF, OPS, read, write, fresh, parts, name, menu, options, fieldOf, say, sayAll, rows, pack, toKind, byId, T };
})();
