// 메이커 제작물 폴더 (electron/projects.js) — 시나리오 · 챌린지가 그림 · 스크립트 · 시작 세이브 파일로 나뉘고, 바깥에서 고친 것을 잃지 않는지
//   node --test tests/projects.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
function fresh() {
    for (const f of ['saves', 'savedir', 'projects']) delete require.cache[require.resolve(`../electron/${f}.js`)];
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-projects-test-')), dir = path.join(base, 'Saves'), saves = require('../electron/saves.js'), P = require('../electron/projects.js');
    saves.init({ defaultDir: () => dir, dir }); return { saves, P, base, dir, root: path.join(dir, '메이커'), done: () => fs.rmSync(base, { recursive: true, force: true }) };
}
const img = (t, m = 'png') => `data:image/${m};base64,` + Buffer.from(t.repeat(9)).toString('base64');
const camp = (over = {}) => ({ format: 'hemicycle-campaign@1', id: 'c1', title: '겨울: 1부', author: '나', description: '설명', starts: [{ id: 's1', name: '1983년', kind: 'save', state: { config: { nationFlag: img('국기') }, parties: [{ name: '보수당', logoPhoto: img('로고', 'webp') }], code: 'x', lang: 'js' } }, { id: 's2', kind: 'preset', preset: 'builtin:tutorial' }],
    crises: [{ id: 'k', title: '위기', image: img('위기') }], scripts: [{ id: 'a', name: '매달', lang: 'js', code: 'on();\n// 한글' }, { id: 'b', name: '매달', lang: 'lua', code: 'x = 1' }, { id: 'c', name: '매달', lang: 'js', code: 'two()' }], odd: ['hemi-asset:assets/x.png', ''], ...over });
const item = (d, at = 1.7e12) => ({ id: d.id, title: d.title, updatedAt: at, data: d }), clone = o => JSON.parse(JSON.stringify(o));
const files = d => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(d, path.join(e.parentPath || e.path, e.name)).split(path.sep).join('/')).sort();
const at = (P, f) => { P.put('campaign', item(camp())); return f; };

