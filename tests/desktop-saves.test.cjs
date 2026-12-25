// 데스크톱 앱 세이브 폴더(electron/saves.js) — 목록 전체 쓰기와 "세이브 하나만 쓰기"(writeSlot)가 같은 파일을 만드는지, 안 되는 경우 전체 쓰기로 넘기는지.
//   node --test tests/desktop-saves.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), zlib = require('node:zlib');
function fresh() {
    const file = require.resolve('../electron/saves.js');
    delete require.cache[file];
    const saves = require(file), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-saves-test-')), trashed = [];
    saves.init({ defaultDir: () => dir, dir, trash: p => { trashed.push(path.basename(p)); try { fs.rmSync(p, { recursive: true }); } catch (e) { /* 없음 */ } } });
    return { saves, dir, trashed, done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const state = n => ({ meta: { app: 'HEMICYCLE', savedAt: 't' }, 10: 'ten', 2: 'two', config: { nationName: '나라 ' + n, note: '"따옴표" \\ 줄\n바꿈' }, parties: Array.from({ length: 30 }, (_, i) => ({ id: i, name: '정당 ' + i, seats: i * n })) });
const metaOf = ({ state, ...meta }) => meta;
const list = () => [{ id: 'a', name: '하나', isAutosave: false, createdAt: '2026-01-01', savedAt: 's0', state: state(1) }, { id: 'b', name: '둘: 이름/특수', isAutosave: false, createdAt: '2026-01-02', savedAt: 's0', state: state(2) }];
const main = d => fs.readFileSync(path.join(d, 'save.json'), 'utf8');
const PNG = 'data:image/png;base64,' + Buffer.from('가짜 그림 하나 '.repeat(8)).toString('base64'), JPG = 'data:image/jpeg;base64,' + Buffer.from('다른 그림 둘 '.repeat(8)).toString('base64');
const files = d => fs.readdirSync(d, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(d, path.join(e.parentPath || e.path, e.name)).split(path.sep).join('/')).sort();

test('writeSlot은 write와 글자까지 같은 파일을 만들고, 다시 읽으면 그대로 나온다', () => {
    const { saves, dir, done } = fresh();
    try {
        const slots = list();
        assert.deepEqual(saves.write('', JSON.stringify(slots)), { ok: true, written: 2 });
        // 세이브 '하나'의 상태만 바꿔 한 파일만 쓴다
        slots[0].state.config.nationName = '바뀐 나라'; slots[0].savedAt = 's1';
        assert.deepEqual(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), JSON.stringify(slots[0].state)), { ok: true, written: 1 });
        const viaOne = main(path.join(dir, '하나'));
        // 같은 목록을 전체 쓰기로 보내면 이미 같은 내용이라 아무것도 다시 쓰지 않는다 (서명까지 같다)
        assert.deepEqual(saves.write('', JSON.stringify(slots)), { ok: true, written: 0 });
        // 새 폴더에 전체 쓰기로 만든 파일과 글자가 같다
        const other = fresh();
        try { other.saves.write('', JSON.stringify(slots)); assert.equal(main(path.join(other.dir, '하나')), viaOne); } finally { other.done(); }
        const back = saves.read('');
        assert.deepEqual(JSON.parse(JSON.stringify(back.slots)), JSON.parse(JSON.stringify(slots.map(s => { const c = { ...s }; delete c.isAutosave; return c; }))));
        // 읽은 직후(앱을 다시 연 뒤)에도 한 파일 쓰기가 된다
        slots[1].state.config.nationName = '둘도 바뀜';
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[1])), JSON.stringify(slots[1].state)).ok, true);
        assert.equal(saves.read('').slots[1].state.config.nationName, '둘도 바뀜');
        assert.deepEqual(fs.readdirSync(dir).filter(f => f.endsWith('.tmp')), []);
    } finally { done(); }
});
test('writeSlot이 하지 않는 경우 — 전체 쓰기로 넘긴다 (파일은 건드리지 않음)', () => {
    const { saves, dir, trashed, done } = fresh();
    try {
        const slots = list(), sj = JSON.stringify(slots[0].state);
        // 아직 이 폴더를 읽거나 쓴 적이 없음
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), sj).fallback, true);
        assert.deepEqual(fs.readdirSync(dir), []);
        saves.write('', JSON.stringify(slots));
        const before = main(path.join(dir, '하나'));
        const same = () => assert.deepEqual(main(path.join(dir, '하나')), before);
        assert.equal(saves.writeSlot('', JSON.stringify({ ...metaOf(slots[0]), id: 'zzz' }), sj).fallback, true); same();          // 처음 보는 세이브
        assert.equal(saves.writeSlot('', JSON.stringify({ ...metaOf(slots[0]), name: '새 이름' }), sj).fallback, true); same();    // 이름이 바뀜 — 파일 이름도 바뀌어야 함
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), '[1,2]').fallback, true); same();                        // 상태가 객체가 아님
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), '{"__hemiSlot":{"id":"x"}}').fallback, true); same();
        assert.equal(saves.writeSlot('', JSON.stringify({ ...metaOf(slots[0]), state: {} }), sj).fallback, true); same();
        assert.equal(saves.writeSlot('hemicycleLogo:', JSON.stringify(metaOf(slots[0])), sj).fallback, true);                       // 다른 저장 공간
        assert.equal(saves.writeSlot('../밖', JSON.stringify(metaOf(slots[0])), sj).fallback, true); same();                         // 정해지지 않은 저장 공간 이름 — 아무 파일도 건드리지 않는다 (경로 조작 방지는 write()가 그대로 맡음)
        assert.throws(() => saves.write('../밖', JSON.stringify(slots)));
        // 이름을 바꾸는 전체 쓰기 뒤에는 새 이름으로 한 파일 쓰기가 된다
        slots[0].name = '새 이름';
        saves.write('', JSON.stringify(slots));
        assert.ok(!fs.existsSync(path.join(dir, '하나')) && !trashed.length);
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), sj).ok, true);
        assert.ok(fs.existsSync(path.join(dir, '새 이름', 'save.json')));
        // 표시 파일이 사라진 폴더(탐색기에서 지움)는 전체 쓰기가 다시 만든다
        fs.unlinkSync(path.join(dir, '.hemicycle'));
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), sj).fallback, true);
    } finally { done(); }
});
test('큰 세이브도 무손실 — 읽으면 그대로', () => {
    const { saves, dir, done } = fresh();
    try {
        let x = 7; const noise = Array.from({ length: 1500000 }, () => { x = (x * 1103515245 + 12345) >>> 0; return 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'[x >>> 26]; }).join('');
        const big = { ...state(3), photo: 'data:image/png;base64,' + noise };
        const slots = [{ id: 'big', name: '큰 세이브', createdAt: 'c', savedAt: 's', state: big }];
        saves.write('', JSON.stringify(slots));
        assert.equal(JSON.stringify(saves.read('').slots[0].state), JSON.stringify(big));
        big.config.nationName = '고침';
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(slots[0])), JSON.stringify(big)).ok, true);
        assert.equal(JSON.stringify(saves.read('').slots[0].state), JSON.stringify(big));
        assert.ok(main(path.join(dir, '큰 세이브')).length < 20000 && fs.statSync(path.join(dir, '큰 세이브/assets/나라 3.png').replace('나라 3', files(path.join(dir, '큰 세이브'))[0].slice(7, -4))).size === 1125000); // 그림은 원래 크기의 파일로
    } finally { done(); }
});

