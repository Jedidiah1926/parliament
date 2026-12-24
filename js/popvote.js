// ===== Hemicycle 1.5.9 "Pops" — 지방선거 · 국민투표 =====
// 두 선거 모두 지역구 인구(국가 › 지역구 지도의 "인구")로 실제 득표수를 계산한다:
//   유권자 = 인구, 투표자 = 인구 × 투표율(지역마다 조금씩 흔들림), 득표 = 투표자 × 득표율
//   - 지방선거: 단위(권역 또는 지역구)마다 단체장 1명 — 최다 득표 정당이 당선. 정당 득표율은 지역구 성향(%)
//     (없으면 지지율 탭의 전국 지지율) + 노이즈, 후보 단일화("총선 지역구" 적용)도 반영
//   - 국민투표: 정당마다 찬성 · 중립 · 반대 입장을 정하면, 지역구별로 그 정당 지지층이 입장대로 찬반을 나눠
//     찬성 · 반대 득표와 투표율이 나온다. 투표율 기준(예: 50%)을 켜면 그 아래일 때는 결과와 상관없이 부결
// main.js의 전역 상태(parties · districtGrid · districtPopulation · regions …)를 읽기만 하고, 기록은 여기서 관리한다
// (저장 · 불러오기는 main.js getAppState/setAppState가 PopVote.getState/setState를 부름)
/* global parties, districtGrid, districtPopulation, districtNames, districtSvgTendency, districtRegionMap, regions,
   elecStore, chamberList, chamberDisplayName, inKeyFor, applyCandidateUnions, renderDistrictSvgInto, districtSvgMapFor,
   tendencyColorForPct, escapeHtmlText, showCustomAlert, showCustomConfirm, IND_IDEOLOGY_ID */
