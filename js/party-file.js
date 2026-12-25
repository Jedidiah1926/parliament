// ===== 의회 › 정당 — 한 줄 목록과 정당 파일 (베타) =====
// 세이브마다 기존 카드(js/party-cards.js, 기본값)와 이 화면 중 하나를 쓴다 (js/main.js partyUi). 아래 HemiPartyFile의 함수는 카드일 때도 불러도 된다.
// 목록: 정당마다 한 줄(색 · 이름 · 여당/연정 · 의석 · 지지율). 찾기와 정렬, 원외 · 해산된 정당은 접힌 묶음으로.
// 정당 파일: 한 줄을 누르면 그 정당 하나만 연다 — 기본 / 당수 · 원내대표 · 로고 / 의석 · 지지율 / 연정 / 파벌 / 당내 정치를
// 접었다 펴는 묶음으로 모았고, 펼친 묶음만 그린다 (정당 30개 · 파벌 90개여도 칸이 수십 개를 넘지 않게).
// 값을 바꾸는 일은 모두 js/main.js의 편집 함수(updateParty · setPartySeats · elecSetProb …)가 한다 — 플레이 잠금(js/play-locks.js)도 거기서 걸린다.
//   HemiPartyFile.open(정당 id, 묶음) · home() · render() · openFaction(정당 id, 파벌 id) · sort(기준)
/* global parties, coalitions, elecStore, IND_IDEOLOGY_ID, manualSort, i18n, escapeHtmlText, chamberList, chamberDisplayName, inKeyFor, seatKeyFor, livingParties, partyOriginalName,
   partyStatusBadge, ideologyPairHtml, floorLeaderChambers, floorLeaderOf, seatPickAttr, seatPickFirst, chamberTotalSeats, chamberSeatSum, showsFactions, factionHomeHtml, startDragReorder,
   fitDynPhotos, lazyListShown, lazyListDirty, elecRenderList, HemiCalendar, switchSubTab, renderCoalitions */
