// ===== 1.6.1 — 인간은 자유롭게 태어났다 "L'homme est né libre." (사람 · 시민 · 이민자) =====
// 1.6.1 미리보기(예전 teaser61)에서 본 게임으로 옮겨 왔다 — 본 게임 · 모든 미리보기 화면에서 돈다.
// 국가 › 사람 탭: 인물을 미리 만들어 두고(이름 · 사진 · 이념 · 소속 정당 · 파벌), 의석 · 당직 · 내각 자리에 배정한다.
//  - 자리(지역구 · 비례 · 무소속 의원, 당수 · 원내대표, 대통령 · 총리 · 부총리 · 내각 구성원)에는 personId를 붙여 연결하고,
//    인물의 이름 · 사진을 고치면 연결된 모든 자리에 반영한다.
//  - 지역구 후보: 선거 전에 인물을 지역구 후보로 내세우면, 총선 · 보궐선거 결과를 반영할 때 그 지역구에서 인물의 정당이
//    이긴 의석에 바로 배정한다 (후보가 없으면 같은 정당의 현역이 다시 그 자리에). 낙선해도 인물은 남는다.
//  - 선거 · 당적 변경 · 궐석으로 의석이 사라져도 인물은 사람 탭에 그대로 남는다 (예전엔 자리와 함께 이름 · 사진이 사라졌다).
//  - 시민 · 이민자: 지역구 인구를 시민권자와 이민자로 나눈다 (국가 › 지역구 지도에서 "시민 / 인구"). 시민은 모든 선거에서 투표하고,
//    이민자는 선거마다(대선 · 총리 직선 / 총선 / 지방선거 / 국민투표) 투표권을 줄지 정한다 (선거 › 선거 제도).
//    이민자 성향을 따로 정하면 이민자가 투표하는 선거에서 지역구 · 전국 득표가 그만큼 섞이고, 지방선거 · 국민투표는 유권자 수도 바뀐다.
/* global parties, ideologies, chamberList, chamberDisplayName, districtMembers, districtMemberKeys, districtMemberKeysOf,
   districtMemberLabel, districtBaseKey, districtSortedKeys, districtNames, listMembers, independents, president, pm,
   collectiveChair, deputyPms, cabinetMembers, effRoleLabel, simulate, refreshUI, showCustomAlert, showCustomConfirm,
   escapeHtmlText, ideologyName, startDragReorder, formatNationDate, elecLastResults, elecLastResult,
   districtPopulation, districtGrid, districtMapMode, elecStore, getElecTargets, renderDistrictListPanel, districtRenderNamePanel,
   selectedDistrictKey, districtChamber */
