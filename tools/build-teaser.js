// 티저(teaserNN.html, 다음 업데이트 미리보기)는 main.html을 그대로 복사해 만든다 — 직접 고치지 말 것.
// main.html을 고친 뒤에는 `npm run build:teaser`로 다시 만들어야 화면이 어긋나지 않는다.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const htmlTag = /<html\b[^>]*>/i;

// 티저(다음 업데이트 미리보기) — main.html과 같은 화면에 미리보기 스크립트를 얹은 것. 저장 공간은 본 게임과 따로(data-app-mode="teaser").
// 티저마다 data-teaser 번호로 저장 공간을 또 나눈다 (js/main.js의 LS_PREFIX: hemicycleTeaserV2-번호:)
const TEASERS = [
    // 1.6.x 티저 — 번호(data-teaser)는 버전 끝자리. { id, file, script: [얹을 스크립트], title, note }
    // 1.6.1(사람 · 시민 · 이민자 · 의장석 — js/people.js · js/podium.js) · 1.6.2(군부 · 쿠데타 · 군정 — js/coup.js) ·
    // 1.6.3(혁명 · 당-국가 체제 · 선거인단 — js/revolution.js) · 1.6.4(국회공성전 — js/siege.js) ·
    // 1.6.5(세력 변화 · 위키 틀 · 세계 — js/history.js) · 1.6.6(왕실 · 왕정복고 · 전제군주정 — js/royal.js) ·
    // 1.6.7(미수복 지역 · 영토 통일 — js/unrecovered.js) · 1.6.8(종속국 · 지방선거 연대 — js/vassals.js) ·
    // 1.6.9(경제 · 후보 선출 방법 · 공동교섭단체 · 정권 상태별 부정선거 — js/economycharts.js · js/economy.js · js/politics.js)는 본 게임에 들어가 main.html이 읽는다
    // 1.7.3(당내 정치 — js/party-politics.js)도 본 게임에 들어갔다
    // (teaser61 ~ teaser69 · teaser73.html은 없앰 — 예전 세이브는 시작 화면이 본 게임으로 옮김).
    // 1.7.4 ~ 1.7.9 — js/preview/ 아래 파일. teaser7N은 1.7.4부터 1.7.N까지를 모두 담는다 (아래 STEPS)
];
const STEPS = [
    ['74', '1.7.4 시민사회', ['js/preview/kit.js', 'js/preview/rules.js', 'js/preview/econ-forecast.js', 'js/preview/civil.js']],
    ['75', '1.7.5 지방정부', ['js/preview/localgov.js']],
    ['76', '1.7.6 연정 협상', ['js/preview/compact.js']],
    ['77', '1.7.7 선거운동', ['js/preview/campaigning.js']],
    ['78', '1.7.8 정치인 · 사법부', ['js/preview/politicians.js', 'js/preview/judiciary.js']],
    ['79', '1.7.9 역사', ['js/preview/annals.js']],
];
STEPS.forEach(([id, note], i) => TEASERS.push({ id, file: `teaser${id}.html`, title: `Teaser 1.7.${id[1]}`, note, lang: 'lang/preview.js', script: STEPS.slice(0, i + 1).flatMap(s => s[2]) }));
if (!/<script src="js\/devmode\.js"><\/script>/.test(fs.readFileSync(path.join(root, 'main.html'), 'utf8'))) throw new Error('main.html: js/devmode.js 스크립트를 찾지 못했습니다 (티저 잠금)');
if (!/<script src="js\/party-politics\.js"><\/script>/.test(fs.readFileSync(path.join(root, 'main.html'), 'utf8'))) throw new Error('main.html: js/party-politics.js 스크립트를 찾지 못했습니다');
TEASERS.forEach(t => {
    const scripts = [].concat(t.script);
    let teaser = fs.readFileSync(path.join(root, 'main.html'), 'utf8');
    teaser = teaser.replace(htmlTag, `<html lang="ko" data-app-mode="teaser" data-teaser="${t.id}">`);
    teaser = teaser.replace(/<title>[^<]*<\/title>/i, `<title>Hemicycle — ${t.title}</title>`);
    // 개발자 모드 잠금 — main.html이 js/devmode.js를 다른 스크립트보다 먼저 읽는다 (티저 페이지에서는 꺼져 있으면 설정 화면으로)
    teaser = teaser.replace('<script src="js/party-politics.js"></script>', `<script src="js/party-politics.js"></script>` + scripts.map(src => `\n    <script src="${src}"></script>`).join(''));
    if (t.lang) teaser = teaser.replace('<script src="js/lang.js"></script>', `<script src="js/lang.js"></script>\n    <script src="${t.lang}"></script>`);
    teaser = teaser.replace(/<!DOCTYPE html>\s*/i, `<!DOCTYPE html>\n<!-- 자동 생성 파일: main.html을 고친 뒤 \`npm run build:teaser\`로 다시 만드세요 (tools/build-teaser.js) — ${t.file} = main.html + 미리보기(${scripts.join(' + ') || '추가 스크립트 없음'}, ${t.note}) -->\n`);
    fs.writeFileSync(path.join(root, t.file), teaser);
    console.log(t.file + ' 생성 완료');
});
