/**
 * exportCsv.js — 현재 화면의 목록을 CSV(UTF-8 BOM, 엑셀에서 한글 정상 표시)로 내려받기
 */
(function (root) {
  'use strict';

  const COLUMNS = [
    '구분', '사번', '성명', '코스트센터', '소속', '명부 재직상태', '발령상 예상 상태', '확인 필요',
    '근거 발령유형', '근거 휴직일', '근거 종료일', '근거 복직예정일', '근거 처리상태', '근거 원본 행', '비고'
  ];

  function escapeCell(v) {
    const s = v === null || v === undefined ? '' : String(v);
    // 엑셀에서 수식으로 해석되지 않도록 선행 문자 방어
    const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
    return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }

  function toRow(item, label) {
    const b = item.basis || {};
    return [
      item.reason || label || '',
      item.sabun, item.name, item.costCenter, item.org,
      item.rosterState, item.expected, item.flags.join(' / '),
      b.type || '', b.start || '', b.end || '', b.ret || '', b.status || '', b.rowNo || '',
      item.remark
    ];
  }

  function buildCsv(items, label) {
    const lines = [COLUMNS.map(escapeCell).join(',')];
    items.forEach(function (it) {
      lines.push(toRow(it, label).map(escapeCell).join(','));
    });
    return '﻿' + lines.join('\r\n');
  }

  function download(fileName, csvText) {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  const api = { buildCsv: buildCsv, download: download, COLUMNS: COLUMNS };
  root.RC = root.RC || {};
  root.RC.exportCsv = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
