import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml } from './format.js';
import { switchPanel } from './nav.js';
import { directionCounts, setLibraryFilter } from './library.js';

// 文献分类为静态产物 /data/scholar-topics.json（研究方向口径，与博客分类无关）。
// 只读门户不调用本地 /api/open；卡片点击跳转到文献阅读，不再外链博客分类页。
export function loadSections() {
  return fetch('/data/scholar-topics.json', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('scholar-topics ' + r.status);
      return r.json();
    })
    .then(function (data) {
      state.sections = data || {};
      renderSections();
    })
    .catch(function () {
      state.sections = {};
      renderSections();
    });
}

export function renderSections() {
  const container = $('#sectionsGrid');
  const topics = state.sections || {};
  const keys = Object.keys(topics);

  if (!keys.length) {
    container.innerHTML =
      '<div class="sections-empty"><i class="fas fa-layer-group"></i>' +
      '<div class="sections-empty-title">暂无文献分类</div>' +
      '<span>同步文献后将按研究方向归档</span></div>';
    return;
  }

  const counts = directionCounts();
  container.innerHTML = keys.map(function (key, i) {
    const t = topics[key] || {};
    const icon = t.icon ? '<i class="fas ' + escapeHtml(t.icon) + '"></i>' : '';
    const n = counts[key] || 0;
    return '<a class="section-card" href="#reader" data-topic="' + escapeHtml(key) + '" style="animation-delay:' + (i * 0.06) + 's">' +
      '<div class="section-icon">' + icon + '</div>' +
      '<div class="section-name">' + escapeHtml(t.title || key) + '<span class="section-count">' + n + '</span></div>' +
      (t.description ? '<div class="section-desc">' + escapeHtml(t.description) + '</div>' : '') +
      '</a>';
  }).join('');
}

// 卡片为内部导航：进入文献阅读 hub，避免跳出去到博客分类页。
const grid = $('#sectionsGrid');
if (grid) {
  grid.addEventListener('click', function (event) {
    const card = event.target.closest('.section-card');
    if (!card) return;
    event.preventDefault();
    setLibraryFilter({ direction: card.dataset.topic, folder: 'all' });
    switchPanel('reader');
  });
}