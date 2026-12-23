// ===== 테마 전환 연출 =====
// 네온과 라이트 · 다크는 글꼴 · 칸 크기가 달라서, 그냥 바꾸면 화면이 덜컥 튄다. 그래서
//   1) 이전 화면을 사진처럼 붙잡아 두고 (document.startViewTransition)
//   2) 그 뒤에서 새 테마로 끝까지 다시 그린 다음
//   3) 네온 ↔ 라이트 · 다크: 빛줄기가 화면을 훑고 지나가며 새 화면이 드러난다 (네온으로 갈 때 아래로, 나올 때 위로)
//      라이트 ↔ 다크: 크기가 같으므로 짧게 겹쳐 넘긴다
// 연출을 쓸 수 없는 브라우저 · "동작 줄이기" 설정에서는 바로 바뀐다. 부르는 곳은 js/settings-page.js (설정 창이면 바깥 화면의 것을 쓴다)
(function () {
    'use strict';
    const WIPE = 600, FADE = 220, BEAM = 140, OUT = 150; // ms, ms, 빛줄기 높이(px), 화면 밖으로 더 지나가는 거리(px)
    const EASE = 'cubic-bezier(.45, 0, .6, .9)'; // 끝에서도 속도가 남아 화면 가장자리에 머물지 않는다
    const root = document.documentElement;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    const CSS_TEXT = `
::view-transition { pointer-events: none; }
html[data-theme-show]::view-transition-group(root) { animation: none; }
html[data-theme-show]::view-transition-image-pair(root) { isolation: auto; }
html[data-theme-show]::view-transition-old(root) { animation: none; mix-blend-mode: normal; }
html[data-theme-show]::view-transition-new(root) { mix-blend-mode: normal; animation: hemiThemeFade ${FADE}ms ease-out both; }
html[data-theme-show="down"]::view-transition-new(root) { animation: hemiThemeDown ${WIPE}ms ${EASE} both; }
html[data-theme-show="up"]::view-transition-new(root) { animation: hemiThemeUp ${WIPE}ms ${EASE} both; }
html[data-theme-show]::view-transition-new(hemi-theme-beam) { animation: none; }
html[data-theme-show="down"]::view-transition-group(hemi-theme-beam) { animation: hemiThemeBeamDown ${WIPE}ms ${EASE} both, hemiThemeBeamOut ${WIPE}ms linear both; }
html[data-theme-show="up"]::view-transition-group(hemi-theme-beam) { animation: hemiThemeBeamUp ${WIPE}ms ${EASE} both, hemiThemeBeamOut ${WIPE}ms linear both; }
@keyframes hemiThemeFade { from { opacity: 0; } }
/* 경계선은 화면 끝에서 멈추지 않고 밖(OUT)까지 지나간다 — 드러나는 자리(clip-path)와 빛줄기의 아래 선이 늘 같은 높이 */
@keyframes hemiThemeDown { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 -${OUT}px 0); } }
@keyframes hemiThemeUp { from { clip-path: inset(calc(100% + ${OUT}px) 0 0 0); } to { clip-path: inset(-${OUT}px 0 0 0); } }
@keyframes hemiThemeBeamDown { from { transform: translateY(-${BEAM}px); } to { transform: translateY(calc(100vh + ${OUT - BEAM}px)); } }
@keyframes hemiThemeBeamUp { from { transform: translateY(calc(100vh + ${OUT - BEAM}px)); } to { transform: translateY(-${OUT + BEAM}px); } }
@keyframes hemiThemeBeamOut { 0%, 62% { opacity: 1; } 92%, 100% { opacity: 0; } }
#hemiThemeBeam { position: fixed; left: 0; top: -${BEAM}px; /* 진짜 요소는 화면 밖 — 연출이 끝나는 순간에도 비치지 않게 */ width: 100%; height: ${BEAM}px; z-index: 2147483647; pointer-events: none; view-transition-name: hemi-theme-beam;
    border-bottom: 2px solid var(--beam); box-sizing: border-box; background: linear-gradient(to top, color-mix(in srgb, var(--beam) 34%, transparent), color-mix(in srgb, var(--beam) 8%, transparent) 45%, transparent); }
`;
    let styled = false, current = null;

    // 바꾸는 동안 시작된 버튼 · 표시의 색 전환(0.12 ~ 0.28초)은 바로 끝낸다 — 연출과 겹쳐 제각각 번지지 않게
    function settle(doc) {
        try { doc.getAnimations().forEach(a => { if ('transitionProperty' in a) a.finish(); }); } catch (e) { /* 미지원 */ }
    }
    // change: 테마를 실제로 바꾸는 함수, docs: 함께 바뀌는 문서들, from · to: 'modern' | 'tno'
    function run(change, { from, to, docs = [document] }) {
        const apply = () => { change(); docs.forEach(settle); };
        docs.forEach(settle); // 방금 누른 카드의 표시도 다 바뀐 모습으로 붙잡는다
        if (!document.startViewTransition || document.hidden || (reduce && reduce.matches)) { apply(); return Promise.resolve(); }
        if (!styled) { styled = true; document.head.appendChild(document.createElement('style')).textContent = CSS_TEXT; }
        const kind = from === to ? 'fade' : to === 'tno' ? 'down' : 'up';
        let beam = null;
        root.setAttribute('data-theme-show', kind);
        const t = document.startViewTransition(() => {
            apply();
            if (kind === 'fade') return;
            beam = document.createElement('div');
            beam.id = 'hemiThemeBeam';
            beam.setAttribute('aria-hidden', 'true');
            beam.style.setProperty('--beam', window.getThemeColor ? window.getThemeColor() : '#00ffff');
            root.appendChild(beam);
        });
        current = t;
        t.ready.catch(() => { /* 연출만 건너뜀 — 테마는 바뀌었다 */ });
        return t.finished.catch(() => {}).then(() => {
            if (beam) beam.remove();
            if (current === t) { current = null; root.removeAttribute('data-theme-show'); }
        });
    }
    // 설정 창을 열 때 미리 — 다른 테마의 글꼴과 규칙을 준비해 두어 처음 바꿀 때도 끊기지 않게
    function prepare() {
        const go = () => {
            if (window.HemiFont) ['modern', 'neon'].forEach(k => window.HemiFont.ready(k));
            if (window.HemiModernStyleIndex) window.HemiModernStyleIndex.start();
            if (window.HemiCursor) window.HemiCursor.prepare();
        };
        if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 600 }); else setTimeout(go, 50);
    }
    window.HemiThemeShow = { run, prepare, get running() { return !!current; } };
})();
