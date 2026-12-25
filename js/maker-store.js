// 메이커 제작물 저장소 — 맵 · 시나리오 · 챌린지.
// 웹에서는 IndexedDB에, 데스크톱 앱에서는 시나리오와 챌린지를 저장 폴더에 제작물마다 폴더 하나로 둔다 (electron/projects.js).
// 앱 안(IndexedDB)에 있던 제작물은 처음 한 번 폴더로 옮기고, 원래 것은 moved 표시만 해 남겨 둔다.
(function () {
    'use strict';
    const types = {
        map: { db: 'hemicycleMaps', last: 'hemicycleMapLast', editor: 'map.html', name: i18n('maker.makerStore.1'), list: 'mapSelectList' },
        campaign: { db: 'hemicycleCampaigns', last: 'hemicycleCampaignLast', editor: 'scenario.html', name: i18n('sim.campaign.2'), list: 'campaignSelectList' },
        challenge: { db: 'hemicycleScenarios', last: 'hemicycleScenarioLast', editor: 'challenge.html', name: i18n('sim.challenge.1'), list: 'challengeSelectList' },
    };
    async function transaction(kind, mode, run) {
        if (!Object.hasOwn(types, kind)) throw Error(i18n('maker.makerStore.2'));
        const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open(types[kind].db, 1);
            request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('items')) request.result.createObjectStore('items', { keyPath: 'id' }); };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            return await new Promise((resolve, reject) => {
                const tx = db.transaction('items', mode), result = run(tx.objectStore('items'));
                tx.oncomplete = () => resolve(result.result);
                tx.onerror = () => reject(tx.error);
                tx.onabort = () => reject(tx.error || Error(i18n('maker.makerStore.3')));
            });
        } finally { db.close(); }
    }
    const local = {
        list: kind => transaction(kind, 'readonly', store => store.getAll()), get: (kind, id) => transaction(kind, 'readonly', store => store.get(id)),
        put: (kind, item) => transaction(kind, 'readwrite', store => store.put(item)), remove: (kind, id) => transaction(kind, 'readwrite', store => store.delete(id)),
    };

    // ---- 앱: 폴더 ----
    const disk = (window.hemicycleDesktop && window.hemicycleDesktop.projects) || null, onDisk = kind => !!disk && (kind === 'campaign' || kind === 'challenge');
    async function call(what, kind, arg) {
        const r = JSON.parse(await disk.call(what, kind, arg)); if (r.ok) return r.value;
        const key = 'common.saveFolder.' + r.code, why = i18n(key); throw Error(why === key ? r.error : why);
    }
    const FLAG = 'hemicycleMakerFolders:', flagged = kind => { try { return localStorage.getItem(FLAG + kind) === '1'; } catch (e) { return false; } }, flag = (kind, on) => { try { if (on) localStorage.setItem(FLAG + kind, '1'); else localStorage.removeItem(FLAG + kind); } catch (e) { /* 다음에 다시 살핀다 */ } };
    const moving = {}; // 종류 → 옮기기 (끝나면 아직 못 옮긴 제작물)
    const ready = kind => moving[kind] || (moving[kind] = (async () => {
        if (flagged(kind)) return [];
        const old = (await local.list(kind)).filter(x => x && !x.moved), left = []; if (!old.length) { flag(kind, true); return left; }
        const there = new Map((await call('titles', kind)).map(x => [x.id, x]));
        for (const it of old) {
            try { const now = there.get(it.id); if (!now || (it.updatedAt || 0) > now.updatedAt + 1000) await call('put', kind, JSON.stringify(it)); await local.put(kind, { ...it, moved: Date.now() }); }
            catch (e) { console.warn('project not moved to a folder:', it.title, e); left.push(it); }
        }
        if (!left.length) flag(kind, true);
        return left;
    })().catch(e => { delete moving[kind]; throw e; }));
    let broken = {};
    async function list(kind, { light = false } = {}) {
        if (!onDisk(kind)) return local.list(kind);
        const left = await ready(kind), r = await call('list', kind, light); broken[kind] = r.broken; return r.rows.concat(left.filter(x => !r.rows.some(y => y.id === x.id)));
    }
    // 목록에 이름만 필요할 때 — 그림과 시작 세이브를 읽지 않는다
    async function titles(kind) {
        if (!onDisk(kind)) return (await local.list(kind)).map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));
        const left = await ready(kind), rows = await call('titles', kind); return rows.concat(left.filter(x => !rows.some(y => y.id === x.id)).map(({ id, title, updatedAt }) => ({ id, title, updatedAt })));
    }
    async function get(kind, id) { if (!onDisk(kind)) return local.get(kind, id); const left = await ready(kind); return (await call('get', kind, id)) || left.find(x => x.id === id); }
    async function put(kind, item) {
        if (!onDisk(kind)) return local.put(kind, item);
        try { return await call('put', kind, JSON.stringify(item)); } // 화면을 떠날 때의 저장도 놓치지 않게 다른 일을 기다리지 않고 바로 보낸다
        catch (e) { flag(kind, false); await local.put(kind, item).catch(() => {}); throw e; } // 폴더에 못 쓰면 앱 안에 두었다가 다음에 옮긴다
    }
    // 다른 편집기에서 파일을 고치고 돌아오면 다시 읽는다. busy(): 아직 저장하지 않은 것이 있는지
    function watch(kind, id, busy) {
        if (!disk) return; let on = false;
        window.addEventListener('focus', async () => {
            const k = typeof kind === 'function' ? kind() : kind; if (on || busy() || !onDisk(k)) return; on = true;
            try {
                if (await call('changed', k, id()) && !busy()) {
                    if (await call('get', k, id())) { if (!busy()) { location.reload(); return; } } else if (window.HemiUI) await HemiUI.alert(i18n('maker.makerStore.badFile', { file: k === 'campaign' ? 'scenario.json' : 'challenge.json' }));
                }
            } catch (e) { /* 다음에 돌아올 때 다시 */ } finally { on = false; }
        });
    }
    async function remove(kind, id) {
        if (onDisk(kind)) await call('remove', kind, id);
        await local.remove(kind, id);
        if (localStorage.getItem(types[kind].last) === id) localStorage.removeItem(types[kind].last);
    }
    window.HemiMakerStore = {
        types,
        list, titles, get, put, remove, watch, onDisk,
        openDir: disk ? () => disk.openDir() : null,
        broken: kind => broken[kind] || [],
        url: (kind, id) => types[kind].editor + (id ? '?item=' + encodeURIComponent(id) : '?new=1'),
    };
})();
