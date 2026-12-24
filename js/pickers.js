// ===== 고르기 칸 목록 · 색 고르는 창 · 달력 =====
// <select> · <input type="color"> · <input type="date">를 누르면 브라우저 기본 창 대신 우리 창을 연다. 모양은 css/controls.css의 .hemi-pop.
//  - 화면 코드는 그대로 둔다: 값을 바꾸고 원래 요소에 input · change를 보내므로 onchange · addEventListener가 그대로 받는다
//  - 기본 창처럼 앱에는 안 보인다: 창 안의 누르기 · 키 · 포커스는 window 맨 앞에서 받아 처리하고 넘기지 않는다
//    (바깥 누르기로 닫히는 카드 · 튜토리얼의 막기 · 실행 취소 묶음 · Esc가 창 뒤로 새지 않게)
//  - 창이 열린 사이 화면이 다시 그려져 요소가 바뀌면, 속성이 같은 새 요소로 이어 붙는다. 없으면 닫는다
//  - 치면서 고르는 칸(<input list="…"> + <datalist>)도 우리 목록을 연다. 기본 목록이 뜨지 않게 list 속성을 data-hemi-list로 옮겨 둔다
//  - 여러 줄 목록(<select multiple>, size)은 그대로 둔다
// head에서 다른 스크립트보다 먼저 읽는다 (window 캡처 순서).
(function () {
    'use strict';
    if (window.HemiPickers) return;
    const tr = (k, fallback) => { const v = typeof window.i18n === 'function' ? window.i18n(k) : k; return v === k ? fallback : v; };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    let pop = null; // 열린 창 { kind, el, box, ... }

    // ---- 원래 요소 찾기 (다시 그려졌을 때) ----
    const signature = el => el.tagName + [...el.attributes].filter(a => !/^(value|style|class|disabled|list|autocomplete|aria-.*|data-hemi.*)$/.test(a.name)).map(a => `|${a.name}=${a.value}`).sort().join('');
    const alike = sig => [...document.getElementsByTagName(sig.split('|')[0])].filter(e => signature(e) === sig);
    function attached() {
        if (pop.el.isConnected) return pop.el.getClientRects().length > 0;
        const list = alike(pop.sig);
        if (list.length !== pop.count || !list[pop.nth] || list[pop.nth].disabled) return false;
        pop.el = list[pop.nth];
        if (pop.rebind) pop.rebind();
        place();
        return true;
    }
    const send = (...types) => types.forEach(t => { if (pop && !pop.el.isConnected && !attached()) return; const el = pop ? pop.el : null; if (el) el.dispatchEvent(new Event(t, { bubbles: true })); });

    // ---- 열기 · 닫기 · 자리 ----
    function open(kind, el, box, extra) {
        close();
        const sig = signature(el), same = alike(sig), cs = getComputedStyle(kind === 'list' || kind === 'suggest' ? el : el.parentElement); // 색 칸 자신은 글꼴이 브라우저 기본값일 수 있다
        box.classList.add('hemi-pop', 'hemi-pop-' + kind);
        box.setAttribute('popover', 'manual'); box.setAttribute('data-undo-ignore', '');
        box.style.fontFamily = cs.fontFamily;
        pop = { kind, el, box, sig, nth: same.indexOf(el), count: same.length, at: performance.now(), ...extra };
        if (window.HemiTip) window.HemiTip.hide();
        document.body.appendChild(box);
        if (box.showPopover) box.showPopover(); // 맨 위 층 — 어떤 창 위에서도 보인다
        place();
        el.setAttribute('aria-expanded', 'true');
        pop.timer = setInterval(() => { if (pop && !attached()) close(); }, 200);
    }
    function place() {
        const r = pop.el.getBoundingClientRect(), b = pop.box, vw = document.documentElement.clientWidth, vh = window.innerHeight, GAP = 4, EDGE = 8;
        if (pop.list) b.style.minWidth = Math.min(r.width, vw - EDGE * 2) + 'px';
        const list = pop.list, below = vh - r.bottom - GAP - EDGE, above = r.top - GAP - EDGE;
        if (list) list.style.maxHeight = '';
        const want = b.offsetHeight, up = want > below && above > below;
        if (list) list.style.maxHeight = Math.max(80, Math.min(320, up ? above : below) - (want - list.offsetHeight)) + 'px';
        const h = b.offsetHeight;
        b.style.left = Math.round(clamp(r.left, EDGE, Math.max(EDGE, vw - EDGE - b.offsetWidth))) + 'px';
        b.style.top = Math.round(clamp(up ? r.top - GAP - h : r.bottom + GAP, EDGE, Math.max(EDGE, vh - EDGE - h))) + 'px';
        b.dataset.side = up ? 'top' : 'bottom';
    }
    // cancel이면 연 때의 값으로 되돌린다
    function close(cancel) {
        if (!pop) return;
        const p = pop;
        if (p.finish) p.finish(cancel);
        clearInterval(p.timer);
        const inside = p.box.contains(document.activeElement);
        if (inside && p.el.isConnected) p.el.focus({ preventScroll: true });
        pop = null;
        p.el.removeAttribute('aria-expanded'); p.el.removeAttribute('aria-activedescendant');
        p.box.remove();
    }

    // ---- 고르기 칸 목록 ----
    function openList(el) {
        const box = make('div'), list = make('div', 'hemi-pop-list');
        list.setAttribute('role', 'listbox'); list.id = 'hemiPopList';
        box.style.fontSize = clamp(parseFloat(getComputedStyle(el).fontSize) || 14, 13, 17) + 'px';
        box.appendChild(list);
        let items = [], active = -1, typed = '', typedAt = 0;
        const fill = () => {
            list.textContent = ''; items = [];
            const row = (o, host) => {
                if (o.hidden) return;
                const d = make('div', 'hemi-pop-item'), text = make('span', 'hemi-pop-text', o.label || o.text || ' ');
                d.setAttribute('role', 'option'); d.id = 'hemiPopItem' + o.index; d.o = o;
                if (o.disabled || (o.parentElement.tagName === 'OPTGROUP' && o.parentElement.disabled)) d.setAttribute('aria-disabled', 'true');
                d.setAttribute('aria-selected', String(o.index === pop.el.selectedIndex));
                if (o.style.color) text.style.setProperty('color', o.style.color, 'important');
                if (o.style.fontFamily) text.style.fontFamily = o.style.fontFamily;
                d.appendChild(text); host.appendChild(d); items.push(d);
            };
            [...pop.el.children].forEach(c => {
                if (c.tagName === 'OPTGROUP') { list.appendChild(make('div', 'hemi-pop-group', c.label)); [...c.children].forEach(o => row(o, list)); }
                else if (c.tagName === 'OPTION') row(c, list);
            });
            if (!items.length) list.appendChild(make('div', 'hemi-pop-group', tr('common.noResults', '-')));
        };
        const usable = i => items[i] && items[i].getAttribute('aria-disabled') !== 'true';
        const mark = (i, scroll) => {
            if (!usable(i)) return;
            items[active]?.classList.remove('on'); active = i; items[i].classList.add('on');
            pop.el.setAttribute('aria-activedescendant', items[i].id);
            if (scroll) items[i].scrollIntoView({ block: 'nearest' });
        };
        const move = (from, step) => { for (let i = from; i >= 0 && i < items.length; i += step) if (usable(i)) { mark(i, true); return; } };
        const choose = i => {
            if (!usable(i)) return;
            const o = items[i].o, value = o.value, sel = pop.el;
            let at = o.isConnected && o.closest('select') === sel ? o.index : [...sel.options].findIndex(x => x.value === value && x.text === o.text);
            const changed = at >= 0 && at !== sel.selectedIndex;
            sel.focus({ preventScroll: true });
            close();
            if (!changed) return;
            sel.selectedIndex = at;
            sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const itemAt = e => items.indexOf(e.target.closest?.('.hemi-pop-item'));
        let pressed = false;
        const start = () => { const i = items.findIndex(d => d.o.index === pop.el.selectedIndex); mark(i, false); if (i >= 0) list.scrollTop = items[i].offsetTop - list.clientHeight / 2 + items[i].offsetHeight / 2; };
        const signatureOf = () => pop.el.innerHTML;
        open('list', el, box, {
            list,
            rebind() { const v = items[active]?.o.value; if (signatureOf() !== pop.html) { fill(); active = -1; pop.html = signatureOf(); mark(items.findIndex(d => d.o.value === v), true); } },
            pointer(e) {
                if (e.type === 'pointermove') { const i = itemAt(e); if (i >= 0 && i !== active) mark(i); }
                else if (e.type === 'pointerdown') pressed = true;
                else if (e.type === 'mousedown') e.preventDefault();                                             // 포커스는 원래 칸에
                else if (e.type === 'click' || (e.type === 'pointerup' && !pressed && performance.now() - pop.at > 250)) choose(itemAt(e)); // 누른 채 끌어 와서 떼도 고른다
            },
            key(e) {
                const k = e.key;
                if (k === 'Escape') close();
                else if (k === 'Enter' || (k === ' ' && !(typed && performance.now() - typedAt < 700))) { if (active >= 0) choose(active); else close(); }
                else if (k === 'Tab') { if (active >= 0) choose(active); else close(); return; }
                else if (e.altKey && /^Arrow(Up|Down)$/.test(k)) choose(active);
                else if (k === 'ArrowDown') move(active + 1, 1);
                else if (k === 'ArrowUp') move(active < 0 ? items.length - 1 : active - 1, -1);
                else if (k === 'Home' || k === 'PageUp') move(k === 'Home' ? 0 : Math.max(0, active - 8), 1);
                else if (k === 'End' || k === 'PageDown') move(k === 'End' ? items.length - 1 : Math.min(items.length - 1, active + 8), -1);
                else if (k.length === 1 && !e.ctrlKey && !e.metaKey) { // 글자로 찾기
                    const now = performance.now(); typed = now - typedAt < 700 ? typed + k : k; typedAt = now;
                    const same = [...typed].every(c => c === typed[0]), q = (same ? typed[0] : typed).toLowerCase(), from = same ? active + 1 : Math.max(0, active);
                    for (let n = 0; n < items.length; n++) { const i = (from + n) % items.length; if (usable(i) && items[i].textContent.trim().toLowerCase().startsWith(q)) { mark(i, true); break; } }
                } else return;
                e.preventDefault();
            },
        });
        fill(); pop.html = signatureOf(); place(); start();
        el.setAttribute('aria-controls', list.id);
    }

    // ---- 치면서 고르는 칸의 목록 ---- 포커스는 칸에 두고, 치는 글자가 든 것만 추린다. 고르지 않고 직접 쓴 글자도 그대로 쓴다
    const MOST = 100; // 한 번에 보이는 줄 (인물 이름처럼 수천 개일 수 있다 — 더 치면 좁혀진다)
    const optionsOf = el => [...(document.getElementById(el.dataset.hemiList)?.options || [])].filter(o => o.value && !o.disabled).map(o => ({ value: o.value, label: o.label || o.value }));
    const matches = (el, q) => { q = q.trim().toLowerCase(); const all = optionsOf(el); return q ? all.filter(o => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)) : all; };
    function openSuggest(el, q) {
        if (!matches(el, q).length) return;
        const box = make('div'), list = make('div', 'hemi-pop-list');
        list.setAttribute('role', 'listbox'); list.id = 'hemiPopList';
        box.style.fontSize = clamp(parseFloat(getComputedStyle(el).fontSize) || 14, 13, 17) + 'px';
        box.appendChild(list);
        let items = [], active = -1;
        const fill = () => {
            list.textContent = ''; active = -1; pop.el.removeAttribute('aria-activedescendant');
            items = matches(pop.el, q).slice(0, MOST).map((o, i) => {
                const d = make('div', 'hemi-pop-item'); d.setAttribute('role', 'option'); d.id = 'hemiPopItem' + i; d.o = o;
                d.setAttribute('aria-selected', String(o.value === pop.el.value));
                d.appendChild(make('span', 'hemi-pop-text', o.label)); list.appendChild(d); return d;
            });
        };
        const mark = (i, scroll) => {
            if (!items[i]) return;
            items[active]?.classList.remove('on'); active = i; items[i].classList.add('on'); pop.el.setAttribute('aria-activedescendant', items[i].id);
            if (scroll) items[i].scrollIntoView({ block: 'nearest' });
        };
        const choose = i => {
            if (!items[i]) return;
            const value = items[i].o.value, inp = pop.el;
            inp.focus({ preventScroll: true }); close();
            if (inp.value === value) return;
            inp.value = value; inp.setSelectionRange?.(value.length, value.length);
            inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const itemAt = e => items.indexOf(e.target.closest?.('.hemi-pop-item'));
        open('suggest', el, box, {
            list,
            rebind() { own(pop.el); if (document.activeElement === document.body) pop.el.focus({ preventScroll: true }); fill(); if (!items.length) setTimeout(close); },
            typed() { q = pop.el.value; fill(); if (items.length) place(); else close(); },
            pointer(e) {
                if (e.type === 'pointermove') { const i = itemAt(e); if (i >= 0 && i !== active) mark(i); }
                else if (e.type === 'mousedown') e.preventDefault();
                else if (e.type === 'click') choose(itemAt(e));
            },
            // 목록이 쓴 키면 true — 나머지(글자 · 고르지 않은 Enter)는 원래 칸과 화면 코드가 받는다
            key(e) {
                const k = e.key;
                if (e.isComposing || e.keyCode === 229) return false; // 한글을 조합하는 중
                if (k === 'ArrowDown') mark(active + 1 < items.length ? active + 1 : 0, true);
                else if (k === 'ArrowUp') mark(active > 0 ? active - 1 : items.length - 1, true);
                else if (k === 'Escape') close();
                else if (k === 'Enter' && active >= 0) choose(active);
                else { if (k === 'Enter' || k === 'Tab') close(); return false; }
                e.preventDefault(); return true;
            },
        });
        fill(); place(); el.setAttribute('aria-controls', list.id);
        const at = items.findIndex(d => d.o.value === el.value); if (at >= 0) items[at].scrollIntoView({ block: 'nearest' });
    }

    // ---- 색 고르는 창 ----
    const BASIC = ['#e5484d', '#f97316', '#eab308', '#84cc16', '#16a34a', '#14b8a6', '#0ea5e9', '#2563eb', '#7c3aed', '#c026d3', '#ec4899', '#8b5e3c', '#ffffff', '#a1a1aa', '#52525b', '#000000'];
    const RECENT_KEY = 'hemiRecentColors';
    const recent = () => { try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter(c => /^#[0-9a-f]{6}$/.test(c)).slice(0, 8) : []; } catch (e) { return []; } };
    const toHsv = hex => {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
        const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return { h: h * 60, s: mx ? d / mx : 0, v: mx };
    };
    const toHex = ({ h, s, v }) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0'); }).join('');
    function openColor(el) {
        const first = /^#[0-9a-f]{6}$/i.test(el.value) ? el.value.toLowerCase() : '#000000';
        let c = toHsv(first), hex = first, raf = 0, dragging = false, sent = first;
        const box = make('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('common.color.title', 'Color'));
        const area = make('div', 'hemi-pop-sv'), dot = make('i'), hue = make('input', 'hemi-pop-hue'), line = make('div', 'hemi-pop-line'), chip = make('span', 'hemi-pop-chip'), text = make('input', 'hemi-pop-hex');
        area.tabIndex = 0; area.setAttribute('role', 'slider'); area.setAttribute('aria-label', tr('common.color.area', 'Saturation and brightness')); area.appendChild(dot);
        Object.assign(hue, { type: 'range', min: 0, max: 360, step: 1 }); hue.setAttribute('aria-label', tr('common.color.hue', 'Hue'));
        Object.assign(text, { type: 'text', maxLength: 7, spellcheck: false }); text.setAttribute('aria-label', '#RRGGBB');
        line.append(chip, text);
        let pick = null;
        if (window.EyeDropper) {
            pick = make('button', 'hemi-pop-drop'); pick.type = 'button'; pick.setAttribute('aria-label', tr('common.color.pick', 'Pick from screen'));
            pick.innerHTML = '<svg data-px="dropper" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M9 4.5 11.5 7M10 5.5 4 11.5 3 13l1.5-1 6-6zM9.8 3.8l1.7-1.7a1.7 1.7 0 0 1 2.4 2.4l-1.7 1.7z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"/></svg>';
            line.appendChild(pick);
        }
        const swatches = make('div', 'hemi-pop-swatches');
        const swatch = v => { const b = make('button'); b.type = 'button'; b.dataset.color = v; b.style.setProperty('--sw', v); b.setAttribute('aria-label', v); swatches.appendChild(b); };
        const used = recent(); BASIC.forEach(swatch);
        if (used.length) { swatches.appendChild(make('span', 'hemi-pop-cap', tr('common.color.recent', 'Recent'))); used.forEach(swatch); }
        box.append(area, hue, line, swatches);
        const draw = keepText => {
            box.style.setProperty('--h', c.h); box.style.setProperty('--now', hex); box.style.setProperty('--was', first);
            dot.style.left = c.s * 100 + '%'; dot.style.top = (1 - c.v) * 100 + '%';
            hue.value = c.h; if (!keepText) text.value = hex.toUpperCase();
            area.setAttribute('aria-valuetext', hex);
            swatches.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.color === hex));
        };
        const push = () => { raf = 0; if (!pop || pop.box !== box || sent === hex) return; if (!attached()) { close(); return; } sent = hex; pop.el.value = hex; send('input'); };
        const set = (next, keepText) => { c = next; hex = toHex(c); draw(keepText); if (!raf) raf = requestAnimationFrame(push); };
        const setHex = (v, keepText) => { const n = toHsv(v); if (!n.s || !n.v) n.h = c.h; c = n; hex = v; draw(keepText); if (!raf) raf = requestAnimationFrame(push); };
        const fromPoint = e => { const r = area.getBoundingClientRect(); set({ h: c.h, s: clamp((e.clientX - r.left) / r.width, 0, 1), v: 1 - clamp((e.clientY - r.top) / r.height, 0, 1) }); };
        const readText = () => { let v = text.value.trim().replace(/^#?/, '#').toLowerCase(); if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join(''); return /^#[0-9a-f]{6}$/.test(v) ? v : null; };
        open('color', el, box, {
            rebind() { pop.el.value = hex; },
            pointer(e) {
                if (e.type === 'pointerdown' && e.target.closest('.hemi-pop-sv')) { dragging = true; area.setPointerCapture(e.pointerId); fromPoint(e); }
                else if (e.type === 'pointermove' && dragging) fromPoint(e);
                else if (e.type === 'pointerup' || e.type === 'pointercancel') dragging = false;
                else if (e.type === 'click') {
                    const b = e.target.closest('[data-color]');
                    if (b) setHex(b.dataset.color);
                    else if (pick && e.target.closest('.hemi-pop-drop')) { pop.hold = true; new window.EyeDropper().open().then(r => { if (pop && pop.box === box) setHex(r.sRGBHex.toLowerCase()); }, () => { /* 취소 */ }).finally(() => { if (pop && pop.box === box) pop.hold = false; }); }
                }
            },
            input(e) {
                if (e.type !== 'input') return;
                if (e.target === hue) set({ ...c, h: +hue.value });
                else if (e.target === text) { const v = readText(); if (v && text.value.trim().replace('#', '').length === 6) setHex(v, true); }
            },
            key(e) {
                if (e.key === 'Escape') { e.preventDefault(); close(true); }
                else if (e.key === 'Enter' && e.target !== pick) { e.preventDefault(); const v = e.target === text ? readText() : e.target.dataset?.color; if (v) setHex(v); close(); } // 색칩 위에서는 그 색으로 끝낸다
                else if (e.key === 'Tab') { // 창 안에서만 돈다
                    const f = [...box.querySelectorAll('[tabindex], input, button')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
                } else if (e.target === area && /^Arrow/.test(e.key)) {
                    const d = e.shiftKey ? 0.1 : 0.01, x = e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0, y = e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0;
                    e.preventDefault(); set({ h: c.h, s: clamp(c.s + x, 0, 1), v: clamp(c.v + y, 0, 1) });
                }
            },
            finish(cancel) {
                cancelAnimationFrame(raf);
                if (!pop.el.isConnected && !attached()) return;
                if (cancel) hex = first;
                if (sent !== hex) { sent = hex; pop.el.value = hex; send('input'); }
                if (hex === first) return;
                try { localStorage.setItem(RECENT_KEY, JSON.stringify([hex, ...recent().filter(x => x !== hex && !BASIC.includes(x))].filter(x => !BASIC.includes(x)).slice(0, 8))); } catch (e) { /* 저장 못 해도 진행엔 지장 없음 */ }
                send('change');
            },
        });
        draw(); area.focus({ preventScroll: true });
    }

    // ---- 달력 ----
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    // 날은 번호로 다룬다 — 실제 달력이든 직접 만든 달력이든 같은 방법으로 (js/calendar.js)
    const iso = day => { const p = Cal().parts(day); return `${pad(p.y, 4)}-${pad(p.m)}-${pad(p.d)}`; };
    const Cal = () => window.HemiCalendar;
    const monthName = m => Cal().monthName(m) || (window.HemiLang && window.HemiLang.month ? window.HemiLang.month(m) : String(m));
    function openDate(el) {
        const C = Cal(), clampDay = (y, m, d) => { const p = C.clamp({ y, m, d }); return C.toDay(p.y, p.m, p.d); };
        const parse = s => { const m = /^(\d{4,})-(\d\d)-(\d\d)$/.exec(s || ''); return m && C.valid(+m[1], +m[2], +m[3]) ? C.toDay(+m[1], +m[2], +m[3]) : null; };
        const num = id => parseInt(document.getElementById(id)?.value, 10);
        const gy = num('nationDateYear'); // 비어 있으면 게임 날짜부터
        const now = new Date(), chosen = parse(el.value), min = el.min || '0001-01-01', max = el.max || '9999-99-99';
        let day = chosen ?? (gy >= 1 && gy <= 9999 ? clampDay(gy, num('nationDateMonth') || 1, num('nationDateDay') || 1) : clampDay(now.getFullYear(), now.getMonth() + 1, now.getDate()));
        const box = make('div'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('common.cal.title', 'Calendar'));
        const head = make('div', 'hemi-pop-calhead'), year = make('input', 'hemi-pop-year'), month = make('b'), grid = make('div', 'hemi-pop-days'), foot = make('div', 'hemi-pop-calfoot');
        const btn = (act, label, sign) => { const b = make('button', '', sign); b.type = 'button'; b.dataset.act = act; b.setAttribute('aria-label', label); return b; };
        Object.assign(year, { type: 'text', inputMode: 'numeric', maxLength: 4 }); year.setAttribute('aria-label', tr('common.cal.year', 'Year'));
        head.append(btn('y-', tr('common.cal.prevYear', 'Previous year'), '«'), btn('m-', tr('common.cal.prevMonth', 'Previous month'), '‹'), year, month, btn('m+', tr('common.cal.nextMonth', 'Next month'), '›'), btn('y+', tr('common.cal.nextYear', 'Next year'), '»'));
        grid.tabIndex = 0;
        if (!el.required) foot.append(btn('clear', tr('common.cal.clear', 'Clear'), tr('common.cal.clear', 'Clear')));
        box.append(head, grid); if (foot.children.length) box.append(foot);
        const draw = () => {
            const { y, m } = C.parts(day), week = C.week, wide = week > 10 ? 10 : week, first = C.toDay(y, m, 1), lead = week > 10 ? 0 : (((first + 4) % week) + week) % week, val = chosen != null && iso(chosen);
            const cells = C.custom ? Math.ceil((lead + C.dim(y, m)) / wide) * wide : 42;
            if (document.activeElement !== year) year.value = y; month.textContent = monthName(m); grid.textContent = '';
            grid.style.gridTemplateColumns = wide === 7 ? '' : `repeat(${wide}, 1fr)`;
            if (week === 7) tr('common.cal.week', 'Su Mo Tu We Th Fr Sa').split(' ').forEach(w => grid.appendChild(make('span', 'hemi-pop-week', w)));
            for (let k = 0; k < cells; k++) {
                const t = first - lead + k, p = C.parts(t), v = iso(t), b = make('button', '', p.d); b.type = 'button'; b.tabIndex = -1; b.dataset.day = v; b.setAttribute('aria-label', v);
                if (p.m !== m || p.y !== y) b.classList.add('out');
                if (v === val) b.classList.add('sel');
                if (t === day) b.classList.add('on');
                if (p.y < 1 || p.y > 9999 || v < min || v > max) b.disabled = true;
                grid.appendChild(b);
            }
        };
        const to = t => { const y = C.parts(t).y, v = iso(t); if (y < 1 || y > 9999) return; day = v < min ? parse(min) : v > max ? parse(max) : t; draw(); };
        const go = (y, m) => to(clampDay(y, m, C.parts(day).d));
        const by = (dy, dm, dd = 0) => { if (dd) { to(day + dd); return; } const p = C.parts(day), q = C.ofMonthIndex(C.monthIndex(p.y + dy, p.m) + dm); go(q.y, q.m); };
        const done = v => { const target = pop.el, changed = target.value !== v; close(); if (!changed) return; target.value = v; target.dispatchEvent(new Event('input', { bubbles: true })); target.dispatchEvent(new Event('change', { bubbles: true })); };
        open('date', el, box, {
            pointer(e) {
                if (e.type !== 'click') return;
                const b = e.target.closest('button'); if (!b || b.disabled) return;
                if (b.dataset.day) done(b.dataset.day);
                else ({ 'y-': () => by(-1, 0), 'y+': () => by(1, 0), 'm-': () => by(0, -1), 'm+': () => by(0, 1), clear: () => done('') })[b.dataset.act]();
            },
            input(e) { if (e.type === 'input' && e.target === year && +year.value >= 1) go(+year.value, C.parts(day).m); },
            key(e) {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -Math.min(10, C.week), ArrowDown: Math.min(10, C.week) }[e.key];
                if (e.key === 'Escape') { e.preventDefault(); close(); }
                else if (e.key === 'Tab') { const f = [year, grid, ...box.querySelectorAll('[data-act]')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
                else if (e.key === 'Enter' && !e.target.closest?.('button')) { e.preventDefault(); if (e.target === year) grid.focus(); else done(iso(day)); }
                else if (e.target === grid && step) { e.preventDefault(); by(0, 0, step); }
                else if (e.target === grid && /^Page(Up|Down)$/.test(e.key)) { e.preventDefault(); by(0, e.key === 'PageUp' ? -1 : 1); }
            },
        });
        draw(); place(); grid.focus({ preventScroll: true });
    }

    // ---- 받기 ----
    const single = el => el instanceof Element && el.tagName === 'SELECT' && !el.multiple && !(el.size > 1) && !el.disabled;
    const isType = (el, t) => el instanceof Element && el.tagName === 'INPUT' && el.type === t && !el.disabled && !el.readOnly;
    const isDate = el => isType(el, 'date') || (isType(el, 'text') && el.hasAttribute('data-hemi-date')); // 직접 만든 달력을 쓰면 브라우저 날짜 칸이 13월을 받지 않아 글자 칸으로 (js/main.js 창당일)
    const suggests = el => el instanceof Element && el.tagName === 'INPUT' && !!(el.dataset.hemiList || el.getAttribute('list')) && !/^(color|range|date)$/.test(el.type) && !el.disabled && !el.readOnly;
    // 브라우저가 자기 목록을 열기 전에 list 속성을 옮긴다
    const own = el => { const id = el.getAttribute?.('list'); if (id && suggests(el)) { el.dataset.hemiList = id; el.removeAttribute('list'); el.setAttribute('autocomplete', 'off'); } };
    ['focusin', 'pointerdown'].forEach(type => window.addEventListener(type, e => own(e.target), true));
    const inPop = n => !!pop && n instanceof Node && pop.box.contains(n);
    // 달력 그림 자리 (그림 자체는 css에서 누르기를 받지 않는다)
    const onCalendar = e => { const r = e.target.getBoundingClientRect(), cs = getComputedStyle(e.target); return e.clientX > r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) - 20; };
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu'].forEach(type => window.addEventListener(type, e => {
        if (inPop(e.target)) { e.stopImmediatePropagation(); if (type === 'contextmenu') e.preventDefault(); else pop.pointer(e); return; }
        if (!pop || pop.hold || type !== 'pointerdown') return;
        if (pop.kind === 'suggest' && e.target === pop.el) return; // 글자 사이를 누르는 중
        const again = pop.kind === 'list' && e.target === pop.el;
        close();
        if (again) skip = true; // 열린 칸을 다시 누르면 닫기만
    }, true));
    let skip = false;
    // 요소 자신에게서 받는다 — 앱의 막기(튜토리얼 · 잠금)가 먼저 보고, 화면 코드가 전파를 멈춰도(stopPropagation) 받는다
    const atTarget = (type, want, fn) => window.addEventListener(type, e => {
        const el = e.target;
        if (inPop(el) || !want(el)) return;
        const run = ev => { if (ev === e && !ev.defaultPrevented) fn(ev, el); };
        el.addEventListener(type, run); setTimeout(() => el.removeEventListener(type, run));
    }, true);
    atTarget('mousedown', single, (e, el) => {
        if (e.button !== 0) return;
        const was = skip; skip = false;
        e.preventDefault(); el.focus({ preventScroll: true });
        if (!was) setTimeout(() => { if (single(el) && el.isConnected) openList(el); });
    });
    atTarget('click', suggests, (e, el) => { own(el); if (!pop) openSuggest(el, ''); }); // 누르면 모두 보이고, 치면 추린다
    atTarget('click', el => isType(el, 'color'), (e, el) => { e.preventDefault(); openColor(el); });
    atTarget('click', isDate, (e, el) => { if (e.isTrusted && (el.type === 'text' || onCalendar(e))) { e.preventDefault(); openDate(el); } });
    ['keydown', 'keyup', 'keypress'].forEach(type => window.addEventListener(type, e => {
        if (pop && pop.kind === 'suggest') { if (type === 'keydown' && e.target === pop.el && pop.key(e)) e.stopImmediatePropagation(); return; }
        if (pop) {
            if (pop.kind !== 'list' && !inPop(e.target)) return;
            e.stopImmediatePropagation(); if (type === 'keydown') pop.key(e); else if (pop.kind === 'list') e.preventDefault();
            return;
        }
        if (type !== 'keydown' || e.ctrlKey || e.metaKey) return;
        if (suggests(e.target) && /^Arrow(Up|Down)$/.test(e.key) && matches(e.target, '').length) { own(e.target); e.preventDefault(); e.stopImmediatePropagation(); openSuggest(e.target, ''); return; }
        const openKey = e.key === ' ' || e.key === 'F4' || (e.altKey && /^Arrow(Up|Down)$/.test(e.key));
        if (!openKey) return;
        if (single(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); openList(e.target); }
        else if (isDate(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); openDate(e.target); }
    }, true));
    window.addEventListener('input', e => {
        if (!e.isTrusted || !suggests(e.target)) return;
        own(e.target);
        if (pop && pop.kind === 'suggest' && pop.el === e.target) pop.typed(); else if (!pop) openSuggest(e.target, e.target.value);
    }, true);
    // 다른 곳으로 옮겨 가면 닫는다. 다시 그려져 칸이 바뀐 것이면 attached()가 이어 붙인다
    window.addEventListener('focusout', e => { if (pop && pop.kind === 'suggest' && e.target === pop.el) setTimeout(() => { if (pop && pop.kind === 'suggest' && pop.el.isConnected && document.activeElement !== pop.el) close(); }); }, true);
    ['input', 'change', 'focusin', 'focusout', 'focus', 'blur'].forEach(type => window.addEventListener(type, e => {
        if (!pop) return;
        // 창과 원래 요소 사이의 포커스 이동은 앱에 알리지 않는다 (실행 취소 묶음 등)
        if (inPop(e.target)) { e.stopImmediatePropagation(); if (pop.input) pop.input(e); }
        else if (e.target === pop.el && inPop(e.relatedTarget)) e.stopImmediatePropagation();
    }, true));
    window.addEventListener('scroll', e => { if (pop && !inPop(e.target) && e.target.contains?.(pop.el)) place(); }, true);
    window.addEventListener('wheel', e => { if (pop && pop.list && !inPop(e.target)) close(); }, { capture: true, passive: true });
    window.addEventListener('resize', () => { if (pop) place(); });
    window.addEventListener('blur', e => { if (pop && e.target === window && !pop.hold) close(); });

    window.HemiPickers = { close: () => close(), get openFor() { return pop ? pop.el : null; } };
})();