(function () {
    'use strict';

    const esc = s => (typeof escapeHtmlText === 'function' ? escapeHtmlText(String(s ?? '')) : String(s ?? ''));
    const uid = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const partyById = id => parties.find(p => String(p.id) === String(id)) || null;
    const sameId = (a, b) => a != null && b != null && String(a) === String(b);
    const IND = 9999;
    const chs = () => (typeof chamberList === 'function' ? chamberList() : ['house']);
    const chName = ch => (typeof chamberDisplayName === 'function' ? chamberDisplayName(ch) : ch);

    // ---- 상태 (세이브의 people 칸 — 1.6.1 미리보기 세이브는 teaser61 칸) ----
    //   people: [{ id, name, photo, ideologyId, partyId, factionId, bio }]
    //   candidates: { [chamber]: { [지역구 키]: [personId] } }
    //   lastElection: { date, chamber, elected: [{ personId, place }], lost: [{ personId, place }] } | null
    //   citizens: { house|senate|third: { [지역구 키]: 시민권자 수 } } — 비우면 그 지역구 인구 전체가 시민
    //   migrantVote: { presidential, general, local, referendum } — 그 선거에서 이민자도 투표하는지
    //   opinion: { split, migrant } — 여론의 시민 / 이민자 성향 (아래 "여론: 시민 / 이민자 성향")
    //     split: 시민 / 이민자 성향 따로 정하기 (기본 켬) · migrant: 이민자 성향 { svgTendency, regionTendency, tendencyData, prob } | null(아직 시민과 같음)
    //   migrantLean: 예전(전국 % 하나) 이민자 성향 — 불러올 때 opinion.migrant의 지지율로 옮긴다
    let S = fresh();
    function fresh() { return { people: [], candidates: {}, lastElection: null, citizens: { house: {}, senate: {}, third: {} }, migrantVote: { presidential: false, general: false, local: false, referendum: false }, opinion: { split: true, migrant: null } }; }
    const ui = { q: '', filter: 'all', openId: null, shown: 0, viewKey: '' };
    // 사람이 수백 명이면 카드 요소가 만 개를 넘어 탭을 열 때마다 0.3~0.4초씩 멈췄다 — 처음엔 일부만 그리고 내려가면 더 그린다
    const PEOPLE_PAGE = 60;
    // 여론의 이민자 탭을 보는 동안에는 본 게임 성향 · 지지율 변수에 이민자 성향이 들어가 있다 ('migrant')
    let layer = 'citizen';
    const CHS3 = ['house', 'senate', 'third'];

    const origGet = window.getAppState;
    window.getAppState = function () {
        const was = layer;
        swapOut(); // 이민자 탭을 보는 중이어도 시민 성향은 시민 칸에, 이민자 성향은 people.opinion에
        const st = origGet.apply(this, arguments);
        if (st && typeof st === 'object') st.people = JSON.parse(JSON.stringify(S));
        if (was === 'migrant') swapIn();
        return st;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        swapOut();
        const r = origSet.apply(this, arguments);
        const src = state && (state.people || state.teaser61);
        S = { ...fresh(), ...(src && typeof src === 'object' ? JSON.parse(JSON.stringify(src)) : {}) };
        if (!Array.isArray(S.people)) S.people = [];
        if (!S.candidates || typeof S.candidates !== 'object') S.candidates = {};
        const f = fresh();
        S.citizens = { ...f.citizens, ...(S.citizens && typeof S.citizens === 'object' ? S.citizens : {}) };
        S.migrantVote = { ...f.migrantVote, ...(S.migrantVote && typeof S.migrantVote === 'object' ? S.migrantVote : {}) };
        const op = S.opinion && typeof S.opinion === 'object' ? S.opinion : {};
        S.opinion = { split: op.split !== false, migrant: op.migrant ? normMig(op.migrant) : null };
        // 예전 세이브: 전국 % 하나로 정한 이민자 성향 → 이민자 지지율 (원마다 같은 값, 지역구 성향은 시민 것에서 출발)
        const old = S.migrantLean;
        if (!op.migrant && old && old.on && old.values && Object.values(old.values).some(v => Number(v) > 0)) {
            const m = citizenSnapshot();
            CHS3.forEach(ch => { m.prob[ch] = Object.fromEntries(Object.entries(old.values).map(([id, v]) => [id, { prob: Number(v) || 0, err: 0 }])); });
            S.opinion.migrant = m;
        }
        delete S.migrantLean;
        refresh();
        renderMigrantCard();
        renderOverview();
        if (document.getElementById('mainContentElection')?.classList.contains('active') && /^elecSubTabM/.test(document.querySelector('#mainContentElection > .sub-tab-container .sub-tab-btn.active')?.id || '')) {
            try { elecSwitchSub(elecActiveSub()); } catch (e) { /* 화면 준비 전 */ }
        }
        return r;
    };
    const personById = id => S.people.find(p => p.id === id) || null;

    // ---- 자리 목록 — 인물을 앉힐 수 있는 모든 자리 { key, kind, label, group, get(), set(name, photo, personId) } ----
    function seats() {
        const out = [];
        chs().forEach(ch => {
            const cn = chName(ch);
            districtMemberKeys(ch).forEach(key => {
                const m = districtMembers[ch][key];
                if (!m || m.vacant) return;
                const party = partyById(m.partyId);
                const ind = party && party.ideologyId === IND ? independents.find(x => x.chamber === ch && x.districtKey === key) : null;
                out.push({
                    key: `d:${ch}:${key}`, kind: 'district', group: i18n('sim.people.1', { cn }), partyId: m.partyId,
                    label: `${districtMemberLabel(ch, key)} (${party ? party.name : '?'})`,
                    obj: m, ind,
                    name: () => (ind ? ind.name : m.name) || '',
                });
            });
            parties.forEach(p => (listMembers[ch]?.[p.id] || []).forEach((m, i) => {
                if (!m || m.vacant) return;
                out.push({ key: `l:${ch}:${p.id}:${m.id}`, kind: 'list', group: i18n('sim.people.2', { cn }), partyId: p.id, label: i18n('sim.people.3', { name: p.name, v: i + 1 }), obj: m, name: () => m.name || '' });
            }));
            independents.filter(x => x.chamber === ch && !x.districtKey).forEach((x, i) => {
                out.push({ key: `i:${x.id}`, kind: 'independent', group: i18n('sim.people.4', { cn }), partyId: (parties.find(p => p.ideologyId === IND) || {}).id, label: i18n('sim.people.5', { v: i + 1 }), obj: x, name: () => x.name || '' });
            });
        });
        parties.filter(p => p.ideologyId !== IND).forEach(p => {
            out.push({ key: `pl:${p.id}`, kind: 'leader', group: i18n('sim.people.6'), partyId: p.id, label: i18n('sim.people.7', { name: p.name }), obj: p, nameKey: 'leaderName', photoKey: 'leaderPhoto', pidKey: 'leaderPersonId', name: () => p.leaderName || '' });
            // 원내대표는 원마다 (양원제 · 삼원제) — 하원은 예전 칸(floorLeaderName …), 상원 · 삼원은 p.floorLeaders[원]
            const flChs = typeof floorLeaderChambers === 'function' ? floorLeaderChambers(p) : ['house'];
            const multi = chs().length > 1;
            flChs.forEach(ch => {
                if (ch === 'house' || !multi) {
                    out.push({ key: `pf:${p.id}`, kind: 'floor', group: i18n('sim.people.6'), partyId: p.id, label: i18n('sim.people.8', { name: p.name, house: multi ? ` (${chName('house')})` : '' }), obj: p, nameKey: 'floorLeaderName', photoKey: 'floorLeaderPhoto', pidKey: 'floorLeaderPersonId', name: () => p.floorLeaderName || '' });
                } else {
                    p.floorLeaders = p.floorLeaders || {};
                    const f = p.floorLeaders[ch] = p.floorLeaders[ch] || { name: '', photo: '' };
                    out.push({ key: `pf:${p.id}:${ch}`, kind: 'floor', group: i18n('sim.people.6'), partyId: p.id, label: i18n('sim.people.9', { name: p.name, ch: chName(ch) }), obj: f, nameKey: 'name', photoKey: 'photo', pidKey: 'personId', name: () => f.name || '' });
                }
            });
        });
        const role = k => { try { return effRoleLabel(k); } catch (e) { return k; } };
        out.push({ key: 'c:president', kind: 'cabinet', group: i18n('sim.contentSystem.9'), label: role('president'), obj: president, name: () => president.name || '' });
        out.push({ key: 'c:pm', kind: 'cabinet', group: i18n('sim.contentSystem.9'), label: role('pm'), obj: pm, name: () => pm.name || '' });
        if (typeof collectiveChair !== 'undefined' && collectiveChair) out.push({ key: 'c:chair', kind: 'cabinet', group: i18n('sim.contentSystem.9'), label: i18n('sim.people.10'), obj: collectiveChair, name: () => collectiveChair.name || '' });
        (deputyPms || []).forEach(d => out.push({ key: `c:dpm:${d.id}`, kind: 'cabinet', group: i18n('sim.contentSystem.9'), label: d.position || i18n('sim.contentSystem.11'), obj: d, name: () => d.name || '' }));
        (cabinetMembers || []).forEach(c => out.push({ key: `c:cm:${c.id}`, kind: 'cabinet', group: i18n('sim.contentSystem.9'), label: c.position || i18n('sim.mainContentCabinet.4'), obj: c, name: () => c.name || '' }));
        // 의장 · 부의장 (원마다)
        if (typeof chamberLeaders !== 'undefined' && chamberLeaders) chs().forEach(ch => {
            const L = chamberLeaders[ch];
            if (!L) return;
            if (L.speaker) out.push({ key: `sp:${ch}`, kind: 'speaker', group: i18n('sim.contentAssembly.2'), label: i18n('sim.people.11', { ch: chName(ch) }), obj: L.speaker, name: () => L.speaker.name || '' });
            const deps = L.deputies || [];
            deps.forEach((d, i) => out.push({ key: `dp:${ch}:${d.id}`, kind: 'speaker', group: i18n('sim.contentAssembly.2'), label: i18n('sim.people.12', { ch: chName(ch), deps: deps.length > 1 ? i + 1 : '' }), obj: d, name: () => d.name || '' }));
        });
        // 파벌 대표
        parties.forEach(p => (p.factions || []).forEach(f => out.push({ key: `fl:${p.id}:${f.id}`, kind: 'leader', group: i18n('sim.people.6'), partyId: p.id, label: i18n('sim.people.14', { name: p.name, name2: f.name || i18n('sim.people.13') }), obj: f, nameKey: 'leaderName', photoKey: 'leaderPhoto', pidKey: 'leaderPersonId', name: () => f.leaderName || '' })));
        // 현직 지방 단체장 (선거 › 지방선거 — js/popvote.js)
        if (window.PopVote && typeof PopVote.peopleSeats === 'function') {
            try { PopVote.peopleSeats().forEach(h => out.push({ key: `lh:${h.key}`, kind: 'local', group: i18n('sim.people.15'), partyId: h.partyId, label: h.label, obj: h.obj, name: () => h.obj.name || '' })); } catch (e) { /* 지방선거 준비 전 */ }
        }
        // 다른 화면이 더하는 자리 (미리보기의 왕실 등): window.HemiPeopleSeats = [{ seats: () => [{ key, group, label, obj, … }], refresh }]
        (window.HemiPeopleSeats || []).forEach(src => { try { (src.seats() || []).forEach(x => out.push({ kind: 'extra', name: () => x.obj[x.nameKey || 'name'] || '', ...x })); } catch (e) { /* 그 화면 준비 전 */ } });
        return out;
    }
    const pidOf = s => s.obj[s.pidKey || 'personId'];
    // 의석의 원 — 한 사람은 한 원에 의석 하나만 (지역구에 당선되면 같은 원의 비례 자리는 비운다)
    const SEAT_KINDS = ['district', 'list', 'independent'];
    function seatChamber(s) {
        if (s.kind === 'district' || s.kind === 'list') return s.key.split(':')[1];
        if (s.kind === 'independent') return s.obj.chamber;
        return null;
    }
    function seatPerson(s, person) {
        const ch = seatChamber(s);
        if (ch) seats().forEach(o => { if (o.key !== s.key && SEAT_KINDS.includes(o.kind) && seatChamber(o) === ch && pidOf(o) === person.id) write(o, null); });
        write(s, person);
    }
    function write(s, person) {
        const nk = s.nameKey || 'name', pk = s.photoKey || 'photo', ik = s.pidKey || 'personId';
        if (person) {
            s.obj[nk] = person.name || '';
            s.obj[pk] = person.photo || '';
            s.obj[ik] = person.id;
            if (s.ind) { s.ind.name = person.name || ''; s.ind.photo = person.photo || ''; s.ind.personId = person.id; }
            if (s.kind === 'cabinet') {
                s.obj.linkedSeat = null; // 사람 탭에서 정한 인물이 우선 — 의원 연결은 풀어 둔다
                if (person.partyId != null) s.obj.partyId = partyById(person.partyId) ? partyById(person.partyId).id : s.obj.partyId;
            }
        } else {
            s.obj[nk] = ''; s.obj[pk] = ''; delete s.obj[ik];
            if (s.ind) { s.ind.name = ''; s.ind.photo = ''; delete s.ind.personId; }
        }
    }
    const positionsOf = id => seats().filter(s => pidOf(s) === id);
    // 이름 · 사진을 고치면 연결된 모든 자리에 반영
    function push(person) { positionsOf(person.id).forEach(s => write(s, person)); }
    function rerender() {
        try { simulate(); } catch (e) { /* 화면 준비 전 */ }
        try { refreshUI(); } catch (e) { /* 화면 준비 전 */ }
        ['renderMembersList', 'renderCabinetDisplay', 'renderCabinetMembersList', 'renderPartyInfoList', 'renderPresidentCard', 'renderPmCard', 'renderChamberLeaders'].forEach(f => { try { if (typeof window[f] === 'function') window[f](); } catch (e) { /* 없음 */ } });
        try { if (window.PopVote) PopVote.refresh(); } catch (e) { /* 지방선거 준비 전 */ }
        (window.HemiPeopleSeats || []).forEach(src => { try { if (typeof src.refresh === 'function') src.refresh(); } catch (e) { /* 없음 */ } });
    }
    function assign(personId, seatKey) {
        const person = personById(personId);
        const s = seats().find(x => x.key === seatKey);
        if (!person || !s) return;
        const prev = pidOf(s) && pidOf(s) !== personId ? personById(pidOf(s)) : null;
        seatPerson(s, person);
        rerender(); render();
        if (prev) showCustomAlert(i18n('sim.people.16', { label: s.label, name: prev.name || i18n('sim.core.7') }));
    }
    function unassign(seatKey) {
        const s = seats().find(x => x.key === seatKey);
        if (!s) return;
        write(s, null);
        rerender(); render();
    }

    // ---- 지역구 후보 ----
    const candOf = ch => S.candidates[ch] || (S.candidates[ch] = {});
    function candidaciesOf(id) {
        const out = [];
        Object.entries(S.candidates).forEach(([ch, m]) => Object.entries(m || {}).forEach(([key, ids]) => { if ((ids || []).includes(id)) out.push({ ch, key }); }));
        return out;
    }
    const placeName = (ch, key) => `${chName(ch)} · ${(districtNames[ch] && districtNames[ch][key]) || key}`;
    // 선거 결과를 반영한 뒤: 후보 → 그 지역구에서 후보의 정당이 이긴 의석에 배정, 후보가 없으면 같은 정당 현역을 다시 그 자리에
    function placeAfterElection(ch, incumbents, onlyBases) {
        const elected = [], lost = [];
        const dm = districtMembers[ch] || {};
        const bases = onlyBases || Array.from(new Set([...Object.keys(candOf(ch)), ...incumbents.map(x => x.base)]));
        bases.forEach(base => {
            const keys = districtMemberKeysOf(ch, base).filter(k => dm[k] && !dm[k].vacant);
            const cands = (candOf(ch)[base] || []).map(personById).filter(Boolean);
            const used = new Set();
            keys.forEach(k => {
                const m = dm[k];
                if (m.personId && personById(m.personId)) return;
                const pick = cands.find(p => !used.has(p.id) && sameId(p.partyId, m.partyId))
                    || incumbents.map(x => x.base === base && sameId(x.partyId, m.partyId) ? personById(x.personId) : null).find(p => p && !used.has(p.id) && !cands.some(c => sameId(c.partyId, p.partyId) && c.id !== p.id));
                if (!pick) return;
                used.add(pick.id);
                const s = seats().find(x => x.key === `d:${ch}:${k}`);
                if (s) { seatPerson(s, pick); elected.push({ personId: pick.id, place: placeName(ch, base) }); }
            });
            cands.forEach(p => { if (!used.has(p.id)) lost.push({ personId: p.id, place: placeName(ch, base) }); });
            delete candOf(ch)[base]; // 이번 선거에 쓴 후보 명단은 비운다
        });
        return { elected, lost };
    }
    const incumbentsOf = ch => districtMemberKeys(ch).map(k => { const m = districtMembers[ch][k]; return m && m.personId ? { base: districtBaseKey(ch, k), personId: m.personId, partyId: m.partyId } : null; }).filter(Boolean);
    const origApply = window.elecApplyToParliament;
    if (typeof origApply === 'function') {
        window.elecApplyToParliament = function () {
            const pending = Object.keys(typeof elecLastResults !== 'undefined' ? elecLastResults : {});
            if (!pending.length && typeof elecLastResult !== 'undefined' && elecLastResult && !elecLastResult.applied) pending.push(elecLastResult.chamber || (elecLastResult.isSenate ? 'senate' : 'house'));
            const inc = Object.fromEntries(pending.map(ch => [ch, incumbentsOf(ch)]));
            const r = origApply.apply(this, arguments);
            if (pending.length) {
                const res = { date: formatNationDate(), chamber: pending.map(chName).join(' · '), elected: [], lost: [] };
                pending.forEach(ch => { const x = placeAfterElection(ch, inc[ch] || []); res.elected.push(...x.elected); res.lost.push(...x.lost); });
                if (res.elected.length || res.lost.length) S.lastElection = res;
                rerender(); refresh();
            }
            return r;
        };
    }
    const origBy = window.elecRunByElection;
    if (typeof origBy === 'function') {
        window.elecRunByElection = async function (chamber, vacantKeys) {
            const bases = Array.from(new Set((vacantKeys || []).map(k => districtBaseKey(chamber, k))));
            const r = await origBy.apply(this, arguments);
            const x = placeAfterElection(chamber, [], bases);
            if (x.elected.length || x.lost.length) S.lastElection = { date: formatNationDate(), chamber: chName(chamber) + (" " + i18n('sim.people.17')), ...x };
            rerender(); refresh();
            return r;
        };
    }

    // ---- 지금 자리(의원 · 당직 · 파벌 대표 · 의장단 · 대통령 · 내각 · 지방 단체장 · 왕실 …)에 적힌 이름으로 인물 만들기 (같은 이름은 한 사람으로) ----
    function importFromSeats() {
        const byName = new Map(S.people.map(p => [p.name.trim(), p]));
        let made = 0, linked = 0;
        seats().forEach(s => {
            if (pidOf(s) && personById(pidOf(s))) return;
            const nm = s.name().trim();
            if (!nm) return;
            let p = byName.get(nm);
            if (!p) {
                const party = partyById(s.partyId != null ? s.partyId : s.obj.partyId);
                const photo = s.ind ? s.ind.photo : s.obj[s.photoKey || 'photo'];
                p = { id: uid(), name: nm, photo: photo || '', ideologyId: party ? party.ideologyId : null, partyId: party && party.ideologyId !== IND ? party.id : null, factionId: s.obj.factionId || null, bio: '' };
                S.people.push(p); byName.set(nm, p); made++;
            }
            write(s, p); linked++;
        });
        rerender(); render();
        showCustomAlert(made || linked ? i18n('sim.people.18', { made, linked }) : i18n('sim.people.19'));
    }

    // ---- 탭: 국가 › 사람 ----
    function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
    (function addTab() {
        const nation = document.getElementById('mainContentNation');
        const bar = nation && nation.querySelector(':scope > .sub-tab-container');
        if (!bar) return;
        const settingsBtn = document.getElementById('subTabNationSettings');
        bar.insertBefore(el(`<button class="sub-tab-btn" onclick="switchSubTab('nation','people')" id="subTabPeople">${esc(i18n('sim.people.20'))}</button>`), settingsBtn);
        nation.appendChild(el(`<div id="contentPeople" class="sub-tab-content"></div>`));
    })();
    const origSwitch = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch.apply(this, arguments);
        if (main === 'nation' && sub === 'people') render();
        return r;
    };

    function ideologyOptions(cur) {
        const opts = [`<option value="">${esc(i18n('sim.people.21'))}</option>`];
        (ideologies || []).forEach(i => {
            opts.push(`<option value="${i.id}" ${sameId(i.id, cur) ? 'selected' : ''}>${esc(i.name)}</option>`);
            (i.subs || []).forEach(sb => opts.push(`<option value="${sb.id}" ${sameId(sb.id, cur) ? 'selected' : ''}>　└ ${esc(sb.name)}</option>`));
        });
        return opts.join('');
    }
    function seatOptions(person) {
        const groups = new Map();
        seats().forEach(s => {
            const holder = pidOf(s) ? personById(pidOf(s)) : null;
            if (holder && holder.id === person.id) return;
            if (['leader', 'floor'].includes(s.kind) && (partyById(s.partyId) || {}).status === 'dissolved') return; // 해산된 정당의 당직에는 새로 앉히지 않는다
            const now = holder ? holder.name : s.name();
            if (!groups.has(s.group)) groups.set(s.group, []);
            groups.get(s.group).push(`<option value="${esc(s.key)}">${esc(s.label)}${now ? (" " + i18n('sim.people.22', { now: esc(now) })) : ''}</option>`);
        });
        return `<option value="">${esc(i18n('sim.people.23'))}</option>` + [...groups.entries()].map(([g, o]) => `<optgroup label="${esc(g)}">${o.join('')}</optgroup>`).join('')
            + `<optgroup label="${esc(i18n('sim.people.grpCabinet'))}"><option value="__newcm">${esc(i18n('sim.people.24'))}</option></optgroup>`;
    }
    function candOptions() {
        const out = [`<option value="">${esc(i18n('sim.people.25'))}</option>`];
        chs().forEach(ch => {
            const keys = typeof districtSortedKeys === 'function' ? districtSortedKeys(ch) : [];
            if (!keys.length) return;
            out.push(`<optgroup label="${esc(chName(ch))}">${keys.map(k => `<option value="${esc(ch)}|${esc(k)}">${esc((districtNames[ch] && districtNames[ch][k]) || k)}</option>`).join('')}</optgroup>`);
        });
        return out.join('');
    }
    const KIND_ICON = { district: '🗳', list: '📜', independent: '🗳', leader: '★', floor: '☆', cabinet: '🏛' };

    function render() {
        const box = document.getElementById('contentPeople');
        if (!box || !box.classList.contains('active')) return;
        const all = seats();
        const posMap = new Map();
        all.forEach(s => { const id = pidOf(s); if (id) { if (!posMap.has(id)) posMap.set(id, []); posMap.get(id).push(s); } });
        const q = ui.q.trim().toLowerCase();
        const list = S.people.filter(p => {
            if (q && !(p.name || '').toLowerCase().includes(q)) return false;
            const n = (posMap.get(p.id) || []).length;
            if (ui.filter === 'seated' && !n) return false;
            if (ui.filter === 'none' && n) return false;
            if (ui.filter === 'cand' && !candidaciesOf(p.id).length) return false;
            return true;
        });
        const counts = { all: S.people.length, seated: S.people.filter(p => posMap.has(p.id)).length };
        counts.none = counts.all - counts.seated;
        counts.cand = S.people.filter(p => candidaciesOf(p.id).length).length;
        const le = S.lastElection;
        const viewKey = ui.filter + '|' + q;
        if (ui.viewKey !== viewKey || !ui.shown) { ui.viewKey = viewKey; ui.shown = PEOPLE_PAGE; }
        const openAt = ui.openId ? list.findIndex(p => p.id === ui.openId) : -1;
        if (openAt >= ui.shown) ui.shown = openAt + 1; // 펼친 카드는 늘 보이게
        const shown = list.slice(0, ui.shown);
        box.innerHTML = `
            <div class="people-intro">${esc(i18n('sim.people.28'))}</div>
            <div class="people-bar">
                <button type="button" class="people-btn people-primary" data-act="add">${esc(i18n('sim.people.29'))}</button>
                <button type="button" class="people-btn" data-act="import" title="${esc(i18n('sim.people.26'))}">${esc(i18n('sim.people.30'))}</button>
                <input type="text" class="people-search" data-ui="q" placeholder="${esc(i18n('sim.people.27'))}" value="${esc(ui.q)}">
            </div>
            ${popSummaryHtml()}
            <div class="system-radio-group people-filter">${[['all', esc(i18n('sim.contentVote.21'))], ['seated', esc(i18n('sim.people.31'))], ['none', esc(i18n('sim.people.32'))], ['cand', esc(i18n('sim.people.33'))]].map(([k, t]) => `<button type="button" class="system-radio-btn ${ui.filter === k ? 'active' : ''}" data-filter="${k}">${t} <span class="people-n">${counts[k]}</span></button>`).join('')}</div>
            ${le ? `<div class="people-result"><b>${esc(i18n('sim.people.34'))}${esc(le.chamber)}${le.date ? ` · ${esc(le.date)}` : ''})</b>
                ${le.elected.length ? `<div>${esc(i18n('sim.people.35'))} ${le.elected.map(x => `${esc((personById(x.personId) || {}).name || '?')} <span class="people-dim">(${esc(x.place)})</span>`).join(', ')}</div>` : ''}
                ${le.lost.length ? `<div>${esc(i18n('sim.people.36'))} ${le.lost.map(x => `${esc((personById(x.personId) || {}).name || '?')} <span class="people-dim">(${esc(x.place)})</span>`).join(', ')} ${esc(i18n('sim.people.37'))}</div>` : ''}
                <button data-ic type="button" class="people-x" data-act="clearres" title="${esc(i18n('sim.main.2'))}">✕</button></div>` : ''}
            <div id="peopleList" class="people-list">${list.length ? shown.map(p => card(p, posMap.get(p.id) || [])).join('') + moreBtn(shown.length, list.length) : `<div class="people-empty">${S.people.length ? esc(i18n('sim.people.38')) : esc(i18n('sim.people.39'))}</div>`}</div>`;
        bind(box);
        bindMore(box, list, posMap);
        box.querySelector('[data-act="migrants"]')?.addEventListener('click', () => { switchSubTab('vote', 'elecSettings'); setTimeout(() => document.getElementById('peopleMigrantCard')?.scrollIntoView({ block: 'center' }), 50); });
    }
    const moreBtn = (n, total) => n < total ? `<button type="button" class="member-list-more people-list-more">${esc(i18n('sim.people.41', { to: n, list: total }))}</button>` : '';
    // "더 보기" — 버튼을 누르거나 목록 끝이 보이면 다음 묶음을 덧붙인다 (이미 그린 카드는 그대로)
    function bindMore(box, list, posMap) {
        const btn = box.querySelector('.people-list-more');
        if (!btn) return;
        let io = null;
        const more = () => {
            if (!btn.isConnected) { if (io) io.disconnect(); return; }
            const from = Math.min(ui.shown, list.length), to = Math.min(list.length, from + PEOPLE_PAGE);
            if (to <= from) return;
            const tmp = document.createElement('div');
            tmp.innerHTML = list.slice(from, to).map(p => card(p, posMap.get(p.id) || [])).join('');
            const added = Array.from(tmp.children);
            added.forEach(c => btn.parentNode.insertBefore(c, btn));
            added.forEach(bindCard);
            ui.shown = to;
            if (to >= list.length) { btn.remove(); if (io) io.disconnect(); }
            else btn.textContent = i18n('sim.people.41', { to, list: list.length });
        };
        btn.onclick = more;
        if (typeof IntersectionObserver === 'function') {
            io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) more(); }, { rootMargin: '0px 0px 600px 0px' });
            io.observe(btn);
        }
    }
    function card(p, pos) {
        const party = partyById(p.partyId);
        const color = party ? party.color : '#777';
        const facs = party ? (party.factions || []) : [];
        const cands = candidaciesOf(p.id);
        const open = ui.openId === p.id;
        return `<div class="people-card ${open ? 'open' : ''}" data-id="${esc(p.id)}" style="--pc:${esc(color)}">
            <div class="people-head">
                <span class="drag-handle people-handle" title="${esc(i18n('sim.people.42'))}">⋮⋮</span>
                <label class="leader-photo-box people-photo" title="${esc(i18n('sim.coup.74'))}">${p.photo ? `<img src="${p.photo}" alt="">` : '<div class="photo-ph">👤</div>'}<input type="file" accept="image/*" data-f="photo"></label>
                <div class="people-main">
                    <input type="text" class="people-name" data-f="name" value="${esc(p.name)}" placeholder="${esc(i18n('sim.contentDate.11'))}">
                    <div class="people-sub"><i class="people-dot"></i>${esc(party ? party.name : esc(i18n('sim.people.43')))}${p.ideologyId != null && ideologyName(+p.ideologyId) ? ` · ${esc(ideologyName(+p.ideologyId))}` : ''}</div>
                    <div class="people-chips">${pos.map(s => `<span class="people-chip">${KIND_ICON[s.kind] || '•'} ${esc(s.kind === 'district' || s.kind === 'list' || s.kind === 'independent' ? `${s.group} · ${s.label}` : s.label)}<button data-ic type="button" data-unassign="${esc(s.key)}" title="${esc(i18n('sim.people.44'))}">✕</button></span>`).join('')}
                        ${cands.map(c => `<span class="people-chip people-cand">🎯 ${esc(placeName(c.ch, c.key))} ${esc(i18n('sim.mainContentVote.6'))}<button data-ic type="button" data-uncand="${esc(c.ch)}|${esc(c.key)}" title="${esc(i18n('sim.people.45'))}">✕</button></span>`).join('')}
                        ${!pos.length && !cands.length ? `<span class="people-none">${esc(i18n('sim.people.32'))}</span>` : ''}</div>
                </div>
                <button type="button" class="people-more" data-act="toggle" title="${esc(i18n('sim.people.46'))}">${open ? '▴' : '▾'}</button>
            </div>
            ${open ? `<div class="people-body">
                <div class="people-grid">
                    <label>${esc(i18n('sim.main.26'))}<select data-f="ideologyId">${ideologyOptions(p.ideologyId)}</select></label>
                    <label>${esc(i18n('sim.people.47'))}<select data-f="partyId"><option value="">${esc(i18n('sim.people.48'))}</option>${livingParties([p.partyId]).filter(x => x.ideologyId !== IND).map(x => `<option value="${esc(x.id)}" ${sameId(x.id, p.partyId) ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
                    <label>${esc(i18n('sim.people.13'))}<select data-f="factionId" ${facs.length ? '' : 'disabled'}><option value="">${esc(i18n('sim.people.49'))}</option>${facs.map(f => `<option value="${esc(f.id)}" ${sameId(f.id, p.factionId) ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
                </div>
                <div class="people-stack"><select data-act="assign">${seatOptions(p)}</select><select data-act="cand">${candOptions()}</select></div>
                <textarea data-f="bio" rows="2" placeholder="${esc(i18n('sim.people.50'))}">${esc(p.bio || '')}</textarea>
                <div class="people-row people-end"><button type="button" class="people-btn people-danger" data-act="del">${esc(i18n('sim.people.51'))}</button></div>
            </div>` : ''}
        </div>`;
    }
    function bind(box) {
        const on = (sel, fn) => box.querySelectorAll(sel).forEach(b => { b.onclick = e => fn(b, e); });
        on('[data-act="add"]', () => { const p = { id: uid(), name: '', photo: '', ideologyId: null, partyId: null, factionId: null, bio: '' }; S.people.unshift(p); ui.openId = p.id; ui.filter = 'all'; ui.q = ''; render(); const n = box.querySelector(`.people-card[data-id="${p.id}"] .people-name`); if (n) n.focus(); });
        on('[data-act="import"]', importFromSeats);
        on('[data-act="clearres"]', () => { S.lastElection = null; render(); });
        on('[data-filter]', b => { ui.filter = b.dataset.filter; render(); });
        const q = box.querySelector('[data-ui="q"]');
        if (q) q.oninput = () => { ui.q = q.value; const pos = q.selectionStart; render(); const q2 = box.querySelector('[data-ui="q"]'); if (q2) { q2.focus(); q2.setSelectionRange(pos, pos); } };
        box.querySelectorAll('.people-card').forEach(bindCard);
    }
    function bindCard(c) {
        {
            const p = personById(c.dataset.id); if (!p) return;
            const q1 = s => c.querySelector(s);
            q1('[data-act="toggle"]').onclick = () => { ui.openId = ui.openId === p.id ? null : p.id; render(); };
            c.querySelectorAll('[data-f]').forEach(i => {
                const f = i.dataset.f;
                if (f === 'photo') i.onchange = () => { const file = i.files && i.files[0]; if (!file) return; const rd = new FileReader(); rd.onload = e => { p.photo = e.target.result; push(p); rerender(); render(); }; rd.readAsDataURL(file); };
                else if (f === 'name') { i.oninput = () => { p.name = i.value; }; i.onchange = () => { push(p); rerender(); render(); }; }
                else if (f === 'bio') i.oninput = () => { p.bio = i.value; };
                else i.onchange = () => {
                    const v = i.value === '' ? null : i.value;
                    if (f === 'partyId') { const party = partyById(v); p.partyId = party ? party.id : null; p.factionId = null; if (party && p.ideologyId == null) p.ideologyId = party.ideologyId; }
                    else if (f === 'ideologyId') p.ideologyId = v == null ? null : +v;
                    else p[f] = v;
                    render();
                };
            });
            const as = q1('[data-act="assign"]');
            if (as) as.onchange = () => {
                if (as.value === '__newcm') {
                    const cm = { id: Date.now(), name: '', position: i18n('sim.core.1'), photo: '', partyId: null, linkedSeat: null };
                    cabinetMembers.push(cm);
                    assign(p.id, `c:cm:${cm.id}`);
                } else if (as.value) assign(p.id, as.value);
            };
            const cs = q1('[data-act="cand"]');
            if (cs) cs.onchange = () => {
                if (!cs.value) return;
                const [ch, key] = cs.value.split('|');
                const list = candOf(ch)[key] || (candOf(ch)[key] = []);
                if (!list.includes(p.id)) list.push(p.id);
                if (!p.partyId) showCustomAlert(i18n('sim.people.52'));
                render();
            };
            c.querySelectorAll('[data-unassign]').forEach(b => { b.onclick = () => unassign(b.dataset.unassign); });
            c.querySelectorAll('[data-uncand]').forEach(b => { b.onclick = () => { const [ch, key] = b.dataset.uncand.split('|'); candOf(ch)[key] = (candOf(ch)[key] || []).filter(x => x !== p.id); if (!candOf(ch)[key].length) delete candOf(ch)[key]; render(); }; });
            const del = q1('[data-act="del"]');
            if (del) del.onclick = () => showCustomConfirm(i18n('sim.people.53', { name: p.name || i18n('sim.core.7') }), () => {
                positionsOf(p.id).forEach(s => write(s, null));
                Object.keys(S.candidates).forEach(ch => Object.keys(S.candidates[ch]).forEach(k => { S.candidates[ch][k] = S.candidates[ch][k].filter(x => x !== p.id); if (!S.candidates[ch][k].length) delete S.candidates[ch][k]; }));
                S.people = S.people.filter(x => x !== p);
                rerender(); render();
            });
            const h = q1('.people-handle');
            if (h && typeof startDragReorder === 'function' && !ui.q && ui.filter === 'all') startDragReorder(h, 'peopleList', '.people-card', S.people, render);
        }
    }
    function refresh() { render(); }

    // =====================================================================
    // ---- 시민 · 이민자 — 지역구 인구 = 시민권자 + 이민자, 선거마다 이민자 투표권 ----
    // =====================================================================
    const VOTE_KINDS = [['presidential', i18n('sim.people.54')], ['general', i18n('sim.mainContentVote.2')], ['local', i18n('sim.mainContentVote.3')], ['referendum', i18n('sim.mainContentVote.4')]];
    const fmtN = n => Math.round(n).toLocaleString();
    const excludedKey = k => (typeof window.isDistrictUnrecovered === 'function' && window.isDistrictUnrecovered(k))
        || (typeof window.isDistrictVassal === 'function' && window.isDistrictVassal(k));
    function popRaw(ch, k) {
        const v = districtPopulation[ch]?.[k] ?? districtPopulation.house?.[k];
        return Number.isFinite(v) && v > 0 ? v : null;
    }
    const citRaw = (ch, k) => { const v = S.citizens[ch]?.[k] ?? S.citizens.house?.[k]; return Number.isFinite(v) && v >= 0 ? v : null; };
    // 시민권자 수 — 따로 적지 않았으면 인구 전체, 인구보다 많이 적었으면 인구까지
    function citizensOf(ch, k) {
        const pop = popRaw(ch, k), c = citRaw(ch, k);
        if (c == null) return pop;
        return pop == null ? c : Math.min(c, pop);
    }
    function migrantsOf(ch, k) {
        const pop = popRaw(ch, k);
        return pop == null ? 0 : Math.max(0, pop - (citizensOf(ch, k) || 0));
    }
    const migrantsVote = kind => !!S.migrantVote[kind];
    function totals(ch) {
        let pop = 0, cit = 0, mig = 0;
        Object.keys(districtGrid[ch] || {}).filter(k => districtGrid[ch][k] && !excludedKey(k)).forEach(k => {
            const p = popRaw(ch, k);
            if (p == null) return;
            pop += p; cit += citizensOf(ch, k) || 0; mig += migrantsOf(ch, k);
        });
        return { pop, cit, mig };
    }
    const votingParties = () => parties.filter(p => p.status !== 'banned' && p.status !== 'dissolved');
    // 정당별 값 → 몫(합 1), 투표할 수 있는 정당만. 비어 있으면 null
    function sharesOf(vals) {
        if (!vals) return null;
        const list = votingParties().map(p => [String(p.id), Math.max(0, Number(vals[p.id]) || 0)]);
        const t = list.reduce((a, [, v]) => a + v, 0);
        return t > 0 ? Object.fromEntries(list.map(([id, v]) => [id, v / t])) : null;
    }
    // 따로 정한 이민자 성향이 있을 때만 (끄면 · 아직 안 정했으면 이민자도 시민과 같은 성향)
    const splitOn = () => !!(S.opinion.split && S.opinion.migrant);
    const probVals = store => Object.fromEntries(Object.entries(store || {}).filter(([id]) => id !== '__swing__').map(([id, v]) => [id, Number(v && v.prob) || 0]));
    // 이민자 전국 지지율 몫
    function migNationalShares(ch) { swapOut(); return splitOn() ? sharesOf(probVals(S.opinion.migrant.prob[ch])) : null; }
    // 이민자 지역구 몫: 지역구 성향 → 권역 성향 → 이민자 전국 지지율
    function migDistrictShares(key, ch) {
        swapOut();
        if (!splitOn()) return null;
        const M = S.opinion.migrant;
        const own = sharesOf(M.svgTendency[key] && M.svgTendency[key][ch]);
        if (own) return own;
        const rid = typeof districtRegionMap !== 'undefined' ? districtRegionMap[ch]?.[key] : null;
        const reg = rid != null ? sharesOf(M.regionTendency[ch] && M.regionTendency[ch][rid]) : null;
        return reg || sharesOf(probVals(M.prob[ch]));
    }
    // 시민 몫(shares, 합 1)과 이민자 몫(lean, 합 1)을 유권자 수로 섞는다
    function mixShares(shares, c, m, lean) {
        if (!(m > 0) || !(c + m > 0)) return shares;
        if (!lean) return shares;
        const ids = new Set([...Object.keys(shares), ...Object.keys(lean).filter(id => lean[id] > 0)]);
        const out = {};
        ids.forEach(id => { out[id] = (c * (shares[id] || 0) + m * (lean[id] || 0)) / (c + m); });
        return out;
    }

    // ---- 지방선거 · 국민투표 (js/popvote.js가 이걸 보고 유권자 수 · 득표율을 바꾼다) ----
    window.HemiVoters = {
        electorate(ch, k, kind, pop) {
            if (popRaw(ch, k) == null) return pop; // 인구를 적지 않은 지역구는 그대로 (모두 시민)
            return (citizensOf(ch, k) || 0) + (migrantsVote(kind) ? migrantsOf(ch, k) : 0);
        },
        shares(ch, k, kind, shares) {
            if (!migrantsVote(kind)) return shares;
            return mixShares(shares, citizensOf(ch, k) || 0, migrantsOf(ch, k), migDistrictShares(k, ch));
        },
        citizensOf, migrantsOf, totals,
    };

    // ---- 총선 · 대선: 이민자가 투표하면 지역구 성향과 전국 지지율에 이민자 성향을 섞어 개표한다 ----
    let ctx = null; // 지금 치르는 선거 — 'general' | 'presidential'
    const origTend = window.districtTendencyFor;
    if (typeof origTend === 'function') {
        window.districtTendencyFor = function (key, chamber) {
            const r = origTend.apply(this, arguments);
            if (!ctx || !migrantsVote(ctx) || !r || !r.values) return r;
            const m = migrantsOf(chamber, key);
            if (!(m > 0)) return r;
            const T = Object.values(r.values).reduce((a, v) => a + (Number(v) || 0), 0);
            if (T <= 0) return r;
            const base = Object.fromEntries(Object.entries(r.values).map(([id, v]) => [id, (Number(v) || 0) / T]));
            const mixed = mixShares(base, citizensOf(chamber, key) || 0, m, migDistrictShares(key, chamber));
            if (mixed === base) return r;
            return { ...r, values: Object.fromEntries(Object.entries(mixed).map(([id, v]) => [id, v * T])) };
        };
    }
    // 전국 지지율(elecStore)을 그 원의 시민 · 이민자 수로 섞어 둔 채 fn을 치르고, 끝나면 되돌린다
    function withNationalMix(kind, chambers, fn) {
        const saved = {};
        swapOut();
        if (migrantsVote(kind) && typeof elecStore === 'object') {
            chambers.forEach(ch => {
                const lean = migNationalShares(ch);
                const { cit, mig } = totals(ch);
                const store = elecStore[ch];
                if (!lean || !(mig > 0) || !store) return;
                const sumP = parties.reduce((a, p) => a + (Number(store[p.id]?.prob) || 0), 0);
                if (sumP <= 0) return;
                saved[ch] = JSON.parse(JSON.stringify(store));
                parties.forEach(p => {
                    const P = Number(store[p.id]?.prob) || 0, l = lean[String(p.id)] || 0;
                    const np = sumP * (cit * P / sumP + mig * l) / (cit + mig);
                    if (np > 0 || store[p.id]) store[p.id] = { err: 0, ...(store[p.id] || {}), prob: Math.round(np * 100) / 100 };
                });
            });
        }
        const restore = () => Object.entries(saved).forEach(([ch, snap]) => { elecStore[ch] = snap; });
        const prevCtx = ctx;
        ctx = kind;
        let r;
        try { r = fn(); } catch (e) { ctx = prevCtx; restore(); throw e; }
        if (r && typeof r.then === 'function') return r.finally(() => { ctx = prevCtx; restore(); });
        ctx = prevCtx; restore();
        return r;
    }
    const origRun = window.elecRun;
    if (typeof origRun === 'function') {
        window.elecRun = function () {
            if (ctx) return origRun.apply(this, arguments); // 여러 원을 차례로 치를 때 안쪽 호출
            const targets = typeof getElecTargets === 'function' ? getElecTargets() : ['house'];
            return withNationalMix('general', targets, () => origRun.apply(this, arguments));
        };
    }
    ['runPresidentialElection', 'runPmElection'].forEach(n => {
        const orig = window[n];
        if (typeof orig !== 'function') return;
        window[n] = function () {
            const basis = typeof presElectionChamberBasis !== 'undefined' ? presElectionChamberBasis : 'house'; // eslint-disable-line no-undef
            return withNationalMix('presidential', [basis], () => orig.apply(this, arguments));
        };
    });

    // ---- 지역구별 시민 수 입력 (국가 › 지역구 지도의 지역구 목록 · 편집 칸) — 칸에는 "시민 / 인구" ----
    function setCitizens(ch, key, value) {
        const raw = String(value).replace(/,/g, '').trim();
        const n = Math.max(0, Math.floor(Number(raw)));
        const list = districtMapMode === 'svg' ? ['house', 'senate', 'third'] : [ch];
        list.forEach(c => {
            S.citizens[c] = S.citizens[c] || {};
            if (raw === '' || !isFinite(n)) delete S.citizens[c][key]; else S.citizens[c][key] = n;
        });
        try { renderDistrictListPanel(); } catch (e) { /* 화면 전 */ }
        if (key === selectedDistrictKey) try { districtRenderNamePanel(); } catch (e) { /* 화면 전 */ }
        renderMigrantCard();
    }
    window.peopleSetCitizens = setCitizens;
    const jsArg = v => JSON.stringify(String(v)).replace(/"/g, '&quot;');
    const citTitle = (ch, k) => {
        const pop = popRaw(ch, k);
        return pop == null ? i18n('sim.people.55') : i18n('sim.people.56', { ch: fmtN(migrantsOf(ch, k)) });
    };
    const origList = window.renderDistrictListPanel;
    if (typeof origList === 'function') {
        window.renderDistrictListPanel = function () {
            const r = origList.apply(this, arguments);
            const panel = document.getElementById('districtListPanel');
            if (!panel) return r;
            panel.querySelectorAll('.drag-card-district input[type="number"]:not(.people-cit)').forEach(inp => {
                const m = /districtSetPopulation\('([^']*)','([^']*)'/.exec(inp.getAttribute('onchange') || '');
                if (!m || inp.previousElementSibling?.classList.contains('people-cit-sep')) return;
                const [, ch, key] = m;
                inp.placeholder = i18n('sim.district.29');
                const c = document.createElement('input');
                c.type = 'number'; c.min = '0'; c.step = '1'; c.className = 'people-cit'; c.placeholder = i18n('sim.people.57');
                c.value = citRaw(ch, key) ?? '';
                c.title = citTitle(ch, key);
                c.style.cssText = inp.style.cssText.replace(/width:\s*\d+px/, 'width:74px');
                inp.style.width = '84px'; inp.style.padding = c.style.padding = '4px 3px'; // 이름 칸이 너무 좁아지지 않게 두 숫자 칸을 줄인다
                c.addEventListener('change', () => setCitizens(ch, key, c.value));
                const sep = document.createElement('span');
                sep.className = 'people-cit-sep'; sep.textContent = '/';
                inp.before(c, sep);
            });
            // 합계 줄: 총 인구 → 시민 · 이민자
            const sum = panel.firstElementChild;
            const ch = (panel.querySelector('.drag-card-district input[type="number"]:not(.people-cit)')?.getAttribute('onchange') || '').match(/districtSetPopulation\('([^']*)'/)?.[1];
            if (sum && ch && /^총 인구/.test(sum.textContent)) {
                const t = totals(ch);
                sum.textContent = i18n('sim.people.58', { cit: fmtN(t.cit), pop: fmtN(t.pop), mig: fmtN(t.mig) });
            }
            return r;
        };
    }
    const origPopHtml = window.districtPopulationInputHtml;
    if (typeof origPopHtml === 'function') {
        window.districtPopulationInputHtml = function (ch, key, extraStyle) {
            const html = origPopHtml.apply(this, arguments);
            const pop = popRaw(ch, key);
            return html + `<div class="people-cit-row" style="${extraStyle || ''}">
                    <span>${esc(i18n('sim.people.57'))}</span>
                    <input type="number" min="0" step="1" placeholder="${pop == null ? esc(i18n('sim.people.59')) : esc(i18n('sim.people.60', { pop: fmtN(pop) }))}" value="${citRaw(ch, key) ?? ''}"
                        onchange="peopleSetCitizens(${jsArg(ch)},${jsArg(key)},this.value)">
                    <span class="people-dim">${pop == null ? '' : esc(i18n('sim.people.61', { key: fmtN(migrantsOf(ch, key)) }))}</span>
                </div>`;
        };
    }

    // ---- 사람 탭 위쪽 요약 ----
    function popSummaryHtml() {
        const t = totals('house');
        if (!t.pop) return '';
        const on = VOTE_KINDS.filter(([k]) => migrantsVote(k)).map(([, n]) => n);
        return `<div class="people-pop">
                <div><b>${esc(i18n('sim.people.57'))} ${fmtN(t.cit)}</b> ${esc(i18n('sim.people.62'))} ${fmtN(t.pop)} ${esc(i18n('sim.people.63'))} ${fmtN(t.mig)} <span class="people-dim">(${t.pop ? (t.mig / t.pop * 100).toFixed(1) : 0}%)</span></div>
                <div class="people-dim">${esc(i18n('sim.people.64'))} ${on.length ? on.join(' · ') : esc(i18n('sim.contentVote.16'))} ${esc(i18n('sim.people.65'))}</div>
                <button type="button" class="people-btn" data-act="migrants">${esc(i18n('sim.people.66'))}</button>
            </div>`;
    }

    // =====================================================================
    // ---- 여론: 시민 / 이민자 성향 (여론 › 종합 · 이민자 성향 · 이민자 지지율) ----
    // 이민자 성향은 시민 성향과 같은 모양의 데이터로 따로 둔다 (S.opinion.migrant). 이민자 탭을 열면 그 데이터를 본 게임 변수
    // (districtSvgTendency · regionTendency · tendencyData · elecStore[원])와 바꿔 끼워 시민 탭과 똑같은 화면으로 고치고,
    // 다른 탭 · 메뉴로 가거나 저장할 때 되돌린다. "따로 정하기"를 끄면 이민자 탭은 시민 데이터를 그대로 고치고(동기화),
    // 개표에서도 이민자가 시민과 같은 성향으로 투표한다 — 시민 · 인구 수는 따로 (국가 › 지역구 지도).
    // =====================================================================
    const clone = o => JSON.parse(JSON.stringify(o == null ? {} : o));
    function normMig(m) {
        m = m && typeof m === 'object' ? m : {};
        return { svgTendency: m.svgTendency || {}, regionTendency: { house: {}, senate: {}, third: {}, ...(m.regionTendency || {}) },
            tendencyData: m.tendencyData || {}, prob: { house: {}, senate: {}, third: {}, ...(m.prob || {}) } };
    }
    // 지금 시민 성향 그대로 (시민 데이터가 변수에 있을 때 부른다)
    function citizenSnapshot() {
        return { svgTendency: clone(districtSvgTendency), regionTendency: { house: {}, senate: {}, third: {}, ...clone(regionTendency) },
            tendencyData: clone(tendencyData), prob: Object.fromEntries(CHS3.map(ch => [ch, clone(elecStore[ch])])) };
    }
    function exchange() {
        const M = S.opinion.migrant;
        let t;
        t = districtSvgTendency; districtSvgTendency = M.svgTendency; M.svgTendency = t;
        t = regionTendency; regionTendency = M.regionTendency; M.regionTendency = t;
        t = tendencyData; tendencyData = M.tendencyData; M.tendencyData = t;
        CHS3.forEach(ch => { t = elecStore[ch]; elecStore[ch] = M.prob[ch] || {}; M.prob[ch] = t || {}; });
    }
    function swapIn() {
        if (layer === 'migrant') return;
        if (!S.opinion.migrant) S.opinion.migrant = citizenSnapshot(); // 처음 열 때 — 시민 성향에서 출발
        exchange(); layer = 'migrant';
    }
    function swapOut() { if (layer !== 'migrant') return; exchange(); layer = 'citizen'; }
    // 이민자 화면을 보는 중에도 시민 값으로 해야 하는 일 (기사 효과 · 기록 · 날짜 넘기기) — 끝나면 보던 화면의 값으로 되돌린다
    function asCitizen(fn) {
        if (layer !== 'migrant') return fn();
        swapOut();
        try { return fn(); } finally { swapIn(); }
    }
    // 다른 파일이 덧씌운 것까지 모두 시민 값으로 돌도록 맨 바깥에서 감싼다
    window.addEventListener('load', () => {
        const adv = window.advanceNationDate;
        if (typeof adv === 'function') window.advanceNationDate = function () {
            const was = layer, r = asCitizen(() => adv.apply(this, arguments));
            if (was === 'migrant' && layer === 'migrant') { if (elecActiveSub() === 'mprob') elecRenderList(); else tendencyRenderMaps(); }
            return r;
        };
    });
    // 여론 하위 탭을 바꿀 때 js/main.js elecSwitchSub가 부른다
    // 국정 지지율(js/news.js)은 바꿔 끼울 데이터가 없어 안내만 — 시민 값인 채로 둔다
    const LAYER_TITLES = { mtendency: 'sim.mainContentElection.4', mprob: 'sim.mainContentElection.5', mapproval: 'sim.news.apprMig' };
    window.HemiOpinionLayer = function (want, sub) {
        if (want === 'migrant' && S.opinion.split) swapIn(); else swapOut();
        const b = document.getElementById('elecLayerBanner');
        if (!b) return;
        if (!LAYER_TITLES[sub]) { b.style.display = 'none'; return; }
        b.style.display = '';
        b.className = 'opinion-layer-banner' + (S.opinion.split ? '' : ' synced');
        b.innerHTML = S.opinion.split
            ? `<b>${esc(i18n(LAYER_TITLES[sub]))}</b> ${esc(i18n('sim.people.67'))}`
            : `<b>${esc(i18n('sim.people.68'))}</b> ${esc(i18n('sim.people.69'))}`;
    };
    // 여론 밖으로 나가면 시민 성향으로 되돌린다 (선거 · 지도 등 다른 화면은 늘 시민 성향을 본다)
    const origMain = window.switchMainTab;
    if (typeof origMain === 'function') window.switchMainTab = function (main) { if (main !== 'election') swapOut(); return origMain.apply(this, arguments); };
    const origSub = window.switchSubTab;
    if (typeof origSub === 'function') window.switchSubTab = function (main) { if (main !== 'election') swapOut(); return origSub.apply(this, arguments); };
    function setSplit(on) {
        swapOut();
        // 켜든 끄든 지금 시민 성향에서 출발 — 끄면 그대로 동기화, 켜면 거기서부터 따로 고친다
        S.opinion.migrant = citizenSnapshot();
        S.opinion.split = !!on;
        if (window.HemiNews) window.HemiNews.syncMigrants();
        renderOverview();
    }
    const fmtP = v => (Math.round(v * 10) / 10).toFixed(1);
    function renderOverview() {
        const box = document.getElementById('elecSubOverview');
        if (!box) return;
        const was = layer;
        swapOut();
        const split = S.opinion.split;
        const t = totals('house');
        const on = VOTE_KINDS.filter(([k]) => migrantsVote(k)).map(([, n]) => n);
        const M = S.opinion.migrant;
        const tables = chs().map(ch => {
            const { cit, mig } = totals(ch);
            const cs = elecStore[ch] || {}, ms = split && M ? (M.prob[ch] || {}) : cs;
            // 지지율이 0인 정당도 빼지 않는다 — 목록에 없으면 정당이 사라진 것처럼 보인다
            const has = p => Number(cs[p.id]?.prob) > 0 || Number(ms[p.id]?.prob) > 0, inKey = 'in' + ch.charAt(0).toUpperCase() + ch.slice(1);
            const list = parties.filter(p => p.status !== 'banned' && p.status !== 'dissolved' && (p[inKey] || has(p)));
            if (!list.some(has)) return `<div class="op-ch">${esc(chName(ch))}</div><div class="people-dim people-small">${esc(i18n('sim.people.70'))}</div>`;
            const rows = list.map(p => {
                const c = Number(cs[p.id]?.prob) || 0, m = Number(ms[p.id]?.prob) || 0;
                const all = cit + mig > 0 ? (cit * c + mig * m) / (cit + mig) : c;
                return `<tr><td><span class="people-dot" style="--pc:${esc(p.color)}"></span>${esc(p.name)}</td><td>${fmtP(c)}%</td><td class="${split && m !== c ? 'op-diff' : 'op-same'}">${fmtP(m)}%</td><td>${fmtP(all)}%</td></tr>`;
            }).join('');
            return `<div class="op-ch">${esc(chName(ch))}</div>
                <table class="op-table"><thead><tr><th>${esc(i18n('sim.mainContentSetup.2'))}</th><th>${esc(i18n('sim.people.57'))}</th><th>${esc(i18n('sim.people.71'))}</th><th>${esc(i18n('sim.people.72'))}</th></tr></thead><tbody>${rows}</tbody></table>`;
        }).join('');
        const NW = window.HemiNews, appr = NW ? NW.targets().map(tg => {
            const [c, m, all] = ['citizen', 'migrant', ''].map(w => NW.approval(tg.key, w));
            return `<tr><td>${esc(tg.label)}</td><td>${fmtP(c)}%</td><td class="${m !== c ? 'op-diff' : 'op-same'}">${fmtP(m)}%</td><td>${fmtP(all)}%</td></tr>`;
        }).join('') : '';
        const apprTable = appr && `<div class="op-ch">${esc(i18n('sim.news.11'))}</div><table class="op-table"><thead><tr><th></th><th>${esc(i18n('sim.people.57'))}</th><th>${esc(i18n('sim.people.71'))}</th><th>${esc(i18n('sim.people.72'))}</th></tr></thead><tbody>${appr}</tbody></table>`;
        box.innerHTML = `
            <div class="op-card">
                <label class="op-toggle"><input type="checkbox" data-op="split" ${split ? 'checked' : ''}> ${esc(i18n('sim.people.73'))}</label>
                <div class="people-dim people-small">${split
                    ? esc(i18n('sim.people.74'))
                    : esc(i18n('sim.people.75'))}</div>
            </div>
            <div class="op-card">
                <div>${t.pop ? `<b>${esc(i18n('sim.people.57'))} ${fmtN(t.cit)}</b> ${esc(i18n('sim.people.62'))} ${fmtN(t.pop)} ${esc(i18n('sim.people.63'))} ${fmtN(t.mig)} <span class="people-dim">(${t.pop ? (t.mig / t.pop * 100).toFixed(1) : 0}%)</span>` : esc(i18n('sim.people.76'))}</div>
                <div class="people-dim">${esc(i18n('sim.people.64'))} ${on.length ? on.join(' · ') : esc(i18n('sim.contentVote.16'))}</div>
                <div class="people-row"><button type="button" class="people-btn" data-op="territory">${esc(i18n('sim.people.77'))}</button><button type="button" class="people-btn" data-op="method">${esc(i18n('sim.people.78'))}</button></div>
            </div>
            <div class="op-card"><div class="op-title">${esc(i18n('sim.people.79'))}</div>${tables}${apprTable}</div>`;
        box.querySelector('[data-op="split"]').onchange = e => setSplit(e.target.checked);
        box.querySelector('[data-op="territory"]').onclick = () => switchSubTab('nation', 'territory');
        box.querySelector('[data-op="method"]').onclick = () => switchSubTab('vote', 'elecSettings');
        if (was === 'migrant') swapIn();
    }
    window.HemiOpinionOverview = renderOverview;

    // ---- 선거 › 선거 제도: 이민자 투표권 카드 ----
    function renderMigrantCard() {
        const host = document.getElementById('contentElecSettings');
        if (!host) return;
        let box = document.getElementById('peopleMigrantCard');
        if (!box) { box = document.createElement('div'); box.id = 'peopleMigrantCard'; box.className = 'people-mig'; host.appendChild(box); }
        const t = totals('house');
        box.innerHTML = `
            <label class="people-mig-title">${esc(i18n('sim.people.80'))} <span class="people-dim">${esc(i18n('sim.people.81'))}</span></label>
            <div class="people-dim people-small">${t.pop ? esc(i18n('sim.people.82', { cit: fmtN(t.cit), pop: fmtN(t.pop), mig: fmtN(t.mig) })) : esc(i18n('sim.people.76'))}${t.pop && !t.mig ? esc((" " + i18n('sim.people.83'))) : ''}</div>
            <div class="people-mig-kinds">${VOTE_KINDS.map(([k, n]) => `<label class="people-mig-kind"><input type="checkbox" data-kind="${k}" ${migrantsVote(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
            <div class="people-dim people-small">${esc(i18n('sim.people.84'))}</div>
            <button type="button" class="people-btn" data-act="opinion">${esc(i18n('sim.people.85'))}</button>`;
        box.querySelectorAll('[data-kind]').forEach(c => c.addEventListener('change', () => { S.migrantVote[c.dataset.kind] = c.checked; renderMigrantCard(); render(); }));
        box.querySelector('[data-act="opinion"]').addEventListener('click', () => { switchMainTab('election'); elecSwitchSub('overview'); });
    }
    const origSwitch2 = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSwitch2.apply(this, arguments);
        if (main === 'vote' && sub === 'elecSettings') renderMigrantCard();
        return r;
    };
    window.addEventListener('load', () => setTimeout(renderMigrantCard, 0));

    window.HemiPeople = { get people() { return S.people; }, get candidates() { return S.candidates; }, get lastElection() { return S.lastElection; }, seats, assign, unassign, importFromSeats, positionsOf,
        get citizens() { return S.citizens; }, get migrantVote() { return S.migrantVote; }, get opinion() { return S.opinion; }, setCitizens, totals, setSplit, swapOut, asCitizen };

    const css = document.createElement('style');
    css.textContent = `
        .people-intro { font-size: .8rem; color: #8a94a3; margin-bottom: 8px; line-height: 1.5; }
        .people-bar { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
        .people-search { flex: 1; min-width: 120px; }
        .people-btn { cursor: pointer; background: transparent; border: 1px solid #333; color: #aaa; font-family: inherit; padding: 5px 10px; }
        .people-btn:hover { border-color: var(--tno-neon); color: var(--tno-neon); }
        .people-primary { border-color: var(--tno-neon); color: var(--tno-neon); }
        .people-danger { color: var(--tno-alert, #e74c3c); border-color: currentColor; }
        .people-filter { margin-bottom: 8px; flex-wrap: wrap; }
        .people-filter .system-radio-btn { flex: 1 1 auto; white-space: nowrap; }
        .people-n { opacity: .6; font-size: .85em; }
        .people-result { position: relative; font-size: .8rem; line-height: 1.6; border: 1px solid #2a2a2a; border-left: 3px solid var(--tno-gold); padding: 6px 28px 6px 8px; margin-bottom: 8px; }
        .people-result .people-x { position: absolute; top: 4px; right: 4px; }
        .people-x { cursor: pointer; background: transparent; border: 1px solid #333; color: #777; font-family: inherit; padding: 0 6px; }
        .people-dim { color: #777; }
        .people-list { display: flex; flex-direction: column; gap: 6px; }
        .people-empty { color: #666; font-size: .82rem; text-align: center; padding: 20px 8px; }
        .people-card { border: 1px solid #2a2a2a; border-left: 3px solid var(--pc); background: rgba(0,0,0,.2); }
        .people-head { display: flex; gap: 8px; align-items: flex-start; padding: 6px; }
        .people-handle { align-self: center; }
        .people-photo { width: 44px; height: 56px; flex-shrink: 0; } .people-photo img { width: 100%; height: 100%; object-fit: cover; }
        .people-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .people-name { width: 100%; box-sizing: border-box; }
        .people-sub { font-size: .74rem; color: #8a94a3; display: flex; align-items: center; gap: 5px; }
        .people-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--pc); display: inline-block; flex: none; }
        .people-chips { display: flex; flex-wrap: wrap; gap: 4px; }
        .people-chip { display: inline-flex; align-items: center; gap: 3px; font-size: .72rem; border: 1px solid #333; padding: 1px 2px 1px 6px; color: #bbb; }
        .people-chip button { cursor: pointer; background: transparent; border: 0; color: #777; font-family: inherit; padding: 0 3px; }
        .people-chip button:hover { color: var(--tno-alert, #e74c3c); }
        .people-cand { border-style: dashed; color: var(--tno-gold); }
        .people-none { font-size: .72rem; color: #666; border: 1px dashed #333; padding: 1px 6px; }
        .people-more { cursor: pointer; background: transparent; border: 1px solid #333; color: #888; font-family: inherit; padding: 2px 8px; align-self: flex-start; }
        .people-body { padding: 0 8px 8px; display: flex; flex-direction: column; gap: 6px; }
        .people-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 6px; }
        .people-grid label { display: flex; flex-direction: column; gap: 2px; font-size: .72rem; color: #8a94a3; }
        .people-row { display: flex; gap: 6px; flex-wrap: wrap; } .people-grow { flex: 1; min-width: 150px; } .people-end { justify-content: flex-end; }
        .people-stack { display: flex; flex-direction: column; gap: 6px; } .people-stack select { width: 100%; }
        .people-body textarea { width: 100%; box-sizing: border-box; resize: vertical; font-family: inherit; font-size: .9rem; background: #000; border: 1px solid var(--tno-border, #333); color: var(--tno-text, #ddd); padding: 6px 10px; border-radius: 0; }
        .people-body textarea:focus { outline: none; border-color: var(--tno-neon); }
        html[data-theme-family="modern"] .people-body textarea { background: var(--m-surface); border: 1px solid var(--m-border-strong); color: var(--m-text); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .people-body textarea:focus { border-color: var(--m-accent, #2563eb); }
        html[data-theme-family="modern"] .people-card { border-color: var(--m-border); border-left-color: var(--pc); background: var(--m-surface); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .people-btn, html[data-theme-family="modern"] .people-more, html[data-theme-family="modern"] .people-x { border-color: var(--m-border-strong); color: var(--m-text); border-radius: var(--m-radius-sm, 8px); }
        html[data-theme-family="modern"] .people-primary { background: var(--m-accent, #2563eb); border-color: transparent; color: var(--m-on-accent, #fefefe); }
        html[data-theme-family="modern"] .people-chip { border-color: var(--m-border); color: var(--m-text); border-radius: var(--m-radius-lg, 999px); }
        .people-small { font-size: .74rem; line-height: 1.5; margin-top: 3px; }
        .people-pop { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; font-size: .78rem; border: 1px dashed #333; padding: 6px 8px; margin-bottom: 8px; }
        .people-pop > div { flex: 1 1 100%; } .people-pop .people-btn { padding: 2px 8px; font-size: .74rem; margin-top: 3px; }
        .people-cit-sep { color: #555; flex-shrink: 0; font-size: .8rem; }
        .people-cit-row { display: flex; align-items: center; gap: 6px; font-size: .75rem; color: #666; }
        .people-cit-row input { flex: 1; min-width: 0; box-sizing: border-box; background: #000; border: 1px solid #333; color: var(--tno-text); font-family: inherit; font-size: .85rem; padding: 6px; }
        .people-cit-row .people-dim { flex-shrink: 0; }
        .people-mig { margin-top: 14px; padding-top: 10px; border-top: 1px solid #222; font-size: .82rem; }
        .people-mig-title { color: #888; font-size: .8rem; display: block; }
        .people-mig-kinds { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 8px 0 6px; }
        .people-mig-kind { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; color: #bbb; }
        .opinion-layer-banner { font-size: .78rem; line-height: 1.5; padding: 6px 10px; margin: 8px 0; border: 1px solid var(--tno-gold); color: var(--tno-gold); background: color-mix(in srgb, var(--tno-gold) 8%, transparent); }
        .opinion-layer-banner.synced { border: 1px dashed #555; color: #aaa; background: transparent; }
        .op-card { border: 1px dashed #333; padding: 8px 10px; margin: 8px 0; font-size: .8rem; display: flex; flex-direction: column; gap: 4px; }
        .op-toggle { display: flex; align-items: center; gap: 6px; color: var(--tno-neon); font-size: .9rem; cursor: pointer; }
        .op-title { color: #aaa; } .op-ch { color: var(--tno-gold); margin-top: 6px; font-size: .78rem; }
        .op-table { width: 100%; border-collapse: collapse; font-size: .78rem; }
        .op-table th { text-align: right; color: #666; font-weight: normal; padding: 2px 4px; }
        .op-table td { text-align: right; padding: 3px 4px; border-top: 1px solid #1a1a1a; font-variant-numeric: tabular-nums; }
        .op-table th:first-child, .op-table td:first-child { text-align: left; }
        .op-table .op-diff { color: var(--tno-gold); }
        html[data-theme-family="modern"] .opinion-layer-banner { border-radius: var(--m-radius-sm, 8px); color: #92400e; border-color: #f59e0b; background: #fffbeb; }
        html[data-theme-mode="dark"] .opinion-layer-banner { color: var(--m-gold); border-color: color-mix(in srgb, var(--m-gold) 45%, var(--m-border)); background: color-mix(in srgb, var(--m-gold) 9%, var(--m-surface)); }
        html[data-theme-family="modern"] .opinion-layer-banner.synced { color: var(--m-text-3, #71717a); border-color: var(--m-border-strong); background: transparent; }
        html[data-theme-family="modern"] .op-card { border: 1px solid var(--m-border); border-radius: var(--m-radius, 10px); background: var(--m-surface); }
        html[data-theme-family="modern"] .op-toggle { color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .op-title { color: var(--m-text); font-weight: 600; }
        html[data-theme-family="modern"] .op-ch { color: var(--m-text-2, #52525b); font-weight: 600; }
        html[data-theme-family="modern"] .op-table th { color: var(--m-text-3, #71717a); }
        html[data-theme-family="modern"] .op-table td { border-top-color: var(--m-border); color: var(--m-text); }
        html[data-theme-family="modern"] .op-table .op-diff { color: var(--m-gold); }
        html[data-theme-family="modern"] .people-pop { border-color: var(--m-border-strong); border-radius: var(--m-radius, 10px); background: var(--m-surface-2); }
        html[data-theme-family="modern"] .people-mig { border-top-color: var(--m-border); }
        html[data-theme-family="modern"] .people-mig-title { color: var(--m-text-2); font-weight: 600; }
        html[data-theme-family="modern"] .people-mig-kind { color: var(--m-text); }
        html[data-theme-family="modern"] .people-cit-row input { background: var(--m-surface); border: 1px solid var(--m-border-strong); border-radius: var(--m-radius-sm, 8px); color: var(--m-text); }
        html[data-theme-family="modern"] .people-result { border-color: var(--m-border); border-left-color: #b07d10; border-radius: var(--m-radius-sm, 8px); }`;
    document.head.appendChild(css);
})();
