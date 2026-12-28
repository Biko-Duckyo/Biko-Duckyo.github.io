// 公开财报快照渲染器：博客 /earnings/ 页面（source/earnings）与 scripts/earnings-assets.js 共用。
// 金库的「财报雷达」页面已于 2026-12-15 下线，本文件不再被工作台路由引用。
const money = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const fmt = (n, suffix = '') => Number.isFinite(n) ? money.format(n) + suffix : '—';
const amount = (n) => fmt(Number.isFinite(n) ? n / 1e8 : null);
const safe = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const numOrNull = (value) => value === null || Number.isFinite(value);
const periodPattern = /^20\d{2}-(?:03-31|06-30|09-30|12-31)$/;
const sourceFields = ['period', 'disclosedOn', 'sourceUpdatedOn', 'version', 'url'];
const metricFields = ['current', 'prior', 'disclosedYoY', 'calculatedYoY', 'movement'];
const onlyFields = (o, keys) => o && typeof o === 'object' && Object.keys(o).length === keys.length && keys.every((key) => Object.hasOwn(o, key));

export function sourceUrl(value) {
  try {
    const url = new URL(value);
    if (url.username || url.password) return null;
    if (url.origin === 'https://static.cninfo.com.cn' && /^\/finalpage\/\d{4}-\d{2}-\d{2}\/\d+\.pdf$/i.test(url.pathname)) return url.href;
    const exchange = ['https://www.sse.com.cn', 'https://big5.sse.com.cn'].includes(url.origin);
    if (exchange && /^(?:\/site\/cht\/www\.sse\.com\.cn)?\/disclosure\/listedinfo\/announcement\/c\/new\/\d{4}-\d{2}-\d{2}\/\d{6}_[\w]+\.pdf$/i.test(url.pathname)) return url.href;
    return url.origin === 'https://datacenter-web.eastmoney.com' && url.pathname === '/api/data/v1/get'
      && url.searchParams.get('reportName') === 'RPT_LICO_FN_CPD' ? url.href : null;
  } catch { return null; }
}

