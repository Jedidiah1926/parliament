// ===== 스크립트 실행 공간 (1.7.9 미리보기) =====
// 시나리오 · 챌린지에 든 코드(JavaScript · Lua · Python)를 게임과 떨어진 곳에서 돌린다. 남이 만든 코드를 받아 돌려도 안전하도록:
//   - 출처가 없는 iframe(sandbox="allow-scripts") 안의 워커 — 게임 화면 · 세이브 · 이 기기의 저장 공간에 닿지 않는다
//   - CSP default-src 'none' — 인터넷에 연결할 수 없다
//   - 한 번 부를 때마다 시간 제한(LIMIT) — 끝나지 않으면 그 스크립트만 끈다
//   - 코드가 돌려주는 것은 "효과 목록"뿐. 게임이 이미 아는 시나리오 효과(docs/MODDING.md)만 적용한다 (js/preview/script.js)
// 세 언어의 game 기능은 모두 아래 workerMain의 api 하나에서 나온다 — 목록은 docs/SCRIPTING.md.
(function () {
    'use strict';
    const LIMIT = 1000, BOOT = 15000, HOOKS = ['on_start', 'on_day', 'on_month', 'on_year', 'on_election', 'on_event', 'on_decision', 'on_focus'];
    const LANGS = { js: { name: 'JavaScript', ext: 'js' }, lua: { name: 'Lua', ext: 'lua', src: 'js/preview/lang/lua.js' }, python: { name: 'Python', ext: 'py', src: 'js/preview/lang/python.js' } };

    // ---- 워커 안 — 이 함수의 글자가 그대로 워커가 된다. 바깥 이름을 쓰지 말 것 ----
    function workerMain(HOOKS) {
        const post = self.postMessage.bind(self); let snap = {}, out = [], logs = [], fns = {};
        const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; }, str = v => String(v == null ? '' : v).slice(0, 4000);
        const say = (...a) => { if (logs.length < 100) logs.push(a.map(x => (typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })())).join(' ').slice(0, 1000)); };
        const eff = o => { if (out.length >= 500) throw new Error('too many effects'); out.push(o); };
        const party = ref => { const l = snap.parties || [], r = String(ref == null ? 'ruling' : ref), top = f => l.filter(f).sort((a, b) => b.seats - a.seats)[0];
            return (r === 'ruling' ? top(p => p.ruling) : r === 'largest' ? top(() => true) : r === 'opposition' ? top(p => !p.ruling) : l.find(p => String(p.id) === r || p.name === r || p.short === r)) || null; };
        const refOf = ref => { const p = party(ref); if (!p) throw new Error('party not found: ' + ref); return p; };
        const api = {
            year: () => snap.date.y, month: () => snap.date.m, day: () => snap.date.d, date: () => snap.date.text, nation: () => snap.nation || '',
            var: name => num((snap.vars || {})[str(name)]), set_var(name, v) { snap.vars[str(name)] = num(v); eff({ set_var: { name: str(name), value: num(v) } }); }, add_var(name, v) { api.set_var(name, api.var(name) + num(v)); },
            flag: name => !!(snap.flags || {})[str(name)], set_flag(name) { snap.flags[str(name)] = true; eff({ set_flag: str(name) }); }, clear_flag(name) { delete snap.flags[str(name)]; eff({ clear_flag: str(name) }); },
            parties: () => (snap.parties || []).map(p => ({ ...p })), party: ref => { const p = party(ref); return p ? { ...p } : null; },
            seats: ref => (party(ref) || { seats: 0 }).seats, support: ref => (party(ref) || { support: 0 }).support, ruling_seats: () => num(snap.ruling_seats),
            change_support(ref, v) { const p = refOf(ref); p.support = Math.max(0, Math.min(100, p.support + num(v))); eff({ support: { party: String(p.id), add: num(v) } }); },
            approval: of => num((snap.approval || {})[of || 'cabinet']), change_approval(v, of) { const k = of || 'cabinet'; snap.approval[k] = Math.max(0, Math.min(100, num(snap.approval[k]) + num(v))); eff({ approval: { of: k, add: num(v) } }); },
            economy: k => num((snap.economy || {})[k]), change_economy(k, v) { if (!(k in (snap.economy || {}))) throw new Error('unknown indicator: ' + k); snap.economy[k] = num(snap.economy[k]) + num(v); eff({ economy: { indicator: k, add: num(v) } }); },
            event(id) { eff({ fire_event: str(id) }); }, notice(t) { eff({ toast: str(t) }); }, message(title, t) { eff({ message: { title: str(title), text: str(t) } }); }, news(title, body) { eff({ article: { title: str(title), body: str(body) } }); },
            effect(o) { if (!o || typeof o !== 'object') throw new Error('effect() needs an object'); eff(JSON.parse(JSON.stringify(o))); },
            chance: p => Math.random() * 100 < num(p), random: (a, b) => { const lo = Math.ceil(Math.min(num(a), num(b))), hi = Math.floor(Math.max(num(a), num(b))); return lo + Math.floor(Math.random() * (hi - lo + 1)); }, log: say,
        };
        // 줄 번호 — 언어마다 오류 글의 모양이 다르다
        const lineOf = (lang, e) => { const t = String((e && e.stack) || '') + '\n' + String((e && e.message) || e); let m; if (lang === 'js') { m = /<anonymous>:(\d+)(?::\d+)?\)?/.exec(t); return m ? Math.max(1, +m[1] - 2) : 0; } if (lang === 'lua') { m = /\]:(\d+):/.exec(t); return m ? +m[1] : 0; } const all = [...t.matchAll(/line (\d+)/g)]; return all.length ? +all[all.length - 1][1] : 0; };
        const clean = (lang, e) => { let t = String((e && e.message) || e); if (lang === 'lua') t = t.replace(/\[string "[\s\S]*?"\]:\d+:\s*/g, '').split('\nstack traceback')[0]; if (lang === 'python') { const l = t.trim().split('\n'); t = l[l.length - 1]; } return t.slice(0, 400); };
        const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        // 실행기가 자기 wasm을 "내려받는" 자리에 우리가 가진 것을 준다. 준비가 끝나면 없앤다
        const lend = b64 => { self.fetch = async () => new Response(bytes(b64), { headers: { 'content-type': 'application/wasm' } }); };
        const off = () => ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'importScripts', 'indexedDB', 'caches', 'Worker', 'BroadcastChannel', 'postMessage'].forEach(k => { try { Object.defineProperty(self, k, { value: undefined, configurable: true }); } catch (e) { /* 없는 것 */ } });
        const start = {
            async js(code) { off(); const g = Object.freeze({ ...api }); fns = new Function('game', 'print', code + '\n;return {' + HOOKS.map(h => `${h}: typeof ${h} === "function" ? ${h} : null`).join(',') + '};')(g, say); },
            async lua(code, wasm) {
                lend(wasm); const f = new self.wasmoon.LuaFactory('https://sandbox.invalid/lua.wasm'), lua = await f.createEngine({ enableProxy: false, injectObjects: false, openStandardLibs: true }); off();
                ['os', 'io', 'debug', 'package', 'require', 'dofile', 'loadfile'].forEach(k => lua.global.set(k, undefined)); lua.global.set('game', api); lua.global.set('print', say);
                await lua.doString(code); HOOKS.forEach(h => { const fn = lua.global.get(h); fns[h] = typeof fn === 'function' ? fn : null; });
            },
            async python(code, wasm) {
                lend(wasm); const err = [], mp = await self.loadMicroPython({ heapsize: 8 * 1024 * 1024, stdout: say, stderr: t => err.push(t) }); off();
                // 파이썬 쪽 game — 모든 기능을 JSON으로 주고받아 목록 · 사전이 파이썬 것으로 보인다
                mp.registerJsModule('_hemi', { call: (name, args) => { const r = api[name](...JSON.parse(args)); return JSON.stringify(r === undefined ? null : r); } });
                mp.runPython('import json as _j, _hemi as _h\nclass _Game:\n    def __getattr__(self, name):\n        return lambda *a: _j.loads(_h.call(name, _j.dumps(a)))\ngame = _Game()\ndel _Game\n');
                mp.runPython(code); HOOKS.forEach(h => { const fn = mp.globals.get(h); fns[h] = typeof fn === 'function' ? fn : null; });
            },
        };
        let lang = 'js';
        self.onmessage = async e => {
            const m = e.data; out = []; logs = [];
            try {
                if (m.t === 'boot') { lang = m.lang; snap = { date: { y: 2000, m: 1, d: 1, text: '2000-01-01' }, vars: {}, flags: {}, parties: [], approval: {}, economy: {} }; await start[lang](m.code, m.wasm); out = []; post({ id: m.id, ok: true, hooks: HOOKS.filter(h => fns[h]), logs }); return; }
                snap = m.snap; if (fns[m.hook]) { const r = fns[m.hook](...m.args); if (r && typeof r.then === 'function' && lang === 'js') await r; } post({ id: m.id, ok: true, effects: JSON.parse(JSON.stringify(out)), logs });
            } catch (x) { post({ id: m.id, ok: false, error: clean(lang, x), line: lineOf(lang, x), logs }); }
        };
    }
    // ---- iframe 안 — 워커를 만들고 시간을 잰다 ----
    function relayMain() {
        const W = new Map(), T = new Map(), up = m => parent.postMessage({ hemiBox: 1, ...m }, '*');
        const kill = key => { const w = W.get(key); if (w) { w.terminate(); W.delete(key); } };
        addEventListener('message', e => {
            if (e.source !== parent) return; const m = e.data; if (!m || !m.key) return;
            if (m.t === 'stop') { kill(m.key); return; }
            if (m.t === 'boot') { kill(m.key); const w = new Worker(URL.createObjectURL(new Blob(m.parts, { type: 'text/javascript' }))); W.set(m.key, w); w.onmessage = ev => { const r = ev.data; if (!r || !T.has(r.id)) return; clearTimeout(T.get(r.id)); T.delete(r.id); up(r); }; w.onerror = ev => { ev.preventDefault(); [...T.keys()].filter(id => id.startsWith(m.key + '#')).forEach(id => { clearTimeout(T.get(id)); T.delete(id); up({ id, ok: false, error: ev.message || 'error', line: 0, logs: [] }); }); }; }
            const w = W.get(m.key); if (!w) { up({ id: m.id, ok: false, error: 'stopped', stopped: true, logs: [] }); return; }
            T.set(m.id, setTimeout(() => { T.delete(m.id); kill(m.key); up({ id: m.id, ok: false, error: 'timeout', timeout: true, line: 0, logs: [] }); }, m.limit)); const { parts, ...rest } = m; w.postMessage(rest);
        });
        up({ ready: true });
    }

    let frame = null, ready = null, seq = 0; const waits = new Map();
    function open() {
        if (ready) return ready;
        ready = new Promise(res => {
            frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1; frame.title = 'script'; frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
            frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:; worker-src blob:"><script>(${relayMain})()</` + 'script>';
            addEventListener('message', e => { if (!frame || e.source !== frame.contentWindow || !e.data || e.data.hemiBox !== 1) return; if (e.data.ready) { res(); return; } const w = waits.get(e.data.id); if (w) { waits.delete(e.data.id); w(e.data); } });
            document.body.appendChild(frame);
        });
        return ready;
    }
    const ask = async (key, m, limit, parts) => { await open(); const id = `${key}#${++seq}`; return new Promise(res => { waits.set(id, res); frame.contentWindow.postMessage({ ...m, key, id, limit, parts }, '*'); }); };
    // Lua · Python 실행기는 처음 쓸 때 한 번만 읽는다
    const loading = {};
    const engine = lang => { const L = LANGS[lang]; if (!L.src) return Promise.resolve({ js: '', wasm: '' }); return loading[lang] = loading[lang] || new Promise((res, rej) => { const s = document.createElement('script'); s.src = L.src; s.onload = () => { s.remove(); res(window.HemiLangSrc[lang]); }; s.onerror = () => { delete loading[lang]; rej(new Error(L.src)); }; document.head.appendChild(s); }); };

    window.HemiSandbox = {
        LANGS, HOOKS, LIMIT,
        // 코드를 읽어 준비한다 → { ok, hooks: [쓸 수 있는 자리], logs, error, line }
        async boot(key, lang, code) { if (!LANGS[lang]) return { ok: false, error: 'language', logs: [] }; const src = await engine(lang); return ask(key, { t: 'boot', lang, code: String(code || ''), wasm: src.wasm }, lang === 'js' ? LIMIT + 1000 : BOOT, [src.js, '\n;(' + workerMain + `)(${JSON.stringify(HOOKS)});`]); },
        // 자리 하나를 부른다 → { ok, effects, logs, error, line, timeout }
        call: (key, hook, args, snap) => ask(key, { t: 'call', hook, args: args || [], snap }, LIMIT),
        stop(key) { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ t: 'stop', key }, '*'); },
    };
})();
