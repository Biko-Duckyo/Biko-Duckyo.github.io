import { state } from './state.js';
import { $ } from './dom.js';
import { escapeHtml, countUp, parseISODate, dayDiff } from './format.js';

// 由静态学制配置 + 当前日期推导进度，纯前端计算、不依赖后端
function derivePhd(cfg) {
  const label = (cfg && cfg.label) || '';
  const stage = (cfg && cfg.stage) || '';
  const start = parseISODate(cfg && cfg.start);
  const end = parseISODate(cfg && cfg.end);
  if (!start || !end || end <= start) {
    return { configured: false, label, stage,
             start: (cfg && cfg.start) || '', end: (cfg && cfg.end) || '' };
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const total = dayDiff(end, start);
  const elapsed = Math.max(0, Math.min(total, dayDiff(today, start)));
  const remain = Math.max(0, dayDiff(end, today));
  const percent = Math.max(0, Math.min(100, Math.round(elapsed / total * 100)));
  return {
    configured: true, label, stage,
    start: cfg.start, end: cfg.end,
    percent, elapsedDays: elapsed, remainDays: remain
  };
}

export function loadPhd() {
  return fetch('/data/scholar-phd.json', { credentials: 'same-origin' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (data) {
      state.phd = data || {};
      renderOverview();
    })
    .catch(function () {
      state.phd = null;
      renderOverview();
    });
}

export function renderOverview() {
  const phd = derivePhd(state.phd);
  // 进度卡标题随学段走
  const phdLabel = phd.label ? (phd.label + '进度') : '学业进度';
  const cardLabel = $('#phdCardLabel');
  if (cardLabel) cardLabel.textContent = phd.stage ? (phdLabel + ' · ' + phd.stage) : phdLabel;
  const miniLabel = $('#phdMiniLabel');
  if (miniLabel) miniLabel.textContent = phdLabel;

  if (phd.configured) {
    countUp($('#phdPercent'), phd.percent, 1500);
    countUp($('#phdPercentMini'), phd.percent, 1500);
    setTimeout(function () {
      $('#phdBarFill').style.width = phd.percent + '%';
      $('#phdBarMini').style.width = phd.percent + '%';
    }, 100);
    $('#phdDays').innerHTML = '已读 <strong>' + phd.elapsedDays + '</strong> 天 · 剩余 <strong>' + phd.remainDays + '</strong> 天';
    $('#phdStartDate').textContent = phd.start;
    $('#phdEndDate').textContent = phd.end;
    const miniRange = $('#phdMiniRange');
    if (miniRange) miniRange.textContent = phd.start.slice(0, 7).replace('-', '.') + ' — ' + phd.end.slice(0, 7).replace('-', '.');
  } else {
    // 未配置学制：明确说出来，不拿日期算假进度
    $('#phdPercent').textContent = '—';
    $('#phdPercentMini').textContent = '—';
    $('#phdBarFill').style.width = '0%';
    $('#phdBarMini').style.width = '0%';
    $('#phdStartDate').textContent = '待设置';
    $('#phdEndDate').textContent = '待设置';
    $('#phdDays').textContent = '学制日期待配置';
    const miniRange2 = $('#phdMiniRange');
    if (miniRange2) miniRange2.textContent = '未设置学制';
  }
  renderGraduation();
  renderOverviewStats();
}

// 只读门户统计：待办 / 研究日志 / 资讯条目，全部来自已加载真实数据
function renderOverviewStats() {
  const todoCount = (state.openTodos || state.todos || []).length;
  const journalCount = (state.journal || []).length;
  let newsCount = 0;
  const groups = state.news && state.news.groups;
  if (groups) {
    Object.keys(groups).forEach(function (k) {
      if (Array.isArray(groups[k])) newsCount += groups[k].length;
    });
  }
  countUp($('#statTodos'), todoCount, 1000);
  countUp($('#statJournal'), journalCount, 1000);
  countUp($('#statNews'), newsCount, 1000);
}

function renderGraduation() {
  const grad = (state.phd && state.phd.graduation) || { c_journal: { required: 2, achieved: 0, items: [] } };
  const cj = grad.c_journal || { required: 2, achieved: 0, items: [] };
  $('#gradCJrnlAchieved').textContent = cj.achieved;
  $('#gradCJrnlRequired').textContent = cj.required;
  const pct = cj.required > 0 ? Math.min(100, cj.achieved / cj.required * 100) : 0;
  $('#gradCJrnlBar').style.width = pct + '%';
  // 论文列表（只读，无删除按钮）
  const pubList = $('#pubList');
  if (cj.items && cj.items.length > 0) {
    pubList.innerHTML = cj.items.map(function (p) {
      return '<div class="pub-item">' +
        '<div class="pub-info">' +
        '<span class="pub-title">' + escapeHtml(p.title || '') + '</span>' +
        (p.journal ? '<span class="pub-journal">' + escapeHtml(p.journal) + '</span>' : '') +
        (p.date ? '<span class="pub-date">' + escapeHtml(p.date) + '</span>' : '') +
        '</div>' +
        '</div>';
    }).join('');
  } else {
    pubList.innerHTML = '<div class="pub-empty">暂无 C 刊记录，成果登记在桌面端完成</div>';
  }
}
