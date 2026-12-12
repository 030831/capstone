// 학생 화면(서버 연결판) 빌드: npm run build:play
//
// play.src.html 의 /*DATA*/ 자리에 그림 데이터 세 줄(const ART=…; const FALL=…; const ICON=…;)을 넣어
// public/multiplication-worksheet/play.html 을 만듭니다.
// 원래 빌드(build5.py)는 Pillow 가 필요해서, 그 빌드가 이미 만든 multiplication-worksheet/index.html 에서 세 줄을 뽑아 씁니다.
// 문항(ITEMS)은 넣지 않습니다. 문항은 화면이 서버에서 받습니다.
// 마지막에 결과물에 정답 키("ans", "answer")나 문항 목록(const ITEMS)이 들어 있으면 실패합니다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SRC = join(HERE, 'play.src.html');
const DATA_FROM = join(ROOT, 'multiplication-worksheet', 'index.html');
const OUT = join(ROOT, 'public', 'multiplication-worksheet', 'play.html');
const DATA_NAMES = ['ART', 'FALL', 'ICON'];
const BANNED = ['"ans"', '"answer"', 'const ITEMS'];

function fail(message) {
  console.error('build:play 실패: ' + message);
  process.exit(1);
}

// index.html 에서 "const 이름=" 으로 시작하는 줄을 정확히 하나 찾습니다.
const builtLines = readFileSync(DATA_FROM, 'utf8').split('\n');
function dataLine(name) {
  const found = builtLines.filter((line) => line.startsWith('const ' + name + '='));
  if (found.length !== 1) fail(`${relative(ROOT, DATA_FROM)} 에서 "const ${name}=" 줄을 ${found.length}개 찾았습니다(1개여야 함).`);
  const line = found[0].trimEnd();
  if (!line.endsWith(';')) fail(`"const ${name}=" 줄이 ;로 끝나지 않습니다.`);
  return line;
}
const data = DATA_NAMES.map(dataLine).join('\n');

const src = readFileSync(SRC, 'utf8');
if (src.split('/*DATA*/').length !== 2) fail('play.src.html 에 /*DATA*/ 표시가 정확히 하나 있어야 합니다.');
// 바꿀 글을 함수로 넘겨서, 데이터 안의 "$&" 같은 글자가 특수 문자로 해석되지 않게 합니다.
const out = src.replace('/*DATA*/', () => data);

// 정답 검사: 쓰기 전에 검사해서, 걸리면 결과물을 만들지 않습니다.
for (const word of BANNED) {
  const at = out.indexOf(word);
  if (at >= 0) fail(`결과물에 ${word} 가 들어 있습니다(${at}번째 글자 근처: ${JSON.stringify(out.slice(Math.max(0, at - 40), at + 40))}).`);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, out);
console.log(`build:play 완료: ${relative(ROOT, OUT)} (${(out.length / 1024 / 1024).toFixed(2)} MB, 정답 키 없음)`);
