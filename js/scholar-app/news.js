import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml } from './format.js';

const NEWS_TABS = [
  { key: 'all', name: '全部' },
  { key: 'nmr', name: '医学影像' },
  { key: 'materials', name: '材料前沿' },
  { key: 'design', name: '设计方法' }
];

// 视图切换图标：列表（卡片态）/ 网格（紧凑态）
const NEWS_VIEW_ICONS = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>'
};

// 资讯为静态产物 /data/daily-report.json，不再请求不存在的 /api/news
export function loadNews() {
  return fetch('/data/daily-report.json', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (data) {
      state.news = data;
      renderNews();
    })
    .catch(function () {
      // 产物未生成也不报错，留体系化空态
      state.news = { groups: {} };
      renderNews();
    });
}

export function renderNews() {
  const tabsContainer = $('#newsTabs');
  const listContainer = $('#newsList');
  const groups = (state.news && state.news.groups) || {};
  const groupKeys = Object.keys(groups);

  if (state.activeNewsTab !== 'all' && groupKeys.indexOf(state.activeNewsTab) < 0) {
    state.activeNewsTab = 'all';
  }
  tabsContainer.innerHTML = NEWS_TABS.filter(function (t) {
    return t.key === 'all' || groupKeys.indexOf(t.key) >= 0;
  }).map(function (t) {
    return '<button class="news-tab' + (state.activeNewsTab === t.key ? ' active' : '') +
      '" data-tab="' + t.key + '">' + escapeHtml(t.name) + '</button>';
  }).join('');

  let items = [];
  if (state.activeNewsTab === 'all') {
    NEWS_TABS.forEach(function (t) {
      if (t.key === 'all') return;
      (groups[t.key] || []).forEach(function (it) { items.push(it); });
    });
  } else {
    items = groups[state.activeNewsTab] || [];
  }

  // 更新视图切换按钮
  const viewToggle = $('#newsViewToggle');
  const compact = state.newsView === 'compact';
  if (viewToggle) {
    viewToggle.innerHTML = compact ? NEWS_VIEW_ICONS.grid : NEWS_VIEW_ICONS.list;
    viewToggle.title = compact ? '切换卡片视图' : '切换紧凑视图';
    viewToggle.setAttribute('aria-pressed', compact ? 'true' : 'false');
  }

  if (!items.length) {
    listContainer.classList.remove('is-compact');
    listContainer.innerHTML =
      '<div class="news-empty"><i class="fas fa-inbox"></i>' +
      '<div class="news-empty-title">暂无资讯归档</div>' +
      '<span>日报生成后会出现在这里</span></div>';
    return;
  }

  listContainer.classList.toggle('is-compact', compact);
  listContainer.innerHTML = items.map(function (item, i) {
    const title = item.title || '无标题';
    const link = item.link || '#';
    const date = item.date ? String(item.date).slice(0, 10) : '';
    const meta = '<div class="news-meta"><span>' + escapeHtml(item.source || '') + '</span>' +
      (date ? '<span>' + escapeHtml(date) + '</span>' : '') + '</div>';
    const delay = ' style="animation-delay:' + (i * 0.04) + 's"';
    if (compact) {
      return '<a class="news-item news-item-compact" href="' + escapeHtml(link) + '" target="_blank" rel="noopener"' + delay + '>' +
        '<div class="news-title">' + escapeHtml(title) + '</div>' + meta + '</a>';
    }
    let summary = item.summary || '';
    if (summary.length > 200) summary = summary.slice(0, 200) + '…';
    return '<a class="news-item" href="' + escapeHtml(link) + '" target="_blank" rel="noopener"' + delay + '>' +
      '<div class="news-title">' + escapeHtml(title) + '</div>' + meta +
      (summary ? '<div class="news-summary">' + escapeHtml(summary) + '</div>' : '') + '</a>';
  }).join('');
}
