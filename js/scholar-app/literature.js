import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml } from './format.js';

// 期刊 / 术语 / 检索式合并为 /data/literature-kit.json 一次 fetch
export function loadLiterature() {
  return fetch('/data/literature-kit.json', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (d) {
      state.lit.journals = d.journals || { items: [] };
      state.lit.glossary = d.glossary || { items: [] };
      state.lit.queries = d.queries || { items: [] };
      renderJournalFilters();
      renderJournals();
      renderGlossary();
      renderQueries();
    })
    .catch(function () {
      state.lit.journals = { items: [] };
      state.lit.glossary = { items: [] };
      state.lit.queries = { items: [] };
      renderJournalFilters();
      renderJournals();
      renderGlossary();
      renderQueries();
    });
}

export function renderJournalFilters() {
  const container = $('#journalFilters');
  if (!state.lit.journals) return;
  const layers = [];
  const seen = {};
  state.lit.journals.items.forEach(function (j) {
    const label = j.layer_label || ('第' + j.layer + '层');
    if (!seen[label]) { seen[label] = true; layers.push({ key: j.layer, label }); }
  });
  let html = '<button class="journal-filter' + (state.journalFilter === 'all' ? ' active' : '') + '" data-filter="all">全部 (' + state.lit.journals.items.length + ')</button>';
  layers.forEach(function (l) {
    const count = state.lit.journals.items.filter(function (j) { return j.layer === l.key; }).length;
    html += '<button class="journal-filter' + (state.journalFilter === l.key ? ' active' : '') + '" data-filter="' + l.key + '">' + escapeHtml(l.label) + ' (' + count + ')</button>';
  });
  container.innerHTML = html;
}

export function renderJournals() {
  const container = $('#journalGrid');
  if (!state.lit.journals) return;
  let items = state.lit.journals.items;
  if (state.journalFilter !== 'all') {
    items = items.filter(function (j) { return j.layer === state.journalFilter; });
  }
  if (items.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted);grid-column:1/-1;text-align:center;padding:32px;">这个分类下还没有期刊</div>';
    return;
  }
  container.innerHTML = items.map(function (j, i) {
    const metrics = j.metrics || {};
    const sjr = metrics.sjr ? metrics.sjr : '—';
    const h = metrics.h_index ? metrics.h_index : '—';
    return '<div class="journal-card" style="animation-delay:' + (i * 0.04) + 's">' +
      '<div class="journal-card-head">' +
      '<div class="journal-name">' + (j.url ? '<a href="' + escapeHtml(j.url) + '" target="_blank" rel="noopener">' + escapeHtml(j.name) + '</a>' : escapeHtml(j.name)) + '</div>' +
      '<span class="journal-layer-tag">' + escapeHtml(j.layer_label || '') + '</span>' +
      '</div>' +
      '<div class="journal-publisher">' + escapeHtml(j.publisher || '') + (j.oa_mode ? ' · ' + escapeHtml(j.oa_mode) : '') + '</div>' +
      '<div class="journal-metrics">' +
      (sjr !== '—' ? '<span>SJR <strong>' + escapeHtml(String(sjr)) + '</strong></span>' : '') +
      (h !== '—' ? '<span>h-index <strong>' + escapeHtml(String(h)) + '</strong></span>' : '') +
      (j.frequency ? '<span>' + escapeHtml(j.frequency) + '</span>' : '') +
      '</div>' +
      (j.scope ? '<div class="journal-scope">' + escapeHtml(j.scope) + '</div>' : '') +
      '</div>';
  }).join('');
}

export function renderGlossary() {
  const container = $('#glossaryList');
  if (!state.lit.glossary) return;
  let items = state.lit.glossary.items;
  const q = state.glossaryQuery.trim().toLowerCase();
  if (q) {
    items = items.filter(function (g) {
      return (g.term || '').toLowerCase().indexOf(q) > -1 ||
        (g.full_name || '').toLowerCase().indexOf(q) > -1 ||
        (g.zh || '').toLowerCase().indexOf(q) > -1 ||
        (g.plain_explanation || '').toLowerCase().indexOf(q) > -1;
    });
  }
  if (items.length === 0) {
    const msg = q ? '没有匹配的术语，换个关键词试试' : '术语表暂无内容';
    container.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:32px;">' + msg + '</div>';
    return;
  }
  container.innerHTML = items.map(function (g, i) {
    return '<div class="glossary-item" style="animation-delay:' + (i * 0.03) + 's">' +
      '<div class="glossary-term">' + escapeHtml(g.term || '') + '</div>' +
      (g.full_name && g.full_name !== '—' ? '<div class="glossary-full">' + escapeHtml(g.full_name) + '</div>' : '') +
      (g.zh && g.zh !== '—' ? '<div class="glossary-zh">' + escapeHtml(g.zh) + '</div>' : '') +
      (g.plain_explanation ? '<div class="glossary-explain">' + escapeHtml(g.plain_explanation) + '</div>' : '') +
      '</div>';
  }).join('');
}

export function renderQueries() {
  const container = $('#queryList');
  if (!state.lit.queries) return;
  const qItems = state.lit.queries.items;
  if (!qItems.length) {
    container.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:32px;">检索式库暂无内容</div>';
    return;
  }
  container.innerHTML = qItems.map(function (q, i) {
    return '<div class="query-item" style="animation-delay:' + (i * 0.05) + 's">' +
      '<div class="query-label">' + escapeHtml(q.label || '') + '</div>' +
      '<div class="query-code">' + escapeHtml(q.query || '') + '</div>' +
      '<div class="query-meta">' +
      (q.returned_count ? '<span class="count">返回 ' + q.returned_count + ' 条</span>' : '') +
      (q.verified_on ? '<span>验证于 ' + escapeHtml(q.verified_on) + '</span>' : '') +
      '<button class="btn-copy" data-query="' + i + '">复制</button>' +
      '</div>' +
      (q.purpose ? '<div class="query-purpose">' + escapeHtml(q.purpose) + '</div>' : '') +
      (q.query_syntax_note ? '<div class="query-purpose" style="color:var(--text-muted);">语法：' + escapeHtml(q.query_syntax_note) + '</div>' : '') +
      '</div>';
  }).join('');
}
