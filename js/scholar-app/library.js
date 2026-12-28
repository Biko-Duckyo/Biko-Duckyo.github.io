import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml } from './format.js';

// 文献库只读目录：数据源为构建期产物 /data/scholar-library.json
// （唯一主库 literature/index.json 的镜像；网页端不存 PDF 本体）。
export function loadLibrary() {
  return fetch('/data/scholar-library.json', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (d) {
      state.library = d || { directions: {}, folders: {}, items: [] };
      renderReaderCatalog();
    })
    .catch(function () {
      state.library = { directions: {}, folders: {}, items: [] };
      renderReaderCatalog();
    });
}

export function directionCounts() {
  const counts = {};
  const items = (state.library && state.library.items) || [];
  items.forEach(function (it) {
    const dir = (it.folder || '').split('/')[0];
    if (dir) counts[dir] = (counts[dir] || 0) + 1;
  });
  return counts;
}

export function setLibraryFilter(patch) {
  state.libraryFilter = Object.assign({ direction: 'all', folder: 'all', query: '' }, state.libraryFilter, patch);
  renderReaderCatalog();
}

function filteredItems() {
  const lib = state.library || { items: [] };
  const f = state.libraryFilter || { direction: 'all', folder: 'all', query: '' };
  let items = lib.items || [];
  if (f.folder !== 'all') items = items.filter(function (it) { return it.folder === f.folder; });
  else if (f.direction !== 'all') items = items.filter(function (it) { return (it.folder || '').indexOf(f.direction + '/') === 0; });
  const q = (f.query || '').trim().toLowerCase();
  if (q) {
    items = items.filter(function (it) {
      return (it.title || '').toLowerCase().indexOf(q) > -1 ||
        (it.doi || '').toLowerCase().indexOf(q) > -1 ||
        (it.journal || '').toLowerCase().indexOf(q) > -1 ||
        (it.tags || []).join(' ').toLowerCase().indexOf(q) > -1;
    });
  }
  return items;
}

function folderTitle(key) {
  const f = (state.library.folders || {})[key];
  return f ? f.title : key;
}

export function renderReaderCatalog() {
  const wrap = $('#libraryCatalog');
  if (!wrap) return;
  const lib = state.library || { directions: {}, folders: {}, items: [] };
  const f = state.libraryFilter || { direction: 'all', folder: 'all', query: '' };
  const counts = directionCounts();
  const dirs = Object.keys(lib.directions || {});

  // 方向筛选
  let html = '<div class="library-filters" id="libraryDirFilters">';
  html += '<button class="journal-filter' + (f.direction === 'all' && f.folder === 'all' ? ' active' : '') + '" data-dir="all">全部 (' + (lib.items || []).length + ')</button>';
  dirs.forEach(function (d) {
    html += '<button class="journal-filter' + (f.direction === d ? ' active' : '') + '" data-dir="' + escapeHtml(d) + '">' + escapeHtml(lib.directions[d].title || d) + ' (' + (counts[d] || 0) + ')</button>';
  });
  html += '</div>';

  // 叶子筛选（当前方向下）
  const folderKeys = Object.keys(lib.folders || {}).filter(function (k) {
    return f.direction === 'all' ? true : k.indexOf(f.direction + '/') === 0;
  });
  html += '<div class="library-filters library-folder-filters" id="libraryFolderFilters">';
  html += '<button class="journal-filter' + (f.folder === 'all' ? ' active' : '') + '" data-folder="all">全部叶子</button>';
  folderKeys.forEach(function (k) {
    const n = (lib.items || []).filter(function (it) { return it.folder === k; }).length;
    html += '<button class="journal-filter' + (f.folder === k ? ' active' : '') + '" data-folder="' + escapeHtml(k) + '">' + escapeHtml(folderTitle(k)) + ' (' + n + ')</button>';
  });
  html += '</div>';

  wrap.innerHTML = html +
    '<input id="librarySearch" class="library-search" type="search" placeholder="搜索标题 / DOI / 期刊 / 标签" value="' + escapeHtml(f.query || '') + '">' +
    '<div id="libraryList" class="library-list"></div>' +
    '<article id="libraryDetail" class="library-detail" hidden></article>';

  bindCatalog(wrap);
  renderLibraryList();
}

