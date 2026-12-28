import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml } from './format.js';

const HS_ICONS = {
  journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>'
};

function renderJournalTypeFilters() {
  const container = $('#journalTypeFilters');
  if (!container) return;
  const types = ['全部'];
  state.journal.forEach(function (j) {
    const t = j.type || '其他';
    if (types.indexOf(t) < 0) types.push(t);
  });
  const counts = { '全部': state.journal.length };
  state.journal.forEach(function (j) {
    const t = j.type || '其他';
    counts[t] = (counts[t] || 0) + 1;
  });
  container.innerHTML = types.map(function (t) {
    return '<button class="journal-filter' + (state.journalTypeFilter === t ? ' active' : '') + '" data-type="' + t + '">' + t + (counts[t] ? ' (' + counts[t] + ')' : '') + '</button>';
  }).join('');
}

export function renderJournal() {
  renderJournalTypeFilters();
  const container = $('#journalTimeline');
  if (state.journal.length === 0) {
    container.innerHTML = '<div class="todo-empty"><div class="todo-empty-icon">' + HS_ICONS.journal + '</div><div class="todo-empty-text">还没有日志记录，写下第一条吧</div></div>';
    return;
  }
  let items = state.journal;
  if (state.journalTypeFilter && state.journalTypeFilter !== '全部') {
    items = items.filter(function (j) { return (j.type || '日常') === state.journalTypeFilter; });
  }
  if (items.length === 0) {
    container.innerHTML = '<div class="todo-empty"><div class="todo-empty-text">该类型暂无日志</div></div>';
    return;
  }
  container.innerHTML = items.map(function (j, i) {
    const type = j.type || '日常';
    return '<div class="timeline-item" style="animation-delay:' + (i * 0.08) + 's">' +
      '<div class="timeline-dot"></div>' +
      '<div class="journal-card">' +
      '<div class="journal-card-head">' +
      '<span class="journal-card-date">' + escapeHtml(j.date || j.created || '') + '</span>' +
      '<span class="journal-type-tag ' + type + '">' + escapeHtml(type) + '</span>' +
      '</div>' +
      '<div class="journal-card-text">' + escapeHtml(j.content) + '</div>' +
      '</div></div>';
  }).join('');
}
