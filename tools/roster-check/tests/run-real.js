/**
 * 실제 파일로 로직 점검 (Node)
 * 사용: node tests/run-real.js <휴복직.xlsx> <인원명부.txt> <기준일 YYYY-MM-DD> [이전결과.xlsx]
 */
const fs = require('fs');
const path = require('path');
const XLSX = require('../js/lib/xlsx.full.min.js');
const parseLeave = require('../js/parseLeave.js');
const parseRoster = require('../js/parseRoster.js');
const statusLogic = require('../js/statusLogic.js');
const compare = require('../js/compare.js');

const [leavePath, rosterPath, baseDate, prevPath] = process.argv.slice(2);
const wb = XLSX.read(fs.readFileSync(leavePath), { type: 'buffer' });
const leave = parseLeave.parseLeaveSheet(XLSX, wb);
console.log('시트:', leave.sheet, '| 헤더 행:', leave.headerRow, '| 행 수:', leave.rows.length, '| 경고:', leave.warnings);

const evaluated = statusLogic.evaluateAll(leave.rows, baseDate);
const counts = {};
evaluated.forEach((v) => { counts[v.result.state] = (counts[v.result.state] || 0) + 1; });
console.log('기준일', baseDate, '인원', evaluated.size, counts);

if (prevPath) {
  const pw = XLSX.read(fs.readFileSync(prevPath), { type: 'buffer' });
  const prev = XLSX.utils.sheet_to_json(pw.Sheets[pw.SheetNames.includes('최종상태') ? '최종상태' : '재직상태'], { defval: '' });
  let same = 0;
  const diff = [];
  prev.forEach((p) => {
    const sabun = String(p['사번']).trim();
    const prevState = p['최종 상태'] || p['재직상태'];
    const ev = evaluated.get(sabun);
    const now = ev ? ev.result.state : '(없음)';
    if (now === prevState) same++; else diff.push([sabun, p['성명'] || '', prevState, now]);
  });
  console.log('이전 결과와 비교: 동일', same, '/ 차이', diff.length);
  diff.forEach((d) => console.log('  차이', d.join(' | ')));
}

if (rosterPath) {
  const roster = parseRoster.parseRosterFile(path.basename(rosterPath), fs.readFileSync(rosterPath).buffer.slice(0), XLSX);
  console.log('명부 인원', roster.roster.size, roster.stateCounts, roster.warnings);
  const cmp = compare.compare(evaluated, roster.roster);
  console.log('요약', cmp.summary);
  const byReason = {};
  cmp.mismatch.forEach((m) => { byReason[m.reason] = (byReason[m.reason] || 0) + 1; });
  console.log('불일치 유형', byReason);
  cmp.mismatch.forEach((m) => {
    const b = m.basis;
    console.log('  ', m.reason, '|', m.sabun, m.name, '|', m.rosterState, '→', m.expected, '|',
      b ? b.type + ' ' + b.start + '~' + b.end + ' 복직 ' + b.ret + ' [' + b.status + '] 행' + b.rowNo : '-', '|', m.flags.join(','), '|', m.remark);
  });
  console.log('명부에 없음 확인권장', cmp.notInRoster.filter((x) => x.review).length, '/ 정상추정', cmp.notInRoster.filter((x) => !x.review).length);
  console.log('확인 필요(플래그)', cmp.needCheck.map((x) => x.sabun + ' ' + x.name + ' ' + x.flags.join(',')));
}