function renderLibraryList() {
  const list = $('#libraryList');
  const detail = $('#libraryDetail');
  if (!list) return;
  const items = filteredItems();
  if (detail) detail.hidden = true;
  list.hidden = false;
  if (!items.length) {
    list.innerHTML = '<div class="library-empty">没有匹配的文献</div>';
    return;
  }
  list.innerHTML = items.map(function (it, i) {
    return '<button class="library-card" data-doi="' + escapeHtml(it.doi) + '" style="animation-delay:' + (i * 0.03) + 's">' +
      '<div class="library-card-title">' + escapeHtml(it.title || it.doi) + '</div>' +
      '<div class="library-card-meta">' + escapeHtml(it.journal || '') + (it.year ? ' · ' + it.year : '') + ' · ' + escapeHtml(folderTitle(it.folder)) + '</div>' +
      ((it.tags || []).length ? '<div class="library-card-tags">' + it.tags.map(function (t) { return '<span>' + escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
      '</button>';
  }).join('');
}

function showDetail(doi) {
  const lib = state.library || { items: [] };
  const it = (lib.items || []).find(function (x) { return x.doi === doi; });
  const list = $('#libraryList');
  const detail = $('#libraryDetail');
  if (!it || !detail) return;
  list.hidden = true;
  detail.hidden = false;
  const dir = (it.folder || '').split('/')[0];
  const dirTitle = (lib.directions || {})[dir] ? lib.directions[dir].title : dir;
  detail.innerHTML =
    '<button class="hs-btn library-back" type="button"><i class="fas fa-arrow-left"></i> 返回目录</button>' +
    '<h2 class="library-detail-title">' + escapeHtml(it.title || it.doi) + '</h2>' +
    '<div class="library-detail-meta">' + escapeHtml(it.journal || '') + (it.year ? ' · ' + it.year : '') + '</div>' +
    '<div class="library-detail-path">' + escapeHtml(dirTitle) + ' / ' + escapeHtml(folderTitle(it.folder)) + '</div>' +
    ((it.tags || []).length ? '<div class="library-card-tags">' + it.tags.map(function (t) { return '<span>' + escapeHtml(t) + '</span>'; }).join('') + '</div>' : '') +
    '<p class="library-detail-doi">DOI <a href="https://doi.org/' + escapeHtml(it.doi) + '" target="_blank" rel="noopener">' + escapeHtml(it.doi) + '</a></p>' +
    '<p class="library-detail-note">网页端为只读目录；PDF 正文与标注请在桌面端打开。</p>';
  detail.querySelector('.library-back').addEventListener('click', function () {
    detail.hidden = true;
    list.hidden = false;
  });
}

function bindCatalog(wrap) {
  wrap.querySelector('#libraryDirFilters').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-dir]');
    if (!btn) return;
    setLibraryFilter({ direction: btn.dataset.dir, folder: 'all' });
  });
  wrap.querySelector('#libraryFolderFilters').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-folder]');
    if (!btn) return;
    setLibraryFilter({ folder: btn.dataset.folder });
  });
  wrap.querySelector('#librarySearch').addEventListener('input', function (e) {
    state.libraryFilter = Object.assign({ direction: 'all', folder: 'all', query: '' }, state.libraryFilter, { query: e.target.value });
    renderLibraryList();
  });
  wrap.querySelector('#libraryList').addEventListener('click', function (e) {
    const card = e.target.closest('.library-card');
    if (!card) return;
    showDetail(card.dataset.doi);
  });
}