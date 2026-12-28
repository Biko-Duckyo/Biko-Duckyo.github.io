import { state } from './state.js';
import { $ } from './dom.js';
import { api } from './request.js';
import { escapeHtml } from './format.js';
import { renderJournal } from './journal.js';

// 未完成待办按 逾期 / 今日 / 后续 分桶
function bucketTodos(open, today) {
  const b = { overdue: [], today: [], future: [] };
  open.forEach(function (t) {
    if (t.key < today) b.overdue.push(t);
    else if (t.key === today) b.today.push(t);
    else b.future.push(t);
  });
  return b;
}

export function loadTodos() {
  return api('/api/worklog/list').then(function (res) {
    const data = (res && res.data) || {};
    const p = function (n) { return String(n).padStart(2, '0'); };
    const now = new Date();
    const today = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());

    const open = [];   // 未完成待办
    const logs = [];   // 只读工作记录（研究日志）
    Object.keys(data).forEach(function (key) {
      const list = Array.isArray(data[key]) ? data[key] : [];
      list.forEach(function (raw, idx) {
        const it = (raw && typeof raw === 'object') ? raw : { text: String(raw || '') };
        const kind = it.kind === 'todo' ? 'todo' : 'log';
        const done = it.done === true;
        if (kind === 'todo' && !done) {
          open.push({
            id: it.id || '', index: idx, key,
            text: it.text || '', tag: it.tag || '其他',
            created: key, done: false
          });
        } else if (kind === 'log') {
          logs.push({
            id: it.id || ('log-' + key + '-' + idx),
            date: key, created: key,
            content: it.text || '', type: it.tag || '其他',
            t: it.t || ''
          });
        }
      });
    });
    // 日期升序；同日保持原始顺序
    open.sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });

    state.openTodos = open;
    state.todos = open;                       // 兼容旧渲染引用（全部只读、未完成）
    state.journal = logs.slice().reverse();   // 最新在前
    state.todoBuckets = bucketTodos(open, today);

    renderDashboardTodos();
    renderDashboardJournal();
    renderJournal();
    renderStatusBar();
    renderTodayBoard();
    renderWeekReview();
  }).catch(function () {
    state.openTodos = [];
    state.todos = [];
    state.journal = [];
    state.todoBuckets = { overdue: [], today: [], future: [] };
    renderDashboardTodos();
    renderDashboardJournal();
    renderJournal();
    renderStatusBar();
    renderTodayBoard();
  });
}

// 数据由 loadTodos 聚合进 state.journal；这里仅补一次渲染，不再发请求
export function loadJournal() {
  if (!state.journal) state.journal = [];
  renderJournal();
  renderDashboardJournal();
  renderWeekReview();
  return Promise.resolve();
}

export function renderDashboardTodos() {
  const container = $('#dashboardTodos');
  if (!container) return;
  const b = state.todoBuckets || { overdue: [], today: [], future: [] };
  const total = b.overdue.length + b.today.length + b.future.length;
  if (!total) {
    container.innerHTML = '<div class="todo-mini-empty">暂无未完成待办，享受当下。</div>';
    return;
  }
  function row(t, cls) {
    return '<div class="todo-mini-item ' + cls + '">' +
      '<span class="todo-mini-dot" aria-hidden="true"></span>' +
      '<span class="todo-mini-text">' + escapeHtml(t.text) + '</span>' +
      '<span class="todo-mini-meta">' + escapeHtml(t.key.slice(5).replace('-', '/')) + '</span></div>';
  }
  let html = '';
  if (b.overdue.length) html += '<div class="todo-mini-group">已逾期 · ' + b.overdue.length + '</div>' +
    b.overdue.slice(0, 3).map(function (t) { return row(t, 'is-overdue'); }).join('');
  if (b.today.length) html += '<div class="todo-mini-group">今天 · ' + b.today.length + '</div>' +
    b.today.map(function (t) { return row(t, 'is-today'); }).join('');
  if (b.future.length) html += '<div class="todo-mini-group">后续 · ' + b.future.length + '</div>' +
    b.future.slice(0, 3).map(function (t) { return row(t, 'is-future'); }).join('');
  container.innerHTML = html;
}

