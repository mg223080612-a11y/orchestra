# Orchestra.gvcs.site

오케스트라 봉사·자율활동 확인 폼.

- 학생용: https://mg223080612-a11y.github.io/orchestra/
- 관리자용: https://mg223080612-a11y.github.io/orchestra/admin.html (관리자 키 필요, 전체 제출 보기·검색·CSV 저장)

## 구조

- `index.html`, `admin.html`, `config.js`: GitHub Pages(main / root)로 배포되는 정적 페이지
- `worker/`: 제출을 저장하는 Cloudflare Worker(`orchestra-api`) + D1 데이터베이스(`orchestra`)
  - `POST /api/submit`: 학생 제출. 같은 학번으로 다시 내면 덮어씁니다. 합계 시간은 서버에서 다시 계산합니다.
  - `GET /api/submissions`: 전체 목록. `Authorization: Bearer <관리자 키>` 필요
- `config.js`의 `API_URL`이 Worker 주소입니다.

## Worker 관리 (`worker/` 폴더에서)

```
npm install
npx wrangler deploy                      # 코드 수정 후 배포
npx wrangler secret put ADMIN_KEY        # 관리자 키 변경
npx wrangler d1 execute orchestra --remote --command "SELECT COUNT(*) FROM submissions"
```

로컬 개발: `worker/.dev.vars`에 `ADMIN_KEY=...`, `ALLOWED_ORIGINS=http://localhost:5501`를 넣고
`npm run db:init:local` 후 `npx wrangler dev`.