test('논블로킹 쓰기 — 동기 쓰기와 같은 파일 내용, 끝나면 임시 파일이 남지 않는다', async () => {
    const { saves, dir, done } = fresh();
    try {
        const slot = { id: 'a', name: '가', createdAt: 'c', savedAt: 's1', state: state(1) };
        saves.write('', JSON.stringify([slot]));
        const next = { ...slot, savedAt: 's2', state: state(2) };
        const job = saves.writeSlotAsync('', JSON.stringify(metaOf(next)), JSON.stringify(next.state));
        assert.equal(saves.pendingCount(), 1);
        assert.deepEqual(await job, { ok: true, written: 1 });
        await saves.idle();
        assert.equal(saves.pendingCount(), 0);
        const got = saves.read('').slots[0];
        assert.equal(got.savedAt, 's2');
        assert.equal(JSON.stringify(got.state), JSON.stringify(next.state));
        assert.deepEqual(fs.readdirSync(dir).filter(f => f.includes('.tmp')), []);
        // 모르는 세이브 · 바뀐 이름은 전체 쓰기로 넘긴다
        assert.equal((await saves.writeSlotAsync('', JSON.stringify({ ...metaOf(next), name: '나' }), JSON.stringify(next.state))).fallback, true);
    } finally { done(); }
});

