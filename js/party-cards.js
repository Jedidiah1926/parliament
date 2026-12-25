// ===== 의회 › 정당 — 기존 카드 =====
// 정당마다 카드 한 장(정보), 당수 · 원내대표(당수), 로고(로고)를 모두 펼쳐 보이는 화면. 세이브의 partyUi가 'cards'일 때 쓴다 (기본값).
// 'file'이면 한 줄 목록과 정당 파일(js/party-file.js, 베타)이 대신한다. 어느 쪽을 그릴지는 party-file.js가 정하고,
// 정보 · 당수 · 로고는 사이드바의 하위 폴더로 고른다 (window.HemiSideViews.subTabParty).
(function () {
    'use strict';
    const attr = v => escapeHtmlText(String(v ?? '')).replace(/"/g, '&quot;');
    let dissolvedPartiesCollapsed = true; // 목록 맨 아래 "해산된 정당" 묶음
    const partyCardCollapsed = p => p._collapsed ?? (p.status === 'dissolved'); // 해산된 정당은 한 줄로 접혀 있는 게 기본
    function togglePartyCollapse(pid) {
        const p = parties.find(x => x.id === pid);
        if (!p) return;
        p._collapsed = !partyCardCollapsed(p);
        renderPartyInfoList();
    }

    function renderInfo(container) {
        container.innerHTML = '';
        const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
        const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');
        const isBi  = hasSenateChamber();
        const isTri = hasThirdChamber();
        const tName = document.getElementById('thirdNameInput')?.value || i18n('sim.contentSettings.7');
        const sortBar = document.createElement('div');
        sortBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding:5px 8px;background:#0a0c10;border:1px solid #222;font-size:0.8rem;';
        sortBar.innerHTML = `
            <span style="color:${manualSort?'var(--tno-gold)':'#555'};">${manualSort?escapeHtmlText(i18n('sim.fraud.28')):escapeHtmlText(i18n('sim.fraud.29'))}</span>
            <button onclick="autoSortParties()" style="background:transparent;border:1px solid ${manualSort?'var(--tno-gold)':'#333'};color:${manualSort?'var(--tno-gold)':'#444'};font-family:'NeoDunggeunmo','VT323',monospace;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.fraud.30'))}</button>
        `;
        container.appendChild(sortBar);
        // 무소속 이념 슬롯은 원래 시스템이 자동 관리하는 가상 정당(getIndependentParty()) 하나만 있어야 하는데,
        // 예전엔 이 목록의 이념 선택 드롭다운에 "무소속"이 실수로 노출되어 일반 정당에 잘못 지정될 수 있었음 —
        // 그렇게 잘못 지정된 정당은 무소속으로 취급돼 이 목록에서 통째로 숨겨져 삭제할 방법이 없었으므로,
        // 진짜 시스템 관리 무소속 정당(첫 번째로 찾은 것) 하나만 숨기고 나머지는 정상 노출해 삭제/재지정이 가능하게 함
        const canonicalIndParty = parties.find(x => x.ideologyId === IND_IDEOLOGY_ID);
        const dissolvedCount = parties.filter(p => p !== canonicalIndParty && p.status === 'dissolved').length;
        const dissolvedBox = document.createElement('div'); // 해산된 정당은 목록 맨 아래에 접어서 모아 둔다
        dissolvedBox.id = 'dissolvedPartyList';
        // 끌어서 옮길 때는 화면에 보이는 정당끼리만 자리를 바꾸고, 무소속 · 해산된 정당은 제자리에 둔다
        const order = parties.filter(p => p !== canonicalIndParty && p.status !== 'dissolved');
        const commitOrder = () => {
            const moving = new Set(order);
            const slots = parties.map((p, i) => moving.has(p) ? i : -1).filter(i => i >= 0);
            if(slots.some((at, i) => parties[at] !== order[i])) { slots.forEach((at, i) => { parties[at] = order[i]; }); manualSort = true; }
            renderPartyInfoList();
        };
        parties.forEach((p, idx) => {
            if(p === canonicalIndParty) return; // 무소속은 정당>무소속 탭에서 별도 관리
            const gone = p.status === 'dissolved';
            if(gone && dissolvedPartiesCollapsed) return;
            const div = document.createElement('div');
            div.className = `card-item ${gone ? 'party-dissolved' : 'drag-card-party'} ${p.isRuling?'is-ruling':''}`;
            div.style.borderLeftColor = p.color;
            div.dataset.partyCard = p.id;
            const collapsed = partyCardCollapsed(p);
            const bodyId = `partyBody_${p.id}`;
            const statusSelect = style => `<select data-party-status onchange="updatePartyStatus(${idx},this.value)" style="${style}">
                        <option value="active" ${(!p.status||p.status==='active')?'selected':''}>${escapeHtmlText(i18n('sim.fraud.34'))}</option>
                        <option value="banned" ${p.status==='banned'?'selected':''}>${escapeHtmlText(i18n('sim.vote.32'))}</option>
                        <option value="dissolved" ${gone?'selected':''}>${escapeHtmlText(i18n('sim.export.3'))}</option>
                    </select>`;
            if(gone && collapsed) {
                div.innerHTML = `
                <div style="display:flex;gap:6px;align-items:center;">
                    <span onclick="togglePartyCollapse(${p.id})" style="flex:1;min-width:0;display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none;">
                        <span style="color:#888;font-size:0.85rem;flex-shrink:0;">▶</span>
                        <span style="width:9px;height:9px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                        <span class="party-dissolved-name" style="min-width:0;color:#999;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(partyOriginalName(p))}</span>
                    </span>
                    ${statusSelect('flex-shrink:0;width:auto;font-size:0.8rem;')}
                    <button data-ic class="remove-btn" onclick="removeParty(${idx})">✕</button>
                </div>`;
                dissolvedBox.appendChild(div);
                return;
            }
            div.innerHTML = `
                <!-- 행1: 드래그핸들 + 접기토글 + 색상 + 약칭 + X (항상 보임) -->
                <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
                    ${gone ? '' : '<span class="drag-handle">⋮⋮</span>'}
                    <span onclick="togglePartyCollapse(${p.id})" style="cursor:pointer;color:#888;font-size:0.85rem;user-select:none;flex-shrink:0;">${collapsed?'▶':'▼'}</span>
                    <div class="color-input-group" style="flex-shrink:0;">
                        <input type="text" class="hex-input" value="${p.color}" onchange="updatePartyColorText(this,${idx})">
                        <input type="color" value="${p.color}" oninput="updatePartyColorPicker(this,${idx})">
                    </div>
                    <input type="text" value="${attr((gone && p._abbrBeforeDissolution) || p.abbr)}" onchange="updateParty(${idx},'abbr',this.value)" placeholder="${escapeHtmlText(i18n('sim.main.23'))}" title="${escapeHtmlText(i18n('sim.fraud.31'))}"
                        ${p.status==='dissolved'?'disabled':''}
                        style="flex:1;min-width:0;font-size:0.85rem;text-align:center;color:${p.status==='dissolved'?'var(--tno-alert)':'#aaa'};${p.status==='dissolved'?'opacity:0.5;cursor:not-allowed;':''}">
                    <button data-ic class="dup-btn" title="${escapeHtmlText(i18n('sim.fraud.32'))}" onclick="duplicateParty(${idx})">⧉</button>
                    <button data-ic class="remove-btn" onclick="removeParty(${idx})">✕</button>
                </div>
                <!-- 행2: 당명 (항상 보임) -->
                <div style="margin-bottom:6px;display:flex;align-items:center;gap:6px;">
                    <input type="text" value="${attr(partyOriginalName(p))}" onchange="updateParty(${idx},'name',this.value)" placeholder="${escapeHtmlText(i18n('sim.fraud.33'))}"
                        ${p.status==='dissolved'?'disabled':''}
                        style="flex:1;min-width:0;font-size:1rem;box-sizing:border-box;${p.status==='dissolved'?'opacity:0.5;cursor:not-allowed;':''}">
                    ${partyStatusBadge(p)}
                </div>
                <!-- 행3: 이념 (항상 보임) -->
                <div style="margin-bottom:6px;">
                    ${ideologyPairHtml(p.ideologyId, v => `updateParty(${idx},'ideologyId',${v})`)}
                </div>
                <!-- 행3.5: 정당 상태 (항상 보임) -->
                <div style="margin-bottom:6px;">
                    ${statusSelect('width:100%;')}
                </div>
                <!-- 이 아래부터 접기 대상 -->
                <div id="${bodyId}" style="display:${collapsed?'none':'block'};">
                <!-- 창당일 — 의회 › 세력 변화의 당 변화(계보도)가 이 날짜에서 시작 (js/history.js) -->
                <label style="display:flex;align-items:center;gap:6px;margin-bottom:6px;color:#888;font-size:0.8rem;" title="${escapeHtmlText(i18n('sim.fraud.35'))}">
                    <span style="flex-shrink:0;">${escapeHtmlText(i18n('sim.fraud.36'))}</span>
                    <input type="${HemiCalendar.custom ? 'text' : 'date'}" data-hemi-date value="${p.founded||''}" placeholder="YYYY-MM-DD" onchange="updateParty(${idx},'founded',this.value)" style="flex:1;min-width:0;font-size:0.85rem;">
                </label>
                <!-- 소속 의원실 (세로 리스트, 이름이 길어도 안 깨짐) — 단원제면 선택할 게 없으므로 전체 숨김 -->
                ${isBi?`<div style="display:flex;flex-direction:column;gap:4px;margin-bottom:6px;">
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:#aaa;font-size:0.85rem;padding:4px 6px;background:#0a0c10;border:1px solid #222;">
                        <input type="checkbox" ${p.inHouse?'checked':''} onchange="togglePartyParticipation(${idx},'inHouse',this.checked);syncPartyChamberAll(${idx})"> ${hName}
                    </label>
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:#aaa;font-size:0.85rem;padding:4px 6px;background:#0a0c10;border:1px solid #222;">
                        <input type="checkbox" ${p.inSenate?'checked':''} onchange="togglePartyParticipation(${idx},'inSenate',this.checked);syncPartyChamberAll(${idx})"> ${sName}
                    </label>
                    ${isTri?`<label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:#aaa;font-size:0.85rem;padding:4px 6px;background:#0a0c10;border:1px solid #222;">
                        <input type="checkbox" ${p.inThird?'checked':''} onchange="togglePartyParticipation(${idx},'inThird',this.checked);syncPartyChamberAll(${idx})"> ${tName}
                    </label>`:''}
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:var(--tno-neon);font-size:0.85rem;padding:4px 6px;background:color-mix(in srgb, var(--tno-neon) 10%, transparent);border:1px solid var(--tno-neon-dim);">
                        <input type="checkbox" id="partyChamberAll_${idx}" onchange="setAllPartyChambers(${idx},this.checked)"> ${escapeHtmlText(i18n('sim.contentVote.21'))}
                    </label>
                </div>`:''}
                <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;padding:5px 8px;background:#0a0c10;border:1px solid #222;">
                    <span style="color:#555;font-size:0.8rem;white-space:nowrap;">${escapeHtmlText(i18n('sim.fraud.37'))}</span>
                    <div class="system-radio-group" style="margin-bottom:0;flex:1;">
                        <button type="button" class="system-radio-btn ${(!p.hideStatsPhoto && !p.showLogoInStats)?'active':''}"
                            onclick="setPartyStatsPhotoMode(${idx},'leader')" style="padding:4px 6px;font-size:0.8rem;">${escapeHtmlText(i18n('sim.fraud.38'))}</button>
                        <button type="button" class="system-radio-btn ${(!p.hideStatsPhoto && p.showLogoInStats)?'active':''}"
                            onclick="setPartyStatsPhotoMode(${idx},'logo')" style="padding:4px 6px;font-size:0.8rem;">${escapeHtmlText(i18n('sim.fraud.39'))}</button>
                        <button data-ic type="button" class="system-radio-btn ${p.hideStatsPhoto?'active':''}"
                            onclick="setPartyStatsPhotoMode(${idx},'none')" style="padding:4px 6px;font-size:0.8rem;flex:0.5;">✕</button>
                    </div>
                </div>
                <textarea placeholder="${escapeHtmlText(i18n('sim.fraud.40'))}"
                    style="width:100%;box-sizing:border-box;background:#000;border:1px solid #2a2a2a;color:#bbb;font-family:'NeoDunggeunmo','VT323',monospace;font-size:0.85rem;padding:6px;resize:vertical;min-height:60px;outline:none;line-height:1.5;"
                    onchange="updateParty(${idx},'description',this.value)">${escapeHtmlText(p.description || '')}</textarea>
                ${renderFactionSection(p, idx)}
                </div>
            `;
            (gone ? dissolvedBox : container).appendChild(div);
            if(!gone) startDragReorder(div.querySelector('.drag-handle'), 'partyInfoList', '.drag-card-party', order, commitOrder);
            // 파벌 순서도 정당처럼 끌어서
            div.querySelectorAll('.faction-drag-handle').forEach(h => startDragReorder(h, `factionList_${factionListKey(p.id)}`, '.drag-card-faction', p.factions, () => { renderPartyInfoList(); }));
        });
        if(dissolvedCount) {
            const head = document.createElement('div');
            head.id = 'dissolvedPartyToggle';
            head.title = i18n('sim.extraParl.dissolvedHint');
            head.style.cssText = 'display:flex;align-items:center;gap:8px;margin:12px 0 8px;cursor:pointer;user-select:none;';
            head.innerHTML = `<div style="flex:1;height:1px;background:#333;"></div>
                <span style="color:#888;font-size:0.8rem;white-space:nowrap;">${dissolvedPartiesCollapsed?'▶':'▼'} ${escapeHtmlText(i18n('sim.extraParl.dissolved', { n: dissolvedCount }))}</span>
                <div style="flex:1;height:1px;background:#333;"></div>`;
            head.onclick = () => { dissolvedPartiesCollapsed = !dissolvedPartiesCollapsed; renderPartyInfoList(); };
            container.appendChild(head);
            container.appendChild(dissolvedBox);
        }
        // 전체 체크박스 초기 동기화
        parties.forEach((p, idx) => syncPartyChamberAll(idx));
    }

    // 정당별 소속 의원실 "전체" 체크박스 동기화
    function syncPartyChamberAll(idx) {
        const p = parties[idx];
        if(!p) return;
        const chambers = chamberList();
        const allBox = document.getElementById('partyChamberAll_'+idx);
        if(!allBox) return;
        const inKeys = { house:'inHouse', senate:'inSenate', third:'inThird' };
        allBox.checked = chambers.every(c => p[inKeys[c]]);
    }

    const factionListKey = pid => String(pid).replace(/[^\w-]/g, '_');
    function renderFactionSection(p, partyIdx, chamberType) {
        // chamberType: 'house' | 'senate' | undefined(정당탭=둘다)
        if(!p.factions) p.factions = [];
        const isBi = hasSenateChamber();
        const hName = document.getElementById('houseNameInput')?.value || i18n('sim.contentSettings.5');
        const sName = document.getElementById('senateNameInput')?.value || i18n('sim.contentSettings.6');

        // 합계 검증 — chamberType 있으면 해당 의원실만
        const showH = !chamberType || chamberType === 'house';
        const showS = isBi && (!chamberType || chamberType === 'senate');
        const sumH = p.factions.reduce((s,f)=>s+(f.seatsHouse||0),0);
        const sumS = p.factions.reduce((s,f)=>s+(f.seatsSenate||0),0);
        const okH = sumH === p.seatsHouse, okS = sumS === p.seatsSenate;
        const hasF = p.factions.length > 0;
        const sumHtml = ''; // 합계 검증은 의회 탭에서만 표시

        // 파벌 카드 — 정당 카드와 같은 모양: 드래그 핸들(순서) · 색 · 약칭 · 복제 · X / 이름 / 이념 / 지역 기반 / 정당 색 · 신당 분리
        const pidArg = JSON.stringify(p.id).replace(/"/g, '&quot;');
        const factionCards = p.factions.map((f,fi)=>`
            <div class="faction-card drag-card-faction" style="border-left-color:${f.usePartyColor?p.color:f.color};">
                <!-- 행1: 드래그 핸들 + 색상 + 약칭 + 복제 + X -->
                <div style="display:flex;gap:6px;align-items:center;margin-bottom:5px;">
                    <span class="drag-handle faction-drag-handle" title="${escapeHtmlText(i18n('sim.party.1'))}">⋮⋮</span>
                    ${f.usePartyColor
                        ? `<div style="width:28px;height:20px;background:${p.color};border:1px solid #444;flex-shrink:0;" title="${escapeHtmlText(i18n('sim.faction.7'))}"></div>`
                        : `<div class="color-input-group" style="flex-shrink:0;">
                            <input type="text" class="hex-input" value="${f.color}" onchange="updateFactionColorText(this,${pidArg},'${f.id}')">
                            <input type="color" value="${f.color}" oninput="updateFactionColorPicker(this,${pidArg},'${f.id}')">
                           </div>`}
                    <input type="text" value="${escapeHtmlText(f.abbr||'')}" placeholder="${escapeHtmlText(i18n('sim.main.23'))}" title="${escapeHtmlText(i18n('sim.faction.8'))}"
                        style="flex:1;min-width:0;font-size:0.85rem;text-align:center;color:#aaa;"
                        onchange="updateFaction(${pidArg},'${f.id}','abbr',this.value.trim())">
                    <button data-ic class="dup-btn" title="${escapeHtmlText(i18n('sim.faction.9'))}" onclick="duplicateFaction(${pidArg},'${f.id}')">⧉</button>
                    <button data-ic class="remove-btn" onclick="removeFaction(${pidArg},'${f.id}')">✕</button>
                </div>
                <!-- 행2: 파벌명 -->
                <input type="text" value="${escapeHtmlText(f.name)}" placeholder="${escapeHtmlText(i18n('sim.faction.10'))}" style="width:100%;box-sizing:border-box;font-size:0.95rem;margin-bottom:5px;"
                    onchange="updateFaction(${pidArg},'${f.id}','name',this.value)">
                <!-- 행3: 이념 (의석은 의회 탭에서) -->
                <div style="margin-bottom:5px;">
                    ${ideologyPairHtml(f.ideologyId, v => `updateFaction(${pidArg},'${f.id}','ideologyId',${v})`, { excludeInd: false, selStyle: 'font-size:0.8rem;' })}
                </div>
                ${factionHomeHtml(p, f)}
                <!-- 행4: 색상 옵션 + 신당 분리 -->
                <div style="display:flex;gap:5px;">
                    <label style="flex:1;display:flex;align-items:center;gap:5px;cursor:pointer;padding:3px 6px;background:#0a0c10;border:1px solid #222;font-size:0.78rem;color:#888;">
                        <input type="checkbox" ${f.usePartyColor?'checked':''}
                            onchange="updateFaction(${pidArg},'${f.id}','usePartyColor',this.checked)"> ${escapeHtmlText(i18n('sim.faction.11'))}
                    </label>
                    <button onclick="splitFaction(${pidArg},'${f.id}')"
                        style="flex:1;background:transparent;border:1px solid #444;color:#888;font-family:inherit;font-size:0.78rem;padding:3px 6px;cursor:pointer;">${escapeHtmlText(i18n('sim.faction.12'))}</button>
                </div>
            </div>`).join('');

        return `<div style="margin-top:8px;border-top:1px dashed #222;padding-top:8px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
                <span style="color:#555;font-size:0.8rem;letter-spacing:1px;">${escapeHtmlText(i18n('sim.faction.13'))}</span>
                <button onclick="addFaction(${p.id})" style="background:transparent;border:1px solid #333;color:#666;font-family:inherit;font-size:0.78rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.faction.14'))}</button>
            </div>
            ${hasF ? `<div class="faction-view-mode" style="margin-bottom:6px;">
                <div style="display:flex;align-items:center;gap:6px;">
                    <span style="color:#777;font-size:0.76rem;flex-shrink:0;">${escapeHtmlText(i18n('sim.faction.20'))}</span>
                    <div class="system-radio-group" style="flex:1;margin:0;">
                        <button type="button" class="system-radio-btn ${showsFactions(p) ? 'active' : ''}" onclick="setPartyFactionView(${pidArg},'faction')">${escapeHtmlText(i18n('sim.faction.21'))}</button>
                        <button type="button" class="system-radio-btn ${showsFactions(p) ? '' : 'active'}" onclick="setPartyFactionView(${pidArg},'party')">${escapeHtmlText(i18n('sim.faction.22'))}</button>
                    </div>
                </div>
                <div style="color:#555;font-size:0.72rem;margin-top:3px;">${escapeHtmlText(i18n(showsFactions(p) ? 'sim.faction.23' : 'sim.faction.24'))}</div>
            </div>
            <div class="faction-elec-mode" style="margin-bottom:6px;">
                <div style="display:flex;align-items:center;gap:6px;">
                    <span style="color:#777;font-size:0.76rem;flex-shrink:0;">${escapeHtmlText(i18n('sim.faction.15'))}</span>
                    <div class="system-radio-group" style="flex:1;margin:0;">
                        <button type="button" class="system-radio-btn ${p.factionElection === 'split' ? 'active' : ''}" onclick="setPartyFactionElection(${JSON.stringify(p.id).replace(/"/g, '&quot;')},'split')">${escapeHtmlText(i18n('sim.faction.16'))}</button>
                        <button type="button" class="system-radio-btn ${p.factionElection !== 'split' ? 'active' : ''}" onclick="setPartyFactionElection(${JSON.stringify(p.id).replace(/"/g, '&quot;')},'merge')">${escapeHtmlText(i18n('sim.faction.17'))}</button>
                    </div>
                </div>
                <div style="color:#555;font-size:0.72rem;margin-top:3px;">${p.factionElection === 'split'
                    ? escapeHtmlText(i18n('sim.faction.18'))
                    : escapeHtmlText(i18n('sim.faction.19'))}</div>
            </div>` : ''}
            <div id="factionList_${factionListKey(p.id)}">${factionCards}</div>${sumHtml}
        </div>`;
    }

    function renderLeaders(container) {
        container.innerHTML = '';
        parties.forEach((p, idx) => {
            if(p.status === 'dissolved') return;
            const div = document.createElement('div');
            div.className = `card-item ${p.isRuling?'is-ruling':''}`;
            div.style.borderLeftColor = p.color;
            div.dataset.partyCard = p.id;
            const name = p.leaderName;
            const photo = p.leaderPhoto||'';
            const hasFactions = (p.factions||[]).length > 0;

            // 원내대표 — 의회 안에서 당을 이끄는 사람 (당수와 따로 지정). 양원제 · 삼원제면 원마다 따로
            const flChs = floorLeaderChambers(p);
            const floorLeaderHtml = flChs.map(ch => {
                const fl = floorLeaderOf(p, ch);
                const flPhoto = fl.photo;
                const chArg = `'${ch}'`;
                const label = flChs.length > 1 || chamberList().length > 1 ? i18n('sim.partyFile.floorCh', { ch: chamberDisplayName(ch) }) : i18n('sim.partyFile.floor');
                return `<div class="dyn-row" style="display:flex;gap:8px;align-items:stretch;margin-top:8px;border-top:1px dashed #222;padding-top:8px;">
                    <div style="display:flex;flex-direction:column;align-items:center;gap:2px;flex-shrink:0;">
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" title="${escapeHtmlText(i18n('sim.contentPresident.1'))}" style="width:44px;height:55px;">
                            ${flPhoto?`<img src="${flPhoto}" alt="${escapeHtmlText(i18n('sim.partyFile.floor'))}">`:'<div class="photo-ph" style="font-size:0.9rem;">👤</div>'}
                            <input type="file" accept="image/*" onchange="uploadFloorLeaderPhoto(this,${p.id},${chArg})">
                        </div>
                        <span style="font-size:0.65rem;color:#444;flex-shrink:0;max-width:72px;text-align:center;line-height:1.25;word-break:keep-all;">${escapeHtmlText(i18n('sim.partyFile.floor'))}${flChs.length > 1 || chamberList().length > 1 ? `<br>${escapeHtmlText(chamberDisplayName(ch))}` : ''}</span>
                    </div>
                    <div class="dyn-ref" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
                        <input type="text" value="${escapeHtmlText(fl.name).replace(/"/g,'&quot;')}" placeholder="${attr(i18n('sim.partyFile.nameOf', { v: label }))}"
                            style="background:#000;border:1px solid #2a2a2a;color:#ccc;font-family:inherit;font-size:0.88rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                            onchange="setFloorLeader(${p.id},${chArg},'name',this.value);simulate();refreshUI();">
                        ${flPhoto?`<button onclick="removeFloorLeaderPhoto(${p.id},${chArg})" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                        <div style="display:flex;gap:6px;">
                            <select id="floorLeaderSeatSelect_${p.id}_${ch}"
                                style="flex:1;min-width:0;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:4px;">
                                ${partyMemberPickerOptionsHtml(p.id, chamberList().length > 1 ? ch : undefined)}
                            </select>
                            <button onclick="pasteFloorLeaderToSeat(${p.id},document.getElementById('floorLeaderSeatSelect_${p.id}_${ch}').value,${chArg})"
                                style="flex-shrink:0;background:transparent;border:1px solid #333;color:#6cf;font-family:inherit;font-size:0.72rem;padding:4px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.leader.3'))}</button>
                        </div>
                        <div style="color:#555;font-size:0.68rem;">${escapeHtmlText(i18n('sim.partyFile.pasteHint'))}</div>
                    </div>
                </div>`;
            }).join('');

            // 파벌 섹션 HTML
            let factionHtml = '';
            if(hasFactions) {
                const pIdx = idx;
                const fCards = (p.factions||[]).map(f => {
                    const fPhoto = f.leaderPhoto||'';
                    const fc = f.usePartyColor ? p.color : f.color;
                    return `<div class="dyn-row" style="display:flex;gap:8px;align-items:stretch;margin-bottom:8px;padding:8px;background:#060810;border:1px solid #1e2030;border-left:3px solid ${fc};">
                        <div style="display:flex;flex-direction:column;align-items:center;gap:2px;flex-shrink:0;">
                            <div class="leader-photo-box dyn-photo" data-ratio="0.8" style="width:44px;height:55px;">
                                ${fPhoto?`<img src="${fPhoto}" alt="">`:'<div class="photo-ph" style="font-size:0.9rem;">👤</div>'}
                                <input type="file" accept="image/*" onchange="uploadFactionPhoto(this,${pIdx},'${f.id}','leaderPhoto')">
                            </div>
                            <span style="font-size:0.65rem;color:#444;flex-shrink:0;">${escapeHtmlText(i18n('sim.contentParty.2'))}</span>
                        </div>
                        <div class="dyn-ref" style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;">
                            <div style="display:flex;align-items:center;gap:5px;">
                                <span style="width:8px;height:8px;background:${fc};border-radius:50%;flex-shrink:0;"></span>
                                <span style="color:#aaa;font-size:0.88rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(f.name)}</span>
                            </div>
                            <input type="text" value="${attr(f.leaderName)}" placeholder="${escapeHtmlText(i18n('sim.leader.1'))}"
                                style="background:#000;border:1px solid #2a2a2a;color:#ccc;font-family:inherit;font-size:0.88rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                                onchange="updateFaction(${p.id},'${f.id}','leaderName',this.value)">
                            ${fPhoto?`<button onclick="(()=>{const pp=parties[${pIdx}];const ff=pp.factions.find(x=>x.id==='${f.id}');if(ff){ff.leaderPhoto='';refreshUI();}})()"
                                style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                        </div>
                    </div>`;
                }).join('');
                factionHtml = `<div style="margin-top:8px;border-top:1px dashed #222;padding-top:6px;">
                    <div style="color:#555;font-size:0.75rem;margin-bottom:5px;letter-spacing:1px;">${escapeHtmlText(i18n('sim.faction.13'))}</div>
                    ${fCards}
                </div>`;
            }

            div.innerHTML = `
                <div class="dyn-row" style="display:flex;gap:10px;align-items:stretch;">
                    <div style="display:flex;flex-direction:column;align-items:center;gap:4px;flex-shrink:0;">
                        <div class="leader-photo-box dyn-photo" data-ratio="0.8" title="${escapeHtmlText(i18n('sim.contentPresident.1'))}" style="width:52px;height:65px;">
                            ${photo?`<img src="${photo}" alt="${escapeHtmlText(i18n('sim.contentParty.2'))}">`:'<div class="photo-ph">👤</div>'}
                            <input type="file" accept="image/*" onchange="uploadLeaderPhoto(this,${p.id})">
                        </div>
                        <span style="font-size:0.75rem;color:#444;flex-shrink:0;">${escapeHtmlText(i18n('sim.contentPresident.2'))}</span>
                    </div>
                    <div class="dyn-ref" style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;">
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span style="width:10px;height:10px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                            <span style="color:var(--tno-neon);font-size:0.95rem;">${escapeHtmlText(p.name)}</span>
                        </div>
                        <input type="text" value="${attr(name)}" placeholder="${escapeHtmlText(i18n('sim.leader.2'))}"
                            style="background:#000;border:1px solid #2a2a2a;color:#e0e0e0;font-family:inherit;font-size:0.95rem;padding:5px 8px;width:100%;box-sizing:border-box;"
                            onchange="updateLeaderField(${p.id},'leaderName',this.value)">
                        ${photo?`<button onclick="removeLeaderPhoto(${p.id})" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.8rem;padding:3px 8px;cursor:pointer;text-align:left;">${escapeHtmlText(i18n('sim.contentPresident.6'))}</button>`:''}
                        <div style="display:flex;gap:6px;">
                            <select id="leaderSeatSelect_${p.id}"
                                style="flex:1;min-width:0;box-sizing:border-box;background:#000;border:1px solid #333;color:#888;font-family:inherit;font-size:0.75rem;padding:4px;">
                                ${partyMemberPickerOptionsHtml(p.id)}
                            </select>
                            <button onclick="pasteLeaderToSeat(${p.id},document.getElementById('leaderSeatSelect_${p.id}').value)"
                                style="flex-shrink:0;background:transparent;border:1px solid #333;color:#6cf;font-family:inherit;font-size:0.72rem;padding:4px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.leader.3'))}</button>
                        </div>
                        <div style="color:#555;font-size:0.68rem;">${escapeHtmlText(i18n('sim.partyFile.pasteHint'))}</div>
                    </div>
                </div>
                ${floorLeaderHtml}
                ${factionHtml}
            `;
            container.appendChild(div);
        });
        fitDynPhotos(container);
    }

    function renderLogos(container) {
        if(parties.length === 0) { container.innerHTML = `<div style="text-align:center;color:#555;padding:20px;">${escapeHtmlText(i18n('sim.party.25'))}</div>`; return; }
        // 로고 바탕: 당색(기본) · 흰색(바탕이 흰 로고용) — #fefefe는 테마가 인라인 #fff를 바꾸지 않게
        const box = (src, color, size, onchange, title, logoBg) => `
            <div class="leader-photo-box" title="${title}" style="width:${size}px;height:${size}px;flex-shrink:0;">
                ${src ? `<img src="${src}" alt="${escapeHtmlText(i18n('sim.contentParty.3'))}" style="width:100%;height:100%;object-fit:contain;display:block;background:${logoBg === 'white' ? '#fefefe' : logoBg === 'none' ? 'transparent' : color};padding:4px;box-sizing:border-box;">`
                      : `<div style="width:100%;height:100%;background:${color}22;display:flex;align-items:center;justify-content:center;font-size:${size > 50 ? 1.6 : 1}rem;color:${color}88;">⚑</div>`}
                <input type="file" accept="image/*" onchange="${onchange}">
            </div>`;
        const rmBtn = onclick => `<button onclick="${onclick}" style="background:transparent;border:1px solid #333;color:#555;font-family:inherit;font-size:0.75rem;padding:2px 8px;cursor:pointer;">${escapeHtmlText(i18n('sim.contentAssembly.7'))}</button>`;
        const idArg = v => JSON.stringify(v).replace(/"/g, '&quot;');
        const bgToggle = (cur, pid, fid) => `<span class="system-radio-group logo-bg-toggle" title="${escapeHtmlText(i18n('sim.party.26'))}" style="margin:0;display:inline-flex;align-items:center;"><span style="font-size:0.72rem;color:#777;padding:0 4px;">${escapeHtmlText(i18n('sim.party.27'))}</span>
            ${[['party', escapeHtmlText(i18n('sim.party.28'))], ['white', escapeHtmlText(i18n('sim.party.29'))], ['none', escapeHtmlText(i18n('sim.party.30'))]].map(([k, t]) => `<button type="button" class="system-radio-btn ${(cur === 'white' || cur === 'none' ? cur : 'party') === k ? 'active' : ''}" style="font-size:0.72rem;padding:2px 8px;white-space:nowrap;flex:none;" onclick="setLogoBg(${idArg(pid)},${idArg(fid)},'${k}')">${t}</button>`).join('')}</span>`;
        container.innerHTML = parties.map((p, idx) => {
            if(p.status === 'dissolved') return '';
            const factions = (p.factions || []).map(f => {
                const fc = f.usePartyColor ? p.color : f.color;
                return `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:#060810;border:1px solid #1e2030;border-left:3px solid ${fc};">
                    ${box(f.logoPhoto, fc, 40, `uploadFactionPhoto(this,${idx},'${f.id}','logoPhoto')`, i18n('sim.party.31'), f.logoBg)}
                    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
                        <span style="color:#aaa;font-size:0.85rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(f.name)}</span>
                        ${f.logoPhoto ? `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">${bgToggle(f.logoBg, p.id, f.id)}${rmBtn(`removeFactionLogo(${idx},'${f.id}')`)}</div>` : ''}
                    </div>
                </div>`;
            }).join('');
            return `<div class="card-item ${p.isRuling ? 'is-ruling' : ''}" data-party-card="${p.id}" style="border-left-color:${p.color};">
                <div style="display:flex;gap:10px;align-items:center;">
                    ${box(p.logoPhoto, p.color, 64, `uploadLogoPhoto(this,${p.id})`, i18n('sim.party.32'), p.logoBg)}
                    <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;">
                        <span style="display:flex;align-items:center;gap:6px;min-width:0;">
                            <span style="width:9px;height:9px;background:${p.color};border-radius:50%;flex-shrink:0;"></span>
                            <span style="font-size:1rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtmlText(p.name)}</span>
                        </span>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                            ${p.logoPhoto ? bgToggle(p.logoBg, p.id, null) + rmBtn(`removeLogoPhoto(${p.id})`) : `<span style="color:#555;font-size:0.75rem;">${escapeHtmlText(i18n('sim.party.33'))}</span>`}
                        </div>
                    </div>
                </div>
                ${factions ? `<div style="margin-top:8px;border-top:1px dashed #222;padding-top:6px;display:flex;flex-direction:column;gap:6px;">
                    <div style="color:#555;font-size:0.75rem;letter-spacing:1px;">${escapeHtmlText(i18n('sim.party.34'))}</div>${factions}</div>` : ''}
            </div>`;
        }).join('');
    }

    Object.assign(window, { togglePartyCollapse, syncPartyChamberAll }); // 카드 안의 onclick이 부른다
    window.HemiPartyCards = {
        draw(box, view) { box.className = ''; (view === 'leader' ? renderLeaders : view === 'logo' ? renderLogos : renderInfo)(box); },
        // 그 정당의 카드가 보이게 — 접혀 있으면 펼친다
        reveal(p) { if (p.status === 'dissolved') dissolvedPartiesCollapsed = false; if (partyCardCollapsed(p)) p._collapsed = false; },
    };
})();
