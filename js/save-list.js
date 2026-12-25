// ===== 시작하기 › 이어하기 — 세이브 목록 =====
// 맨 위에 마지막으로 한 세이브를 크게, 그 아래에 즐겨찾기 · 나머지를 한 줄씩. 줄마다 국기와 그 의회의 의석 줄을 보여 이름이 비슷한 세이브도 구분되게 한다.
// 세이브를 읽고 쓰는 일(loadSaveSlotsForMenu · deleteSaveFromMenu · continueSave …)은 index.html에 있다.
/* global i18n, HemiLang, HemiUI, loadSaveSlotsForMenu, loadTeaserSlotsForMenu, loadFavorites, targetSlots, previewTarget, teaserOf, saveIngameDate, saveRealTime, TRASH_ICON, TEASER_PREFIX, SAVE_SLOTS_KEY */
(function () {
    'use strict';
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])), num = v => Math.max(0, parseInt(v) || 0);
    const PEN = '<svg data-px="pencil" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.500 4.500a2 2 0 0 1 3 3L8 19z"/><path d="M14.500 6.500l3 3"/></svg>';

    // 국기 — 없으면 나라(세이브) 이름의 첫 글자. 세이브에 든 그림만 (바깥 주소는 읽지 않는다)
    function flag(s) {
        const src = String(((s.state && s.state.config) || {}).nationFlag || '');
        return /^data:image\//.test(src) ? `<span class="sl-flag"><img src="${esc(src)}" alt="" decoding="async" draggable="false"></span>` : `<span class="sl-flag" aria-hidden="true">${esc([...(nation(s) || String(s.name || '?')).trim()][0] || '?')}</span>`;
    }
    // 의석 줄 — 하원(단원제는 그 의회) 의석을 이념 순서대로. 의석이 없으면 빈칸
    function seats(state) {
        const pl = (state && state.parliament) || {}, order = new Map((pl.ideologies || []).map((x, i) => [String(x && x.id), i]));
        const ps = (pl.parties || []).filter(p => p && num(p.seatsHouse) > 0).map(p => ({ n: num(p.seatsHouse), c: p.color, o: order.has(String(p.ideologyId)) ? order.get(String(p.ideologyId)) : 99 })).sort((a, b) => a.o - b.o);
        const all = ps.reduce((s, p) => s + p.n, 0); let at = 0;
        return `<svg class="sl-seats" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">${ps.map(p => { const w = p.n / all * 100, r = `<rect x="${at.toFixed(2)}" width="${w.toFixed(2)}" height="4" fill="${esc(p.c)}"/>`; at += w; return r; }).join('')}</svg>`;
    }
    // "3시간 전" — 일주일이 넘으면 날짜
    function ago(iso) {
        const t = Date.parse(iso || ''), lang = document.documentElement.lang || 'ko'; if (!t) return '';
        const s = (Date.now() - t) / 1000; if (s > 604800) return new Date(t).toLocaleDateString(lang);
        try { const f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }); return s < 60 ? i18n('saveSelect.justNow') : s < 3600 ? f.format(-Math.floor(s / 60), 'minute') : s < 86400 ? f.format(-Math.floor(s / 3600), 'hour') : f.format(-Math.floor(s / 86400), 'day'); } catch (e) { return saveRealTime(iso); }
    }
    const nation = s => ((s.state && s.state.config) || {}).nationName || '';
    const args = s => `'${esc(s.id)}'${s.teaserId ? `, '${esc(s.teaserId)}'` : ''}`;
    function tags(s) {
        const st = s.state || {}, out = [];
        if (s.teaserId) out.push((teaserOf(s.teaserId) || {}).title || 'Teaser');
        if (st.campaign && st.campaign.def) out.push(i18n('saveSelect.stories.campaigns')); else if (st.challenge && (st.challenge.def || st.challenge.id)) out.push(i18n('saveSelect.stories.challenges'));
        return out.map(t => `<span class="sl-tag">${esc(t)}</span>`).join('');
    }
    function meta(s) {
        const day = saveIngameDate(s.state), n = nation(s), base = String(s.name || '');
        return [n && !base.includes(n) ? `<span translate="no">${esc(n)}</span>` : '', day ? `<span>${esc(i18n('saveSelect.gameDate', { d: day }))}</span>` : '', `<time datetime="${esc(s.savedAt)}" title="${esc(saveRealTime(s.savedAt))}">${esc(i18n('saveSelect.savedAgo', { t: ago(s.savedAt) }))}</time>`].filter(Boolean).join('');
    }
    function tools(s, on) {
        const fav = i18n(on ? 'saveSelect.fav.remove' : 'saveSelect.fav.add');
        return `<div class="sl-tools"><button type="button" data-ic class="sl-tool sl-fav${on ? ' on' : ''}" onclick="toggleFavorite('${esc(s.id)}')" title="${esc(fav)}" aria-label="${esc(fav)}" aria-pressed="${on}">${on ? '★' : '☆'}</button>`
            + `<button type="button" data-ic class="sl-tool" onclick="HemiSaveList.rename(${args(s)})" title="${esc(i18n('saveSelect.rename'))}" aria-label="${esc(i18n('saveSelect.rename'))}">${PEN}</button>`
            + `<button type="button" data-ic class="sl-tool sl-del" onclick="deleteSaveFromMenu(event, ${args(s)})" title="${esc(i18n('saveSelect.deleteTip'))}" aria-label="${esc(i18n('common.delete'))}">${TRASH_ICON}</button></div>`;
    }
    const row = (s, on) => `<div class="sl-row" data-save="${esc(s.id)}"><button type="button" class="save-card-main sl-open" onclick="continueSave(${args(s)})">${flag(s)}<span class="sl-text"><span class="sl-name"><b translate="no">${esc(s.name)}</b>${tags(s)}</span><span class="sl-meta">${meta(s)}</span></span>${seats(s.state)}</button>${tools(s, on)}</div>`;
    const hero = (s, on) => `<div class="sl-row sl-hero" data-save="${esc(s.id)}"><button type="button" class="save-card-main sl-open" onclick="continueSave(${args(s)})">${flag(s)}<span class="sl-text"><small>${esc(i18n('saveSelect.last'))}</small><span class="sl-name"><b translate="no">${esc(s.name)}</b>${tags(s)}</span><span class="sl-meta">${meta(s)}</span></span>${seats(s.state)}<span class="sl-go">${esc(i18n('saveSelect.resume'))} <span aria-hidden="true">›</span></span></button>${tools(s, on)}</div>`;

    function render() {
        const box = document.getElementById('saveSelectList'); if (!box) return;
        const all = loadSaveSlotsForMenu().concat(previewTarget ? targetSlots() : loadTeaserSlotsForMenu()).sort((a, b) => new Date(b.savedAt || 0) - new Date(a.savedAt || 0)), fav = loadFavorites();
        const q = (document.getElementById('saveSearchInput')?.value || '').trim().toLowerCase(), hit = s => `${s.name} ${nation(s)}`.toLowerCase().includes(q);
        if (!all.length) { box.innerHTML = `<div class="save-select-empty sl-empty">${esc(i18n('saveSelect.empty.first'))}</div>`; return; }
        const list = q ? all.filter(hit) : all.slice(1), favs = list.filter(s => fav.has(s.id)), rest = list.filter(s => !fav.has(s.id));
        const part = (title, l) => (l.length ? `<h3 class="sl-title">${esc(title)}</h3>${l.map(s => row(s, fav.has(s.id))).join('')}` : '');
        box.innerHTML = (q ? '' : hero(all[0], fav.has(all[0].id))) + (q ? (list.length ? list.map(s => row(s, fav.has(s.id))).join('') : `<div class="save-select-empty sl-empty">${esc(i18n('common.noResults'))}</div>`) : part(i18n('saveSelect.favorites'), favs) + part(i18n(favs.length ? 'saveSelect.others' : 'saveSelect.saves'), rest));
    }

    // 이름 바꾸기 — 같은 이름은 안 된다 (저장 폴더의 파일 이름이 된다)
    async function rename(id, teaserId) {
        const key = (teaserId ? TEASER_PREFIX(teaserId) : '') + SAVE_SLOTS_KEY; let slots;
        try { slots = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return; }
        const slot = slots.find(s => s && s.id === id); if (!slot) return;
        const typed = await HemiUI.prompt(i18n('saveSelect.renameAsk'), slot.name, { title: i18n('saveSelect.rename'), maxLength: 40 }), name = String(typed || '').trim().slice(0, 40);
        if (!name || name === slot.name) return;
        if (slots.some(s => s && s !== slot && !s.isAutosave && s.name === name)) { HemiUI.alert(i18n('saveSelect.nameTaken', { name })); return; }
        slot.name = name;
        try { localStorage.setItem(key, JSON.stringify(slots)); } catch (e) { HemiUI.alert(i18n('saveSelect.renameFailed')); return; }
        window.renderSaveSelectList();
    }
    window.HemiSaveList = { render, rename, ago };
})();