test('시나리오 — 파일로 나뉘고, 읽으면 그대로', () => {
    const { P, root, done } = fresh();
    try {
        const d = path.join(root, '시나리오', '겨울_ 1부'); P.put('campaign', item(camp()));
        assert.deepEqual(files(d), ['assets/nationFlag.png', 'assets/보수당 logo.webp', 'assets/위기.png', 'scenario.json', 'scripts/매달 (2).js', 'scripts/매달.js', 'scripts/매달.lua', 'start/1983년.json']);
        assert.equal(fs.readFileSync(path.join(d, 'scripts/매달.lua'), 'utf8'), 'x = 1'); assert.ok(!/data:image|two\(\)/.test(fs.readFileSync(path.join(d, 'scenario.json'), 'utf8')));
        const got = P.get('campaign', 'c1'); assert.equal(JSON.stringify(got.data), JSON.stringify(camp())); assert.equal(got.updatedAt, 1.7e12);
        assert.deepEqual(P.titles('campaign'), [{ id: 'c1', title: '겨울: 1부', updatedAt: 1.7e12 }]); assert.equal(P.list('campaign', true).rows[0].data.description, '설명'); assert.equal(JSON.stringify(P.list('campaign').rows[0].data), JSON.stringify(camp())); assert.deepEqual(P.titles('challenge'), []);
    } finally { done(); }
});
test('챌린지 — challenge.json, 시작 세이브 하나', () => {
    const { P, root, done } = fresh();
    try {
        const d = { format: 'hemicycle-challenge@1', id: 'x', title: '도전', start: { kind: 'save', name: '세이브', state: { config: { nationFlag: img('국기') } } }, goals: [{ id: 'g' }], failures: [] };
        P.put('challenge', item(d)); assert.deepEqual(files(path.join(root, '챌린지/도전')), ['assets/nationFlag.png', 'challenge.json', 'start/세이브.json']); assert.equal(JSON.stringify(P.get('challenge', 'x').data), JSON.stringify(d));
    } finally { done(); }
});
test('고쳐 저장하면 같은 파일에 쓰고, 안 쓰는 파일은 지우고, 제목이 바뀌면 폴더 이름도', () => {
    const { P, root, done } = fresh();
    try {
        const c = at(P, camp()), dir = path.join(root, '시나리오'), d = path.join(dir, '겨울_ 1부'), flag = fs.statSync(path.join(d, 'assets/nationFlag.png')).mtimeMs;
        c.scripts[0].code = 'three()'; c.scripts.splice(1, 1); c.crises = []; P.put('campaign', item(c));
        assert.equal(fs.readFileSync(path.join(d, 'scripts/매달.js'), 'utf8'), 'three()'); assert.deepEqual(files(d), ['assets/nationFlag.png', 'assets/보수당 logo.webp', 'scenario.json', 'scripts/매달 (2).js', 'scripts/매달.js', 'start/1983년.json']); assert.equal(fs.statSync(path.join(d, 'assets/nationFlag.png')).mtimeMs, flag, '같은 그림은 다시 쓰지 않는다');
        fs.writeFileSync(path.join(d, '메모.txt'), '내 것'); c.title = '봄'; P.put('campaign', item(c)); assert.deepEqual(fs.readdirSync(dir), ['봄']); assert.ok(fs.existsSync(path.join(dir, '봄/메모.txt')));
        fs.renameSync(path.join(dir, '봄'), path.join(dir, '내 폴더')); assert.equal(P.get('campaign', 'c1').data.title, '봄'); P.put('campaign', item(c)); assert.deepEqual(fs.readdirSync(dir), ['내 폴더'], '탐색기에서 바꾼 폴더 이름은 그대로');
        P.put('campaign', item(camp({ id: 'c2', title: '봄' }))); P.put('campaign', item(camp({ id: 'c3', title: '봄' }))); assert.deepEqual(fs.readdirSync(dir).sort(), ['내 폴더', '봄', '봄 (2)']);
    } finally { done(); }
});
test('다른 편집기에서 고친 파일 — 알아채고, 덮거나 지우지 않는다', () => {
    const { P, root, done } = fresh();
    try {
        const c = at(P, camp()), d = path.join(root, '시나리오/겨울_ 1부'), js = path.join(d, 'scripts/매달.js'), lua = path.join(d, 'scripts/매달.lua');
        assert.equal(P.changed('campaign', 'c1'), false); fs.writeFileSync(js, '\ufeff바깥()'); assert.equal(P.changed('campaign', 'c1'), true);
        c.author = '너'; P.put('campaign', item(c)); assert.equal(fs.readFileSync(js, 'utf8'), '\ufeff바깥()', '메이커에서 안 고친 파일은 그대로'); assert.equal(P.get('campaign', 'c1').data.scripts[0].code, '바깥()'); assert.equal(P.changed('campaign', 'c1'), false);
        fs.writeFileSync(js, '바깥 2()'); c.scripts[0].code = '안()'; P.put('campaign', item(c)); assert.equal(fs.readFileSync(js, 'utf8'), '안()'); assert.equal(fs.readFileSync(path.join(d, 'scripts/매달 (바깥에서 고침).js'), 'utf8'), '바깥 2()');
        fs.writeFileSync(lua, '바깥 3'); c.scripts.splice(1, 1); P.put('campaign', item(c)); assert.equal(fs.readFileSync(lua, 'utf8'), '바깥 3', '바깥에서 고친 스크립트는 메이커에서 지워도 남는다');
        // 그림을 다른 형식으로 바꿔 넣기 · 지운 스크립트
        fs.unlinkSync(path.join(d, 'assets/위기.png')); fs.writeFileSync(path.join(d, 'assets/위기.jpg'), 'J'); fs.unlinkSync(js); const g = P.get('campaign', 'c1').data; assert.equal(g.crises[0].image, 'data:image/jpeg;base64,' + Buffer.from('J').toString('base64')); assert.equal(g.scripts[0].code, '');
        // 깨진 json — 목록이 알려 주고, 이어서 저장하면 깨진 것을 따로 남긴다
        fs.writeFileSync(path.join(d, 'scenario.json'), '{ "a": '); assert.equal(P.get('campaign', 'c1'), null); assert.deepEqual(P.list('campaign', true).broken, ['겨울_ 1부']); c.author = '셋'; P.put('campaign', item(c)); assert.equal(fs.readFileSync(path.join(d, 'scenario (바깥에서 고침).json'), 'utf8'), '{ "a": '); assert.equal(P.get('campaign', 'c1').data.author, '셋');
    } finally { done(); }
});
test('받은 폴더 — 손으로 쓴 json도 읽고, 복사본은 새 id, 폴더 밖은 읽지 않는다', () => {
    const { P, root, base, done } = fresh();
    try {
        P.put('campaign', item(camp())); const dir = path.join(root, '시나리오'); fs.cpSync(path.join(dir, '겨울_ 1부'), path.join(dir, '가 복사본'), { recursive: true });
        fs.mkdirSync(path.join(dir, '손')); fs.writeFileSync(path.join(dir, '손/scenario.json'), JSON.stringify({ format: 'hemicycle-campaign@1', title: '손으로' }));
        fs.writeFileSync(path.join(base, 'Saves/비밀.png'), 'S'); fs.mkdirSync(path.join(dir, '나쁜')); fs.writeFileSync(path.join(dir, '나쁜/scenario.json'), JSON.stringify({ __hemiFiles: 1, format: 'hemicycle-campaign@1', id: 'bad', title: '나쁜', a: 'hemi-asset:assets/../../../../비밀.png', b: 'hemi-text:../../../비밀.png' }));
        fs.mkdirSync(path.join(dir, '빈')); fs.mkdirSync(path.join(dir, '남')); fs.writeFileSync(path.join(dir, '남/scenario.json'), '{"format":"x"}');
        const { rows, broken } = P.list('campaign'); assert.equal(rows.length, 4); assert.equal(new Set(rows.map(r => r.id)).size, 4); assert.ok(rows.every(r => r.data.id === r.id)); assert.deepEqual(broken, ['남']);
        const bad = rows.find(r => r.id === 'bad').data; assert.equal(bad.a + bad.b, ''); const copy = rows.find(r => r.title === '겨울: 1부' && r.id !== 'c1'); copy.data.title = '새 제목'; P.put('campaign', item(copy.data)); assert.ok(fs.existsSync(path.join(dir, '새 제목')) && fs.existsSync(path.join(dir, '겨울_ 1부'))); assert.equal(P.get('campaign', copy.id).data.title, '새 제목');
    } finally { done(); }
});
test('지우기 · 저장 위치 옮기기 · "메이커"라는 세이브와 섞이지 않기', async () => {
    const { P, saves, dir, base, root, done } = fresh();
    try {
        const slot = [{ id: 'a', name: '메이커', createdAt: 'c', savedAt: 's', state: { config: {} } }];
        P.put('campaign', item(camp())); P.put('challenge', item({ format: 'hemicycle-challenge@1', id: 'x', title: '도전', goals: [], failures: [] })); saves.write('', JSON.stringify(slot)); assert.ok(fs.existsSync(path.join(dir, '메이커 (2)/save.json')) && fs.existsSync(path.join(root, '시나리오')));
        const next = path.join(base, '새 곳'); assert.equal(saves.moveTo(next).ok, true); P.moveTo(dir, next); assert.ok(!fs.existsSync(root)); assert.equal(JSON.stringify(P.get('campaign', 'c1').data), JSON.stringify(camp())); assert.equal(P.get('campaign', 'c1').updatedAt, 1.7e12); assert.equal(saves.list('').slots.length, 1);
        const gone = []; await P.remove('campaign', 'c1', async p => { gone.push(path.basename(p)); fs.rmSync(p, { recursive: true }); }); assert.deepEqual(gone, ['겨울_ 1부']); assert.deepEqual(P.titles('campaign'), []); await assert.rejects(async () => P.titles('../x'));
        const b = fresh(); try { b.saves.write('', JSON.stringify(slot)); b.P.put('campaign', item(camp())); assert.ok(fs.existsSync(path.join(b.dir, '메이커 파일/시나리오/겨울_ 1부/scenario.json'))); b.saves.write('', '[]'); assert.equal(b.P.titles('campaign').length, 1); } finally { b.done(); }
    } finally { done(); }
});
