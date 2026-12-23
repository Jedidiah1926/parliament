// ===== 경제 예측 막대 다시 그리기 (1.7.4 미리보기) =====
// 지금 값과 다음 값을 막대 두 줄로 겹치던 것을, 한 줄 위의 두 점(지금 → 다음)과 예측 범위(50% · 90%)로 바꾼다. 경제 계산은 그대로 두고 js/economy.js가 그린 뒤의 화면만 고친다.
/* global i18n */
(function () {
    'use strict';
    const P = window.HemiPreview; if (!P || !window.HemiEconomy) return;
    const { esc } = P, L = (k, v) => i18n(`pv.fc.${k}`, v);
    const ROWS = [['growth', '%', 1], ['infl', '%', 0], ['unemp', '%', -1], ['balance', '%', 1], ['debt', '%', -1], ['mood', '', 1]]; // [지표, 단위, 오르면 좋은가]
    const MIN = { growth: 4, infl: 4, unemp: 4, balance: 4, debt: 10, mood: 30 }; // 눈금의 최소 폭 — 작은 변화가 커 보이지 않게
    const flat = v => (Math.abs(Number(v) || 0) < .05 ? 0 : Number(v)); // -0.0 막기
    function rowsHtml(keys, draft) {
        const E = window.HemiEconomy, n = E.state.nat, f = E.forecast(keys, 1, 48, draft);
        return ROWS.filter(r => keys.includes(r[0])).map(([k, u, good]) => {
            const a = flat(n[k]), x = f[k], b = flat(x.mean[0]), lo = Math.min(a, b, x.lo90[0]), hi = Math.max(a, b, x.hi90[0]), mid = (lo + hi) / 2, half = Math.max((hi - lo) / 2 * 1.15, MIN[k] / 2);
            const at = v => P.clamp((v - mid + half) / (half * 2) * 100, 0, 100).toFixed(1), d = b - a, tone = Math.abs(d) < .05 || !good ? '' : d * good > 0 ? 'good' : 'bad';
            const span = (p, q, c) => `<i class="${c}" style="left:${at(Math.min(p, q))}%;width:${(at(Math.max(p, q)) - at(Math.min(p, q))).toFixed(1)}%"></i>`;
            const text = L('row', { name: L(k), a: a.toFixed(1) + u, b: b.toFixed(1) + u, lo: x.lo90[0].toFixed(1) + u, hi: x.hi90[0].toFixed(1) + u });
            return `<div class="pvfc-r ${tone}" title="${esc(text)}"><span class="pvfc-l">${esc(L(k))}</span><div class="pvfc-t" role="img" aria-label="${esc(text)}">${span(x.lo90[0], x.hi90[0], 'b90')}${span(x.lo50[0], x.hi50[0], 'b50')}${lo < 0 && hi > 0 ? `<i class="zero" style="left:${at(0)}%"></i>` : ''}${span(a, b, 'move')}<i class="now" style="left:${at(a)}%"></i><i class="next" style="left:${at(b)}%"></i></div>
                <span class="pvfc-v">${a.toFixed(1)}${u} → <b>${b.toFixed(1)}${u}</b></span><span class="pvfc-d">${d >= .05 ? '▲' : d <= -.05 ? '▼' : '–'}${Math.abs(d).toFixed(1)}</span></div>`;
        }).join('') + `<div class="pvfc-key"><span><i class="now"></i>${esc(L('now'))}</span><span><i class="next"></i>${esc(L('next'))}</span><span><i class="b50"></i>${esc(L('r50'))}</span><span><i class="b90"></i>${esc(L('r90'))}</span></div>`;
    }
    function paint() {
        const E = window.HemiEconomy; if (!E.ready) return;
        document.querySelectorAll('.econ-preview').forEach(b => { if (b.querySelector('.pvfc-r') || !b.querySelector('.econ-pv-r') || !b.getClientRects().length) return; b.querySelectorAll('.econ-pv-r,.econ-pv-legend').forEach(x => x.remove()); b.insertAdjacentHTML('beforeend', `<div class="pvfc">${rowsHtml(['growth', 'infl', 'unemp', 'balance', 'mood'], b.dataset.draft === '1')}</div>`); });
        document.querySelectorAll('.econ-fc:not(.pvfc-done)').forEach(b => { if (!b.getClientRects().length) return; b.classList.add('pvfc-done'); b.innerHTML = `<div class="pvfc">${rowsHtml(['growth', 'infl', 'unemp', 'debt', 'mood'], false)}</div>`; });
    }
    let t = 0; const later = () => { if (!t) t = requestAnimationFrame(() => { t = 0; paint(); }); };
    const start = () => { document.querySelectorAll('#mainContentEconomy, #dispPanelEconomy').forEach(b => new MutationObserver(later).observe(b, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] })); later(); };
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
    P.css(`
        .econ-fc.pvfc-done { display: block; } .pvfc { --fc-now: #9aa3ad; --fc-next: var(--pos, #3987e5); --fc-line: var(--econ-line, #333); }
        .pvfc-r { display: grid; grid-template-columns: 5.4em minmax(60px, 1fr) auto 3.4em; gap: 10px; align-items: center; padding: 5px 0; font-size: .78rem; color: var(--econ-dim2, #888); }
        .pvfc-t { position: relative; height: 18px; } .pvfc-t::before { content: ''; position: absolute; left: 0; right: 0; top: 8.5px; height: 1px; background: var(--fc-line); } .pvfc-t i { position: absolute; display: block; }
        .pvfc-t .b90, .pvfc-t .b50 { top: 4px; height: 10px; background: var(--fc-next); opacity: .16; } .pvfc-t .b50 { opacity: .3; } .pvfc-t .move { top: 8px; height: 2px; background: var(--fc-next); } .pvfc-t .zero { top: 1px; width: 1px; height: 16px; background: var(--econ-dim2, #888); opacity: .6; }
        .pvfc-t .now, .pvfc-t .next { top: 4px; width: 10px; height: 10px; margin-left: -5px; border-radius: 50%; box-sizing: border-box; } .pvfc-t .now, .pvfc-key .now { border: 2px solid var(--fc-now); background: var(--m-surface, #14181d); } .pvfc-t .next, .pvfc-key .next { background: var(--fc-next); }
        .pvfc-v { white-space: nowrap; font-variant-numeric: tabular-nums; } .pvfc-v b { color: var(--econ-text, #ddd); font-weight: 600; } .pvfc-d { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; } .pvfc-r.good .pvfc-d { color: var(--good, #0ca30c); } .pvfc-r.bad .pvfc-d { color: var(--critical, #d03b3b); }
        .pvfc-key { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 6px; font-size: .68rem; color: var(--econ-dim2, #888); } .pvfc-key span { display: inline-flex; align-items: center; gap: 5px; } .pvfc-key i { width: 9px; height: 9px; border-radius: 50%; box-sizing: border-box; } .pvfc-key .b50, .pvfc-key .b90 { width: 14px; border-radius: 0; background: var(--fc-next); opacity: .3; } .pvfc-key .b90 { opacity: .16; }
        .econ-preview-big .pvfc-r { font-size: .95rem; padding: 7px 0; } @media (max-width: 620px) { .pvfc-r { grid-template-columns: 4.4em minmax(40px, 1fr) auto; } .pvfc-d { display: none; } }
    `);
})();
