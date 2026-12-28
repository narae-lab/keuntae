/**
 * dateUtil.js — 날짜 변환/비교 유틸
 * 모든 날짜는 'YYYY-MM-DD' 문자열(ISO)로 통일합니다. 문자열 비교만으로 선후를 판단할 수 있습니다.
 */
(function (root) {
  'use strict';

  function pad(n) {
    return String(n).padStart(2, '0');
  }

  function isoFromParts(y, m, d) {
    if (!(y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return y + '-' + pad(m) + '-' + pad(d);
  }

  /** 엑셀 일련번호 / Date / 'YYYY.MM.DD' 계열 문자열 → 'YYYY-MM-DD' (해석 불가면 null) */
  function toIso(value) {
    if (value === null || value === undefined || value === '') return null;

    if (value instanceof Date) {
      if (isNaN(value.getTime())) return null;
      return isoFromParts(value.getFullYear(), value.getMonth() + 1, value.getDate());
    }

    if (typeof value === 'number') {
      if (!isFinite(value) || value < 61) return null;
      const d = new Date(Math.round((value - 25569) * 86400000));
      return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }

    const s = String(value).trim();
    const m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})/);
    if (m) return isoFromParts(Number(m[1]), Number(m[2]), Number(m[3]));
    return null;
  }

  function addDays(iso, n) {
    const p = iso.split('-').map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return isoFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  /** 화면 표시용: 'YYYY-MM-DD' 그대로, 없으면 빈 문자열 */
  function show(iso) {
    return iso || '';
  }

  const api = { toIso: toIso, addDays: addDays, show: show };
  root.RC = root.RC || {};
  root.RC.dateUtil = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
