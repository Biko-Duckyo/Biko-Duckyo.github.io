import { state } from './state.js';
import { $, $$ } from './dom.js';
import { formatDate } from './format.js';
import { toast } from './request.js';
import { initTheme, toggleTheme } from './theme.js';
import {
  switchPanel, ensureNavInk, positionNavInk, initTopbarStuck,
  applyHash, staggerCards, rememberScroll
} from './nav.js';
import { paintWxIcons } from './weather.js';
import { initCmdk } from './cmdk.js';
import { loadTodos, loadJournal } from './dashboard.js';
import { loadNews, renderNews } from './news.js';
import { loadSections, renderSections } from './sections.js';
import { loadLibrary } from './library.js';
import { loadPhd, renderOverview } from './phd.js';
import { renderJournal } from './journal.js';
import {
  loadLiterature, renderJournalFilters, renderJournals,
  renderGlossary, renderQueries
} from './literature.js';

function loadAll() {
  // worklog 聚合 + 资讯/文件夹/学制/文献静态产物并行加载
  return Promise.all([
    loadTodos().catch(function () { return { todos: [], journal: [] }; }),
    loadJournal().catch(function () { return []; }),
    loadNews().catch(function () { return null; }),
    loadSections().catch(function () { return null; }),
    loadLibrary().catch(function () { return null; }),
    loadPhd().catch(function () { return null; }),
    loadLiterature().catch(function () { return null; })
  ]).then(function () {
    // 全部数据就绪后再统一渲染一次概览，避免并行时序导致统计为 0
    renderOverview();
    // 文献分类计数依赖文献库，数据就绪后重渲染一次
    renderSections();
  });
}

function bindEvents() {
  // 导航
  $$('.nav-item[data-panel]').forEach(function (btn) {
    btn.addEventListener('click', function () { switchPanel(btn.dataset.panel); });
  });

  // 概览里的"查看全部"；"todos" 跳迹寻页
  $$('.btn-goto').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      if (btn.dataset.goto === 'todos') { e.preventDefault(); location.href = '/calendar/'; return; }
      switchPanel(btn.dataset.goto);
    });
  });

  // 今日工作台：事件委托跳转面板
  const todayBoardEl = $('#todayBoard');
  if (todayBoardEl) {
    todayBoardEl.addEventListener('click', function (e) {
      const el = e.target.closest('[data-goto]');
      if (!el) return;
      if (el.dataset.goto === 'todos') { location.href = '/calendar/'; return; }
      switchPanel(el.dataset.goto);
    });
  }

  // 主题切换
  const themeToggleBtn = $('#themeToggle');
  if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);

  // 日志类型筛选
  $('#journalTypeFilters').addEventListener('click', function (e) {
    const filter = e.target.closest('.journal-filter');
    if (!filter) return;
    state.journalTypeFilter = filter.dataset.type;
    renderJournal();
  });

  // 资讯 tab
  $('#newsTabs').addEventListener('click', function (e) {
    const tab = e.target.closest('.news-tab');
    if (!tab) return;
    state.activeNewsTab = tab.dataset.tab;
    renderNews();
  });

  // 卡片 / 紧凑视图切换：仅前端重渲染，偏好持久化
  $('#newsViewToggle').addEventListener('click', function () {
    state.newsView = state.newsView === 'compact' ? 'card' : 'compact';
    try { localStorage.setItem('scholar-news-view', state.newsView); } catch (e) {}
    renderNews();
  });

  // 文献工具子标签页
  $('#litTabs').addEventListener('click', function (e) {
    const tab = e.target.closest('.lit-tab');
    if (!tab) return;
    state.activeLitTab = tab.dataset.lit;
    $$('.lit-tab').forEach(function (t) { t.classList.toggle('active', t === tab); });
    $$('.lit-subpanel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'lit-' + state.activeLitTab);
    });
    staggerCards('literature');
  });

  // 期刊筛选
  $('#journalFilters').addEventListener('click', function (e) {
    const btn = e.target.closest('.journal-filter');
    if (!btn) return;
    state.journalFilter = btn.dataset.filter;
    renderJournalFilters();
    renderJournals();
  });

  // 术语搜索
  $('#glossarySearch').addEventListener('input', function (e) {
    state.glossaryQuery = e.target.value;
    renderGlossary();
  });

  // 检索式复制
  $('#queryList').addEventListener('click', function (e) {
    const btn = e.target.closest('.btn-copy');
    if (!btn) return;
    const idx = parseInt(btn.dataset.query);
    const q = state.lit.queries.items[idx];
    if (q && q.query) {
      navigator.clipboard.writeText(q.query).then(function () {
        toast('检索式已复制');
      }).catch(function () {
        // 降级：用 textarea
        const ta = document.createElement('textarea');
        ta.value = q.query;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        toast('检索式已复制');
      });
    }
  });
}

function initV3() {
  paintWxIcons();
  ensureNavInk();
  positionNavInk(false);
  initTopbarStuck();
  initCmdk();
  window.addEventListener('beforeunload', rememberScroll);
  window.addEventListener('hashchange', applyHash);
}

// 文献阅读面板初始化（只读 + 桌面端引导）
function initReader() {
  function goDesktop() {
    const doi = $('#panel-reader').dataset.paperDoi || '';
    window.location.href = window.SCHOLAR_CONTRACT.desktopLink(doi);
  }
  // 三个只读视图 Tab 切换
  const tabs = $$('#readerTabs .reader-tab');
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      const key = tab.dataset.readerview;
      tabs.forEach(function (t) { t.classList.toggle('active', t === tab); });
      $$('#panel-reader .reader-view').forEach(function (v) {
        v.classList.toggle('active', v.id === 'reader-view-' + key);
      });
    });
  });
  // 桌面端引导
  $('#desktopOpenLink').addEventListener('click', goDesktop);
}

function init() {
  const release = window.SCHOLAR_RELEASE;
  if (release) document.querySelectorAll('[data-scholar-version]').forEach(function (node) {
    node.textContent = '研思 · ' + release.buildId;
  });
  initTheme();
  $('#panelDate').textContent = formatDate(new Date());
  initV3();
  bindEvents();
  initReader();
  loadAll().then(function () {
    if (!applyHash()) {
      const rememberedPanel = window.BikoView?.read('scholar')?.panel;
      switchPanel(rememberedPanel && document.querySelector('.nav-item[data-panel="' + rememberedPanel + '"]') ? rememberedPanel : 'dashboard');
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
