import { state, PANEL_TITLES } from './state.js';
import { $, $$ } from './dom.js';
import { escapeHtml } from './format.js';
import { switchPanel } from './nav.js';
import { toggleTheme } from './theme.js';

const CM_ICONS = {
  theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>'
};

let cmdkItems = [];
let cmdkIndex = 0;
let cmdkFiltered = [];

function buildCmdkItems() {
  const items = [];
  $$('.nav-item').forEach(function (btn) {
    const svg = btn.querySelector('svg');
    const key = btn.dataset.panel;
    items.push({
      group: '前往面板',
      label: PANEL_TITLES[key] || (btn.textContent || '').trim(),
      keys: key,
      icon: svg ? svg.outerHTML : '',
      run: function () { switchPanel(key); }
    });
  });
  items.push({
    group: '动作',
    label: state.theme === 'dark' ? '切换到明亮模式' : '切换到暗夜模式',
    keys: 'theme dark light 主题 明暗',
    icon: CM_ICONS.theme,
    sub: '隐藏玩法：点主题按钮有惊喜',
    run: function () { toggleTheme(); }
  });
  return items;
}

// 全局内容搜索：跨真实数据源检索（待办 / 资讯 / 研究日志）
function buildCmdkContentItems(q) {
  const needle = (q || '').trim().toLowerCase();
  if (!needle) return [];
  const items = [];
  state.todos.filter(function (t) { return !t.done && (t.text || '').toLowerCase().indexOf(needle) >= 0; })
    .slice(0, 4).forEach(function (t) {
      items.push({
        group: '待办事项', label: t.text, keys: t.text,
        icon: CM_ICONS.check || '', sub: '迹寻处理',
        run: function () { location.href = '/calendar/'; }
      });
    });
  // 资讯：聚合 daily-report 分组，命中后打开原文链接
  const groups = (state.news && state.news.groups) || {};
  Object.keys(groups).forEach(function (gk) {
    groups[gk].filter(function (n) {
      return (n.title + ' ' + (n.summary || '') + ' ' + (n.source || '')).toLowerCase().indexOf(needle) >= 0;
    }).slice(0, 5).forEach(function (n) {
      items.push({
        group: '资讯', label: n.title, keys: [n.title, n.summary, n.source].join(' '),
        icon: CM_ICONS.folder || '', sub: n.source || '',
        run: function () { window.open(n.link, '_blank', 'noopener'); }
      });
    });
  });
  state.journal.filter(function (j) { return (j.content || '').toLowerCase().indexOf(needle) >= 0; })
    .slice(0, 4).forEach(function (j) {
      items.push({
        group: '研究日志', label: String(j.content || '').slice(0, 52), keys: j.content || '',
        icon: CM_ICONS.edit || '', sub: j.date || j.created || '',
        run: function () { switchPanel('journal'); }
      });
    });
  return items;
}

function renderCmdk(query) {
  const list = $('#cmdkList');
  if (!list) return;
  const q = (query || '').trim().toLowerCase();
  const pool = cmdkItems.concat(buildCmdkContentItems(q));
  cmdkFiltered = pool.filter(function (it) {
    if (!q) return true;
    return (it.label + ' ' + it.keys).toLowerCase().indexOf(q) >= 0;
  });
  if (cmdkIndex >= cmdkFiltered.length) cmdkIndex = cmdkFiltered.length - 1;
  if (cmdkIndex < 0) cmdkIndex = 0;

  if (!cmdkFiltered.length) {
    list.innerHTML = '<div class="cmdk-empty">没有匹配的项</div>';
    return;
  }
  const html = [];
  let lastGroup = '';
  cmdkFiltered.forEach(function (it, i) {
    if (it.group !== lastGroup) {
      html.push('<div class="cmdk-group-label">' + escapeHtml(it.group) + '</div>');
      lastGroup = it.group;
    }
    html.push(
      '<button class="cmdk-item' + (i === cmdkIndex ? ' active' : '') + '" data-i="' + i + '">' +
        it.icon +
        '<span>' + escapeHtml(it.label) + '</span>' +
        (it.sub ? '<span class="cmdk-item-sub">' + escapeHtml(it.sub) + '</span>' : '') +
      '</button>'
    );
  });
  list.innerHTML = html.join('');
}

function moveCmdk(delta) {
  if (!cmdkFiltered.length) return;
  cmdkIndex = (cmdkIndex + delta + cmdkFiltered.length) % cmdkFiltered.length;
  const items = $$('.cmdk-item');
  items.forEach(function (el, i) { el.classList.toggle('active', i === cmdkIndex); });
  if (items[cmdkIndex] && items[cmdkIndex].scrollIntoView) {
    items[cmdkIndex].scrollIntoView({ block: 'nearest' });
  }
}

function openCmdk() {
  const ov = $('#cmdkOverlay');
  if (!ov) return;
  cmdkItems = buildCmdkItems();
  cmdkIndex = 0;
  $('#cmdkInput').value = '';
  renderCmdk('');
  ov.classList.add('open');
  document.body.classList.add('cmdk-open');
  setTimeout(function () { $('#cmdkInput').focus(); }, 30);
}

function closeCmdk() {
  const ov = $('#cmdkOverlay');
  if (!ov) return;
  ov.classList.remove('open');
  document.body.classList.remove('cmdk-open');
}

function runCmdk() {
  const it = cmdkFiltered[cmdkIndex];
  if (!it) return;
  closeCmdk();
  setTimeout(function () { it.run(); }, 40);
}

export function initCmdk() {
  const ov = $('#cmdkOverlay');
  if (!ov) return;

  const opener = $('#cmdkOpen');
  if (opener) opener.addEventListener('click', openCmdk);
  ov.addEventListener('click', function (e) { if (e.target === ov) closeCmdk(); });

  $('#cmdkInput').addEventListener('input', function (e) {
    cmdkIndex = 0;
    renderCmdk(e.target.value);
  });
  $('#cmdkList').addEventListener('click', function (e) {
    const btn = e.target.closest('.cmdk-item');
    if (!btn) return;
    cmdkIndex = parseInt(btn.dataset.i, 10) || 0;
    runCmdk();
  });

  document.addEventListener('keydown', function (e) {
    const open = ov.classList.contains('open');
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      if (open) closeCmdk(); else openCmdk();
      return;
    }
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); closeCmdk(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveCmdk(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveCmdk(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); runCmdk(); }
  });
}
