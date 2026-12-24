// ===== 1.6.5 — 영광이 산 위에서 꺾였도다 "How the mighty have fallen" (세력 변화 · 위키 틀 · 세계) =====
// 1.6.5 미리보기(예전 teaser65)에서 본 게임으로 옮겨 왔다 — 본 게임 · 모든 미리보기 화면에서 돈다.
// main.html은 js/siege.js 다음에 이 파일을 읽는다.
//
//   - 의회 › 세력 변화: 정당 의석을 시점마다 기록하고, 오른쪽 시각 화면 "세력 변화" 탭에 정당 역사 도표로 그린다
//     의석 변화(기록마다 의석 띠 · 점유율/의석 수 · ▲▼, 정당별 흐름 띠)와 당 변화(창당 · 당명 변경 · 승계 · 소멸 계보도) — 아래로 스크롤.
//     정당 승계: 같은 정당의 당명 · 색 바꾸기(한나라당 → 새누리당), 서로 다른 정당을 앞 → 뒤로 잇기(후신 · 합당 · 분당). 왼쪽에는 기록 버튼 · 변화 표.
//     총선 결과를 의회에 반영할 때 자동으로 기록되고, "지금 기록하기"로 직접 남기거나 선거 기록에서 가져올 수 있다.
//   - 의회 › 위키 틀: 위키 문서의 "원내 구성" 틀처럼 여당 · 야당 정당을 의석과 함께 모은 틀 (가장 큰 정당은 넓은 칸, 나머지는 세 칸씩),
//     나무위키 문법으로 복사 · 반원 그림 저장
//   - 세계(국가 아래 새 메뉴) › 국가 순위: 냉전 국가 순위 — 꾸밈용 (게임 기능에 영향 없음). 국기(그림) · 진영 · 하위 이념 · 점수 · 순위 변동.
//     세계 › 진영: 진영 추가 · 삭제, 색 · 설명, 하위 이념 추가 · 삭제, 진영 구도 막대
/* global getAppState, setAppState, switchSubTab, parties, coalitions, chamberList, chamberDisplayName, seatKeyFor, chamberLeaders,
   president, pm, govType, nationFlag, chamberLogos, elecRecords, formatNationDate, escapeHtmlText, showCustomAlert, showCustomConfirm,
   effRoleLabel, dotCache, hasSenateChamber, hasThirdChamber, updateParty, currentSubTab */