function validEvidence(value, period, code) {
  const matchesDate = (d) => d === null || (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (!onlyFields(value, sourceFields) || value.period !== period || !matchesDate(value.disclosedOn) || !matchesDate(value.sourceUpdatedOn)
    || !/^[a-f0-9]{64}$/.test(value.version) || !sourceUrl(value.url)) return false;
  const url = new URL(value.url);
  if (url.hostname === 'static.cninfo.com.cn') return true;
  if (url.hostname.endsWith('.sse.com.cn')) return url.pathname.split('/').at(-1).startsWith(code.slice(0, 6) + '_');
  return url.searchParams.get('filter') === `(SECURITY_CODE="${code.slice(0, 6)}")(REPORTDATE='${period}')`;
}

function validMetric(m) {
  return onlyFields(m, metricFields) && metricFields.slice(0, 4).every((key) => numOrNull(m[key]))
    && [null, '持平', '盈亏平衡', '扭亏', '转亏', '减亏', '增亏', '增加', '减少', '降至零'].includes(m.movement)
    && sameRatio(m.calculatedYoY, m.prior > 0 && m.current !== null ? (m.current / m.prior - 1) * 100 : null);
}

function sameRatio(actual, expected) {
  return Number.isFinite(expected) ? Number.isFinite(actual) && Math.abs(actual - expected) <= 1e-8 : actual === null;
}

export function validSnapshot(data) {
  if (!onlyFields(data, ['schemaVersion', 'ruleVersion', 'period', 'priorPeriod', 'basis', 'currency', 'amountUnit', 'scope', 'collectedAt', 'requestedCount', 'rows', 'gaps'])
    || data.schemaVersion !== 1 || data.ruleVersion !== 'earnings-v1' || !periodPattern.test(data.period)
    || data.priorPeriod !== `${Number(data.period.slice(0, 4)) - 1}${data.period.slice(4)}`
    || data.basis !== 'cumulative' || data.currency !== 'CNY' || data.amountUnit !== 'yuan' || data.scope !== 'selected'
    || !Number.isFinite(Date.parse(data.collectedAt)) || !Number.isInteger(data.requestedCount) || data.requestedCount < 1 || data.requestedCount > 20
    || !Array.isArray(data.rows) || data.rows.length > data.requestedCount || !Array.isArray(data.gaps) || data.gaps.length > data.requestedCount) return false;
  const codes = new Set();
  const fullCode = /^\d{6}\.(?:SH|SZ|BJ)$/;
  for (const row of data.rows) {
    if (!onlyFields(row, ['code', 'exchange', 'name', 'industry', 'revenue', 'netIncome', 'roe', 'netIncomeToRevenue', 'evidence'])
      || typeof row.code !== 'string' || !fullCode.test(row.code) || row.exchange !== row.code.slice(-2) || codes.has(row.code)
      || typeof row.name !== 'string' || row.name.length > 60 || !(row.industry === null || (typeof row.industry === 'string' && row.industry.length <= 80))
      || !validMetric(row.revenue) || !validMetric(row.netIncome) || !numOrNull(row.roe) || !numOrNull(row.netIncomeToRevenue)
      || !sameRatio(row.netIncomeToRevenue, row.revenue.current > 0 && row.netIncome.current !== null ? row.netIncome.current / row.revenue.current * 100 : null)
      || !onlyFields(row.evidence, ['current', 'prior', 'observedVersions']) || !validEvidence(row.evidence.current, data.period, row.code)
      || (row.evidence.prior !== null && !validEvidence(row.evidence.prior, data.priorPeriod, row.code))
      || !Array.isArray(row.evidence.observedVersions) || row.evidence.observedVersions.length > 24
      || !row.evidence.observedVersions.every((e) => validEvidence(e, data.period, row.code))) return false;
    codes.add(row.code);
  }
  return data.gaps.every((gap) => onlyFields(gap, ['code', 'reason']) && fullCode.test(gap.code)
    && ['来源未返回', '该报告期未取到', '可比期间未取到'].includes(gap.reason));
}

function metricRow(title, m) {
  return `<tr><th scope="row">${title}</th><td>${amount(m.current)}</td><td>${amount(m.prior)}</td>
    <td>${fmt(m.disclosedYoY, '%')}</td><td>${fmt(m.calculatedYoY, '%')}</td><td>${safe(m.movement ?? '—')}</td></tr>`;
}

export function mountEarningsSnapshot(root, data, { desktop = false, label = '' } = {}) {
  if (!validSnapshot(data)) { root.textContent = '财报快照格式无效'; return; }
  const controls = root.ownerDocument.createElement('div');
  controls.className = 'earnings-controls';
  const industries = [...new Set(data.rows.map((r) => r.industry ?? '未分类'))].sort();
  controls.innerHTML = `<label>行业 <select data-industry><option value="">全部</option>${industries.map((industry) => `<option>${safe(industry)}</option>`).join('')}</select></label>
    <label>排序 <select data-sort><option value="revenue">营收</option><option value="netIncome">归母净利</option><option value="growth">归母净利披露同比</option></select></label>
    <label><input type="checkbox" data-growth>营收与归母净利均增加</label>`;
  const result = root.ownerDocument.createElement('div');
  result.className = desktop ? 'radar-results' : '';
  const summary = root.ownerDocument.createElement('p');
  summary.className = 'earnings-meta';
  const gaps = root.ownerDocument.createElement('details');
  gaps.hidden = !data.gaps.length;
  gaps.innerHTML = `<summary>${data.gaps.length} 处缺口</summary><ul>${data.gaps.map((g) => `<li>${safe(g.code)} · ${safe(g.reason)}</li>`).join('')}</ul>`;
  let selected = null;
  const render = () => {
    const industry = controls.querySelector('[data-industry]').value;
    const sort = controls.querySelector('[data-sort]').value;
    const growing = controls.querySelector('[data-growth]').checked;
    const increased = (metric) => Number.isFinite(metric.current) && Number.isFinite(metric.prior) && metric.current > metric.prior;
    const rows = data.rows.filter((row) => (!industry || (row.industry ?? '未分类') === industry)
      && (!growing || (increased(row.revenue) && increased(row.netIncome))));
    const value = (row) => sort === 'growth' ? row.netIncome.disclosedYoY : row[sort].current;
    rows.sort((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity) || a.code.localeCompare(b.code));
    const roe = rows.map((row) => row.roe).filter(Number.isFinite).sort((a, b) => a - b);
    const middle = Math.floor(roe.length / 2);
    const median = roe.length ? (roe[middle] + roe[Math.floor((roe.length - 1) / 2)]) / 2 : null;
    if (desktop) {
      summary.className = 'radar-summary';
      summary.innerHTML = `<div><span>${safe(label)}</span><strong>${data.period}</strong><small>累计 · 人民币</small></div>
        <div><span>精选样本</span><strong>${rows.length}<small> / ${data.requestedCount} 家</small></strong></div>
        <div><span>公司 ROE 中位数</span><strong>${fmt(median, '%')}</strong>${roe.length ? `<small>${roe.length} 家有数据</small>` : ''}</div>`;
    } else {
      summary.textContent = `${data.period} · 累计 · 人民币 · 精选样本 ${rows.length}/${data.requestedCount} · 公司 ROE 中位数 ${fmt(median, '%')}${roe.length ? `（${roe.length} 家）` : ''}`;
    }
    const tone = (n) => n > 0 ? 'rise' : n < 0 ? 'fall' : '';
    const match = rows.find((row) => row.code === selected);
    selected = desktop && match ? match.code : null;
    result.innerHTML = rows.length ? `<div class="earnings-table"${desktop ? ' tabindex="0" role="region" aria-label="财报对照表"' : ''}><table class="data"><thead><tr><th scope="col">公司</th><th scope="col">行业</th><th scope="col" class="radar-number">营收（亿元）</th><th scope="col" class="radar-number">归母净利（亿元）</th><th scope="col" class="radar-number">净利披露同比</th><th scope="col" class="radar-number">ROE</th><th scope="col">披露日</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><th scope="row"><button type="button" data-row="${safe(r.code)}" aria-expanded="${r.code === selected}"${desktop ? ' aria-controls="radar-evidence"' : ''}>${safe(r.name)} <small>${safe(r.code)}</small></button></th>
      <td>${safe(r.industry ?? '—')}</td><td class="radar-number">${amount(r.revenue.current)}</td><td class="radar-number">${amount(r.netIncome.current)}</td><td class="radar-number ${desktop ? tone(r.netIncome.disclosedYoY) : ''}">${fmt(r.netIncome.disclosedYoY, '%')}</td><td class="radar-number">${fmt(r.roe, '%')}</td><td>${safe(r.evidence.current.disclosedOn ?? '—')}</td></tr>`).join('')}</tbody></table></div><section data-evidence${desktop ? ' id="radar-evidence" aria-label="披露与计算"' : ''} hidden></section>`
      : `<p class="earnings-meta">${data.rows.length ? '当前筛选无财报' : '该报告期未取到财报'}</p>`;
    const panel = result.querySelector('[data-evidence]');
    const reveal = (row, focus) => {
      result.classList.toggle('radar-has-evidence', desktop && !!row);
      if (!panel) return;
      selected = row?.code ?? null;
      result.querySelectorAll('[data-row]').forEach((button) => button.setAttribute('aria-expanded', String(button.dataset.row === selected)));
      panel.hidden = !row;
      if (!row) return;
      const links = [row.evidence.current, row.evidence.prior].filter(Boolean);
      panel.innerHTML = `<div class="radar-evidence-head"><h3${desktop ? ' tabindex="-1"' : ''}>${safe(row.name)} · 披露与计算</h3>${desktop ? '<button class="btn sm ghost" type="button" data-close-evidence>收起</button>' : ''}</div>
        <div class="earnings-table"><table class="data"><thead><tr><th>指标（亿元）</th><th>${data.period}</th><th>${data.priorPeriod}</th><th>披露同比</th><th>自算同比</th><th>变化</th></tr></thead>
        <tbody>${metricRow('营收', row.revenue)}${metricRow('归母净利', row.netIncome)}</tbody></table></div>
        <p class="earnings-meta">归母净利／营收 ${fmt(row.netIncomeToRevenue, '%')} · ROE ${fmt(row.roe, '%')} · 规则 ${safe(data.ruleVersion)}</p>
        <div class="earnings-links">${links.map((e) => `<a href="${safe(sourceUrl(e.url))}" target="_blank" rel="noopener noreferrer">${safe(e.period)} 数据出处 · ${safe(e.disclosedOn ?? '日期缺失')}</a>`).join('')}</div>`;
      if (focus) {
        const heading = panel.querySelector('h3');
        if (desktop) heading.focus({ preventScroll: true });
        (desktop && panel.offsetTop <= result.querySelector('.earnings-table').offsetTop + 1 ? heading : panel)
          .scrollIntoView?.({ block: 'nearest' });
      }
    };
    reveal(selected ? match : null, false);
    result.onclick = (event) => {
      if (event.target.closest('[data-close-evidence]')) {
        const trigger = [...result.querySelectorAll('[data-row]')].find((button) => button.dataset.row === selected);
        reveal(null, false);
        trigger?.focus();
        return;
      }
      const button = event.target.closest('[data-row]');
      if (!button) return;
      reveal(selected === button.dataset.row ? null : rows.find((row) => row.code === button.dataset.row), true);
    };
  };
  controls.addEventListener('change', render);
  root.replaceChildren(...(desktop ? [summary, controls, gaps, result] : [controls, summary, gaps, result]));
  render();
}
