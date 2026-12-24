// ===== 크레딧 · 문구 참여 (시작 화면) =====
// 문구를 고치거나 번역해 준 분은 아래 TEXT_CONTRIBUTORS에 한 줄씩 더한다.
//   { name: '표시할 이름', what: '한국어 문구' }   — what은 비워도 된다 (예: '日本語', 'Français')
// 프리셋 · 지도 제작자는 js/presets.js 목록에서 저절로 모은다.
(function () {
    'use strict';
    const TEXT_CONTRIBUTORS = [
    ];
    // 커뮤니티 지도 (presets/maps-community.js와 같게 — 그 파일은 커서 시작 화면에서 읽지 않는다. tests/stability.browser.cjs가 맞는지 본다)
    const MAPS = [
        { author: '델리델리델리만쥬', ko: '2024 대한민국 총선', en: '2024 South Korean legislative election' },
        { author: '사세공', ko: '2000 대한민국 총선', en: '2000 South Korean legislative election' },
    ];
    const FORM = 'https://forms.gle/RukfKjvj6YkCtdNZ6'; // 프리셋 · 지도 · 언어 팩 보내기 (구글 폼)
    const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const T = key => esc(i18n(key));
    let box = null, back = null;

    // 프리셋 목록에서 이름 → 만든 것들. "제작자: 왕조명 & ttorri"처럼 함께 만든 것은 credits로 나눈다
    async function presetPeople() {
        const map = new Map(), add = (n, t) => { n = String(n || '').trim(); if (!n) return; if (!map.has(n)) map.set(n, new Set()); map.get(n).add(t); };
        let presets = [];
        try { presets = (await HemiPresets.list()).filter(p => /^builtin:/.test(p.id)); } catch (e) { /* 목록을 못 읽으면 지도 제작자만 */ }
        presets.forEach(p => {
            if (Array.isArray(p.credits) && p.credits.length) p.credits.forEach(c => add(c.name, p.title));
            else add(p.author, p.title);
        });
        const kr = getLang() === 'kr';
        MAPS.forEach(m => add(m.author, kr ? m.ko : m.en));
        return [...map].map(([name, set]) => ({ name, what: [...set].join(' · ') }));
    }
    const people = list => `<ul class="credits-list">${list.map(p => `<li><b>${esc(p.name)}</b>${p.what ? `<span>${esc(p.what)}</span>` : ''}</li>`).join('')}</ul>`;

    function close() {
        if (!box) return;
        box.remove(); box = null;
        document.removeEventListener('keydown', onKey, true);
        if (back && back.isConnected) back.focus();
    }
    function onKey(e) {
        if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
        if (e.key !== 'Tab' || !box) return;
        const f = [...box.querySelectorAll('button, a[href]')], i = f.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
    async function open(part) {
        const makers = await presetPeople();
        close();
        back = document.activeElement;
        const menu = document.getElementById('homeLangMenu'); if (menu) menu.style.display = 'none';
        const canTemplate = typeof window.downloadLangTemplate === 'function' && !(window.HemiOfficial && HemiOfficial.playBlocked());
        box = document.createElement('div');
        box.className = 'credits-overlay';
        box.innerHTML = `<div class="credits-modal" role="dialog" aria-modal="true" aria-labelledby="creditsTitle">
            <div class="credits-head"><h2 id="creditsTitle">${T('credits.title')}</h2><button data-ic type="button" class="credits-x" data-close aria-label="${T('credits.close')}">✕</button></div>
            <div class="credits-body">
                <h3>${T('credits.made')}</h3>${people([{ name: 'Pilcrow1926' }])}
                <h3>${T('credits.presets')}</h3>${people(makers)}
                <h3>${T('credits.text')}</h3>${TEXT_CONTRIBUTORS.length ? people(TEXT_CONTRIBUTORS) : `<p class="credits-dim">${T('credits.textEmpty')}</p>`}
                <section class="credits-join" id="creditsJoin"><h3>${T('credits.join')}</h3>
                    <p>${T('credits.joinText')}</p>
                    <ol><li>${T('credits.step1')}</li><li>${T('credits.step2')}</li><li>${T('credits.step3')}</li><li>${T('credits.step4')}</li></ol>
                    <p class="credits-dim">${T('credits.terms')}</p>
                    <div class="credits-btns">${canTemplate ? `<button type="button" data-tpl="kr">${T('credits.tplKo')}</button><button type="button" data-tpl="en">${T('credits.tplEn')}</button>` : ''}
                        <a href="${FORM}" target="_blank" rel="noopener noreferrer">${T('credits.form')}</a></div>
                </section>
            </div></div>`;
        document.body.appendChild(box);
        box.addEventListener('mousedown', e => { if (e.target === box) close(); });
        box.addEventListener('click', e => {
            if (e.target.closest('[data-close]')) close();
            const t = e.target.closest('[data-tpl]'); if (t) window.downloadLangTemplate(t.dataset.tpl);
        });
        document.addEventListener('keydown', onKey, true);
        box.querySelector('[data-close]').focus();
        if (part === 'join') box.querySelector('#creditsJoin').scrollIntoView();
    }
    window.HemiCredits = { open, close, MAPS };
})();
