// ===== 실시간 테스트 — 메이커 쪽 (1.7.9 미리보기) =====
// 게임(teaser79.html?live=1)을 화면 안에 띄우고 편지로 부린다. 게임 쪽은 js/preview/live.js.
//   HemiStudioLive.create({ frame, work, onState, onStatus }) — work(): { kind, start, startId, data, conds }
(function () {
    'use strict';
    const CLEAR = ['hemiBootCampaign', 'hemiBootCampaignPending', 'hemiBootChallenge', 'hemiBootChallengePending', 'hemiBootPresetId', 'hemiBootNewSaveName', 'hemiBootLoadSlotId', 'hemiBootImportedStateJSON', 'hemiBootImportedName', 'hemiBootImportPending', 'hemiPreviewOpenTab'];
    function create({ frame, work, onState, onStatus, onTrial }) {
        let on = false, ready = false, startKey = '', applyT = 0, seq = 0, bootT = 0, state = null; const waits = new Map();
        const status = s => onStatus(s), keyOf = w => JSON.stringify([w.kind, w.startId, w.start && w.start.kind, w.start && w.start.preset, w.start && w.start.name, w.start && w.start.kind === 'save' ? w.stamp : 0]);
        const send = (op, a) => { if (!frame.contentWindow) return Promise.resolve(null); const id = ++seq; return new Promise(res => { waits.set(id, res); frame.contentWindow.postMessage({ hemiLive: 1, id, op, a }, '*'); }); };
        function boot() {
            const w = work(); on = true; ready = false; state = null; startKey = keyOf(w); waits.forEach(f => f(null)); waits.clear(); status('loading'); CLEAR.forEach(k => sessionStorage.removeItem(k));
            if (w.start && w.start.kind === 'save') { if (!w.start.state) { status('nosave'); return; } } else sessionStorage.setItem('hemiBootPresetId', (w.start && w.start.preset) || 'builtin:tutorial');
            sessionStorage.setItem('hemiBootNewSaveName', 'live'); frame.src = 'teaser79.html?live=1&t=' + Date.now(); clearTimeout(bootT); bootT = setTimeout(() => { if (!ready) status('slow'); }, 45000);
        }
        window.addEventListener('message', async e => {
            const m = e.data; if (!on || !m || m.hemiLive !== 1 || (e.source !== frame.contentWindow && m.push !== 'bye')) return; // 나가는 화면의 편지는 보낸 곳이 비어 있다
            if (m.re) { const f = waits.get(m.re); waits.delete(m.re); if (f) f(m.ok ? m.r === undefined ? true : m.r : { error: m.error }); return; }
            if (m.push === 'hello') { const w = work(), r = await send('begin', { kind: w.kind, data: w.data, startId: w.startId, conds: w.conds, state: w.start && w.start.kind === 'save' ? w.start.state : undefined, quiet: true }); clearTimeout(bootT); if (r && !r.error) { ready = true; status('on'); } else status('error'); }
            if (m.push === 'state') { state = m.state; onState(state); } if (m.push === 'trial' && onTrial) onTrial(m.at);
            if (m.push === 'bye' && ready) { ready = false; status('loading'); waits.forEach(f => f(null)); waits.clear(); setTimeout(() => { if (on && !ready) boot(); }, 400); } // 게임 안에서 다른 화면으로 나갔다 — 다시 띄운다
        });
        return {
            boot, send, get on() { return on; }, get ready() { return ready; }, get state() { return state; },
            stop() { on = ready = false; state = null; clearTimeout(bootT); frame.removeAttribute('src'); frame.src = 'about:blank'; status('off'); },
            // 고친 내용을 잠깐 모아 보낸다. 시작 나라가 바뀌면 처음부터 다시 띄운다
            changed() { if (!on) return; clearTimeout(applyT); applyT = setTimeout(() => { const w = work(); if (keyOf(w) !== startKey) { boot(); return; } if (ready) send('apply', { data: w.data, conds: w.conds }); }, 300); },
            conds(c) { if (ready) send('conds', c); },
        };
    }
    window.HemiStudioLive = { create };
})();
