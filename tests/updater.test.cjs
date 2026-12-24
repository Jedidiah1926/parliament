// 업데이트 확인 — 가장 새 Release 고르기 (GitHub가 돌려주는 순서에 기대지 않는다)
//   node tests/updater.test.cjs
const assert = require('node:assert/strict'), Module = require('node:module'), load = Module._load;
Module._load = function (id, ...a) { return id === 'electron' ? { app: { getVersion: () => '1.7.3-obt.9', isPackaged: false }, shell: {} } : load.call(this, id, ...a); };
const { _newer: newer, _newestRelease: newest } = require('../electron/updater.js');
const r = (tag, o = {}) => ({ tag_name: tag, draft: false, prerelease: tag.includes('-'), ...o });

assert.ok(newer('1.7.3-obt.10', '1.7.3-obt.9') && !newer('1.7.3-obt.9', '1.7.3-obt.10') && newer('1.7.3', '1.7.3-obt.10'));
const list = [r('v1.7.3-obt.9'), r('v1.7.3-obt.10'), r('v1.7.3-obt.8'), r('v1.7.2'), r('v1.7.4', { draft: true }), r('메모')];
assert.equal(newest(list, true).tag_name, 'v1.7.3-obt.10');
assert.equal(newest(list, false).tag_name, 'v1.7.2');
assert.equal(newest([], true), null); assert.equal(newest({ message: 'rate limit' }, true), null);
console.log('업데이트 확인: 가장 새 Release 고르기 정상');
