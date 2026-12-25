// ===== Hemicycle — 세로 탭 사이드바 =====
// 메인 탭(의회/국가/여론/내각)을 접을 수 있는 그룹으로, 그 아래 2단 탭을
// 항목으로 보여주는 세로 사이드바를 .controls 왼쪽에 만든다 (모든 테마 공통).
// 사이드바는 기존 탭 버튼을 그대로 복제·클릭하는 "리모컨"일 뿐이라 탭 전환 로직은 전혀 바꾸지 않으며,
// MutationObserver로 원래 버튼의 활성/표시/라벨(언어 전환 포함) 변화를 따라간다.
// 모양은 css/sidenav.css(네온 기본) + css/modern.css(라이트/다크).
// (접힌 상태 · 묶음 열림은 localStorage에 기억한다)
// 화면이 여러 장인 탭은 패널 안에 탭을 또 만들지 않고, 여기에서 "폴더 안의 폴더"로 보인다:
// 자주 쓰지 않는 심화 기능의 탭은 주제별 하위 폴더(TAB_DIRS)에 모아 목록이 길어지지 않게 한다
//   window.HemiSideViews[탭 버튼 id] = { list: () => [{ id, label, count }], now: () => 보는 화면 id, go: id => 그 화면으로 } — 바뀌면 HemiSideNav.refresh()
/* global menuMode, changeSaveView */
(function () {
    'use strict';

    const COLLAPSE_KEY = 'hemiSideNavCollapsed';
    const CLOSED_GROUPS_KEY = 'hemiSideNavClosedGroups', OPEN_SUBS_KEY = 'hemiSideNavOpenSubs';
    const VIEWS = window.HemiSideViews = window.HemiSideViews || {};
    // Chrome 탭 그룹처럼 그룹마다 구분색 — 실제 색은 테마별 CSS가 data-tone에 맞춰 정한다
    const GROUP_TONES = { campaign: 'story', setup: 'info', law: 'purple', nation: 'orange', vote: 'danger', election: 'gold', cabinet: 'success', help: 'muted', world: 'pink', economy: 'lime', court: 'royal' };

    const WARN_ICON = '<span class="mn-item-icon"><svg data-px="warning" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">'
        + '<path d="M10 2.8 18.2 17H1.8Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
        + '<line x1="10" y1="8" x2="10" y2="12.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
        + '<circle cx="10" cy="14.6" r="1" fill="currentColor"/></svg></span>';

    // ── 최신 Teaser(1.7.9) 기준 전체 메뉴 — 이 화면(본 게임 · 각 Teaser)에 아직 없는 기능도 제자리에 🔒로 보여 준다 ──
    // 실제 탭 버튼이 있으면 그대로 쓰고, 없을 때만 잠긴 항목을 끼워 넣는다 (그래서 버전마다 따로 적을 필요가 없음).
    // after: 전체 메뉴에서 바로 앞에 오는 항목(탭 버튼 id) / 그룹(메인 탭 키)
    const FULL_MENU = {
        groups: [
            { key: 'economy', icon: '💹', label: i18n('sim.mainContentHelp.6'), ver: '1.6.9', after: 'nation' },
            { key: 'world', icon: '🌐', label: i18n('sim.mainContentHelp.7'), ver: '1.6.5', after: 'economy', items: [['subTabWorldmap', i18n('sim.sidenav.1')], ['subTabRanking', i18n('sim.history.197')], ['subTabBlocs', i18n('sim.history.191')], ['subTabEconblocs', i18n('sim.sidenav.2')]] },
        ],
        items: [
            // 1.7.9 미리보기 — 개발자 모드에서 그 버전 화면을 열면 실제 탭이 나온다
            { main: 'nation', id: 'subTabAnnals', label: i18n('sim.sidenav.pv.annals'), ver: '1.7.9', after: 'subTabPoliticians' },
            { main: 'nation', id: 'subTabLinks', label: i18n('sim.sidenav.pv.links'), ver: '1.7.9', after: 'subTabAnnals' },
            { main: 'election', id: 'elecSubTabIssues', label: i18n('sim.sidenav.pv.issues'), ver: '1.7.9', after: 'elecSubTabOverview' },
            { main: 'setup', id: 'subTabTimeline', label: i18n('sim.history.196'), ver: '1.6.5', after: 'subTabList' },
            { main: 'setup', id: 'subTabWikibox', label: i18n('sim.history.198'), ver: '1.6.5', after: 'subTabTimeline' },
            { main: 'law', id: 'subTabSiege', label: i18n('sim.siege.54'), ver: '1.6.4', after: 'subTabVote' },
            { main: 'cabinet', id: 'subTabMilitary', label: i18n('sim.coup.56'), ver: '1.6.2', after: 'subTabCabinetmembers' },
            { main: 'cabinet', id: 'subTabCoup', label: i18n('sim.coup.57'), ver: '1.6.2', after: 'subTabMilitary' },
            { main: 'cabinet', id: 'subTabRevolution', label: i18n('sim.revolution.149'), ver: '1.6.3', after: 'subTabCoup' },
            { main: 'cabinet', id: 'subTabRoyal', label: i18n('sim.royal.103'), ver: '1.6.6', after: 'subTabRevolution' },
            { main: 'nation', id: 'subTabPeople', label: i18n('sim.sidenav.3'), ver: '1.6.1', after: 'subTabRegions' },
            { main: 'nation', id: 'subTabUnrecovered', label: i18n('sim.sidenav.4'), ver: '1.6.7', after: 'subTabPeople' },
            { main: 'election', id: 'elecSubTabArticles', label: i18n('sim.sidenav.5'), ver: '1.7.0', after: 'elecSubTabMprob' },
            { main: 'world', id: 'subTabEconblocs', label: i18n('sim.sidenav.2'), ver: '1.7.1', after: 'subTabBlocs' },
            { main: 'nation', id: 'subTabVassals', label: i18n('sim.sidenav.6'), ver: '1.6.8', after: 'subTabUnrecovered' },
        ],
    };
    // ── 심화 기능을 모은 하위 폴더 — 메인 탭 키: [{ id, items: 탭 버튼 id, after: 이 항목 다음에(없으면 첫 항목 자리), names: 폴더 안에서 쓰는 짧은 이름, open: 처음부터 펼쳐 둠 }] ──
    // 자주 쓰는 기본 기능이라도 짝이 되는 폴더가 있으면(시민 · 이민자 여론) 같이 폴더로 두고 open으로 펼쳐 둔다
    // 이름은 sim.sidenav.dir.<id>. 보이는 항목이 하나뿐이면(군주정이 아닌 나라 등) 폴더 없이 그 항목만 보인다
    const TAB_DIRS = {
        setup: [{ id: 'alliance', items: ['subTabCoalition', 'subTabCompact'], open: true }, { id: 'members', items: ['subTabMembers', 'subTabList'] }, { id: 'records', items: ['subTabTimeline', 'subTabWikibox'] }],
        law: [{ id: 'codex', items: ['subTabLawbook', 'subTabConstitution', 'subTabArchive'] }],
        election: [{ id: 'citizen', items: ['elecSubTabTendency', 'elecSubTabProb', 'elecSubTabApproval'], open: true, names: { elecSubTabApproval: i18n('sim.news.11'), elecSubTabTendency: i18n('sim.sidenav.dir.lean'), elecSubTabProb: i18n('sim.sidenav.dir.support') } },
            { id: 'migrant', items: ['elecSubTabMtendency', 'elecSubTabMprob', 'elecSubTabMapproval'], names: { elecSubTabMapproval: i18n('sim.news.11'), elecSubTabMtendency: i18n('sim.sidenav.dir.lean'), elecSubTabMprob: i18n('sim.sidenav.dir.support') } },
            { id: 'press', items: ['elecSubTabArticles', 'elecSubTabOutlets', 'elecSubTabPolls'], after: 'elecSubTabMapproval' },
            { id: 'street', items: ['elecSubTabCivil', 'elecSubTabCampaigning'], after: 'elecSubTabPolls' }],
        cabinet: [{ id: 'force', items: ['subTabMilitary', 'subTabCoup', 'subTabRevolution'] },
            { id: 'council', items: ['subTabCouncil', 'subTabCouncilArchive'], names: { subTabCouncil: i18n('sim.sidenav.dir.meeting'), subTabCouncilArchive: i18n('sim.sidenav.dir.log') } }],
        nation: [{ id: 'land', items: ['subTabRegions', 'subTabLocalgov', 'subTabUnrecovered', 'subTabVassals'] }, { id: 'figures', items: ['subTabPeople', 'subTabPoliticians'], after: 'subTabVassals' }],
        economy: [{ id: 'indicators', items: ['subTabEcoScenario', 'subTabEcoEvents', 'subTabEcoItems'] }],
    };
    // ── 메뉴 간단 / 전체 ── 간단은 아래 화면만 보인다. 숨길 뿐이라 기능 · 데이터 · 계산은 그대로고, 검색으로는 언제나 찾을 수 있다.
    // 여기 없는 메인 탭(시나리오 · 도움말)은 간단에서도 그대로, 빈 목록이 된 묶음은 통째로 숨긴다. 튜토리얼 중에는 모두 보인다
    const SIMPLE = {
        setup: ['subTabParty', 'subTabSettings', 'subTabCoalition'], law: ['subTabBill', 'subTabVote'], election: ['elecSubTabProb'],
        vote: ['subTabElecPresidential', 'subTabElecGeneral'], cabinet: ['subTabPresident', 'subTabPm', 'subTabCabinetmembers'],
        nation: ['subTabSymbol', 'subTabTerritory', 'subTabNationSettings'], economy: [], world: [], court: [],
    };
    let simple = false;
    const inTutorial = () => { const l = document.querySelector('.tut-layer'); return !!l && !l.hidden && l.style.display !== 'none'; };
    const LOCK_SVG = '<svg data-px="lock" class="mn-lock" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor"/>'
        + '<path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
    // 잠긴 기능을 누르면 — 개발자 모드면 그 기능이 있는 Teaser 화면으로 갈지 묻고, 아니면 언제 열리는지 알려 준다
    function lockedInfo(label, ver, tabId) {
        const page = ver === '1.7.9' ? '79' : ''; // 미리보기 화면이 있는 버전 → 번호 (teaser79)
        const msg = i18n('sim.sidenav.7', { label, ver });
        const dev = window.HemiDev && page && (window.HemiDev.canOpen ? window.HemiDev.canOpen(page) : window.HemiDev.isOn());
        if (dev) {
            // 지금 세이브의 복사본을 들고 가서 누른 탭을 바로 연다 (본편 세이브는 떠나기 전에 저장)
            const go = () => {
                let text = '', name = '';
                try { text = currentStateJSON(); name = (loadSaveMetas().find(s => s.id === activeSlotId) || {}).name || ''; } catch (e) { text = ''; }
                confirmSaveBeforeLeaving(i18n('sim.panels.2'), () => {
                    if (!text) { location.href = `teaser${page}.html`; return; }
                    window.HemiDev.openCopy(`teaser${page}.html`, name, text, tabId).catch(() => { location.href = `teaser${page}.html`; });
                });
            };
            const q = i18n('sim.sidenav.8', { msg, ver });
            if (window.HemiUI && window.HemiUI.confirm) window.HemiUI.confirm(q).then(ok => { if (ok) go(); });
            else if (confirm(q)) go();
            return;
        }
        if (window.HemiUI && window.HemiUI.alert) window.HemiUI.alert(msg); else alert(msg);
    }
    function lockedItem(label, ver, id) {
        const it = document.createElement('button');
        it.type = 'button';
        it.className = 'mn-item mn-locked';
        it.title = label;
        it.dataset.hemiTipSub = i18n('sim.sidenav.9', { ver });
        it.dataset.tipWhen = 'collapsed';
        it.innerHTML = `<span class="mn-dot" aria-hidden="true"></span><span class="mn-text">${LOCK_SVG}<span class="mn-locked-label"></span><span class="mn-lock-ver">${ver}</span></span>`;
        it.querySelector('.mn-locked-label').textContent = label;
        it.addEventListener('click', () => lockedInfo(label, ver, id));
        return it;
    }

    function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function safeSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 환경 — 무시 */ } }
    // 묶음 열고 닫기 — 펼친 사이드바의 항목 목록과 접힌 사이드바의 점이 같은 상태를 쓴다. 높이를 부드럽게
    function toggleGroup(g, key) {
        const items = g.querySelector('.mn-items');
        const closing = !g.classList.contains('closed');
        const set = closedGroups();
        if (closing) set.add(key); else set.delete(key);
        safeSet(CLOSED_GROUPS_KEY, JSON.stringify(Array.from(set)));
        slide(items, closing, () => g.classList.toggle('closed', closing));
    }
    // 목록을 부드럽게 여닫기 — apply가 closed를 붙이거나 뗀다
    function slide(items, closing, apply) {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!items || reduce || typeof items.animate !== 'function') { apply(); return; }
        if (items._anim) items._anim.cancel();
        const opts = { duration: 200, easing: 'cubic-bezier(.2, .8, .2, 1)' };
        const run = (from, to, end) => {
            items.style.overflow = 'hidden';
            items._anim = items.animate([{ height: from + 'px', opacity: closing ? 1 : 0 }, { height: to + 'px', opacity: closing ? 0 : 1 }], opts);
            items._anim.onfinish = () => { if (end) end(); items.style.overflow = ''; items._anim = null; };
        };
        if (closing) run(items.getBoundingClientRect().height, 0, apply);
        else { apply(); run(0, items.getBoundingClientRect().height); }
    }
    function openSubs() { try { return new Set(JSON.parse(safeGet(OPEN_SUBS_KEY) || '[]')); } catch (e) { return new Set(); } }
    const CHEV = '<svg data-px="chevron-up" class="mn-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    // 폴더 안의 폴더 — 머리를 누르면 그 화면으로(이미 보고 있으면 여닫기), 화살표는 언제나 여닫기
    function subFolder(head, src, show) {
        const wrap = document.createElement('div'), kids = document.createElement('div'), f = { wrap, kids, views: VIEWS[src.id], rows: [], on: false };
        wrap.className = 'mn-sub' + (openSubs().has(src.id) ? '' : ' closed');
        kids.className = 'mn-subitems';
        head.classList.add('mn-sub-head');
        head.insertAdjacentHTML('beforeend', '<span class="mn-n" hidden></span><span class="mn-fold">' + CHEV + '</span>');
        wrap.append(head, kids);
        f.closed = () => wrap.classList.contains('closed') || wrap.classList.contains('single');
        f.set = open => {
            if (wrap.classList.contains('single') || open === !f.closed()) return;
            const saved = openSubs(); if (open) saved.add(src.id); else saved.delete(src.id);
            safeSet(OPEN_SUBS_KEY, JSON.stringify([...saved]));
            slide(kids, !open, () => { wrap.classList.toggle('closed', !open); f.sync(f.on); });
        };
        f.sync = on => {
            const list = f.views.list(), now = f.views.now();
            wrap.classList.toggle('single', list.length < 2); // 화면이 하나뿐이면 보통 항목처럼
            if (f.ids !== list.map(v => v.id).join()) {
                f.ids = list.map(v => v.id).join();
                kids.innerHTML = '';
                f.rows = list.map(v => {
                    const it = document.createElement('button');
                    it.type = 'button'; it.className = 'mn-item mn-subitem'; it.dataset.sideView = `${src.id}/${v.id}`; it.dataset.tipWhen = 'collapsed';
                    it.innerHTML = '<span class="mn-dot" aria-hidden="true"></span><span class="mn-text"></span><span class="mn-n" hidden></span>';
                    it.addEventListener('click', () => { f.views.go(v.id); show(); refresh(); });
                    kids.appendChild(it); return it;
                });
            }
            const put = (el, n) => { const b = el.querySelector('.mn-n'), t = n ? String(n) : ''; b.hidden = !n; if (b.textContent !== t) b.textContent = t; };
            list.forEach((v, i) => { const it = f.rows[i], tx = it.querySelector('.mn-text'); if (tx.textContent !== v.label) tx.textContent = v.label; it.title = v.label; it.classList.toggle('active', on && !f.closed() && v.id === now); it.disabled = src.disabled; put(it, v.count); });
            put(head, f.closed() ? list.reduce((n, v) => n + (v.count || 0), 0) : 0);
            head.classList.toggle('active', on && f.closed()); head.classList.toggle('here', on);
            head.setAttribute('aria-expanded', String(!f.closed()));
            const cur = list.length > 1 && list.find(v => v.id === now); return on && cur ? cur.label : '';
        };
        return f;
    }
    // 탭을 모은 폴더 — 여닫는 방법은 위와 같다: 머리를 누르면 그 안에서 마지막에 보던 탭으로, 화살표는 여닫기만
    function tabDir(key, def, items, itemsEl) {
        const mem = def.items.map(id => items.find(x => x.src.id === id)).filter(Boolean);
        if (mem.length < 2) return null;
        const store = `${def.open ? 'shut' : 'dir'}:${key}/${def.id}`, label = i18n('sim.sidenav.dir.' + def.id);
        const wrap = document.createElement('div'), head = document.createElement('button'), kids = document.createElement('div');
        const d = { id: def.id, label, mem, wrap, head, on: false, solo: false, last: null };
        const shown = m => !(m.hid ?? isHidden(m.src)) && !m.off; // m.hid: sync()가 한꺼번에 읽어 둔 값
        wrap.className = 'mn-sub mn-dir' + (openSubs().has(store) !== !!def.open ? '' : ' closed'); wrap.dataset.dir = def.id;
        head.type = 'button'; head.className = 'mn-item mn-sub-head'; head.title = label; head.dataset.tipWhen = 'collapsed';
        head.innerHTML = '<span class="mn-dot" aria-hidden="true"></span><span class="mn-text"></span><span class="mn-fold">' + CHEV + '</span>';
        head.querySelector('.mn-text').textContent = label;
        kids.className = 'mn-subitems';
        const at = def.after && items.find(x => x.src.id === def.after);
        const boxOf = m => (m.f ? m.f.wrap : m.el); // 화면이 여러 장인 탭은 폴더째로 들어온다 (폴더 안의 폴더)
        if (at) itemsEl.insertBefore(wrap, (at.dir ? at.dir.wrap : boxOf(at)).nextSibling); else itemsEl.insertBefore(wrap, boxOf(mem[0]));
        mem.forEach(m => { m.dir = d; m.name = (def.names || {})[m.src.id]; m.el.classList.add('mn-subitem'); if (m.f) m.f.wrap.classList.add('mn-nested'); kids.appendChild(boxOf(m)); });
        wrap.append(head, kids);
        d.closed = () => wrap.classList.contains('closed') && !d.solo;
        d.set = open => {
            if (d.solo || open === !d.closed()) return;
            const saved = openSubs(); if (open !== !!def.open) saved.add(store); else saved.delete(store); // 처음 상태와 다를 때만 적는다
            safeSet(OPEN_SUBS_KEY, JSON.stringify([...saved]));
            slide(kids, !open, () => { wrap.classList.toggle('closed', !open); d.sync(); });
        };
        d.sync = () => {
            const seen = mem.filter(shown), cur = seen.find(m => m.on), came = !!cur && !d.on;
            d.on = !!cur; if (cur) d.last = cur;
            wrap.style.display = seen.length ? '' : 'none'; wrap.classList.toggle('solo', d.solo);
            head.disabled = seen.every(m => m.src.disabled);
            mem.forEach(m => { if (!m.f) m.el.classList.toggle('active', m.on && !d.closed()); else if (d.closed()) [m.el, ...m.f.rows].forEach(x => x.classList.remove('active')); else m.f.sync(m.on); });
            head.classList.toggle('active', d.on && d.closed()); head.classList.toggle('here', d.on);
            head.setAttribute('aria-expanded', String(!d.closed()));
            if (came) d.set(true); // 다른 곳에서 이 화면으로 왔으면 펼쳐서 어디인지 보인다
        };
        head.addEventListener('click', e => {
            if (e.target.closest('.mn-fold') || d.on) { d.set(d.closed()); return; }
            const open = mem.filter(m => !isHidden(m.src) && !m.src.disabled), near = open.filter(shown), seen = near.length ? near : open, to = seen.includes(d.last) ? d.last : seen[0];
            if (to) to.el.click();
            d.set(true);
        });
        return d;
    }
    let refresh = () => {};
    // 보는 화면이나 숫자가 바뀌었을 때만 다시 맞춘다 (화면을 그릴 때마다 불러도 가볍게)
    let seen = '';
    window.HemiSideNav = { mode: () => menuMode, sync() { refresh(); }, refresh() { let sig = ''; try { sig = JSON.stringify(Object.values(VIEWS).map(v => [v.now(), v.list()])); } catch (e) { sig = ''; } if (sig === seen) return; seen = sig; refresh(); } };
    function closedGroups() {
        try { return new Set(JSON.parse(safeGet(CLOSED_GROUPS_KEY) || '[]')); } catch (e) { return new Set(); }
    }

    // "⚙ 의회" → { icon: '⚙', label: '의회' } — 첫 토큰이 글자(한글/영문/숫자)가 아니면 아이콘으로 본다
    function splitIcon(text) {
        const t = text.replace(/\s+/g, ' ').trim();
        const m = t.match(/^(\S+)\s+(.+)$/);
        if (m && !/[\p{L}\p{N}]/u.test(m[1])) return { icon: m[1], label: m[2] };
        return { icon: t.charAt(0), label: t };
    }

    const hiddenNow = btn => isHidden(btn);
    function isHidden(btn) {
        return btn.hidden || getComputedStyle(btn).display === 'none';
    }

    function mainKeyOf(btn) {
        const m = (btn.getAttribute('onclick') || '').match(/switchMainTab\('([^']+)'\)/);
        return m ? m[1] : btn.id.replace(/^mainTab/, '').toLowerCase();
    }

    function build() {
        const controls = document.querySelector('body > .controls');
        const mainBtns = Array.from(document.querySelectorAll('.main-tab-container .main-tab-btn'));
        if (!controls || !mainBtns.length) return;

        const nav = document.createElement('nav');
        nav.className = 'side-nav';
        nav.id = 'sideNav';
        nav.setAttribute('aria-label', i18n('sim.sidenav.10'));
        // 바깥 nav가 자리(폭)를 잡고 보이는 판(.mn-panel)이 그 안을 채운다 — 접기 · 펴기는 nav의 폭을 움직인다 (applyCollapsed)
        nav.innerHTML = `<div class="mn-panel">
            <div class="mn-head">
                <div class="mn-brand">
                    <div class="mn-brand-title">Ministry of Interior</div>
                    <div class="mn-brand-sub" id="mnNationName"></div>
                </div>
                <button type="button" class="mn-collapse" id="mnCollapseBtn" title="${escapeHtmlText(i18n('sim.sidenav.11'))}" aria-label="${escapeHtmlText(i18n('sim.sidenav.11'))}">
                    <svg data-px="sidebar" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="7.5" y1="3.5" x2="7.5" y2="16.5" stroke="currentColor" stroke-width="1.5"/></svg>
                </button>
            </div>
            <div class="mn-search" role="search">
                <svg data-px="search" class="mn-search-icon" viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.7"/><line x1="12.6" y1="12.6" x2="17" y2="17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>
                <input type="search" id="mnSearchInput" placeholder="${escapeHtmlText(i18n('sim.sidenav.12'))}" autocomplete="off" spellcheck="false" aria-label="${escapeHtmlText(i18n('sim.sidenav.13'))}" aria-controls="mnSearchResults">
                <div class="mn-search-results" id="mnSearchResults" role="listbox" hidden></div>
            </div>
            <div class="mn-groups" id="mnGroups"></div></div>`;
        document.body.insertBefore(nav, controls);

        const title = document.createElement('div');
        title.className = 'mn-section-title';
        title.id = 'mnSectionTitle';
        controls.insertBefore(title, controls.firstChild);

        const groupsEl = nav.querySelector('#mnGroups');
        const closed = closedGroups();
        const groups = mainBtns.map(mainBtn => {
            const key = mainKeyOf(mainBtn);
            const content = document.getElementById('mainContent' + key.charAt(0).toUpperCase() + key.slice(1));
            const subContainer = content ? content.querySelector(':scope > .sub-tab-container') : null;
            const subBtns = subContainer ? Array.from(subContainer.querySelectorAll('.sub-tab-btn')) : [];

            const g = document.createElement('div');
            g.className = 'mn-group' + (closed.has(key) ? ' closed' : '');
            g.dataset.main = key;
            g.dataset.tone = GROUP_TONES[key] || 'info';
            g.innerHTML = `
                <button type="button" class="mn-group-head">
                    <span class="mn-icon"></span><span class="mn-label"></span>
                    <svg data-px="chevron-up" class="mn-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
                <div class="mn-items"></div>`;
            const head = g.querySelector('.mn-group-head');
            const itemsEl = g.querySelector('.mn-items');
            const items = subBtns.map(subBtn => {
                const it = document.createElement('button');
                it.type = 'button';
                it.className = 'mn-item';
                it.dataset.tipWhen = 'collapsed'; // 접혀서 점일 때만 이름표
                it.innerHTML = '<span class="mn-dot" aria-hidden="true"></span><span class="mn-text"></span>';
                // switchSubTab은 메인 탭도 함께 연다 — 메인 탭을 먼저 누르면 마지막에 보던 화면까지 그려 두 번 그린다
                const both = /^\s*switchSubTab\(/.test(subBtn.getAttribute('onclick') || '');
                const show = () => { if (!both && !mainBtn.classList.contains('active')) mainBtn.click(); subBtn.click(); };
                if (!VIEWS[subBtn.id]) { it.addEventListener('click', show); itemsEl.appendChild(it); return { el: it, src: subBtn }; }
                const f = subFolder(it, subBtn, show);
                it.addEventListener('click', e => {
                    if (f.wrap.classList.contains('single')) { show(); return; } // 화면이 하나뿐이면 보통 항목처럼
                    if (e.target.closest('.mn-fold') || f.on) { f.set(f.closed()); return; }
                    show(); f.set(true);
                });
                itemsEl.appendChild(f.wrap);
                return { el: it, src: subBtn, f };
            });
            head.dataset.tipWhen = 'collapsed'; // 접혔을 때만 묶음 이름
            head.addEventListener('click', () => {
                // 하위 항목이 없는 메뉴는 바로 이동. 나머지는 펼친 사이드바에선 목록을, 접힌 사이드바에선 점을 여닫는다 (같은 상태)
                if (!items.length) { mainBtn.click(); return; }
                toggleGroup(g, key);
            });
            const dirs = (TAB_DIRS[key] || []).map(def => tabDir(key, def, items, itemsEl)).filter(Boolean);
            groupsEl.appendChild(g);
            return { key, g, head, mainBtn, items, dirs };
        });

        // ── 이 화면에 없는 기능을 제자리에 잠긴 항목 · 그룹으로 ──
        const hasBtn = id => !!document.getElementById(id);
        const placeAfter = (parent, el, ref) => { if (ref && ref.parentElement === parent) parent.insertBefore(el, ref.nextSibling); else parent.appendChild(el); };
        FULL_MENU.groups.forEach(fg => {
            if (groups.some(grp => grp.key === fg.key)) return;
            const g = document.createElement('div');
            g.className = 'mn-group mn-group-locked' + (!fg.items || closed.has(fg.key) ? ' closed' : '');
            g.dataset.main = fg.key;
            g.dataset.tone = GROUP_TONES[fg.key] || 'info';
            g.innerHTML = `
                <button type="button" class="mn-group-head" title="${escapeHtmlText(i18n('sim.sidenav.opensIn', { label: fg.label, ver: fg.ver }))}">
                    <span class="mn-icon"></span><span class="mn-label"></span><span class="mn-lock-badge" title="${escapeHtmlText(i18n('sim.sidenav.14'))}">${LOCK_SVG}<span class="mn-lock-ver">${fg.ver}</span></span>${fg.items ? '<svg data-px="chevron-up" class="mn-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}
                </button>
                <div class="mn-items"></div>`;
            g.querySelector('.mn-icon').textContent = fg.icon;
            g.querySelector('.mn-label').textContent = fg.label;
            // 항목이 있는 잠긴 그룹(세계)은 다른 그룹처럼 머리를 눌러 접고 펴고, 🔒 버전 표시를 누르면 안내 — 항목이 없으면(경제) 머리를 누르면 안내
            g.querySelector('.mn-group-head').dataset.tipWhen = 'collapsed';
            g.querySelector('.mn-group-head').addEventListener('click', e => {
                if (!fg.items || e.target.closest('.mn-lock-badge')) { lockedInfo(fg.label, fg.ver); return; }
                toggleGroup(g, fg.key);
            });
            (fg.items || []).forEach(([id, label]) => { const it = lockedItem(label, fg.ver, id); it.dataset.lockedId = id; g.querySelector('.mn-items').appendChild(it); });
            const ref = groupsEl.querySelector(`:scope > .mn-group[data-main="${fg.after}"]`);
            placeAfter(groupsEl, g, ref);
        });
        FULL_MENU.items.forEach(fi => {
            if (hasBtn(fi.id)) return;
            const grp = groups.find(x => x.key === fi.main);
            if (!grp) return;
            const itemsEl = grp.g.querySelector('.mn-items');
            const it = lockedItem(fi.label, fi.ver, fi.id);
            it.dataset.lockedId = fi.id;
            const real = grp.items.find(x => x.src.id === fi.after);
            placeAfter(itemsEl, it, real ? (real.dir || real.f || { wrap: real.el }).wrap : itemsEl.querySelector(`[data-locked-id="${fi.after}"]`));
        });

        setupSearch(nav, groups);

        // 간단 / 전체 — 세이브마다 따로 (js/main.js menuMode). 처음 값은 시작하기 창에서 고르고(js/new-save.js), 게임 안에서는 설정 › 진행 · 연출의 "이 게임"에서 바꾼다. 사이드바에는 간단일 때만 맨 아래에 "전체 보기"가 있다
        const more = document.createElement('button');
        more.type = 'button'; more.className = 'mn-more';
        groupsEl.appendChild(more);
        const setMode = m => { changeSaveView({ menuMode: m }); sync(); };
        const mode = () => menuMode;
        more.addEventListener('click', () => { setMode('full'); (nav.querySelector('.mn-item.active') || nav.querySelector('#mnSearchInput')).focus(); });
        document.addEventListener('hemi-tutorial', () => scheduleSync());

        const nationSrc = document.getElementById('nationNameDisp');
        const nationDst = nav.querySelector('#mnNationName');

        function sync() {
            // 숨김 여부는 쓰기 전에 한꺼번에 읽는다 — 읽고 쓰기를 번갈아 하면 항목 수만큼 스타일을 다시 계산한다
            const seenHidden = new Map(), isHidden = b => { let v = seenHidden.get(b); if (v === undefined) seenHidden.set(b, v = hiddenNow(b)); return v; };
            groups.forEach(grp => { isHidden(grp.mainBtn); grp.items.forEach(m => { m.hid = isHidden(m.src); }); });
            const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
            let activeGroup = null, activeDir = '', activeItem = null, activeView = '', tuckedN = 0;
            simple = mode() === 'simple' && !inTutorial();
            nav.classList.toggle('mn-simple', simple);
            groups.forEach(grp => {
                const { icon, label } = splitIcon(grp.mainBtn.textContent);
                put(grp.head.querySelector('.mn-icon'), icon);
                put(grp.head.querySelector('.mn-label'), label);
                grp.head.title = label;
                const isActive = grp.mainBtn.classList.contains('active');
                grp.g.classList.toggle('active', isActive);
                const gone = isHidden(grp.mainBtn);
                // 보고 있는 화면은 간단 메뉴에 없어도 남겨 어디인지 알 수 있게 한다
                grp.items.forEach(m => { m.off = simple && !!SIMPLE[grp.key] && !SIMPLE[grp.key].includes(m.src.id) && !(isActive && m.src.classList.contains('active')); if (m.off && !gone && !isHidden(m.src)) tuckedN++; });
                // 간단 메뉴에서 보일 항목이 없는 묶음은 통째로 숨긴다 (항목이 원래 없는 묶음 · 지금 보는 묶음은 그대로)
                grp.g.style.display = gone || (simple && !isActive && grp.items.length && grp.items.every(m => m.off || isHidden(m.src))) ? 'none' : '';
                if (isActive) activeGroup = label;
                grp.dirs.forEach(d => { d.solo = d.mem.filter(m => !isHidden(m.src) && !m.off).length === 1; }); // 이름 · 경로가 이것을 보고 정해진다
                grp.items.forEach(m => {
                    const { el, src, f } = m;
                    const text = m.name && !m.dir.solo ? m.name : src.textContent.replace(/\s+/g, ' ').trim();
                    // ⚠(부정선거)는 글꼴마다 기호 위치가 달라 위로 뜨므로, 글자 대신 가운데 맞춘 경고 아이콘을 그린다
                    const tx = el.querySelector('.mn-text');
                    if (text.replace(/[\uFE0E\uFE0F]/g, '') === '⚠') {
                        if (el.dataset.icon !== 'warn') { tx.innerHTML = WARN_ICON; el.dataset.icon = 'warn'; }
                    } else {
                        if (tx.textContent !== text) tx.textContent = text;
                        delete el.dataset.icon;
                    }
                    el.title = text;
                    (f ? f.wrap : el).style.display = isHidden(src) || m.off ? 'none' : '';
                    el.disabled = src.disabled;
                    el.classList.toggle('danger', src.classList.contains('sub-tab-btn-danger'));
                    const on = isActive && src.classList.contains('active');
                    if (on) activeItem = text;
                    if (m.dir) { m.on = on; if (on && !m.dir.solo) activeDir = m.dir.label; if (!f) return; }
                    if (!f) { el.classList.toggle('active', on); return; }
                    // 다른 곳에서 이 화면으로 왔으면 폴더를 펼쳐 어디인지 보인다
                    const came = on && !f.on; f.on = on;
                    const view = f.sync(on); if (on) activeView = view;
                    if (came) f.set(true);
                });
                grp.dirs.forEach(d => d.sync());
            });
            more.hidden = !simple || !tuckedN;
            const moreText = i18n('sim.sidenav.more', { n: tuckedN }); if (more.textContent !== moreText) more.textContent = moreText;
            title.innerHTML = '';
            // 라이트/다크에서 사이드바를 접으면 머리의 국가명이 안 보이므로, 경로 맨 앞에 국가명을 붙인다 (CSS로 그때만 표시)
            const nationName = nationSrc ? nationSrc.textContent.trim() : '';
            if (nationName && activeGroup) {
                const n = document.createElement('span'); n.className = 'mn-crumb mn-crumb-nation'; n.textContent = nationName;
                const sep0 = document.createElement('span'); sep0.className = 'mn-crumb-sep mn-crumb-nation'; sep0.textContent = '›';
                title.append(n, sep0);
            }
            if (activeGroup) {
                const a = document.createElement('span'); a.className = 'mn-crumb'; a.textContent = activeGroup;
                title.appendChild(a);
                if (activeItem) {
                    const sep = document.createElement('span'); sep.className = 'mn-crumb-sep'; sep.textContent = '›';
                    if (activeDir) { const s = sep.cloneNode(true), d = document.createElement('span'); d.className = 'mn-crumb'; d.textContent = activeDir; title.append(s, d); }
                    const b = document.createElement('span'); b.className = activeView ? 'mn-crumb' : 'mn-crumb-current'; b.textContent = activeItem;
                    title.append(sep, b);
                    if (activeView) { const s2 = sep.cloneNode(true), c = document.createElement('span'); c.className = 'mn-crumb-current'; c.textContent = activeView; title.append(s2, c); }
                }
            }
            if (nationSrc) put(nationDst, nationSrc.textContent.trim());
        }

        let scheduled = false;
        function scheduleSync() {
            if (scheduled) return;
            scheduled = true;
            requestAnimationFrame(() => { scheduled = false; sync(); });
        }
        refresh = scheduleSync;
        const observer = new MutationObserver(scheduleSync);
        const opts = { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'disabled'], childList: true, characterData: true, subtree: true };
        observer.observe(document.querySelector('.main-tab-container'), opts);
        groups.forEach(grp => grp.items[0] && observer.observe(grp.items[0].src.parentElement, opts));
        if (nationSrc) observer.observe(nationSrc, { childList: true, characterData: true, subtree: true });

        const collapseBtn = nav.querySelector('#mnCollapseBtn');
        let navAnim = null;
        // 접기 · 펴기 — 사이드바의 폭을 실제로 움직여, 오른쪽 시각 화면이 같은 곡선으로 매끄럽게 넓어지고 좁아진다 (조작 패널은 폭이 고정이라 옆으로만 움직임).
        // 접기: 글자가 먼저 사라지고(CSS) 폭이 줄어든다. 펴기: 폭이 먼저 늘고 글자가 나타난다(CSS).
        // 움직이는 동안(body.side-nav-moving) 캔버스는 이미지처럼 늘어나고, 다시 그리기는 끝난 뒤 한 번 (js/main.js canvasResizeObserver · js/economycharts.js)
        function applyCollapsed(on, animate) {
            const was = document.body.classList.contains('side-nav-collapsed');
            const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            animate = animate && was !== on && !reduce && nav.offsetParent !== null && typeof nav.animate === 'function';
            const fromW = nav.getBoundingClientRect().width; // 움직이는 중에 다시 누르면 지금 폭에서 이어 간다
            if (navAnim) { navAnim.cancel(); navAnim = null; }
            // 펼칠 때 항목의 강조 상자 · 선도 글자와 함께(폭이 다 늘어난 뒤) 나타나게 — 상태를 바꾸기 전에 붙여야 그 지연이 이번 전환에 쓰인다
            document.body.classList.toggle('side-nav-moving', animate);
            document.body.classList.toggle('side-nav-collapsed', on);
            safeSet(COLLAPSE_KEY, on ? '1' : '0');
            if (!animate) return;
            const toW = nav.getBoundingClientRect().width;
            const mine = navAnim = nav.animate([{ flexBasis: fromW + 'px' }, { flexBasis: toW + 'px' }],
                { duration: 260, delay: on ? 40 : 0, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'backwards' });
            mine.finished.then(() => {
                if (navAnim !== mine) return;
                window.dispatchEvent(new Event('hemi-side-nav-settled'));
                setTimeout(() => { if (navAnim === mine) { navAnim = null; document.body.classList.remove('side-nav-moving'); } }, 140);
            }).catch(() => {});
        }
        collapseBtn.addEventListener('click', () => applyCollapsed(!document.body.classList.contains('side-nav-collapsed'), true));
        applyCollapsed(safeGet(COLLAPSE_KEY) === '1', false);
        // 접힌 상태에서 검색 아이콘을 누르면 펼치고 검색
        nav.querySelector('#mnSearchInput').addEventListener('mousedown', e => {
            if (!document.body.classList.contains('side-nav-collapsed')) return;
            e.preventDefault();
            applyCollapsed(false, true);
            setTimeout(() => nav.querySelector('#mnSearchInput').focus(), 240);
        });

        document.body.classList.add('has-side-nav');
        sync();
    }

    // ===== 기능 검색 — 사이드바 맨 위. 메뉴 이름 · 각 탭 안의 글자(제목 · 이름표 · 버튼) · 아래 동의어로 찾고, 고르면 그 탭을 열어 찾은 곳을 잠깐 표시 =====
    // 예: "선거인단" → 선거 › 선거 제도 (그 탭의 "선거인단제" 버튼). 잠긴(다음 업데이트) 기능은 🔒와 열리는 버전으로
    // 화면에 글자로 없는 기능 · 다른 이름으로 부르는 것 — 탭 버튼 id: [찾을 말 …]
    const SEARCH_ALIASES = {
        subTabAssembly: ['의회 설정', '의장석', '의장', '부의장', '의장단', '반원 중앙', '집권 세력 강조'], subTabIdeology: ['이념', '서브 이념', '정치 성향'],
        subTabParty: ['파벌', '합당', '분당', '신당', '당수', '창당', '해산', '활동 금지', '정당 로고', '원내대표'],
        subTabSettings: ['의회 구성', '원 구성', '의석 수', '반원', '좌석', '양원제', '삼원제', '단원제', '하원', '상원', '의회 이름'],
        subTabCoalition: ['연정', '여당', '야당', '집권', '각외협력', '공동교섭단체'], subTabMembers: ['지역구 의원', '당선자', '의원 이름'], subTabList: ['비례대표 명단', '비례 명단'],
        subTabTimeline: ['세력 변화', '타임라인', '정당 역사', '계보도', '당명 변경'], subTabWikibox: ['위키 틀', '나무위키', '원내 구성'],
        subTabBill: ['법안', '발의', '조항', '개정안'], subTabCommittee: ['상임위원회', '위원회 심사', '위원장'], subTabTable: ['상정', '직권상정', '안건'],
        subTabVote: ['표결', '본회의', '찬성', '반대', '기권'], subTabSiege: ['공성전', '봉쇄 돌파', '의장석 점거', '몸싸움', '국회선진화법', '경호권'],
        subTabArchive: ['표결 기록'], subTabLawbook: ['법령', '법률', '법령집'], subTabConstitution: ['헌법', '개헌', '헌법 개정'],
        elecSubTabOverview: ['여론 종합', '시민 이민자'], elecSubTabIssues: ['이슈', '사건', '사고', '재난', '현안', '대처', '행동 연동', '정당 성향'], elecSubTabTendency: ['지역구 - 시민', '성향', '지역구 성향', '권역 성향'], elecSubTabProb: ['지지율 - 시민', '지지율', '봉쇄조항', '연동형', '병립형', '무당파', '오차', '비례대표 방식'],
        elecSubTabMtendency: ['이민자 성향'], elecSubTabMprob: ['이민자 지지율'],
        subTabElecPresidential: ['대선', '대통령 선거', '결선투표', '총리 직선'], subTabElecGeneral: ['총선', '개표', '보궐선거', '의회 반영'],
        subTabElecLocal: ['지선', '지방선거', '단체장', '시장', '도지사', '현직 단체장', '지방자치'], subTabReferendum: ['국민투표', '찬반 투표'],
        subTabElecSettings: ['선거인단', '선거 제도', '선거 방식', '방식', '결선투표', '이민자 투표권', '총리 직선', '기준 원'],
        subTabElecCandidates: ['후보', '후보 단일화', '단일화', '후보 설정', '대선 후보', '총리 후보'],
        subTabElecRecord: ['선거 기록', '지난 선거'], subTabFraud: ['부정선거', '선거 조작', '조작'],
        subTabSystem: ['내각 설정', '정부 형태', '대통령제', '의원내각제', '이원집정부제', '입헌군주제', '집단지도체제', '거부권 주체', '비상 권한 주체', '계엄령 권한', '숨겨진 정부 형태', '직책 이름'],
        subTabPresident: ['대통령', '국가원수', '계엄령 선포', '비상사태 선포', '의회 해산'], subTabPm: ['총리', '불신임', '부총리', '총리 임명'],
        subTabCabinetmembers: ['장관', '국무위원', '내각 구성원'], subTabSign: ['서명', '거부권 행사'], subTabCouncil: ['국무회의', '국무회의 의결'], subTabCouncilArchive: ['국무회의 기록'],
        subTabMilitary: ['군부', '군 지휘부', '장성', '참모총장', '국방부 장관', '군 소속', '육군', '해군', '공군', '해병대', '충성도'],
        subTabCoup: ['쿠데타', '군정', '민정 이양', '역쿠데타', '친위 쿠데타', '계엄'], subTabRevolution: ['혁명', '당-국가 체제', '공산주의 혁명', '민주 혁명', '국호 교체', '선거인단 설정'],
        subTabRoyal: ['왕실', '왕정복고', '전제군주정', '왕위 계승', '왕가', '공화 혁명'],
        subTabSymbol: ['국기', '국호', '국가 이름', '상징', '나라 이름'], subTabTerritory: ['지역', '지역구', '지도', '인구', '시민 수', '이민자 수', '맵 프리셋', '지도 올리기'],
        subTabRegions: ['권역', '권역 지도'], subTabNationSettings: ['날짜', '연호', '회기', '다음 회기', '지역구 이름 표시'], subTabPeople: ['사람', '인물', '후보', '지역구 후보'],
        subTabUnrecovered: ['미수복', '영토 통일'], subTabVassals: ['종속국', '합병', '해방'], subTabRanking: ['국가 순위', '냉전'], subTabBlocs: ['진영'],
        elecSubTabArticles: ['기사', '신문', '언론', '보도', '뉴스'],
        subTabPartypol: ['당내 정치', '전당대회', '당수 선출', '경선', '당론', '징계', '제명', '복당', '탈당', '분당', '계보', '당비', '당원', '대의원', '결속도'],
        elecSubTabOutlets: ['언론사', '방송사', '통신사', '폐간', '언론 자유', '검열', '언론 통제', '정치 성향'],
        elecSubTabPolls: ['여론조사', '조사 기관', '표본', '오차범위', '후보 지지율'],
        elecSubTabMapproval: ['이민자 국정 지지율'],
        elecSubTabCivil: ['시민사회', '집회', '시위', '파업', '총파업', '농성', '행진', '시민단체', '노조', '노동조합', '학생회', '집회법', '노동법', '강제 해산', '정권 퇴진'],
        elecSubTabCampaigning: ['선거운동', '유세', '광고', '토론', '토론회', '공약', '선거 자금', '후원금'], subTabCompact: ['연정 협상', '신임공급', '합의서', '의제', '직책 배분', '신뢰도', '연정 붕괴'],
        subTabLocalgov: ['지방정부', '지방의회', '단체장', '조례', '교부금', '지방채', '자치도', '연방', '지역자치'], subTabPoliticians: ['정치인', '경력', '평판', '인지도', '호감도', '스캔들', '은퇴', '후임'],
        subTabSupreme: ['최고 법원', '대법원', '헌법재판소', '재판관', '사법부 독립', '재판'], subTabReview: ['위헌 심판', '헌법 재판', '정당 해산 심판', '위헌'], subTabImpeach: ['탄핵', '탄핵 소추', '파면', '직무 정지', '권한대행'],
        elecSubTabApproval: ['국정 지지율', '대통령 지지율', '총리 지지율', '내각 지지율', '여론 추이', '허니문'],
        subTabDecisions: ['결정', '이벤트', '모드', '스크립트 모드', '창작마당', '모딩', 'mod'],
    };
    // 탭이 아닌 곳 (위쪽 탭 바의 저장 · 설정 창)
    const SEARCH_ACTIONS = [
        { id: 'savePanel', label: '저장', get path() { return i18n('sim.sidenav.savePanel'); }, keys: ['저장', '세이브', '불러오기', '자동저장', '파일로 저장', '내보내기', '종합 프리셋', '지역구 프리셋', 'hemimap'], run: () => window.openSavePanel && window.openSavePanel() },
        { id: 'settingsPanel', label: '설정', get path() { return i18n('sim.sidenav.settingsPanel'); }, keys: ['설정', '테마', '다크 모드', '네온', '해상도', '전체 화면', '창 모드', '디버그 모드', '개발자 모드', '언어', '업데이트', '저장 위치'], run: () => window.openSettingsPanel && window.openSettingsPanel() },
    ];
    // 찾을 말 — 한국어 그대로에 지금 언어의 동의어(sim.sidenav.alias.<id> — "|"로 나눈 목록)도 더한다 (영어 화면에서도 영어로 찾히게)
    const withTr = (id, list) => { const k = 'sim.sidenav.alias.' + id; if (!window.HemiLang || !HemiLang.has(k)) return list; return [...new Set([...list, ...String(i18n(k)).split('|').map(x => x.trim()).filter(Boolean)])]; };
    const norm = s => String(s || '').toLowerCase().replace(/[\s·\-–—_/()[\]{}:,.!?'"「」『』…]+/g, '');
    function contentOf(btn) {
        const m = /^(?:subTab|elecSubTab)(.+)$/.exec(btn.id || ''); if (!m) return null;
        const x = m[1];
        return document.getElementById('content' + x) || document.getElementById('elecSub' + x) || document.getElementById('elecSub' + x.replace(/^M(?=[A-Z])/, ''));
    }
    // 탭 안의 짧은 글자 (제목 · 이름표 · 버튼 · 표 머리 · 접는 칸 제목) — 검색할 때마다 새로 모은다 (내용이 바뀌는 탭이 있어서)
    const TEXT_SEL = 'label, legend, summary, h2, h3, h4, h5, th, button, .settings-label, [class*="card-h"], [class*="-title"], [class*="section-title"]';
    function buildIndex(groups) {
        const out = [];
        groups.forEach(grp => {
            const gLabel = splitIcon(grp.mainBtn.textContent).label;
            if (isHidden(grp.mainBtn)) return;
            // 하위 항목이 없는 메뉴(예: 잠긴 경제)는 메뉴 자체로
            if (!grp.items.some(({ src }) => !isHidden(src))) out.push({ kind: 'menu', text: gLabel, path: gLabel, go: () => grp.mainBtn.click(), w: 3 });
            const help = grp.key === 'help'; // 도움말 글은 실제 기능 탭보다 뒤로
            const seenPanel = new Set();
            grp.dirs.forEach(d => { if (!d.solo && d.mem.some(m => !isHidden(m.src))) out.push({ kind: 'menu', text: d.label, path: `${gLabel} › ${d.label}`, go: () => { if (d.on) d.set(true); else d.head.click(); }, w: help ? 1 : 2.5 }); });
            grp.items.forEach(({ src, f, dir, name }) => {
                if (isHidden(src)) return;
                const label = src.textContent.replace(/\s+/g, ' ').trim(); // ⚠(잠긴 부정선거)는 그대로 — 이름은 잠금을 풀어야 보임
                const inDir = dir && !dir.solo, path = [gLabel, inDir && dir.label, (inDir && name) || label].filter(Boolean).join(' › ');
                const go = () => { if (!grp.mainBtn.classList.contains('active')) grp.mainBtn.click(); src.click(); };
                const panel = contentOf(src);
                out.push({ kind: 'menu', text: label, path, go, panel, w: help ? 1 : 3 });
                if (f && f.views.list().length > 1) f.views.list().forEach(v => out.push({ kind: 'menu', text: v.label, path: `${path} › ${v.label}`, go: () => { f.views.go(v.id); go(); refresh(); }, panel, w: 2.5 }));
                out.push({ kind: 'menu', text: gLabel, path, go, panel, w: 0.5 });
                withTr(src.id, SEARCH_ALIASES[src.id] || []).forEach(k => out.push({ kind: 'alias', text: k, path, go, panel, w: 2 }));
                if (!panel || seenPanel.has(panel)) return;
                seenPanel.add(panel);
                const seen = new Set();
                panel.querySelectorAll(TEXT_SEL).forEach(el => {
                    if (el.closest('.sub-tab-container')) return;
                    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
                    if (t.length < 2 || t.length > 40 || seen.has(t)) return;
                    seen.add(t);
                    out.push({ kind: 'text', text: t, path, go, el, panel, w: help ? 0.2 : 1 });
                });
            });
        });
        // 다음 업데이트에서 열리는 기능 (잠긴 메뉴)
        document.querySelectorAll('#sideNav .mn-locked, #sideNav .mn-group-locked > .mn-group-head').forEach(l => {
            const label = (l.querySelector('.mn-locked-label, .mn-label') || l).textContent.trim();
            const ver = (l.querySelector('.mn-lock-ver') || {}).textContent || '';
            const id = l.dataset.lockedId;
            const path = i18n('sim.sidenav.15', { label, ver });
            const go = () => l.click();
            out.push({ kind: 'menu', text: label, path, go, w: 2, locked: true });
            withTr(id, SEARCH_ALIASES[id] || []).forEach(k => out.push({ kind: 'alias', text: k, path, go, w: 1.5, locked: true }));
        });
        SEARCH_ACTIONS.forEach(a => withTr(a.id, a.keys).forEach(k => out.push({ kind: 'alias', text: k, path: a.path, go: a.run, w: 1.5 })));
        return out;
    }
    function searchIndex(index, q) {
        const nq = norm(q); if (!nq) return [];
        const best = new Map(); // 같은 곳(경로)은 가장 잘 맞는 것 하나만
        index.forEach(e => {
            const nt = norm(e.text); if (!nt) return;
            let s = 0;
            if (nt === nq) s = 100; else if (nt.startsWith(nq)) s = 70; else if (nt.includes(nq)) s = 45; else if (nq.length >= 2 && nq.includes(nt) && nt.length >= 2) s = 25;
            if (!s) return;
            s += e.w * 6 - Math.min(10, Math.max(0, nt.length - nq.length) * 0.3) - (e.locked ? 8 : 0);
            const prev = best.get(e.path);
            if (!prev || s > prev.s) best.set(e.path, { ...e, s });
        });
        return [...best.values()].sort((a, b) => b.s - a.s).slice(0, 8);
    }
    function flash(el) {
        if (!el || !el.isConnected) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('mn-search-flash');
        setTimeout(() => el.classList.remove('mn-search-flash'), 1800);
    }
    function setupSearch(nav, groups) {
        const input = nav.querySelector('#mnSearchInput');
        const box = nav.querySelector('#mnSearchResults');
        let index = null, results = [], sel = 0;
        const close = () => { box.hidden = true; box.innerHTML = ''; results = []; };
        const pick = r => {
            if (!r) return;
            const q = norm(input.value);
            input.value = ''; close(); input.blur();
            r.go();
            // 찾은 곳 표시 — 글자로 찾았으면 그 요소, 메뉴 · 동의어로 찾았으면 그 탭 안에서 찾는 말이 든 첫 요소 (없으면 표시 안 함)
            setTimeout(() => {
                let el = r.kind === 'text' ? r.el : null;
                if (!el && r.panel && q) el = [...r.panel.querySelectorAll(TEXT_SEL)].find(x => !x.closest('.sub-tab-container') && norm(x.textContent).includes(q) && norm(x.textContent).length <= q.length + 30);
                flash(el);
            }, 150);
        };
        const render = () => {
            if (!results.length) { box.innerHTML = input.value.trim() ? `<div class="mn-search-empty">${escapeHtmlText(i18n('sim.sidenav.16'))}</div>` : ''; box.hidden = !input.value.trim(); return; }
            box.hidden = false;
            box.innerHTML = '';
            results.forEach((r, i) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'mn-search-item' + (i === sel ? ' sel' : '') + (r.locked ? ' locked' : '');
                b.setAttribute('role', 'option');
                const p = document.createElement('span'); p.className = 'mn-search-path'; p.textContent = r.path;
                b.appendChild(p);
                if (norm(r.text) !== norm(r.path.split(' › ').pop())) { const m = document.createElement('span'); m.className = 'mn-search-match'; m.textContent = r.text; b.appendChild(m); }
                b.addEventListener('mousedown', e => { e.preventDefault(); pick(r); });
                box.appendChild(b);
            });
        };
        input.addEventListener('focus', () => { index = buildIndex(groups); if (input.value.trim()) { results = searchIndex(index, input.value); sel = 0; render(); } });
        input.addEventListener('input', () => { if (!index) index = buildIndex(groups); results = searchIndex(index, input.value); sel = 0; render(); });
        input.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (results.length) { sel = (sel + 1) % results.length; render(); } }
            else if (e.key === 'ArrowUp') { e.preventDefault(); if (results.length) { sel = (sel - 1 + results.length) % results.length; render(); } }
            else if (e.key === 'Enter') { e.preventDefault(); pick(results[sel]); }
            else if (e.key === 'Escape') { input.value = ''; close(); input.blur(); }
        });
        input.addEventListener('blur', () => setTimeout(close, 150));
        // Ctrl/⌘ + K — 어디서든 검색창으로 (사이드바를 접어 두었으면 펼침)
        document.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k' && document.body.classList.contains('has-side-nav')) {
                e.preventDefault();
                if (document.body.classList.contains('side-nav-collapsed')) nav.querySelector('#mnCollapseBtn').click();
                input.focus(); input.select();
            }
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
    else build();
})();
