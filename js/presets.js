// ===== Hemicycle — 프리셋 목록/불러오기 (index.html·main.html 공용) =====
// 프리셋은 두 가지 경로로 모인다:
//   1) 내장 프리셋(BUILTIN) — presets/*.js에 JS로 감싸 두고 <script>로 불러온다.
//      데스크톱 앱(Electron)은 file://로 열려 fetch로 JSON을 읽을 수 없기 때문.
//      (예전의 presets/index.json 목록은 웹(http)에서만 읽혀서, 브라우저 판을 끝내며 없앴다)
//   2) 모드 · 창작마당 프리셋(데스크톱 앱) — 모드 폴더나 구독한 창작마당 아이템에 든 세이브 파일.
//      목록은 앱이 넘겨주고(window.hemicycleDesktop.modPresets), 상태는 고를 때 앱에서 읽어 온다 (electron/mods.js 참고)
// 각 프리셋은 { id, title, description, date(게임 속 시작 날짜), tutorial, comingSoon, langs, ... } 형태로 통일되고, id로 다시 찾아 상태를 불러온다.
// 언어별 파일 (1.6.0): langs = { en: { script | key, title?, description? } } — 내장 프리셋의 이름 · 설명은 presets.* 키(lang/*.js) — 지금 언어의 파일이 있으면 그 파일을,
// 없으면 기본(한국어) 파일을 그대로 쓴다. 화면 번역(js/lang.js)으로 데이터를 바꿔 끼우는 예전 방식(경로 덮어쓰기)은 없앴다.
// 내장 프리셋의 언어 파일은 HEMI_PRESET_DATA['<id>@<언어>']에 담는다 (예: presets/tutorial.en.js).
// 모드 · 창작마당에서 내장 프리셋에 언어 파일을 더할 수도 있다 (electron/mods.js의 presetLangs).
// comingSoon이면 목록에 "준비 중"으로 보이기만 하고 고를 수는 없다.
(function () {
    'use strict';

    const BUILTIN = [
        {
            id: 'builtin:tutorial',
            title: i18n('presets.tutorial.title'),
            description: i18n('presets.by', { author: 'Pilcrow1926' }),
            author: 'Pilcrow1926',
            date: i18n('presets.tutorial.date'),
            tutorial: true,
            script: 'presets/tutorial.js',
            langs: { en: { script: 'presets/tutorial.en.js' } },
        },
        {
            id: 'builtin:japan',
            title: i18n('presets.japan.title'),
            description: i18n('presets.by', { author: 'sushdjr0106' }),
            date: i18n('presets.japan.date'),
            author: 'sushdjr0106',
            script: 'presets/japan.js',
            langs: { en: { script: 'presets/japan.en.js' } },
        },
        {
            id: 'builtin:usa',
            title: i18n('presets.usa.title'),
            description: i18n('presets.by', { author: 'ttorri' }),
            date: i18n('presets.usa.date'),
            author: 'ttorri',
            script: 'presets/usa.js',
            langs: { en: { script: 'presets/usa.en.js' } },
        },
        {
            id: 'builtin:germany',
            title: i18n('presets.germany.title'),
            description: i18n('presets.by', { author: 'ttorri' }),
            date: '',
            author: 'ttorri',
            script: 'presets/germany.js',
            langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
        },
        {
            id: 'builtin:korea',
            badge: 'updated', // 목록의 노란 표시 — 'new' 신규! · 'updated' 업데이트!
            title: i18n('presets.korea.title'),
            description: i18n('presets.by', { author: '왕조명 & ttorri' }),
            date: i18n('presets.korea.date'),
            author: '왕조명 & ttorri',
            // 함께 만든 프리셋 — 목록에서 이름에 밑줄, 마우스를 올리면 그 사람이 만든 부분
            credits: [
                { name: '왕조명', work: [i18n('presets.korea.credit.a1'), i18n('presets.korea.credit.a2'), i18n('presets.korea.credit.a3'), i18n('presets.korea.credit.a4'), i18n('presets.korea.credit.a5')] },
                { name: 'ttorri', work: [i18n('presets.korea.credit.b1'), i18n('presets.korea.credit.b2'), i18n('presets.korea.credit.b3'), i18n('presets.korea.credit.b4'), i18n('presets.korea.credit.b5'), i18n('presets.korea.credit.b6'), i18n('presets.korea.credit.b7'), i18n('presets.korea.credit.b8')] },
            ],
            script: 'presets/korea.js',
            langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
        },
        {
            id: 'builtin:korea2024',
            title: i18n('presets.korea2024.title'),
            description: i18n('presets.by', { author: '스노든' }),
            date: i18n('presets.korea2024.date'),
            author: '스노든',
            script: 'presets/korea2024.js',
            langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
        },
        {
            id: 'builtin:korea2000',
            badge: 'new', // 목록의 노란 표시 — 'new' 신규! · 'updated' 업데이트!
            title: i18n('presets.korea2000.title'),
            description: i18n('presets.by', { author: '사세공' }),
            date: i18n('presets.korea2000.date'),
            author: '사세공',
            script: 'presets/korea2000.js',
            langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
        },
        {
            id: 'builtin:uk',
            title: i18n('presets.uk.title'),
            description: i18n('presets.by', { author: 'ttorri' }),
            date: i18n('presets.uk.date'),
            author: 'ttorri',
            script: 'presets/uk.js',
            langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
        },
    ];
    // 파일 크기(바이트) — 받는 동안 몇 %인지 보여 주려고. 서버가 압축해 보내면 전체 크기를 알 수 없어서 적어 둔다
    // (프리셋을 새로 만들면 tools/make-preset.js가 알려 주는 값으로 — 어긋나면 tests/preset-sizes.test.cjs가 알린다)
    const SCRIPT_BYTES = {
        'presets/germany.js': 1074052,
        'presets/japan.en.js': 3427385,
        'presets/japan.js': 4997086,
        'presets/korea.js': 3657485,
        'presets/korea2000.js': 1125708,
        'presets/korea2024.js': 4625363,
        'presets/tutorial.en.js': 193542,
        'presets/tutorial.js': 193080,
        'presets/uk.js': 3113679,
        'presets/usa.en.js': 1552104,
        'presets/usa.js': 1585922,
    };
    let listCache = null;

    function modPresets() {
        const d = window.hemicycleDesktop;
        const raw = d && Array.isArray(d.modPresets) ? d.modPresets : [];
        return raw.filter(p => p && p.key).map(p => ({
            id: 'mod:' + p.key,
            title: String(p.title || p.folder || ''),
            description: String(p.description || ''),
            date: String(p.date || ''),
            author: String(p.author || ''),
            source: p.source === 'workshop' ? 'workshop' : 'local',
            modKey: p.key,
            langs: p.langs && typeof p.langs === 'object' ? p.langs : {},
        }));
    }

    function currentLang() {
        return typeof window.getLang === 'function' ? window.getLang() : 'kr';
    }
    // 지금 언어의 파일 정보 (없으면 null)
    function langVariant(preset) {
        const v = preset && preset.langs && preset.langs[currentLang()];
        return v && (v.script || v.key) ? v : null;
    }

    async function list() {
        if (!listCache) {
            const all = BUILTIN.map(p => ({ ...p, langs: { ...(p.langs || {}) } })).concat(modPresets());
            // 모드 · 창작마당에서 더한 언어 파일 (예: 프랑스어 언어 팩과 함께 올린 서독 튜토리얼 프랑스어 파일)
            const d = window.hemicycleDesktop;
            (d && Array.isArray(d.modPresetLangs) ? d.modPresetLangs : []).forEach(x => {
                const target = all.find(p => p.id === x.target);
                if (!target || !x.lang || !x.key) return;
                target.langs = { ...(target.langs || {}) };
                if (!target.langs[x.lang]) target.langs[x.lang] = { key: x.key, title: x.title || '', description: x.description || '' };
            });
            // 지금 언어의 제목 · 설명이 있으면 목록에도 그 글자로
            const lang = currentLang();
            all.forEach(p => {
                const v = p.langs && p.langs[lang];
                if (v && v.title) p.title = String(v.title);
                if (v && v.description) p.description = String(v.description);
                if (v && Array.isArray(v.credits)) p.credits = v.credits;
            });
            if (window.HEMI_BUILD?.demo) {
                all.forEach(p => {
                    if (p.id !== 'builtin:tutorial') { p.comingSoon = true; p.demoLocked = true; }
                });
                const script = 'presets/no-majority.js';
                all.unshift({
                    id: 'builtin:no-majority', script,
                    title: '과반 없는 의회', description: '300석 · 6개 정당. 151석 연정을 구성하고 첫 예산안을 통과시켜 보세요.',
                    langs: { en: { script } }
                });
                if (lang === 'en') Object.assign(all[0], {
                    title: 'No Majority', description: 'Six parties, 300 seats. Build a 151-seat coalition and pass your first budget.'
                });
            }
            listCache = all;
        }
        return listCache;
    }

    async function find(id) {
        return (await list()).find(p => p.id === id) || null;
    }

    const scriptLoads = {};
    function loadScriptOnce(src) {
        if (!scriptLoads[src]) {
            scriptLoads[src] = new Promise((resolve, reject) => {
                const el = document.createElement('script');
                el.src = src;
                el.onload = () => resolve();
                el.onerror = () => { delete scriptLoads[src]; reject(new Error('preset script load failed: ' + src)); };
                document.head.appendChild(el);
            });
        }
        return scriptLoads[src];
    }

    // 웹(http)에서는 받은 양을 세며 받아, 데이터 부분(JSON)만 바로 읽는다 — <script>로 실행하고 복사하는 것보다 빠르다.
    // 앱(file://)이나 안 되는 환경 · 형식이 다르면 null → 보통 <script>로
    async function fetchData(src, dataId, onProgress) {
        const total = SCRIPT_BYTES[src] || 0;
        if (!onProgress || !total || scriptLoads[src] || !/^https?:$/.test(location.protocol)) return null;
        try {
            const res = await fetch(src);
            if (!res.ok || !res.body) throw new Error('fetch ' + res.status);
            const reader = res.body.getReader(), dec = new TextDecoder();
            let loaded = 0, text = '';
            onProgress({ loaded, total });
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                text += dec.decode(value, { stream: true }); loaded += value.length;
                onProgress({ loaded: Math.min(loaded, total), total });
            }
            text += dec.decode();
            const mark = `window.HEMI_PRESET_DATA['${dataId}'] = `, i = text.indexOf(mark); // tools/make-preset.js가 만드는 꼴
            return i < 0 ? null : JSON.parse(text.slice(i + mark.length, text.lastIndexOf(';')));
        } catch (e) { return null; }
    }

    // 되풀이되는 사진을 한 번만 적은 파일을 원래 꼴로 (묶는 쪽: tools/pack-presets.js). 같은 사진은 글자도 하나를 함께 써서 메모리도 덜 쓴다
    function unpack(state) {
        const same = state && state.$same;
        if (!Array.isArray(same)) return state;
        const back = v => {
            if (typeof v === 'string') return v.charCodeAt(0) === 1 ? same[Number(v.slice(1))] : v;
            if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = back(v[i]); } else if (v && typeof v === 'object') { for (const k in v) v[k] = back(v[k]); }
            return v;
        };
        delete state.$same;
        return back(state);
    }

    // 파일 하나 읽기 — src: { script, id } | { key }
    async function readSource(src, dataId, onProgress) {
        if (src.script) {
            const data = await fetchData(src.script, dataId, onProgress);
            if (data) return unpack(data);
            await loadScriptOnce(src.script);
            const kept = window.HEMI_PRESET_DATA && window.HEMI_PRESET_DATA[dataId];
            return kept && unpack(JSON.parse(JSON.stringify(kept))); // 원본을 건드리지 않게 복사
        }
        if (src.key || src.modKey) {
            if (!window.hemicycleDesktop || !window.hemicycleDesktop.loadModPreset) throw new Error('mod presets need the desktop app');
            return window.hemicycleDesktop.loadModPreset(src.key || src.modKey);
        }
        throw new Error('preset has no data source');
    }

    // 프리셋 상태(getAppState()와 같은 형태)를 불러와 복사본으로 돌려준다 — 원본을 건드리지 않게.
    // 지금 언어의 파일이 있으면 그 파일, 없거나 읽지 못하면 기본(한국어) 파일
    // onProgress({ loaded, total }): 받는 동안 (웹에서만)
    async function loadState(preset, onProgress) {
        if (!preset || preset.demoLocked) throw new Error('preset not found');
        let state = null, lang = null;
        const v = langVariant(preset);
        if (v) {
            try { state = await readSource(v, preset.id + '@' + currentLang(), onProgress); lang = currentLang(); }
            catch (e) { state = null; } // 언어 파일이 깨졌으면 기본 파일로
        }
        if (!state) state = await readSource(preset, preset.id, onProgress);
        if (!state) throw new Error('preset data missing');
        // 데이터 언어 표시 — 언어 파일이면 그 언어, 기본 파일이면 파일에 적힌 언어(없으면 한국어). 화면 번역으로 데이터를 바꾸지 않게
        state.meta = { ...(state.meta || {}), dataLang: lang || (state.meta && state.meta.dataLang) || 'kr' };
        return state;
    }

    // 이 프리셋 파일의 크기 (모르면 0) — 화면 준비 시간 어림
    const sizeOf = preset => SCRIPT_BYTES[(langVariant(preset) || preset || {}).script] || SCRIPT_BYTES[(preset || {}).script] || 0;

    window.HemiPresets = { list, find, loadState, sizeOf, scriptBytes: SCRIPT_BYTES };
})();
