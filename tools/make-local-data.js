// data/personas.json + data/site.json → data/personas.js (더블클릭 실행용 복사본). 사용: node tools/make-local-data.js
const fs = require('fs');
const d = JSON.parse(fs.readFileSync(__dirname + '/../data/personas.json', 'utf8'));
try { d.site = JSON.parse(fs.readFileSync(__dirname + '/../data/site.json', 'utf8')); } catch (e) {}
fs.writeFileSync(__dirname + '/../data/personas.js',
  '/* 자동 생성 파일 — data/personas.json 이 원본입니다. 직접 고치지 마세요. */\nwindow.NIGHT_ORBIT_DATA = ' + JSON.stringify(d, null, 2) + ';\n');
console.log('data/personas.js 생성 완료');
try {   // 시크릿 갤러리(secret.html)용 복사본
  const s = JSON.parse(fs.readFileSync(__dirname + '/../data/secret.json', 'utf8'));
  fs.writeFileSync(__dirname + '/../data/secret.js', '/* 자동 생성 파일 — data/secret.json 이 원본입니다. */\nwindow.SECRET_DATA = ' + JSON.stringify(s, null, 2) + ';\n');
  console.log('data/secret.js 생성 완료');
} catch (e) {}