test('논블로킹 쓰기 — 늦게 끝난 예전 쓰기가 더 새 쓰기를 덮지 않는다', async () => {
    const { saves, dir, done } = fresh();
    try {
        const slot = { id: 'a', name: '가', createdAt: 'c', savedAt: 's0', state: state(1) };
        saves.write('', JSON.stringify([slot]));
        const put = (savedAt, n) => [JSON.stringify({ ...metaOf(slot), savedAt }), JSON.stringify(state(n))];
        const old = saves.writeSlotAsync('', ...put('old', 2));
        assert.equal(saves.writeSlot('', ...put('sync', 3)).ok, true);
        await old; await saves.idle();
        assert.equal(saves.read('').slots[0].savedAt, 'sync');
        await Promise.all(['a1', 'a2', 'a3'].map((t, i) => saves.writeSlotAsync('', ...put(t, i + 4))));
        assert.equal(saves.read('').slots[0].savedAt, 'a3');
        assert.deepEqual(fs.readdirSync(dir).filter(f => f.includes('.tmp')), []);
    } finally { done(); }
});

test('논블로킹 쓰기가 실패하면 다음 전체 쓰기가 그 세이브를 다시 쓴다', async () => {
    const { saves, done } = fresh();
    const real = fs.promises.writeFile;
    try {
        const slot = { id: 'a', name: '가', createdAt: 'c', savedAt: 's0', state: state(1) };
        saves.write('', JSON.stringify([slot]));
        const next = { ...slot, savedAt: 's1', state: state(2) };
        fs.promises.writeFile = async () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); };
        await assert.rejects(saves.writeSlotAsync('', JSON.stringify(metaOf(next)), JSON.stringify(next.state)), { code: 'ENOSPC' });
        fs.promises.writeFile = real;
        assert.equal(saves.write('', JSON.stringify([next])).ok, true);
        assert.equal(saves.read('').slots[0].savedAt, 's1');
    } finally { fs.promises.writeFile = real; done(); }
});

test('뒤에서 쓰는 중에 폴더를 읽으면 새 내용이 보이고, 지운 세이브는 되살아나지 않는다', async () => {
    const { saves, dir, done } = fresh();
    try {
        const slot = { id: 'a', name: '가', createdAt: 'c', savedAt: 's0', state: state(1) };
        saves.write('', JSON.stringify([slot]));
        const next = { ...slot, savedAt: 's1', state: state(2) };
        const job = saves.writeSlotAsync('', JSON.stringify(metaOf(next)), JSON.stringify(next.state));
        assert.equal(saves.read('').slots[0].savedAt, 's1'); // 저장하자마자 다른 화면으로
        await job; await saves.idle();
        assert.equal(saves.read('').slots[0].savedAt, 's1');
        const job2 = saves.writeSlotAsync('', JSON.stringify({ ...metaOf(next), savedAt: 's2' }), JSON.stringify(state(3)));
        saves.write('', '[]'); // 저장하자마자 지우기
        await job2; await saves.idle();
        assert.deepEqual(saves.read('').slots, []);
        assert.deepEqual(fs.readdirSync(dir).filter(f => f !== '.hemicycle'), []);
    } finally { done(); }
});

