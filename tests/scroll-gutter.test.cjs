// 스크롤이 생기고 사라질 때 화면이 옆으로 움직이지 않게 — overflow(-y): auto를 쓰는 규칙에는 scrollbar-gutter: stable이 함께 있어야 한다
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict'), root = path.join(__dirname, '..');
// 가로 · 세로로 끌어 보는 그림판과, 화면이 아주 좁을 때 페이지 전체가 스크롤되는 규칙
const OK = [/\.cpe-tree-wrap/, /\.cp-tech-wrap/, /\.cp-tree-wrap/, /\.econ-tablewrap/, /tree-viewport/, /body\.home-page/, /body \{ overflow: auto; \} \.mm-app/, /\.save-select-columns \{ grid-template-columns: 1fr/];
const files = [...fs.readdirSync(path.join(root, 'css')).filter(f => f.endsWith('.css')).map(f => 'css/' + f), ...['js', 'js/preview'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f)), ...fs.readdirSync(root).filter(f => f.endsWith('.html') && !/^teaser/.test(f))];
const bad = [];
files.forEach(f => { const s = fs.readFileSync(path.join(root, f), 'utf8'); for (const m of s.matchAll(/overflow(-y)?: ?(auto|scroll)(?![\w-])/g)) {
    const a = Math.max(s.lastIndexOf('{', m.index), s.lastIndexOf('"', m.index)), z = [s.indexOf('}', m.index), s.indexOf('"', m.index)].filter(i => i > 0).sort((x, y) => x - y)[0] ?? s.length, line = s.slice(s.lastIndexOf('\n', m.index) + 1, s.indexOf('\n', m.index)), at = s.slice(s.lastIndexOf('}', m.index) + 1, m.index);
    if (/^\s*(\*|\/\/|\/\*)/.test(line) || /scrollbar-gutter: ?stable/.test(s.slice(a, z)) || OK.some(r => r.test(f + ' ' + at + line))) continue; bad.push(`${f}: ${line.trim().slice(0, 140)}`);
} });
assert.deepEqual(bad, []); console.log('스크롤 자리 통과');
