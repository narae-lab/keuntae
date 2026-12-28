/**
 * app.js — 화면 이벤트 연결 (파일 선택 → 실행 → 결과 표시 → 필터/내보내기)
 * 계산은 각 모듈이 담당하고, 이 파일은 연결만 합니다.
 */
(function () {
  'use strict';

  const RC = window.RC;
  const $ = function (id) { return document.getElementById(id); };

  const state = {
    leaveWb: null,
    leaveName: '',
    rosterBuf: null,
    rosterName: '',
    cmp: null,
    baseDate: '',
    tab: 'mismatch'
  };

  const TAB_DEFS = [
    { id: 'mismatch', label: '불일치', key: 'mismatch', orgLabel: '코스트센터', empty: '불일치 인원이 없습니다. 명부와 발령상 상태가 모두 같습니다.' },
    { id: 'notInRoster', label: '명부에 없음', key: 'notInRoster', orgLabel: '소속', empty: '인원명부에 없는 인원이 없습니다.' },
    { id: 'match', label: '일치', key: 'match', orgLabel: '코스트센터', empty: '일치 인원이 없습니다.' },
    { id: 'needCheck', label: '확인 필요', key: 'needCheck', orgLabel: '코스트센터', empty: '확인이 필요한 인원이 없습니다.' }
  ];

  function readBuffer(file) {
    return new Promise(function (resolve, reject) {
      const fr = new FileReader();
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('파일을 읽지 못했습니다: ' + file.name)); };
      fr.readAsArrayBuffer(file);
    });
  }

  function notice(level, text) {
    return { level: level, text: text };
  }

  function updateRunButton() {
    const ready = !!(state.leaveWb && state.rosterBuf && $('base-date').value);
    $('run-btn').disabled = !ready;
    $('run-note').textContent = ready ? '' : '두 파일과 기준일을 모두 선택하면 실행할 수 있습니다.';
  }

  function markLoaded(dropId, hintId, text) {
    $(dropId).classList.add('is-loaded');
    $(hintId).textContent = text;
  }

  async function onLeaveFile(file) {
    if (!file) return;
    try {
      const buf = await readBuffer(file);
      state.leaveWb = XLSX.read(buf, { type: 'array' });
      const sel = $('sheet-select');
      RC.render.clear(sel);
      state.leaveWb.SheetNames.forEach(function (n) { sel.appendChild(RC.render.h('option', { value: n, text: n })); });
      sel.value = state.leaveWb.SheetNames.indexOf(RC.parseLeave.DEFAULT_SHEET) !== -1 ? RC.parseLeave.DEFAULT_SHEET : state.leaveWb.SheetNames[0];
      $('sheet-row').hidden = false;
      state.leaveName = file.name;
      markLoaded('leave-drop', 'leave-hint', '✓ 불러옴 · 시트 ' + state.leaveWb.SheetNames.length + '개');
      RC.render.renderNotices($('notices'), []);
    } catch (e) {
      state.leaveWb = null;
      RC.render.renderNotices($('notices'), [notice('error', '휴복직 엑셀을 열지 못했습니다: ' + e.message)]);
    }
    updateRunButton();
  }

  async function onRosterFile(file) {
    if (!file) return;
    try {
      state.rosterBuf = await readBuffer(file);
      state.rosterName = file.name;
      markLoaded('roster-drop', 'roster-hint', '✓ 불러옴');
      RC.render.renderNotices($('notices'), []);
    } catch (e) {
      state.rosterBuf = null;
      RC.render.renderNotices($('notices'), [notice('error', e.message)]);
    }
    updateRunButton();
  }

  function run() {
    const notices = [];
    try {
      const baseDate = $('base-date').value;
      if (!baseDate) throw new Error('기준일을 선택해 주세요.');

      const leave = RC.parseLeave.parseLeaveSheet(XLSX, state.leaveWb, $('sheet-select').value);
      const rosterRes = RC.parseRoster.parseRosterFile(state.rosterName, state.rosterBuf, XLSX);

      leave.warnings.forEach(function (w) { notices.push(notice('warn', w)); });
      rosterRes.warnings.forEach(function (w) { notices.push(notice('warn', w)); });
      const unknownStates = Object.keys(rosterRes.stateCounts).filter(function (s) { return ['재직', '휴직', '퇴사'].indexOf(s) === -1; });
      if (unknownStates.length) {
        notices.push(notice('warn', '인원명부에 재직·휴직·퇴사 외의 상태값이 있습니다: ' + unknownStates.join(', ') + ' (그대로 비교하며 불일치로 표시될 수 있습니다)'));
      }

      const evaluated = RC.statusLogic.evaluateAll(leave.rows, baseDate);
      state.cmp = RC.compare.compare(evaluated, rosterRes.roster);
      state.baseDate = baseDate;
      state.tab = 'mismatch';

      $('results').hidden = false;
      $('result-meta').textContent = '기준일 ' + baseDate + ' · 휴복직 시트 \'' + leave.sheet + '\' (' + leave.rows.length +
        '행) · 인원명부 ' + rosterRes.roster.size.toLocaleString('ko-KR') + '명';
      RC.render.renderSummary($('summary'), ensureExtra(), state.cmp.summary);
      $('reason-filter').value = '';
      $('search').value = '';
      refresh();
    } catch (e) {
      $('results').hidden = true;
      notices.unshift(notice('error', e.message));
    }
    RC.render.renderNotices($('notices'), notices);
  }

  function ensureExtra() {
    let el = $('extra');
    if (!el) {
      el = RC.render.h('p', { class: 'extra', id: 'extra' });
      $('summary').insertAdjacentElement('afterend', el);
    }
    return el;
  }

  function currentDef() {
    return TAB_DEFS.filter(function (t) { return t.id === state.tab; })[0];
  }

  function filteredItems() {
    const def = currentDef();
    let items = state.cmp[def.key];
    const reason = $('reason-filter').value;
    if (reason) items = items.filter(function (i) { return i.reason === reason; });
    const q = $('search').value.trim().toLowerCase();
    if (q) {
      items = items.filter(function (i) {
        return [i.sabun, i.name, i.costCenter, i.org].join(' ').toLowerCase().indexOf(q) !== -1;
      });
    }
    return items;
  }

  function refresh() {
    if (!state.cmp) return;
    const def = currentDef();
    const tabs = TAB_DEFS.map(function (t) { return { id: t.id, label: t.label, count: state.cmp[t.key].length }; });
    RC.render.renderTabs($('tabs'), tabs, state.tab, function (id) {
      state.tab = id;
      $('reason-filter').value = '';
      refresh();
    });

    const rf = $('reason-filter');
    const hasReasons = state.tab === 'mismatch' || state.tab === 'notInRoster';
    rf.hidden = !hasReasons;
    if (hasReasons) RC.render.fillReasonFilter(rf, state.cmp[def.key], rf.value);

    RC.render.renderTable($('table-wrap'), filteredItems(), { orgLabel: def.orgLabel, emptyText: def.empty });
  }

  function exportCsv() {
    if (!state.cmp) return;
    const def = currentDef();
    const items = filteredItems();
    const csv = RC.exportCsv.buildCsv(items, def.label);
    RC.exportCsv.download('roster-check_' + def.id + '_' + state.baseDate + '.csv', csv);
  }

  function bindDrop(dropId, inputId) {
    const drop = $(dropId);
    const input = $(inputId);
    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('is-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('is-over'); });
    });
    drop.addEventListener('drop', function (e) {
      if (!e.dataTransfer || !e.dataTransfer.files.length) return;
      input.files = e.dataTransfer.files;
      input.dispatchEvent(new Event('change'));
    });
  }

  $('leave-file').addEventListener('change', function (e) { onLeaveFile(e.target.files[0]); });
  $('roster-file').addEventListener('change', function (e) { onRosterFile(e.target.files[0]); });
  $('base-date').addEventListener('input', updateRunButton);
  $('run-btn').addEventListener('click', run);
  $('search').addEventListener('input', refresh);
  $('reason-filter').addEventListener('change', refresh);
  $('csv-btn').addEventListener('click', exportCsv);
  bindDrop('leave-drop', 'leave-file');
  bindDrop('roster-drop', 'roster-file');
  updateRunButton();
})();