(function () {
    'use strict';
    const SORTS = ['seats', 'support', 'name', 'order'], STORE = 'hemiPartyList';
    const T = (k, o) => i18n('sim.partyFile.' + k, o), E = (k, o) => escapeHtmlText(T(k, o));
    // 속성 값에 넣는 글자 — 이름에 따옴표가 있어도 칸이 깨지지 않게
    const attr = v => escapeHtmlText(String(v ?? '')).replace(/"/g, '&quot;');
    const arg = v => attr(JSON.stringify(v)); // onclick="f(…)" 안의 값
    const same = (a, b) => a != null && b != null && String(a) === String(b);
    const CHEV = '<svg data-px="chevron-up" class="pf-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { saved = {}; }
    const ui = {
        id: null, q: '', faction: null, listTop: 0,
        sort: SORTS.includes(saved.sort) ? saved.sort : 'seats',
        secs: new Set(Array.isArray(saved.secs) ? saved.secs : ['base', 'seats']), // 펼쳐 둔 묶음 — 다른 정당으로 넘어가도 그대로
        extra: false, gone: false,
    };
    const remember = () => { try { localStorage.setItem(STORE, JSON.stringify({ sort: ui.sort, secs: [...ui.secs] })); } catch (e) { /* 저장 불가 환경 */ } };

    const host = () => document.getElementById('partyInfoList'), bar = () => document.getElementById('partyListBar'), foot = () => document.getElementById('partyListFoot');
    // 진짜 무소속 정당(첫 번째) 하나만 숨긴다 — 실수로 무소속 이념을 단 정당은 보여야 고치거나 지울 수 있다
    const listed = () => { const ind = parties.find(p => p.ideologyId === IND_IDEOLOGY_ID); return parties.filter(p => p !== ind); };
    const gone = p => p.status === 'dissolved';
    const seats = (p, ch) => (p[inKeyFor(ch)] ? p[seatKeyFor(ch)] || 0 : 0);
    const allSeats = p => chamberList().reduce((n, ch) => n + seats(p, ch), 0);
    const support = (p, ch = chamberList()[0]) => (p.status === 'banned' ? 0 : Math.max(0, Number(elecStore[ch]?.[p.id]?.prob) || 0));
    const pct = v => `${Math.round(v * 10) / 10}%`;
    const coalitionOf = p => coalitions.find(c => c.members.includes(p.id)) || null;
    const backerOf = p => coalitions.find(c => c.isRuling && (c.externalSupporters || []).includes(p.id)) || null;
    const extLabel = c => c.externalSupportLabel ?? i18n('sim.auto.23');

    function badges(p) {
        const c = coalitionOf(p), b = backerOf(p);
        const rule = p.isRuling || (c && c.isRuling) ? `<span class="pf-badge gov">${E('gov')}</span>` : b ? `<span class="pf-badge">${escapeHtmlText(extLabel(b))}</span>` : c ? `<span class="pf-badge" title="${attr(c.name)}">${E('coal')}</span>` : '';
        return rule + (p.status === 'banned' ? partyStatusBadge(p) : '');
    }
    function sorted(list) {
        const name = (a, b) => partyOriginalName(a).localeCompare(partyOriginalName(b)), main = chamberList()[0];
        if (ui.sort === 'seats') return list.slice().sort((a, b) => seats(b, main) - seats(a, main) || allSeats(b) - allSeats(a) || support(b) - support(a) || name(a, b));
        if (ui.sort === 'support') return list.slice().sort((a, b) => support(b) - support(a) || allSeats(b) - allSeats(a) || name(a, b));
        return ui.sort === 'name' ? list.slice().sort(name) : list;
    }
    // 화면에 보이는 묶음 — 자리 순서로 볼 때는 끌어서 옮기므로 원외 정당도 섞어 한 줄로 세운다
    function groups() {
        const all = sorted(listed()), live = all.filter(p => !gone(p)), split = ui.sort !== 'order' && live.some(p => allSeats(p) > 0);
        return { main: split ? live.filter(p => allSeats(p) > 0) : live, extra: split ? live.filter(p => !allSeats(p)) : [], gone: all.filter(gone) };
    }

    // ---------------------------------------------------------------
    // 목록
    // ---------------------------------------------------------------
    function rowHtml(p, drag) {
        const nm = partyOriginalName(p);
        return `<div class="pf-row ${gone(p) ? 'pf-gone' : 'drag-card-party'}" data-pf-open="${attr(p.id)}" role="button" tabindex="0">
            ${drag ? `<span class="drag-handle" title="${escapeHtmlText(i18n('sim.party.1'))}">⋮⋮</span>` : ''}
            <i class="pf-dot" style="background:${attr(p.color)}"></i><span class="pf-name" title="${attr(nm)}">${escapeHtmlText(nm)}</span>${badges(p)}
            ${gone(p) ? '' : chamberList().map(ch => `<span class="pf-num">${p[inKeyFor(ch)] ? seats(p, ch) : '–'}</span>`).join('') + `<span class="pf-num">${pct(support(p))}</span>`}
            <span class="pf-go" aria-hidden="true">›</span></div>`;
    }
    function groupHtml(key, list, open) {
        if (!list.length) return '';
        return `<button type="button" class="pf-group ${open ? 'open' : ''}" data-pf-group="${key}" aria-expanded="${open}" ${key === 'gone' ? `title="${escapeHtmlText(i18n('sim.extraParl.dissolvedHint'))}"` : ''}>${CHEV}<span>${key === 'gone'
            ? escapeHtmlText(i18n('sim.extraParl.dissolved', { n: list.length })) : E('extra', { n: list.length })}</span></button>${open ? list.map(p => rowHtml(p)).join('') : ''}`;
    }
    function renderList(box) {
        const g = groups(), q = ui.q.trim().toLowerCase(), chs = chamberList(), drag = ui.sort === 'order' && !q;
        const hit = l => (q ? l.filter(p => `${partyOriginalName(p)} ${(gone(p) && p._abbrBeforeDissolution) || p.abbr || ''}`.toLowerCase().includes(q)) : l);
        const main = hit(g.main), extra = hit(g.extra), old = hit(g.gone);
        box.className = 'pf-list';
        box.innerHTML = (ui.sort === 'order' ? `<div class="pf-order"><span>${escapeHtmlText(i18n(manualSort ? 'sim.fraud.28' : 'sim.fraud.29'))}</span><button type="button" class="pf-btn" onclick="autoSortParties()">${escapeHtmlText(i18n('sim.fraud.30'))}</button><small>${E('orderHint')}</small></div>` : '')
            + (main.length || extra.length || old.length ? '' : `<div class="pf-empty">${E(q ? 'none' : 'empty')}</div>`)
            + (main.length ? `<div class="pf-row pf-head" aria-hidden="true"><span class="pf-name">${E('party')}</span>${chs.map(ch => { const n = chs.length > 1 ? chamberDisplayName(ch) : T('seats'); return `<span class="pf-num" title="${attr(n)}">${escapeHtmlText(n)}</span>`; }).join('')}<span class="pf-num">${E('support')}</span><span class="pf-go"></span></div>` : '')
            + main.map(p => rowHtml(p, drag)).join('') + groupHtml('extra', extra, ui.extra || !!q) + groupHtml('gone', old, ui.gone || !!q);
        if (!drag) return;
        // 끌어서 옮길 때는 화면에 보이는 정당끼리만 자리를 바꾸고, 무소속 · 해산된 정당은 제자리에 둔다
        const order = g.main.slice();
        const commit = () => {
            const moving = new Set(order), slots = parties.map((p, i) => (moving.has(p) ? i : -1)).filter(i => i >= 0);
            if (slots.some((at, i) => parties[at] !== order[i])) { slots.forEach((at, i) => { parties[at] = order[i]; }); manualSort = true; }
            render();
        };
        box.querySelectorAll('.drag-handle').forEach(h => startDragReorder(h, 'partyInfoList', '.drag-card-party', order, commit));
    }

    // ---------------------------------------------------------------
    // 정당 파일
    // ---------------------------------------------------------------
    const field = (label, body, cls) => `<div class="pf-field ${cls || ''}"><span class="pf-label">${label}</span><div class="pf-ctl">${body}</div></div>`;
    const colorPair = (color, text, pick) => `<div class="color-input-group"><input type="text" class="hex-input" value="${attr(color)}" onchange="${text}"><input type="color" value="${attr(color)}" oninput="${pick}"></div>`;
    const photo = (src, onchange, alt, cls) => `<div class="leader-photo-box ${cls || ''}" title="${escapeHtmlText(i18n('sim.contentPresident.1'))}">${src ? `<img src="${attr(src)}" alt="${attr(alt)}">` : '<div class="photo-ph">👤</div>'}<input type="file" accept="image/*" aria-label="${attr(alt)}" onchange="${onchange}"></div>`;
    const small = (label, onclick, cls) => `<button type="button" class="pf-btn ${cls || ''}" onclick="${onclick}">${label}</button>`;
    // 로고 칸 — 바탕: 당색(기본) · 흰색(바탕이 흰 로고용) · 투명. #fefefe는 테마가 인라인 #fff를 바꾸지 않게
    function logoRow(src, color, bg, onchange, title, setBg, remove) {
        const mode = bg === 'white' || bg === 'none' ? bg : 'party';
        const box = `<div class="leader-photo-box pf-logo" title="${escapeHtmlText(title)}">${src ? `<img src="${attr(src)}" alt="${escapeHtmlText(i18n('sim.contentParty.3'))}" style="object-fit:contain;background:${mode === 'white' ? '#fefefe' : mode === 'none' ? 'transparent' : attr(color)};padding:4px;box-sizing:border-box;">`
            : `<div class="pf-logo-ph" style="color:${attr(color)}">⚑</div>`}<input type="file" accept="image/*" aria-label="${escapeHtmlText(title)}" onchange="${onchange}"></div>`;
        return `<div class="pf-person">${box}<div class="pf-person-body">${src
            ? `<div class="system-radio-group logo-bg-toggle" title="${escapeHtmlText(i18n('sim.party.26'))}">${[['party', 28], ['white', 29], ['none', 30]].map(([k, n]) => `<button type="button" class="system-radio-btn ${mode === k ? 'active' : ''}" onclick="${setBg(k)}">${escapeHtmlText(i18n('sim.party.' + n))}</button>`).join('')}</div>${small(escapeHtmlText(i18n('sim.contentAssembly.7')), remove)}`
            : `<span class="pf-dim">${escapeHtmlText(i18n('sim.party.33'))}</span>`}</div></div>`;
    }
    const SECTIONS = {
        base: {
            title: () => T('base'), sum: () => '',
            body(p, idx) {
                const off = gone(p) ? 'disabled' : '', chs = chamberList(), mode = p.hideStatsPhoto ? 'none' : p.showLogoInStats ? 'logo' : 'leader';
                return field(E('name'), `<input type="text" value="${attr(partyOriginalName(p))}" onchange="updateParty(${idx},'name',this.value)" placeholder="${escapeHtmlText(i18n('sim.fraud.33'))}" ${off}>`)
                    + field(E('abbr'), `<input type="text" value="${attr((gone(p) && p._abbrBeforeDissolution) || p.abbr || '')}" onchange="updateParty(${idx},'abbr',this.value)" title="${escapeHtmlText(i18n('sim.fraud.31'))}" ${off}>${colorPair(p.color, `updatePartyColorText(this,${idx})`, `updatePartyColorPicker(this,${idx})`)}`)
                    + field(E('ideology'), ideologyPairHtml(p.ideologyId, v => `updateParty(${idx},'ideologyId',${v})`))
                    + field(E('status'), `<select data-party-status onchange="updatePartyStatus(${idx},this.value)">${[['active', 'sim.fraud.34'], ['banned', 'sim.vote.32'], ['dissolved', 'sim.export.3']].map(([v, k]) => `<option value="${v}" ${(p.status || 'active') === v ? 'selected' : ''}>${escapeHtmlText(i18n(k))}</option>`).join('')}</select>`)
                    + field(escapeHtmlText(i18n('sim.fraud.36')), `<input type="${HemiCalendar.custom ? 'text' : 'date'}" data-hemi-date value="${attr(p.founded)}" placeholder="YYYY-MM-DD" title="${escapeHtmlText(i18n('sim.fraud.35'))}" onchange="updateParty(${idx},'founded',this.value)">`)
                    + (chs.length > 1 ? field(E('chambers'), `<div class="pf-checks">${chs.map(ch => `<label><input type="checkbox" ${p[inKeyFor(ch)] ? 'checked' : ''} onchange="togglePartyParticipation(${idx},'${inKeyFor(ch)}',this.checked)"> ${escapeHtmlText(chamberDisplayName(ch))}</label>`).join('')}</div>`, 'top') : '')
                    + field(escapeHtmlText(i18n('sim.fraud.37')), `<div class="system-radio-group">${[['leader', escapeHtmlText(i18n('sim.fraud.38'))], ['logo', escapeHtmlText(i18n('sim.fraud.39'))], ['none', E('hide')]].map(([k, l]) => `<button type="button" class="system-radio-btn ${mode === k ? 'active' : ''}" onclick="setPartyStatsPhotoMode(${idx},'${k}')">${l}</button>`).join('')}</div>`)
                    + field(E('desc'), `<textarea placeholder="${escapeHtmlText(i18n('sim.fraud.40'))}" onchange="updateParty(${idx},'description',this.value)">${escapeHtmlText(p.description || '')}</textarea>`, 'top')
                    + `<div class="pf-acts">${small(E('dup'), `duplicateParty(${idx})`)}${small(E('del'), `removeParty(${idx})`, 'danger')}</div>`;
            },
        },
        people: {
            title: () => T('people'), sum: p => p.leaderName || T('noLeader'),
            body(p, idx) {
                const multi = chamberList().length > 1;
                const seatPick = (id, pick, paste) => `<div class="pf-pair"><select id="${id}" ${pick}>${seatPickFirst()}</select>${small(escapeHtmlText(i18n('sim.leader.3')), paste)}</div>`;
                const floors = floorLeaderChambers(p).map(ch => {
                    const fl = floorLeaderOf(p, ch), label = multi ? T('floorCh', { ch: chamberDisplayName(ch) }) : T('floor'), id = `floorLeaderSeatSelect_${p.id}_${ch}`;
                    return `<div class="pf-sub">${escapeHtmlText(label)}</div><div class="pf-person">${photo(fl.photo, `uploadFloorLeaderPhoto(this,${arg(p.id)},'${ch}')`, label, 'dyn-photo')}<div class="pf-person-body dyn-ref">
                        <input type="text" value="${attr(fl.name)}" placeholder="${E('nameOf', { v: label })}" onchange="setFloorLeader(${arg(p.id)},'${ch}','name',this.value);simulate();refreshUI();">
                        ${seatPick(id, seatPickAttr(p.id, multi ? ch : ''), `pasteFloorLeaderToSeat(${arg(p.id)},document.getElementById('${id}').value,'${ch}')`)}
                        ${fl.photo ? small(escapeHtmlText(i18n('sim.contentPresident.6')), `removeFloorLeaderPhoto(${arg(p.id)},'${ch}')`) : ''}</div></div>`;
                }).join('');
                return `<div class="pf-sub first">${escapeHtmlText(i18n('sim.contentParty.2'))}</div><div class="pf-person">${photo(p.leaderPhoto, `uploadLeaderPhoto(this,${arg(p.id)})`, i18n('sim.contentParty.2'), 'dyn-photo')}<div class="pf-person-body dyn-ref">
                    <input type="text" value="${attr(p.leaderName)}" placeholder="${escapeHtmlText(i18n('sim.leader.2'))}" onchange="updateLeaderField(${arg(p.id)},'leaderName',this.value)">
                    ${seatPick(`leaderSeatSelect_${p.id}`, seatPickAttr(p.id), `pasteLeaderToSeat(${arg(p.id)},document.getElementById('leaderSeatSelect_${p.id}').value)`)}
                    ${p.leaderPhoto ? small(escapeHtmlText(i18n('sim.contentPresident.6')), `removeLeaderPhoto(${arg(p.id)})`) : ''}</div></div>${floors}
                    <div class="pf-dim">${E('pasteHint')}</div>
                    <div class="pf-sub">${escapeHtmlText(i18n('sim.contentParty.3'))}</div>${logoRow(p.logoPhoto, p.color, p.logoBg, `uploadLogoPhoto(this,${arg(p.id)})`, i18n('sim.party.32'), k => `setLogoBg(${arg(p.id)},null,'${k}')`, `removeLogoPhoto(${arg(p.id)})`)}`;
            },
        },
        seats: {
            title: () => T('seatsSup'), sum: p => `${chamberList().map(ch => T('nSeats', { n: seats(p, ch) })).join(' · ')} · ${pct(support(p))}`,
            body(p, idx) {
                return `<div class="pf-table"><span></span><span>${E('seats')}</span><span>${E('support')}</span>${chamberList().map(ch => {
                    const inn = !!p[inKeyFor(ch)], off = !inn || gone(p) ? 'disabled' : '', free = Math.max(0, chamberTotalSeats(ch) - chamberSeatSum(ch)), nm = escapeHtmlText(chamberDisplayName(ch));
                    return `<span class="pf-label">${nm}<small>${inn ? E('free', { n: free }) : E('notIn')}</small></span>
                        <input type="number" min="0" max="${Math.max(seats(p, ch), chamberTotalSeats(ch) - chamberSeatSum(ch, p.id))}" value="${seats(p, ch)}" aria-label="${nm} ${E('seats')}" onchange="setPartySeats(${idx},'${ch}',this.value)" ${off}>
                        <input type="number" min="0" max="100" step="0.1" value="${Number(elecStore[ch]?.[p.id]?.prob) || 0}" aria-label="${nm} ${E('support')}" onchange="elecSetProb('${ch}',${arg(String(p.id))},parseFloat(this.value)||0);HemiPartyFile.supportChanged()" ${p.status === 'banned' ? 'disabled' : off}>`;
                }).join('')}</div>`;
            },
        },
        coal: {
            title: () => T('coal'),
            sum(p) { const c = coalitionOf(p), b = backerOf(p); return c ? c.name : b ? `${b.name} · ${extLabel(b)}` : p.isRuling ? T('coalSolo') : T('coalNone'); },
            body(p) {
                const c = coalitionOf(p), b = backerOf(p), now = c ? 'm:' + c.id : b ? 'e:' + b.id : p.isRuling ? 'solo' : '';
                const o = (v, l) => `<option value="${attr(v)}" ${v === now ? 'selected' : ''}>${escapeHtmlText(l)}</option>`;
                return `<select data-party-coalition aria-label="${E('coal')}" onchange="setPartyCoalition(${arg(p.id)},this.value)" ${gone(p) ? 'disabled' : ''}>${o('', T('coalNone'))}${o('solo', T('coalSolo'))}${coalitions.map(x => o('m:' + x.id, T(x.isRuling ? 'coalRuling' : 'coalJoin', { name: x.name }))).join('')}${coalitions.filter(x => x.isRuling).map(x => o('e:' + x.id, `${x.name} · ${extLabel(x)}`)).join('')}</select>
                    <div class="pf-acts">${small(E('coalOpen'), "switchSubTab('setup','coalition')")}</div>`;
            },
        },
        factions: {
            title: () => T('factions'),
            sum(p) {
                const l = p.factions || []; if (!l.length) return T('facNone');
                const n = f => chamberList().reduce((a, ch) => a + (f[seatKeyFor(ch)] || 0), 0), top = l.reduce((a, b) => (n(b) > n(a) ? b : a));
                return n(top) ? T('facTop', { n: l.length, name: top.name, seats: n(top) }) : T('facN', { n: l.length });
            },
            body(p, idx) {
                const l = p.factions = p.factions || [], id = arg(p.id), chs = chamberList().filter(ch => p[inKeyFor(ch)]), off = gone(p) ? 'disabled' : '';
                const two = (label, hint, cls, a, b) => field(label, `<div class="${cls}"><div class="system-radio-group">${[a, b].map(([on, l2, fn]) => `<button type="button" class="system-radio-btn ${on ? 'active' : ''}" onclick="${fn}">${escapeHtmlText(l2)}</button>`).join('')}</div><div class="pf-dim">${escapeHtmlText(hint)}</div></div>`, 'top');
                const split = p.factionElection === 'split', by = showsFactions(p);
                return (l.length ? two(escapeHtmlText(i18n('sim.faction.20')), i18n(by ? 'sim.faction.23' : 'sim.faction.24'), 'faction-view-mode', [by, i18n('sim.faction.21'), `setPartyFactionView(${id},'faction')`], [!by, i18n('sim.faction.22'), `setPartyFactionView(${id},'party')`])
                    + two(escapeHtmlText(i18n('sim.faction.15')), i18n(split ? 'sim.faction.18' : 'sim.faction.19'), 'faction-elec-mode', [split, i18n('sim.faction.16'), `setPartyFactionElection(${id},'split')`], [!split, i18n('sim.faction.17'), `setPartyFactionElection(${id},'merge')`]) : '')
                    + `<div id="factionList_${String(p.id).replace(/[^\w-]/g, '_')}" class="pf-facs">${l.map(f => factionHtml(p, f, idx, chs, off)).join('')}</div>`
                    + (l.length ? chs.map(ch => { const k = seatKeyFor(ch), sum = l.reduce((a, f) => a + (f[k] || 0), 0), ok = sum === (p[k] || 0);
                        return `<div class="pf-sum">${chs.length > 1 ? `<span>${escapeHtmlText(chamberDisplayName(ch))}</span>` : ''}<span data-faction-sum data-party-id="${attr(p.id)}" data-seat-key="${k}" style="color:${ok ? '#00cc66' : '#cc3333'}">${escapeHtmlText(i18n('sim.faction.2', { sum, key: p[k] || 0, ok: ok ? '✓' : '✗' }))}</span></div>`; }).join('') : '')
                    + `<div class="pf-acts">${small(escapeHtmlText(i18n('sim.faction.14')), `addFaction(${id})`)}</div>`;
            },
        },
        politics: {
            title: () => T('politics'),
            sum(p) { const P = window.HemiPartyPolitics; return P && !gone(p) ? T('members', { n: Math.round(Number(P.rec(p).members) || 0).toLocaleString() }) : ''; },
            body: p => `<div class="pf-dim">${E('polHint')}</div><div class="pf-acts">${small(E('polOpen'), `HemiPartyPolitics.show(${arg(p.id)})`)}</div>`,
            when: p => !!window.HemiPartyPolitics && !gone(p) && p.ideologyId !== IND_IDEOLOGY_ID,
        },
    };
    // 파벌 — 한 줄로 접혀 있다가 누르면 그 파벌만 펼친다 (당수 · 로고 · 의석까지 한곳에서)
    function factionHtml(p, f, idx, chs, off) {
        const open = ui.faction === f.id, id = arg(p.id), fid = attr(f.id), color = f.usePartyColor ? p.color : f.color;
        const set = (k, v) => `updateFaction(${id},'${fid}','${k}',${v})`;
        return `<div class="pf-fac drag-card-faction ${open ? 'open' : ''}">
            <div class="pf-fac-head"><span class="drag-handle faction-drag-handle" title="${escapeHtmlText(i18n('sim.party.1'))}">⋮⋮</span><button type="button" data-pf-faction="${fid}" aria-expanded="${open}"><i class="pf-dot" style="background:${attr(color)}"></i><span class="pf-name">${escapeHtmlText(f.name)}</span>${chs.map(ch => `<span class="pf-num" title="${attr(chamberDisplayName(ch))}">${f[seatKeyFor(ch)] || 0}</span>`).join('')}${CHEV}</button></div>
            ${open ? `<div class="pf-fac-body">
                ${field(E('name'), `<input type="text" value="${attr(f.name)}" placeholder="${escapeHtmlText(i18n('sim.faction.10'))}" onchange="${set('name', 'this.value')}">`)}
                ${field(E('abbr'), `<input type="text" value="${attr(f.abbr)}" title="${escapeHtmlText(i18n('sim.faction.8'))}" onchange="${set('abbr', 'this.value.trim()')}">${f.usePartyColor ? '' : colorPair(f.color, `updateFactionColorText(this,${id},'${fid}')`, `updateFactionColorPicker(this,${id},'${fid}')`)}`)}
                ${field('', `<label class="pf-check"><input type="checkbox" ${f.usePartyColor ? 'checked' : ''} onchange="${set('usePartyColor', 'this.checked')}"> ${escapeHtmlText(i18n('sim.faction.11'))}</label>`)}
                ${field(E('ideology'), ideologyPairHtml(f.ideologyId, v => set('ideologyId', v), { excludeInd: false }))}
                ${chs.map(ch => field(chs.length > 1 ? escapeHtmlText(chamberDisplayName(ch)) : E('seats'), `<input type="number" min="0" value="${f[seatKeyFor(ch)] || 0}" aria-label="${escapeHtmlText(chamberDisplayName(ch))} ${E('seats')}" onchange="updateFactionById(${id},'${fid}','${seatKeyFor(ch)}',parseInt(this.value)||0);HemiPartyFile.render()" ${off}>`)).join('')}
                ${factionHomeHtml(p, f)}
                <div class="pf-sub">${escapeHtmlText(i18n('sim.contentParty.2'))}</div><div class="pf-person">${photo(f.leaderPhoto, `uploadFactionPhoto(this,${idx},'${fid}','leaderPhoto')`, i18n('sim.contentParty.2'), 'dyn-photo')}<div class="pf-person-body dyn-ref"><input type="text" value="${attr(f.leaderName)}" placeholder="${escapeHtmlText(i18n('sim.leader.1'))}" onchange="${set('leaderName', 'this.value')}">${f.leaderPhoto ? small(escapeHtmlText(i18n('sim.contentPresident.6')), set('leaderPhoto', "''")) : ''}</div></div>
                <div class="pf-sub">${escapeHtmlText(i18n('sim.contentParty.3'))}</div>${logoRow(f.logoPhoto, color, f.logoBg, `uploadFactionPhoto(this,${idx},'${fid}','logoPhoto')`, i18n('sim.party.31'), k => `setLogoBg(${id},'${fid}','${k}')`, `removeFactionLogo(${idx},'${fid}')`)}
                <div class="pf-acts">${small(escapeHtmlText(i18n('sim.faction.9')), `duplicateFaction(${id},'${fid}')`)}${small(escapeHtmlText(i18n('sim.faction.12')), `splitFaction(${id},'${fid}')`)}${small(E('facDel'), `removeFaction(${id},'${fid}')`, 'danger')}</div></div>` : ''}</div>`;
    }
    const neighbors = p => { const g = groups(); return gone(p) ? g.gone : [...g.main, ...g.extra]; };
    function renderFile(box, p) {
        const idx = parties.indexOf(p), near = neighbors(p), at = near.indexOf(p), nm = partyOriginalName(p);
        box.className = 'pf-file'; box.dataset.partyId = p.id;
        box.innerHTML = `<div class="pf-file-head"><button type="button" class="pf-back" data-pf-home>‹ ${E('back')}</button><i class="pf-dot big" style="background:${attr(p.color)}"></i><b class="pf-title" title="${attr(nm)}">${escapeHtmlText(nm)}</b>${badges(p)}${gone(p) ? partyStatusBadge(p) : ''}
            <span class="pf-nav"><button type="button" data-pf-step="-1" aria-label="${E('prev')}" title="${E('prev')}" ${at > 0 ? '' : 'disabled'}>‹</button><span>${at + 1} / ${near.length}</span><button type="button" data-pf-step="1" aria-label="${E('next')}" title="${E('next')}" ${at < near.length - 1 ? '' : 'disabled'}>›</button></span></div>`
            + Object.entries(SECTIONS).filter(([, s]) => !s.when || s.when(p)).map(([k, s]) => {
                const open = ui.secs.has(k);
                return `<section class="pf-sec ${open ? 'open' : ''}" data-pf-sec="${k}"><button type="button" class="pf-sec-head" aria-expanded="${open}">${CHEV}<span>${escapeHtmlText(s.title())}</span><em>${escapeHtmlText(s.sum(p))}</em></button>${open ? `<div class="pf-sec-body">${s.body(p, idx)}</div>` : ''}</section>`;
            }).join('');
        // 파벌 순서도 정당처럼 끌어서
        box.querySelectorAll('.faction-drag-handle').forEach(h => startDragReorder(h, h.closest('.pf-facs').id, '.drag-card-faction', p.factions, render));
        fitDynPhotos(box);
    }

    // ---------------------------------------------------------------
    // 그리기 · 이동
    // ---------------------------------------------------------------
    const current = () => (ui.id == null ? null : listed().find(p => same(p.id, ui.id)) || null);
    // 값을 바꾸면 화면을 다시 그리므로 — 쓰던 칸(Tab으로 넘어가던 중이면 그다음 칸)에 커서를 되돌린다
    let tabbing = 0, tabFrom = -1;
    const stops = box => [...box.querySelectorAll('input, select, textarea, button, [tabindex="0"]')].filter(x => !x.disabled);
    function render() {
        const box = host(), el = document.activeElement, at = !box ? -1 : tabbing ? tabFrom : box.contains(el) ? stops(box).indexOf(el) : -1, was = box && box.dataset.partyId;
        draw(box);
        if (at < 0 || !was || box.dataset.partyId !== was) return;
        const step = tabbing, put = () => { if (box.contains(document.activeElement)) return; const list = stops(box), to = list[Math.min(list.length - 1, Math.max(0, at + step))]; if (to) to.focus({ preventScroll: !step }); };
        if (step) setTimeout(put, 0); else put(); // Tab은 브라우저가 커서를 옮기는 도중이라 끝난 뒤에
    }
    function draw(box) {
        if (!box) return;
        const p = current(); if (!p) ui.id = null; // 지웠거나 다른 세이브
        const c = cards();
        document.getElementById('partyAddCard').hidden = !c; document.getElementById('partyUiPick').hidden = tutoring();
        document.querySelectorAll('#partyUiPick button').forEach(b => { const on = (b.dataset.partyUi === 'cards') === c; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
        if (bar()) { bar().hidden = c || !!p; bar().querySelector('#partySort').value = ui.sort; }
        if (foot()) foot().hidden = c ? view !== 'info' : !!p;
        if (!lazyListShown('contentParty')) { lazyListDirty.add('partyInfoList'); return; } // 안 보이는 동안은 적어만 두고 열 때 그린다
        delete box.dataset.partyId;
        if (cards()) { HemiPartyCards.draw(box, view); box.dataset.partyId = 'cards-' + view; return; }
        if (p) renderFile(box, p); else renderList(box);
    }
    function scroller() { let e = host(); while (e && e !== document.body && !/(auto|scroll)/.test(getComputedStyle(e).overflowY)) e = e.parentElement; return e || document.scrollingElement; }
    // 기존 카드 — 정보 · 당수 · 로고 중 하나. 튜토리얼은 늘 카드로 진행한다
    let view = 'info';
    const tutoring = () => !!(window.HemiTutorial && window.HemiTutorial.active);
    const cards = () => partyUi !== 'file' || tutoring();
    const VIEWS = { info: 'sim.contentParty.1', leader: 'sim.contentParty.2', logo: 'sim.contentParty.3' };
    const goView = v => { view = VIEWS[v] ? v : 'info'; render(); };
    // 사이드바에서 고르면 곧이어 탭을 여는 쪽(refreshUI)이 그린다 — 여기서는 적어만 두어 두 번 그리지 않는다. 그리지 않았으면 잠시 뒤에
    const pickView = v => { view = VIEWS[v] ? v : 'info'; lazyListDirty.add('partyInfoList'); setTimeout(flushLazyLists, 0); };
    (window.HemiSideViews = window.HemiSideViews || {}).subTabParty = { list: () => (cards() ? Object.entries(VIEWS).map(([id, k]) => ({ id, label: i18n(k) })) : []), now: () => view, go: pickView };
    function openCard(id, sec) {
        const p = id == null ? null : listed().find(x => same(x.id, id));
        if (p) HemiPartyCards.reveal(p);
        goView(sec === 'people' ? 'leader' : sec); window.HemiSideNav?.sync();
        if (p) host().querySelector(`[data-party-card="${CSS.escape(String(p.id))}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    function open(id, sec) {
        if (cards()) { openCard(id, sec); return; }
        if (sec === 'logo') sec = 'people';
        const live = groups(), p = id == null ? [...live.main, ...live.extra][0] : listed().find(x => same(x.id, id));
        if (!p) return;
        const sc = scroller(); if (ui.id == null) ui.listTop = sc.scrollTop;
        if (!same(ui.id, p.id)) ui.faction = null;
        ui.id = p.id; if (sec && !ui.secs.has(sec)) { ui.secs.add(sec); remember(); }
        render(); sc.scrollTop = 0;
        if (sec) host().querySelector(`[data-pf-sec="${sec}"]`)?.scrollIntoView({ block: 'nearest' });
    }
    function home() {
        if (cards()) { goView('info'); window.HemiSideNav?.sync(); return; }
        const was = ui.id; ui.id = null; ui.faction = null; render();
        if (was == null) return;
        scroller().scrollTop = ui.listTop;
        host().querySelector(`[data-pf-open="${CSS.escape(String(was))}"]`)?.focus({ preventScroll: true });
    }
    function onClick(e) {
        const t = e.target; if (!t.closest || t.closest('.drag-handle')) return;
        const go = s => t.closest(s);
        if (go('[data-pf-open]')) { open(go('[data-pf-open]').dataset.pfOpen); return; }
        if (go('[data-pf-home]')) { home(); return; }
        if (go('[data-pf-group]')) { const k = go('[data-pf-group]').dataset.pfGroup; ui[k] = !ui[k]; render(); return; }
        const step = go('[data-pf-step]');
        if (step) { const p = current(), l = neighbors(p), to = l[l.indexOf(p) + Number(step.dataset.pfStep)]; if (to) { const top = scroller().scrollTop; open(to.id); scroller().scrollTop = top; host().querySelector(`[data-pf-step="${step.dataset.pfStep}"]:not(:disabled)`)?.focus({ preventScroll: true }); } return; }
        const fac = go('[data-pf-faction]');
        if (fac) { const id = fac.dataset.pfFaction; ui.faction = ui.faction === id ? null : id; render(); host().querySelector(`[data-pf-faction="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); return; }
        const head = go('.pf-sec-head');
        if (head) { const k = head.parentElement.dataset.pfSec; if (ui.secs.has(k)) ui.secs.delete(k); else ui.secs.add(k); remember(); render(); host().querySelector(`[data-pf-sec="${k}"] .pf-sec-head`)?.focus({ preventScroll: true }); }
    }
    const box = host();
    if (!box) return;
    box.addEventListener('click', onClick);
    box.addEventListener('keydown', e => { if (e.key === 'Tab') { tabbing = e.shiftKey ? -1 : 1; tabFrom = stops(box).indexOf(e.target); setTimeout(() => { tabbing = 0; }, 0); return; } if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-pf-open]')) { e.preventDefault(); open(e.target.dataset.pfOpen); } });
    bar().querySelector('#partySearch').addEventListener('input', e => { ui.q = e.target.value; render(); });
    bar().querySelector('#partySort').addEventListener('change', e => { ui.sort = e.target.value; remember(); render(); });

    document.addEventListener('hemi-tutorial', () => { view = 'info'; render(); });
    window.HemiPartyFile = {
        render, open, home,
        sort(k) { if (SORTS.includes(k)) { ui.sort = k; remember(); render(); } },
        // 사이드바에서 정당을 누름 — 목록과 파일이면 목록으로 (카드는 보던 화면 그대로)
        tab() { if (!cards()) home(); },
        openFaction(pid, fid) { if (cards()) { render(); return; } ui.secs.add('factions'); remember(); ui.faction = fid; if (!same(ui.id, pid)) { ui.id = pid; } render(); },
        supportChanged() { try { elecRenderList(); } catch (e) { /* 지지율 화면 준비 전 */ } render(); },
        get now() { return { id: ui.id, sort: ui.sort, faction: ui.faction, sections: [...ui.secs] }; },
    };
    render();
})();