(function () {
    'use strict';
    const root = document.documentElement;

    const esc = s => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    const uid = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const nowDate = () => { try { return formatNationDate(); } catch (e) { return ''; } };
    const chName = ch => { try { return chamberDisplayName(ch); } catch (e) { return ch; } };
    const chambers = () => { try { return chamberList(); } catch (e) { return ['house']; } };
    const nationName = () => (document.getElementById('nationNameInput')?.value || '').trim();
    const isGovParty = p => !!p && (p.isRuling || coalitions.some(c => c.isRuling && (c.members || []).some(id => String(id) === String(p.id) || String(id).startsWith(p.id + '__'))));
    const seatsOf = (p, ch) => Number(p[seatKeyFor(ch)]) || 0;

    // ---- 상태 (세이브의 history 칸 — 1.6.5 미리보기 세이브는 teaser65 칸) ----
    //   timeline: [{ id, at, date, label, source, chamber, total, parties:[{id,name,color,seats}], ruling:[id], coals:[{name,color,gov,lead,members:[id],ext:[id],extLabel}] }]  (coals: 1.7.3부터 — 예전 기록에는 없음)
    //   succession: [{ id, from, to }] — 정당 승계 관계
    //   wiki: { termStart, termEnd, frame } — 원내 구성 틀
    //   ranking: { title, rows:[{ id, name, flag, flagKey, flagImg, bloc, ideo, score, prevRank, self }] }
    //   blocs: [{ id, name, color, desc, ideologies:[{ id, name }] }] — 세계 › 진영
    let S = fresh();
    function fresh() { return { timeline: [], succession: [], blocs: defaultBlocs(), wiki: { termStart: '', termEnd: '', frame: '#2b3a67' }, ranking: defaultRanking() }; }
    let ui = { tlChamber: 'house', wikiChamber: 'house', wikiView: 'in', histView: 'seats', seatMode: 'share', rbPid: null, openSucc: false };

    const origGet = window.getAppState;
    window.getAppState = function () {
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.history = JSON.parse(JSON.stringify(S));
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        const src = state && (state.history || state.teaser65);
        const base = fresh();
        S = { ...base, ...(src && typeof src === 'object' ? JSON.parse(JSON.stringify(src)) : {}) };
        if (!Array.isArray(S.timeline)) S.timeline = [];
        if (!Array.isArray(S.succession)) S.succession = [];
        S.wiki = { ...base.wiki, ...(S.wiki || {}) };
        // 저장된 순위가 없으면 (새 세이브 · 프리셋) 우리나라 이름을 보고 처음 목록을 만든다
        if (!src || !src.ranking || !Array.isArray(S.ranking && S.ranking.rows)) S.ranking = defaultRanking(nationName());
        if (!Array.isArray(S.blocs) || !S.blocs.length && !(src && Array.isArray(src.blocs))) S.blocs = base.blocs;
        refresh();
        return r;
    };

    // ================= 세력 변화 타임라인 =================
    function snapshot(ch, label, source, at) {
        const ps = parties.filter(p => seatsOf(p, ch) > 0);
        return {
            id: uid(), at: at || Date.now(), date: nowDate(), label: label || '', source, chamber: ch,
            total: ps.reduce((a, p) => a + seatsOf(p, ch), 0),
            parties: ps.map(p => ({ id: p.id, name: p.name, color: p.color, seats: seatsOf(p, ch) })),
            ruling: ps.filter(isGovParty).map(p => p.id),
            coals: coalSnapshot(ps),
        };
    }
    // 그때의 연정 — 이 원에 의석이 있는 정당만. 파벌만 들어간 연정(정당__파벌)은 그 정당으로 본다. 무소속 의원(ind__)은 막대가 없어 뺀다
    function coalSnapshot(ps) {
        const pick = list => ps.filter(p => (list || []).some(id => String(id) === String(p.id) || String(id).startsWith(p.id + '__'))).map(p => p.id);
        const gov = coalitions.find(c => c.isRuling), ext = gov ? pick(gov.externalSupporters).filter(id => !pick(gov.members).includes(id)) : [];
        return coalitions.map(c => ({
            name: c.name || '', color: c.color || '#888888', gov: !!c.isRuling, lead: c.leadPartyId == null ? null : c.leadPartyId,
            members: pick(c.members).filter(id => c.isRuling || !ext.includes(id)), // 각외협력 정당은 다른 연정에 있어도 각외협력으로 (반원 · 통계와 같게)
            ext: c.isRuling ? ext : [], extLabel: c.isRuling ? c.externalSupportLabel || '' : '',
        })).filter(c => c.members.length || c.ext.length);
    }
    const sameSeats = (a, b) => a && b && a.parties.length === b.parties.length && a.parties.every(x => (b.parties.find(y => String(y.id) === String(x.id)) || {}).seats === x.seats);
    const lastOf = ch => S.timeline.filter(x => x.chamber === ch).sort((a, b) => a.at - b.at).pop();
    function record(label, source, onlyIfChanged) {
        let n = 0;
        chambers().forEach(ch => {
            const snap = snapshot(ch, label, source);
            if (!snap.total) return;
            if (onlyIfChanged && sameSeats(snap, lastOf(ch))) return;
            S.timeline.push(snap); n++;
        });
        return n;
    }
    // 총선 결과를 의회에 반영하면 자동으로 기록
    const origApply = window.elecApplyToParliament;
    if (typeof origApply === 'function') {
        window.elecApplyToParliament = function () {
            const r = origApply.apply(this, arguments);
            setTimeout(() => {
                const rec = (typeof elecRecords !== 'undefined' && elecRecords[0]) || null;
                const fresh = rec && Date.now() - new Date(rec.savedAt).getTime() < 60000;
                record(fresh ? `${rec.title}${rec.year && rec.year !== '?' ? ` (${rec.year})` : ''}` : i18n('sim.history.1'), 'election', true);
                renderTimeline();
            }, 0);
            return r;
        };
    }
    // 선거 기록(총선)에서 가져오기 — 이미 가져온 기록은 건너뜀
    function importRecords() {
        const recs = (typeof elecRecords !== 'undefined' ? elecRecords : []).filter(r => r && Array.isArray(r.parties) && r.chamberType);
        let n = 0;
        recs.slice().reverse().forEach(r => {
            const key = 'rec:' + r.id;
            if (S.timeline.some(x => x.source === key)) return;
            const ps = r.parties.filter(p => (p.seats || 0) > 0);
            if (!ps.length) return;
            S.timeline.push({
                id: uid(), at: new Date(r.savedAt).getTime() || Date.now(), date: r.year && r.year !== '?' ? String(r.year) : '', label: r.title || i18n('sim.mainContentHelp.4'),
                source: key, chamber: r.chamberType, total: ps.reduce((a, p) => a + p.seats, 0),
                parties: ps.map(p => ({ id: p.id, name: p.name, color: p.color, seats: p.seats })), ruling: [],
            });
            n++;
        });
        return n;
    }

    // ---- 정당 승계 ----
    //   S.succession: [{ id, from, to }] — 앞 정당(from)이 뒤 정당(to)으로 이어짐 (해산 뒤 후신 · 합당 · 분당 등)
    //   당명 · 색만 바꾸는 승계(한나라당 → 새누리당 같은)는 같은 정당을 그대로 고치고 그 시점을 기록해, 기록마다 남은 옛 이름으로 보인다.
    const sameId = (a, b) => String(a) === String(b);
    const succOf = id => (S.succession || []).filter(l => sameId(l.from, id)).map(l => l.to);
    // 승계가 일어난 자리: 잇기를 누른 시각(at) 바로 앞의 기록 i → 그다음 기록 i+1에서 합쳐진다 (i+1이 아직 없으면 -1: 다음 기록에서)
    // 예전 방식(at 없음)은 앞 정당이 사라지고 뒤 정당이 이어받는 첫 자리
    function linkStep(l, list, alive) {
        if (l.at != null) {
            let i = -1;
            list.forEach((x, k) => { if (x.at <= l.at) i = k; });
            return i >= 0 && i < list.length - 1 ? i : -1;
        }
        for (let i = 0; i < list.length - 1; i++) if (alive(list[i], l.from) && !alive(list[i + 1], l.from) && alive(list[i + 1], l.to)) return i;
        return -1;
    }
    const predOf = id => (S.succession || []).filter(l => sameId(l.to, id)).map(l => l.from);
    // 기록 · 지금 정당에서 알려진 모든 정당 (가장 최근 이름 · 색)
    function knownParties() {
        const m = new Map();
        S.timeline.slice().sort((a, b) => a.at - b.at).forEach(sn => sn.parties.forEach(p => m.set(String(p.id), { id: p.id, name: p.name, color: p.color })));
        parties.forEach(p => { if (p.ideologyId !== 9999) m.set(String(p.id), { id: p.id, name: partyOriginalName(p), color: p.color }); });
        return [...m.values()];
    }
    function rebrand(pid, name, color) {
        const idx = parties.findIndex(p => sameId(p.id, pid));
        if (idx < 0) return false;
        const old = parties[idx].name;
        if (!S.timeline.length) record('', 'manual', false); // 바꾸기 전 모습도 남겨 둠
        try { updateParty(idx, 'name', name); if (color) updateParty(idx, 'color', color); }
        catch (e) { parties[idx].name = name; if (color) parties[idx].color = color; }
        record(`${old} → ${name}`, 'succession', false);
        return true;
    }

    // ---- 정당 역사 도표 (오른쪽 시각 화면, 아래로 흐름) ----
    // 의석 변화: 기록 하나가 가로 띠 하나(폭 = 의석 비율 또는 의석 수), 시간은 위에서 아래로. 이웃한 기록 사이는 정당마다 흐르는 띠로 이어
    //   정당이 생기고 · 커지고 · 줄고 · 사라지는 모습을 보여 준다. 승계는 앞 정당 띠가 뒤 정당으로 이어져 흐름. 집권 세력은 막대 아래 금색 밑줄.
    // 당 변화: 정당마다 창당부터 소멸까지 세로줄, 당명이 바뀐 자리 · 승계(→) · 소멸(✕)을 표시하는 계보도
    function partyOrder(snaps) {
        const ids = [];
        const idx = id => { const k = parties.findIndex(p => sameId(p.id, id)); return k < 0 ? 1e6 : k; };
        snaps.forEach(sn => sn.parties.forEach(p => { if (!ids.some(x => sameId(x, p.id))) ids.push(p.id); }));
        const first = id => snaps.findIndex(sn => sn.parties.some(p => sameId(p.id, id)));
        ids.sort((a, b) => (idx(a) - idx(b)) || (first(a) - first(b)));
        // 승계한 정당은 앞 정당 바로 옆에
        (S.succession || []).forEach(l => {
            const fi = ids.findIndex(x => sameId(x, l.from)), ti = ids.findIndex(x => sameId(x, l.to));
            if (fi < 0 || ti < 0 || ti === fi + 1) return;
            const [t] = ids.splice(ti, 1);
            ids.splice(ids.findIndex(x => sameId(x, l.from)) + 1, 0, t);
        });
        return ids;
    }
    let gradSeq = 0;
    // 도표 조각을 누르면 뜨는 정보 카드 내용 (의석 클릭 카드처럼) — 렌더할 때마다 새로 모은다
    let histInfo = [];
    const infoTag = (title, rows) => { histInfo.push({ title, rows: rows.filter(Boolean) }); return ` data-histi="${histInfo.length - 1}"`; };
    const gradient = (c1, c2, defs) => { const id = `histg${++gradSeq}`; defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${esc(c1)}"/><stop offset="1" stop-color="${esc(c2)}"/></linearGradient>`); return `url(#${id})`; };

    const hexRgb = c => (/^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : null);
    // 막대 위 글자색 — 바탕이 밝으면(노랑 등) 어두운 글자
    const inkOn = c => { const v = hexRgb(c); if (!v) return '#fff'; const [r, g, b] = v.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .36 ? '#17181c' : '#fff'; };

    // 글자 폭 어림: 한글 · 한자는 한 칸, 나머지는 약 0.6칸 — 한글을 0.6칸으로 재면 이름이 옆 막대로 넘쳤다
    const labelW = (t, size) => [...t].reduce((a, c) => a + (/[\u1100-\uffff]/.test(c) ? size : size * .61), 0);

    function seatsChart(snaps, width) {
        const W = Math.max(320, Math.round(width || 600));
        const LW = Math.min(132, Math.round(W * 0.26)), X0 = LW + 10, X1 = W - 10, CW = X1 - X0;
        const BAR = 30, FLOW = 68, TOP = 24, GAP = 1; // GAP: 이웃한 정당 사이 틈의 반
        const ids = partyOrder(snaps);
        const at = (sn, id) => sn.parties.find(x => sameId(x.id, id)) || null;
        const info = id => { for (let i = snaps.length - 1; i >= 0; i--) { const p = at(snaps[i], id); if (p) return p; } const k = knownParties().find(x => sameId(x.id, id)); return k || { name: '?', color: '#888' }; };
        const seat = (sn, id) => (at(sn, id) || {}).seats || 0;
        const count = ui.seatMode === 'count';
        const maxTotal = Math.max(1, ...snaps.map(sn => sn.total));
        // 기록마다 정당별 [시작 x, 끝 x] — 의석이 0인 정당도 제자리에 폭 0으로 두어 흐름이 자연스럽게 생기고 사라진다
        const spans = snaps.map(sn => {
            let x = X0; const m = {};
            const denom = count ? maxTotal : (sn.total || 1);
            ids.forEach(id => { const w = seat(sn, id) / denom * CW; m[id] = [x, x + w]; x += w; });
            return m;
        });
        const yOf = i => TOP + i * (BAR + FLOW);
        const H = yOf(snaps.length - 1) + BAR + 28;
        const defs = [];
        // 틈을 두고 그린다 (아주 좁은 조각은 그대로)
        const inset = ([a, b]) => (b - a > GAP * 2 + 1 ? [a + GAP, b - GAP] : [a, b]);
        let flows = '', notes = '', bars = '', labels = '';
        for (let i = 0; i < snaps.length - 1; i++) {
            const yb = yOf(i) + BAR, yt = yOf(i + 1), ym = (yb + yt) / 2;
            // 띠의 옆선 — 곧게 가다가 가운데 40%에서만 휜다
            const side = (x0, y0, x1, y1) => { const q = (y1 - y0) * .3; return `L${x0},${y0 + q} C${x0},${ym} ${x1},${ym} ${x1},${y1 - q} L${x1},${y1}`; };
            const ribbon = (a0, a1, c0, c1, fill, title, rows) => { flows += `<path d="M${a0},${yb} L${a1},${yb} ${side(a1, yb, c1, yt)} L${c0},${yt} ${side(c0, yt, a0, yb)} Z" fill="${fill}" class="hist-h-hit hist-h-flow"${infoTag(title, rows)}/>`; };
            const when = sn => sn.label || sn.date || '';
            ids.forEach(id => {
                const [a0, a1] = inset(spans[i][id]), [c0, c1] = inset(spans[i + 1][id]);
                if (a1 - a0 < 0.2 && c1 - c0 < 0.2) return;
                const pa = at(snaps[i], id), pc = at(snaps[i + 1], id), p = pc || pa || info(id);
                const fill = pa && pc && pa.color !== pc.color ? gradient(pa.color, pc.color, defs) : esc(p.color);
                const s0 = seat(snaps[i], id), s1 = seat(snaps[i + 1], id), dd = s1 - s0;
                ribbon(a0, a1, c0, c1, fill, i18n('sim.history.2', { name: p.name }), [
                    i18n('sim.history.3', { snaps: esc(when(snaps[i])), snaps2: esc(when(snaps[i + 1])) }),
                    i18n('sim.history.5', { s0, s1, dd: dd ? ` <b style="color:${dd > 0 ? '#2ecc71' : '#e74c3c'}">${dd > 0 ? '▲' : '▼'}${Math.abs(dd)}</b>` : (" " + i18n('sim.history.4')) }),
                    i18n('sim.history.6', { total: Math.round(s0 / (snaps[i].total || 1) * 1000) / 10, total2: Math.round(s1 / (snaps[i + 1].total || 1) * 1000) / 10 }),
                    pa && pc && pa.name !== pc.name ? i18n('sim.history.7', { name: esc(pa.name), name2: esc(pc.name) }) : '',
                    !pa ? i18n('sim.history.8') : !pc ? i18n('sim.history.9') : '']);
                // 같은 정당이 당명을 바꿈 → 흐름 가운데에 새 이름
                if (pa && pc && pa.name !== pc.name) notes += `<text x="${(a0 + a1 + c0 + c1) / 4}" y="${ym + 4}" class="hist-h-note" text-anchor="middle">→ ${esc(pc.name)}</text>`;
            });
            // 승계: 잇기를 누른 다음 기록에서 앞 정당 띠가 뒤 정당 띠로 합쳐짐
            (S.succession || []).forEach(l => {
                if (linkStep(l, snaps, (sn, id) => seat(sn, id) > 0) !== i) return;
                const fa = seat(snaps[i], l.from), tb = seat(snaps[i + 1], l.to);
                if (!(fa > 0 && tb > 0)) return;
                const [a0, a1] = inset(spans[i][l.from] || [0, 0]), [c0, c1] = inset(spans[i + 1][l.to] || [0, 0]);
                const pf = info(l.from), pt = info(l.to);
                ribbon(a0, a1, c0, c1, gradient(pf.color, pt.color, defs), i18n('sim.history.10'), [`${esc(pf.name)} → ${esc(pt.name)}`, i18n('sim.history.3', { snaps: esc(when(snaps[i])), snaps2: esc(when(snaps[i + 1])) }), i18n('sim.history.11', { fa, tb })]);
                notes += `<text x="${(a0 + a1 + c0 + c1) / 4}" y="${ym + 4}" class="hist-h-note" text-anchor="middle">→ ${esc(pt.name)}</text>`;
            });
        }
        snaps.forEach((sn, i) => {
            const y = yOf(i);
            const ruling = new Set((sn.ruling || []).map(String));
            const coals = sn.coals || [], govCoal = coals.find(c => c.gov), has = (l, id) => (l || []).some(x => sameId(x, id));
            const extOf = id => !!govCoal && !ruling.has(String(id)) && has(govCoal.ext, id), extName = (govCoal && govCoal.extLabel) || i18n('sim.auto.23');
            ids.forEach(id => {
                const [x0, x1] = inset(spans[i][id]), w = x1 - x0, n = seat(sn, id);
                if (n <= 0) return;
                const p = at(sn, id);
                const gov = ruling.has(String(id));
                const prev = i ? seat(snaps[i - 1], id) : null;
                // 승계로 이어받은 정당은 앞 정당 의석과 비교
                const preds = (S.succession || []).filter(l => sameId(l.to, id) && i && linkStep(l, snaps, (x, pid) => seat(x, pid) > 0) === i - 1 && seat(snaps[i - 1], l.from) > 0 && !seat(sn, l.from)).map(l => l.from);
                const base = prev == null ? null : prev + preds.reduce((a2, pid) => a2 + seat(snaps[i - 1], pid), 0);
                const d = base == null || (base === 0 && !preds.length) ? null : n - base;
                const share = Math.round(n / (sn.total || 1) * 1000) / 10;
                const coal = coals.find(c => has(c.members, id));
                bars += `<rect x="${x0}" y="${y}" width="${w}" height="${BAR}" fill="${esc(p.color)}" class="hist-h-hit hist-h-bar"${infoTag(`${gov ? '★ ' : ''}${p.name}`, [
                    i18n('sim.history.12', { date: esc(sn.label || sn.date || `#${i + 1}`), date2: sn.label && sn.date ? ` (${esc(sn.date)})` : '' }),
                    `${esc(i18n('sim.history.13'))} <b>${n}${esc(i18n('sim.party.11'))}</b> / ${sn.total}${esc(i18n('sim.district.160'))}${share}%)`,
                    d ? `${esc(i18n('sim.history.14'))} <b style="color:${d > 0 ? '#2ecc71' : '#e74c3c'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</b>${preds.length ? esc((" " + i18n('sim.history.15', { name: preds.map(pid => esc(info(pid).name)).join(', ') }))) : ''}` : (i && base === 0 && !preds.length ? i18n('sim.history.16') : ''),
                    share > 50 ? i18n('sim.history.17') : '',
                    gov ? i18n('sim.history.18') : extOf(id) ? esc(extName) : '',
                    coal ? `${esc(i18n('sim.history.coal'))} <b>${esc(coal.name)}</b>${sameId(coal.lead, id) ? ` · ${esc(i18n('sim.history.lead'))}` : ''}` : '']) }/>`;
                const txt = [`${p.name} ${n}`, String(n)].find(t => labelW(t, 11.5) + 6 < w) || '';
                if (txt) bars += `<text x="${x0 + w / 2}" y="${y + BAR / 2 + 4}" class="hist-h-seg" style="fill:${inkOn(p.color)}" text-anchor="middle">${esc(txt)}</text>`;
                // 증감은 막대 위에 작게
                const dTxt = d ? `${d > 0 ? '▲' : '▼'}${Math.abs(d)}` : '';
                if (dTxt && labelW(dTxt, 10) < w) bars += `<text x="${x0 + w / 2}" y="${y - 5}" class="hist-h-delta" text-anchor="middle">${dTxt}</text>`;
            });
            // 막대 아래 선 — 집권(금색) · 각외협력(금색 점선) · 그 밖의 연정(연정 색). 붙어 있는 정당은 한 줄로, 떨어져 있으면 나눠 긋고 이름은 가장 긴 줄에
            const under = (list, cls, color, name) => {
                const on = list.filter(id => seat(sn, id) > 0); if (!on.length) return;
                const runs = []; let open = null;
                ids.forEach(id => {
                    if (!(seat(sn, id) > 0)) return;
                    if (!has(on, id)) { open = null; return; }
                    const [x0, x1] = inset(spans[i][id]);
                    if (open) open[1] = x1; else runs.push(open = [x0, x1]);
                });
                const ly = y + BAR + 5;
                runs.forEach(([x0, x1]) => { bars += `<line x1="${x0}" x2="${x1}" y1="${ly}" y2="${ly}" class="hist-h-under ${cls}"${color ? ` style="stroke:color-mix(in srgb, ${esc(color)} 80%, var(--hist-text))"` : ''}/>`; });
                const [x0, x1] = runs.slice().sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0], sum = on.reduce((n, id) => n + seat(sn, id), 0);
                const txt = [`${name} ${sum}`, on.length > 1 ? String(sum) : ''].find(t => t && labelW(t, 10) + 4 < x1 - x0);
                if (name && txt) bars += `<text x="${(x0 + x1) / 2}" y="${ly + 13}" class="hist-h-under-lab" text-anchor="middle">${esc(txt)}</text>`;
            };
            coals.filter(c => !c.gov).forEach(c => under(c.members.filter(id => !ruling.has(String(id))), 'hist-h-coal', hexRgb(c.color) ? c.color : '#888888', c.name));
            under(ids.filter(id => ruling.has(String(id))), 'hist-h-gov', '', govCoal ? govCoal.name : '');
            if (govCoal) under(ids.filter(extOf), 'hist-h-ext', '', extName);
            const govNames = sn.parties.filter(p => ruling.has(String(p.id))).map(p => p.name);
            const dTot = i ? sn.total - snaps[i - 1].total : 0;
            labels += `<text x="${LW}" y="${y + 12}" class="hist-h-lab" text-anchor="end">${esc((sn.label || sn.date || `#${i + 1}`).slice(0, 16))}</text>`;
            labels += `<text x="${LW}" y="${y + 26}" class="hist-h-sub" text-anchor="end">${esc([sn.label ? sn.date : '', i18n('sim.history.19', { total: sn.total, dTot: dTot ? ` (${dTot > 0 ? '+' : ''}${dTot})` : '' })].filter(Boolean).join(' · ').slice(0, 24))}</text>`;
            // 집권 세력 이름은 처음과 바뀐 기록에만 (늘 같은 이름이 되풀이되지 않게)
            const govKey = x => [...new Set((x.ruling || []).map(String))].sort().join();
            if (govNames.length && (!i || govKey(sn) !== govKey(snaps[i - 1]))) labels += `<text x="${LW}" y="${y + BAR + 10}" class="hist-h-gov-lab" text-anchor="end">★ ${esc(govNames.join('·').slice(0, 18))}</text>`;
        });
        const hx = X0 + CW / 2, half = `<line x1="${hx}" x2="${hx}" y1="15" y2="${H}" class="hist-h-half"/>`;
        labels += `<text x="${hx}" y="10" class="hist-h-sub" text-anchor="middle">${esc(count ? i18n('sim.history.21', { maxTotal }) : i18n('sim.bill.7'))}</text>`;
        const legend = ids.map(id => { const p = info(id); return `<span>${dotHtml(p.color)}${esc(p.name)}</span>`; }).join('');
        // 선 설명은 도표에 나온 것만
        const some = f => snaps.some(sn => (sn.coals || []).some(f)), key = (cls, t) => `<i class="hist-h-key ${cls}"></i>${esc(t)}`;
        const keys = [key('', i18n('sim.history.18')), some(c => c.ext.length) ? key('ext', i18n('sim.auto.23')) : '', some(c => !c.gov) ? key('coal', i18n('sim.history.otherCoal')) : ''].filter(Boolean).join(' · ');
        return `<div class="hist-legend hist-h-legend">${legend}<span class="hist-dim hist-h-hint">${keys} ${esc(i18n('sim.history.22'))} · ${esc(i18n('sim.history.20'))}</span></div>
            <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="hist-hist" role="img" aria-label="${esc(i18n('sim.history.23'))}"><defs>${defs.join('')}</defs>${flows}${half}${bars}${notes}${labels}</svg>`;
    }

    // ---- 창당일 (의회 › 정당 카드의 "창당일", p.founded = 'YYYY-MM-DD') ----
    // 기록에 처음 나온 날보다 창당일이 이르면, 그 날짜에 "창당" 시점을 끼워 넣어 계보도가 창당일에서 시작하게 한다.
    // 기록의 날짜(게임 속 날짜 "1983년 3월 29일" · 선거 기록의 연도)를 읽어 그 사이에 넣고, 날짜를 못 읽으면 처음 나온 기록 바로 앞에.
    // 아직 의석을 얻은 적 없는 정당도 창당일이 있으면 창당 시점부터 마지막 기록까지 점선으로 이어진다
    const dateKey = v => {
        const t = String(v == null ? '' : v);
        let m = /(\d{1,4})\s*년\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/.exec(t);
        if (m) return +m[1] * 10000 + +m[2] * 100 + (+m[3] || 0);
        m = /^\s*(\d{1,4})-(\d{1,2})-(\d{1,2})/.exec(t);
        if (m) return +m[1] * 10000 + +m[2] * 100 + +m[3];
        m = /^\s*(\d{3,4})\s*년?\s*$/.exec(t);
        return m ? +m[1] * 10000 : null;
    };
    const foundedOf = p => (/^\d{1,4}-\d{2}-\d{2}$/.test(String(p && p.founded || '')) ? p.founded : null);
    const foundedLabel = f => { const [y, m, d] = f.split('-').map(Number); return HemiCalendar.named(y, m, d) || i18n('sim.history.24', { y, m, v: d }); };
    function addFoundingPoints(points) {
        const list = (typeof parties !== 'undefined' ? parties : []).filter(foundedOf).slice().sort((a, b) => dateKey(foundedOf(a)) - dateKey(foundedOf(b)));
        list.forEach(p => {
            const id = String(p.id), key = dateKey(foundedOf(p));
            const firstK = points.findIndex(pt => pt.alive.has(id));
            const keyAt = pt => (pt.founding ? pt.key : (dateKey(pt.date) ?? dateKey(pt.label)));
            if (firstK >= 0) { const k0 = keyAt(points[firstK]); if (k0 != null && k0 <= key) return; } // 이미 창당일 무렵부터 기록에 있음
            const same = points.find(pt => pt.founding && pt.key === key);
            const info = { id: p.id, name: partyOriginalName(p), color: p.color, seats: 0 };
            if (same) { same.alive.set(id, info); return; }
            let at = points.findIndex(pt => { const k = keyAt(pt); return k != null && k > key; });
            if (at < 0) at = points.length;
            if (firstK >= 0) at = Math.min(at, firstK);
            const prev = points[at - 1], next = points[at];
            // 앞뒤 기록에 모두 있는 정당은 이 시점에도 이어 둔다 (줄이 끊기지 않게)
            const alive = new Map();
            if (prev && next) prev.alive.forEach((v, pid) => { if (next.alive.has(pid)) alive.set(pid, { ...v }); });
            alive.set(id, info);
            points.splice(at, 0, { at: prev ? prev.at : (next ? next.at - 1 : 0), label: i18n('sim.history.25'), date: foundedLabel(foundedOf(p)), founding: true, key, alive, snaps: [] });
            // 기록에 한 번도 나온 적 없는 지금 정당은 마지막 기록까지 이어 둔다
            const dissolved = p.status === 'dissolved';
            if (firstK < 0 && !dissolved && points.length - 1 > at) points[points.length - 1].alive.set(id, { ...info });
        });
    }

    // 당 변화 — 정당 계보도
    function lineageChart(width) {
        // 시점: 모든 원의 기록을 시간순으로, 같은 순간(3초 안)에 남긴 기록은 하나로
        const all = S.timeline.slice().sort((a, b) => a.at - b.at);
        const points = [];
        all.forEach(sn => {
            const last = points[points.length - 1];
            if (last && sn.at - last.at < 3000) { last.snaps.push(sn); if (!last.label && sn.label) last.label = sn.label; }
            else points.push({ at: sn.at, label: sn.label, date: sn.date, snaps: [sn] });
        });
        // 시점마다 살아 있는 정당 (어느 원에든 의석이 있으면) · 그때 이름 · 색 · 의석(하원 우선)
        points.forEach(pt => {
            pt.alive = new Map();
            pt.snaps.slice().sort((a, b) => (a.chamber === 'house' ? -1 : 1) - (b.chamber === 'house' ? -1 : 1)).reverse().forEach(sn => sn.parties.forEach(p => pt.alive.set(String(p.id), { ...p })));
            const h = pt.snaps.find(sn => sn.chamber === 'house');
            if (h) h.parties.forEach(p => { const e = pt.alive.get(String(p.id)); if (e) e.seats = p.seats; });
        });
        addFoundingPoints(points);
        if (!points.length) return '';
        const ids = [];
        points.forEach(pt => pt.alive.forEach((_, id) => { if (!ids.includes(id)) ids.push(id); }));
        const life = {};
        ids.forEach(id => { const ks = points.map((pt, k) => (pt.alive.has(id) ? k : -1)).filter(k => k >= 0); life[id] = { first: ks[0], last: ks[ks.length - 1] }; });
        // 승계마다 합쳐지는 자리: k0(앞 정당) → k1 = k0 + 1(뒤 정당). k1이 아직 없으면 다음 기록에서
        const linkK = l => {
            if (l.at != null) { let k = -1; points.forEach((pt, j) => { if (pt.at <= l.at) k = j; }); return k; }
            const f = life[String(l.from)], t = life[String(l.to)];
            if (!f || !t) return -1;
            return t.first > f.last ? f.last : Math.max(f.first, t.first - 1);
        };
        // 줄(lane) 배정 — 승계한 정당은 앞 정당이 끝난 줄을 이어 씀
        const lanes = [];
        const free = (lane, a, b) => lanes[lane].every(([x, y]) => b < x || a > y);
        const laneOf = {};
        const order = ids.slice().sort((a, b) => life[a].first - life[b].first || (parties.findIndex(p => sameId(p.id, a)) - parties.findIndex(p => sameId(p.id, b))));
        order.forEach(id => {
            const { first, last } = life[id];
            let lane = -1;
            predOf(id).map(String).forEach(pid => { const l = laneOf[pid]; if (lane < 0 && l != null && life[pid] && life[pid].last < first && free(l, first, last)) lane = l; });
            if (lane < 0) { lane = lanes.findIndex((_, l) => free(l, first, last)); if (lane < 0) { lanes.push([]); lane = lanes.length - 1; } }
            lanes[lane].push([first, last]); laneOf[id] = lane;
        });
        // 줄 폭 — 이름표(창당 · 당명 변경 자리의 이름)가 다음 줄을 침범하지 않게 가장 긴 이름에 맞춘다 (최대 200px).
        // 정당이 많아 화면보다 넓어지면 가로로 스크롤하고, 그래도 긴 이름은 줄 폭에 맞춰 "…"로 줄인다 (전체 이름은 마우스를 올리거나 눌러서)
        const textW = (t, px) => [...String(t)].reduce((w, c) => w + (/[\u1100-\uffff]/.test(c) ? px : px * 0.6), 0);
        const labelNames = id => { const out = []; let prev = null; points.forEach(pt => { const p = pt.alive.get(id); if (p && (!prev || prev.name !== p.name)) out.push(p.name); if (p) prev = p; }); return out; };
        const longest = Math.max(60, ...ids.map(id => Math.max(0, ...labelNames(id).map(n => textW(n, 12)))));
        const W0 = Math.max(320, Math.round(width || 600));
        const LW = Math.min(120, Math.round(W0 * 0.22)), X0 = LW + 14;
        // 화면에 다 들어가면 그 폭(최대 260px), 아니면 이름 폭(최대 200px)까지 줄이되 124px 밑으로는 줄이지 않고 가로 스크롤
        const fitLane = (W0 - X0 - 10) / Math.max(1, lanes.length), wantLane = Math.min(200, longest + 30);
        const laneW = fitLane >= wantLane ? Math.min(260, fitLane) : Math.max(124, fitLane);
        const W = Math.max(W0, X0 + laneW * lanes.length + 10);
        const fit = (t, px, room) => {
            if (textW(t, px) <= room) return t;
            const cs = [...String(t)];
            while (cs.length > 1 && textW(cs.join('') + '…', px) > room) cs.pop();
            return cs.join('') + '…';
        };
        const nameRoom = laneW - 18;
        const ROW = 70, TOP = 26, BW = 10;
        const xOf = id => X0 + laneOf[id] * laneW + 14;
        const yOf = k => TOP + k * ROW;
        const pending = (S.succession || []).some(l => life[String(l.from)] && life[String(l.to)] && linkK(l) >= points.length - 1);
        const H = yOf(points.length - 1) + (pending ? ROW + 10 : 40);
        const defs = [];
        let rows = '', lines = '', links = '', nodes = '';
        points.forEach((pt, k) => {
            rows += `<line x1="${LW + 4}" x2="${W - 6}" y1="${yOf(k)}" y2="${yOf(k)}" class="hist-l-row"/>`;
            rows += `<text x="${LW}" y="${yOf(k) + 4}" class="hist-h-lab" text-anchor="end">${esc((pt.label || pt.date || `#${k + 1}`).slice(0, 14))}</text>`;
            if (pt.label && pt.date) rows += `<text x="${LW}" y="${yOf(k) + 17}" class="hist-h-sub" text-anchor="end">${esc(String(pt.date).slice(0, 16))}</text>`;
        });
        ids.forEach(id => {
            const { first, last } = life[id], x = xOf(id);
            for (let k = first; k < last; k++) {
                const a = points[k].alive.get(id), b = points[k + 1].alive.get(id);
                if (!a || !b) { lines += `<line x1="${x}" x2="${x}" y1="${yOf(k)}" y2="${yOf(k + 1)}" stroke="${esc((a || b || {}).color || '#888')}" stroke-width="2" stroke-dasharray="3 4"/>`; continue; }
                const fill = a.color !== b.color ? gradient(a.color, b.color, defs) : esc(b.color);
                lines += `<rect x="${x - BW / 2}" y="${yOf(k)}" width="${BW}" height="${ROW}" fill="${fill}" class="hist-h-hit"${infoTag(b.name, [
                    i18n('sim.history.26', { date: esc(points[k].label || points[k].date || ''), date2: esc(points[k + 1].label || points[k + 1].date || '') }),
                    i18n('sim.history.27', { seats: a.seats || 0, seats2: b.seats || 0 }),
                    a.name !== b.name ? i18n('sim.history.7', { name: esc(a.name), name2: esc(b.name) }) : ''])}/>`;
            }
            // 이름표: 창당한 자리 · 당명이 바뀐 자리
            for (let k = first; k <= last; k++) {
                const p = points[k].alive.get(id); if (!p) continue;
                const prev = k > first ? points[k - 1].alive.get(id) : null;
                const isStart = k === first, renamed = prev && prev.name !== p.name;
                if (!isStart && !renamed) continue;
                const sub = isStart ? ((S.succession || []).some(l => sameId(l.to, id) && linkK(l) + 1 === k) ? i18n('sim.history.10') : i18n('sim.history.25')) : `← ${prev.name}`;
                const subTxt = `${sub}${p.seats ? (" " + i18n('sim.history.28', { seats: p.seats })) : ''}`;
                nodes += `<g class="hist-h-hit"${infoTag(p.name, [`${esc(sub)} · ${esc(points[k].label || points[k].date || `#${k + 1}`)}`, p.seats ? i18n('sim.history.29', { seats: p.seats }) : '', renamed ? i18n('sim.history.7', { name: esc(prev.name), name2: esc(p.name) }) : ''])}><title>${esc(p.name)}</title>`
                    + `<circle cx="${x}" cy="${yOf(k)}" r="${isStart ? 7 : 6}" fill="${esc(p.color)}" class="hist-l-node"/>`
                    + `<text x="${x + 11}" y="${yOf(k) - 2}" class="hist-l-name">${esc(fit(p.name, 12, nameRoom))}</text><text x="${x + 11}" y="${yOf(k) + 11}" class="hist-h-sub">${esc(fit(subTxt, 10, nameRoom))}</text></g>`;
            }
            // 끝: 승계로 합쳐지거나, 마지막 기록 전에 사라졌으면 소멸
            const outs = (S.succession || []).filter(l => sameId(l.from, id) && life[String(l.to)]);
            outs.forEach(l => {
                const t = String(l.to), k0 = Math.max(first, Math.min(linkK(l), last)), k1 = k0 + 1, x2 = xOf(t);
                const pf = points[k0].alive.get(id), y1 = yOf(k0);
                if (k1 >= points.length) {
                    // 아직 다음 기록이 없음 — 다음 기록에서 합쳐질 예정
                    links += `<path d="M${x},${y1} C${x},${y1 + ROW * 0.45} ${x2},${y1 + ROW * 0.35} ${x2},${y1 + ROW * 0.8}" fill="none" stroke="${esc(pf ? pf.color : '#888')}" stroke-width="3" stroke-dasharray="5 4" opacity=".7"/>`;
                    nodes += `<text x="${(x + x2) / 2}" y="${y1 + ROW * 0.62}" class="hist-h-sub" text-anchor="middle">${esc(i18n('sim.history.30'))}</text>`;
                    return;
                }
                const pt2 = points[k1].alive.get(t), y2 = yOf(k1);
                const gid = `histlg${++gradSeq}`;
                defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${x}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${esc(pf ? pf.color : '#888')}"/><stop offset="1" stop-color="${esc(pt2 ? pt2.color : (pf ? pf.color : '#888'))}"/></linearGradient>`);
                links += `<path d="M${x},${y1} C${x},${y1 + ROW * 0.55} ${x2},${y2 - ROW * 0.55} ${x2},${y2}" fill="none" stroke="url(#${gid})" stroke-width="${BW}" class="hist-h-hit"${infoTag(i18n('sim.history.10'), [`${esc(pf ? pf.name : '')} → ${esc(pt2 ? pt2.name : '')}`, i18n('sim.history.31', { date: esc(points[k1].label || points[k1].date || '') })])}/>`;
            });
            if (!outs.some(l => linkK(l) >= last) && last < points.length - 1) {
                nodes += `<text x="${x}" y="${yOf(last) + 18}" class="hist-l-end" text-anchor="middle">✕</text><text x="${x + 11}" y="${yOf(last) + 24}" class="hist-h-sub">${esc(i18n('sim.history.32'))}</text>`;
            }
        });
        // 범례 — 정당마다 마지막 이름 · 색 (도표의 이름표가 줄어들어도 여기서 전체 이름을 본다)
        const legend = ids.map(id => { let p = null; points.forEach(pt => { p = pt.alive.get(id) || p; }); return p ? `<span>${dotHtml(p.color)}${esc(p.name)}</span>` : ''; }).join('');
        return `<div class="hist-legend hist-h-legend">${legend}<span class="hist-dim">${esc(i18n('sim.history.33'))}</span></div>
            <div class="hist-l-scroll"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="hist-hist" role="img" aria-label="${esc(i18n('sim.history.34'))}"><defs>${defs.join('')}</defs>${rows}${links}${lines}${nodes}</svg></div>`;
    }

    function renderHistory() {
        const wrap = document.getElementById('histHistWrap');
        if (!wrap) return;
        const chs = chambers();
        if (!chs.includes(ui.tlChamber)) ui.tlChamber = chs[0];
        const snaps = S.timeline.filter(x => x.chamber === ui.tlChamber).sort((a, b) => a.at - b.at);
        const lineage = ui.histView === 'lineage';
        const title = document.getElementById('histHistTitle');
        if (title) title.textContent = lineage ? i18n('sim.history.34') : i18n('sim.history.35', { tlChamber: chName(ui.tlChamber) });
        const panel = document.getElementById('dispPanelTimeline');
        const width = (wrap.clientWidth || (panel && panel.clientWidth) || 600) - 4;
        const seg = (items, cur, attr) => `<div class="hist-seg">${items.map(([k, t]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-${attr}="${k}">${esc(t)}</button>`).join('')}</div>`;
        const controls = `<div class="hist-h-controls">${seg([['seats', i18n('sim.history.23')], ['lineage', i18n('sim.history.34')]], ui.histView, 'hview')}
            ${lineage ? '' : seg([['share', i18n('sim.history.36')], ['count', i18n('sim.contentAssembly.4')]], ui.seatMode, 'hmode')}
            ${!lineage && chs.length > 1 ? seg(chs.map(c => [c, chName(c)]), ui.tlChamber, 'hch') : ''}</div>`;
        const empty = `<div class="hist-empty"><div class="hist-empty-icon">📈</div>${esc(i18n('sim.history.37'))}<br>${esc(i18n('sim.history.38'))}</div>`;
        histInfo = [];
        if (typeof closeSeatInfoCard === 'function') closeSeatInfoCard();
        wrap.innerHTML = controls + (lineage ? (S.timeline.length ? lineageChart(width) : empty) : (snaps.length ? seatsChart(snaps, width) : empty));
        wrap.querySelectorAll('[data-hch]').forEach(b => { b.onclick = () => { ui.tlChamber = b.dataset.hch; renderTimeline(); }; });
        wrap.querySelectorAll('[data-hview]').forEach(b => { b.onclick = () => { ui.histView = b.dataset.hview; renderHistory(); }; });
        wrap.querySelectorAll('[data-hmode]').forEach(b => { b.onclick = () => { ui.seatMode = b.dataset.hmode; renderHistory(); }; });
        // 막대 · 흐름을 누르면 의석 정보 카드(좌석 클릭과 같은 카드)에 자세히 — 같은 조각을 다시 누르면 닫힘
        wrap.onclick = e => {
            const t = e.target.closest && e.target.closest('[data-histi]');
            const card = document.getElementById('seatInfoCard'), body = document.getElementById('seatInfoCardBody'), title = document.getElementById('seatInfoCardTitle');
            wrap.querySelectorAll('.hist-h-sel').forEach(x => x.classList.remove('hist-h-sel'));
            if (!t || !card || !body) { if (!t && typeof closeSeatInfoCard === 'function') closeSeatInfoCard(); return; }
            const info = histInfo[+t.dataset.histi];
            if (!info) return;
            if (card.style.display === 'block' && card.dataset.histi === t.dataset.histi) { closeSeatInfoCard(); return; }
            if (typeof closeSeatInfoCard === 'function') closeSeatInfoCard();
            if (title) title.textContent = info.title;
            body.innerHTML = info.rows.map(r => `<div>${r}</div>`).join('');
            card.dataset.histi = t.dataset.histi;
            card.style.display = 'block';
            t.classList.add('hist-h-sel');
            if (typeof positionFloatingBox === 'function') positionFloatingBox(card, e.clientX, e.clientY);
        };
    }
    function showHistoryTab() {
        const btn = document.getElementById('dispTabTimeline');
        if (btn) btn.style.display = '';
        try { switchDispTab('timeline'); } catch (e) { /* 시각 화면 없음 */ }
        setTimeout(renderHistory, 60);
    }
    const dotHtml = c => `<i class="hist-dot" style="background:${esc(c)}"></i>`;
    function changeTable(snaps) {
        const show = snaps.slice(-8);
        const ids = [];
        show.forEach(sn => sn.parties.forEach(p => { if (!ids.some(x => sameId(x, p.id))) ids.push(p.id); }));
        const seat = (sn, id) => (sn.parties.find(x => sameId(x.id, id)) || {}).seats || 0;
        const info = id => { for (let i = show.length - 1; i >= 0; i--) { const p = show[i].parties.find(x => sameId(x.id, id)); if (p) return p; } return { name: '?', color: '#888' }; };
        ids.sort((a, b) => seat(show[show.length - 1], b) - seat(show[show.length - 1], a));
        return `<div class="hist-tablewrap"><table class="hist-table"><thead><tr><th>${esc(i18n('sim.mainContentSetup.2'))}</th>${show.map(sn => `<th title="${esc(sn.date)}">${esc((sn.label || sn.date || '').slice(0, 10))}</th>`).join('')}</tr></thead>
            <tbody>${ids.map(id => { const p = info(id); return `<tr><td>${dotHtml(p.color)}${esc(p.name)}</td>${show.map((sn, i) => {
                const v = seat(sn, id), prev = i ? seat(show[i - 1], id) : null, d = prev == null ? 0 : v - prev;
                const gov = (sn.ruling || []).some(x => sameId(x, id));
                return `<td class="${gov ? 'hist-gov' : ''}">${v || '—'}${d ? `<small class="${d > 0 ? 'hist-up' : 'hist-down'}">${d > 0 ? '▲' : '▼'}${Math.abs(d)}</small>` : ''}</td>`;
            }).join('')}</tr>`; }).join('')}</tbody></table></div>
            <div class="hist-dim hist-small">${esc(i18n('sim.history.39'))}</div>`;
    }

    function successionPanel() {
        const known = knownParties();
        const cur = parties.filter(p => p.ideologyId !== 9999 && p.status !== 'dissolved');
        const nameOf = id => (known.find(k => sameId(k.id, id)) || { name: '?' }).name;
        const colorOf = id => (known.find(k => sameId(k.id, id)) || { color: '#888' }).color;
        if (ui.rbPid == null || !cur.some(p => sameId(p.id, ui.rbPid))) ui.rbPid = cur[0] ? cur[0].id : null;
        const rbParty = cur.find(p => sameId(p.id, ui.rbPid));
        return `<details class="hist-fold" ${ui.openSucc ? 'open' : ''} data-fold="openSucc"><summary>${esc(i18n('sim.history.40'))}</summary>
            <div class="hist-sub-title">${esc(i18n('sim.history.41'))}</div>
            <div class="hist-dim hist-small" style="margin:0 0 6px">${esc(i18n('sim.history.42'))}</div>
            <div class="hist-field"><span>${esc(i18n('sim.mainContentSetup.2'))}</span><select data-rb="pid">${cur.map(p => `<option value="${esc(p.id)}" ${sameId(p.id, ui.rbPid) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
            <div class="hist-field"><span>${esc(i18n('sim.history.43'))}</span><input type="text" data-rb="name" placeholder="${esc(rbParty ? rbParty.name : '')}"></div>
            <div class="hist-field"><span>${esc(i18n('sim.history.44'))}</span><input type="color" data-rb="color" value="${esc(rbParty && /^#[0-9a-f]{6}$/i.test(rbParty.color) ? rbParty.color : '#888888')}"></div>
            <button type="button" class="hist-btn primary" data-act="rebrand">${esc(i18n('sim.history.10'))}</button>
            <div class="hist-sub-title" style="margin-top:14px">${esc(i18n('sim.history.45'))}</div>
            <div class="hist-dim hist-small" style="margin:0 0 6px">${esc(i18n('sim.history.46'))}</div>
            <div class="hist-succ-row"><select data-sl="from">${known.map(k => `<option value="${esc(k.id)}">${esc(k.name)}</option>`).join('')}</select><span>→</span>
                <select data-sl="to">${known.map((k, i) => `<option value="${esc(k.id)}" ${i === 1 ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
                <button type="button" class="hist-btn" data-act="link">${esc(i18n('sim.history.47'))}</button></div>
            ${(S.succession || []).map(l => `<div class="hist-snap">${dotHtml(colorOf(l.from))}<span>${esc(nameOf(l.from))}</span><span class="hist-dim">→</span>${dotHtml(colorOf(l.to))}<span style="flex:1">${esc(nameOf(l.to))}</span><button data-ic type="button" class="hist-x" data-unlink="${l.id}" title="${esc(i18n('sim.history.48'))}">✕</button></div>`).join('')}
        </details>`;
    }

    function renderTimeline() {
        const box = document.getElementById('contentTimeline');
        if (!box) return;
        const chs = chambers();
        if (!chs.includes(ui.tlChamber)) ui.tlChamber = chs[0];
        const snaps = S.timeline.filter(x => x.chamber === ui.tlChamber).sort((a, b) => a.at - b.at);
        const recCount = (typeof elecRecords !== 'undefined' ? elecRecords : []).filter(r => r && r.chamberType && !S.timeline.some(x => x.source === 'rec:' + r.id)).length;
        box.innerHTML = `<div class="hist-intro">${esc(i18n('sim.history.49'))}</div>
            ${chs.length > 1 ? `<div class="system-radio-group hist-tabs">${chs.map(c => `<button type="button" class="system-radio-btn ${ui.tlChamber === c ? 'active' : ''}" data-tlch="${c}">${esc(chName(c))}</button>`).join('')}</div>` : ''}
            <div class="hist-actions">
                <button type="button" class="hist-btn primary" data-act="snap">${esc(i18n('sim.history.50'))}</button>
                <button type="button" class="hist-btn" data-act="import" ${recCount ? '' : 'disabled'}>${esc(i18n('sim.history.51'))}${recCount ? ` (${recCount})` : ''}</button>
            </div>
            <div class="hist-card hist-histnote"><span>${esc(i18n('sim.history.52'))}</span><button type="button" class="hist-btn" data-act="showhist">${esc(i18n('sim.history.53'))}</button></div>
            ${snaps.length ? `<div class="hist-card">${changeTable(snaps)}</div>` : ''}
            ${successionPanel()}
            ${snaps.length ? `<details class="hist-fold"><summary>${esc(i18n('sim.history.55', { count: snaps.length }))}</summary>
                ${snaps.slice().reverse().map(sn => `<div class="hist-snap"><input type="text" value="${esc(sn.label)}" placeholder="${esc(sn.date || esc(i18n('sim.history.56')))}" data-label="${sn.id}"><span class="hist-dim">${esc(sn.date)} · ${sn.total}${esc(i18n('sim.party.11'))}${sn.source === 'election' ? esc((" " + i18n('sim.history.57'))) : sn.source === 'succession' ? esc((" " + i18n('sim.history.58'))) : String(sn.source).startsWith('rec:') ? esc((" " + i18n('sim.history.59'))) : ''}</span><button data-ic type="button" class="hist-x" data-del="${sn.id}" title="${esc(i18n('sim.history.60'))}">✕</button></div>`).join('')}
            </details>` : `<div class="hist-empty"><div class="hist-empty-icon">📈</div>${esc(i18n('sim.history.37'))}<br>${esc(i18n('sim.history.61'))}</div>`}`;
        box.querySelectorAll('[data-tlch]').forEach(b => { b.onclick = () => { ui.tlChamber = b.dataset.tlch; renderTimeline(); }; });
        box.querySelector('[data-act="showhist"]').onclick = showHistoryTab;
        box.querySelector('[data-act="snap"]').onclick = () => {
            const n = record('', 'manual', false);
            if (!n) showCustomAlert(i18n('sim.history.62'));
            renderTimeline();
        };
        const imp = box.querySelector('[data-act="import"]');
        if (imp) imp.onclick = () => { const n = importRecords(); showCustomAlert(n ? i18n('sim.history.63', { v: n }) : i18n('sim.history.64')); renderTimeline(); };
        box.querySelectorAll('[data-label]').forEach(i => { i.onchange = () => { const sn = S.timeline.find(x => x.id === i.dataset.label); if (sn) sn.label = i.value.trim(); renderTimeline(); }; });
        box.querySelectorAll('[data-del]').forEach(b => { b.onclick = () => { S.timeline = S.timeline.filter(x => x.id !== b.dataset.del); renderTimeline(); }; });
        box.querySelectorAll('[data-fold]').forEach(d => d.addEventListener('toggle', () => { ui[d.dataset.fold] = d.open; }));
        const rbSel = box.querySelector('[data-rb="pid"]');
        if (rbSel) rbSel.onchange = () => { ui.rbPid = rbSel.value; renderTimeline(); };
        const rb = box.querySelector('[data-act="rebrand"]');
        if (rb) rb.onclick = () => {
            const name = box.querySelector('[data-rb="name"]').value.trim();
            const color = box.querySelector('[data-rb="color"]').value;
            const p = parties.find(x => sameId(x.id, ui.rbPid));
            if (!p) { showCustomAlert(i18n('sim.history.65')); return; }
            if (!name) { showCustomAlert(i18n('sim.history.66')); return; }
            showCustomConfirm(i18n('sim.history.68', { name: p.name, name2: name, color: color && color !== p.color ? (" " + i18n('sim.history.67')) : '' }), () => {
                rebrand(p.id, name, color);
                renderTimeline();
            });
        };
        const lk = box.querySelector('[data-act="link"]');
        if (lk) lk.onclick = () => {
            const from = box.querySelector('[data-sl="from"]').value, to = box.querySelector('[data-sl="to"]').value;
            if (!from || !to || from === to) { showCustomAlert(i18n('sim.history.69')); return; }
            if ((S.succession || []).some(l => sameId(l.from, from) && sameId(l.to, to))) { showCustomAlert(i18n('sim.history.70')); return; }
            const toNum = v => (/^\d+$/.test(v) ? Number(v) : v);
            S.succession = (S.succession || []).concat([{ id: uid(), from: toNum(from), to: toNum(to), at: Date.now() }]);
            renderTimeline();
        };
        box.querySelectorAll('[data-unlink]').forEach(b => { b.onclick = () => { S.succession = (S.succession || []).filter(l => l.id !== b.dataset.unlink); renderTimeline(); }; });
        renderHistory();
    }

    // ================= 위키식 의회 틀 =================
    function hemicycleImage(ch, size = 240) {
        const dots = (typeof dotCache !== 'undefined' && dotCache[ch]) || [];
        const real = dots.filter(d => d.partyName !== 'Vacant' || true);
        if (!real.length) return '';
        const xs = real.map(d => d.x), ys = real.map(d => d.y), r = real[0].r;
        const minX = Math.min(...xs) - r, maxX = Math.max(...xs) + r, minY = Math.min(...ys) - r, maxY = Math.max(...ys) + r;
        const k = size / (maxX - minX);
        const c = document.createElement('canvas');
        const dpr = 2;
        c.width = size * dpr; c.height = Math.ceil((maxY - minY) * k * dpr);
        const ctx = c.getContext('2d');
        ctx.scale(dpr, dpr);
        real.forEach(d => { ctx.beginPath(); ctx.arc((d.x - minX) * k, (d.y - minY) * k, Math.max(0.6, r * k * 0.92), 0, Math.PI * 2); ctx.fillStyle = d.partyName === 'Vacant' ? '#d0d0d0' : d.color; ctx.fill(); });
        try { return c.toDataURL('image/png'); } catch (e) { return ''; }
    }
    const IND_ID = 9999;
    // 틀에 담을 의회: 'house' · 'senate' · 'third' 하나, 또는 'both'(상원 | 하원 의석을 한 칸에 나란히 — 예: 참의원 | 중의원)
    const wikiModes = () => { const chs = chambers(); return chs.includes('senate') ? [...chs, 'both'] : chs; };
    const wikiChs = mode => (mode === 'both' ? ['senate', 'house'] : [mode]);
    const wikiModeName = mode => (mode === 'both' ? i18n('sim.history.71', { senate: chName('senate'), house: chName('house') }) : chName(mode));
    function pmName() {
        try { const r = pmAutoSource(); if (r && r.name) return r.name; } catch (e) { /* main.js 없음 */ }
        try { return (pm && pm.name) || ''; } catch (e) { return ''; }
    }
    function wikiData(mode) {
        const chs = wikiChs(mode);
        const main = chs[chs.length - 1]; // 정렬 · 교섭단체 기준이 되는 원 (양원이면 하원)
        const seats = p => chs.map(ch => seatsOf(p, ch));
        const tot = p => seats(p).reduce((a, b) => a + b, 0);
        const ps = parties.filter(p => tot(p) > 0 && p.status !== 'dissolved')
            .sort((a, b) => (seatsOf(b, main) - seatsOf(a, main)) || (tot(b) - tot(a)));
        const ind = ps.filter(p => p.ideologyId === IND_ID);
        const min = Math.max(0, Number(S.wiki.groupMin) || 0);
        // 공동교섭단체(1.6.9 — js/politics.js)를 이뤄 기준을 넘긴 정당은 비교섭단체가 아니다
        const jointOf = pid => (window.HemiJointGroups ? window.HemiJointGroups.groupOf(pid, main) : null);
        const minor = ps.filter(p => p.ideologyId !== IND_ID && min > 0 && seatsOf(p, main) < min && !jointOf(p.id));
        const named = ps.filter(p => p.ideologyId !== IND_ID && !minor.includes(p));
        const quotaOf = ch => { const el = document.getElementById(ch === 'senate' ? 'senateTotal' : ch === 'third' ? 'thirdTotal' : 'houseTotal'); return el ? (parseInt(el.value, 10) || 0) : 0; };
        const pmn = pmName();
        const start = (S.wiki.termStart || '').trim(), end = (S.wiki.termEnd || '').trim();
        return {
            mode, chs, main, seats,
            title: (S.wiki.title || '').trim() || [nationName(), mode === 'both' ? i18n('sim.mainContentHelp.1') : chName(mode)].filter(Boolean).join(' '),
            govName: (S.wiki.govName || '').trim() || (pmn ? i18n('sim.history.72', { pmn }) : ''),
            period: start || end ? `(${start}${start ? ' ' : ''}~ ${end || i18n('sim.history.73')})` : '',
            gov: named.filter(isGovParty), opp: named.filter(p => !isGovParty(p)), minor, ind,
            totals: chs.map(ch => ps.reduce((a, p) => a + seatsOf(p, ch), 0)), quotas: chs.map(quotaOf),
            emblem: (typeof chamberLogos !== 'undefined' && chamberLogos[main]) || (typeof nationFlag !== 'undefined' && nationFlag) || '',
        };
    }
    // 글자색: 바탕이 밝으면 검정, 어두우면 흰색
    function fgFor(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
        if (!m) return '#fff';
        const n = parseInt(m[1], 16), r = n >> 16, g = (n >> 8) & 255, bl = n & 255;
        return (0.299 * r + 0.587 * g + 0.114 * bl) > 165 ? '#1a1a1a' : '#fff';
    }
    const emblemSvg = c => `<svg viewBox="0 0 64 40" width="64" height="40" aria-hidden="true"><path d="M8 16 Q32 -4 56 16Z" fill="${c}"/><rect x="6" y="16" width="52" height="3" fill="${c}"/>${[10, 16, 22, 28, 34, 40, 46, 52].map(x => `<rect x="${x}" y="20" width="3" height="14" fill="${c}"/>`).join('')}<rect x="4" y="34" width="56" height="3" fill="${c}"/></svg>`;
    // 한 줄에 몇 칸씩: 3개까지는 한 줄, 그보다 많으면 세 칸씩 — 남는 수는 위쪽 줄을 두 칸으로 (예: 11개 → 2 · 3 · 3 · 3, 7개 → 2 · 2 · 3)
    function rowSizes(n) {
        if (n <= 3) return n ? [n] : [];
        const r = n % 3;
        const head = r === 2 ? [2] : r === 1 ? [2, 2] : [];
        const rest = n - head.reduce((a, b) => a + b, 0);
        return [...head, ...Array(rest / 3).fill(3)];
    }
    const splitRows = arr => { const out = []; let i = 0; rowSizes(arr.length).forEach(k => { out.push(arr.slice(i, i + k)); i += k; }); return out; };
    // 받침이 있으면 "이라는", 없으면 "라는" (기민·기사연합이라는 · 사회민주당이라는 · 자민당이라는 …)
    const raneun = w => { const c = String(w || '').trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? i18n('sim.history.74') : i18n('sim.history.75'); };
    // 각주 — 파벌이 둘 이상인 정당은 "공동교섭단체", 비교섭단체(기준 미달 · 무소속) 목록, 직접 쓴 각주
    function wikiNotes(d) {
        const notes = [], mark = new Map();
        const where = d.mode === 'both' ? i18n('sim.mainContentHelp.1') : chName(d.mode);
        const seatTxt = arr => (d.chs.length > 1 ? arr.map((n, i) => i18n('sim.history.76', { chs: chName(d.chs[i]), v: n })).join(' · ') : i18n('sim.history.77', { arr: arr[0] }));
        [...d.gov, ...d.opp].forEach(p => {
            const fs = (p.factions || []).map(f => ({ f, s: d.chs.map(ch => seatsOf(f, ch)) })).filter(x => x.s.some(Boolean));
            if (fs.length < 2) return;
            const list = fs.map(x => `${x.f.name}(${seatTxt(x.s)})`);
            notes.push(i18n('sim.history.78', { list: list.slice(0, -1).join(', '), list2: list[list.length - 1], where, name: p.name, name2: raneun(p.name) }));
            mark.set(p.id, notes.length);
        });
        // 공동교섭단체(1.6.9 — js/politics.js) — 여러 정당이 함께 교섭단체를 이룸
        (window.HemiJointGroups ? window.HemiJointGroups.validGroups(d.main) : []).forEach(g => {
            const ms = g.parties.filter(p => [...d.gov, ...d.opp].includes(p));
            if (ms.length < 2) return;
            const list = ms.map(p => `${p.name}(${seatTxt(d.seats(p))})`);
            notes.push(i18n('sim.history.78', { list: list.slice(0, -1).join(', '), list2: list[list.length - 1], where, name: g.name, name2: raneun(g.name) }));
            ms.forEach(p => { if (!mark.has(p.id)) mark.set(p.id, notes.length); });
        });
        const small = [...d.minor, ...d.ind];
        let smallMark = 0;
        if (d.minor.length) {
            notes.push(small.map(p => `${p.name} ${seatTxt(d.seats(p))}`).join(', ') + '.');
            smallMark = notes.length;
        }
        return { notes, mark, smallMark };
    }
    // 의석 표시: 한 원이면 "N석", 양원이면 [상원 N석 | 하원 M석]
    function seatBadge(arr, color) {
        // (회색은 #3d3d3d · #5c5c5c처럼 흔하지 않은 값으로 — 라이트 · 다크 테마가 #333 · #555 같은 인라인 회색을 테마 색으로 바꿔 버림)
        const c = color || '#5c5c5c', light = fgFor(c) !== '#fff';
        const ink = light ? '#3d3d3d' : c;
        if (arr.length < 2) return `<span class="nb-seat" style="color:${esc(ink)}">${arr[0]}${esc(i18n('sim.party.11'))}</span>`;
        return `<span class="nb-seat split"><span class="a" style="background:${esc(light ? '#5c5c5c' : c)}">${arr[0]}${esc(i18n('sim.party.11'))}</span><span class="b" style="color:${esc(ink)}">${arr[1]}${esc(i18n('sim.party.11'))}</span></span>`;
    }
    function namuBox(d) {
        const frame = S.wiki.frame || '#2b3a67', ffg = fgFor(frame);
        const { notes, mark, smallMark } = wikiNotes(d);
        const block = (p, k) => {
            const c = p.color || '#888', fg = fgFor(c);
            const sup = mark.get(p.id) ? `<sup>${mark.get(p.id)}</sup>` : '';
            return `<div class="nb-party k${k}" style="background:${esc(c)};color:${fg}" title="${esc(p.name)} ${esc(i18n('sim.history.seatsTip', { seats: d.seats(p).join(' | ') }))}">
                ${p.logoPhoto ? (p.logoBg === 'white' ? `<span class="nb-logo-card"><img class="nb-logo" src="${esc(p.logoPhoto)}" alt=""></span>` : `<img class="nb-logo" src="${esc(p.logoPhoto)}" alt="">`) : ''}
                <div class="nb-pname">${esc(p.name)}${sup}</div>${seatBadge(d.seats(p), c)}</div>`;
        };
        const rows = arr => splitRows(arr).map(row => `<div class="nb-row" style="grid-template-columns:repeat(${row.length},1fr)">${row.map(p => block(p, row.length)).join('')}</div>`).join('');
        const group = (label, arr) => (arr.length ? `<div class="nb-sec">${label}</div>${rows(arr)}` : '');
        const small = [...d.minor, ...d.ind];
        const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
        const smallLabel = d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4');
        const vac = d.quotas.map((q, i) => (q && q > d.totals[i] ? q - d.totals[i] : 0));
        const legend = d.chs.length > 1 ? `<div class="nb-legend"><span class="nb-seat split"><span class="a" style="background:#6b6b6b">${esc(chName(d.chs[0]))} ${esc(i18n('sim.party.9'))}</span><span class="b" style="color:#6b6b6b">${esc(chName(d.chs[1]))} ${esc(i18n('sim.party.9'))}</span></span></div>` : '';
        const custom = (S.wiki.note || '').trim();
        const showNotes = notes.length || custom || legend;
        return `<div class="nbx2" style="--nb-frame:${esc(frame)};--nb-ffg:${ffg}">
            <div class="nb-head">
                <div class="nb-emblem">${d.emblem ? `<img src="${esc(d.emblem)}" alt="">` : emblemSvg(ffg)}</div><i class="nb-sep"></i>
                <div><div class="nb-nation">${esc(d.title)}</div><div class="nb-title">${esc(i18n('sim.history.80'))}</div></div>
            </div>
            <details class="nb-body" open><summary>${esc(i18n('sim.history.81'))}</summary>
                ${d.govName || d.period ? `<div class="nb-cab">${d.govName ? `<b>${esc(d.govName)}</b>` : ''}${d.period ? `<small>${esc(d.period)}</small>` : ''}</div>` : ''}
                ${d.gov.length ? group(d.gov.length > 1 ? esc(i18n('sim.history.82')) : esc(i18n('sim.district.163')), d.gov) + group(esc(i18n('sim.district.164')), d.opp) : group(esc(i18n('sim.history.83')), d.opp)}
                ${small.length ? `<div class="nb-small">${smallLabel}${smallMark ? `<sup>${smallMark}</sup>` : ''} ${seatBadge(smallSeats, '#7f7f7f')}</div>` : ''}
                <div class="nb-total">${esc(i18n('sim.history.84'))} ${seatBadge(d.totals, frame)}${vac.some(Boolean) ? ` <small>${esc(i18n('sim.history.85'))} ${vac.join(' | ')})</small>` : ''}</div>
                ${showNotes ? `<div class="nb-notes">${notes.map((t, i) => `<div>${i + 1}. ${esc(t)}</div>`).join('')}${custom ? `<div>※ ${esc(custom)}</div>` : ''}${legend}</div>` : ''}
            </details>
            ${wikiFoot()}
        </div>`;
    }
    // 꼬리줄 "정당 구분 (원내 · 원외)" — 눌러서 원내 구성 틀 · 원외정당 틀을 오간다
    function wikiFoot() {
        if (S.wiki.footer === false) return '';
        const b = (k, t) => `<button type="button" class="nb-fbtn${ui.wikiView === k ? ' on' : ''}" data-wview="${k}" title="${k === 'in' ? i18n('sim.history.86') : i18n('sim.history.87')}">${t}</button>`;
        return `<div class="nb-foot">${esc(i18n('sim.history.88'))}${b('in', esc(i18n('sim.history.89')))} · ${b('out', esc(i18n('sim.history.90')))})</div>`;
    }
    // 원외정당: 고른 원(양원이면 두 원 모두)에 의석이 없는 정당 (무소속 · 해산한 정당 제외)
    const outParties = d => parties.filter(p => p.ideologyId !== IND_ID && p.status !== 'dissolved' && d.chs.every(ch => seatsOf(p, ch) === 0));
    const inkFor = c => (fgFor(c) === '#fff' ? c : '#3d3d3d'); // 흰 칸 위 글자색 — 밝은 당색은 진한 회색으로
    function namuOutBox(d) {
        const frame = S.wiki.frame || '#2b3a67', ink = inkFor(frame);
        const outs = outParties(d);
        const cell = p => {
            const c = p.color || '#888';
            const logo = p.logoPhoto ? (p.logoBg === 'white' || p.logoBg === 'none' ? `<img class="nb-ologo" src="${esc(p.logoPhoto)}" alt="">` : `<span class="nb-ocard" style="background:${esc(c)}"><img class="nb-ologo" src="${esc(p.logoPhoto)}" alt=""></span>`) : '';
            return `<div class="nb-ocell">${logo}<div class="nb-oname" style="color:${esc(inkFor(c))}">${esc(p.name)}</div>${p.abbr ? `<div class="nb-oabbr" style="color:${esc(inkFor(c))}">(${esc(p.abbr)})</div>` : ''}</div>`;
        };
        const rows = [];
        for (let i = 0; i < outs.length; i += 3) {
            const chunk = outs.slice(i, i + 3);
            rows.push(`<div class="nb-orow">${chunk.map(cell).join('')}${'<div class="nb-ocell nb-oempty"></div>'.repeat(3 - chunk.length)}</div>`);
        }
        return `<div class="nbx2 nbx-out" style="--nb-frame:${esc(frame)};--nb-ink:${esc(ink)}">
            <div class="nb-ohead">
                ${d.emblem ? `<img class="nb-oflag" src="${esc(d.emblem)}" alt="">` : ''}
                <div class="nb-otitle">${esc(i18n('sim.history.204', { title: nationName() || d.title }))}</div>
            </div>
            <details class="nb-body" open><summary>${esc(i18n('sim.history.81'))}</summary>
                ${d.govName || d.period ? `<div class="nb-cab">${d.govName ? `<b>${esc(d.govName)}</b>` : ''}${d.period ? `<small>${esc(d.period)}</small>` : ''}</div>` : ''}
                ${rows.length ? rows.join('') : `<div class="nb-oempty-all">${esc(i18n('sim.history.93', { ch: d.mode === 'both' ? i18n('sim.history.92') : chName(d.mode) }))}<br><small>${esc(i18n('sim.history.94'))}</small></div>`}
            </details>
            ${wikiFoot()}
        </div>`;
    }
    function namuOutMarkup(d) {
        const frame = S.wiki.frame || '#2b3a67', ink = inkFor(frame);
        const B = "'''";
        const outs = outParties(d);
        const full = (bg, body) => `||<-3><bgcolor=${bg}> ${body} ||`;
        const lines = [];
        lines.push(`||<tablewidth=100%><tablebordercolor=${frame}><-3><bgcolor=#ffffff> {{{+2 {{{${ink} ${B}${i18n('sim.history.204', { title: nationName() || d.title })}${B}}}}}}} ||`);
        if (d.govName || d.period) lines.push(full('#dddddd', `${d.govName ? `${B}${d.govName}${B}` : ''}${d.govName && d.period ? '[br]' : ''}${d.period ? `{{{-1 ${d.period}}}}` : ''}`));
        for (let i = 0; i < outs.length; i += 3) {
            const chunk = outs.slice(i, i + 3);
            lines.push(chunk.map(p => {
                const c = inkFor(p.color || '#888');
                const file = p.logoPhoto ? i18n('sim.history.95', { name: p.name }) : '';
                return `||<bgcolor=#ffffff> ${file}{{{${c} ${B}${p.name}${B}${p.abbr ? `[br]${B}(${p.abbr})${B}` : ''}}}} `;
            }).join('') + '||<bgcolor=#f4f4f4> '.repeat(3 - chunk.length) + '||');
        }
        if (S.wiki.footer !== false) lines.push(full('#ffffff', i18n('sim.history.96', { B, B2: B })));
        return lines.join('\n');
    }
    // 나무위키 표 문법 — 6칸(2와 3의 공배수)을 기준으로 두 칸 줄은 <-3>, 세 칸 줄은 <-2>
    function namuMarkup(d) {
        const frame = S.wiki.frame || '#2b3a67', ffg = fgFor(frame);
        const B = "'''";
        const { notes, mark, smallMark } = wikiNotes(d);
        const chip = (bg, fg, txt) => `{{{#!wiki style="display:inline-block; background:${bg}; color:${fg}; padding:0 6px; border-radius:var(--m-radius-sm, 4px)"\n${B}${txt}${B}}}}`;
        const badge = (arr, c) => {
            const light = fgFor(c) !== '#fff', ink = light ? '#333' : c;
            return arr.length < 2 ? chip('#fff', ink, i18n('sim.history.77', { arr: arr[0] })) : chip(light ? '#555' : c, '#fff', i18n('sim.history.77', { arr: arr[0] })) + chip('#fff', ink, i18n('sim.history.77', { arr: arr[1] }));
        };
        const full = (bg, body) => `||<-6><bgcolor=${bg}> ${body} ||`;
        const lines = [];
        lines.push(`||<tablewidth=100%><tablebordercolor=${frame}><-6><bgcolor=${frame}> {{{${ffg} ${B}${d.title}${B}[br]{{{+2 ${B}${esc(i18n('sim.history.80'))}${B}}}}}}} ||`);
        if (d.govName || d.period) lines.push(full('#dddddd', `${d.govName ? `${B}${d.govName}${B}` : ''}${d.govName && d.period ? '[br]' : ''}${d.period ? `{{{-1 ${d.period}}}}` : ''}`));
        const group = (label, arr) => {
            if (!arr.length) return;
            lines.push(full('#dee5e5', `${B}${label}${B}`));
            splitRows(arr).forEach(row => {
                lines.push(row.map(p => {
                    const c = p.color || '#888', fg = fgFor(c);
                    const sup = mark.get(p.id) ? `[* ${notes[mark.get(p.id) - 1]}]` : '';
                    // 로고가 있으면 위키에 "정당 이름 로고.png"로 올린 그림을 쓴다
                    const file = i18n('sim.history.97', { name: p.name });
                    const logo = p.logoPhoto ? (p.logoBg === 'white' ? `{{{#!wiki style="display:inline-block; background:#fff; padding:4px 10px; border-radius:var(--m-radius-sm, 6px)"\n${file}}}}[br]` : `${file}[br]`) : '';
                    return `||<-${6 / row.length}><bgcolor=${c}> ${logo}{{{${fg} {{{+1 ${B}${p.name}${B}}}}}}}${sup}[br]${badge(d.seats(p), c)} `;
                }).join('') + '||');
            });
        };
        if (d.gov.length) { group(d.gov.length > 1 ? i18n('sim.history.82') : i18n('sim.district.163'), d.gov); group(i18n('sim.district.164'), d.opp); } else group(i18n('sim.history.83'), d.opp);
        const small = [...d.minor, ...d.ind];
        if (small.length) {
            const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
            lines.push(full('#808080', `{{{#fff ${B}${d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4')}${B}}}}${smallMark ? `[* ${notes[smallMark - 1]}]` : ''} ${badge(smallSeats, '#808080')}`));
        }
        lines.push(full(frame, `{{{${ffg} ${B}${i18n('sim.history.84')}${B}}}} ${badge(d.totals, frame)}`));
        const custom = (S.wiki.note || '').trim();
        if (custom || d.chs.length > 1) lines.push(full('#f2f2f2', `{{{-1 ${[custom ? `※ ${custom}` : '', d.chs.length > 1 ? chip('#666', '#fff', i18n('sim.history.99', { chs: chName(d.chs[0]) })) + chip('#fff', '#666', i18n('sim.history.99', { chs: chName(d.chs[1]) })) : ''].filter(Boolean).join('[br]')}}}}`));
        if (S.wiki.footer !== false) lines.push(full('#ffffff', i18n('sim.history.100', { B, B2: B })));
        return lines.join('\n');
    }
    // 오른쪽 시각 화면 "위키 틀" 탭 — 틀 미리보기
    function renderWikiPreview() {
        const wrap = document.getElementById('histWikiWrap');
        if (!wrap) return;
        if (!wikiModes().includes(ui.wikiChamber)) ui.wikiChamber = wikiModes()[0];
        const d = wikiData(ui.wikiChamber);
        wrap.innerHTML = `<div class="hist-wikiwrap">${ui.wikiView === 'out' ? namuOutBox(d) : namuBox(d)}</div>`;
        wrap.querySelectorAll('[data-wview]').forEach(b => { b.onclick = () => { ui.wikiView = b.dataset.wview; renderWikibox(); }; });
    }
    const wikiMarkupNow = () => { const d = wikiData(ui.wikiChamber); return ui.wikiView === 'out' ? namuOutMarkup(d) : namuMarkup(d); };
    function showWikiTab() {
        const btn = document.getElementById('dispTabWiki');
        if (btn) btn.style.display = '';
        try { switchDispTab('wiki'); } catch (e) { /* 시각 화면 없음 */ }
        renderWikiPreview();
    }
    // 왼쪽 의회 › 위키 틀 — 설정 · 문법 복사. 고친 내용은 오른쪽 "위키 틀" 탭에 바로 보인다
    function renderWikibox() {
        const box = document.getElementById('contentWikibox');
        renderWikiPreview();
        if (!box) return;
        const modes = wikiModes();
        if (!modes.includes(ui.wikiChamber)) ui.wikiChamber = modes[0];
        const d = wikiData(ui.wikiChamber);
        const auto = (() => { const pmn = pmName(); return pmn ? i18n('sim.history.72', { pmn }) : i18n('sim.history.101'); })();
        box.innerHTML = `<div class="hist-intro">${esc(i18n('sim.history.102'))}</div>
            ${modes.length > 1 ? `<div class="system-radio-group hist-tabs">${modes.map(c => `<button type="button" class="system-radio-btn ${ui.wikiChamber === c ? 'active' : ''}" data-wch="${c}">${esc(c === 'both' ? esc(i18n('sim.history.103')) : chName(c))}</button>`).join('')}</div>` : ''}
            <div class="system-radio-group hist-tabs">${[['in', esc(i18n('sim.history.80'))], ['out', esc(i18n('sim.history.104'))]].map(([k, t]) => `<button type="button" class="system-radio-btn ${ui.wikiView === k ? 'active' : ''}" data-wv="${k}">${t}</button>`).join('')}</div>
            ${ui.wikiChamber === 'both' ? `<div class="hist-dim hist-small" style="margin:-4px 0 8px">${esc(i18n('sim.history.105'))}${esc(chName('senate'))} | ${esc(chName('house'))}${esc(i18n('sim.history.106'))}</div>` : ''}
            <div class="hist-actions">
                <button type="button" class="hist-btn primary" data-act="copy">${esc(i18n('sim.history.107'))}</button>
                <button type="button" class="hist-btn" data-act="showwiki">${esc(i18n('sim.history.53'))}</button>
                <button type="button" class="hist-btn" data-act="img">${esc(i18n('sim.history.108'))}</button>
            </div>
            <div class="hist-card hist-wk-form">
                <div class="hist-card-head"><b>${esc(i18n('sim.history.109'))}</b></div>
                <div class="hist-field"><span>${esc(i18n('sim.history.110'))}</span><input type="text" data-w="title" value="${esc(S.wiki.title || '')}" placeholder="${esc(d.title)}"></div>
                <div class="hist-field"><span>${esc(i18n('sim.history.111'))}</span><input type="color" data-w="frame" value="${esc(S.wiki.frame || '#2b3a67')}"><button type="button" class="hist-btn" data-frame="#ffffff">${esc(i18n('sim.party.29'))}</button><button type="button" class="hist-btn" data-frame="#2b3a67">${esc(i18n('sim.history.112'))}</button></div>
                <div class="hist-card-head" style="margin-top:10px"><b>${esc(i18n('sim.contentSystem.9'))}</b></div>
                <div class="hist-field"><span>${esc(i18n('sim.contentDate.11'))}</span><input type="text" data-w="govName" value="${esc(S.wiki.govName || '')}" placeholder="${esc(auto)}"></div>
                <div class="hist-field"><span>${esc(i18n('sim.history.113'))}</span><input type="text" data-w="termStart" value="${esc(S.wiki.termStart || '')}" placeholder="${esc(i18n('sim.history.114'))}"><span>~</span><input type="text" data-w="termEnd" value="${esc(S.wiki.termEnd || '')}" placeholder="${esc(i18n('sim.history.115'))}"></div>
                <div class="hist-card-head" style="margin-top:10px"><b>${esc(i18n('sim.history.116'))}</b></div>
                <div class="hist-field"><span>${esc(i18n('sim.history.117'))}</span><input type="number" min="0" data-w="groupMin" value="${Number(S.wiki.groupMin) || 0}" style="width:5em"><span class="hist-dim">${esc(i18n('sim.history.118'))}</span></div>
                <div class="hist-field"><span>${esc(i18n('sim.history.119'))}</span><input type="text" data-w="note" value="${esc(S.wiki.note || '')}" placeholder="${esc(i18n('sim.history.120'))}"></div>
                <label class="hist-field" style="cursor:pointer"><input type="checkbox" data-w="footer" ${S.wiki.footer === false ? '' : 'checked'}><span>${esc(i18n('sim.history.121'))}</span></label>
                <div class="hist-dim hist-small">${esc(i18n('sim.history.122'))}</div>
            </div>
            <details class="hist-fold"><summary>${esc(i18n('sim.history.123'))}</summary><textarea class="hist-markup" readonly>${esc(wikiMarkupNow())}</textarea><div class="hist-dim hist-small">${esc(i18n('sim.history.124'))}</div></details>`;
        box.querySelectorAll('[data-wch]').forEach(b => { b.onclick = () => { ui.wikiChamber = b.dataset.wch; renderWikibox(); showWikiTab(); }; });
        box.querySelectorAll('[data-wv]').forEach(b => { b.onclick = () => { ui.wikiView = b.dataset.wv; renderWikibox(); showWikiTab(); }; });
        box.querySelectorAll('[data-w]').forEach(i => {
            const k = i.dataset.w;
            const apply = () => { S.wiki[k] = i.type === 'checkbox' ? i.checked : k === 'groupMin' ? Math.max(0, Number(i.value) || 0) : i.value.trim(); };
            if (i.type === 'text' || i.type === 'color') i.oninput = () => { apply(); renderWikiPreview(); };
            i.onchange = () => { apply(); renderWikibox(); };
        });
        box.querySelectorAll('[data-frame]').forEach(b => { b.onclick = () => { S.wiki.frame = b.dataset.frame; renderWikibox(); }; });
        box.querySelector('[data-act="showwiki"]').onclick = showWikiTab;
        box.querySelector('[data-act="copy"]').onclick = async () => {
            const text = wikiMarkupNow();
            try { await navigator.clipboard.writeText(text); showCustomAlert(i18n('sim.history.125')); }
            catch (e) { const ta = box.querySelector('.hist-markup'); if (ta) { ta.closest('details').open = true; ta.select(); } showCustomAlert(i18n('sim.history.126')); }
        };
        box.querySelector('[data-act="img"]').onclick = () => {
            const url = hemicycleImage(d.main, 600);
            if (!url) { showCustomAlert(i18n('sim.history.127')); return; }
            const a = document.createElement('a');
            a.href = url; a.download = `${(d.title || 'hemicycle').replace(/[\\/:*?"<>|]/g, '_')}.png`;
            document.body.appendChild(a); a.click(); a.remove();
        };
    }

    // ================= 세계 › 진영 =================
    //   S.blocs: [{ id, name, color, desc, ideologies:[{ id, name }] }] — 국가 순위의 국가마다 진영 · 하위 이념을 고른다
    function defaultBlocs() {
        const mk = (id, name, color, desc, ideos) => ({ id, name, color, desc, ideologies: ideos.map(n => ({ id: uid(), name: n })) });
        return [
            mk('west', i18n('sim.history.128'), '#3b82f6', i18n('sim.history.129'), [i18n('sim.history.130'), i18n('sim.auto.12'), i18n('sim.history.131'), i18n('sim.history.132')]),
            mk('east', i18n('sim.history.133'), '#dc2626', i18n('sim.history.134'), [i18n('sim.history.135'), i18n('sim.history.136'), i18n('sim.history.137'), i18n('sim.history.138')]),
            mk('nonaligned', i18n('sim.history.139'), '#a3a3a3', i18n('sim.history.140'), [i18n('sim.history.141'), i18n('sim.history.142'), i18n('sim.history.143')]),
            mk('other', i18n('sim.history.144'), '#a16207', '', []),
        ];
    }
    const blocOf = k => S.blocs.find(b => b.id === k) || { id: '', name: i18n('sim.history.145'), color: '#777', ideologies: [] };
    const ideoOf = (b, id) => (b.ideologies || []).find(x => x.id === id) || null;
    function renderBlocs() {
        const box = document.getElementById('contentBlocs');
        if (!box) return;
        const rows = S.ranking.rows;
        const total = Math.max(1, rows.length);
        const members = b => rows.filter(r => r.bloc === b.id);
        const unassigned = rows.filter(r => !S.blocs.some(b => b.id === r.bloc));
        box.innerHTML = `<div class="hist-intro">${esc(i18n('sim.history.146'))}</div>
            <div class="hist-card">
                <div class="hist-card-head"><b>${esc(i18n('sim.history.147'))}</b><span class="hist-dim">${esc(i18n('sim.history.148', { count: rows.length }))}</span></div>
                <div class="hist-bloc-bar">${S.blocs.map(b => { const n = members(b).length; return n ? `<span style="width:${n / total * 100}%;background:${esc(b.color)}" title="${esc(b.name)} ${esc(i18n('sim.history.countries', { count: n }))}"></span>` : ''; }).join('')}${unassigned.length ? `<span style="width:${unassigned.length / total * 100}%;background:#777" title="${esc(i18n('sim.history.unassignedTip', { count: unassigned.length }))}"></span>` : ''}</div>
                <div class="hist-legend">${S.blocs.map(b => `<span>${dotHtml(b.color)}${esc(b.name)} ${members(b).length}</span>`).join('')}${unassigned.length ? `<span>${dotHtml('#777')}${esc(i18n('sim.history.145'))} ${unassigned.length}</span>` : ''}</div>
            </div>
            ${S.blocs.map(b => {
                const ms = members(b).slice().sort((x, y) => (Number(y.score) || 0) - (Number(x.score) || 0));
                return `<div class="hist-bloc" style="--bloc:${esc(b.color)}">
                    <div class="hist-bloc-head">
                        <input type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '#888888')}" data-bc="${esc(b.id)}" title="${esc(i18n('sim.history.149'))}">
                        <input type="text" class="hist-bloc-name" value="${esc(b.name)}" data-bn="${esc(b.id)}" placeholder="${esc(i18n('sim.history.150'))}">
                        <button data-ic type="button" class="hist-x" data-bdel="${esc(b.id)}" title="${esc(i18n('sim.history.151'))}">✕</button>
                    </div>
                    <input type="text" class="hist-bloc-desc" value="${esc(b.desc || '')}" data-bd="${esc(b.id)}" placeholder="${esc(i18n('sim.history.152'))}">
                    <div class="hist-sub-title">${esc(i18n('sim.history.153'))}</div>
                    <div class="hist-chips">${(b.ideologies || []).map(x => `<span class="hist-ichip">${esc(x.name)} <small>${rows.filter(r => r.bloc === b.id && r.ideo === x.id).length || ''}</small><button data-ic type="button" data-idel="${esc(b.id)}|${esc(x.id)}" title="${esc(i18n('sim.history.60'))}">✕</button></span>`).join('') || `<span class="hist-dim">${esc(i18n('sim.contentVote.16'))}</span>`}</div>
                    <div class="hist-succ-row"><input type="text" placeholder="${esc(i18n('sim.history.154'))}" data-iadd="${esc(b.id)}"><button type="button" class="hist-btn" data-iaddbtn="${esc(b.id)}">${esc(i18n('sim.contentTerritory.3'))}</button></div>
                    <div class="hist-dim hist-small">${esc(i18n('sim.history.155'))} ${ms.length ? ms.map(r => esc(rowName(r))).join(', ') : esc(i18n('sim.contentVote.16'))}</div>
                </div>`;
            }).join('')}
            <div class="hist-actions"><button type="button" class="hist-btn primary" data-act="addbloc">${esc(i18n('sim.history.156'))}</button><button type="button" class="hist-btn" data-act="resetblocs">${esc(i18n('sim.history.157'))}</button></div>`;
        const B = id => S.blocs.find(b => b.id === id);
        box.querySelectorAll('[data-bc]').forEach(i => { i.onchange = () => { const b = B(i.dataset.bc); if (b) { b.color = i.value; renderBlocs(); renderRanking(); } }; });
        box.querySelectorAll('[data-bn]').forEach(i => { i.onchange = () => { const b = B(i.dataset.bn); if (b) { b.name = i.value.trim() || b.name; renderBlocs(); renderRanking(); } }; });
        box.querySelectorAll('[data-bd]').forEach(i => { i.onchange = () => { const b = B(i.dataset.bd); if (b) b.desc = i.value.trim(); }; });
        box.querySelectorAll('[data-bdel]').forEach(btn => {
            btn.onclick = () => {
                const b = B(btn.dataset.bdel); if (!b) return;
                const n = members(b).length;
                showCustomConfirm(i18n('sim.history.159', { name: b.name, v: n ? ("\n" + i18n('sim.history.158', { v: n })) : '' }), () => {
                    S.blocs = S.blocs.filter(x => x !== b);
                    S.ranking.rows.forEach(r => { if (r.bloc === b.id) { r.bloc = ''; r.ideo = ''; } });
                    renderBlocs(); renderRanking();
                });
            };
        });
        const addIdeo = id => {
            const inp = box.querySelector(`[data-iadd="${CSS.escape(id)}"]`), b = B(id);
            const name = inp ? inp.value.trim() : '';
            if (!b || !name) return;
            (b.ideologies = b.ideologies || []).push({ id: uid(), name });
            renderBlocs(); renderRanking();
        };
        box.querySelectorAll('[data-iaddbtn]').forEach(btn => { btn.onclick = () => addIdeo(btn.dataset.iaddbtn); });
        box.querySelectorAll('[data-iadd]').forEach(inp => { inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addIdeo(inp.dataset.iadd); } }; });
        box.querySelectorAll('[data-idel]').forEach(btn => {
            btn.onclick = () => {
                const [bid, iid] = btn.dataset.idel.split('|'); const b = B(bid); if (!b) return;
                b.ideologies = (b.ideologies || []).filter(x => x.id !== iid);
                S.ranking.rows.forEach(r => { if (r.bloc === bid && r.ideo === iid) r.ideo = ''; });
                renderBlocs(); renderRanking();
            };
        });
        box.querySelector('[data-act="addbloc"]').onclick = () => {
            const palette = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#14b8a6', '#6366f1'];
            S.blocs.push({ id: uid(), name: i18n('sim.history.160', { blocs: S.blocs.length + 1 }), color: palette[S.blocs.length % palette.length], desc: '', ideologies: [] });
            renderBlocs(); renderRanking();
        };
        box.querySelector('[data-act="resetblocs"]').onclick = () => showCustomConfirm(i18n('sim.history.161'), () => {
            S.blocs = defaultBlocs();
            S.ranking.rows.forEach(r => { if (!S.blocs.some(b => b.id === r.bloc)) r.bloc = ''; r.ideo = ''; });
            renderBlocs(); renderRanking();
        });
    }

    // ================= 세계 › 국가 순위 — 냉전 국가 순위 (꾸밈용) =================
    // selfName: 우리나라 이름 — 목록에 있는 나라(예: 서독 튜토리얼의 "독일연방공화국")면 그 줄을 우리나라 줄이 대신한다 (같은 나라가 두 번 나오지 않게)
    // (처음 읽힐 때 fresh()가 이름 없이 부르므로, 이름이 있을 때만 아래쪽 FLAG_BY_NAME을 쓴다)
    function defaultRanking(selfName) {
        const rows = [
            [i18n('sim.history.162'), '🇺🇸', 'west', 100], [i18n('sim.history.163'), '☭', 'east', 96], [i18n('sim.history.164'), '🇩🇪', 'west', 74], [i18n('sim.history.165'), '🇯🇵', 'west', 72], [i18n('sim.history.166'), '🇬🇧', 'west', 70],
            [i18n('sim.history.167'), '🇫🇷', 'west', 68], [i18n('sim.history.168'), '🇨🇳', 'east', 62], [i18n('sim.history.169'), '⚒', 'east', 52], [i18n('sim.history.170'), '🇮🇳', 'nonaligned', 46], [i18n('sim.history.171'), '★', 'nonaligned', 40],
        ].map(([name, flag, bloc, score]) => ({ id: uid(), name, flag, flagKey: '', flagImg: '', bloc, ideo: '', score, prevRank: null, self: false }));
        const selfKey = selfName ? FLAG_BY_NAME[selfName] : null;
        const twin = selfKey ? rows.find(r => FLAG_BY_NAME[r.name] === selfKey) : null;
        if (twin) rows.splice(rows.indexOf(twin), 1);
        rows.push({ id: uid(), name: '', flag: '', bloc: twin ? twin.bloc : 'west', score: twin ? twin.score : 50, prevRank: null, self: true });
        return { title: i18n('sim.history.172'), rows };
    }
    const rowName = r => (r.self ? (nationName() || i18n('sim.history.173')) : r.name);
    const ranked = () => S.ranking.rows.slice().sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));
    // 기본 국기 — 간단히 그린 SVG (이모지 국기는 Windows에서 글자로만 보여서). 직접 올린 그림(flagImg)이 있으면 그쪽을 쓴다
    const star = (cx, cy, r, fill, rot = -90) => `<polygon fill="${fill}" points="${Array.from({ length: 10 }, (_, i) => { const a = (rot + i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.4 : r; return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`; }).join(' ')}"/>`;
    const hband = cols => cols.map((c, i) => `<rect y="${i * 20 / cols.length}" width="30" height="${20 / cols.length + 0.05}" fill="${c}"/>`).join('');
    const vband = cols => cols.map((c, i) => `<rect x="${i * 10}" width="10.05" height="20" fill="${c}"/>`).join('');
    const FLAG_SVG = {
        us: () => `${Array.from({ length: 13 }, (_, i) => `<rect y="${i * 20 / 13}" width="30" height="${20 / 13 + 0.05}" fill="${i % 2 ? '#fff' : '#b22234'}"/>`).join('')}<rect width="12" height="10.77" fill="#3c3b6e"/>${Array.from({ length: 20 }, (_, i) => `<circle cx="${1.2 + (i % 5) * 2.4 + (Math.floor(i / 5) % 2) * 1.2}" cy="${1.3 + Math.floor(i / 5) * 2.6}" r=".45" fill="#fff"/>`).join('')}`,
        su: () => `<rect width="30" height="20" fill="#cc0000"/>${star(5.5, 2.6, 1.1, 'none')}<polygon points="5.5,1.4 5.85,2.3 6.8,2.3 6.05,2.85 6.35,3.75 5.5,3.2 4.65,3.75 4.95,2.85 4.2,2.3 5.15,2.3" fill="none" stroke="#ffd700" stroke-width=".3"/><path d="M4.2 7.6 A2.2 2.2 0 1 0 7.4 4.6" fill="none" stroke="#ffd700" stroke-width=".8"/><path d="M4 4.6 L7.6 8.2" stroke="#ffd700" stroke-width=".8"/><rect x="3.4" y="4" width="1.6" height=".8" fill="#ffd700" transform="rotate(45 4.2 4.4)"/>`,
        de: () => hband(['#000', '#dd0000', '#ffce00']),
        jp: () => `<rect width="30" height="20" fill="#fff"/><circle cx="15" cy="10" r="6" fill="#bc002d"/>`,
        gb: () => `<rect width="30" height="20" fill="#012169"/><path d="M0 0 L30 20 M30 0 L0 20" stroke="#fff" stroke-width="4"/><path d="M0 0 L30 20 M30 0 L0 20" stroke="#c8102e" stroke-width="1.4"/><path d="M15 0 V20 M0 10 H30" stroke="#fff" stroke-width="6"/><path d="M15 0 V20 M0 10 H30" stroke="#c8102e" stroke-width="3.4"/>`,
        fr: () => vband(['#002395', '#fff', '#ed2939']),
        cn: () => `<rect width="30" height="20" fill="#de2910"/>${star(5, 5, 3, '#ffde00')}${star(10, 2, 1, '#ffde00', -60)}${star(12, 4, 1, '#ffde00', -75)}${star(12, 7, 1, '#ffde00', -100)}${star(10, 9, 1, '#ffde00', -120)}`,
        dd: () => `${hband(['#000', '#dd0000', '#ffce00'])}<circle cx="15" cy="10" r="3.6" fill="#ffce00" stroke="#7a4b00" stroke-width=".4"/><path d="M13.2 10.6 L15 8 L16.8 10.6 M15 8 V12" stroke="#000" stroke-width=".7" fill="none"/>`,
        in: () => `${hband(['#ff9933', '#fff', '#138808'])}<circle cx="15" cy="10" r="2.3" fill="none" stroke="#000080" stroke-width=".5"/><circle cx="15" cy="10" r=".5" fill="#000080"/>`,
        yu: () => `${hband(['#003893', '#fff', '#de0000'])}${star(15, 10, 4.6, '#fcd116')}${star(15, 10, 4, '#de0000')}`,
    };
    const FLAG_BY_NAME = { '미합중국': 'us', '미국': 'us', '소비에트 연방': 'su', '소련': 'su', '서독': 'de', '독일': 'de', '독일연방공화국': 'de', 'West Germany': 'de', 'Federal Republic of Germany': 'de', '일본': 'jp', '영국': 'gb', '프랑스': 'fr', '중화인민공화국': 'cn', '중국': 'cn', '동독': 'dd', '인도': 'in', '유고슬라비아': 'yu' };
    const flagCache = {};
    const builtinFlag = key => {
        if (!FLAG_SVG[key]) return '';
        if (!flagCache[key]) flagCache[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20" width="30" height="20">${FLAG_SVG[key]()}</svg>`);
        return flagCache[key];
    };
    function flagSrc(r) {
        if (r.self) return (typeof nationFlag !== 'undefined' && nationFlag) || '';
        return r.flagImg || builtinFlag(r.flagKey || FLAG_BY_NAME[String(r.name || '').trim()]);
    }
    function flagHtml(r) {
        const src = flagSrc(r);
        if (src) return `<img class="hist-rk-flagimg" src="${esc(src)}" alt="">`;
        return `<span class="hist-rk-flag">${esc(r.flag || '🏳')}</span>`;
    }
    // 올린 그림은 90×60 안으로 줄여 저장 (세이브가 커지지 않게)
    function shrinkImage(file, done) {
        const rd = new FileReader();
        rd.onload = ev => {
            const img = new Image();
            img.onload = () => {
                const k = Math.min(1, 90 / img.width, 60 / img.height);
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                try { done(c.toDataURL('image/png')); } catch (e) { done(ev.target.result); }
            };
            img.onerror = () => done(ev.target.result);
            img.src = ev.target.result;
        };
        rd.readAsDataURL(file);
    }
    // 오른쪽 시각 화면 "국가 순위" 탭 — 보는 화면 (꾸밈용 순위표)
    function renderRankBoard() {
        const wrap = document.getElementById('histRankWrap');
        if (!wrap) return;
        const list = ranked();
        const counts = S.blocs.map(b => [b, S.ranking.rows.filter(r => r.bloc === b.id).length]);
        const title = document.getElementById('histRankTitle');
        if (title) title.textContent = S.ranking.title || i18n('sim.history.172');
        wrap.innerHTML = list.length ? `<div class="hist-rk">
                <div class="hist-rk-title">${esc(S.ranking.title || i18n('sim.history.172'))}</div>
                <div class="hist-rk-blocs">${counts.map(([b, n]) => (n ? `<span><i style="background:${esc(b.color)}"></i>${esc(b.name)} ${n}</span>` : '')).join('')}</div>
                ${list.map((r, i) => {
                    const rank = i + 1, b = blocOf(r.bloc);
                    const mv = r.prevRank ? r.prevRank - rank : 0;
                    const ideo = ideoOf(b, r.ideo);
                    return `<div class="hist-rk-row${r.self ? ' self' : ''}" style="--bloc:${esc(b.color)}" title="${esc(b.name)}${ideo ? ' · ' + esc(ideo.name) : ''}">
                        <span class="hist-rk-no">${rank}</span>${flagHtml(r)}
                        <span class="hist-rk-name">${esc(rowName(r))}${ideo ? `<small class="hist-rk-ideo">${esc(ideo.name)}</small>` : ''}</span>
                        <span class="hist-rk-bar"><span style="width:${Math.max(2, Math.min(100, Number(r.score) || 0))}%"></span></span>
                        <span class="hist-rk-score">${Number(r.score) || 0}</span>
                        <span class="hist-rk-mv ${mv > 0 ? 'up' : mv < 0 ? 'down' : ''}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : r.prevRank ? '–' : ''}</span>
                    </div>`;
                }).join('')}
            </div>` : `<div class="hist-empty"><div class="hist-empty-icon">🌐</div>${esc(i18n('sim.history.174'))}<br>${esc(i18n('sim.history.175'))}</div>`;
    }
    function showRankTab() {
        const btn = document.getElementById('dispTabRanking');
        if (btn) btn.style.display = '';
        try { switchDispTab('ranking'); } catch (e) { /* 시각 화면 없음 */ }
        renderRankBoard();
    }
    // 왼쪽 세계 › 국가 순위 — 고치는 화면. 입력하는 동안은 오른쪽 순위표만 바로 다시 그리고,
    // 왼쪽 목록은 입력을 마쳤을 때(또는 ± 연타가 멈췄을 때) 순위대로 다시 줄 세운다 (쓰는 중에 줄이 움직이지 않게)
    let rankResort = 0;
    function renderRanking() {
        const box = document.getElementById('contentRanking');
        renderRankBoard();
        if (!box) return;
        clearTimeout(rankResort);
        const list = ranked();
        const blocOpts = r => `${S.blocs.map(b => `<option value="${esc(b.id)}" ${r.bloc === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}<option value="" ${S.blocs.some(b => b.id === r.bloc) ? '' : 'selected'}>${esc(i18n('sim.history.145'))}</option>`;
        const ideoOpts = r => `<option value="">${esc(i18n('sim.history.176'))}</option>${blocOf(r.bloc).ideologies.map(x => `<option value="${esc(x.id)}" ${r.ideo === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
        box.innerHTML = `<div class="hist-intro">${esc(i18n('sim.history.177'))}</div>
            <div class="hist-card hist-re-head">
                <div class="hist-field"><span>${esc(i18n('sim.history.110'))}</span><input type="text" data-rt="title" value="${esc(S.ranking.title)}" placeholder="${esc(i18n('sim.history.172'))}"></div>
                <div class="hist-actions">
                    <button type="button" class="hist-btn primary" data-act="addrow">${esc(i18n('sim.history.179'))}</button>
                    <button type="button" class="hist-btn" data-act="mark" title="${esc(i18n('sim.history.178'))}">${esc(i18n('sim.history.180'))}</button>
                    <button type="button" class="hist-btn" data-act="showrank">${esc(i18n('sim.history.53'))}</button>
                    <button type="button" class="hist-btn" data-act="reset">${esc(i18n('sim.history.181'))}</button>
                </div>
            </div>
            <div class="hist-re-hint">${esc(i18n('sim.history.182'))}</div>
            <div class="hist-re-list">
            ${list.map((r, i) => {
                const b = blocOf(r.bloc);
                return `<div class="hist-re-row${r.self ? ' self' : ''}" style="--bloc:${esc(b.color)}" data-row="${r.id}">
                    <span class="hist-re-no">${i + 1}</span>
                    ${r.self ? `<span class="hist-re-flag self" title="${esc(i18n('sim.history.183'))}">${flagHtml(r)}</span>` : `<label class="hist-re-flag" title="${esc(i18n('sim.history.184'))}">${flagHtml(r)}<input type="file" accept="image/*" data-rflag="${r.id}" hidden>${r.flagImg ? `<button data-ic type="button" class="hist-re-unflag" data-unflag="${r.id}" title="${esc(i18n('sim.history.185'))}">✕</button>` : ''}</label>`}
                    <input type="text" class="hist-re-name" data-rf="name" data-id="${r.id}" value="${esc(r.self ? rowName(r) : r.name)}" ${r.self ? `disabled title="${esc(i18n('sim.history.186'))}"` : `placeholder="${esc(i18n('sim.history.187'))}"`}>
                    <span class="hist-re-score"><button data-ic type="button" data-step="-1" data-id="${r.id}" title="${esc(i18n('sim.history.188'))}">➖</button><input type="number" data-rf="score" data-id="${r.id}" value="${Number(r.score) || 0}" min="0" max="999"><button data-ic type="button" data-step="1" data-id="${r.id}" title="${esc(i18n('sim.history.189'))}">➕</button></span>
                    ${r.self ? `<span class="hist-re-me" title="${esc(i18n('sim.history.190'))}">★</span>` : `<button data-ic type="button" class="hist-x" data-rdel="${r.id}" title="${esc(i18n('sim.history.60'))}">✕</button>`}
                    <span class="hist-re-meta">
                        <select data-rf="bloc" data-id="${r.id}" title="${esc(i18n('sim.history.191'))}">${blocOpts(r)}</select>
                        <select data-rf="ideo" data-id="${r.id}" title="${esc(i18n('sim.history.153'))}" ${b.ideologies.length ? '' : 'disabled'}>${ideoOpts(r)}</select>
                    </span>
                </div>`;
            }).join('')}
            </div>`;
        const at = id => S.ranking.rows.find(x => x.id === id);
        const resortSoon = () => { clearTimeout(rankResort); rankResort = setTimeout(renderRanking, 900); };
        box.querySelectorAll('[data-rf]').forEach(i => {
            const f = i.dataset.rf;
            const apply = () => {
                const r = at(i.dataset.id); if (!r) return false;
                if (f === 'name' && !r.flagKey && FLAG_BY_NAME[r.name]) r.flagKey = FLAG_BY_NAME[r.name]; // 이름을 바꿔도 기본 국기는 그대로
                r[f] = f === 'score' ? Math.max(0, Math.min(999, Number(i.value) || 0)) : i.value.trim();
                return r;
            };
            // 이름 · 점수는 치는 대로 오른쪽 순위표에 반영
            if (f === 'name' || f === 'score') i.oninput = () => { if (apply()) renderRankBoard(); };
            i.onchange = () => {
                const r = apply(); if (!r) return;
                if (f === 'bloc') r.ideo = '';
                renderRanking();
                if (f === 'bloc') renderBlocs();
            };
        });
        box.querySelectorAll('[data-step]').forEach(b => {
            b.onclick = () => {
                const r = at(b.dataset.id); if (!r) return;
                r.score = Math.max(0, Math.min(999, (Number(r.score) || 0) + Number(b.dataset.step)));
                const inp = box.querySelector(`input[data-rf="score"][data-id="${r.id}"]`);
                if (inp) inp.value = r.score;
                renderRankBoard();
                resortSoon();
            };
        });
        box.querySelectorAll('[data-rflag]').forEach(i => {
            i.onchange = () => { const f = i.files && i.files[0]; const r = at(i.dataset.rflag); if (!f || !r) return; shrinkImage(f, url => { r.flagImg = url; renderRanking(); }); };
        });
        box.querySelectorAll('[data-unflag]').forEach(b => { b.onclick = e => { e.preventDefault(); e.stopPropagation(); const r = at(b.dataset.unflag); if (r) { r.flagImg = ''; renderRanking(); } }; });
        const titleIn = box.querySelector('[data-rt="title"]');
        titleIn.oninput = () => { S.ranking.title = titleIn.value.trim(); renderRankBoard(); };
        box.querySelectorAll('[data-rdel]').forEach(b => {
            b.onclick = () => {
                const r = at(b.dataset.rdel); if (!r) return;
                // 영토 직접 수정이 잠긴 시나리오에서는 국가를 지워 영토를 미배정으로 만드는 길도 막는다 (js/campaign.js lockReason)
                const locked = window.HemiCampaign && window.HemiCampaign.lockReason && window.HemiCampaign.lockReason('worldMap');
                if (locked && !r.self && window.HemiWorldMap && window.HemiWorldMap.state && Object.values(window.HemiWorldMap.state.owners).includes(String(r.id))) { showCustomAlert(locked + ("\n" + i18n('sim.history.192'))); return; }
                showCustomConfirm(i18n('sim.history.193', { r: rowName(r) }), () => { S.ranking.rows = S.ranking.rows.filter(x => x.id !== r.id); renderRanking(); renderBlocs(); });
            };
        });
        box.querySelector('[data-act="addrow"]').onclick = () => {
            const r = { id: uid(), name: i18n('sim.history.194'), flag: '🏳', flagKey: '', flagImg: '', bloc: (S.blocs[S.blocs.length - 1] || {}).id || '', ideo: '', score: 30, prevRank: null, self: false };
            S.ranking.rows.push(r);
            renderRanking(); renderBlocs();
            const inp = box.querySelector(`input[data-rf="name"][data-id="${r.id}"]`);
            if (inp) { inp.focus(); inp.select(); inp.scrollIntoView({ block: 'nearest' }); }
        };
        box.querySelector('[data-act="mark"]').onclick = () => { ranked().forEach((r, i) => { r.prevRank = i + 1; }); renderRanking(); };
        box.querySelector('[data-act="showrank"]').onclick = showRankTab;
        box.querySelector('[data-act="reset"]').onclick = () => showCustomConfirm(i18n('sim.history.195'), () => { S.ranking = defaultRanking(nationName()); renderRanking(); renderBlocs(); });
    }

    // ================= 탭 =================
    function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
    function addTab(mainId, afterId, main, sub, id, label) {
        const host = document.getElementById(mainId);
        const bar = host && host.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        const btn = el(`<button class="sub-tab-btn" onclick="switchSubTab('${main}','${sub}')" id="subTab${id}">${label}</button>`);
        const after = afterId && document.getElementById(afterId);
        if (after && after.nextSibling) bar.insertBefore(btn, after.nextSibling); else bar.appendChild(btn);
        host.appendChild(el(`<div id="content${id}" class="sub-tab-content"></div>`));
    }
    addTab('mainContentSetup', 'subTabList', 'setup', 'timeline', 'Timeline', i18n('sim.history.196'));
    // 오른쪽 시각 화면 탭 "세력 변화" — 정당 역사 도표 (아래로 스크롤)
    (function addDispTab() {
        const after = document.getElementById('dispTabRegion') || document.getElementById('dispTabCabinet');
        if (!after) return;
        const btn = el(`<button class="disp-tab-btn" id="dispTabTimeline" data-tab="timeline" onclick="switchDispTab('timeline')" style="display:none;"><span class="disp-tab-label">${esc(i18n('sim.history.196'))}</span><span data-ic class="disp-tab-close" onclick="event.stopPropagation();closeDispTab('timeline')">✕</span></button>`);
        after.parentElement.insertBefore(btn, after.nextSibling);
        const ref = document.getElementById('dispPanelRegion') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(el(`<div class="disp-panel" id="dispPanelTimeline"><div class="chamber-box hist-hist-box">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><h3 style="margin:0;border:none;padding:0;"><span class="tno-prompt">&gt; </span><span id="histHistTitle">${esc(i18n('sim.history.196'))}</span></h3></div>
            <div id="histHistWrap"></div></div></div>`), ref.nextSibling);
    })();
    // 오른쪽 시각 화면 탭 "국가 순위" — 세계 › 국가 순위에서 고친 순위표를 크게 본다
    (function addRankDispTab() {
        const after = document.getElementById('dispTabTimeline') || document.getElementById('dispTabCabinet');
        if (!after) return;
        after.parentElement.insertBefore(el(`<button class="disp-tab-btn" id="dispTabRanking" data-tab="ranking" onclick="switchDispTab('ranking')" style="display:none;"><span class="disp-tab-label">${esc(i18n('sim.history.197'))}</span><span data-ic class="disp-tab-close" onclick="event.stopPropagation();closeDispTab('ranking')">✕</span></button>`), after.nextSibling);
        const ref = document.getElementById('dispPanelTimeline') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(el(`<div class="disp-panel" id="dispPanelRanking"><div class="chamber-box hist-rank-box">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><h3 style="margin:0;border:none;padding:0;"><span class="tno-prompt">&gt; </span><span id="histRankTitle">${esc(i18n('sim.history.197'))}</span></h3></div>
            <div id="histRankWrap"></div></div></div>`), ref.nextSibling);
    })();
    // 오른쪽 시각 화면 탭 "위키 틀" — 원내 구성 틀 미리보기
    (function addWikiDispTab() {
        const after = document.getElementById('dispTabTimeline') || document.getElementById('dispTabCabinet');
        if (!after) return;
        after.parentElement.insertBefore(el(`<button class="disp-tab-btn" id="dispTabWiki" data-tab="wiki" onclick="switchDispTab('wiki')" style="display:none;"><span class="disp-tab-label">${esc(i18n('sim.history.198'))}</span><span data-ic class="disp-tab-close" onclick="event.stopPropagation();closeDispTab('wiki')">✕</span></button>`), after.nextSibling);
        const ref = document.getElementById('dispPanelTimeline') || document.getElementById('dispPanelCabinet');
        if (!ref) return;
        ref.parentElement.insertBefore(el(`<div class="disp-panel" id="dispPanelWiki"><div class="chamber-box">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;"><h3 style="margin:0;border:none;padding:0;"><span class="tno-prompt">&gt; </span>${esc(i18n('sim.history.198'))}</h3></div>
            <div id="histWikiWrap"></div></div></div>`), ref.nextSibling);
    })();
    addTab('mainContentSetup', 'subTabTimeline', 'setup', 'wikibox', 'Wikibox', i18n('sim.history.198'));
    // 세계 (1.6.5) — 국가 아래 새 메인 메뉴: 국가 순위 · 진영
    (function addWorldMain() {
        const nationBtn = document.getElementById('mainTabNation'), nationContent = document.getElementById('mainContentNation');
        if (!nationBtn || !nationContent) return;
        // 경제 — 자리 · 색만 잡아 둔 잠긴 메뉴 (국가 다음, 세계 앞). 누르면 안내만 뜬다
        const eco = el(`<button class="main-tab-btn" onclick="histEconomyLocked()" id="mainTabEconomy" title="${esc(i18n('sim.history.199'))}">${esc(i18n('sim.history.200'))}</button>`);
        nationBtn.parentElement.insertBefore(eco, nationBtn.nextSibling);
        nationBtn.parentElement.insertBefore(el(`<button class="main-tab-btn" onclick="switchMainTab('world')" id="mainTabWorld">${esc(i18n('sim.history.201'))}</button>`), eco.nextSibling);
        nationContent.parentElement.insertBefore(el(`<div id="mainContentWorld" class="main-tab-content"><div class="sub-tab-container"></div></div>`), nationContent.nextSibling);
        try { if (!currentSubTab.world) currentSubTab.world = 'ranking'; } catch (e) { /* main.js 없음 */ }
    })();
    const origSetLogoBg = window.setLogoBg;
    if (typeof origSetLogoBg === 'function') window.setLogoBg = function () { const r = origSetLogoBg.apply(this, arguments); try { renderWikiPreview(); } catch (e) { /* 아직 없음 */ } return r; };
    window.histEconomyLocked = () => { try { showCustomAlert(i18n('sim.history.202')); } catch (e) { /* 알림 없음 */ } };
    addTab('mainContentWorld', null, 'world', 'ranking', 'Ranking', i18n('sim.history.197'));
    addTab('mainContentWorld', 'subTabRanking', 'world', 'blocs', 'Blocs', i18n('sim.history.191'));
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'setup' && sub === 'timeline') { renderTimeline(); showHistoryTab(); }
        if (main === 'setup' && sub === 'wikibox') { renderWikibox(); showWikiTab(); }
        if (main === 'world' && sub === 'ranking') { renderRanking(); showRankTab(); }
        if (main === 'world' && sub === 'blocs') { renderBlocs(); showRankTab(); }
        return r;
    };
    const origDisp = window.switchDispTab;
    window.switchDispTab = function (tab) {
        const r = origDisp.apply(this, arguments);
        if (tab === 'timeline') setTimeout(renderHistory, 30);
        if (tab === 'ranking') renderRankBoard();
        if (tab === 'wiki') renderWikiPreview();
        return r;
    };
    let resizeTimer = 0;
    window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (document.getElementById('dispPanelTimeline')?.classList.contains('active')) renderHistory(); }, 150); });
    function refresh() { renderTimeline(); renderWikibox(); renderRanking(); renderBlocs(); }
    // ================= 우클릭 내보내기 (세력 변화 도표 · 위키 틀 · 국가 순위) =================
    // 본 화면의 우클릭 "내보내기..." 메뉴 · 옵션 창(PNG · JPG · SVG, 해상도)을 그대로 쓰고, 그림은 여기서 그린다.
    // 위키 틀 · 국가 순위는 HTML이라 <foreignObject>로 담으면 Chromium이 캔버스를 오염시켜 PNG로 못 뽑으므로,
    // 같은 모양을 SVG 도형으로 다시 그린다 (국기 · 로고는 data: 그림이라 SVG 안에서도 그려짐)
    const X = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // 화면과 같은 글꼴 — 모던 테마는 Pretendard Variable(css/modern.css의 이름), 네온 테마는 둥근모
    const FONT_MODERN = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
    const FONT_NEON = "NeoDunggeunmo, 'Noto Sans KR', 'Malgun Gothic', monospace";
    let FONT = FONT_MODERN;
    // PNG · JPG도 화면 글꼴로 — SVG를 그림으로 구우면 웹 글꼴을 못 쓰므로, 글자만 빼고 구운 뒤 캔버스에 글자를 따로 쓴다 (rasterize 아래)
    const pickFont = () => { FONT = (typeof isModernTheme === 'function' && !isModernTheme()) ? FONT_NEON : FONT_MODERN; };
    // 글자 폭을 재기 전에 글꼴을 받아 둔다 (안 받아진 채로 재면 기본 글꼴 폭이 됨)
    async function loadExportFont() {
        try {
            await Promise.race([
                Promise.all(['400', '700', '800'].map(w => document.fonts.load(`${w} 16px ${FONT}`, '가나다ABC123'))),
                new Promise(ok => setTimeout(ok, 3000)),
            ]);
        } catch (e) { /* 못 받으면 기본 글꼴로 */ }
    }
    const measureCtx = document.createElement('canvas').getContext('2d');
    const textW = (t, size, weight = 400) => { measureCtx.font = `${weight} ${size}px ${FONT}`; return measureCtx.measureText(String(t)).width; };
    // 글자를 폭에 맞춰 여러 줄로 (한글은 글자 단위로 끊어도 자연스러움)
    function wrapText(t, size, maxW, weight = 400) {
        const out = []; let line = '';
        for (const ch of String(t)) {
            if (textW(line + ch, size, weight) > maxW && line) { out.push(line); line = ch.trim() ? ch : ''; } else line += ch;
        }
        if (line) out.push(line);
        return out;
    }
    const clip = (t, size, maxW, weight = 400) => { let s = String(t); if (textW(s, size, weight) <= maxW) return s; while (s && textW(s + '…', size, weight) > maxW) s = s.slice(0, -1); return s + '…'; };
    const cssVar = (el, name, fb) => { try { return (getComputedStyle(el).getPropertyValue(name) || '').trim() || fb; } catch (e) { return fb; } };

    // ---- 위키 틀 ----
    function wikiSvg(d) {
        const W = 640, frame = S.wiki.frame || '#2b3a67', ffg = fgFor(frame);
        const { notes, mark, smallMark } = wikiNotes(d);
        let y = 0; const parts = [];
        // 머리: 엠블럼 | 제목 · 원내 구성
        const headH = 92;
        parts.push(`<rect x="0" y="0" width="${W}" height="${headH}" fill="${X(frame)}"/>`);
        const tw = Math.max(textW(d.title, 16, 700), textW(i18n('sim.history.80'), 24, 800));
        const emW = 90, gap = 16, total = emW + gap * 2 + 1 + tw, x0 = (W - total) / 2;
        parts.push(d.emblem ? `<image href="${X(d.emblem)}" x="${x0}" y="16" width="${emW}" height="60" preserveAspectRatio="xMidYMid meet"/>` : `<g transform="translate(${x0 + 13},26)">${emblemSvg(ffg)}</g>`);
        parts.push(`<rect x="${x0 + emW + gap}" y="14" width="1" height="64" fill="${ffg}" opacity=".35"/>`);
        parts.push(`<text x="${x0 + emW + gap * 2 + 1}" y="40" font-size="16" font-weight="700" fill="${ffg}">${X(d.title)}</text>`);
        parts.push(`<text x="${x0 + emW + gap * 2 + 1}" y="70" font-size="24" font-weight="800" fill="${ffg}">${esc(i18n('sim.history.80'))}</text>`);
        y = headH;
        const band = (h, fill, inner) => { parts.push(`<rect x="0" y="${y}" width="${W}" height="${h}" fill="${fill}"/>` + inner(y)); y += h; };
        const ctext = (cy, t, size, weight, fill) => `<text x="${W / 2}" y="${cy}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${X(t)}</text>`;
        if (d.govName || d.period) {
            const h = d.govName && d.period ? 58 : 38;
            band(h, '#dedede', yy => (d.govName ? ctext(yy + (d.period ? 24 : 25), d.govName, 16, 800, '#222') : '') + (d.period ? ctext(yy + (d.govName ? 46 : 25), d.period, 13, 700, '#222') : ''));
        }
        // 의석 표시 (한 원 · 양원)
        const badge = (cx, cy, arr, color, size = 15) => {
            const c = color || '#5c5c5c', light = fgFor(c) !== '#fff', ink = light ? '#3d3d3d' : c;
            if (arr.length < 2) {
                const t = i18n('sim.history.77', { arr: arr[0] }), w = textW(t, size, 800) + 14, h = size + 8;
                return `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="5" fill="#fff"/><text x="${cx}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="${ink}" text-anchor="middle">${t}</text>`;
            }
            const ta = i18n('sim.history.77', { arr: arr[0] }), tb = i18n('sim.history.77', { arr: arr[1] }), wa = textW(ta, size, 800) + 16, wb = textW(tb, size, 800) + 12, h = size + 8, x = cx - (wa + wb) / 2;
            return `<rect x="${x - 1.5}" y="${cy - h / 2 - 1.5}" width="${wa + wb + 3}" height="${h + 3}" rx="6" fill="#fff"/>`
                + `<path d="M${x} ${cy - h / 2} h${wa} l-5 ${h} h-${wa - 5} z" fill="${light ? '#5c5c5c' : X(c)}"/>`
                + `<text x="${x + (wa - 3) / 2}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="#fff" text-anchor="middle">${ta}</text>`
                + `<text x="${x + wa + wb / 2 - 2}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="${ink}" text-anchor="middle">${tb}</text>`;
        };
        const badgeW = (arr, size = 15) => (arr.length < 2 ? textW(i18n('sim.history.77', { arr: arr[0] }), size, 800) + 14 : textW(i18n('sim.history.77', { arr: arr[0] }), size, 800) + 16 + textW(i18n('sim.history.77', { arr: arr[1] }), size, 800) + 12 + 3);
        // 글자 + 의석 표시를 한 덩어리로 가운데 정렬 (재적 · 비교섭단체 띠)
        const labelBadge = (cy, label, fill, arr, color) => {
            const lw = textW(label, 17, 800), bw = badgeW(arr), x0 = (W - (lw + 10 + bw)) / 2;
            return `<text x="${x0}" y="${cy + 6}" font-size="17" font-weight="800" fill="${fill}">${X(label)}</text>` + badge(x0 + lw + 10 + bw / 2, cy, arr, color);
        };
        const sec = label => band(40, '#dee5e5', yy => ctext(yy + 26, label, 17, 800, '#222'));
        const rowsOf = arr => splitRows(arr).forEach(row => {
            const k = row.length, cw = W / k, big = k <= 2;
            const anyLogo = row.some(p => p.logoPhoto);
            const h = (big ? 132 : 108) + (anyLogo ? 8 : 0);
            row.forEach((p, i) => {
                const c = p.color || '#888', fg = fgFor(c), x = i * cw;
                const nameSize = big ? 20 : 17;
                const logoH = p.logoPhoto ? (big ? 54 : 44) : 0;
                const sup = mark.get(p.id) ? String(mark.get(p.id)) : '';
                const contentH = logoH + (logoH ? 8 : 0) + nameSize + 8 + 23;
                let cy = y + (h - contentH) / 2;
                let g = `<rect x="${x}" y="${y}" width="${cw - (i < k - 1 ? 1 : 0)}" height="${h}" fill="${X(c)}"/>`;
                if (logoH) {
                    if (p.logoBg === 'white') g += `<rect x="${x + cw * 0.18}" y="${cy - 5}" width="${cw * 0.64}" height="${logoH + 10}" rx="6" fill="#fff"/><image href="${X(p.logoPhoto)}" x="${x + cw * 0.22}" y="${cy}" width="${cw * 0.56}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                    else g += `<image href="${X(p.logoPhoto)}" x="${x + cw * 0.1}" y="${cy}" width="${cw * 0.8}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                    cy += logoH + 8;
                }
                const nm = clip(p.name, nameSize, cw - 24, 800);
                const nw = textW(nm, nameSize, 800);
                g += `<text x="${x + cw / 2 - (sup ? 4 : 0)}" y="${cy + nameSize * 0.85}" font-size="${nameSize}" font-weight="800" fill="${fg}" text-anchor="middle">${X(nm)}</text>`;
                if (sup) g += `<text x="${x + cw / 2 + nw / 2 - 2}" y="${cy + nameSize * 0.35}" font-size="${Math.round(nameSize * 0.6)}" font-weight="800" fill="${fg}">${sup}</text>`;
                cy += nameSize + 8;
                g += badge(x + cw / 2, cy + 11, d.seats(p), c);
                parts.push(g);
            });
            parts.push(`<rect x="0" y="${y + h}" width="${W}" height="1" fill="#fff" opacity=".75"/>`);
            y += h + 1;
        });
        if (d.gov.length) { sec(d.gov.length > 1 ? i18n('sim.history.82') : i18n('sim.district.163')); rowsOf(d.gov); if (d.opp.length) { sec(i18n('sim.district.164')); rowsOf(d.opp); } } else if (d.opp.length) { sec(i18n('sim.history.83')); rowsOf(d.opp); }
        const small = [...d.minor, ...d.ind];
        if (small.length) {
            const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
            const label = (d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4')) + (smallMark ? ` ${smallMark})` : '');
            band(44, '#808080', yy => labelBadge(yy + 22, label, '#fff', smallSeats, '#7f7f7f'));
        }
        band(46, frame, yy => labelBadge(yy + 23, i18n('sim.history.84'), ffg, d.totals, frame));
        const custom = (S.wiki.note || '').trim();
        const noteLines = [];
        notes.forEach((t, i) => wrapText(`${i + 1}. ${t}`, 13, W - 40).forEach(l => noteLines.push(l)));
        if (custom) wrapText(`※ ${custom}`, 13, W - 40).forEach(l => noteLines.push(l));
        const legend = d.chs.length > 1;
        if (noteLines.length || legend) {
            const h = 14 + noteLines.length * 22 + (legend ? 32 : 0) + 6;
            band(h, '#f2f2f2', yy => noteLines.map((l, i) => ctext(yy + 28 + i * 22, l, 13, 400, '#333')).join('')
                + (legend ? badge(W / 2, yy + 18 + noteLines.length * 22 + 14, [i18n('sim.history.99', { chs: chName(d.chs[0]) }).replace(/석$/, ''), i18n('sim.history.99', { chs: chName(d.chs[1]) }).replace(/석$/, '')], '#6b6b6b', 12) : ''));
        }
        if (S.wiki.footer !== false) band(44, '#ffffff', yy => `<rect x="0" y="${yy}" width="${W}" height="1" fill="#ddd"/>` + ctext(yy + 28, i18n('sim.history.203'), 15, 700, '#222'));
        const H = y;
        return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W + 6}" height="${H + 6}" viewBox="-3 -3 ${W + 6} ${H + 6}" font-family="${X(FONT)}">`
            + `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="${X(frame)}"/><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${parts.join('')}</svg>`;
    }

    // ---- 원외정당 틀 ----
    function wikiOutSvg(d) {
        const W = 640, frame = S.wiki.frame || '#2b3a67', ink = inkFor(frame);
        const outs = outParties(d);
        const parts = []; let y = 0;
        const ctext = (cy, t, size, weight, fill) => `<text x="${W / 2}" y="${cy}" font-size="${size}" font-weight="${weight}" fill="${X(fill)}" text-anchor="middle">${X(t)}</text>`;
        const headH = d.emblem ? 136 : 64;
        if (d.emblem) parts.push(`<image href="${X(d.emblem)}" x="${W / 2 - 55}" y="14" width="110" height="70" preserveAspectRatio="xMidYMid meet"/>`);
        parts.push(ctext(headH - 20, i18n('sim.history.204', { title: nationName() || d.title }), 24, 800, ink));
        parts.push(`<rect x="0" y="${headH}" width="${W}" height="1" fill="#e3e3e3"/>`);
        y = headH + 1;
        if (d.govName || d.period) {
            const h = d.govName && d.period ? 58 : 38;
            parts.push(`<rect x="0" y="${y}" width="${W}" height="${h}" fill="#dedede"/>` + (d.govName ? ctext(y + (d.period ? 24 : 25), d.govName, 16, 800, '#222') : '') + (d.period ? ctext(y + (d.govName ? 46 : 25), d.period, 13, 700, '#222') : ''));
            y += h;
        }
        const cw = W / 3;
        if (!outs.length) { parts.push(ctext(y + 40, i18n('sim.history.205'), 14, 400, '#555')); y += 64; }
        for (let i = 0; i < outs.length; i += 3) {
            const chunk = outs.slice(i, i + 3);
            const h = chunk.some(p => p.logoPhoto) ? 136 : 96;
            for (let k = 0; k < 3; k++) {
                const p = chunk[k], x = k * cw;
                if (!p) { parts.push(`<rect x="${x}" y="${y}" width="${cw}" height="${h}" fill="#f4f4f4"/>`); continue; }
                const c = p.color || '#888', col = inkFor(c);
                const logoH = p.logoPhoto ? 46 : 0;
                const contentH = logoH + (logoH ? 8 : 0) + 20 + (p.abbr ? 22 : 0);
                let cy = y + (h - contentH) / 2;
                let g = '';
                if (logoH) {
                    if (p.logoBg === 'white' || p.logoBg === 'none') g += `<image href="${X(p.logoPhoto)}" x="${x + cw * 0.08}" y="${cy}" width="${cw * 0.84}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                    else g += `<rect x="${x + cw * 0.14}" y="${cy - 3}" width="${cw * 0.72}" height="${logoH + 6}" rx="6" fill="${X(c)}"/><image href="${X(p.logoPhoto)}" x="${x + cw * 0.18}" y="${cy}" width="${cw * 0.64}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                    cy += logoH + 8;
                }
                g += `<text x="${x + cw / 2}" y="${cy + 16}" font-size="17" font-weight="800" fill="${X(col)}" text-anchor="middle">${X(clip(p.name, 17, cw - 16, 800))}</text>`;
                if (p.abbr) g += `<text x="${x + cw / 2}" y="${cy + 38}" font-size="16" font-weight="800" fill="${X(col)}" text-anchor="middle">(${X(p.abbr)})</text>`;
                parts.push(g);
            }
            parts.push(`<rect x="0" y="${y}" width="${W}" height="1" fill="#e3e3e3"/><rect x="${cw}" y="${y}" width="1" height="${h}" fill="#e3e3e3"/><rect x="${cw * 2}" y="${y}" width="1" height="${h}" fill="#e3e3e3"/>`);
            y += h;
        }
        if (S.wiki.footer !== false) { parts.push(`<rect x="0" y="${y}" width="${W}" height="1" fill="#ddd"/>` + ctext(y + 28, i18n('sim.history.203'), 15, 700, '#222')); y += 44; }
        const H = y;
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 6}" height="${H + 6}" viewBox="-3 -3 ${W + 6} ${H + 6}" font-family="${X(FONT)}">`
            + `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="${X(frame)}"/><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${parts.join('')}</svg>`;
    }

    // ---- 국가 순위 ----
    function rankSvg() {
        const panel = document.getElementById('dispPanelRanking') || document.body;
        const bg = cssVar(panel, '--m-surface', '') || (isModernTheme() ? '#fff' : '#0a0c10');
        const text = cssVar(panel, '--hist-text', '#ddd'), dim = cssVar(panel, '--hist-dim', '#888'), line = cssVar(panel, '--hist-line', '#333'), acc = cssVar(panel, '--hist-acc', '#00ffff');
        const list = ranked();
        const W = 720, padX = 24, rowH = 46;
        const counts = S.blocs.map(b => [b, S.ranking.rows.filter(r => r.bloc === b.id).length]).filter(([, n]) => n);
        const parts = [];
        parts.push(`<text x="${W / 2}" y="44" font-size="26" font-weight="800" fill="${X(text)}" text-anchor="middle" letter-spacing="2">${X(S.ranking.title || i18n('sim.history.172'))}</text>`);
        // 진영 범례 (가운데 정렬)
        const items = counts.map(([b, n]) => ({ b, t: `${b.name} ${n}`, w: 14 + textW(`${b.name} ${n}`, 13) + 16 }));
        let lx = (W - items.reduce((a, it) => a + it.w, 0)) / 2;
        items.forEach(it => { parts.push(`<rect x="${lx}" y="62" width="10" height="10" fill="${X(it.b.color)}"/><text x="${lx + 14}" y="71.5" font-size="13" fill="${X(dim)}">${X(it.t)}</text>`); lx += it.w; });
        let y = 92;
        const barX = W - padX - 250, barW = 160;
        list.forEach((r, i) => {
            const rank = i + 1, b = blocOf(r.bloc), ideo = ideoOf(b, r.ideo);
            const mv = r.prevRank ? r.prevRank - rank : 0;
            let g = '';
            if (r.self) g += `<rect x="${padX}" y="${y}" width="${W - padX * 2}" height="${rowH}" fill="${X(acc)}" opacity=".12"/>`;
            g += `<rect x="${padX}" y="${y}" width="5" height="${rowH}" fill="${X(b.color)}"/>`;
            g += `<text x="${padX + 30}" y="${y + rowH / 2 + 6}" font-size="18" fill="${rank <= 5 ? '#e0b030' : X(dim)}" text-anchor="middle">${rank}</text>`;
            const src = flagSrc(r);
            if (src) g += `<image href="${X(src)}" x="${padX + 52}" y="${y + rowH / 2 - 12}" width="36" height="24" preserveAspectRatio="xMidYMid slice"/><rect x="${padX + 52}" y="${y + rowH / 2 - 12}" width="36" height="24" fill="none" stroke="#7f7f7f" stroke-opacity=".35"/>`;
            else g += `<text x="${padX + 70}" y="${y + rowH / 2 + 7}" font-size="20" text-anchor="middle">${X(r.flag || '🏳')}</text>`;
            const nameX = padX + 102, nameMax = barX - nameX - 16;
            const nm = clip(rowName(r), 17, nameMax);
            g += `<text x="${nameX}" y="${y + (ideo ? 21 : rowH / 2 + 6)}" font-size="17" fill="${X(text)}">${X(nm)}</text>`;
            if (ideo) g += `<text x="${nameX}" y="${y + 38}" font-size="11.5" fill="${X(dim)}">${X(clip(ideo.name, 11.5, nameMax))}</text>`;
            const pct = Math.max(2, Math.min(100, Number(r.score) || 0));
            g += `<rect x="${barX}" y="${y + rowH / 2 - 4.5}" width="${barW}" height="9" fill="#7f7f7f" opacity=".2"/><rect x="${barX}" y="${y + rowH / 2 - 4.5}" width="${barW * pct / 100}" height="9" fill="${X(b.color)}"/>`;
            g += `<text x="${barX + barW + 46}" y="${y + rowH / 2 + 6}" font-size="17" fill="${X(text)}" text-anchor="end">${Number(r.score) || 0}</text>`;
            if (mv || r.prevRank) g += `<text x="${W - padX - 6}" y="${y + rowH / 2 + 5}" font-size="13" fill="${mv > 0 ? '#3fbf7f' : mv < 0 ? '#e05555' : X(dim)}" text-anchor="end">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : '–'}</text>`;
            g += `<rect x="${padX}" y="${y + rowH}" width="${W - padX * 2}" height="1" fill="${X(line)}"/>`;
            parts.push(g);
            y += rowH + 1;
        });
        const H = y + 24;
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${X(FONT)}"><rect width="${W}" height="${H}" fill="${X(bg)}"/>${parts.join('')}</svg>`;
    }

    // ---- 세력 변화 도표: 화면의 SVG에 계산된 스타일을 박아 넣어 홀로 서게 ----
    function histSvg(svgEl) {
        const panel = document.getElementById('dispPanelTimeline') || document.body;
        const bg = cssVar(panel, '--m-surface', '') || (isModernTheme() ? '#fff' : '#0a0c10');
        const text = cssVar(panel, '--hist-text', '#ddd');
        const clone = svgEl.cloneNode(true);
        const PROPS = ['rx', 'fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'font-size', 'font-weight', 'paint-order', 'text-anchor', 'dominant-baseline', 'letter-spacing'];
        const src = [svgEl, ...svgEl.querySelectorAll('*')], dst = [clone, ...clone.querySelectorAll('*')];
        src.forEach((el, i) => {
            const t = dst[i]; if (!t || el.tagName === 'defs' || el.closest('defs')) return;
            const cs = getComputedStyle(el);
            const st = PROPS.map(p => { const v = cs.getPropertyValue(p); return v ? `${p}:${v}` : ''; }).filter(Boolean).join(';');
            t.setAttribute('style', st + ';font-family:' + FONT.replace(/"/g, "'"));
            t.removeAttribute('class');
        });
        const w = Number(svgEl.getAttribute('width')) || svgEl.getBoundingClientRect().width, h = Number(svgEl.getAttribute('height')) || svgEl.getBoundingClientRect().height;
        const title = document.getElementById('histHistTitle')?.textContent || i18n('sim.history.196');
        const head = 44;
        clone.setAttribute('x', 0); clone.setAttribute('y', head); clone.setAttribute('width', w); clone.setAttribute('height', h);
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 24}" height="${h + head + 16}" viewBox="-12 0 ${w + 24} ${h + head + 16}" font-family="${X(FONT)}"><rect x="-12" width="${w + 24}" height="${h + head + 16}" fill="${X(bg)}"/>`
            + `<text x="0" y="28" font-size="18" font-weight="800" fill="${X(text)}">${X([nationName(), title].filter(Boolean).join(' · '))}</text>${new XMLSerializer().serializeToString(clone)}</svg>`;
    }

    function histExportMarkup(el, format) {
        const kind = el && el.dataset.exportKind;
        pickFont(format);
        if (kind === 'histwiki') return ui.wikiView === 'out' ? { svg: wikiOutSvg(wikiData(ui.wikiChamber)), name: 'wikibox_out' } : { svg: wikiSvg(wikiData(ui.wikiChamber)), name: 'wikibox' };
        if (kind === 'histrank') return { svg: rankSvg(), name: 'ranking' };
        if (kind === 'histchart') return { svg: histSvg(el), name: ui.histView === 'lineage' ? 'party_lineage' : 'seat_history' };
        return null;
    }
    function dl(href, filename) { const a = document.createElement('a'); a.href = href; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); }
    // SVG를 PNG · JPG로 — 글자(<text>)를 빼고 도형 · 그림만 구운 뒤, 같은 자리에 캔버스로 글자를 쓴다.
    // (SVG를 <img>로 구우면 그 안에서는 페이지의 웹 글꼴을 쓸 수 없어 기본 글꼴이 되지만, 캔버스는 페이지 글꼴을 쓴다)
    async function rasterize(svgMarkup, scale, jpg) {
        const holder = document.createElement('div');
        holder.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;'; // 화면 밖 — 글자 자리 · 계산된 스타일만 읽는다
        holder.innerHTML = svgMarkup;
        document.body.appendChild(holder);
        const root = holder.querySelector('svg');
        const W = Number(root.getAttribute('width')) || root.getBoundingClientRect().width;
        const H = Number(root.getAttribute('height')) || root.getBoundingClientRect().height;
        const rr = root.getBoundingClientRect();
        const kx = W / (rr.width || W), ky = H / (rr.height || H);
        const texts = [...root.querySelectorAll('text')].map(t => {
            const cs = getComputedStyle(t);
            const m = t.getScreenCTM();
            const p = root.createSVGPoint();
            p.x = parseFloat(t.getAttribute('x')) || 0; p.y = parseFloat(t.getAttribute('y')) || 0;
            const q = m ? p.matrixTransform(m) : p;
            const k = m ? Math.hypot(m.a, m.b) : 1;
            let opacity = 1;
            for (let e = t; e && e !== holder; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
            return cs.visibility === 'hidden' || cs.display === 'none' ? null : {
                x: (q.x - rr.left) * kx, y: (q.y - rr.top) * ky, text: t.textContent, size: (parseFloat(cs.fontSize) || 16) * k, weight: cs.fontWeight || '400',
                fill: cs.fill, fillOpacity: Number(cs.fillOpacity || 1) * opacity, anchor: cs.textAnchor, spacing: parseFloat(cs.letterSpacing) || 0,
                stroke: cs.stroke, strokeWidth: parseFloat(cs.strokeWidth) || 0, strokeOpacity: Number(cs.strokeOpacity || 1) * opacity, strokeFirst: /^stroke/.test(cs.paintOrder || ''),
            };
        }).filter(Boolean);
        root.querySelectorAll('text').forEach(t => t.remove());
        const bare = new XMLSerializer().serializeToString(root);
        holder.remove();
        const img = new Image();
        await new Promise((ok, bad) => { img.onload = ok; img.onerror = () => bad(new Error(i18n('sim.history.imgFail'))); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bare); });
        const c = document.createElement('canvas');
        c.width = Math.round(W * scale); c.height = Math.round(H * scale);
        const ctx = c.getContext('2d');
        if (jpg) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        ctx.scale(scale, scale);
        ctx.textBaseline = 'alphabetic';
        texts.forEach(t => {
            if (!t.text) return;
            ctx.font = `${t.weight} ${t.size}px ${FONT}`;
            ctx.textAlign = t.anchor === 'middle' ? 'center' : t.anchor === 'end' ? 'right' : 'left';
            try { ctx.letterSpacing = t.spacing ? `${t.spacing}px` : '0px'; } catch (e) { /* 지원 안 함 */ }
            const paintStroke = () => { if (t.stroke && t.stroke !== 'none' && t.strokeWidth > 0) { ctx.globalAlpha = t.strokeOpacity; ctx.strokeStyle = t.stroke; ctx.lineWidth = t.strokeWidth; ctx.lineJoin = 'round'; ctx.strokeText(t.text, t.x, t.y); } };
            if (t.strokeFirst) paintStroke();
            if (t.fill && t.fill !== 'none') { ctx.globalAlpha = t.fillOpacity; ctx.fillStyle = t.fill; ctx.fillText(t.text, t.x, t.y); }
            if (!t.strokeFirst) paintStroke();
            ctx.globalAlpha = 1;
        });
        return c;
    }
    async function histExport(el, format) {
        pickFont(format);
        await loadExportFont();
        const m = histExportMarkup(el, format); if (!m) return;
        const stamp = (typeof formatKstTimestampCompact === 'function') ? formatKstTimestampCompact() : Date.now();
        const base = `${m.name}_${stamp}`;
        if (format === 'svg') {
            const url = URL.createObjectURL(new Blob([m.svg], { type: 'image/svg+xml;charset=utf-8' }));
            dl(url, `${base}.svg`); setTimeout(() => URL.revokeObjectURL(url), 2000);
            return;
        }
        const scale = (typeof exportScale !== 'undefined' && [1, 2, 3].includes(exportScale)) ? exportScale : 2;
        const c = await rasterize(m.svg, scale, format === 'jpg');
        dl(c.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.95), `${base}.${format}`);
    }
    // 우클릭: 이 세 화면이면 본 화면의 "내보내기..." 메뉴를 띄우되 대상을 우리 것으로 (본 화면의 svg 우클릭 처리보다 먼저)
    document.addEventListener('contextmenu', e => {
        const t = e.target;
        let el = null, kind = '';
        if (t.closest && t.closest('#histWikiWrap .nbx2')) { el = t.closest('#histWikiWrap .nbx2'); kind = 'histwiki'; }
        else if (t.closest && t.closest('#histRankWrap .hist-rk')) { el = t.closest('#histRankWrap .hist-rk'); kind = 'histrank'; }
        else if (t.closest && t.closest('#histHistWrap')) { el = document.querySelector('#histHistWrap svg.hist-hist'); kind = 'histchart'; }
        if (!el) return;
        e.preventDefault(); e.stopPropagation();
        el.dataset.exportKind = kind;
        try { canvasExportTarget = el; } catch (err) { return; }
        const menu = document.getElementById('canvasExportMenu');
        if (!menu) return;
        menu.style.display = 'block';
        try { positionFloatingBox(menu, e.clientX, e.clientY); } catch (err) { menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px'; }
    }, true);
    // 옵션 창: 머리(국기 · 국가명 · 날짜) · 통계 칸은 이 그림들에 맞지 않아 숨김 (내각 카드와 같은 방식)
    const origOpenExport = window.openExportDialog;
    if (typeof origOpenExport === 'function') {
        window.openExportDialog = function () {
            const r = origOpenExport.apply(this, arguments);
            try { if (String(canvasExportTarget?.dataset?.exportKind || '').startsWith('hist')) { const sec = document.getElementById('exportHeaderStatsSection'); if (sec) sec.style.display = 'none'; } } catch (e) { /* 없음 */ }
            return r;
        };
    }
    const origExportAt = window.exportVisualElementAt;
    if (typeof origExportAt === 'function') {
        window.exportVisualElementAt = function (target, includeStats, format) {
            if (String(target?.dataset?.exportKind || '').startsWith('hist')) return histExport(target, format);
            return origExportAt.apply(this, arguments);
        };
    }

    // 다른 화면(경제 — js/economy.js)도 같은 방식으로 PNG · JPG를 굽게 — 화면 글꼴로 글자를 따로 씀
    window.HemiExportKit = { rasterize, async prepareFont() { pickFont(); await loadExportFont(); }, get font() { return FONT; } };
    // 정당 카드에서 창당일을 바꾸면 계보도를 바로 다시 그림
    const origUpdateParty = window.updateParty;
    if (typeof origUpdateParty === 'function') window.updateParty = function (i, k) {
        const r = origUpdateParty.apply(this, arguments);
        if (k === 'founded' && document.getElementById('dispPanelTimeline')?.classList.contains('active')) renderHistory();
        return r;
    };
    window.HemiHistory = { get timeline() { return S.timeline; }, get ranking() { return S.ranking; }, get wiki() { return S.wiki; }, record: (label) => { const n = record(label || '', 'manual', false); renderTimeline(); return n; } };

    const style = document.createElement('style');
    style.textContent = `
        #contentTimeline, #contentWikibox, #contentRanking, #contentBlocs { --hist-line: #333; --hist-soft: rgba(255,255,255,.03); --hist-dim: #888; --hist-text: #ddd; --hist-acc: var(--tno-neon); }
        html[data-theme-family="modern"] #contentTimeline, html[data-theme-family="modern"] #contentWikibox, html[data-theme-family="modern"] #contentRanking, html[data-theme-family="modern"] #contentBlocs { --hist-line: var(--m-border); --hist-soft: var(--m-surface-2); --hist-dim: var(--m-text-3); --hist-text: var(--m-text); --hist-acc: var(--m-accent); }
        .hist-intro { color: var(--hist-dim); font-size: .78rem; line-height: 1.6; margin: 8px 0 10px; }
        .hist-dim { color: var(--hist-dim); font-size: .8rem; } .hist-small { font-size: .72rem; margin-top: 6px; }
        .hist-tabs { margin-bottom: 10px; }
        .hist-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
        .hist-btn { cursor: pointer; font-family: inherit; font-size: .85rem; padding: 8px 12px; background: transparent; border: 1px solid var(--hist-line); color: var(--hist-text); }
        .hist-btn.primary { border-color: var(--hist-acc); color: var(--hist-acc); }
        .hist-btn:disabled { opacity: .4; cursor: default; }
        .hist-card { border: 1px solid var(--hist-line); padding: 10px; margin-bottom: 10px; background: var(--hist-soft); }
        .hist-card-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; color: var(--hist-text); font-size: .9rem; }
        .hist-card-head b { font-weight: normal; }
        .hist-seg { display: inline-flex; border: 1px solid var(--hist-line); }
        .hist-seg button { cursor: pointer; font-family: inherit; font-size: .75rem; padding: 3px 10px; background: transparent; border: none; color: var(--hist-dim); }
        .hist-seg button.on { background: var(--hist-acc); color: #000; }
        .hist-chart { width: 100%; height: auto; display: block; }
        .hist-ax { font-size: 10px; fill: var(--hist-dim); } .hist-ax-dim { opacity: .7; }
        .hist-half { stroke: var(--hist-text); stroke-dasharray: 3 3; opacity: .5; }
        .hist-histnote { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; font-size: .82rem; color: var(--hist-text); }
        #dispPanelTimeline, #dispPanelRanking { --hist-line: #333; --hist-soft: rgba(255,255,255,.03); --hist-dim: #888; --hist-text: #ddd; --hist-acc: var(--tno-neon); }
        html[data-theme-family="modern"] #dispPanelTimeline, html[data-theme-family="modern"] #dispPanelRanking { --hist-line: var(--m-border); --hist-soft: var(--m-surface-2); --hist-dim: var(--m-text-3); --hist-text: var(--m-text); --hist-acc: var(--m-accent); }
        /* 오른쪽 순위표 — 넓은 화면에 맞춰 크게 */
        #dispPanelRanking .hist-rk { padding: 18px 20px; }
        #dispPanelRanking .hist-rk-title { font-size: 1.5rem; margin-bottom: 8px; }
        #dispPanelRanking .hist-rk-blocs { font-size: .85rem; margin-bottom: 14px; }
        #dispPanelRanking .hist-rk-row { grid-template-columns: 2.2em 2.4em minmax(0, 1fr) minmax(60px, 34%) 3em 2.8em; gap: 12px; padding: 10px 8px 10px 12px; font-size: 1.05rem; border-left-width: 5px; }
        #dispPanelRanking .hist-rk-no { font-size: 1.2rem; }
        #dispPanelRanking .hist-rk-flagimg { width: 2.2em; height: 1.47em; }
        #dispPanelRanking .hist-rk-flag { font-size: 1.5rem; }
        #dispPanelRanking .hist-rk-bar { height: 9px; }
        #dispPanelRanking .hist-rk-ideo { font-size: .75rem; }
        #dispPanelRanking .hist-rk-mv { font-size: .8rem; }
        /* 왼쪽 국가 순위 편집 */
        .hist-re-head .hist-actions { margin: 8px 0 0; }
        .hist-re-hint { font-size: .72rem; color: var(--hist-dim); margin: 0 0 6px; }
        .hist-re-list { border-top: 1px solid var(--hist-line); }
        .hist-re-row { display: grid; grid-template-columns: 1.6em 2.8em minmax(0, 1fr) auto 1.9em; grid-template-areas: "no flag name score del" "no flag meta meta meta"; gap: 5px 6px; align-items: center; padding: 7px 4px 7px 6px; border-left: 4px solid var(--bloc); border-bottom: 1px solid var(--hist-line); }
        .hist-re-row.self { background: color-mix(in srgb, var(--hist-acc) 8%, transparent); }
        .hist-re-row:hover { background: color-mix(in srgb, var(--bloc) 7%, transparent); }
        .hist-re-no { grid-area: no; align-self: start; padding-top: 6px; text-align: center; font-size: .85rem; color: var(--hist-dim); }
        .hist-re-row:nth-child(-n+5) .hist-re-no { color: #e0b030; }
        .hist-re-flag { grid-area: flag; position: relative; display: flex; align-items: center; justify-content: center; align-self: stretch; min-height: 30px; border: 1px dashed var(--hist-line); cursor: pointer; }
        .hist-re-flag:hover { border-color: var(--hist-acc); }
        .hist-re-flag.self { cursor: default; border-style: solid; opacity: .75; }
        .hist-re-flag .hist-rk-flagimg { width: 30px; height: 20px; }
        .hist-re-unflag { position: absolute; top: -6px; right: -6px; width: 16px; height: 16px; line-height: 14px; padding: 0; font-size: 11px; border-radius: 50%; border: 1px solid var(--hist-line); background: var(--hist-soft, #111); color: var(--hist-text); cursor: pointer; }
        .hist-re-name { grid-area: name; min-width: 0; box-sizing: border-box; }
        .hist-re-score { grid-area: score; display: inline-flex; align-items: stretch; border: 1px solid var(--hist-line); }
        .hist-re-score button { cursor: pointer; width: 22px; padding: 0; background: transparent; border: none; color: var(--hist-dim); font-family: inherit; font-size: .9rem; }
        .hist-re-score button:hover { color: var(--hist-acc); }
        .hist-re-score input { width: 3.2em; min-width: 0; text-align: center; border: none !important; border-left: 1px solid var(--hist-line) !important; border-right: 1px solid var(--hist-line) !important; -moz-appearance: textfield; }
        .hist-re-score input::-webkit-inner-spin-button, .hist-re-score input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
        .hist-re-row > .hist-x { grid-area: del; justify-self: end; }
        .hist-re-me { grid-area: del; justify-self: center; font-size: .9rem; color: var(--hist-acc); cursor: help; }
        .hist-re-meta { grid-area: meta; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
        .hist-re-meta select { min-width: 0; box-sizing: border-box; font-size: .8rem; }
        html[data-theme-family="modern"] .hist-re-score { border-radius: var(--m-radius-sm, 8px); overflow: hidden; }
        html[data-theme-family="modern"] .hist-re-flag { border-radius: var(--m-radius-sm, 6px); }
        .hist-hist { display: block; }
        .hist-h-hit { cursor: pointer; }
        .hist-h-hit:hover { filter: brightness(1.15); }
        .hist-h-sel:not([fill="none"]) { stroke: var(--hist-text); stroke-width: 2px; paint-order: stroke; }
        .hist-h-sel[fill="none"] { opacity: .8; }
        .hist-h-flow { fill-opacity: .24; transition: fill-opacity .12s; } .hist-h-flow:hover { fill-opacity: .4; } .hist-h-flow.hist-h-sel { fill-opacity: .5; stroke: none !important; }
        html[data-theme-mode="light"] .hist-h-flow:not(:hover, .hist-h-sel) { fill-opacity: .2; }
        .hist-h-controls { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
        .hist-h-note { font-size: 10.5px; fill: var(--hist-text); paint-order: stroke; stroke: var(--hist-bg, rgba(0,0,0,.55)); stroke-width: 3px; font-weight: bold; }
        html[data-theme-family="modern"] .hist-h-note { stroke: var(--m-surface); }
        .hist-l-scroll { overflow-x: auto; }
        .hist-l-row { stroke: var(--hist-line); stroke-dasharray: 2 4; }
        .hist-l-name { font-size: 12px; fill: var(--hist-text); font-weight: bold; paint-order: stroke; stroke: rgba(0,0,0,.4); stroke-width: 2px; }
        html[data-theme-family="modern"] .hist-l-name { stroke: var(--m-surface); stroke-width: 3px; }
        .hist-l-node { stroke: #fff; stroke-width: 2; }
        .hist-l-end { font-size: 14px; fill: #e05555; font-weight: bold; }
        .hist-sub-title { font-size: .8rem; color: var(--hist-text); margin: 6px 0 4px; }
        .hist-succ-row { display: flex; align-items: center; gap: 6px; margin: 4px 0 8px; }
        .hist-succ-row select { flex: 1; min-width: 0; }
        .hist-succ-row input[type="text"] { flex: 1; min-width: 0; }
        .hist-succ-row .hist-btn { flex: none; white-space: nowrap; }
        .hist-field select { flex: 1; min-width: 0; }
        .hist-h-legend { margin: 0 0 10px; position: sticky; top: 0; background: inherit; z-index: 1; padding: 4px 0; }
        .hist-h-chs { margin-bottom: 8px; }
        .hist-h-seg { font-size: 11.5px; font-weight: 600; pointer-events: none; }
        .hist-h-delta { font-size: 10px; font-weight: 600; fill: var(--hist-text); opacity: .85; pointer-events: none; }
        .hist-h-hint { flex-basis: 100%; font-size: .72rem; } .hist-h-key { display: inline-block; width: 18px; height: 0; margin-right: 5px; vertical-align: middle; border-top: 3px solid #e0b030; } .hist-h-key.ext { border-top-style: dashed; } .hist-h-key.coal { border-color: var(--hist-dim); }
        html[data-theme-family="modern"] .hist-h-bar { rx: 4px; }
        .hist-h-lab { font-size: 12px; font-weight: 600; fill: var(--hist-text); }
        .hist-h-sub { font-size: 10px; fill: var(--hist-dim); }
        .hist-h-gov-lab { font-size: 9.5px; fill: #e0b030; } html[data-theme-family="modern"] .hist-h-gov-lab { fill: var(--m-gold); }
        .hist-h-under { stroke: #e0b030; stroke-width: 3px; pointer-events: none; } .hist-h-ext { stroke-dasharray: 6 4; }
        .hist-h-under-lab { font-size: 10px; font-weight: 600; fill: var(--hist-text); pointer-events: none; }
        .hist-h-half { stroke: var(--hist-text); stroke-dasharray: 2 4; opacity: .35; }
        .hist-legend { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .75rem; color: var(--hist-dim); margin-top: 4px; }
        .hist-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
        .hist-tablewrap { overflow-x: auto; }
        .hist-table { border-collapse: collapse; width: 100%; font-size: .78rem; color: var(--hist-text); }
        .hist-table th, .hist-table td { padding: 4px 6px; border-bottom: 1px solid var(--hist-line); text-align: right; white-space: nowrap; }
        .hist-table th:first-child, .hist-table td:first-child { text-align: left; }
        .hist-table th { color: var(--hist-dim); font-weight: normal; }
        .hist-table td.hist-gov { font-weight: bold; }
        .hist-table small { margin-left: 3px; font-size: .68rem; } .hist-up { color: #3fbf7f; } .hist-down { color: #e05555; }
        .hist-fold { border: 1px solid var(--hist-line); padding: 0 10px; margin-bottom: 8px; }
        .hist-fold > summary { cursor: pointer; padding: 8px 0; font-size: .85rem; color: var(--hist-text); }
        .hist-fold[open] { padding-bottom: 10px; }
        .hist-snap { display: flex; align-items: center; gap: 6px; padding: 4px 0; border-bottom: 1px solid var(--hist-line); }
        .hist-snap input { flex: 1; min-width: 0; }
        .hist-snap .hist-dim { font-size: .72rem; white-space: nowrap; }
        .hist-x { cursor: pointer; background: transparent; border: 1px solid var(--hist-line); color: var(--hist-dim); font-family: inherit; padding: 1px 7px; }
        .hist-x-ph { width: 26px; }
        .hist-empty { text-align: center; padding: 26px 10px; color: var(--hist-dim); font-size: .85rem; line-height: 1.7; border: 1px dashed var(--hist-line); }
        .hist-empty-icon { font-size: 1.8rem; }
        .hist-field { display: flex; align-items: center; gap: 8px; margin: 6px 0; font-size: .82rem; color: var(--hist-dim); }
        .hist-field span { min-width: 5em; } .hist-field input { flex: 1; min-width: 0; }
        .hist-markup { width: 100%; box-sizing: border-box; min-height: 180px; font-family: monospace; font-size: .75rem; }
        /* 원내 구성 틀 — 위키 문서 모양을 따라 늘 밝은 바탕 */
        .hist-wikiwrap { display: flex; justify-content: center; }
        .nbx2 { width: 100%; max-width: 640px; background: #fff; border: 3px solid color-mix(in srgb, var(--nb-frame) 100%, #bbb); color: #222; font-family: 'Pretendard', 'Noto Sans KR', 'Malgun Gothic', sans-serif; box-sizing: border-box; text-align: center; }
        /* 네온 테마에서는 틀 안쪽 글자도 둥근모로 (라이트 · 다크는 Pretendard) */
        html:not([data-theme-family="modern"]) .nbx2 { font-family: 'NeoDunggeunmo', 'VT323', monospace; }
        html:not([data-theme-family="modern"]) .nbx2 .nb-title, html:not([data-theme-family="modern"]) .nbx2 .nb-pname, html:not([data-theme-family="modern"]) .nbx2 .nb-seat { font-weight: normal; }
        .nbx2 .nb-head { background: var(--nb-frame); color: var(--nb-ffg); display: flex; align-items: center; justify-content: center; gap: 16px; padding: 14px 20px; text-align: left; border-bottom: 1px solid rgba(0,0,0,.12); }
        .nbx2 .nb-emblem img { max-height: 60px; max-width: 96px; display: block; }
        .nbx2 .nb-sep { align-self: stretch; width: 1px; background: currentColor; opacity: .35; }
        .nbx2 .nb-nation { font-weight: 700; font-size: 16px; }
        .nbx2 .nb-title { font-weight: 800; font-size: 24px; }
        .nbx2 .nb-body > summary { list-style: none; cursor: pointer; font-weight: 700; padding: 9px 0; background: #fff; }
        .nbx2 .nb-body > summary::-webkit-details-marker { display: none; }
        .nbx2 .nb-cab { background: #dedede; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
        .nbx2 .nb-cab b { font-size: 16px; } .nbx2 .nb-cab small { font-size: 13px; font-weight: 700; }
        .nbx2 .nb-sec { background: #dee5e5; font-weight: 800; font-size: 17px; padding: 8px; }
        .nbx2 .nb-row { display: grid; gap: 1px; background: rgba(255,255,255,.75); }
        .nbx2 .nb-party { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 14px 8px; min-height: 96px; }
        .nbx2 .nb-party.k1, .nbx2 .nb-party.k2 { min-height: 128px; }
        .nbx2 .nb-logo { max-height: 46px; max-width: 80%; display: block; }
        /* 흰 바탕 로고: 카드 폭을 정해 둬야 크기 정보가 없는 SVG(예: 녹색당)도 줄어들지 않는다 */
        .nbx2 .nb-logo-card { display: block; width: 72%; background: #fff; border-radius: var(--m-radius-sm, 6px); padding: 5px 10px; box-sizing: border-box; }
        .nbx2 .nb-logo-card .nb-logo { width: 100%; height: 46px; max-width: none; max-height: none; object-fit: contain; }
        .nbx2 .nb-party.k1 .nb-logo-card .nb-logo, .nbx2 .nb-party.k2 .nb-logo-card .nb-logo { height: 58px; }
        .nbx2 .nb-party.k1 .nb-logo, .nbx2 .nb-party.k2 .nb-logo { max-height: 58px; }
        .nbx2 .nb-pname { font-weight: 800; font-size: 17px; line-height: 1.2; word-break: keep-all; }
        .nbx2 .nb-party.k1 .nb-pname, .nbx2 .nb-party.k2 .nb-pname { font-size: 20px; }
        .nbx2 sup { font-size: .6em; margin-left: 1px; }
        .nbx2 .nb-seat { display: inline-block; background: #fff; border-radius: var(--m-radius-sm, 5px); padding: 1px 7px; font-weight: 800; font-size: 15px; line-height: 1.45; white-space: nowrap; }
        .nbx2 .nb-seat.split { padding: 0; display: inline-flex; overflow: hidden; border: 1.5px solid #fff; background: #fff; }
        .nbx2 .nb-seat.split > span { padding: 1px 6px; }
        .nbx2 .nb-seat.split .a { color: #fff; clip-path: polygon(0 0, 100% 0, calc(100% - 5px) 100%, 0 100%); padding-right: 9px; }
        .nbx2 .nb-small { background: #808080; color: #fff; font-weight: 800; font-size: 17px; padding: 9px; }
        .nbx2 .nb-total { background: var(--nb-frame); color: var(--nb-ffg); font-weight: 800; font-size: 17px; padding: 9px; border-top: 1px solid rgba(0,0,0,.08); }
        .nbx2 .nb-total small { font-weight: 500; opacity: .8; font-size: 12px; }
        .nbx2 .nb-notes { background: #f2f2f2; font-size: 13px; line-height: 1.75; padding: 10px 14px; color: #333; }
        .nbx2 .nb-legend { margin-top: 6px; } .nbx2 .nb-legend .nb-seat { font-size: 12px; border-color: #999; }
        .nbx2 .nb-foot { font-size: 15px; font-weight: 700; padding: 10px; border-top: 1px solid #ddd; }
        .nbx2 .nb-foot b { font-weight: 900; }
        .nbx2 .nb-fbtn { all: unset; cursor: pointer; font-weight: 500; color: #555; padding: 0 2px; border-radius: 3px; }
        .nbx2 .nb-fbtn:hover { background: rgba(0,0,0,.06); color: #111; }
        .nbx2 .nb-fbtn.on { font-weight: 900; color: #111; }
        /* 원외정당 틀 — 흰 머리(국기 + 제목), 흰 칸 세 개씩 */
        .nbx2.nbx-out { border-color: var(--nb-frame); }
        .nbx-out .nb-ohead { background: #fff; padding: 12px 16px 14px; border-bottom: 1px solid #e3e3e3; display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .nbx-out .nb-oflag { max-height: 70px; max-width: 110px; display: block; }
        .nbx-out .nb-otitle { font-size: 24px; font-weight: 800; color: var(--nb-ink); }
        .nbx-out .nb-orow { display: grid; grid-template-columns: repeat(3, 1fr); border-top: 1px solid #e3e3e3; }
        .nbx-out .nb-ocell { background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 12px 8px; min-height: 120px; }
        .nbx-out .nb-ocell + .nb-ocell { border-left: 1px solid #e3e3e3; }
        .nbx-out .nb-oempty { background: #f4f4f4; }
        .nbx-out .nb-ologo { max-height: 52px; max-width: 86%; display: block; object-fit: contain; }
        .nbx-out .nb-ocard { display: block; width: 72%; border-radius: var(--m-radius-sm, 6px); padding: 5px 8px; box-sizing: border-box; }
        .nbx-out .nb-ocard .nb-ologo { width: 100%; height: 44px; max-width: none; max-height: none; }
        .nbx-out .nb-oname { font-size: 17px; font-weight: 800; word-break: keep-all; }
        .nbx-out .nb-oabbr { font-size: 16px; font-weight: 800; }
        .nbx-out .nb-oempty-all { background: #fff; padding: 22px 12px; color: #555; font-size: 14px; line-height: 1.7; border-top: 1px solid #e3e3e3; }
        .nbx-out .nb-oempty-all small { color: #888; }
        #dispPanelWiki .hist-wikiwrap { padding: 4px 0 10px; }
        .hist-wk-form .hist-field > span:first-child { min-width: 5.2em; }
        .hist-wk-form .hist-field input[type=text] { flex: 1; min-width: 0; }
        .hist-wk-form .hist-field input[type=checkbox] { flex: none; width: 16px; height: 16px; margin: 0; }
        @media (max-width: 520px) { .nbx2 .nb-pname { font-size: 15px; } .nbx2 .nb-party.k1 .nb-pname, .nbx2 .nb-party.k2 .nb-pname { font-size: 17px; } .nbx2 .nb-title { font-size: 20px; } }
        /* 냉전 국가 순위 */
        .hist-rk { border: 1px solid var(--hist-line); background: var(--hist-soft); padding: 12px; }
        .hist-rk-title { font-size: 1.15rem; text-align: center; color: var(--hist-text); letter-spacing: 2px; margin-bottom: 6px; }
        .hist-rk-blocs { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: .74rem; color: var(--hist-dim); margin-bottom: 10px; }
        .hist-rk-blocs i { display: inline-block; width: 10px; height: 10px; margin-right: 4px; vertical-align: middle; }
        .hist-rk-row { display: grid; grid-template-columns: 1.8em 1.7em minmax(0, 1fr) minmax(36px, 70px) 2.4em 2.4em; align-items: center; gap: 6px; padding: 6px 4px 6px 8px; border-left: 4px solid var(--bloc); border-bottom: 1px solid var(--hist-line); font-size: .85rem; color: var(--hist-text); }
        .hist-rk-row.self { background: color-mix(in srgb, var(--hist-acc) 10%, transparent); }
        .hist-rk-no { font-size: 1rem; color: var(--hist-dim); text-align: center; }
        .hist-rk-row:nth-child(-n+5) .hist-rk-no { color: #e0b030; }
        .hist-rk-flag { font-size: 1.1rem; text-align: center; } .hist-rk-flagimg { width: 1.6em; height: 1.07em; object-fit: cover; display: block; box-shadow: 0 0 0 1px rgba(127,127,127,.35); }
        .hist-rk-e-flag { position: relative; display: flex; align-items: center; justify-content: center; height: 30px; border: 1px dashed var(--hist-line); cursor: pointer; }
        .hist-rk-e-flag.self { cursor: default; border-style: solid; opacity: .7; }
        .hist-rk-e-flag .hist-rk-flagimg { width: 30px; height: 20px; }
        .hist-rk-e-unflag { position: absolute; top: -6px; right: -6px; width: 16px; height: 16px; line-height: 14px; padding: 0; font-size: 11px; border-radius: 50%; border: 1px solid var(--hist-line); background: var(--hist-soft, #111); color: var(--hist-text); cursor: pointer; }
        .hist-rk-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hist-rk-name em { font-style: normal; font-size: .68rem; color: var(--hist-acc); border: 1px solid var(--hist-acc); padding: 0 4px; margin-left: 4px; }
        .hist-rk-bloc { font-size: .7rem; color: var(--hist-dim); }
        .hist-rk-bar { height: 6px; background: rgba(127,127,127,.2); } .hist-rk-bar span { display: block; height: 100%; background: var(--bloc); }
        .hist-rk-score { text-align: right; }
        .hist-rk-mv { font-size: .72rem; text-align: right; color: var(--hist-dim); } .hist-rk-mv.up { color: #3fbf7f; } .hist-rk-mv.down { color: #e05555; }
        .hist-rk-ideo { display: block; font-size: .66rem; color: var(--hist-dim); overflow: hidden; text-overflow: ellipsis; }
        .hist-bloc-bar { display: flex; height: 14px; gap: 1px; margin: 6px 0; background: rgba(127,127,127,.15); }
        .hist-bloc-bar span { display: block; height: 100%; }
        .hist-bloc { border: 1px solid var(--hist-line); border-left: 5px solid var(--bloc); padding: 10px; margin-bottom: 10px; background: var(--hist-soft); }
        .hist-bloc-head { display: flex; align-items: center; gap: 6px; }
        .hist-bloc-head input[type=color] { width: 34px; height: 30px; padding: 0; border: none; background: none; cursor: pointer; flex-shrink: 0; }
        .hist-bloc-name { flex: 1; min-width: 0; font-size: .95rem; }
        .hist-bloc-desc { width: 100%; box-sizing: border-box; margin: 6px 0 2px; font-size: .8rem; }
        .hist-ichip { display: inline-flex; align-items: center; gap: 4px; font-size: .78rem; padding: 3px 4px 3px 9px; border: 1px solid var(--bloc); color: var(--hist-text); }
        .hist-ichip small { color: var(--hist-dim); }
        .hist-ichip button { cursor: pointer; border: none; background: transparent; color: var(--hist-dim); font-family: inherit; padding: 0 3px; }
        html[data-theme-family="modern"] .hist-bloc { border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .hist-ichip { border-radius: var(--m-radius-lg, 999px); }
        .hist-rk-edit { display: grid; grid-template-columns: 3em minmax(0, 1fr) minmax(0, 1fr) 3.8em; grid-template-areas: "flag name name del" "flag bloc ideo score"; gap: 5px 6px; align-items: center; padding: 6px 0; border-bottom: 1px dashed var(--hist-line); }
        .hist-rk-edit > .hist-rk-e-flag { grid-area: flag; height: 100%; min-height: 30px; }
        .hist-rk-edit > .hist-rk-e-name { grid-area: name; }
        .hist-rk-edit > .hist-rk-e-bloc { grid-area: bloc; }
        .hist-rk-edit > .hist-rk-e-ideo { grid-area: ideo; }
        .hist-rk-edit > .hist-rk-e-score { grid-area: score; }
        .hist-rk-edit > .hist-x, .hist-rk-edit > .hist-x-ph { grid-area: del; justify-self: end; }
        .hist-rk-edit input, .hist-rk-edit select { min-width: 0; box-sizing: border-box; }
        html[data-theme-family="modern"] .hist-btn, html[data-theme-family="modern"] .hist-x { border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .hist-btn.primary { background: var(--m-accent); color: var(--m-on-accent); border-color: var(--m-accent); }
        html[data-theme-family="modern"] .hist-card, html[data-theme-family="modern"] .hist-fold, html[data-theme-family="modern"] .hist-rk, html[data-theme-family="modern"] .hist-empty { border-radius: var(--m-radius-lg, 12px); }
        html[data-theme-family="modern"] .hist-seg { border-radius: var(--m-radius-lg, 999px); overflow: hidden; }
        html[data-theme-family="modern"] .hist-seg button.on { color: var(--m-on-accent); }
        html[data-theme-family="modern"] .hist-rk-name em { border-radius: var(--m-radius-lg, 999px); }
    `;
    document.head.appendChild(style);
    window.addEventListener('load', () => setTimeout(refresh, 0));
})();
