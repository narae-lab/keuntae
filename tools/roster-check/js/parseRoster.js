/**
 * parseRoster.js — 인원명부 읽기
 * txt/csv/tsv(구분자 자동 감지) 또는 엑셀(첫 시트)을 지원합니다.
 * 필수 열: 사원번호(또는 사번), 재직상태코드명(또는 재직상태)
 */
(function (root) {
  'use strict';

  function cleanText(v) {
    return v === null || v === undefined ? '' : String(v).trim();
  }
  function norm(v) {
    return cleanText(v).replace(/\s+/g, '');
  }

  /** 재직상태 문자열을 '재직' | '휴직' | '퇴사' | 원문 으로 정규화 */
  function normalizeState(s) {
    const t = cleanText(s);
    if (t === '재직') return '재직';
    if (t === '휴직') return '휴직';
    if (t === '퇴직' || t === '퇴사') return '퇴사';
    return t;
  }

  /** ArrayBuffer → 문자열. UTF-8로 먼저 읽고 깨지면 EUC-KR로 재시도 */
  function decodeText(buffer) {
    let text = new TextDecoder('utf-8').decode(buffer);
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    if (text.indexOf('�') !== -1) {
      try {
        text = new TextDecoder('euc-kr').decode(buffer);
      } catch (e) {
        /* 디코더가 없으면 UTF-8 결과 유지 */
      }
    }
    return text;
  }

  function splitLine(line, delim) {
    if (delim === '\t') return line.split('\t');
    const out = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }

  function textToTable(text) {
    const lines = text.split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return [];
    const delim = lines[0].indexOf('\t') !== -1 ? '\t' : ',';
    return lines.map(function (l) { return splitLine(l, delim); });
  }

  /** 첫 20행 안에서 '사원번호'(또는 '사번') 열이 있는 행을 헤더로 판단(제목 행이 위에 있어도 동작) */
  function findHeaderIndex(table) {
    const limit = Math.min(table.length, 20);
    for (let r = 0; r < limit; r++) {
      const cells = table[r].map(norm);
      if (cells.indexOf('사원번호') !== -1 || cells.indexOf('사번') !== -1) return r;
    }
    return -1;
  }

  function tableToRoster(allRows) {
    if (!allRows.length) throw new Error('인원명부 파일이 비어 있습니다.');
    const hr = findHeaderIndex(allRows);
    if (hr === -1) throw new Error("인원명부에서 '사원번호' 열을 찾지 못했습니다.");
    const table = allRows.slice(hr);
    const header = table[0].map(norm);
    const iSabun = Math.max(header.indexOf('사원번호'), header.indexOf('사번'));
    const iName = header.indexOf('성명');
    const iCc = header.indexOf('코스트센터');
    let iState = header.indexOf('재직상태코드명');
    if (iState === -1) iState = header.indexOf('재직상태');
    if (iSabun < 0) throw new Error("인원명부에서 '사원번호' 열을 찾지 못했습니다.");
    if (iState === -1) throw new Error("인원명부에서 '재직상태코드명' 열을 찾지 못했습니다.");

    const map = new Map();
    const warnings = [];
    let dup = 0;
    for (let i = 1; i < table.length; i++) {
      const r = table[i];
      const sabun = cleanText(r[iSabun]);
      if (!sabun) continue;
      if (map.has(sabun)) dup++;
      map.set(sabun, {
        sabun: sabun,
        name: iName === -1 ? '' : cleanText(r[iName]),
        costCenter: iCc === -1 ? '' : cleanText(r[iCc]),
        state: normalizeState(r[iState]),
        rawState: cleanText(r[iState])
      });
    }
    if (dup) warnings.push('인원명부에 사번이 중복된 행이 ' + dup + '건 있어 마지막 행을 사용했습니다.');
    const states = {};
    map.forEach(function (v) { states[v.state] = (states[v.state] || 0) + 1; });
    return { roster: map, warnings: warnings, stateCounts: states };
  }

  /** 파일 이름과 ArrayBuffer로 읽기. XLSX는 엑셀 명부일 때만 필요 */
  function parseRosterFile(fileName, buffer, XLSX) {
    const lower = fileName.toLowerCase();
    let table;
    if (/\.xlsx?$/.test(lower)) {
      if (!XLSX) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.');
      const wb = XLSX.read(buffer, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      table = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
    } else {
      table = textToTable(decodeText(buffer));
    }
    return tableToRoster(table);
  }

  const api = { parseRosterFile: parseRosterFile, normalizeState: normalizeState, textToTable: textToTable, tableToRoster: tableToRoster };
  root.RC = root.RC || {};
  root.RC.parseRoster = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
