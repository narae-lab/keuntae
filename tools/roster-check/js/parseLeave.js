/**
 * parseLeave.js — 휴복직 현황 엑셀 읽기
 * 워크북에서 지정한 시트의 발령 행(사번·성명이 있는 행)을 표준 형태로 변환합니다.
 * XLSX(SheetJS)는 외부에서 주입받습니다(브라우저 전역 / Node require 모두 지원).
 */
(function (root) {
  'use strict';

  const dateUtil = (root.RC && root.RC.dateUtil) || (typeof require !== 'undefined' ? require('./dateUtil.js') : null);

  const DEFAULT_SHEET = '2026';

  function norm(v) {
    return String(v === null || v === undefined ? '' : v).replace(/\s+/g, '');
  }

  function cleanText(v) {
    if (v === null || v === undefined) return '';
    return String(v).trim();
  }

  /** 첫 20행 안에서 '사번'·'성명'이 모두 있는 행을 헤더로 판단 */
  function findHeaderRow(aoa) {
    const limit = Math.min(aoa.length, 20);
    for (let r = 0; r < limit; r++) {
      const cells = (aoa[r] || []).map(norm);
      if (cells.indexOf('사번') !== -1 && cells.indexOf('성명') !== -1) return r;
    }
    return -1;
  }

  function mapColumns(headerCells) {
    const h = headerCells.map(norm);
    const exact = function (name) {
      return h.indexOf(name);
    };
    const starts = function (prefix) {
      for (let i = 0; i < h.length; i++) if (h[i].indexOf(prefix) === 0) return i;
      return -1;
    };
    return {
      sabun: exact('사번'),
      name: exact('성명'),
      org: exact('소속'),
      type: starts('발령유형'),
      start: exact('휴직일'),
      end: exact('종료일'),
      ret: exact('복직예정일'),
      status: starts('처리상태')
    };
  }

  function sheetNames(wb) {
    return wb.SheetNames.slice();
  }

  /**
   * @returns {{rows: Array, warnings: string[], sheet: string, headerRow: number}}
   * rows[i] = {rowNo, sabun, name, org, type, start, end, ret, status}
   *   - rowNo: 엑셀 원본 행 번호(1부터)
   *   - start/end/ret: 'YYYY-MM-DD' 또는 null
   */
  function parseLeaveSheet(XLSX, wb, sheetName) {
    const warnings = [];
    const name = sheetName || (wb.SheetNames.indexOf(DEFAULT_SHEET) !== -1 ? DEFAULT_SHEET : wb.SheetNames[0]);
    const ws = wb.Sheets[name];
    if (!ws) throw new Error("시트 '" + name + "'를 찾을 수 없습니다.");

    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
    const firstRow = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.r : 0;

    const hr = findHeaderRow(aoa);
    if (hr === -1) throw new Error("시트 '" + name + "'에서 '사번'·'성명' 헤더 행을 찾지 못했습니다.");

    const col = mapColumns(aoa[hr]);
    const required = ['sabun', 'name', 'type', 'start', 'status'];
    const labels = { sabun: '사번', name: '성명', type: '발령유형', start: '휴직일', status: '처리상태' };
    const missing = required.filter(function (k) {
      return col[k] === -1;
    });
    if (missing.length) {
      throw new Error('필수 열을 찾지 못했습니다: ' + missing.map(function (k) { return labels[k]; }).join(', '));
    }
    if (col.end === -1) warnings.push("'종료일' 열을 찾지 못해 종료일 정보 없이 판단합니다.");
    if (col.ret === -1) warnings.push("'복직예정일' 열을 찾지 못해 종료일+1일을 복직일로 사용합니다.");

    const rows = [];
    let badDate = 0;
    for (let i = hr + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      const sabun = cleanText(r[col.sabun]);
      const pname = cleanText(r[col.name]);
      if (!sabun && !pname) continue;

      const start = dateUtil.toIso(r[col.start]);
      const end = col.end === -1 ? null : dateUtil.toIso(r[col.end]);
      let ret = col.ret === -1 ? null : dateUtil.toIso(r[col.ret]);
      if (!ret && end) ret = dateUtil.addDays(end, 1);

      const status = cleanText(r[col.status]);
      if (status && !start) badDate++;

      rows.push({
        rowNo: firstRow + i + 1,
        sabun: sabun,
        name: pname,
        org: col.org === -1 ? '' : cleanText(r[col.org]),
        type: cleanText(r[col.type]),
        start: start,
        end: end,
        ret: ret,
        status: status
      });
    }
    if (badDate) warnings.push('처리상태가 입력됐지만 휴직일을 읽지 못한 행이 ' + badDate + '건 있습니다(판단에서 제외).');
    const noSabun = rows.filter(function (x) { return !x.sabun; }).length;
    if (noSabun) warnings.push('사번이 비어 있는 행이 ' + noSabun + '건 있습니다(판단에서 제외).');

    return { rows: rows.filter(function (x) { return x.sabun; }), warnings: warnings, sheet: name, headerRow: firstRow + hr + 1 };
  }

  const api = { sheetNames: sheetNames, parseLeaveSheet: parseLeaveSheet, DEFAULT_SHEET: DEFAULT_SHEET };
  root.RC = root.RC || {};
  root.RC.parseLeave = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