const rich = () => ({ config: { nationName: '가나다', nationFlag: PNG }, parties: [{ id: 1, name: '보수당', logoPhoto: JPG, leaderName: '홍길동', leaderPhoto: PNG }, { id: 2, name: 'a/b:c', logoPhoto: 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="x"/>'.repeat(5)).toString('base64') }],
    people: [{ name: '홍길동', photo: PNG }, { name: 'con', photo: JPG.replace('/jpeg', '/webp') }], odd: ['hemi-asset:assets/없는 것.png', 'hemi-raw:x', 'data:image/png;base64,@@@깨진 글자@@@@@@@@@@@@@@@@@@@@@@@@@@@@@', 'data:image/tiff;base64,' + 'QUJD'.repeat(20)],
    campaign: { at: 1, data: { id: 'c1', title: '겨울: 1부', cover: JPG, scripts: [{ id: 's1', name: '매달', lang: 'js', code: 'function on_month() {\n  return 1;\n}' }, { id: 's2', name: '매달', lang: 'lua', code: '-- 한글\nx = 1' }, { id: 's3', name: 'py', lang: 'python', code: 'x = 1\n' }] } } });
const one = (st, over) => [{ id: 'a', name: '세이브', createdAt: 'c', savedAt: 's0', state: st, ...over }];

test('그림 · 시나리오 · 스크립트는 원래 파일로 — 같은 그림은 한 번만, 읽으면 글자까지 그대로', () => {
    const { saves, dir, done } = fresh();
    try {
        const st = rich(), d = path.join(dir, '세이브');
        saves.write('', JSON.stringify(one(st)));
        assert.deepEqual(files(d), ['assets/a b c logo.svg', 'assets/con_.webp', 'assets/nationFlag.png', 'assets/보수당 logo.jpg', 'save.json', 'scenario/겨울 1부.json', 'scripts/py.py', 'scripts/매달.js', 'scripts/매달.lua'].sort());
        assert.equal(fs.readFileSync(path.join(d, 'assets/보수당 logo.jpg')).toString('base64'), JPG.split(',')[1]);
        assert.equal(fs.readFileSync(path.join(d, 'scripts/매달.lua'), 'utf8'), '-- 한글\nx = 1');
        const back = saves.read('').slots[0]; assert.equal(JSON.stringify(back.state), JSON.stringify(st));
        assert.equal(saves.write('', JSON.stringify([back])).written, 0, '읽은 그대로면 다시 쓰지 않는다');
    } finally { done(); }
});
test('폴더의 파일을 바꾸면 게임에 보이고, 하는 동안 바꿔 넣은 그림은 저장이 덮지 않는다', () => {
    const { saves, dir, done } = fresh();
    try {
        const d = path.join(dir, '세이브'), logo = path.join(d, 'assets/보수당 logo.jpg'); saves.write('', JSON.stringify(one(rich())));
        fs.writeFileSync(logo, 'NEW'); fs.writeFileSync(path.join(d, 'scripts/매달.js'), '\ufeff// 고침'); fs.writeFileSync(path.join(d, 'assets/내 메모.txt'), 'x');
        const s = saves.read('').slots[0]; assert.equal(s.state.parties[0].logoPhoto, 'data:image/jpeg;base64,TkVX'); assert.equal(s.state.campaign.data.scripts[0].code, '// 고침');
        fs.writeFileSync(logo, 'NEWER'); s.savedAt = 's1';
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(s)), JSON.stringify(s.state)).ok, true);
        assert.equal(fs.readFileSync(logo, 'utf8'), 'NEWER');
        // 다른 형식으로 바꿔 넣기 · 지운 그림은 빈칸
        fs.unlinkSync(logo); fs.writeFileSync(logo.replace('.jpg', '.png'), 'P'); assert.equal(saves.read('').slots[0].state.parties[0].logoPhoto, 'data:image/png;base64,UA==');
        fs.unlinkSync(logo.replace('.jpg', '.png')); assert.equal(saves.read('').slots[0].state.parties[0].logoPhoto, '');
        // 게임에서 로고를 바꾸면 예전 파일은 사라지고, 사용자가 넣은 파일은 남는다
        const t = saves.read('').slots[0]; t.state.parties[0].logoPhoto = JPG; t.state.config.nationFlag = ''; saves.write('', JSON.stringify([t]));
        t.state.parties[0].logoPhoto = ''; t.state.campaign.data.cover = ''; saves.write('', JSON.stringify([t]));
        assert.equal(files(d).filter(f => /logo\.jpg/.test(f)).length, 0); assert.ok(files(d).includes('assets/내 메모.txt'));
        // 이름을 바꾸면 폴더째 — 넣어 둔 파일도 함께
        t.name = '새 이름'; saves.write('', JSON.stringify([t])); assert.ok(files(path.join(dir, '새 이름')).includes('assets/내 메모.txt') && !fs.existsSync(d));
    } finally { done(); }
});
test('논블로킹 쓰기도 같은 폴더를 만들고, 겹쳐 써도 마지막 것만 남는다', async () => {
    const { saves, dir, done } = fresh();
    try {
        const st = rich(); saves.write('', JSON.stringify(one({ a: 1 })));
        const jobs = [1, 2, 3].map(i => { const x = rich(); x.parties[0].logoPhoto = 'data:image/png;base64,' + Buffer.from(('그림' + i).repeat(20)).toString('base64'); return saves.writeSlotAsync('', JSON.stringify({ ...metaOf(one(st)[0]), savedAt: 't' + i }), JSON.stringify(i === 3 ? st : x)); });
        await Promise.all(jobs); await saves.idle();
        const names = files(path.join(dir, '세이브')); assert.equal(names.filter(f => /tmp/.test(f)).length, 0); assert.equal(names.length, 9, names.join());
        assert.equal(JSON.stringify(saves.read('').slots[0].state), JSON.stringify(st));
    } finally { done(); }
});
test('예전 .hemi는 그대로 읽고, 다음에 저장할 때 폴더로 — 예전 파일은 휴지통으로', () => {
    const { saves, dir, trashed, done } = fresh();
    try {
        const st = rich(), slot = one(st)[0], { state: x, ...meta } = slot;
        fs.writeFileSync(path.join(dir, '.hemicycle'), '{}'); fs.writeFileSync(path.join(dir, '세이브.hemi'), zlib.gzipSync(JSON.stringify({ ...x, __hemiSlot: meta })));
        const s = saves.read('').slots[0]; assert.equal(JSON.stringify(s.state), JSON.stringify(st));
        assert.equal(saves.write('', JSON.stringify([s])).written, 0); assert.ok(fs.existsSync(path.join(dir, '세이브.hemi')), '바뀌지 않았으면 그대로');
        s.state.config.nationName = '새 나라';
        assert.equal(saves.writeSlot('', JSON.stringify(metaOf(s)), JSON.stringify(s.state)).fallback, true);
        saves.write('', JSON.stringify([s])); assert.deepEqual(trashed, ['세이브.hemi']); assert.deepEqual(fs.readdirSync(dir).sort(), ['.hemicycle', '세이브']);
        assert.equal(saves.read('').slots[0].state.config.nationName, '새 나라'); assert.equal(saves.read('').slots[0].id, 'a');
        // 저장 위치를 옮겨도 폴더째
        const next = fs.mkdtempSync(path.join(os.tmpdir(), 'hemi-saves-move-'));
        try { assert.equal(saves.moveTo(next).ok, true); assert.ok(!fs.existsSync(path.join(dir, '세이브'))); assert.equal(saves.read('').slots[0].state.parties[0].logoPhoto, JPG); } finally { fs.rmSync(next, { recursive: true }); }
    } finally { done(); }
});
test('남이 준 세이브가 폴더 밖의 파일을 가리키지 못하고, 우리 것이 아닌 폴더는 덮지 않는다', () => {
    const { saves, dir, done } = fresh();
    try {
        fs.writeFileSync(path.join(dir, '.hemicycle'), '{}'); fs.writeFileSync(path.join(dir, 'secret.png'), 'S'); fs.mkdirSync(path.join(dir, '나쁜', 'assets'), { recursive: true });
        fs.writeFileSync(path.join(dir, '나쁜', 'save.json'), JSON.stringify({ __hemiFiles: 1, a: 'hemi-asset:../secret.png', b: 'hemi-asset:assets/../../secret.png', c: 'hemi-text:/etc/passwd', d: 'hemi-asset:assets/..\\..\\secret.png' }));
        const s = saves.read('').slots; assert.deepEqual(s.map(x => x.state), [{ a: '', b: '', c: '', d: '' }]); assert.equal(s[0].name, '나쁜');
        fs.mkdirSync(path.join(dir, '내 자료')); fs.mkdirSync(path.join(dir, '깨짐')); fs.writeFileSync(path.join(dir, '깨짐', 'save.json'), '{깨짐');
        saves.read(''); saves.write('', JSON.stringify([s[0], ...one({ a: 1 }, { id: 'b', name: '깨짐' }), ...one({ a: 1 }, { id: 'c', name: '내 자료' }), ...one({ a: 1 }, { id: 'd', name: '로고' })]));
        assert.equal(fs.readFileSync(path.join(dir, '깨짐', 'save.json'), 'utf8'), '{깨짐'); assert.deepEqual(fs.readdirSync(path.join(dir, '내 자료')), []);
        assert.ok(['깨짐 (2)', '내 자료 (2)', '로고 (2)'].every(n => fs.existsSync(path.join(dir, n, 'save.json'))));
    } finally { done(); }
});
test('세이브가 없는 미리보기 폴더는 만들지 않고, 예전에 만든 빈 폴더는 치운다', () => {
    const { saves, dir, done } = fresh();
    try {
        const ns = 'hemicycleTeaserV2-61:', d = path.join(dir, 'Teaser 1.6.1');
        assert.equal(saves.read(ns).initialized, false); assert.equal(saves.write(ns, '[]').ok, true); assert.ok(!fs.existsSync(d));
        fs.mkdirSync(d); fs.writeFileSync(path.join(d, '.hemicycle'), '{}');
        assert.deepEqual([saves.read(ns).initialized, saves.read(ns).initialized, fs.existsSync(d)], [true, false, false]);
        saves.write(ns, JSON.stringify(one({ a: 1 }))); assert.equal(saves.read(ns).slots.length, 1);
        fs.mkdirSync(path.join(dir, 'Teaser 1.6.2')); fs.writeFileSync(path.join(dir, 'Teaser 1.6.2', '.hemicycle'), '{}'); fs.writeFileSync(path.join(dir, 'Teaser 1.6.2', '메모.txt'), 'x');
        saves.read('hemicycleTeaserV2-62:'); assert.ok(fs.existsSync(path.join(dir, 'Teaser 1.6.2', '메모.txt')));
    } finally { done(); }
});
