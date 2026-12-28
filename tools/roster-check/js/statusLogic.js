/**
 * statusLogic.js — 기준일 기준 '발령상 예상 상태' 판단
 *
 * 각 발령 행을 날짜가 있는 '사건'으로 바꾼 뒤, 기준일까지 도래한 사건 중 가장 마지막 것의 상태를 씁니다.
 *   처리상태 휴직발령완료 → [휴직일: 휴직]
 *   처리상태 복직발령완료 → [휴직일: 휴직] [복직예정일: 재직]
 *   처리상태 복직전퇴사   → [휴직일: 퇴사]   (퇴사일 정보가 없어 휴직일 기준)
 *   처리상태 빈칸         → 발령 미입력이므로 사건 없음(= 앞 행 상태를 따름)
 * 사건이 하나도 없으면 '재직'.
 * 임신기·육아기 단축근로, 가족돌봄등근로시간단축 등 '단축근로' 계열 발령유형 행은 판단에서 제외합니다.
 */
(function (root) {
  'use strict';

  const EXCLUDE_TYPE = /단축근로|근로시간단축/; // 임신기·육아기 단축근로, 가족돌봄등근로시간단축 등
  const PRIORITY = { '재직': 0, '휴직': 1, '퇴사': 2 }; // 같은 날짜면 복직 → 휴직 → 퇴사 순으로 적용

  function isExcludedType(type) {
    return EXCLUDE_TYPE.test(type || '');
  }

  /** 한 행에서 사건 목록 생성 */
  function eventsOf(row) {
    const ev = [];
    if (!row.start) return ev;
    if (row.status === '휴직발령완료') {
      ev.push({ date: row.start, state: '휴직', kind: 'leave', row: row });
    } else if (row.status === '복직발령완료') {
      ev.push({ date: row.start, state: '휴직', kind: 'leave-with-return', row: row });
      if (row.ret) ev.push({ date: row.ret, state: '재직', kind: 'return', row: row });
    } else if (row.status === '복직전퇴사') {
      ev.push({ date: row.start, state: '퇴사', kind: 'resign', row: row });
    }
    return ev;
  }

  /**
   * 한 사람의 행들로 기준일 상태 판단
   * @returns {{state, decisive, flags:string[], notes:string[], future:object|null, considered:number, excluded:number}}
   */
  function evaluatePerson(rows, baseDate) {
    const usable = rows.filter(function (r) { return !isExcludedType(r.type); });
    const excluded = rows.length - usable.length;

    let events = [];
    usable.forEach(function (r) { events = events.concat(eventsOf(r)); });

    const reached = events.filter(function (e) { return e.date <= baseDate; });
    const later = events.filter(function (e) { return e.date > baseDate; });

    const byOrder = function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (PRIORITY[a.state] !== PRIORITY[b.state]) return PRIORITY[a.state] - PRIORITY[b.state];
      return a.row.rowNo - b.row.rowNo;
    };
    reached.sort(byOrder);
    later.sort(byOrder);

    const decisive = reached.length ? reached[reached.length - 1] : null;
    const state = decisive ? decisive.state : '재직';

    const flags = [];
    if (decisive && decisive.kind === 'leave' && decisive.row.end && decisive.row.end < baseDate) {
      flags.push('종료일 경과 · 복직발령 미입력');
    }
    const notes = [];
    if (decisive && decisive.kind === 'resign') {
      notes.push('복직전퇴사: 퇴사일 정보가 없어 휴직일 기준으로 퇴사 처리');
    }

    return {
      state: state,
      decisive: decisive,
      flags: flags,
      notes: notes,
      future: later.length ? later[0] : null,
      considered: usable.length,
      excluded: excluded
    };
  }

  /** 전체 행 → Map(사번 → {rows, result}) */
  function evaluateAll(rows, baseDate) {
    const bySabun = new Map();
    rows.forEach(function (r) {
      if (!bySabun.has(r.sabun)) bySabun.set(r.sabun, []);
      bySabun.get(r.sabun).push(r);
    });
    const out = new Map();
    bySabun.forEach(function (list, sabun) {
      out.set(sabun, { rows: list, result: evaluatePerson(list, baseDate) });
    });
    return out;
  }

  const api = { evaluatePerson: evaluatePerson, evaluateAll: evaluateAll, isExcludedType: isExcludedType, eventsOf: eventsOf };
  root.RC = root.RC || {};
  root.RC.statusLogic = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
