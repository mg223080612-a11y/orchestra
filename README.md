# Orchestra.gvcs.site

오케스트라 봉사·자율활동 확인 폼.

https://orchestra.gvcs.kr/ (GitHub Pages: https://mg223080612-a11y.github.io/orchestra/)

학생은 학교 Google 계정(mg학번@gvcs-mg.org)으로 로그인하고, 학년·반·이름·학번은 명단에서 자동으로 채워집니다.

## 구조

- `index.html`, `auth.js`, `firebase-config.js`, `admin.html`, `config.js`: GitHub Pages(main / root)로 배포되는 정적 페이지
- 로그인: Firebase Authentication(프로젝트 `orchestra-559fe`), Google 로그인
- `worker/`: Cloudflare Worker(`orchestra-api`) + D1 데이터베이스(`orchestra`)
  - Firebase ID 토큰을 직접 검증하고, 메일로 `roster` 표에서 학생을 찾습니다.
  - `GET /api/me`: 로그인한 학생의 명단 정보
  - `POST /api/submit`: 학생 제출. 학년·반·이름·학번은 명단 값만 쓰고, 같은 학번으로 다시 내면 덮어씁니다.
  - `GET /api/submissions`, `DELETE /api/submissions/<학번>`: 관리자용. `Authorization: Bearer <관리자 키>`
- `config.js`의 `API_URL`이 Worker 주소입니다.

## Firebase 설정 (한 번만)

Firebase 콘솔 → `orchestra-559fe` → Authentication
- 로그인 방법: **Google** 사용 설정
- 설정 → 승인된 도메인: `orchestra.gvcs.kr`, `mg223080612-a11y.github.io` 추가

## 명단 바꾸기

명단은 개인정보라 저장소에 올리지 않고 D1에만 넣습니다. 엑셀에서 `학년 반 성별 성명 확인 메일` 열을 복사해
저장소 **밖**에 TSV 파일로 저장한 뒤 (`worker/` 폴더에서):

```
node scripts/roster-sql.mjs <명단.tsv> <출력.sql>
npx wrangler d1 execute orchestra --remote --file=<출력.sql>
```

명단 전체가 새 내용으로 교체됩니다. 이미 제출한 내용은 지워지지 않습니다.

## Worker 관리 (`worker/` 폴더에서)

```
npm install
npx wrangler deploy                      # 코드 수정 후 배포
npx wrangler secret put ADMIN_KEY        # 관리자 키 변경
npx wrangler d1 execute orchestra --remote --file=schema.sql   # 표 만들기 (처음 한 번)
npx wrangler d1 execute orchestra --remote --command "SELECT COUNT(*) FROM submissions"
```
