// 오케스트라 활동 확인 폼 → Google 시트 저장용 Apps Script
// 시트에서 [확장 프로그램] > [Apps Script]를 열고 이 내용을 그대로 붙여넣은 뒤,
// [배포] > [새 배포] > 유형 "웹 앱", 실행: 나, 액세스 권한: 모든 사용자 로 배포하세요.
// 같은 학번으로 다시 제출하면 기존 행을 새 내용으로 덮어씁니다.

const SHEET_NAME = '제출';
const HEAD = ['제출시각', '학년', '반', '이름', '학번', '본인파트', '활동영역(봉사활동/자율활동)',
  '활동 내용(300자 이내)', '참여 주차', '학생 서명', '담당자 서명', '참여시간(합계)'];
const SID_RE = /^22[3-6]\d{6}$/;
const SID_COL = 5;

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const p = JSON.parse(e.postData.contents);
    const sid = String(p.sid || '').replace(/\D/g, '');
    if (!SID_RE.test(sid)) throw new Error('invalid student id');

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sh.getLastRow() === 0) {
      sh.appendRow(HEAD);
      sh.setFrozenRows(1);
    }

    const weeks = (p.weeks || []).map(w => Number(w.week) + '주(' + Number(w.hours) + 'h)').join(', ');
    const row = [new Date(), Number(p.grade) || '', Number(p.cls) || '', safe(p.name, 20), sid,
      safe(p.part, 10), safe(p.type, 10), safe(p.memo, 300), weeks, '', '', Number(p.totalHours) || 0];

    const last = sh.getLastRow();
    let at = -1;
    if (last > 1) {
      const ids = sh.getRange(2, SID_COL, last - 1, 1).getDisplayValues();
      at = ids.findIndex(r => r[0] === sid);
    }
    if (at >= 0) sh.getRange(at + 2, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);

    return out({ ok: true, updated: at >= 0 });
  } catch (err) {
    return out({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// 수식으로 해석되지 않도록 막고 길이를 제한합니다.
function safe(v, max) {
  const s = String(v == null ? '' : v).slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
