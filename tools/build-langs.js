// 스크립트에 쓰는 Lua · Python 실행기를 js/preview/lang/*.js로 묶는다 (js/preview/sandbox.js가 필요할 때만 읽는다).
//   mkdir /tmp/lang && cd /tmp/lang && npm init -y && npm i --ignore-scripts wasmoon@1.16.0 @micropython/micropython-webassembly-pyscript@1.29.0-6
//   node tools/build-langs.js /tmp/lang
// 실행기는 게임 화면이 아니라 격리된 워커 안에서 돌기 때문에 글자(js) · base64(wasm)로 담아 둔다. 파일을 직접 여는 앱(file://)에서도 읽히게 <script>로 싣는다.
const fs = require('fs'), path = require('path');
const dir = process.argv[2]; if (!dir) { console.error('node tools/build-langs.js <npm install을 한 폴더>'); process.exit(1); }
const at = p => path.join(dir, 'node_modules', p), out = path.join(__dirname, '..', 'js', 'preview', 'lang');
const MIT = owner => `MIT License — Copyright (c) ${owner}. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
const version = p => JSON.parse(fs.readFileSync(at(p + '/package.json'), 'utf8')).version;
function write(file, name, note, js, wasm) {
    fs.writeFileSync(path.join(out, file), `// 자동 생성 (tools/build-langs.js) — 직접 고치지 말 것\n${note.map(l => '// ' + l).join('\n')}\n(window.HemiLangSrc = window.HemiLangSrc || {}).${name} = { js: ${JSON.stringify(js)}, wasm: '${fs.readFileSync(wasm).toString('base64')}' };\n`);
    console.log(file, Math.round(fs.statSync(path.join(out, file)).size / 1024) + ' KB');
}
fs.mkdirSync(out, { recursive: true });
write('lua.js', 'lua', [`Lua 5.4 — Copyright (c) 1994-2023 Lua.org, PUC-Rio · wasmoon ${version('wasmoon')}`, MIT('Lua.org, PUC-Rio / ceifa (wasmoon)')], fs.readFileSync(at('wasmoon/dist/index.js'), 'utf8'), at('wasmoon/dist/glue.wasm'));
const py = '@micropython/micropython-webassembly-pyscript';
let src = fs.readFileSync(at(py + '/micropython.mjs'), 'utf8');
// ES 모듈을 보통 스크립트로 — 워커 안에서 이어 붙여 읽는다
src = src.replace(/import\.meta\.url/g, '"https://sandbox.invalid/"').replace(/export default \w+;/, '').replace('export async function loadMicroPython', 'async function loadMicroPython');
if (/[;}]export\s|import\.meta/.test(src)) throw new Error('micropython.mjs의 모양이 바뀌었습니다');
write('python.js', 'python', [`MicroPython ${version(py)}`, MIT('2013-2025 Damien P. George and others')], src, at(py + '/micropython.wasm'));
