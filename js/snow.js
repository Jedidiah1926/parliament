// ===== Hemicycle — 메인 화면에 내리는 눈 (12월 24일 ~ 1월 1일) =====
// 반원 배경(js/hemi-bg.js)의 캔버스에 이어 그린다. 의석 위와 메뉴 · 소식 창 위에 조금씩 쌓인다.
//  - 네온은 각진 픽셀 눈, 라이트 · 다크는 둥근 눈. 밝은 바탕에서는 흰 눈이 안 보이니 옅은 푸른 회색
//  - 날짜는 이 컴퓨터의 날짜로 본다. 끄고 켜는 것은 설정 › 진행 · 연출 (settings.html도 이 파일을 읽어 getSnow · setSnow만 쓴다)
//  - 마우스로 쓸면(손가락으로 끌어도) 눈이 털린다. 눈은 눈송이가 실제로 내려앉은 자리에만 쌓인다 — 털린 자리에는 한동안 눈송이가 더 내려 다시 덮인다
//  - 화면이 안 보일 때는 배경과 함께 멈춘다. 게임 화면에서는 읽지 않는다
(function () {
    'use strict';
    const PX = 3;                                // 픽셀 눈의 한 칸
    const bg = window.HemiBackground, host = document.querySelector('.home');

    // 고른 적이 없으면 켜짐. 시스템에서 '동작 줄이기'를 켠 사람에게는 꺼짐
    window.getSnow = () => { let v = null; try { v = localStorage.getItem('hemiSnow'); } catch (e) {} return v ? v === 'on' : !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
    window.setSnow = on => { try { localStorage.setItem('hemiSnow', on ? 'on' : 'off'); } catch (e) {} };
    if (!bg || !host) return;

    const inSeason = (d = new Date()) => (d.getMonth() === 11 && d.getDate() >= 24) || (d.getMonth() === 0 && d.getDate() === 1);
    const pixel = () => document.documentElement.getAttribute('data-theme-family') !== 'modern';
    const color = () => bg.lightBg ? '#8ea6c4' : pixel() ? '#d9f4ff' : '#ffffff';
    const snap = v => Math.round(v * dpr) / dpr; // 모양은 픽셀이지만 움직임까지 칸에 맞추면 끊겨 보인다 — 화면의 점에만 맞춘다

    let on = false, W = 0, H = 0, dpr = 1, look = '', hidden = 0;
    let seats = null, caps = [], flakes = [], base = 0, pile = null, dirty = false;   // dirty: 쌓인 눈을 모두 다시 그려야 한다
    const changed = new Set(), rising = new Set();   // 다시 그릴 의석 · 눈이 앉아 높아지는 중인 의석
    const REST = 1.5, EXTRA = 80;                // 털린 자리 위로 눈이 더 내리기까지(초) · 그때 더 내리는 눈송이의 수
    let goals = [], shown = [], bare = new Map(), path = [], last = null, bits = [], now = 0, landed = 0, spots = [], spotAt = 0, moreAt = 0;   // goals: 털리기 전 높이 · shown: 화면에 보이는 높이(caps를 부드럽게 따라간다) · spots: 눈이 모자란 자리 · bare: 털린 의석 → 털린 때 · path: 마우스가 지나온 자리 · bits: 흩날리는 눈가루

    // ---- 눈송이 ----
    function newFlake(anyY) {
        const z = Math.random();                 // 0 먼 눈 ~ 1 가까운 눈
        return { x: Math.random() * (W + 80) - 40, y: anyY ? Math.random() * H : -10, z, r: 1.4 + z * 2, vy: 24 + z * 34, sway: 6 + Math.random() * 12, ph: Math.random() * 6.28, sp: 0.4 + Math.random() * 0.7 };
    }

    // ---- 의석에 쌓인 눈 ----
    // 제목 · 버전 정보처럼 바탕 없이 놓인 글자의 자리 — 그 뒤의 의석에는 눈을 그리지 않는다 (글자가 안 읽힌다)
    function textBoxes() {
        const o = host.getBoundingClientRect(), range = document.createRange(), pad = bg.dotR * 1.6;
        return [...host.querySelectorAll('.home-title, .home-subtitle, .home-stage, .home-brand .status-line, .home-meta > div')].map(el => {
            range.selectNodeContents(el); const b = range.getBoundingClientRect();
            return { l: b.left - o.left - pad, r: b.right - o.left + pad, t: b.top - o.top - pad, b: b.bottom - o.top + pad, w: b.width };
        }).filter(b => b.w);
    }
    let boxes = [], boxKey = '', boxAt = 0;
    const covered = s => boxes.some(b => s.x > b.l && s.x < b.r && s.y > b.t && s.y < b.b);
    function drawPile() {
        const g = pile.getContext('2d');
        hidden = 0; changed.clear();
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        seats.forEach((s, i) => { if (!drawCap(g, i)) hidden++; });
    }
    // 의석 하나의 눈 — 글자 뒤라서 비워 두면 false
    function drawCap(g, i) {
        const s = seats[i], c = shown[i], r = bg.dotR;
        if (c < 0.12) return true;               // 너무 적으면 실선처럼 보이니 그리지 않는다
        if (covered(s)) return false;
        // 창 위의 눈처럼 윗면은 밝고 아래로 갈수록 그늘진다. 의석마다 봉우리가 조금씩 다른 쪽으로 기운다
        const a = 0.6 - c * 0.35, x0 = Math.cos(a) * r * 1.1, y0 = Math.sin(a) * r, h = r * (0.3 + c * 0.65), lean = ((i * 7919) % 11) / 10 - 0.5;
        g.globalAlpha = 1;
        if (pixel()) {                           // 같은 둥근 모양을 작은 칸으로 찍는다
            const q = Math.max(2, Math.round(r / 4)), tall = 0.75 * (r + h - y0), n = Math.max(2, Math.round(tall / q)), y = Math.round(s.y - y0), mid = Math.round(s.x);
            const wide = Array.from({ length: n }, (_, k) => { const t = (k + 0.4) / n; return Math.round(Math.sqrt(1 - t * t) * x0 / q - 0.5); });
            const row = (k, half, tone, from = -half) => { g.fillStyle = tone; g.fillRect(mid + (from - 0.5) * q, y - (k + 1) * q, (half - from + 1) * q, q); };
            for (let k = 0; k < n; k++) row(k, wide[k], k === n - 1 ? '#f2fcff' : k >= n / 2 ? '#d3ecf6' : k ? '#aecbd9' : '#86a6b6');
            // 위에서 받는 빛 — 바깥으로 드러난 칸도 밝게, 한쪽 아래로는 눈이 조금 흘러내린다
            for (let k = Math.floor(n / 2); k < n - 1; k++) { const up = wide[k + 1]; if (wide[k] > up) { row(k, -up - 1, '#f2fcff', -wide[k]); row(k, wide[k], '#f2fcff', up + 1); } }
            const w = Math.max(1, Math.round(wide[0] * 0.6)), from = lean < 0 ? -wide[0] + 1 : wide[0] - w; if (c > 0.3) row(-1, from + w - 1, '#7896a6', from);
            return true;
        }
        const top = s.y - r - h * 0.7, low = s.y - y0, H = low - top, mx = s.x + x0 * lean * 0.35, fill = g.createLinearGradient(0, top, 0, low);
        (bg.lightBg ? ['#adc3dd', '#c9d8e9', '#e6eef6'] : ['#ffffff', '#dfe7f0', '#8d9eb1']).forEach((v, k) => fill.addColorStop(k / 2, v));
        g.fillStyle = fill; g.globalAlpha = bg.lightBg ? 1 : 0.88; g.beginPath(); g.moveTo(s.x - x0, low);
        g.bezierCurveTo(s.x - x0 * 1.04, low - H * 0.62, mx - x0 * 0.56, top, mx, top); g.bezierCurveTo(mx + x0 * 0.56, top, s.x + x0 * 1.04, low - H * 0.62, s.x + x0, low);
        // 아랫선은 의석의 둥근 면을 따라 살짝 몽글몽글하게
        const N = 3, under = u => low - r * 0.2 * (1 - u * u); let u0 = 1;
        for (let k = 1; k <= N; k++) { const u1 = 1 - k * 2 / N, um = (u0 + u1) / 2; g.quadraticCurveTo(s.x + x0 * um, under(um) + r * 0.2, s.x + x0 * u1, under(u1)); u0 = u1; }
        g.fill();
        return true;
    }
    // 눈이 앉은 의석만 다시 그린다 (의석 사이가 넓어 옆 의석의 눈은 지워지지 않는다)
    function redrawCaps() {
        const g = pile.getContext('2d'), r = bg.dotR; g.setTransform(dpr, 0, 0, dpr, 0, 0);
        for (const i of changed) { const s = seats[i]; g.clearRect(s.x - r * 1.5, s.y - r * 2.1, r * 3, r * 2.6); drawCap(g, i); }
        changed.clear();
    }

    // ---- 창 위에 쌓인 눈 ---- 창마다 작은 캔버스를 위쪽 모서리에 얹고, 더 쌓였을 때만 다시 그린다
    const COL = 3, SIDE = 9, OVER = 6, TOP = 36, DROP = 36, MOST = 28;   // 칸 너비 · 캔버스의 양옆 여유 · 창 옆으로 넘치는 폭 · 위로 · 모서리 아래로 · 가장 높이
    let drifts = [];
    // 완만하게 오르내리는 줄 (0 ~ 1)
    function wavy(n, step) {
        const pts = Array.from({ length: Math.ceil(n / step) + 2 }, Math.random);
        return Array.from({ length: n }, (_, i) => { const t = i / step, k = Math.floor(t), f = (1 - Math.cos((t - k) * Math.PI)) / 2; return pts[k] * (1 - f) + pts[k + 1] * f; });
    }
    // 둥근 눈 더미가 이어진 줄 (0 ~ 1)
    function mounds(n) {
        const out = [];
        while (out.length < n) { const len = 9 + Math.floor(Math.random() * 15), tall = 0.45 + Math.random() * 0.55; for (let k = 0; k < len; k++) { const u = (k + 0.5) / len * 2 - 1; out.push(tall * (1 - u * u)); } }
        return out.slice(0, n).map((v, i, a) => ((a[i - 2] ?? v) + 2 * (a[i - 1] ?? v) + 3 * v + 2 * (a[i + 1] ?? v) + (a[i + 2] ?? v)) / 9);
    }
    // 모서리 아래로 흘러내린 길이(px) — 앞면으로는 아주 조금, 군데군데 한 방울씩 더. 양 끝은 창 옆면을 타고 길게
    function flow(n) {
        const out = mounds(n).map(v => 1.5 + v * 3.5);
        for (let i = 14 + Math.random() * 16; i < n - 14; i += 24 + Math.random() * 26) { const half = 2.5 + Math.random() * 2, more = 3 + Math.random() * 4; for (let k = Math.ceil(i - half); k <= i + half; k++) out[k] += more * (1 - Math.pow((k - i) / half, 2)); }
        const SHAPE = [0.8, 1, 0.97, 0.66, 0.38, 0.23, 0.12];
        [0, 1].forEach(end => { const len = 17 + Math.random() * 14; SHAPE.forEach((v, k) => { const i = end ? n - 1 - k : k; if (i >= 0 && i < n) out[i] = Math.max(out[i], len * v); }); });
        return out;
    }
    const limit = (d, i) => MOST * Math.sqrt(Math.min(1, (Math.min(i, d.h.length - 1 - i) + 0.5) * COL / 30));   // 양 끝은 둥글게
    function makeDrift(el) {
        const c = document.createElement('canvas'); c.className = 'hemi-drift'; c.setAttribute('aria-hidden', 'true'); host.appendChild(c);
        return { el, c, x: -1, y: -1, w: 0, h: [], v: [], goal: [], drop: [], bare: 0, stale: true, at: 0 };
    }
    function placeDrift(d) {
        const x = d.el.offsetLeft, y = d.el.offsetTop, w = d.el.offsetWidth;
        if (x === d.x && y === d.y && w === d.w && d.dpr === dpr) return;
        if (w !== d.w) {
            const n = Math.max(1, Math.round((w + OVER * 2) / COL)), a = wavy(n, 40), b = mounds(n), base = d.h.length ? d.goal.reduce((p, q) => p + q, 0) / d.goal.length : 14;
            d.h = a.map((v, i) => base * (0.5 + v * 0.4 + b[i] * 0.55));
            d.drop = flow(n);
            d.h = d.h.map((v, i) => Math.min(v, limit(d, i))); d.goal = d.h.slice(); d.v = d.h.slice(); d.bare = 0;
        }
        d.x = x; d.y = y; d.w = w; d.dpr = dpr;
        const cw = w + SIDE * 2, ch = TOP + DROP;
        d.c.width = Math.round(cw * dpr); d.c.height = Math.round(ch * dpr);
        d.c.style.cssText = `left:${x - SIDE}px;top:${y - TOP}px;width:${cw}px;height:${ch}px`;
        d.stale = true; d.at = 0;
    }
    function drawDrift(d) {
        const g = d.c.getContext('2d'), n = d.v.length, x0 = SIDE - OVER, drop = d.drop.map((v, i) => v * Math.min(1, d.v[i] / 4) * Math.pow(Math.min(1, d.v[i] / (d.goal[i] || 1)), 1.5));   // 눈이 없는 자리는 늘어지지 않고, 다시 쌓일 때는 위가 차면서 흘러내린다
        g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, d.w + SIDE * 2, TOP + DROP);
        if (pixel()) {
            const top = d.v.map(v => Math.round(v / PX)), low = drop.map(v => Math.round(v / PX));
            for (let i = 0; i < n; i++) {
                const all = top[i] + low[i]; if (all <= 0) continue;
                // 윗면은 밝고, 모서리를 넘어간 앞면 · 옆면은 아래로 갈수록 그늘진다
                let k = 0; const band = (to, tone) => { to = Math.min(all, to); if (to > k) { g.fillStyle = tone; g.fillRect(x0 + i * COL, TOP - (top[i] - k) * PX, COL, (to - k) * PX); k = to; } };
                band(Math.min(2, Math.max(1, top[i])), '#e9f9ff'); band(Math.ceil(top[i] * 0.6), '#c3dce8'); band(top[i], '#a9c6d4'); band(low[i] > 1 ? all - 1 : all, '#97b5c4'); band(all, '#7f9dad');
            }
            return;
        }
        const fill = g.createLinearGradient(0, TOP - MOST * 0.8, 0, TOP + 24);
        (bg.lightBg ? ['#bfd0e4', '#e2ebf4', '#c2d2e4'] : ['#ffffff', '#c3ced9', '#8d9eb1']).forEach((c, i) => fill.addColorStop([0, 0.52, 1][i], c));
        const line = (ys, back) => { for (let k = 0; k < n; k++) { const i = back ? n - 1 - k : k, j = back ? Math.max(0, i - 1) : Math.min(n - 1, i + 1); g.quadraticCurveTo(x0 + (i + 0.5) * COL, ys[i], x0 + ((i + j) / 2 + 0.5) * COL, (ys[i] + ys[j]) / 2); } };
        // 양 끝은 창 옆으로 살짝 부풀었다가 아래로 흘러내린다
        const L = x0 + COL / 2, R = x0 + (n - 0.5) * COL, e = n - 1, puffy = Math.min(1, d.v[0] / 4) * 3, puffyR = Math.min(1, d.v[e] / 4) * 3;
        g.fillStyle = fill; g.beginPath(); g.moveTo(L, TOP - d.v[0]);
        line(d.v.map(v => TOP - v), false); g.bezierCurveTo(R + puffyR, TOP - d.v[e] * 0.6, R + puffyR, TOP + drop[e] * 0.7, R, TOP + drop[e]);
        line(drop.map(v => TOP + v), true); g.bezierCurveTo(L - puffy, TOP + drop[0] * 0.7, L - puffy, TOP - d.v[0] * 0.6, L, TOP - d.v[0]); g.fill();
    }
    // 한 송이가 내려앉은 자리와 그 둘레가 조금 높아진다 — 털린 자리는 원래 높이까지 두툼하게, 이미 쌓인 자리는 아주 조금씩
    function land(d, x) {
        const at = Math.round((x - d.x + OVER) / COL), n = d.h.length;
        for (let j = -6; j <= 6; j++) {
            const i = at + j, u = 1 - Math.pow(j / 7, 2); if (i < 0 || i >= n) continue;
            const room = d.goal[i] - d.h[i];
            d.h[i] += room > d.goal[i] * 0.1 ? Math.min(room, 4.5 * u) : Math.max(0, limit(d, i) - d.h[i]) / MOST * 0.25 * u;
        }
        for (let i = 1; i < n; i++) { const k = d.h[i] - d.h[i - 1]; if (Math.abs(k) > 1.5) { const m = (Math.abs(k) - 1.5) / 2 * Math.sign(k); d.h[i] -= m; d.h[i - 1] = Math.min(limit(d, i - 1), d.h[i - 1] + m); } }   // 가파르면 흘러내린다
        d.h.forEach((v, i) => { if (v > d.goal[i]) d.goal[i] = v; });
        landed++; d.moving = true;
    }

    // ---- 쓸기 ---- 마우스가 지나간 선을 따라 의석과 창 위의 눈을 턴다
    function puff(x, y, n, vx) {
        for (; n > 0 && bits.length < 90; n--) bits.push({ x: x + (Math.random() - 0.5) * 16, y: y - Math.random() * 6, vx: vx * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 70, r: 1.2 + Math.random() * 1.8, t: 0, life: 0.5 + Math.random() * 0.5 });
    }
    function sweep(x, y, vx) {
        const r = bg.dotR, reach = r + 13;
        for (let k = 0; k < seats.length; k++) {
            const s = seats[k], dx = x - s.x, dy = y - (s.y - r * 0.5);
            if (caps[k] < 0.05 || dx * dx + dy * dy > reach * reach) { if (bare.has(k) && dx * dx + dy * dy <= reach * reach) bare.set(k, now); continue; }
            if (caps[k] >= 0.12 && !covered(s)) puff(s.x, s.y - r, 3, vx);
            caps[k] = shown[k] = 0; bare.set(k, now); changed.add(k);
        }
        for (const d of drifts) {
            const edge = x < d.x + 8 || x > d.x + d.w - 8;   // 옆면에 흘러내린 눈은 더 아래에서도 털린다
            if (y < d.y - MOST - 10 || y > d.y + (edge ? DROP : 14) || x < d.x - 20 || x > d.x + d.w + 20) continue;
            const at = (x - d.x + OVER) / COL, R = 10; let off = 0;
            if (y < d.y - (d.h[Math.max(0, Math.min(d.h.length - 1, Math.round(at)))] || 0) - 12) continue;   // 눈보다 한참 위를 지나간다
            for (let i = Math.max(0, Math.ceil(at - R)); i <= Math.min(d.h.length - 1, at + R); i++) {
                const u = Math.max(0, (Math.abs(i - at) - 3) / (R - 3)), v = d.goal[i] * u * u * (3 - 2 * u);
                if (d.h[i] > v) { off += d.h[i] - v; d.h[i] = v; } if (d.v[i] > d.h[i]) d.v[i] = d.h[i];
            }
            d.bare = now;
            if (off > 1) { d.stale = true; d.at = 0; puff(x, d.y - 4, Math.min(5, Math.ceil(off / 14)), vx); }
        }
    }
    function sweepPath(dt) {
        if (!path.length) return;
        const o = host.getBoundingClientRect();
        for (const p of path) {
            if (!p) { last = null; continue; }
            const x = p.x - o.left, y = p.y - o.top, a = last || { x, y }, len = Math.hypot(x - a.x, y - a.y), n = Math.max(1, Math.ceil(len / 10)), vx = Math.max(-160, Math.min(160, (x - a.x) / Math.max(dt, 0.016) * 0.25));
            for (let i = 1; i <= n; i++) sweep(a.x + (x - a.x) * i / n, a.y + (y - a.y) * i / n, vx);
            last = { x, y };
        }
        path = [];
    }
    // 눈이 모자란 자리 — 그 위로 눈송이를 조금 더 내린다 (저절로 차오르지 않는다)
    function findSpots() {
        spots = [];
        const behind = s => drifts.some(d => s.x > d.x && s.x < d.x + d.w && s.y > d.y && s.y < d.y + d.el.offsetHeight);   // 창 뒤의 의석은 보이지 않는다
        for (const [k, at] of bare) { if (caps[k] >= goals[k] * 0.95) bare.delete(k); else if (now - at > REST && goals[k] >= 0.12 && !covered(seats[k]) && !behind(seats[k])) spots.push({ k }); }
        for (const d of drifts) if (d.bare && now - d.bare > REST) { const before = spots.length; for (let i = 1; i < d.h.length - 1; i += 4) if (d.h[i] < d.goal[i] * 0.85) spots.push({ d, i }); if (spots.length === before) d.bare = 0; }
    }
    // 그 자리에 가서 앉도록 바람과 흔들림을 거꾸로 셈해 위에서 띄운다
    function aimed() {
        const q = spots[Math.floor(Math.random() * spots.length)], f = newFlake(false);
        const x = q.d ? q.d.x - OVER + (q.i + Math.random() * 4) * COL : seats[q.k].x + (Math.random() - 0.5) * bg.dotR, y = q.d ? q.d.y - q.d.v[q.i] : seats[q.k].y - bg.dotR;
        f.z = 0.45 + Math.random() * 0.55; f.r = 1.4 + f.z * 2; f.vy = 42 + f.z * 38 + Math.random() * 10; f.extra = q;
        const t = (y - f.y) / f.vy; f.x = x - 5 * t - Math.sin(f.ph + f.sp * t) * f.sway;
        return f;
    }
    // 보이는 높이가 쌓인 높이를 부드럽게 따라간다
    function ease(dt) {
        const e = 1 - Math.exp(-dt * 4);
        for (const k of rising) { const left = caps[k] - shown[k]; if (Math.abs(left) < 0.01) { shown[k] = caps[k]; rising.delete(k); } else shown[k] += left * e; changed.add(k); }
        for (const d of drifts) {
            if (!d.moving) continue;
            let more = false; for (let i = 0; i < d.h.length; i++) { const left = d.h[i] - d.v[i]; if (Math.abs(left) < 0.05) d.v[i] = d.h[i]; else { d.v[i] += left * e; more = true; } }
            d.moving = more; d.stale = true;
        }
    }
    const track = e => { if (on) { if (path.length > 60) path.shift(); path.push(host.contains(e.target) ? { x: e.clientX, y: e.clientY } : null); } };
    window.addEventListener('pointermove', track, { passive: true, capture: true });
    window.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') path.push(null); track(e); }, { passive: true, capture: true });   // 손가락은 떼었다 다른 곳을 짚는다
    document.documentElement.addEventListener('pointerleave', () => { if (on) path.push(null); });

    // ---- 한 장면 ---- 반원 배경이 그린 다음에 불린다
    function sync(size) {
        if (seats !== bg.seats || W !== size.W || H !== size.H || dpr !== size.dpr) {
            const level = goals.length ? goals.reduce((a, c) => a + c, 0) / goals.length : 0.16;
            W = size.W; H = size.H; dpr = size.dpr; seats = bg.seats;
            pile = document.createElement('canvas'); pile.width = Math.round(W * dpr); pile.height = Math.round(H * dpr);
            // 처음부터 바깥 줄에는 조금 쌓여 있다 — 안쪽 줄은 바깥 줄에 가려 덜 쌓인다
            const rows = seats.reduce((m, s) => Math.max(m, s.row), 1);
            changed.clear(); boxAt = 0; caps = seats.map(s => Math.min(1, level * 2 * Math.pow(s.row / rows, 1.5) * (0.6 + Math.random() * 0.8)));
            goals = caps.slice(); shown = caps.slice(); bare.clear(); rising.clear(); spots = []; bits = [];
            base = Math.round(Math.min(170, Math.max(45, W * H / 8500))); flakes = Array.from({ length: base }, () => newFlake(true));
            dirty = true;
        }
        drifts.forEach(placeDrift);
    }
    function step(dt) {
        const r = bg.dotR;
        if (now - spotAt > 0.5) { spotAt = now; findSpots(); }
        moreAt += dt * Math.min(14, 3 + spots.length * 0.25);
        if (!spots.length || flakes.length > base + EXTRA) moreAt = 0;
        for (; moreAt >= 1; moreAt--) flakes.push(aimed());
        flakes = flakes.filter(f => {
            const y0 = f.y, again = () => { if (!f.extra) Object.assign(f, newFlake(false)); return !f.extra; };   // 더 내린 눈송이는 앉으면 그만
            f.y += f.vy * dt; f.ph += f.sp * dt; f.x += 5 * dt;
            if (f.y > H + 10) return again();
            const x = f.x + Math.sin(f.ph) * f.sway;
            for (const d of drifts) {            // 셋에 하나쯤은 창 위에 앉고, 나머지는 창 뒤로 지나가 아래 창과 의석까지 간다
                if (x < d.x - OVER || x > d.x + d.w + OVER) continue;
                const top = d.y - (d.v[Math.min(d.v.length - 1, Math.round((x - d.x + OVER) / COL))] || 0);
                if (y0 < top && f.y >= top && (f.extra ? f.extra.d === d : Math.random() < 0.35)) { land(d, x); return again(); }
            }
            for (let k = 0; k < seats.length; k++) {
                const s = seats[k]; if ((f.extra && f.extra.k !== k) || Math.abs(x - s.x) >= r || f.y < s.y - r * 2 || y0 > s.y) continue;
                const top = s.y - r - (shown[k] < 0.12 ? 0 : r * (0.3 + shown[k] * 0.65) * 0.6), short = caps[k] < goals[k] * 0.95;
                if (y0 < top && f.y >= top && (short || Math.random() > caps[k] * 0.8 + 0.2) && !covered(s)) {
                    caps[k] = Math.min(1, short ? Math.min(Math.max(goals[k], 0.14), caps[k] + Math.max(0.14, goals[k] * 0.45)) : caps[k] + 0.08); if (caps[k] > goals[k]) goals[k] = caps[k];
                    landed++; rising.add(k); return again();
                }
            }
            return true;
        });
    }
    // 둥근 눈송이는 한 번 그려 두고 찍는다 (송이마다 원을 새로 그리는 것보다 가볍다)
    let flakeArt = null;
    function flakeImage() {
        const c = document.createElement('canvas'); c.width = c.height = 20;
        const g = c.getContext('2d'); g.fillStyle = color(); g.beginPath(); g.arc(10, 10, 8, 0, 6.2832); g.fill();
        return c;
    }
    function scene(ctx, size, t, dt) {
        now = t; sync(size); step(dt); sweepPath(dt); ease(dt);
        const v = color() + pixel(); if (v !== look) { look = v; dirty = true; flakeArt = null; drifts.forEach(d => { d.stale = true; d.at = 0; }); }
        if (t - boxAt > 2) { boxAt = t; boxes = textBoxes(); const k = JSON.stringify(boxes); if (k !== boxKey) { boxKey = k; dirty = true; } }   // 글자 자리는 가끔만 잰다
        if (dirty) { drawPile(); dirty = false; } else if (changed.size) redrawCaps();
        // 창 위의 눈은 한 장면에 하나씩만 — 한꺼번에 그리면 그 순간 끊긴다
        const d = drifts.find(d => d.w && d.stale && (!d.at || t - d.at > 0.06));
        if (d) { drawDrift(d); d.at = t; d.stale = false; }
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(pile, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = color();
        const px = pixel(), dim = bg.lightBg ? 0.85 : 0.75;
        if (!px && !flakeArt) flakeArt = flakeImage();
        for (const f of flakes) {
            const x = f.x + Math.sin(f.ph) * f.sway;
            ctx.globalAlpha = (0.3 + f.z * 0.7) * dim;
            if (!px) { const q = f.r * 1.25; ctx.drawImage(flakeArt, x - q, f.y - q, q * 2, q * 2); continue; }
            const X = snap(x), Y = snap(f.y);
            ctx.fillRect(X, Y, PX, PX);
            if (f.z > 0.62) { ctx.fillRect(X - PX, Y, PX, PX); ctx.fillRect(X + PX, Y, PX, PX); ctx.fillRect(X, Y - PX, PX, PX); ctx.fillRect(X, Y + PX, PX, PX); }
        }
        bits = bits.filter(b => (b.t += dt) < b.life);
        for (const b of bits) {                  // 털린 눈가루
            b.vy += 260 * dt; b.x += b.vx * dt; b.y += b.vy * dt; ctx.globalAlpha = (1 - b.t / b.life) * dim;
            if (px) ctx.fillRect(snap(b.x), snap(b.y), PX, PX); else ctx.drawImage(flakeArt, b.x - b.r * 1.25, b.y - b.r * 1.25, b.r * 2.5, b.r * 2.5);
        }
        ctx.globalAlpha = 1;
    }

    // ---- 켜고 끄기 ----
    function refresh() {
        const want = inSeason() && getSnow();
        if (want === on) return;
        on = want;
        drifts.forEach(d => d.c.remove()); drifts = [];
        seats = null; caps = []; goals = []; shown = []; rising.clear(); spots = []; bare.clear(); path = []; last = null; bits = []; look = ''; boxAt = 0; boxKey = '';
        if (on) drifts = [...host.querySelectorAll('.home-menu, .home-news')].map(makeDrift);
        bg.setOverlay(on ? scene : null);
    }
    window.addEventListener('storage', e => { if (e.key === 'hemiSnow' || e.key === null) refresh(); });   // 설정 창에서 바꾸면 바로
    setInterval(refresh, 60000);                 // 켜 둔 채 날짜가 바뀔 때
    refresh();
    window.HemiSnow = {
        refresh, inSeason, get on() { return on; }, get hidden() { return hidden; }, get flakes() { return flakes.length; }, get landed() { return landed; },
        get seatSnow() { return caps.reduce((a, c) => a + c, 0); }, get driftSnow() { return drifts.map(d => d.h.reduce((a, c) => a + c, 0)); }
    };
})();