// 底部只读状态条：未完成 N（逾期/今日/未来），整体点击跳迹寻处理
function renderStatusBar() {
  const bar = $('#todoStatusBar');
  if (!bar) return;
  const b = state.todoBuckets || { overdue: [], today: [], future: [] };
  const total = b.overdue.length + b.today.length + b.future.length;
  if (!total) { bar.hidden = true; bar.innerHTML = ''; return; }
  bar.hidden = false;
  bar.innerHTML =
    '<a class="todo-status-link" href="/calendar/" title="前往迹寻勾选 / 新增待办">' +
    '<span class="todo-status-main">未完成 <b>' + total + '</b> 项</span>' +
    '<span class="todo-status-seg is-overdue">逾期 ' + b.overdue.length + '</span>' +
    '<span class="todo-status-seg is-today">今日 ' + b.today.length + '</span>' +
    '<span class="todo-status-seg is-future">未来 ' + b.future.length + '</span>' +
    '<span class="todo-status-go">去迹寻处理 →</span></a>';
}

export function renderDashboardJournal() {
  const container = $('#dashboardJournal');
  const recent = state.journal.slice(0, 3);
  if (recent.length === 0) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:8px 0;">还没有研究日志，开始记录吧。</div>';
    return;
  }
  container.innerHTML = recent.map(function (j) {
    return '<div class="journal-mini-item">' +
      '<div class="journal-mini-date">' + escapeHtml(j.date || j.created || '') + '</div>' +
      '<div class="journal-mini-text">' + escapeHtml((j.content || '').slice(0, 80)) + ((j.content || '').length > 80 ? '…' : '') + '</div></div>';
  }).join('');
}

// 今日工作台（概览顶部动线入口）
function todayStr() {
  const d = new Date();
  return (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

function todayWeek() {
  return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][new Date().getDay()];
}

function renderTodayBoard() {
  const board = $('#todayBoard');
  if (!board) return;

  const localToday = (function () {
    const p = function (n) { return String(n).padStart(2, '0'); };
    const d = new Date();
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  })();
  // 今日卡片只列「今日到期」的未完成项
  const pending = (state.todoBuckets && state.todoBuckets.today) ||
    (state.todos || []).filter(function (t) { return !t.done && t.key === localToday; });

  let html = '';
  html += '<div class="today-head">' +
    '<div class="today-title">今日 · ' + todayStr() + ' ' + todayWeek() + '</div>' +
    '<div class="today-sub">' +
    (pending.length ? '待办 ' + pending.length + ' 项' : '待办已清空') +
    ' · 情报今日暂无更新' +
    '</div>' +
    '</div>';

  html += '<div class="today-grid">';

  // 1. 今日待办
  html += '<div class="today-col">' +
    '<div class="today-col-head">今日到期<span class="today-count">' + pending.length + '</span></div>';
  if (!pending.length) {
    html += '<div class="today-empty">今天没有到期待办</div>';
  } else {
    html += pending.slice(0, 4).map(function (t) {
      return '<div class="today-todo" data-goto="todos">' +
        '<span class="today-todo-dot"></span>' +
        '<span class="today-todo-text">' + escapeHtml(t.text) + '</span>' +
        '</div>';
    }).join('');
    if (pending.length > 4) {
      html += '<div class="today-more" data-goto="todos">还有 ' + (pending.length - 4) + ' 项…</div>';
    }
  }
  html += '</div>';

  // 2. 今日情报（本地数据源不可达，统一空态）
  html += '<div class="today-col">' +
    '<div class="today-col-head">今日情报</div>' +
    '<div class="today-empty">最近还没有情报归档</div>' +
    '</div>';

  // 3. 最近论文（摘要卡片库无数据源，统一空态）
  html += '<div class="today-col">' +
    '<div class="today-col-head">最近论文</div>' +
    '<div class="today-empty">最近还没有论文归档</div>' +
    '</div>';

  html += '</div>';
  board.innerHTML = html;
}

function renderWeekReview() {
  const box = $('#weekReview');
  if (!box) return;
  const now = new Date();
  const day = now.getDay() || 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day + 1);
  function inWeek(dateStr) {
    const d = new Date(String(dateStr || '').replace(' ', 'T'));
    return !isNaN(d.getTime()) && d >= monday;
  }
  const todosNew = state.todos.filter(function (t) { return inWeek(t.created); }).length;
  const todosDone = state.todos.filter(function (t) { return t.done && inWeek(t.created); }).length;
  const journalN = state.journal.filter(function (j) { return inWeek(j.date || j.created); }).length;
  const fmt = function (d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; };
  box.hidden = false;
  box.innerHTML =
    '<div class="week-review-head"><span class="week-review-title">本周回顾</span>' +
    '<span class="week-review-range">' + fmt(monday) + ' – ' + fmt(now) + '</span></div>' +
    '<div class="week-review-grid">' +
    '<div class="week-cell"><span class="week-num">' + todosDone + '<em>/' + todosNew + '</em></span><span class="week-label">完成/新增待办</span></div>' +
    '<div class="week-cell"><span class="week-num">' + journalN + '</span><span class="week-label">日志条数</span></div>' +
    '</div>';
}
