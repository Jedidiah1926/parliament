// ===== 로딩 막대 — 게임 화면을 여는 동안 어디까지 왔는지 (%, 받은 양, 남은 시간) =====
// main.html의 <body> 맨 앞에서 읽어, 뒤의 스크립트가 읽히는 동안부터 보인다.
//   1) 게임 읽기   0 ~ 25%  — 스크립트 파일이 하나씩 읽힐 때마다
//   2) 프리셋 받기 25 ~ 70%  — 실제로 받은 양 (js/presets.js loadState의 onProgress)
//   3) 화면 준비   70 ~ 100% — 단계마다. 이때는 계산으로 화면이 멈춰 글자를 못 바꾸므로, 막대만 CSS로 스스로 움직인다
//      (transform 전환은 화면 스레드가 멈춰 있어도 계속 그려진다). 걸리는 시간은 지난번에 잰 값으로 어림한다
// 어떤 경우에도 막대가 화면을 계속 덮지 않게: 오류가 나도 done()을 부르고(finally), 90초가 지나면 스스로 사라진다.
(function () {
    'use strict';
    const RATE_KEY = 'hemiLoadRate'; // 화면 준비에 걸린 시간 (1MB에 몇 ms)
    const MAX_MS = 90000;
    let box = null, state = null, guard = null, tasks = 0;

    const ready = () => typeof window.i18n === 'function' && !(window.HemiLang && window.HemiLang.ready === false);
    const say = (key, vars) => (ready() ? window.i18n(key, vars) : '');

    function build() {
        if (box) return;
        box = document.createElement('div');
        box.id = 'hemiLoad';
        box.innerHTML = '<div class="hemi-load-box"><div class="hemi-load-name"></div>'
            + '<div class="hemi-load-row"><span class="hemi-load-label"></span><span class="hemi-load-pct"></span></div>'
            + '<div class="hemi-load-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="hemi-load-fill"></div></div>'
            + '<div class="hemi-load-note"></div></div>';
        document.body.appendChild(box);
    }
    function render() {
        if (!box || !state) return;
        const q = c => box.querySelector('.hemi-load-' + c), pct = Math.round(state.pct);
        q('name').textContent = state.name || '';
        q('label').textContent = say(state.label);
        q('pct').textContent = pct + '%';
        q('note').textContent = state.note ? say(state.note.key, state.note.vars) : '';
        q('track').setAttribute('aria-valuenow', String(pct));
        q('track').setAttribute('aria-label', say(state.label));
        const f = q('fill');
        f.style.transitionDuration = (state.ms || 200) + 'ms';
        f.style.transform = `scaleX(${(state.to == null ? state.pct : state.to) / 100})`;
    }
    // 새로 시작 — name: 여는 것의 이름(프리셋 · 세이브)
    function begin(name, label) {
        build();
        tasks++;
        state = { pct: state ? state.pct : 0, name: name || (state && state.name) || '', label: label || 'sim.load.open', note: null };
        clearTimeout(guard);
        guard = setTimeout(done, MAX_MS);
        render();
    }
    // pct%까지 왔다. note: { key, vars } — 막대 아래 작은 글자. 뒤로는 가지 않는다
    function set(pct, label, note) {
        if (!state) return;
        state.pct = Math.max(state.pct, Math.min(100, pct));
        state.to = null; state.ms = 200;
        if (label) state.label = label;
        state.note = note || null;
        render();
    }
    // 화면이 멈추는 계산 앞에서 — 막대가 ms 동안 to%까지 스스로 간다
    function creep(to, ms) {
        if (!state) return;
        state.to = Math.max(state.pct, to); state.ms = Math.max(200, ms);
        render();
    }
    function done() {
        clearTimeout(guard);
        tasks = 0; state = null;
        if (box) { box.remove(); box = null; }
    }
    // 막대가 실제로 그려진 다음에 이어 가기 (가려진 창에서는 rAF가 오지 않으므로 시간으로도)
    const paint = () => new Promise(res => {
        let over = false;
        const go = () => { if (!over) { over = true; res(); } };
        requestAnimationFrame(() => setTimeout(go, 0));
        setTimeout(go, 120);
    });
    // 받는 중 — { loaded, total } → 25 ~ 70%, 받은 양과 남은 시간
    let dlStart = 0;
    function download({ loaded, total }) {
        if (!state) return;
        if (!dlStart || !loaded) dlStart = performance.now();
        const r = total > 0 ? Math.min(1, loaded / total) : 0, sec = (performance.now() - dlStart) / 1000;
        const mb = n => (n / 1048576).toFixed(1), left = r > 0.02 && sec > 0.5 ? Math.ceil(sec / r * (1 - r)) : 0;
        set(25 + 45 * r, 'sim.load.download', left > 0
            ? { key: 'sim.load.sizeLeft', vars: { loaded: mb(loaded), total: mb(total), count: left } }
            : { key: 'sim.load.size', vars: { loaded: mb(loaded), total: mb(total) } });
        if (r >= 1) dlStart = 0;
    }
    // 화면 준비에 걸릴 시간 어림 · 잰 값 기억
    const rate = () => { let v = 0; try { v = Number(localStorage.getItem(RATE_KEY)); } catch (e) { /* 저장소 없음 */ } return v > 0 ? v : 250; };
    const guess = bytes => 300 + rate() * bytes / 1048576;
    function learn(bytes, ms) {
        if (!(bytes > 1048576)) return;
        try { localStorage.setItem(RATE_KEY, String(Math.round(Math.min(5000, Math.max(20, (ms - 300) / (bytes / 1048576)))))); } catch (e) { /* 저장소 없음 */ }
    }
    window.HemiLoad = { begin, set, creep, done, paint, download, guess, learn, get active() { return !!state; } };

    // ---- 페이지를 여는 동안 ----
    let name = '', preset = false;
    try { preset = !!sessionStorage.getItem('hemiBootPresetId'); name = sessionStorage.getItem('hemiBootNewSaveName') || sessionStorage.getItem('hemiBootImportedName') || ''; } catch (e) { /* 저장소 없음 */ }
    begin(name);
    let scripts = 0;
    const EXPECT = 52; // <body> 끝의 스크립트 수 어림 — 달라져도 25%를 넘지 않는다
    const onScript = e => { if (e.target && e.target.tagName === 'SCRIPT') { scripts++; set(25 * Math.min(1, scripts / EXPECT)); } };
    document.addEventListener('load', onScript, true);
    document.addEventListener('DOMContentLoaded', () => { document.removeEventListener('load', onScript, true); set(25); if (!preset) creep(90, 2000); });
    // window.onload(js/main.js)가 끝난 뒤 — 프리셋을 받는 중(begin을 다시 부름)이 아니면 사라진다
    window.addEventListener('load', () => setTimeout(() => { if (tasks <= 1) done(); }, 0));
})();
