/**
 * render.js — 화면 그리기 (요약 카드, 탭, 표, 상세 이력, 알림)
 * 데이터는 항상 textContent로 넣어 HTML이 해석되지 않게 합니다.
 */
(function (root) {
  'use strict';

  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') el.className = attrs[k];
        else if (k === 'text') el.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function badge(state) {
    const cls = state === '재직' ? 'active' : state === '휴직' ? 'leave' : state === '퇴사' ? 'resign' : 'other';
    return h('span', { class: 'badge ' + cls, text: state });
  }

  function basisText(b) {
    if (!b) return '해당 발령 없음 (재직)';
    return [
      b.type,
      (b.start || '?') + ' ~ ' + (b.end || '?'),
      '복직 ' + (b.ret || '-'),
      b.status,
      '행 ' + b.rowNo
    ].join(' · ');
  }

  function renderNotices(el, notices) {
    clear(el);
    notices.forEach(function (n) {
      el.appendChild(h('div', { class: 'notice ' + n.level, text: n.text }));
    });
  }

  function stat(cls, label, num, sub) {
    return h('div', { class: 'stat ' + cls }, [
      h('div', { class: 'label', text: label }),
      h('div', { class: 'num', text: String(num) }),
      h('div', { class: 'sub', text: sub || '' })
    ]);
  }

  function renderSummary(el, extraEl, s) {
    clear(el);
    el.appendChild(stat(s.mismatch ? 'danger' : 'ok', '불일치', s.mismatch, '명부와 발령상 상태가 다른 인원'));
    el.appendChild(stat('ok', '일치', s.match, '휴복직 이력이 있고 상태가 같은 인원'));
    el.appendChild(stat('', '명부에 없음', s.notInRoster,
      '발령상 재직·휴직 ' + s.notInRosterReview + '명 / 퇴사 ' + (s.notInRoster - s.notInRosterReview) + '명'));
    el.appendChild(stat(s.needCheck ? 'warn' : '', '확인 필요', s.needCheck, '종료일 경과 · 복직발령 미입력'));
    extraEl.textContent = '인원명부 ' + s.rosterCount.toLocaleString('ko-KR') + '명 · 휴복직 엑셀 ' + s.leavePeople +
      '명 · 명부 재직이면서 휴복직 이력 없음 ' + s.rosterNoHistoryActive.toLocaleString('ko-KR') + '명(목록 없이 인원수만 표시)';
  }

  function renderTabs(el, tabs, activeId, onSelect) {
    clear(el);
    tabs.forEach(function (t) {
      const btn = h('button', {
        type: 'button', class: 'tab', role: 'tab', id: 'tab-' + t.id,
        'aria-selected': String(t.id === activeId),
        onclick: function () { onSelect(t.id); }
      }, [t.label, h('span', { class: 'count', text: String(t.count) })]);
      el.appendChild(btn);
    });
  }

  function historyTable(item) {
    const head = h('tr', null, ['행', '발령유형', '휴직일', '종료일', '복직예정일', '처리상태', '판단'].map(function (t) {
      return h('th', { text: t });
    }));
    const body = item.history.map(function (r) {
      const note = r.excluded ? '제외(단축근로)' : r.decisive ? '기준일 상태의 근거' : r.status ? '' : '처리상태 빈칸 · 건너뜀';
      return h('tr', { class: r.decisive ? 'hit' : r.excluded ? 'skip' : '' }, [
        r.rowNo, r.type, r.start || '', r.end || '', r.ret || '', r.status || '(빈칸)', note
      ].map(function (v) { return h('td', { text: String(v) }); }));
    });
    return h('table', { class: 'history' }, [h('thead', null, [head]), h('tbody', null, body)]);
  }

  function renderTable(wrap, items, opts) {
    clear(wrap);
    if (!items.length) {
      wrap.appendChild(h('div', { class: 'empty', text: opts.emptyText || '표시할 인원이 없습니다.' }));
      return;
    }
    const cols = ['사번', '성명', opts.orgLabel || '코스트센터', '명부', '발령상', '구분', '근거 발령', '비고'];
    const thead = h('thead', null, [h('tr', null, cols.map(function (c) { return h('th', { text: c }); }))]);
    const tbody = h('tbody');

    items.forEach(function (it) {
      const orgText = opts.orgLabel === '소속' ? (it.org || '') : (it.costCenter || '');
      const kind = [];
      if (it.reason) kind.push(h('span', { class: 'tag ' + (it.review ? 'warn' : 'danger'), text: it.reason }));
      else kind.push(h('span', { class: 'tag info', text: '일치' }));
      it.flags.forEach(function (f) { kind.push(h('span', { class: 'tag warn', text: f })); });

      const detailRow = h('tr', { class: 'detail', hidden: true }, [
        h('td', { colspan: String(cols.length) }, [
          h('div', { class: 'detail-title', text: it.name + ' (' + it.sabun + ') 발령 이력' }),
          it.history.length ? historyTable(it) : h('div', { class: 'muted', text: '휴복직 엑셀에 행이 없습니다.' })
        ])
      ]);

      const main = h('tr', {
        class: 'row-main', tabindex: '0', title: '클릭하면 발령 이력을 보여줍니다',
        onclick: function () { detailRow.hidden = !detailRow.hidden; },
        onkeydown: function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detailRow.hidden = !detailRow.hidden; }
        }
      }, [
        h('td', { class: 'mono nowrap', text: it.sabun }),
        h('td', { class: 'nowrap', text: it.name }),
        h('td', { text: orgText }),
        h('td', null, [badge(it.rosterState === '(명부에 없음)' ? '없음' : it.rosterState)]),
        h('td', null, [badge(it.expected)]),
        h('td', { class: 'kind' }, kind),
        h('td', { class: 'basis', text: basisText(it.basis) }),
        h('td', { class: 'basis', text: it.remark })
      ]);
      tbody.appendChild(main);
      tbody.appendChild(detailRow);
    });

    wrap.appendChild(h('table', null, [thead, tbody]));
  }

  function fillReasonFilter(select, items, current) {
    clear(select);
    const reasons = [];
    items.forEach(function (i) { if (i.reason && reasons.indexOf(i.reason) === -1) reasons.push(i.reason); });
    select.appendChild(h('option', { value: '', text: '전체 유형' }));
    reasons.forEach(function (r) {
      const count = items.filter(function (i) { return i.reason === r; }).length;
      select.appendChild(h('option', { value: r, text: r + ' (' + count + ')' }));
    });
    select.value = reasons.indexOf(current) === -1 ? '' : current;
  }

  const api = { renderNotices: renderNotices, renderSummary: renderSummary, renderTabs: renderTabs, renderTable: renderTable, fillReasonFilter: fillReasonFilter, h: h, clear: clear };
  root.RC = root.RC || {};
  root.RC.render = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
