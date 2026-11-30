# Orchestra.gvcs.site

오케스트라 봉사·자율활동 확인 폼 (`index.html`). GitHub Pages로 배포하고, 제출 내용은 Google 시트에 저장합니다.

## Google 시트 연결

1. 새 Google 시트를 만듭니다.
2. **확장 프로그램 → Apps Script**를 열고 `Code.gs` 내용을 지운 뒤 [`apps-script/Code.gs`](apps-script/Code.gs)를 붙여넣고 저장합니다.
3. **배포 → 새 배포** → 유형 **웹 앱** → 실행: **나**, 액세스 권한: **모든 사용자** → 배포. 권한 승인 후 나오는 **웹 앱 URL**(`.../exec`)을 복사합니다.
4. `index.html`의 `const SHEET_URL='';` 에 그 URL을 넣고 커밋·푸시합니다.

제출은 `제출` 시트에 한 줄씩 쌓이고, 같은 학번으로 다시 제출하면 그 줄을 덮어씁니다.
Apps Script 코드를 고친 뒤에는 **배포 관리 → 수정 → 새 버전**으로 다시 배포해야 반영됩니다 (URL은 그대로).

## 도메인

`CNAME`은 `orchestra.gvcs.site`. DNS에 `orchestra` → `haeseong-bot.github.io` CNAME 레코드가 필요합니다.
