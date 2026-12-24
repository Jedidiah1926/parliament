// ===== 경제권 ↔ 국가 경제 (v1.7.2 업데이트 4) — 세계 › 경제권 아래의 지역 자료 · 정책 · 투자 · 물류 =====
// js/world-map.js 다음에 읽는다. 경제권 목록 · 구역 배정은 js/world-map.js(economicRegions 칸)가, 여기 것은 zoneEconomy 칸이 맡는다 (쓰지 않으면 칸을 만들지 않음).
//   - 지역 자료: 우리나라 구역은 같은 키 · 같은 이름의 지역구 경제(js/economy.js dist)를 그대로 읽고, 나머지는 직접 적거나 어림해 채운다 (어림값은 표시)
//   - 정책 · 투자 · 물류: 경제권마다. 효과와 비용은 우리나라 구역의 몫만큼만 국가 경제에 들어간다 (의회 표결 없이 바로)
//   - js/economy.js의 턴 계산이 effects()를 읽고, 한 턴이 끝나면 afterTurn(dt)를 부른다. 아무것도 정하지 않으면 효과는 정확히 0
/* global districtNames, noteStateTouched, showKbdToast, switchMainTab, switchSubTab, i18n */
(function () {
    'use strict';
    const W = window.HemiWorldMap, Eco = () => window.HemiEconomy, $ = id => document.getElementById(id);
    const edit = $('weEdit'); if (!W || !edit) return;
    const L = (k, v) => i18n('sim.ez.' + k, v);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const T = (k, v) => esc(L(k, v));
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, sum = a => a.reduce((x, y) => x + y, 0);
    const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    const num = (v, d, a, b) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? clamp(n, a, b) : d; };
    // g: 산업(농 · 제 · 서)마다 성장 %p/년 · p: 물가 %p · m: 민심 · c: 비용(그 경제권 생산의 %/년)
    const POLICY = {
        none: { g: [0, 0, 0], p: 0, m: 0, c: 0 },
        free: { g: [-0.2, 0.5, 0.4], p: -0.15, m: 0, c: 0.1 },
        common: { g: [-0.1, 0.35, 0.5], p: -0.2, m: 0, c: 0.15 },
        industry: { g: [0, 0.8, 0.1], p: 0.05, m: 0, c: 0.3 },
        agri: { g: [1.2, 0, 0], p: 0.15, m: 0.5, c: 0.2 },
        sez: { g: [0, 0.5, 0.7], p: 0, m: -0.8, c: 0.2 },
        develop: { g: [0.4, 0.4, 0.4], p: 0, m: 1, c: 0.4 },
    };
    const TARGETS = ['logistics', 'industry', 'living'], MODES = { road: 4, rail: 6, sea: 5, air: 3 }, ROUTE_COST = 0.03;
    const fresh = () => ({ version: 1, data: Object.create(null), zones: Object.create(null), routes: [] });
    let Z = fresh(), rev = 0, openKey = '', query = '', cache = null, frame = 0;

    // ---- 저장 ----
    function clean(v) {
        v = obj(v); const out = fresh();
        Object.entries(obj(v.data)).forEach(([k, d]) => {
            d = obj(d); const ind = Array.isArray(d.ind) && d.ind.length === 3 ? d.ind.map(x => num(x, 0, 0, 1)) : null, t = ind ? sum(ind) : 0;
            out.data[k] = { pop: num(d.pop, null, 0, 1e11), gdp: num(d.gdp, null, 0, 1e15), ind: t > 0 ? ind.map(x => x / t) : null, infra: num(d.infra, 50, 0, 100), link: typeof d.link === 'string' ? d.link : '', est: !!d.est };
        });
        Object.entries(obj(v.zones)).forEach(([id, z]) => { z = obj(z); out.zones[id] = { policy: Object.hasOwn(POLICY, z.policy) ? z.policy : 'none', invest: num(z.invest, 0, 0, 5), target: TARGETS.includes(z.target) ? z.target : 'logistics' }; });
        out.routes = (Array.isArray(v.routes) ? v.routes : []).filter(r => r && typeof r.a === 'string' && typeof r.b === 'string' && r.a !== r.b).slice(0, 100)
            .map((r, i) => ({ id: String(r.id || 'r' + i), a: r.a, b: r.b, mode: Object.hasOwn(MODES, r.mode) ? r.mode : 'road', lv: Math.round(num(r.lv, 1, 1, 3)), open: r.open !== false }));
        return out;
    }
    const zones = () => W.economic.zones, zoneById = id => zones().find(z => z.id === id) || null, zoneName = z => (z ? z.name || z.abbr || z.id : '?');
    const zoneSet = id => Z.zones[id] || { policy: 'none', invest: 0, target: 'logistics' };
    const own = id => Z.zones[id] || (Z.zones[id] = { policy: 'none', invest: 0, target: 'logistics' });
    const blank = () => ({ pop: null, gdp: null, ind: null, infra: 50, link: '', est: false });
    const rowOf = k => Z.data[k] || (Z.data[k] = blank());
    const used = () => Object.keys(Z.data).length || Object.keys(Z.zones).length || Z.routes.length;
    const origGet = window.getAppState;
    window.getAppState = function () { const st = origGet.apply(this, arguments); if (st && typeof st === 'object' && used()) st.zoneEconomy = JSON.parse(JSON.stringify(Z)); return st; };
    const origSet = window.setAppState;
    window.setAppState = function (st) { const r = origSet.apply(this, arguments); const was = used(); Z = clean(st && st.zoneEconomy); rev++; cache = null; openKey = ''; render(); if (was || used()) { try { Eco().refresh(); } catch (e) { /* 경제 준비 전 */ } } return r; };
    function touched() {
        rev++; cache = null;
        try { Eco().recompute(); } catch (e) { /* 경제 준비 전 */ }
        if (typeof noteStateTouched === 'function') noteStateTouched();
        try { if (window.saveActiveSoon) window.saveActiveSoon(); } catch (e) { /* 자동저장이 맡는다 */ }
        W.zoneStats(); render();
    }

    // ---- 구역 자료 ----
    const ready = () => !!(Eco() && Eco().ready);
    const shapes = () => W.state?.preset?.district?.svgMap?.shapes || [];
    const regionName = k => W.state?.preset?.district?.names?.house?.[k] || k;
    const selfId = () => String((window.HemiHistory?.ranking?.rows || []).find(r => r.self)?.id ?? '');
    const norm = s => String(s || '').toLowerCase().replace(/[\s·._-]+/g, '');
    const distName = k => (typeof districtNames !== 'undefined' && districtNames?.house?.[k]) || k;
    // 구역 → { key, zone, own, dist(이어진 지역구), pop, gdp, ind, infra, est } — 자료가 없으면 gdp가 null
    function build() {
        const S = W.state, regions = W.economic.regions, me = selfId(), out = { rows: [], by: new Map(), zone: new Map() };
        if (!S) return out;
        const keys = ready() ? Eco().districts().filter(k => k !== '__nation') : [], dist = ready() ? Eco().state.dist : {}, set = new Set(keys), names = new Map(keys.map(k => [norm(distName(k)), k])), taken = new Set();
        const list = shapes().map(sh => { const key = sh.key, mine = !!me && String(S.owners[key] ?? '') === me; return { key, own: mine, zone: Object.hasOwn(regions, key) ? regions[key] : '', d: Z.data[key] || null, dist: '' }; });
        const claim = (r, k) => { if (k && set.has(k) && !taken.has(k)) { r.dist = k; taken.add(k); } };
        list.forEach(r => { if (r.own && r.d?.link && r.d.link !== '-') claim(r, r.d.link); }); // 직접 고른 연결이 먼저
        list.forEach(r => { if (r.own && !r.dist && !r.d?.link) claim(r, set.has(r.key) ? r.key : names.get(norm(regionName(r.key)))); });
        list.forEach(r => {
            const e = r.dist ? dist[r.dist] : null, d = r.d;
            Object.assign(r, e ? { pop: e.pop, gdp: e.gdp, ind: e.ind, est: false } : { pop: d?.pop ?? null, gdp: d?.gdp ?? null, ind: d?.ind || null, est: !!d?.est }, { infra: d?.infra ?? 50 });
            out.rows.push(r); out.by.set(r.key, r);
            if (r.zone) { if (!out.zone.has(r.zone)) out.zone.set(r.zone, []); out.zone.get(r.zone).push(r); }
        });
        return out;
    }
    const IND0 = [0.05, 0.35, 0.6];

    // ---- 효과 ----
    // 돌려주는 값은 모두 연간: by(지역구마다 성장 %p) · all(지역구와 잇지 않은 구역의 몫 — 전국에 고르게) · nat(전국 합) · infl · mood · cost(GDP의 %)
    function compute() {
        const B = build(), fx = { by: {}, mood: {}, all: 0, moodAll: 0, nat: 0, infl: 0, cost: 0, zone: {}, region: {}, B };
        const G = ready() ? Eco().state.nat.gdp : 0;
        if (!(G > 0)) return fx;
        // 직접 적은 생산이 나라 전체보다 커도 몫의 합은 100%까지만
        const mineAll = B.rows.filter(r => r.own && r.gdp > 0), scale = Math.max(1, sum(mineAll.map(r => r.gdp)) / G);
        const hasOwn = id => (B.zone.get(id) || []).some(r => r.own && r.gdp > 0);
        const routes = Z.routes.filter(r => zoneById(r.a) && zoneById(r.b));
        zones().forEach(z => {
            const rows = B.zone.get(z.id) || [], cfg = zoneSet(z.id), pol = POLICY[cfg.policy], mine = rows.filter(r => r.own && r.gdp > 0);
            const infra = rows.length ? sum(rows.map(r => r.infra)) / rows.length : 50;
            const bonus = clamp(sum(routes.filter(r => r.a === z.id || r.b === z.id).map(r => (r.open ? r.lv * MODES[r.mode] : -3 * r.lv))), -30, 30);
            const logi = clamp(infra + bonus, 0, 100), share = sum(mine.map(r => r.gdp)) / G / scale, lk = (logi - 50) / 50;
            const depth = share > 0 ? Math.sqrt(cfg.invest / Math.max(share, 0.01)) : 0; // 작은 지역에 몰아 쓸수록 덜 늘어난다
            const invG = Math.min(1.5, 0.4 * depth) * (cfg.target === 'industry' ? 1 : 0.3), mood = share > 0 ? pol.m + (cfg.target === 'living' ? Math.min(4, 1.5 * depth) : 0) : 0;
            const out = fx.zone[z.id] = { infra, bonus, logi, share, growth: 0, infl: share * (pol.p - 0.3 * lk), mood, cost: share * pol.c + (share > 0 ? cfg.invest : 0), infraUp: cfg.target === 'logistics' ? Math.min(12, 4 * depth) : 0 };
            rows.forEach(r => { const ind = r.ind || IND0; fx.region[r.key] = sum(ind.map((v, i) => v * pol.g[i])) + (r.own ? invG : 0) + 0.4 * lk * (0.5 + ind[1]); });
            mine.forEach(r => {
                const g = fx.region[r.key], w = r.gdp / G / scale;
                out.growth += g * w;
                if (r.dist) { fx.by[r.dist] = g; fx.mood[r.dist] = mood; } else { fx.all += g * w; fx.moodAll += mood * w; }
            });
            fx.nat += out.growth; fx.infl += out.infl; fx.cost += out.cost;
        });
        routes.forEach(r => { if (hasOwn(r.a) || hasOwn(r.b)) fx.cost += ROUTE_COST * r.lv; });
        return fx;
    }
    // 예측은 같은 턴을 수백 번 계산한다 — 자료가 바뀌거나 턴이 지나기 전에는 다시 세지 않는다
    function effects() {
        const e = ready() ? Eco().state : null, k = `${rev}|${e ? e.turn + '|' + e.nat.gdp + '|' + Eco().districts().length : ''}`;
        if (!cache || cache.k !== k) cache = { k, v: compute() };
        return cache.v;
    }
    const active = () => !!(used() && W.state && zones().length);
    function afterTurn(dt) {
        if (!active()) return;
        const fx = effects(), nat = Eco().state.nat.growthQ || 0;
        fx.B.rows.forEach(r => {
            const z = r.zone && fx.zone[r.zone], up = z && r.own ? z.infraUp : 0;
            if (up && !Z.data[r.key]) rowOf(r.key);
            const d = Z.data[r.key]; if (!d) return;
            if (r.own) d.infra = r2(clamp(d.infra + (up - (d.infra - 50) * 0.04) * dt, 0, 100)); // 손대지 않으면 천천히 보통(50)으로
            if (!r.dist && d.gdp > 0) d.gdp = r2(d.gdp * Math.exp((r.own ? nat - fx.nat + (fx.region[r.key] || 0) : 2 + (fx.region[r.key] || 0)) * dt / 100));
        });
        rev++; cache = null; render();
    }

    // ---- 화면 ----
    const box = document.createElement('div'); box.id = 'ezPanel'; edit.insertAdjacentElement('afterend', box);
    const lock = () => { try { return window.HemiCampaign?.lockReason?.('economicRegions') || ''; } catch (e) { return ''; } }; // 지역 자료만 잠근다 — 정책 · 투자 · 물류는 플레이
    const amount = v => (v == null ? L('noData') : Eco().amount(v)), sg = (v, u) => `${v > 0 ? '+' : ''}${r2(v)}${u || ''}`;
    const opt = (v, l, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(l)}</option>`;
    function indBar(ind) { return `<div class="ez-ind" role="img" aria-label="${T('indText', { a: Math.round(ind[0] * 100), m: Math.round(ind[1] * 100), s: Math.round(ind[2] * 100) })}">${ind.map((v, i) => `<i class="ez-i${i}" style="width:${v * 100}%"></i>`).join('')}</div><div class="wm-dim">${T('indText', { a: Math.round(ind[0] * 100), m: Math.round(ind[1] * 100), s: Math.round(ind[2] * 100) })}</div>`; }
    function regionBody(r, lk) {
        const dis = lk ? 'disabled' : '', ro = r.dist || lk ? 'disabled' : '', ind = r.ind || IND0, keys = Eco().districts().filter(k => k !== '__nation'), link = r.d?.link || '';
        return `<div class="ez-grid"><label>${T('pop')}<input type="number" min="0" value="${r.pop == null ? '' : Math.round(r.pop)}" data-d="pop" ${ro}></label><label>${T('gdp')} (${esc(Eco().unit())})<input type="number" min="0" step="any" value="${r.gdp == null ? '' : r1(r.gdp)}" data-d="gdp" ${ro}></label>
            ${['agri', 'manu', 'serv'].map((k, i) => `<label>${T(k)} %<input type="number" min="0" max="100" value="${Math.round(ind[i] * 100)}" data-i="${i}" ${ro}></label>`).join('')}<label>${T('infra')} (0–100)<input type="number" min="0" max="100" value="${Math.round(r.infra)}" data-d="infra" ${dis}></label></div>
            ${r.own && keys.length ? `<label class="ez-line">${T('link')}<select data-link ${dis}>${opt('', L('linkAuto'), link)}${opt('-', L('linkNone'), link)}${keys.map(k => opt(k, distName(k), link)).join('')}</select></label>` : ''}<p class="wm-dim">${r.dist ? T('linked', { name: distName(r.dist) }) : r.own ? T('unlinked') : T('foreign')}</p>`;
    }
    function html(z) {
        const fx = effects(), F = fx.zone[z.id], rows = fx.B.zone.get(z.id) || [], cfg = zoneSet(z.id), have = rows.filter(r => r.gdp > 0), lk = lock();
        const gdp = sum(have.map(r => r.gdp)), pops = rows.filter(r => r.pop > 0), pop = sum(pops.map(r => r.pop)), mineN = rows.filter(r => r.own).length;
        const ind = gdp ? [0, 1, 2].map(i => sum(have.map(r => (r.ind || IND0)[i] * r.gdp)) / gdp) : null, q = query.trim().toLowerCase(), hit = rows.filter(r => !q || regionName(r.key).toLowerCase().includes(q) || r.key.toLowerCase().includes(q));
        const routes = Z.routes.filter(r => r.a === z.id || r.b === z.id), others = zones().filter(o => o.id !== z.id), can = F && F.share > 0;
        return `<div class="we-edit ez-box"><h4>${T('hData')}</h4>
            <div class="ez-kpi"><div><span>${T('pop')}</span><b>${pops.length ? Math.round(pop).toLocaleString() : T('noData')}</b></div><div><span>${T('gdp')}</span><b>${gdp ? esc(amount(gdp)) : T('noData')}</b></div><div><span>${T('share')}</span><b>${can ? r1(F.share * 100) + '%' : '—'}</b></div><div><span>${T('logi')}</span><b>${F ? Math.round(F.logi) : 50}</b></div></div>
            ${ind ? indBar(ind) : ''}<p class="wm-dim">${T('cover', { n: have.length, total: rows.length })}${have.some(r => r.est) ? ' ' + T('hasEst') : ''}</p>
            ${rows.some(r => r.own && !(r.gdp > 0)) && !lk ? `<button type="button" class="wm-btn" data-ez="fill">${T('fill')}</button>` : ''}
            ${rows.length ? `${rows.length > 8 ? `<input type="search" class="ez-q" placeholder="${T('find')}" aria-label="${T('find')}" value="${esc(query)}">` : ''}<div class="ez-list">${hit.slice(0, 60).map(r => `<details data-k="${esc(r.key)}" ${r.key === openKey ? 'open' : ''}><summary><span>${esc(regionName(r.key))}</span><b>${r.gdp > 0 ? esc(amount(r.gdp)) : T('noData')}${r.est ? ` <small>${T('est')}</small>` : ''}</b></summary><div class="ez-body">${r.key === openKey ? regionBody(r, lk) : ''}</div></details>`).join('')}</div>${hit.length > 60 ? `<p class="wm-dim">${T('more', { n: hit.length - 60 })}</p>` : ''}` : `<p class="wm-dim">${T('noRegion')}</p>`}
            <h4>${T('hPolicy')}</h4>${can ? '' : `<p class="wm-dim">${mineN ? T('needData') : T('needOwn')}</p>`}
            <label class="ez-line">${T('policy')}<select data-z="policy" ${can ? '' : 'disabled'}>${Object.keys(POLICY).map(k => opt(k, L('p_' + k), cfg.policy)).join('')}</select></label><p class="wm-dim">${T('pd_' + cfg.policy)}</p>
            <div class="wm-row"><label class="ez-line">${T('invest')}<input type="number" min="0" max="5" step="0.1" value="${cfg.invest}" data-z="invest" ${can ? '' : 'disabled'}></label><label class="ez-line">${T('target')}<select data-z="target" ${can ? '' : 'disabled'}>${TARGETS.map(k => opt(k, L('t_' + k), cfg.target)).join('')}</select></label></div>
            <h4>${T('hRoutes')}</h4>${routes.map(r => `<div class="wm-row ez-route" data-r="${esc(r.id)}"><span class="ez-to">↔ ${esc(zoneName(zoneById(r.a === z.id ? r.b : r.a)))}</span><select data-rf="mode" aria-label="${T('mode')}">${Object.keys(MODES).map(m => opt(m, L('m_' + m), r.mode)).join('')}</select><select data-rf="lv" aria-label="${T('level')}">${[1, 2, 3].map(n => opt(String(n), L('lv', { n }), String(r.lv))).join('')}</select><label class="we-check"><input type="checkbox" data-rf="open" ${r.open ? 'checked' : ''}>${T('open')}</label><button data-ic type="button" class="wm-btn" data-ez="delRoute" aria-label="${T('delRoute')}">✕</button></div>`).join('')}
            ${others.length ? `<div class="wm-row"><select id="ezTo" aria-label="${T('routeTo')}">${others.map(o => opt(o.id, zoneName(o), '')).join('')}</select><button type="button" class="wm-btn" data-ez="addRoute">${T('addRoute')}</button></div>` : `<p class="wm-dim">${T('needTwo')}</p>`}<p class="wm-dim">${T('routeHint')}</p>
            <h4>${T('hNat')}</h4>${can ? `<div class="ez-kpi"><div><span>${T('growth')}</span><b>${sg(F.growth, '%p')}</b></div><div><span>${T('infl')}</span><b>${sg(F.infl, '%p')}</b></div><div><span>${T('mood')}</span><b>${sg(F.mood)}</b></div><div><span>${T('cost')}</span><b>${r2(F.cost)}%</b></div></div>` : ''}
            <p class="wm-dim">${T('natAll', { g: sg(fx.nat), i: sg(fx.infl), c: r2(fx.cost) })}</p><button type="button" class="wm-btn" data-ez="eco">${T('goEco')}</button></div>`;
    }
    let drawing = false;
    function draw() {
        frame = 0; if (!box.getClientRects().length && !$('contentEconblocs')?.classList.contains('active')) return;
        const z = zoneById(edit.dataset.zone || ''); drawing = true;
        try {
            if (!z || !W.state) { box.innerHTML = ''; return; }
            if (!ready()) { box.innerHTML = `<div class="we-edit ez-box"><h4>${T('hData')}</h4><p class="wm-dim">${T('startText')}</p><button type="button" class="wm-btn" data-ez="start">${T('start')}</button></div>`; return; }
            const a = document.activeElement, sel = box.contains(a) ? ['data-d', 'data-i', 'data-z', 'data-rf'].filter(n => a.hasAttribute(n)).map(n => `[${n}="${a.getAttribute(n)}"]`)[0] || (a.matches('.ez-q') ? '.ez-q' : '') : '', row = sel && a.closest('[data-r],[data-k]'), top = box.querySelector('.ez-list')?.scrollTop || 0;
            box.innerHTML = html(z);
            const list = box.querySelector('.ez-list'); if (list) list.scrollTop = top;
            if (sel) { const scope = row ? box.querySelector(row.dataset.r ? `[data-r="${CSS.escape(row.dataset.r)}"]` : `[data-k="${CSS.escape(row.dataset.k)}"]`) : box, n = scope?.querySelector(sel); if (n) { n.focus({ preventScroll: true }); if (sel === '.ez-q') n.setSelectionRange(n.value.length, n.value.length); } }
        } finally { drawing = false; }
    }
    function render() { if (!frame) frame = requestAnimationFrame(draw); }
    const curZone = () => edit.dataset.zone || '';
    // 우리나라의 빈 구역 — 이어진 지역구가 있으면 그 평균, 없으면 나라 전체를 우리 구역 수로 나눈 값 (어림으로 표시)
    function fillEmpty(id) {
        const B = effects().B, mine = B.rows.filter(r => r.own), known = mine.filter(r => r.gdp > 0), E = Eco().state, n = mine.length || 1, avg = f => sum(known.map(f)) / known.length;
        const totalPop = sum(Eco().districts().map(k => (k === '__nation' ? 0 : E.dist[k]?.pop || 0)));
        const base = known.length ? { gdp: avg(r => r.gdp), pop: avg(r => r.pop || 0) } : { gdp: E.nat.gdp / n, pop: totalPop / n };
        (B.zone.get(id) || []).filter(r => r.own && !(r.gdp > 0)).forEach(r => { const d = rowOf(r.key); d.gdp = r1(base.gdp); if (!(d.pop > 0) && base.pop > 1) d.pop = Math.round(base.pop); if (!d.ind) d.ind = IND0.slice(); d.est = true; });
        touched();
    }
    box.addEventListener('click', e => {
        const b = e.target.closest('[data-ez]'), id = curZone(); if (!b) return;
        const a = b.dataset.ez;
        if (a === 'start') { Eco().ensureInit(); W.zoneStats(); render(); }
        else if (a === 'fill') { if (!lock()) fillEmpty(id); }
        else if (a === 'eco') { switchMainTab('economy'); switchSubTab('economy', 'fiscal'); }
        else if (a === 'delRoute') { const r = b.closest('[data-r]').dataset.r; Z.routes = Z.routes.filter(x => x.id !== r); touched(); }
        else if (a === 'addRoute') { const to = $('ezTo').value; if (!to) return; if (Z.routes.length >= 100) return; Z.routes.push({ id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), a: id, b: to, mode: 'road', lv: 1, open: true }); touched(); }
    });
    box.addEventListener('toggle', e => {
        const d = e.target; if (drawing || !d.matches?.('details[data-k]')) return;
        if (d.open && openKey !== d.dataset.k) { openKey = d.dataset.k; render(); } else if (!d.open && openKey === d.dataset.k) openKey = '';
    }, true);
    box.addEventListener('input', e => { if (e.target.matches('.ez-q')) { query = e.target.value; render(); } });
    box.addEventListener('change', e => {
        const t = e.target, id = curZone(); if (drawing) return;
        if (t.dataset.z) { const z = own(id), k = t.dataset.z; z[k] = k === 'invest' ? r2(num(t.value, 0, 0, 5)) : t.value; touched(); return; }
        if (t.dataset.rf) { const r = Z.routes.find(x => x.id === t.closest('[data-r]').dataset.r); if (!r) return; const k = t.dataset.rf; r[k] = k === 'open' ? t.checked : k === 'lv' ? +t.value : t.value; touched(); return; }
        const row = t.closest('[data-k]'); if (!row || lock()) return;
        const key = row.dataset.k, d = rowOf(key);
        if (t.matches('[data-link]')) d.link = t.value;
        else if (t.dataset.d) { const k = t.dataset.d; d[k] = k === 'infra' ? num(t.value, 50, 0, 100) : num(t.value, null, 0, 1e15); if (k !== 'infra') d.est = false; }
        else if (t.dataset.i) { // 하나를 고치면 나머지 둘이 비율대로 맞춘다
            const i = +t.dataset.i, v = num(t.value, 0, 0, 100) / 100, was = (d.ind || IND0).slice(), rest = sum(was) - was[i];
            d.ind = was.map((x, j) => (j === i ? v : rest > 0 ? x / rest * (1 - v) : (1 - v) / 2)); d.est = false;
        }
        touched();
    });

    // 경제권 ID를 바꾸거나 지웠을 때 (js/world-map.js)
    function renameZone(from, to) { if (Z.zones[from]) { Z.zones[to] = Z.zones[from]; delete Z.zones[from]; } Z.routes.forEach(r => { if (r.a === from) r.a = to; if (r.b === from) r.b = to; }); rev++; }
    function removeZone(id) { delete Z.zones[id]; Z.routes = Z.routes.filter(r => r.a !== id && r.b !== id); touched(); }
    // 경제 › 지역에 보여 줄 한 줄
    function summary() { if (!active()) return ''; const fx = effects(), n = Object.values(fx.zone).filter(z => z.share > 0).length; return n ? L('summary', { n, g: sg(fx.nat), i: sg(fx.infl), c: r2(fx.cost) }) : ''; }
    const dataCount = id => { const rows = effects().B.zone.get(id) || []; return [rows.filter(r => r.gdp > 0).length, rows.length]; };
    window.HemiEconZones = { get state() { return Z; }, active, effects, afterTurn, renameZone, removeZone, summary, dataCount, changed() { rev++; render(); }, render };
    const css = document.createElement('style');
    css.textContent = `.ez-box h4 { margin: 14px 0 6px; } .ez-box h4:first-child { margin-top: 0; } .ez-kpi { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 6px; margin: 6px 0; } .ez-kpi > div { border: 1px solid var(--tno-border); padding: 5px 8px; min-width: 0; } .ez-kpi span { display: block; font-size: .7rem; color: #8a94a3; } .ez-kpi b { font-weight: normal; overflow-wrap: anywhere; }
        .ez-ind { display: flex; height: 8px; margin: 8px 0 3px; overflow: hidden; } .ez-ind i { display: block; } .ez-i0 { background: #5b986d; } .ez-i1 { background: #bf8052; } .ez-i2 { background: #437fa2; }
        .ez-list { max-height: 320px; overflow: auto; scrollbar-gutter: stable; margin: 8px 0; } .ez-list summary { display: flex; justify-content: space-between; gap: 10px; padding: 6px 2px; cursor: pointer; font-size: .82rem; border-bottom: 1px solid var(--tno-border); } .ez-list summary b { font-weight: normal; } .ez-list summary span::before { content: '▸ '; opacity: .6; } .ez-list details[open] > summary span::before { content: '▾ '; } .ez-list small { color: #d9a441; } .ez-body { padding: 6px 2px; }
        .ez-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 6px; } .ez-grid label, .ez-line { font-size: .74rem; color: #8a94a3; } .ez-grid input, .ez-line input, .ez-line select, .ez-q, .ez-route select, #ezTo { box-sizing: border-box; background: var(--tno-panel, #0a0c10); border: 1px solid var(--tno-border); color: inherit; font: inherit; padding: 5px 7px; min-width: 0; } .ez-grid input, .ez-line select, .ez-q { width: 100%; margin-top: 3px; } .ez-line { display: block; margin: 6px 0 2px; } .ez-line input { display: block; width: 90px; margin-top: 3px; } .wm-row > .ez-line { flex: 1 1 110px; }
        .ez-grid input, .ez-line input, .ez-line select, .ez-route select, #ezTo { color: var(--tno-text); } .ez-grid input:disabled, .ez-line :disabled { opacity: .55; } .ez-to { flex: 1 1 100%; font-size: .82rem; } #ezTo { flex: 1; }
        html[data-theme-family="modern"] :is(.ez-kpi > div, .ez-list summary) { border-color: var(--m-border); } html[data-theme-family="modern"] .ez-kpi > div { border-radius: var(--m-radius-sm, 8px); } html[data-theme-family="modern"] .ez-kpi b { font-weight: 600; } html[data-theme-family="modern"] :is(.ez-kpi span, .ez-grid label, .ez-line) { color: var(--m-text-3); } html[data-theme-family="modern"] .ez-ind { border-radius: var(--m-radius-sm, 4px); }
        html[data-theme-family="modern"] :is(.ez-grid input, .ez-line input, .ez-line select, .ez-q, .ez-route select, #ezTo) { background: var(--m-surface); border-color: var(--m-border); color: var(--m-text); border-radius: var(--m-radius-sm, 7px); } html[data-theme-family="modern"]:not([data-theme-mode="dark"]) .ez-list small { color: #a16207; }`;
    document.head.appendChild(css);
    render();
})();
