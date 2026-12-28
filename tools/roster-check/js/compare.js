/**
 * compare.js — 인원명부 재직상태 vs 발령상 예상 상태 비교
 *
 * 분류
 *  - mismatch   : 명부와 발령상 예상 상태가 다른 사람(명부 휴직인데 휴복직 이력이 없는 사람 포함)
 *  - notInRoster: 휴복직 엑셀에는 있으나 인원명부에 없는 사람
 *  - match      : 둘 다 있고 상태가 같은 사람(휴복직 이력이 있는 사람만 목록에 표시)
 *  명부에만 있고 휴복직 이력이 없는 '재직' 인원은 목록 없이 인원수만 셉니다.
 */
(function (root) {
  'use strict';

  const statusLogic = (root.RC && root.RC.statusLogic) || (typeof require !== 'undefined' ? require('./statusLogic.js') : null);

  const REASON = {
    ACTIVE_EXPECT_LEAVE: '명부 재직 · 발령상 휴직',
    LEAVE_EXPECT_ACTIVE: '명부 휴직 · 발령상 재직',
    PRESENT_EXPECT_RESIGN: '명부에 있으나 발령상 퇴사(복직전퇴사)',
    LEAVE_NO_HISTORY: '명부 휴직 · 휴복직 엑셀에 이력 없음',
    OTHER: '기타 불일치'
  };

  function reasonOf(rosterState, expected, hasHistory) {
    if (expected === '퇴사') return REASON.PRESENT_EXPECT_RESIGN;
    if (rosterState === '재직' && expected === '휴직') return REASON.ACTIVE_EXPECT_LEAVE;
    if (rosterState === '휴직' && expected === '재직') {
      return hasHistory ? REASON.LEAVE_EXPECT_ACTIVE : REASON.LEAVE_NO_HISTORY;
    }
    return REASON.OTHER;
  }

  function basisOf(result) {
    const d = result.decisive;
    if (!d) return null;
    const r = d.row;
    return { type: r.type, start: r.start, end: r.end, ret: r.ret, status: r.status, rowNo: r.rowNo, org: r.org };
  }

  function remarkOf(result, hasHistory, excludedOnly) {
    const parts = [];
    if (excludedOnly) parts.push('단축근로 행만 있음(판단 제외)');
    else if (!hasHistory) parts.push('휴복직 엑셀에 행 없음');
    result.notes.forEach(function (n) { parts.push(n); });
    if (result.future) {
      parts.push('기준일 이후 발령 있음: ' + result.future.date + ' ' + result.future.state + ' (행 ' + result.future.row.rowNo + ')');
    }
    return parts.join(' / ');
  }

  /**
   * @param {Map} evaluated  statusLogic.evaluateAll 결과
   * @param {Map} roster     parseRoster 결과의 roster
   */
  function compare(evaluated, roster) {
    const mismatch = [];
    const match = [];
    const notInRoster = [];
    let rosterNoHistoryActive = 0;

    function build(sabun, rosterRec, ev) {
      const result = ev ? ev.result : null;
      const rows = ev ? ev.rows : [];
      const hasHistory = !!(result && result.considered > 0);
      const excludedOnly = !!(ev && result.considered === 0 && result.excluded > 0);
      const expected = result ? result.state : '재직';
      return {
        sabun: sabun,
        name: (rosterRec && rosterRec.name) || (rows[0] && rows[0].name) || '',
        costCenter: rosterRec ? rosterRec.costCenter : '',
        org: rows[0] ? rows[0].org : '',
        rosterState: rosterRec ? rosterRec.state : '(명부에 없음)',
        expected: expected,
        hasHistory: hasHistory,
        flags: result ? result.flags.slice() : [],
        basis: result ? basisOf(result) : null,
        remark: result ? remarkOf(result, hasHistory, excludedOnly) : '휴복직 엑셀에 행 없음',
        history: rows.map(function (r) {
          return {
            rowNo: r.rowNo, type: r.type, start: r.start, end: r.end, ret: r.ret, status: r.status,
            excluded: statusLogic.isExcludedType(r.type),
            decisive: !!(result && result.decisive && result.decisive.row === r)
          };
        })
      };
    }

    roster.forEach(function (rec, sabun) {
      const ev = evaluated.get(sabun) || null;
      const item = build(sabun, rec, ev);
      if (item.rosterState === item.expected) {
        if (item.hasHistory) match.push(item);
        else if (item.rosterState === '재직') rosterNoHistoryActive++;
        else mismatch.push(Object.assign(item, { reason: reasonOf(item.rosterState, item.expected, item.hasHistory) }));
      } else {
        item.reason = reasonOf(item.rosterState, item.expected, item.hasHistory);
        mismatch.push(item);
      }
    });

    evaluated.forEach(function (ev, sabun) {
      if (roster.has(sabun)) return;
      const item = build(sabun, null, ev);
      item.reason = '명부에 없음 · 발령상 ' + item.expected;
      item.review = item.expected !== '퇴사'; // 명부에 없는데 발령상 재직·휴직인 경우
      notInRoster.push(item);
    });

    const bySabun = function (a, b) { return a.sabun < b.sabun ? -1 : a.sabun > b.sabun ? 1 : 0; };
    mismatch.sort(function (a, b) {
      if (a.reason !== b.reason) return a.reason < b.reason ? -1 : 1;
      return bySabun(a, b);
    });
    match.sort(bySabun);
    notInRoster.sort(function (a, b) {
      if (!!a.review !== !!b.review) return a.review ? -1 : 1;
      return bySabun(a, b);
    });

    const needCheck = [].concat(mismatch, match, notInRoster).filter(function (x) { return x.flags.length; });

    return {
      mismatch: mismatch,
      match: match,
      notInRoster: notInRoster,
      needCheck: needCheck,
      summary: {
        rosterCount: roster.size,
        leavePeople: evaluated.size,
        mismatch: mismatch.length,
        match: match.length,
        notInRoster: notInRoster.length,
        notInRosterReview: notInRoster.filter(function (x) { return x.review; }).length,
        needCheck: needCheck.length,
        rosterNoHistoryActive: rosterNoHistoryActive
      }
    };
  }

  const api = { compare: compare, REASON: REASON };
  root.RC = root.RC || {};
  root.RC.compare = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