(function () {
    'use strict';

    const MAX_RECORDS = 30;
    const DEFAULT_POP = 100000;      // 인구를 안 적은 지역구
    const NATION_VOTERS = 10000000;  // 지역구가 하나도 없을 때(국민투표 전국 단위)
    const STANCE_YES = { yes: 0.85, neutral: 0.5, no: 0.15 };

    const S = {
        // holders: 현직 단체장 { '<단위>:<원>:<권역 id | 지역구 키>': { partyId, name, photo, office, since } }
        local: { title: '', year: '', officeRegion: i18n('sim.popvote.1'), officeDistrict: i18n('sim.popvote.2'), doRegion: true, doDistrict: true, chamber: 'house', turnout: 55, noise: 8, records: [], last: null, holders: {}, offices: {} },
        ref: { question: '', year: '', chamber: 'house', turnout: 55, quorumOn: true, quorum: 50, stances: {}, records: [], last: null },
    };

    const ge = id => document.getElementById(id);
    const esc = s => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s == null ? '' : s)) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])));
    const fmt = n => Math.round(n).toLocaleString('ko-KR');
    const pct = (a, b) => (b > 0 ? (a / b * 100) : 0);
    const rand = (a) => (Math.random() * 2 - 1) * a;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    // 선거일 자동 — 연도를 비우면 지금 게임 연도, 기록에는 그때의 게임 날짜 (js/main.js)
    const autoYear = () => (typeof nationYearAuto === 'function' ? nationYearAuto() : '');
    const gameDate = () => (typeof formatNationDate === 'function' ? formatNationDate() : '');
    const partyById = id => parties.find(p => String(p.id) === String(id)) || null;
    const chamberOk = ch => chamberList().includes(ch) ? ch : 'house';
    const runningParties = () => parties.filter(p => p.status !== 'banned' && p.status !== 'dissolved');

    // ---- 지역구 · 인구 ----
    // 미수복 지역(1.6.7 — js/unrecovered.js) · 종속국 땅(1.6.8 — js/vassals.js)은 선거에서 뺀다
    const excluded = k => (typeof window.isDistrictUnrecovered === 'function' && window.isDistrictUnrecovered(k))
        || (typeof window.isDistrictVassal === 'function' && window.isDistrictVassal(k));
    function districtKeys(ch) { return Object.keys(districtGrid[ch] || {}).filter(k => !excluded(k)); }
    function popOf(ch, key) {
        const v = districtPopulation[ch]?.[key] ?? districtPopulation.house?.[key];
        return Number.isFinite(v) && v > 0 ? v : null;
    }
    function nameOf(ch, key) { return districtNames[ch]?.[key] || districtNames.house?.[key] || key; }
    // 시민 · 이민자(1.6.1 — js/people.js): 유권자 = 시민 + (그 선거에 투표권이 있으면) 이민자, 이민자 성향도 섞는다
    const voterPop = (ch, key, kind, pop) => (window.HemiVoters ? window.HemiVoters.electorate(ch, key, kind, pop) : pop);
    const voterShares = (ch, key, kind, shares) => (window.HemiVoters ? window.HemiVoters.shares(ch, key, kind, shares) : shares);

    // 지역구 하나의 정당별 득표율(합 100) — 성향이 있으면 성향, 없으면 전국 지지율
    // noUnions: 지방선거 연대(1.6.8 — window.HemiLocalAlliance)가 단위마다 단일후보를 정할 때는 총선 지역구 단일화를 쓰지 않는다
    function partySharesFor(ch, key, noise, noUnions) {
        const list = runningParties();
        const tend = typeof districtTendencyFor === 'function' ? districtTendencyFor(key, ch).values : (districtSvgTendency[key]?.[ch] || {}); // 지역구 성향 → 없으면 권역 성향
        const hasTend = list.some(p => (tend[p.id] || 0) > 0);
        const store = elecStore[ch] || {};
        const raw = {};
        list.forEach(p => {
            const base = hasTend ? (tend[p.id] || 0) : (store[p.id]?.prob || 0);
            raw[p.id] = base;
        });
        const united = !noUnions && typeof applyCandidateUnions === 'function' ? applyCandidateUnions(raw, 'district', { chamber: ch, key }) : { scores: raw, withdrawn: new Set() };
        const withdrawn = united.withdrawn;
        // 지역구 · 권역 무당층(여론 › 시민 성향) — 성향을 쓸 때만, 후보를 낸 정당들에 나눈다 (js/main.js)
        const scores = hasTend && typeof districtSpreadUndecided === 'function' && typeof districtUndecidedFor === 'function'
            ? districtSpreadUndecided(united.scores, list.filter(p => !withdrawn.has(String(p.id))).map(p => p.id), districtUndecidedFor(key, ch))
            : united.scores;
        const out = {};
        let total = 0;
        list.forEach(p => {
            if (withdrawn.has(String(p.id))) return;
            const v = scores[p.id] || 0;
            if (v <= 0) return;
            out[p.id] = Math.max(0, v + rand(noise));
            total += out[p.id];
        });
        if (total <= 0) return {};
        Object.keys(out).forEach(k => { out[k] = out[k] / total; });
        return out;
    }

    // ===================== 지방선거 =====================
    // 두 단계를 한 번에 뽑는다 (둘 중 하나만도 가능):
    //   권역 단체장(예: 지사) — 권역마다 1명, 권역에 속한 지역구 표를 모두 합쳐 최다 득표
    //   지역구 단체장(예: 시장) — 지역구마다 1명
    // 결과를 "현직에 반영"하면 내각 화면처럼 권역장 아래에 그 권역의 지역구장이 붙은 현황으로 남는다
    const LEVELS = ['region', 'district'];
    function regionUnits(ch) {
        const keys = districtKeys(ch);
        return (regions[ch] || []).map(r => ({ id: r.id, name: r.name, color: r.color, keys: keys.filter(k => districtRegionMap[ch]?.[k] === r.id) })).filter(u => u.keys.length);
    }
    function districtUnits(ch) { return districtKeys(ch).map(k => ({ id: k, name: nameOf(ch, k), keys: [k] })); }
    function unitsOf(ch, level) { return level === 'region' ? regionUnits(ch) : districtUnits(ch); }
    const officeOf = level => (level === 'region' ? S.local.officeRegion : S.local.officeDistrict) || (level === 'region' ? i18n('sim.popvote.1') : i18n('sim.popvote.2'));
    // 권역 · 지역구마다 따로 정한 직책 (예: 서울 특별시장, 경기 도지사) — S.local.offices['<단위>:<원>:<권역 id | 지역구 키>']
    // 정하지 않은 곳은 단계 기본 직책(위 officeOf)
    const customOffice = (unit, ch, id) => String(S.local.offices?.[`${unit}:${ch}:${id}`] || '').trim();
    const officeFor = (unit, ch, id) => customOffice(unit, ch, id) || officeOf(unit);
    // 현직 단체장의 직책: 따로 정한 직책 → 당선 때 기록된 직책 → 단계 기본 직책
    const holderOffice = (unit, ch, id, h) => customOffice(unit, ch, id) || (h && h.office) || officeOf(unit);

    // 지역구 하나의 개표 — 표는 권역 · 지역구 두 선거에 같이 쓰지 않고 선거마다 따로 흔든다
    function countDistrict(ch, k, L, noUnions) {
        let pop = popOf(ch, k); let missing = false;
        if (pop == null) { pop = DEFAULT_POP; missing = true; }
        pop = voterPop(ch, k, 'local', pop);
        const turnout = clamp(L.turnout + rand(5), 5, 100) / 100;
        const cast = Math.round(pop * turnout);
        const votes = {};
        Object.entries(voterShares(ch, k, 'local', partySharesFor(ch, k, L.noise, noUnions))).forEach(([pid, s]) => { votes[pid] = cast * s; });
        return { pop, cast, votes, missing };
    }
    function runLevel(ch, level, L) {
        let missingPop = 0;
        // 지방선거 연대(1.6.8 — js/vassals.js)가 있으면 단위(권역 · 지역구)마다 연대의 단일후보를 정한다
        const LA = window.HemiLocalAlliance && window.HemiLocalAlliance.active(ch) ? window.HemiLocalAlliance : null;
        const units = unitsOf(ch, level);
        if (LA && LA.prepare) LA.prepare(ch, level, units); // 나눠 맡는 방식은 단위들을 미리 정해 둔다
        const results = units.map(u => {
            let votes = {};
            let voters = 0, electorate = 0;
            u.keys.forEach(k => {
                const c = countDistrict(ch, k, L, !!LA);
                if (c.missing) missingPop++;
                electorate += c.pop; voters += c.cast;
                Object.entries(c.votes).forEach(([pid, v]) => { votes[pid] = (votes[pid] || 0) + v; });
            });
            let alliances = null;
            if (LA) { const r = LA.resolve(ch, level, u, votes, voters); votes = r.votes; alliances = r.notes.length ? r.notes : null; }
            Object.keys(votes).forEach(pid => { votes[pid] = Math.round(votes[pid]); if (votes[pid] <= 0) delete votes[pid]; });
            const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1]);
            return { id: u.id, name: u.name, office: officeFor(level, ch, u.id), keys: u.keys, electorate, voters, votes, winner: ranked[0] ? ranked[0][0] : null, ...(alliances ? { alliances } : {}) };
        });
        return { unit: level, office: officeOf(level), results, missingPop };
    }

    function runLocal() {
        readLocalInputs();
        const L = S.local;
        const ch = chamberOk(L.chamber);
        const want = LEVELS.filter(lv => (lv === 'region' ? L.doRegion : L.doDistrict));
        if (!want.length) { showCustomAlert(i18n('sim.popvote.3')); return; }
        if (!districtKeys(ch).length) {
            showCustomAlert(i18n('sim.popvote.4'));
            return;
        }
        const levels = want.map(lv => runLevel(ch, lv, L)).filter(lv => lv.results.length);
        if (!levels.length) { showCustomAlert(i18n('sim.popvote.5')); return; }
        const year = L.year || autoYear(); // 비우면 지금 게임 연도
        const rec = {
            id: 'loc' + Date.now().toString(36),
            title: L.title || i18n('sim.popvote.7', { year: year ? year + (i18n('sim.popvote.6') + " ") : '' }),
            year, gameDate: gameDate(), chamber: ch, levels, at: Date.now(),
        };
        L.last = rec;
        L.records.unshift(rec);
        L.records = L.records.slice(0, MAX_RECORDS);
        recordsChanged();
        renderLocal();
        showOnDisplay('local', rec, true);
    }
    // 예전(한 단계만 뽑던) 기록도 같은 모양으로
    function levelsOf(rec) {
        if (Array.isArray(rec.levels)) return rec.levels;
        return rec.results ? [{ unit: rec.unit || 'district', office: rec.office || i18n('sim.popvote.8'), results: rec.results, missingPop: rec.missingPop || 0 }] : [];
    }

    function levelSummary(lv) {
        const won = {}, total = {};
        let allVotes = 0, voters = 0, electorate = 0;
        lv.results.forEach(r => {
            if (r.winner != null) won[r.winner] = (won[r.winner] || 0) + 1;
            Object.entries(r.votes).forEach(([pid, v]) => { total[pid] = (total[pid] || 0) + v; allVotes += v; });
            voters += r.voters; electorate += r.electorate;
        });
        const rows = Object.keys(total).filter(pid => total[pid] > 0 || won[pid]).map(pid => ({ pid, won: won[pid] || 0, votes: total[pid] }))
            .sort((a, b) => b.won - a.won || b.votes - a.votes);
        return { rows, allVotes, voters, electorate };
    }

    function renderLocalResult(rec, box, withMap) {
        if (!rec) { box.innerHTML = ''; return; }
        const levels = levelsOf(rec);
        const first = levels[0] ? levelSummary(levels[0]) : null;
        const missing = Math.max(0, ...levels.map(l => l.missingPop || 0));
        const canToggle = !withMap && hasMap(rec.chamber); // 오른쪽 결과 탭은 위에 큰 지도가 따로 있다
        box.innerHTML = `
            <div class="pv-result">
                <div class="pv-result-title">${esc(rec.title)} <span class="pv-dim">— ${levels.map(l => i18n('sim.popvote.9', { office: esc(l.office), results: l.results.length })).join(' · ')}</span></div>
                ${first ? `<div class="pv-dim pv-small">${esc(i18n('sim.popvote.10'))} ${pct(first.voters, first.electorate).toFixed(1)}${esc(i18n('sim.popvote.11'))} ${fmt(first.electorate)}${esc(i18n('sim.popvote.12'))} ${fmt(first.voters)}${esc(i18n('sim.legis.26'))}${missing ? esc((" " + i18n('sim.popvote.13', { missing, DEFAULT_POP: fmt(DEFAULT_POP) }))) : ''}</div>` : ''}
                ${rec.applied ? `<div class="pv-applied">${esc(i18n('sim.popvote.14'))}</div>` : `<button type="button" class="pv-apply" onclick="PopVote.applyLocal('${rec.id}')">${esc(i18n('sim.popvote.15'))}</button>`}
                ${withMap ? '<div class="pv-map" data-map="local"></div>' : ''}
                ${levels.map(lv => { const sum = levelSummary(lv); const unitWord = lv.unit === 'region' ? i18n('sim.mainContentNation.3') : i18n('sim.contentTerritory.1'); return `
                <div class="pv-level-head">${esc(lv.office)} <span class="pv-dim">(${unitWord} ${lv.results.length}${esc(i18n('sim.popvote.16'))}</span></div>
                <table class="pv-table">
                    <thead><tr><th>${esc(i18n('sim.mainContentSetup.2'))}</th><th>${esc(i18n('sim.revolution.120'))}</th><th>${esc(i18n('sim.popvote.17'))}</th><th>${esc(i18n('sim.popvote.18'))}</th></tr></thead>
                    <tbody>${sum.rows.map(r => { const p = partyById(r.pid); return `
                        <tr><td><span class="pv-dot" style="background:${p ? p.color : '#888'}"></span>${esc(p ? p.name : '?')}</td>
                        <td>${r.won}</td><td>${fmt(r.votes)}</td><td>${pct(r.votes, sum.allVotes).toFixed(1)}%</td></tr>`; }).join('')}</tbody>
                </table>
                <details class="pv-details${canToggle ? ' pv-units-host' : ''}" data-level="${levels.indexOf(lv)}"><summary>${unitWord}${esc(i18n('sim.popvote.19'))}${lv.results.length})</summary>
                    ${canToggle ? unitsToggleHtml() : ''}
                    <div class="pv-units">${lv.results.map(r => {
                        const p = partyById(r.winner);
                        const top = Object.entries(r.votes).sort((a, b) => b[1] - a[1]).slice(0, 3);
                        const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
                        return `<div class="pv-unit" style="border-left-color:${p ? p.color : '#888'}">
                            <div><b>${esc(r.name)}</b>${r.office && r.office !== lv.office ? ` <span class="pv-dim">${esc(r.office)}</span>` : ''} — ${esc(p ? p.name : esc(i18n('sim.popvote.20')))}</div>
                            <div class="pv-dim pv-small">${top.map(([pid, v]) => i18n('sim.popvote.21', { name: esc(partyById(pid)?.name || '?'), v: fmt(v), all: pct(v, all).toFixed(1) })).join(' · ')} ${esc(i18n('sim.popvote.22'))} ${pct(r.voters, r.electorate).toFixed(1)}%</div>
                            ${(r.alliances || []).map(a => `<div class="pv-dim pv-small">🤝 ${esc(a.name)} ${esc(i18n('sim.popvote.23'))} <b>${esc(partyById(a.nominee)?.name || '?')}</b> — ${a.method === 'primary' ? i18n('sim.popvote.24', { name: Object.entries(a.scores).sort((x, y) => y[1] - x[1]).map(([pid, v]) => `${esc(partyById(pid)?.name || '?')} ${v}%`).join(' · ') }) : a.method === 'top' || !a.methodLabel ? esc(i18n('sim.popvote.25')) : esc(a.methodLabel)} ${esc(i18n('sim.popvote.26'))} ${a.transfer}%</div>`).join('')}
                        </div>`;
                    }).join('')}</div>
                    ${canToggle ? '<div class="pv-map" data-map="local-units"></div>' : ''}
                </details>`; }).join('')}
            </div>`;
        box.querySelectorAll('.pv-units-host').forEach(host => {
            const lv = levels[+host.dataset.level];
            setupUnitsHost(host, el => drawLevelMap(el, rec, lv));
        });
        const mapEl = box.querySelector('[data-map="local"]');
        if (!mapEl) return;
        // 지도: 지역구장 결과가 있으면 지역구마다, 없으면 권역마다 당선 정당 색 (권역 경계는 굵게)
        const dLv = levels.find(l => l.unit === 'district');
        const rLv = levels.find(l => l.unit === 'region');
        const byKey = {}, regionOfKey = {};
        (dLv || rLv).results.forEach(r => r.keys.forEach(k => { byKey[k] = r; }));
        if (rLv) rLv.results.forEach(r => r.keys.forEach(k => { regionOfKey[k] = r; }));
        drawMap(mapEl, rec.chamber, key => {
            const r = byKey[key];
            const p = r && partyById(r.winner);
            if (!p) return 'transparent';
            const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
            return tendencyColorForPct(p.color, 45 + pct(r.votes[r.winner] || 0, all) * 0.55);
        }, key => {
            const r = byKey[key];
            if (!r) return nameOf(rec.chamber, key);
            const p = partyById(r.winner);
            const rg = regionOfKey[key];
            const rp = rg && rg !== r ? partyById(rg.winner) : null;
            return `${r.name}: ${p ? p.name : i18n('sim.popvote.20')}${rg && rg !== r ? ` · ${rg.name} ${rLv.office}: ${rp ? rp.name : i18n('sim.popvote.20')}` : ''}`;
        }, !dLv && rLv ? key => regionOfKey[key]?.id ?? null : null);
    }

    // ===================== 현직 단체장 =====================
    // holders['<region|district>:<원>:<권역 id | 지역구 키>'] = { partyId, name, photo, office, since }
    const holderKey = (unit, ch, id) => `${unit}:${ch}:${id}`;
    // 개표 결과를 현직으로 — 같은 정당이 다시 이기면 이름 · 사진은 그대로(재선), 바뀌면 비워서 새로 적게 한다
    function applyLocal(id) {
        const rec = S.local.records.find(r => r.id === id) || (S.local.last && S.local.last.id === id ? S.local.last : null);
        if (!rec || rec.applied) return;
        const H = S.local.holders;
        levelsOf(rec).forEach(lv => lv.results.forEach(r => {
            const key = holderKey(lv.unit, rec.chamber, r.id);
            const prev = H[key];
            const same = prev && String(prev.partyId) === String(r.winner);
            H[key] = { partyId: r.winner, name: same ? prev.name : '', photo: same ? prev.photo : '', office: r.office || lv.office, since: same ? prev.since : (rec.year || '') };
        }));
        rec.applied = true;
        S.local.chamber = rec.chamber;
        renderLocal();
        showHoldersOnDisplay(true);
    }
    function setHolder(key, field, value) {
        const H = S.local.holders;
        const lv = String(key).split(':')[0];
        const h = H[key] || (H[key] = { partyId: '', name: '', photo: '', office: officeOf(lv), since: '' });
        h[field] = value;
        if (field === 'partyId' && !value && !h.name && !h.photo) delete H[key];
        renderHolders();
        if (ge('dispTabPopVote')?.dataset.view === 'holders') showHoldersOnDisplay(false);
    }
    function setOffice(key, value) {
        const v = String(value || '').trim();
        if (v) S.local.offices[key] = v; else delete S.local.offices[key];
        renderHolders();
        if (ge('dispTabPopVote')?.dataset.view === 'holders') showHoldersOnDisplay(false);
    }
    function uploadHolderPhoto(input, key) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => setHolder(key, 'photo', e.target.result);
        reader.readAsDataURL(file);
    }
    // 오른쪽 현황 화면에서 바로 이름 · 사진 넣기 — 현황 화면은 다시 그리지 않고(다음 칸으로 넘어가는 클릭 · 포커스가 끊기지 않게)
    // 그 카드만 고치고, 왼쪽 현직 단체장 목록만 다시 그린다
    function setHolderQuick(key, field, value) {
        const H = S.local.holders;
        const lv = String(key).split(':')[0];
        const h = H[key] || (H[key] = { partyId: '', name: '', photo: '', office: officeOf(lv), since: '' });
        h[field] = value;
        if (!h.partyId && !h.name && !h.photo) delete H[key];
        renderHolders();
        const card = ge('pvDisplay')?.querySelector(`.pv-hcard[data-key="${CSS.escape(key)}"]`);
        if (card && field === 'photo') {
            const ph = card.querySelector('.pv-holder-photo');
            const input = ph && ph.querySelector('input');
            if (ph) { ph.innerHTML = value ? `<img src="${value}" alt="">` : '👤'; if (input) ph.appendChild(input); }
        }
    }
    function uploadHolderPhotoQuick(input, key) {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = e => { setHolderQuick(key, 'photo', e.target.result); input.value = ''; };
        reader.readAsDataURL(file);
    }
    // 권역 → 그 권역의 지역구 묶음 (권역에 안 든 지역구는 맨 끝 "권역 없음")
    function holderTree(ch) {
        const H = S.local.holders;
        const regs = regionUnits(ch);
        const inRegion = new Set();
        const groups = regs.map(r => {
            r.keys.forEach(k => inRegion.add(k));
            return { region: r, rKey: holderKey('region', ch, r.id), head: H[holderKey('region', ch, r.id)] || null,
                districts: r.keys.map(k => ({ id: k, name: nameOf(ch, k), key: holderKey('district', ch, k), h: H[holderKey('district', ch, k)] || null })) };
        });
        const rest = districtKeys(ch).filter(k => !inRegion.has(k));
        if (rest.length) groups.push({ region: null, rKey: null, head: null, districts: rest.map(k => ({ id: k, name: nameOf(ch, k), key: holderKey('district', ch, k), h: H[holderKey('district', ch, k)] || null })) });
        return groups;
    }
    function partyOptions(sel) {
        return `<option value="">${esc(i18n('sim.popvote.27'))}</option>` + livingParties([sel]).map(p => `<option value="${p.id}" ${String(p.id) === String(sel) ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    }
    const filledH = h => !!(h && h.partyId !== '' && h.partyId != null);
    function holderEditRow(key, name, h, office, big) {
        const p = h ? partyById(h.partyId) : null;
        const [unit] = String(key).split(':');
        const custom = String(S.local.offices[key] || '');
        return `<div class="pv-holder${big ? ' pv-holder-big' : ''}" style="border-left-color:${p ? p.color : '#555'}">
            <label class="pv-holder-photo" title="${esc(i18n('sim.coup.74'))}">${h && h.photo ? `<img src="${h.photo}" alt="">` : '👤'}
                <input type="file" accept="image/*" data-key="${esc(key)}" onchange="PopVote.uploadHolderPhoto(this, this.dataset.key)"></label>
            <div class="pv-holder-main">
                <div class="pv-holder-unit">${esc(name)}
                    <span class="pv-dim pv-small">${esc(i18n('sim.popvote.28'))}</span><input type="text" class="pv-holder-office" value="${esc(custom)}" placeholder="${esc(custom ? officeOf(unit) : office)}" title="${esc(i18n('sim.popvote.29', { unit: unit === 'region' ? i18n('sim.mainContentNation.3') : i18n('sim.contentTerritory.1'), office: officeOf(unit) }))}" data-key="${esc(key)}" onchange="PopVote.setOffice(this.dataset.key, this.value)">
                    ${h && h.since ? `<span class="pv-dim">${esc(h.since)}~</span>` : ''}</div>
                <div class="pv-holder-fields">
                    <input type="text" value="${esc(h ? h.name : '')}" placeholder="${esc(i18n('sim.contentDate.11'))}" data-key="${esc(key)}" onchange="PopVote.setHolder(this.dataset.key,'name',this.value)">
                    <select data-key="${esc(key)}" onchange="PopVote.setHolder(this.dataset.key,'partyId',this.value)">${partyOptions(h ? h.partyId : '')}</select>
                </div>
            </div>
        </div>`;
    }
    function renderHolders() {
        const box = ge('pvHolders');
        if (!box) return;
        const ch = chamberOk(S.local.chamber);
        const groups = holderTree(ch);
        if (!groups.length) { box.innerHTML = ''; return; }
        const all = groups.flatMap(g => (g.region ? [g.head] : []).concat(g.districts.map(d => d.h)));
        const filled = all.filter(filledH).length;
        box.innerHTML = `
            <details class="pv-details pv-holders" ${filled ? 'open' : ''}>
                <summary>${esc(i18n('sim.popvote.30'))}${filled} / ${all.length})</summary>
                <button type="button" class="pv-holders-map" onclick="PopVote.showHolders()">${esc(i18n('sim.popvote.31'))}</button>
                ${groups.map(g => `
                <div class="pv-holder-group">
                    ${g.region ? holderEditRow(g.rKey, g.region.name, g.head, holderOffice('region', ch, g.region.id, g.head), true) : `<div class="pv-holder-nogroup">${esc(i18n('sim.popvote.32'))}</div>`}
                    <details class="pv-holder-sub"><summary>${esc(officeOf('district'))} ${g.districts.filter(d => filledH(d.h)).length} / ${g.districts.length}</summary>
                        <div class="pv-holder-list">${g.districts.map(d => holderEditRow(d.key, d.name, d.h, holderOffice('district', ch, d.id, d.h), false)).join('')}</div>
                    </details>
                </div>`).join('')}
            </details>`;
    }
    // 오른쪽 시각 화면: 내각 화면처럼 권역장 카드 아래에 그 권역의 지역구장 카드
    // key가 있으면 사진을 눌러 올리고 이름을 바로 적을 수 있는 카드 (현직 단체장 칸을 일일이 열지 않아도 되게)
    function holderCard(name, h, office, big, key) {
        const p = h ? partyById(h.partyId) : null;
        const k = key ? esc(key) : '';
        return `<div class="pv-hcard${big ? ' pv-hcard-big' : ''}" style="border-left-color:${p ? p.color : '#555'}"${key ? ` data-key="${k}"` : ''}>
            ${key ? `<label class="pv-holder-photo pv-hcard-photo${big ? '' : ' pv-holder-photo-sm'}" title="${esc(i18n('sim.popvote.33'))}">${h && h.photo ? `<img src="${h.photo}" alt="">` : '👤'}<input type="file" accept="image/*" data-key="${k}" onchange="PopVote.uploadHolderPhotoQuick(this, this.dataset.key)"></label>`
                : `<span class="pv-holder-photo${big ? '' : ' pv-holder-photo-sm'}">${h && h.photo ? `<img src="${h.photo}" alt="">` : '👤'}</span>`}
            <span class="pv-hcard-main">
                <span class="pv-hcard-office">${esc(name)} ${esc(office)}</span>
                ${key ? `<input type="text" class="pv-hcard-name pv-hcard-name-input" value="${esc(h && h.name ? h.name : '')}" placeholder="${filledH(h) ? i18n('sim.popvote.34') : i18n('sim.popvote.35')}" data-key="${k}"
                    onchange="PopVote.setHolderQuick(this.dataset.key,'name',this.value.trim())" onkeydown="if(event.key==='Enter')this.blur()">`
                : `<b class="pv-hcard-name">${esc(h && h.name ? h.name : (filledH(h) ? i18n('sim.popvote.36') : i18n('sim.core.41')))}</b>`}
                ${p ? `<span class="pv-hcard-party"><span class="pv-dot" style="background:${p.color}"></span>${esc(p.name)}</span>` : ''}
            </span>
        </div>`;
    }
    let holdersView = (() => { try { return localStorage.getItem('pvHoldersView') === 'region' ? 'region' : 'district'; } catch (e) { return 'district'; } })();
    function showHoldersOnDisplay(open) {
        const btn = ge('dispTabPopVote');
        const box = ge('pvDisplay');
        if (!btn || !box) return;
        const ch = chamberOk(S.local.chamber);
        const groups = holderTree(ch);
        btn.querySelector('.disp-tab-label').textContent = i18n('sim.popvote.37');
        btn.dataset.view = 'holders';
        btn.style.display = '';
        const counts = (list) => { const c = {}; list.forEach(h => { const pid = filledH(h) ? String(h.partyId) : ''; c[pid] = (c[pid] || 0) + 1; }); return c; };
        const chips = c => Object.keys(c).sort((a, b) => (a === '') - (b === '') || c[b] - c[a])
            .map(pid => { const p = partyById(pid); return `<span class="pv-count-chip"><span class="pv-dot" style="background:${p ? p.color : '#888'}"></span>${esc(p ? p.name : i18n('sim.core.41'))} ${c[pid]}</span>`; }).join('');
        const heads = groups.filter(g => g.region).map(g => g.head);
        const dists = groups.flatMap(g => g.districts.map(d => d.h));
        box.innerHTML = `
            <div class="pv-result">
                <div class="pv-result-title">${esc(i18n('sim.popvote.38'))}</div>
                <div class="pv-dim pv-small">${esc(i18n('sim.popvote.39'))}</div>
                ${heads.length ? `<div class="pv-level-head">${esc(officeOf('region'))} ${heads.length}${esc(i18n('sim.legis.26'))}</div><div class="pv-holder-counts">${chips(counts(heads))}</div>` : ''}
                ${dists.length ? `<div class="pv-level-head">${esc(officeOf('district'))} ${dists.length}${esc(i18n('sim.legis.26'))}</div><div class="pv-holder-counts">${chips(counts(dists))}</div>` : ''}
                ${heads.some(filledH) && dists.some(filledH) ? `<div class="pv-view-toggle pv-holders-view" role="group">${[['region', esc(i18n('sim.district.56'))], ['district', esc(i18n('sim.district.55'))]].map(([v, t]) =>
                    `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>` : ''}
                <div class="pv-map" data-map="holders"></div>
                ${groups.map(g => `
                <div class="pv-hgroup">
                    ${g.region ? holderCard(g.region.name, g.head, holderOffice('region', ch, g.region.id, g.head), true, g.rKey) : `<div class="pv-holder-nogroup">${esc(i18n('sim.popvote.32'))}</div>`}
                    <div class="pv-hgrid">${g.districts.map(d => holderCard(d.name, d.h, holderOffice('district', ch, d.id, d.h), false, d.key)).join('')}</div>
                </div>`).join('')}
            </div>`;
        // 지도: 권역별(권역장 정당 색 · 권역 안쪽 경계 없이 바깥 둘레만) / 지역구별(지역구장 정당 색 · 지역구 경계 그대로)
        // 둘 다 있으면 위 단추로 바꿔 본다 (고른 보기는 이 기기에 기억). 하나만 있으면 그 보기로
        const H = S.local.holders;
        const regionOfKey = {};
        groups.forEach(g => { if (g.region) g.region.keys.forEach(k => { regionOfKey[k] = g; }); });
        const hasHeads = heads.some(filledH), hasDists = dists.some(filledH);
        const view = hasHeads && hasDists ? holdersView : hasHeads ? 'region' : 'district';
        const mapEl = box.querySelector('[data-map="holders"]');
        box.querySelectorAll('.pv-holders-view button').forEach(b => {
            b.classList.toggle('active', b.dataset.v === view);
            b.addEventListener('click', () => {
                holdersView = b.dataset.v;
                try { localStorage.setItem('pvHoldersView', holdersView); } catch (e) { /* 저장 불가 환경 */ }
                showHoldersOnDisplay(false);
            });
        });
        const colorOf = h => { const p = filledH(h) ? partyById(h.partyId) : null; return p ? tendencyColorForPct(p.color, 75) : 'transparent'; };
        const line = (label, h) => `${label}: ${h && h.name ? h.name + ' ' : ''}${filledH(h) ? `(${partyById(h.partyId)?.name || '?'})` : i18n('sim.core.41')}`;
        drawMap(mapEl, ch, key => (view === 'region' ? colorOf(regionOfKey[key]?.head) : colorOf(H[holderKey('district', ch, key)])), key => {
            const g = regionOfKey[key];
            const dl = dists.length ? line(nameOf(ch, key), H[holderKey('district', ch, key)]) : nameOf(ch, key);
            const rl = g ? line(g.region.name, g.head) : '';
            return (view === 'region' ? [rl, dl] : [dl, rl]).filter(Boolean).join(' · ');
        }, view === 'region' ? key => regionOfKey[key]?.region.id ?? null : null);
        if (open) {
            if (typeof switchDispTab === 'function') switchDispTab('popVote');
        }
    }

    // ===================== 국민투표 =====================
    function runRef() {
        readRefInputs();
        const R = S.ref;
        const q = (R.question || '').trim();
        if (!q) { showCustomAlert(i18n('sim.popvote.40')); return; }
        const ch = chamberOk(R.chamber);
        const keys = districtKeys(ch);
        const stanceW = pid => STANCE_YES[R.stances[pid] || 'neutral'];
        const parts = [];
        let missingPop = 0;
        const partyYes = shares => Object.entries(shares).reduce((a, [pid, s]) => a + s * stanceW(pid), 0);
        if (keys.length) {
            keys.forEach(k => {
                let pop = popOf(ch, k);
                if (pop == null) { pop = DEFAULT_POP; missingPop++; }
                pop = voterPop(ch, k, 'referendum', pop);
                const shares = voterShares(ch, k, 'referendum', partySharesFor(ch, k, 5));
                const yesShare = clamp((Object.keys(shares).length ? partyYes(shares) : 0.5) + rand(0.06), 0.01, 0.99);
                const turnout = clamp(R.turnout + rand(6), 5, 100) / 100;
                const cast = Math.round(pop * turnout);
                const yes = Math.round(cast * yesShare);
                parts.push({ key: k, name: nameOf(ch, k), electorate: pop, voters: cast, yes, no: cast - yes });
            });
        } else {
            // 지역구가 없으면 전국 하나로 — 지지율 탭의 전국 지지율 사용
            const store = elecStore[ch] || {};
            const list = runningParties();
            const tot = list.reduce((a, p) => a + (store[p.id]?.prob || 0), 0);
            const shares = {};
            if (tot > 0) list.forEach(p => { if ((store[p.id]?.prob || 0) > 0) shares[p.id] = store[p.id].prob / tot; });
            const yesShare = clamp((Object.keys(shares).length ? partyYes(shares) : 0.5) + rand(0.04), 0.01, 0.99);
            const turnout = clamp(R.turnout + rand(4), 5, 100) / 100;
            const cast = Math.round(NATION_VOTERS * turnout);
            const yes = Math.round(cast * yesShare);
            parts.push({ key: null, name: i18n('sim.popvote.41'), electorate: NATION_VOTERS, voters: cast, yes, no: cast - yes });
        }
        const electorate = parts.reduce((a, x) => a + x.electorate, 0);
        const voters = parts.reduce((a, x) => a + x.voters, 0);
        const yes = parts.reduce((a, x) => a + x.yes, 0);
        const no = voters - yes;
        const turnoutPct = pct(voters, electorate);
        const quorumFail = R.quorumOn && turnoutPct < R.quorum;
        const passed = !quorumFail && yes > no;
        const rec = {
            id: 'ref' + Date.now().toString(36),
            question: q, year: R.year || autoYear(), gameDate: gameDate(), chamber: ch, quorumOn: R.quorumOn, quorum: R.quorum,
            stances: { ...R.stances }, parts, electorate, voters, yes, no, passed, quorumFail, missingPop, at: Date.now(),
        };
        R.last = rec;
        R.records.unshift(rec);
        R.records = R.records.slice(0, MAX_RECORDS);
        recordsChanged();
        renderRef();
        showOnDisplay('ref', rec, true);
    }

    function renderRefResult(rec, box, withMap) {
        if (!rec) { box.innerHTML = ''; return; }
        const yesP = pct(rec.yes, rec.voters), noP = pct(rec.no, rec.voters);
        const canToggle = !withMap && hasMap(rec.chamber) && rec.parts.some(x => x.key); // 오른쪽 결과 탭은 위에 큰 지도가 따로 있다
        const verdict = rec.passed ? i18n('sim.core.73') : rec.quorumFail ? i18n('sim.popvote.42') : i18n('sim.core.74');
        box.innerHTML = `
            <div class="pv-result">
                <div class="pv-result-title">${esc(rec.question)}${rec.year ? ` <span class="pv-dim">(${esc(rec.year)})</span>` : ''}</div>
                <div class="pv-verdict ${rec.passed ? 'pv-yes' : 'pv-no'}">${verdict}</div>
                <div class="pv-bar"><span class="pv-bar-yes" style="width:${yesP}%"></span><span class="pv-bar-no" style="width:${noP}%"></span></div>
                <div class="pv-ref-nums">
                    <div><span class="pv-dim">${esc(i18n('sim.contentVote.23'))}</span> <b>${fmt(rec.yes)}</b>${esc(i18n('sim.popvote.43'))}${yesP.toFixed(1)}%)</div>
                    <div><span class="pv-dim">${esc(i18n('sim.contentVote.24'))}</span> <b>${fmt(rec.no)}</b>${esc(i18n('sim.popvote.43'))}${noP.toFixed(1)}%)</div>
                </div>
                <div class="pv-dim pv-small">${esc(i18n('sim.popvote.10'))} ${pct(rec.voters, rec.electorate).toFixed(1)}% (${fmt(rec.voters)} / ${fmt(rec.electorate)}${esc(i18n('sim.revolution.122'))}${rec.quorumOn ? esc((" " + i18n('sim.popvote.44', { quorum: rec.quorum }))) : ''}${rec.missingPop ? esc((" " + i18n('sim.popvote.45', { missingPop: rec.missingPop, DEFAULT_POP: fmt(DEFAULT_POP) }))) : ''}</div>
                ${withMap && (rec.parts.length > 1 || rec.parts[0]?.key) ? '<div class="pv-map" data-map="ref"></div>' : ''}
                ${rec.parts.length > 1 ? `<details class="pv-details${canToggle ? ' pv-units-host' : ''}"><summary>${esc(i18n('sim.popvote.46'))}${rec.parts.length})</summary>${canToggle ? unitsToggleHtml() : ''}<div class="pv-units">${rec.parts.map(x => `
                    <div class="pv-unit" style="border-left-color:${x.yes > x.no ? 'var(--pv-yes)' : 'var(--pv-no)'}"><div><b>${esc(x.name)}</b> ${esc(i18n('sim.popvote.47'))} ${pct(x.yes, x.voters).toFixed(1)}%</div>
                    <div class="pv-dim pv-small">${esc(i18n('sim.contentVote.23'))} ${fmt(x.yes)} ${esc(i18n('sim.legis.20'))} ${fmt(x.no)} ${esc(i18n('sim.popvote.22'))} ${pct(x.voters, x.electorate).toFixed(1)}%</div></div>`).join('')}</div>${canToggle ? '<div class="pv-map" data-map="ref-units"></div>' : ''}</details>` : ''}
            </div>`;
        const host = box.querySelector('.pv-units-host');
        if (host) setupUnitsHost(host, el => drawRefMap(el, rec));
        const mapEl = box.querySelector('[data-map="ref"]');
        if (mapEl) drawRefMap(mapEl, rec);
    }

    // 국민투표 지도 — 찬성이 많은 지역구는 초록, 반대가 많은 지역구는 빨강 (차이가 클수록 진하게)
    function drawRefMap(mapEl, rec) {
        const byKey = {};
        rec.parts.forEach(x => { if (x.key) byKey[x.key] = x; });
        drawMap(mapEl, rec.chamber, key => {
            const x = byKey[key];
            if (!x || !x.voters) return 'transparent';
            const y = pct(x.yes, x.voters);
            return y >= 50 ? tendencyColorForPct('#16a34a', 35 + (y - 50) * 1.3) : tendencyColorForPct('#dc2626', 35 + (50 - y) * 1.3);
        }, key => {
            const x = byKey[key];
            return x ? i18n('sim.popvote.48', { name: x.name, voters: pct(x.yes, x.voters).toFixed(1), electorate: pct(x.voters, x.electorate).toFixed(1) }) : nameOf(rec.chamber, key);
        });
    }

    // ---- 오른쪽 시각 화면의 결과 탭 (지도 포함) ----
    function showOnDisplay(kind, rec, open) {
        const btn = ge('dispTabPopVote');
        const box = ge('pvDisplay');
        if (!btn || !box || !rec) return;
        btn.querySelector('.disp-tab-label').textContent = kind === 'local' ? i18n('sim.dispTabPopVote.1') : i18n('sim.popvote.49');
        btn.dataset.view = kind;
        btn.style.display = '';
        if (kind === 'local') renderLocalResult(rec, box, true); else renderRefResult(rec, box, true);
        if (open) {
            if (typeof switchDispTab === 'function') switchDispTab('popVote');
        }
    }

    // ---- 단위별 결과: 목록 ↔ 지도 ----
    // 왼쪽 패널의 "지역구별 · 권역별 결과"를 목록 대신 지도로도 본다. 고른 보기는 이 기기에 기억하고 모든 결과에 같이 적용
    let unitsView = (() => { try { return localStorage.getItem('pvUnitsView') === 'map' ? 'map' : 'list'; } catch (e) { return 'list'; } })();
    const hasMap = ch => typeof districtSvgMapFor === 'function' && !!districtSvgMapFor(ch);
    function unitsToggleHtml() {
        return `<div class="pv-view-toggle" role="group">${[['list', i18n('sim.popvote.50')], ['map', i18n('sim.popvote.51')]].map(([v, t]) =>
            `<button type="button" data-v="${v}" onclick="PopVote.setUnitsView('${v}')">${t}</button>`).join('')}</div>`;
    }
    function setupUnitsHost(host, draw) {
        const mapEl = host.querySelector('.pv-map');
        if (mapEl) mapEl._pvDraw = draw;
        applyUnitsView(host);
    }
    function applyUnitsView(host) {
        const map = unitsView === 'map';
        const list = host.querySelector('.pv-units');
        const mapEl = host.querySelector('.pv-map');
        if (list) list.hidden = map;
        if (mapEl) {
            mapEl.hidden = !map;
            // 지도는 처음 지도 보기로 바꿀 때 한 번만 그린다
            if (map && !mapEl.dataset.drawn && mapEl._pvDraw) { mapEl.dataset.drawn = '1'; mapEl._pvDraw(mapEl); }
        }
        host.querySelectorAll('.pv-view-toggle button').forEach(b => b.classList.toggle('active', b.dataset.v === unitsView));
    }
    function setUnitsView(v) {
        unitsView = v === 'map' ? 'map' : 'list';
        try { localStorage.setItem('pvUnitsView', unitsView); } catch (e) { /* 저장 불가 환경 */ }
        document.querySelectorAll('.pv-units-host').forEach(applyUnitsView);
    }
    // 지방선거 한 단계(권역장 또는 지역구장)의 지도 — 당선 정당 색, 득표율이 높을수록 진하게 (권역 단계는 권역 경계를 굵게)
    function drawLevelMap(el, rec, lv) {
        const byKey = {};
        lv.results.forEach(r => r.keys.forEach(k => { byKey[k] = r; }));
        drawMap(el, rec.chamber, key => {
            const r = byKey[key];
            const p = r && partyById(r.winner);
            if (!p) return 'transparent';
            const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
            return tendencyColorForPct(p.color, 45 + pct(r.votes[r.winner] || 0, all) * 0.55);
        }, key => {
            const r = byKey[key];
            if (!r) return nameOf(rec.chamber, key);
            const p = partyById(r.winner);
            const all = Object.values(r.votes).reduce((a, b) => a + b, 0);
            return `${r.name}: ${p ? `${p.name} ${pct(r.votes[r.winner] || 0, all).toFixed(1)}%` : i18n('sim.popvote.20')}`;
        }, lv.unit === 'region' ? key => byKey[key]?.id ?? null : null);
    }

    // ---- 지도 (지역구 지도가 있을 때만) ----
    // 확대 · 축소 · 이동은 모든 지도 공용(main.js mapZoomAttach — 오른쪽 위 버튼, Shift+스크롤, 휠클릭 드래그).
    // 지도 틀의 가로세로 비율은 실제 도형이 차지하는 범위(맞춘 viewBox)로 정한다 — 저장된 viewBox가 도형보다 훨씬 크면
    // 지도가 틀 가운데에 점처럼 작게 그려지던 문제. 숨은 화면에서 그리면 도형 크기를 잴 수 없어서, 보이게 되면 다시 그린다.
    function drawMap(el, ch, getFill, title, groupOf) {
        if (!el) return;
        const map = typeof districtSvgMapFor === 'function' ? districtSvgMapFor(ch) : null;
        if (!map) { el.remove(); return; }
        if (!el._pz) el._pz = { zoom: 1, cx: null, cy: null, baseViewBox: null };
        const opts = { chamber: ch, getFill, title, groupOf: groupOf || undefined, panZoom: el._pz };
        const render = () => {
            el._pz.baseViewBox = null;
            renderDistrictSvgInto(el, opts);
            const b = el._pz.baseViewBox;
            const vb = b ? [b.w, b.h] : String(map.viewBox || '0 0 100 100').split(/[\s,]+/).map(Number).slice(2);
            if (vb[0] > 0 && vb[1] > 0) el.style.aspectRatio = `${vb[0]} / ${vb[1]}`;
            return !!b;
        };
        if (render() || !window.ResizeObserver) return;
        // 숨은 화면(닫힌 탭 · 접힌 목록)에서 그려져 도형 크기를 못 쟀다 — 보이게 되면 한 번 다시 그린다
        el._pvRO?.disconnect();
        el._pvRO = new ResizeObserver(() => {
            if (el.getBoundingClientRect().width <= 0) return;
            el._pvRO.disconnect();
            el._pvRO = null;
            render();
        });
        el._pvRO.observe(el);
    }

    // ===================== 화면 =====================
    function chamberOptions(sel) {
        return chamberList().map(c => `<option value="${c}" ${c === sel ? 'selected' : ''}>${esc(chamberDisplayName(c))}</option>`).join('');
    }
    function readLocalInputs() {
        const L = S.local;
        L.title = ge('pvLocalTitle')?.value || '';
        L.year = ge('pvLocalYear')?.value || '';
        if (ge('pvLocalOfficeRegion')) {
            L.officeRegion = ge('pvLocalOfficeRegion').value.trim() || i18n('sim.popvote.1');
            L.officeDistrict = ge('pvLocalOfficeDistrict').value.trim() || i18n('sim.popvote.2');
            L.doRegion = !!ge('pvLocalDoRegion').checked;
            L.doDistrict = !!ge('pvLocalDoDistrict').checked;
        }
        L.chamber = ge('pvLocalChamber')?.value || 'house';
        L.turnout = clamp(parseFloat(ge('pvLocalTurnout')?.value) || 55, 1, 100);
        L.noise = clamp(parseFloat(ge('pvLocalNoise')?.value) || 0, 0, 50);
    }
    function readRefInputs() {
        const R = S.ref;
        R.question = ge('pvRefQuestion')?.value || '';
        R.year = ge('pvRefYear')?.value || '';
        R.chamber = ge('pvRefChamber')?.value || 'house';
        R.turnout = clamp(parseFloat(ge('pvRefTurnout')?.value) || 55, 1, 100);
        R.quorumOn = !!ge('pvRefQuorumOn')?.checked;
        R.quorum = clamp(parseFloat(ge('pvRefQuorum')?.value) || 0, 0, 100);
        document.querySelectorAll('#pvRefStances select[data-pid]').forEach(sel => { R.stances[sel.dataset.pid] = sel.value; });
    }

    function popStatus(ch, unit) {
        const keys = districtKeys(ch);
        if (!keys.length) return i18n('sim.popvote.52');
        const withPop = keys.filter(k => popOf(ch, k) != null);
        const total = withPop.reduce((a, k) => a + popOf(ch, k), 0);
        const regionCount = (regions[ch] || []).length;
        return i18n('sim.popvote.53', { keys: keys.length, withPop: withPop.length, total: fmt(total) })
            + (unit === 'region' ? (" " + i18n('sim.popvote.55', { regionCount, regionCount2: regionCount ? '' : (" " + i18n('sim.popvote.54')) })) : '');
    }

    function renderLocal() {
        const box = ge('pvLocalForm');
        if (!box) return;
        const L = S.local;
        L.chamber = chamberOk(L.chamber);
        box.innerHTML = `
            <div class="pv-grid2">
                <div><label class="pv-label">${esc(i18n('sim.contentElecPresidential.1'))}</label><input type="text" id="pvLocalTitle" value="${esc(L.title)}" placeholder="${esc(i18n('sim.popvote.56'))}"></div>
                <div><label class="pv-label">${esc(i18n('sim.contentElecPresidential.3'))}</label><input type="number" id="pvLocalYear" value="${esc(L.year)}" placeholder="${autoYear() ? i18n('sim.popvote.57', { autoYear: esc(autoYear()) }) : '1995'}"></div>
            </div>
            <label class="pv-label pv-label-block">${esc(i18n('sim.popvote.58'))}</label>
            <div class="pv-offices">
                <label class="pv-office"><input type="checkbox" id="pvLocalDoRegion" ${L.doRegion ? 'checked' : ''}> ${esc(i18n('sim.revolution.130'))}
                    <input type="text" id="pvLocalOfficeRegion" value="${esc(L.officeRegion)}" placeholder="${esc(i18n('sim.popvote.59'))}"></label>
                <label class="pv-office"><input type="checkbox" id="pvLocalDoDistrict" ${L.doDistrict ? 'checked' : ''}> ${esc(i18n('sim.revolution.131'))}
                    <input type="text" id="pvLocalOfficeDistrict" value="${esc(L.officeDistrict)}" placeholder="${esc(i18n('sim.popvote.60'))}"></label>
            </div>
            <div class="pv-dim pv-small">${esc(i18n('sim.popvote.61'))}</div>
            <div class="pv-grid3">
                <div><label class="pv-label">${esc(i18n('sim.popvote.62'))}</label><select id="pvLocalChamber" onchange="PopVote.refresh()">${chamberOptions(L.chamber)}</select></div>
                <div><label class="pv-label">${esc(i18n('sim.popvote.63'))}</label><input type="number" id="pvLocalTurnout" min="1" max="100" value="${L.turnout}"></div>
                <div><label class="pv-label">${esc(i18n('sim.contentElecGeneral.16'))}</label><input type="number" id="pvLocalNoise" min="0" max="50" value="${L.noise}"></div>
            </div>
            <div class="pv-note">${esc(popStatus(L.chamber, 'region'))}<br>${esc(i18n('sim.popvote.64'))}</div>
            <div id="pvLocalAlliances"></div>
            <button type="button" class="pv-run" onclick="PopVote.runLocal()" data-modern-label="${esc(i18n('sim.district.142'))}">${esc(i18n('sim.contentElecPresidential.8'))}</button>
            <div id="pvLocalResult"></div>
            <div id="pvHolders"></div>
`;
        renderLocalResult(L.last, ge('pvLocalResult'));
        renderHolders();
        if (window.HemiLocalAlliance) window.HemiLocalAlliance.render(ge('pvLocalAlliances'), L.chamber);
    }

    function renderRef() {
        const box = ge('pvRefForm');
        if (!box) return;
        const R = S.ref;
        R.chamber = chamberOk(R.chamber);
        const list = livingParties().filter(p => p.ideologyId !== (typeof IND_IDEOLOGY_ID !== 'undefined' ? IND_IDEOLOGY_ID : '__none__'));
        box.innerHTML = `
            <div class="pv-grid2">
                <div><label class="pv-label">${esc(i18n('sim.popvote.65'))}</label><input type="text" id="pvRefQuestion" value="${esc(R.question)}" placeholder="${esc(i18n('sim.popvote.66'))}"></div>
                <div><label class="pv-label">${esc(i18n('sim.contentElecPresidential.3'))}</label><input type="number" id="pvRefYear" value="${esc(R.year)}" placeholder="${autoYear() ? i18n('sim.popvote.57', { autoYear: esc(autoYear()) }) : '1987'}"></div>
            </div>
            <div class="pv-grid3">
                <div><label class="pv-label">${esc(i18n('sim.popvote.62'))}</label><select id="pvRefChamber" onchange="PopVote.refresh()">${chamberOptions(R.chamber)}</select></div>
                <div><label class="pv-label">${esc(i18n('sim.popvote.63'))}</label><input type="number" id="pvRefTurnout" min="1" max="100" value="${R.turnout}"></div>
                <div><label class="pv-label"><input type="checkbox" id="pvRefQuorumOn" ${R.quorumOn ? 'checked' : ''}> ${esc(i18n('sim.popvote.67'))}</label><input type="number" id="pvRefQuorum" min="0" max="100" value="${R.quorum}"></div>
            </div>
            <label class="pv-label pv-label-block">${esc(i18n('sim.popvote.68'))} <span class="pv-dim">${esc(i18n('sim.popvote.69'))}</span></label>
            <div id="pvRefStances" class="pv-stances">${list.length ? list.map(p => `
                <div class="pv-stance"><span class="pv-dot" style="background:${p.color}"></span><span class="pv-stance-name">${esc(p.name)}</span>
                    <select data-pid="${p.id}">${[['yes', esc(i18n('sim.contentVote.23'))], ['neutral', esc(i18n('sim.popvote.70'))], ['no', esc(i18n('sim.contentVote.24'))]].map(([v, t]) => `<option value="${v}" ${(R.stances[p.id] || 'neutral') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`).join('') : `<div class="pv-dim">${esc(i18n('sim.popvote.71'))}</div>`}</div>
            <div class="pv-note">${esc(districtKeys(R.chamber).length ? popStatus(R.chamber, 'district') : esc(i18n('sim.popvote.72', { NATION_VOTERS: fmt(NATION_VOTERS) })))}<br>${esc(i18n('sim.popvote.73'))}</div>
            <button type="button" class="pv-run" onclick="PopVote.runRef()" data-modern-label="${esc(i18n('sim.district.142'))}">${esc(i18n('sim.contentElecPresidential.8'))}</button>
            <div id="pvRefResult"></div>
`;
        renderRefResult(R.last, ge('pvRefResult'));
    }

    // ---- 기록: 지방선거 · 국민투표 기록은 선거 › 선거 기록에 총선 · 대선 기록과 함께 나온다 (main.js elecRenderRecords) ----
    function recordsChanged() { if (typeof elecRenderRecords === 'function') elecRenderRecords(); }
    // 선거 기록 카드에 쓸 요약 — { at, title, year, chamber, lines:[{ label, chips:[{ color, name, n }] }], verdict, search }
    function recordInfo(kind, r) {
        const chamber = typeof chamberDisplayName === 'function' && chamberList().includes(r.chamber) ? chamberDisplayName(r.chamber) : '';
        if (kind === 'local') {
            const lines = levelsOf(r).map(lv => ({
                office: lv.office || '', count: lv.results.length,
                chips: levelSummary(lv).rows.filter(x => x.won > 0).map(x => { const p = partyById(x.pid); return { color: p ? p.color : '#888', name: p ? p.name : '?', n: x.won }; }),
            }));
            return { at: r.at || 0, title: r.title || i18n('sim.mainContentVote.3'), year: r.gameDate || r.year || '', chamber, lines,
                search: [r.title, r.year, chamber, ...lines.map(l => l.office), ...lines.flatMap(l => l.chips.map(c => c.name))].join(' ') };
        }
        const verdict = r.quorumFail ? i18n('sim.popvote.74') : r.passed ? i18n('sim.core.73') : i18n('sim.core.74');
        return { at: r.at || 0, title: r.question || i18n('sim.mainContentVote.4'), year: r.gameDate || r.year || '', chamber, passed: !!r.passed,
            verdict, yesPct: pct(r.yes, r.voters), turnoutPct: pct(r.voters, r.electorate),
            search: [r.question, r.year, chamber, verdict].join(' ') };
    }
    function records() {
        return [...S.local.records.map(r => ({ kind: 'local', id: r.id, ...recordInfo('local', r) })),
                ...S.ref.records.map(r => ({ kind: 'ref', id: r.id, ...recordInfo('ref', r) }))];
    }

    function show(kind, id) {
        const r = S[kind].records.find(x => x.id === id);
        if (!r) return;
        S[kind].last = r;
        if (kind === 'local') renderLocal(); else renderRef();
        showOnDisplay(kind, r, true);
    }
    function remove(kind, id) {
        showCustomConfirm(i18n('sim.district.108'), () => {
            S[kind].records = S[kind].records.filter(x => x.id !== id);
            if (S[kind].last && S[kind].last.id === id) S[kind].last = null;
            if (kind === 'local') renderLocal(); else renderRef();
            recordsChanged();
        });
    }
    function refresh() {
        if (ge('pvLocalForm')) { readLocalInputs(); renderLocal(); }
        if (ge('pvRefForm')) { readRefInputs(); renderRef(); }
    }

    // 사람 탭(js/people.js)이 인물을 앉힐 수 있는 현직 단체장 자리 — 정당이 정해진 곳만, 이름 · 사진은 그 자리 객체에 바로 쓴다
    function peopleSeats() {
        const H = S.local.holders, out = [];
        const chs = Array.from(new Set(Object.keys(H).map(k => k.split(':')[1]).filter(Boolean)));
        chs.forEach(ch => holderTree(ch).forEach(g => {
            if (g.region && filledH(g.head)) out.push({ key: g.rKey, label: `${g.region.name} ${holderOffice('region', ch, g.region.id, g.head)}`, obj: g.head, partyId: g.head.partyId });
            g.districts.forEach(d => { if (filledH(d.h)) out.push({ key: d.key, label: `${d.name} ${holderOffice('district', ch, d.id, d.h)}`, obj: d.h, partyId: d.h.partyId }); });
        }));
        return out;
    }

    // ---- 저장 · 불러오기 ----
    function getState() {
        return JSON.parse(JSON.stringify(S));
    }
    function setState(st) {
        const base = {
            // holders: 현직 단체장 { '<단위>:<원>:<권역 id | 지역구 키>': { partyId, name, photo, office, since } }
        local: { title: '', year: '', officeRegion: i18n('sim.popvote.1'), officeDistrict: i18n('sim.popvote.2'), doRegion: true, doDistrict: true, chamber: 'house', turnout: 55, noise: 8, records: [], last: null, holders: {}, offices: {} },
            ref: { question: '', year: '', chamber: 'house', turnout: 55, quorumOn: true, quorum: 50, stances: {}, records: [], last: null },
        };
        const src = st && typeof st === 'object' ? st : {};
        ['local', 'ref'].forEach(k => {
            S[k] = { ...base[k], ...(src[k] && typeof src[k] === 'object' ? src[k] : {}) };
            if (!Array.isArray(S[k].records)) S[k].records = [];
            if (k === 'local' && (!S[k].holders || typeof S[k].holders !== 'object')) S[k].holders = {};
            if (k === 'local' && (!S[k].offices || typeof S[k].offices !== 'object')) S[k].offices = {};
            // 예전(한 단계만 뽑던) 설정 → 두 단계
            if (k === 'local' && src.local && src.local.office && !src.local.officeRegion) {
                if (src.local.unit === 'district') { S.local.officeDistrict = src.local.office; S.local.doRegion = false; }
                else { S.local.officeRegion = src.local.office; }
            }
            if (S[k].last && S[k].records.length && !S[k].records.some(r => r.id === S[k].last.id)) S[k].last = null;
        });
        if (ge('pvLocalForm')) renderLocal();
        if (ge('pvRefForm')) renderRef();
        recordsChanged();
    }

    // 정당을 지웠을 때 (js/main.js removeParty) — 국민투표 입장은 빼고, 지방선거 당선자는 소속을 비운다 (자리 · 이름은 남김)
    function forgetParty(pid) {
        const same = x => x != null && String(x) === String(pid);
        Object.keys(S.ref.stances || {}).forEach(k => { if (same(k)) delete S.ref.stances[k]; });
        Object.values(S.local.holders || {}).forEach(h => { if (h && same(h.partyId)) h.partyId = null; });
    }
    window.PopVote = {
        forgetParty,
        runLocal, runRef, renderLocal, renderRef, refresh, show, remove, getState, setState, records, peopleSeats,
        applyLocal, setHolder, setOffice, uploadHolderPhoto, setHolderQuick, uploadHolderPhotoQuick, setUnitsView, showHolders: () => showHoldersOnDisplay(true),
    };
})();
