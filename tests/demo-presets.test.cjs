const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function presets(demo, lang) {
    const window = { HEMI_BUILD: { demo }, getLang: () => lang };
    const context = vm.createContext({ window, i18n: key => key, document: {
        createElement: () => ({}),
        head: { appendChild(script) {
            assert.equal(script.src, 'presets/no-majority.js');
            vm.runInContext(fs.readFileSync('tools/demo/no-majority.js', 'utf8'), context);
            script.onload();
        } }
    } });
    vm.runInContext(fs.readFileSync('js/presets.js', 'utf8'), context);
    return window.HemiPresets;
}

for (const lang of ['kr', 'en']) test('Steam demo starts · ' + lang, async () => {
    const api = presets(true, lang);
    const list = await api.list();
    assert.equal(list.filter(p => !p.comingSoon).map(p => p.id).join(), 'builtin:no-majority,builtin:tutorial');
    await assert.rejects(api.loadState(await api.find('builtin:japan')), /preset not found/);
    const state = await api.loadState(list[0]);
    assert.equal(state.config.nationName, lang === 'kr' ? '아르벤 공화국' : 'Republic of Arven');
    const parties = state.parliament.parties;
    assert.equal(parties.length, 6);
    assert.equal(parties.reduce((n,p) => n + p.seatsHouse, 0), 300);
    assert.ok(parties.every(p => p.seatsHouse < 151));
});

test('OBT keeps full presets and excludes demo start', async () => {
    const api = presets(false, 'kr');
    assert.equal(await api.find('builtin:no-majority'), null);
    assert.ok(!(await api.find('builtin:japan')).demoLocked);
});
