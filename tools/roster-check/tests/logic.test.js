/**
 * 상태 판단 규칙 단위 점검 (Node): node tests/logic.test.js
 * 사용자가 정한 규칙을 그대로 사례로 옮겼습니다.
 */
const assert = require('assert');
const { evaluatePerson } = require('../js/statusLogic.js');
const { compare } = require('../js/compare.js');
const { evaluateAll } = require('../js/statusLogic.js');

let n = 0;
function row(rowNo, type, start, end, ret, status) {
  return { rowNo, sabun: 'S1', name: '테스트', org: '', type, start, end, ret: ret || null, status };
}
function check(title, rows, base, expectState, expectFlag) {
  const r = evaluatePerson(rows, base);
  assert.strictEqual(r.state, expectState, title + ' → 상태 ' + r.state);
  if (expectFlag !== undefined) assert.strictEqual(r.flags.length > 0, expectFlag, title + ' → 확인 필요 표시');
  n++;
  console.log('  ✓', title);
}

const BASE = '2026-11-30';

check('12/1 시작 무급휴직(휴직발령완료)은 11/30에는 재직',
  [row(1, '무급휴직', '2026-12-01', '2026-12-10', '2026-12-11', '휴직발령완료')], BASE, '재직');

check('12/1 시작 휴직이어도 앞 행이 휴직 중이면 앞 행 상태(휴직)를 따름',
  [row(1, '육아휴직', '2026-06-01', '2027-05-31', '2027-06-01', '휴직발령완료'),
   row(2, '무급휴직', '2026-12-01', '2026-12-10', '2026-12-11', '휴직발령완료')], BASE, '휴직');

check('복직발령완료인데 복직예정일이 기준일 이후면 아직 휴직(가상 사례)',
  [row(1, '육아휴직', '2025-11-12', '2026-12-10', '2026-12-11', '복직발령완료')], BASE, '휴직', false);

check('복직발령완료이고 복직예정일이 기준일 이전이면 재직',
  [row(1, '육아휴직', '2025-11-12', '2026-10-11', '2026-10-12', '복직발령완료')], BASE, '재직');

check('복직예정일이 기준일 당일이면 재직(복직일부터 재직)',
  [row(1, '무급휴직', '2026-11-01', '2026-11-29', '2026-11-30', '복직발령완료')], BASE, '재직');

check('종료일이 기준일 당일(복직예정일은 다음 날)이면 아직 휴직',
  [row(1, '무급휴직', '2026-11-01', '2026-11-30', '2026-12-01', '복직발령완료')], BASE, '휴직');

check('휴직발령완료인데 종료일이 기준일 이전 → 휴직 + 확인 필요',
  [row(1, '무급휴직', '2026-11-01', '2026-11-20', '2026-11-21', '휴직발령완료')], BASE, '휴직', true);

check('휴직발령완료이고 종료일이 기준일 이후면 휴직, 확인 필요 없음',
  [row(1, '무급휴직', '2026-11-01', '2026-12-20', '2026-12-21', '휴직발령완료')], BASE, '휴직', false);

check('처리상태 빈칸 행은 건너뛰고 앞 행(복직발령완료=재직)을 따름',
  [row(1, '무급휴직', '2026-05-01', '2026-05-10', '2026-05-11', '복직발령완료'),
   row(2, '무급휴직', '2026-11-20', '2026-12-20', '2026-12-21', '')], BASE, '재직');

check('빈칸 행만 있으면 재직',
  [row(1, '무급휴직', '2026-11-20', '2026-12-20', '2026-12-21', '')], BASE, '재직');

check('복직전퇴사는 퇴사',
  [row(1, '무급휴직', '2026-09-01', '2026-09-30', '2026-10-01', '복직전퇴사')], BASE, '퇴사');

check('임신기단축근로 행은 판단에서 제외',
  [row(1, '임신기단축근로(유급)', '2026-11-01', '2027-01-31', '2027-02-01', '휴직발령완료')], BASE, '재직');

check('가족돌봄등근로시간단축(무급) 행도 판단에서 제외',
  [row(1, '가족돌봄등근로시간단축(무급)', '2026-10-01', '2026-12-31', '2027-01-01', '휴직발령완료')], BASE, '재직');

check('복직 다음 날 곧바로 새 휴직이 시작되면(같은 날짜) 휴직',
  [row(1, '육아휴직', '2026-01-01', '2026-06-30', '2026-07-01', '복직발령완료'),
   row(2, '육아휴직', '2026-07-01', '2027-06-30', '2027-07-01', '휴직발령완료')], BASE, '휴직');

check('행 순서가 뒤섞여도 날짜순으로 판단',
  [row(1, '무급휴직', '2026-10-05', '2026-10-10', '2026-10-11', '복직발령완료'),
   row(2, '육아휴직', '2026-01-01', '2026-03-31', '2026-04-01', '복직발령완료')], BASE, '재직');

// 비교 로직
const roster = new Map([
  ['A', { sabun: 'A', name: '가', costCenter: 'c', state: '재직' }],
  ['B', { sabun: 'B', name: '나', costCenter: 'c', state: '휴직' }],
  ['C', { sabun: 'C', name: '다', costCenter: 'c', state: '재직' }],
  ['D', { sabun: 'D', name: '라', costCenter: 'c', state: '휴직' }],
  ['E', { sabun: 'E', name: '마', costCenter: 'c', state: '재직' }]
]);
const rows = [
  { rowNo: 1, sabun: 'A', name: '가', org: '', type: '무급휴직', start: '2026-11-10', end: '2026-12-10', ret: '2026-12-11', status: '휴직발령완료' }, // 발령상 휴직, 명부 재직 → 불일치
  { rowNo: 2, sabun: 'B', name: '나', org: '', type: '무급휴직', start: '2026-11-10', end: '2026-12-10', ret: '2026-12-11', status: '휴직발령완료' }, // 일치
  { rowNo: 3, sabun: 'X', name: '엑스', org: '', type: '무급휴직', start: '2026-11-10', end: '2026-12-10', ret: '2026-12-11', status: '휴직발령완료' }, // 명부에 없음
  { rowNo: 4, sabun: 'E', name: '마', org: '', type: '무급휴직', start: '2026-09-01', end: '2026-09-30', ret: '2026-10-01', status: '복직전퇴사' } // 명부 재직 · 발령상 퇴사
];
const cmp = compare(evaluateAll(rows, BASE), roster);
assert.strictEqual(cmp.mismatch.length, 3, '불일치 3건(A, E, D) 기대');
const reasons = cmp.mismatch.map((m) => m.sabun + ':' + m.reason).sort();
assert.deepStrictEqual(reasons, [
  'A:명부 재직 · 발령상 휴직',
  'D:명부 휴직 · 휴복직 엑셀에 이력 없음',
  'E:명부에 있으나 발령상 퇴사(복직전퇴사)'
]);
assert.strictEqual(cmp.match.length, 1);
assert.strictEqual(cmp.notInRoster.length, 1);
assert.strictEqual(cmp.summary.rosterNoHistoryActive, 1); // C: 명부 재직, 이력 없음
n++;
console.log('  ✓ 비교: 불일치 3유형 · 일치 · 명부에 없음 · 이력 없는 재직 인원수');

console.log('\n통과 ' + n + '건');
