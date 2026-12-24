// ===== 로딩 막대 — 게임 화면을 여는 동안 어디까지 왔는지 (%, 받은 양, 남은 시간) =====
// 시작 화면(index.html)에서 누르는 순간 뜨고(go), 게임 화면(main.html)이 <body> 맨 앞에서 읽어 그 자리에서 이어 간다.
// 게임에서 시작 화면으로 돌아갈 때(home), 언어를 바꿔 화면을 다시 읽을 때(reload)도 같다. 구간은 실제로 걸리는 시간에 맞춘다:
//   1) 화면 옮기기 0 ~ 10% (웹에서 게임을 열 때는 20%까지 — 다음 화면의 파일을 미리 받아 두고 옮긴다. 안 그러면
//      그 화면이 CSS · 스크립트를 다 받을 때까지 아무것도 못 그려 진행 표시 없는 빈 화면이 된다)   2) 게임 읽기 10 ~ 25% — 스크립트 파일이 하나씩 읽힐 때마다
//   3) 프리셋 읽기 25 ~ 45% (웹은 60%까지, 실제로 받은 양 — js/presets.js loadState의 onProgress)
//   4) 화면 준비 ~ 99% — 가장 오래 걸린다. 계산으로 화면이 멈춰 글자를 못 바꾸므로, 막대와 숫자를 CSS로 스스로 움직인다
//      (transform 전환은 화면 스레드가 멈춰 있어도 계속 그려진다 — 숫자는 0~100%를 세로로 이어 둔 띠를 한 칸씩 민다).
//      걸리는 시간은 지난번에 잰 값으로 어림한다
// 어떤 경우에도 막대가 화면을 계속 덮지 않게: 오류가 나도 done()을 부르고(finally), 90초가 지나면 스스로 사라진다.
(function () {
    'use strict';
    const RATE_KEY = 'hemiLoadRate'; // 화면 준비에 걸린 시간 (1MB에 몇 ms)
    const MAX_MS = 90000, ROW = 20; // ROW: 숫자 띠 한 칸의 높이 (css/loadbar.css와 같게)
    const FROM_KEY = 'hemiLoadFrom'; // 앞 화면에서 띄운 막대를 다음 화면이 이어받게 — { t, label, name }
    const HOP = 10, HOP_MS = 900;    // 화면을 옮기는 동안
    const PRE = 20, PRE_MS = 60000;  // 파일을 미리 받는 동안 · 가장 오래 기다리는 시간
    let box = null, state = null, guard = null, tasks = 0, leaving = null;

    // 고른 언어 팩의 글자를 쓸 수 있는지 — 기본 제공 팩은 파일이 읽힌 뒤, 불러온 팩은 언제나
    function ready() {
        const L = window.HemiLang;
        if (typeof window.i18n !== 'function' || !L) return false;
        return L.ready !== false || !!(window.HemiLangPacks && window.HemiLangPacks[L.lang]) || L.list().some(l => l.code === L.lang && !l.builtin);
    }
    const say = (key, vars) => (ready() ? window.i18n(key, vars) : '');

    function build(pct) {
        clearTimeout(leaving); leaving = null;
        if (box) return;
        box = document.createElement('div');
        box.id = 'hemiLoad';
        box.innerHTML = '<div class="hemi-load-box"><div class="hemi-load-name"></div>'
            + '<div class="hemi-load-row"><span class="hemi-load-label"></span><span class="hemi-load-pct" aria-hidden="true"><span class="hemi-load-num">'
            + Array.from({ length: 101 }, (_, i) => `<i>${i}%</i>`).join('') + '</span></span></div>'
            + '<div class="hemi-load-track" role="progressbar" aria-valuemin="0" aria-valuemax="100"><div class="hemi-load-fill"></div></div>'
            + '<div class="hemi-load-note"></div></div>';
        document.body.appendChild(box);
        if (window.HemiCursor) HemiCursor.spin('progress'); // 파란 고리가 도는 커서
        move(pct, 0);
    }
    let running = []; // 지금 가는 중인 막대 · 숫자의 움직임
    // 스스로 갈 때: 어림한 시간에 80%까지, 더 걸리면 남은 길을 천천히 — 한자리에 멈춰 보이지 않게 (전체 길이는 어림의 4배)
    const SLOW = 4, KNEE = .8, canLinear = !!(window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 0.5 20%, 1)'));
    const when = v => (v <= KNEE ? v / KNEE / SLOW : 1 / SLOW + (v - KNEE) / (1 - KNEE) * (1 - 1 / SLOW)) * 100; // 길의 v만큼 갔을 때의 시간(%)
    const numEase = n => 'linear(' + Array.from({ length: n + 1 }, (_, i) => `${(i / n).toFixed(4)} ${when(i / n).toFixed(2)}% ${when(Math.min(1, (i + 1) / n)).toFixed(2)}%`).join(', ') + ')'; // 막대가 그 숫자에 닿을 때 한 칸씩
    // 막대와 숫자를 늘 함께 새로 출발시킨다 — 따로 두면 바쁠 때 출발 시각이 달라져 서로 어긋난다. 숫자의 자리는 눈에 보이는 막대에서 정한다
    function move(pct, ms, self) {
        const fill = box.querySelector('.hemi-load-fill'), num = box.querySelector('.hemi-load-num'), m = getComputedStyle(fill).transform;
        const at = m && m !== 'none' ? new DOMMatrix(m).a * 100 : 0, to = Math.max(at, pct); // 뒤로 가지 않는다
        const row = Math.min(100, Math.floor(at + .5)), k = Math.max(row, Math.round(to)), n = Math.max(1, k - row), slow = self && canLinear;
        const X = v => `scaleX(${v / 100})`, Y = v => `translateY(${-v * ROW}px)`, opts = { duration: slow ? ms * SLOW : ms, fill: 'forwards' };
        running.forEach(a => a.cancel()); running = [];
        fill.style.transform = X(to); num.style.transform = Y(k);
        if (!ms || !fill.animate) return;
        const t = document.timeline.currentTime;
        running = [fill.animate({ transform: [X(at), X(to)] }, { ...opts, easing: slow ? `linear(0, ${KNEE} ${100 / SLOW}%, 1)` : 'linear' }),
            num.animate({ transform: [Y(row), Y(k)] }, { ...opts, easing: slow ? numEase(n) : `steps(${n})` })];
        running.forEach(a => { a.startTime = t; });
    }
    function render() {
        if (!box || !state) return;
        const q = c => box.querySelector('.hemi-load-' + c), pct = Math.round(state.pct);
        q('name').textContent = state.name || '';
        q('label').textContent = say(state.label) || '';
        q('note').textContent = state.note ? say(state.note.key, state.note.vars) : '';
        q('track').setAttribute('aria-valuenow', String(pct));
        q('track').setAttribute('aria-label', say(state.label));
        move(state.to == null ? state.pct : state.to, state.ms || 200, state.to != null);
    }
    // 새로 시작 — name: 여는 것의 이름(프리셋 · 세이브)
    function begin(name, label, from) {
        build(from || 0);
        tasks++;
        state = { pct: state ? state.pct : from || 0, name: name || (state && state.name) || '', label: label || 'sim.load.open', note: null };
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
        if (!box) return;
        move(100, 100); // 끝까지 채우고 사라진다
        clearTimeout(leaving);
        leaving = setTimeout(() => { leaving = null; if (box) { box.remove(); box = null; } }, 130);
    }
    // 막대가 실제로 그려진 다음에 이어 가기 (가려진 창에서는 rAF가 오지 않으므로 시간으로도)
    const paint = () => new Promise(res => {
        let over = false;
        const go = () => { if (!over) { over = true; res(); } };
        requestAnimationFrame(() => setTimeout(go, 0));
        setTimeout(go, 120);
    });
    // 받는 중 — { loaded, total } → 25 ~ 60%, 받은 양과 남은 시간
    let dlStart = 0;
    function download({ loaded, total }) {
        if (!state) return;
        if (!dlStart || !loaded) dlStart = performance.now();
        const r = total > 0 ? Math.min(1, loaded / total) : 0, sec = (performance.now() - dlStart) / 1000;
        const mb = n => (n / 1048576).toFixed(1), left = r > 0.02 && sec > 0.5 ? Math.ceil(sec / r * (1 - r)) : 0;
        set(25 + 35 * r, 'sim.load.download', left > 0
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
    // 프리셋을 읽기 앞에서 — 앱(file://)은 받은 양을 알 수 없으니 걸릴 시간을 어림해 스스로 간다
    const reading = bytes => { if (!/^https?:$/.test(location.protocol)) creep(45, guess(bytes) * .25); };

    // 이 화면을 떠나기 앞에서 — 막대를 띄워 그린 뒤 run()으로 화면을 옮긴다. 다음 화면이 이어받는다
    function leave(name, label, run, prep) {
        begin(name, label);
        const move = pct => {
            try { sessionStorage.setItem(FROM_KEY, JSON.stringify({ t: Date.now(), label, name: name || '', pct })); } catch (e) { /* 저장소 없음 */ }
            clearTimeout(guard); guard = setTimeout(done, 20000); // 옮기지 못했으면 화면을 돌려준다
        };
        if (prep) { paint().then(prep).catch(() => { /* 못 받았으면 다음 화면이 직접 받는다 */ }).then(() => { move(PRE); run(); }); return; }
        creep(HOP, HOP_MS); move(0);
        paint().then(run);
    }
    // 다음 화면이 쓰는 CSS · 스크립트를 브라우저 캐시에 받아 둔다. 받은 파일 수만큼 막대가 간다
    async function prefetch(url) {
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), PRE_MS), opts = { signal: stop.signal };
        try {
            const base = new URL(url, location.href), doc = new DOMParser().parseFromString(await (await fetch(base, opts)).text(), 'text/html');
            const files = [...new Set([...doc.querySelectorAll('link[rel="stylesheet"][href], script[src]')].map(el => new URL(el.getAttribute('href') || el.getAttribute('src'), base).href))].filter(u => u.startsWith(location.origin));
            let n = 0;
            await Promise.all(files.map(u => fetch(u, opts).then(r => r.arrayBuffer()).catch(() => {}).then(() => { n++; if (n % 4 === 0 || n === files.length) set(PRE * n / files.length); })));
        } finally { clearTimeout(timer); }
    }
    const go = (url, name) => leave(name, 'sim.load.open', () => { location.href = url; }, /^https?:$/.test(location.protocol) ? () => prefetch(url) : null);
    // 시작 화면으로 — before: 떠나기 전에 할 일(저장). 화면이 잠깐 멈출 수 있어 막대를 먼저 그린다. 오류가 나도 이동은 계속
    const home = (url = 'index.html', before) => leave('', 'sim.load.home', () => { try { if (before) before(); } catch (e) { /* 이동은 계속 */ } location.href = url; });
    const reload = name => leave(name, 'sim.load.lang', () => location.reload()); // 언어를 바꾼 뒤 (name: 언어 이름)
    window.addEventListener('pageshow', e => { if (e.persisted) done(); }); // "뒤로"로 돌아온 화면에 막대가 남지 않게

    window.HemiLoad = { begin, set, creep, done, paint, download, reading, guess, learn, go, home, reload, get active() { return !!state; } };

    // ---- 페이지를 여는 동안 ----
    const game = !!(document.currentScript && document.currentScript.hasAttribute('data-game')); // 게임 화면은 언제나, 다른 화면은 이어받을 때만
    let name = '', preset = false, from = null;
    try { from = JSON.parse(sessionStorage.getItem(FROM_KEY)); sessionStorage.removeItem(FROM_KEY); } catch (e) { /* 없음 */ }
    if (from && !(Date.now() - from.t < 20000)) from = null;
    if (!game && !from) return;
    try { preset = !!sessionStorage.getItem('hemiBootPresetId'); name = sessionStorage.getItem('hemiBootNewSaveName') || sessionStorage.getItem('hemiBootImportedName') || ''; } catch (e) { /* 저장소 없음 */ }
    begin(name || (from && from.name), from && from.label, from && from.pct ? from.pct : from ? Math.min(HOP, HOP * (Date.now() - from.t) / HOP_MS) : 0);
    if (!game) { // 시작 화면으로 돌아오거나 새 언어로 다시 여는 중 — 금방 끝나도 번쩍이지 않게 잠깐은 보인다
        creep(90, 900);
        window.addEventListener('load', () => setTimeout(done, Math.max(0, 600 - (Date.now() - from.t))));
        return;
    }
    let scripts = 0;
    const EXPECT = 52; // <body> 끝의 스크립트 수 어림 — 달라져도 25%를 넘지 않는다
    const onScript = e => { if (e.target && e.target.tagName === 'SCRIPT') { scripts++; set(HOP + 15 * Math.min(1, scripts / EXPECT)); } };
    document.addEventListener('load', onScript, true);
    document.addEventListener('DOMContentLoaded', () => { document.removeEventListener('load', onScript, true); set(25); if (!preset) creep(95, 2500); });
    // window.onload(js/main.js)가 끝난 뒤 — 프리셋을 받는 중(begin을 다시 부름)이 아니면 사라진다
    window.addEventListener('load', () => setTimeout(() => { if (tasks <= 1) done(); }, 0));
})();
