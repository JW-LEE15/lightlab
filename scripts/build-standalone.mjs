// 이 파일이 하는 일: vite build 결과(dist/)의 JS·CSS를 index.html 안에 직접 넣어서
// 설치나 서버 없이 더블클릭으로 열리는 단일 파일 lightlab-standalone.html을 만든다.
// (npm run build 의 마지막 단계로 실행됨)

import fs from 'node:fs';
import path from 'node:path';

const dist = 'dist';
const out = 'lightlab-standalone.html';
const read = (ref) => fs.readFileSync(path.join(dist, ref.replace(/^\.?\//, '')), 'utf8');

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

// <script type="module" src="./assets/xxx.js"></script>  →  <script type="module">코드</script>
// (replace에 함수를 넘기면 반환 문자열 속 "$&" 같은 특수 패턴이 해석되지 않아 코드가 안전하게 들어간다)
html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  const code = read(src).replace(/<\/script/gi, '<\\/script'); // 코드 속 "</script"가 태그를 닫지 않도록
  return `<script type="module">\n${code}\n</script>`;
});

// <link rel="stylesheet" href="./assets/xxx.css">  →  <style>내용</style>
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => `<style>\n${read(href)}\n</style>`);

if (/(src|href)="\.?\/?assets\//.test(html)) {
  throw new Error('외부 파일 참조가 남아 있습니다. dist/index.html 형식을 확인하세요.');
}
fs.writeFileSync(out, html);
console.log(`✓ ${out} 생성 (${(fs.statSync(out).size / 1024).toFixed(1)} KB)`);
