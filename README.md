# AFTERIMAGE · BLACK VINYL

페르소나 아카이브 사이트. 빌드 없이 `index.html` 하나로 동작합니다. (디자인: AFTERIMAGE Black Vinyl)

- **내용 편집**: Pages CMS → `사이트 문구` / `인물` / `작품 갤러리` (원본은 `data/*.json`)
- **사진·음악**: Pages CMS 미디어(`assets/` 폴더)에 올린 뒤 인물 항목에서 고르기
- **로컬에서 더블클릭으로 열기**: `data/personas.js`를 읽습니다. 내용을 고친 뒤 로컬에서도 확인하려면
  `node tools/make-local-data.js` 로 다시 만드세요. (웹에서는 `personas.json`을 바로 읽으므로 필요 없습니다.)
- 자세한 안내: `교체-안내.md`
