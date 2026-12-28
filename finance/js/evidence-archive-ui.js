/* ============================================================
 * 研究留痕归档 · 前端只读回查（与 research-archive.mjs 同源口径）
 * ------------------------------------------------------------
 * 加载本地静态归档清单与单次运行文档，按编号回查当时登记的证据 / 计算。
 *  · 只回查当前加载 run 内的编号，不跨运行串号；未知引用提示“引用不存在”；
 *  · 归档内嵌当时快照，不重新取当前行情替代历史证据；
 *  · 本模块只读、不写账、不下单；不使用 localStorage 冒充文件归档。
 * ============================================================ */
;(function () {
  'use strict'
  var mounted = false
  var currentRun = null
  var ARCHIVE_INDEX = '/finance/data/research/archives/index.json'

  function el (id) { return document.getElementById(id) }
  function esc (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (x) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x] }) }
  function fmtTime (t) { return t ? String(t).replace('T', ' ').slice(0, 19) : '—' }

  function mount () {
    if (mounted || !document.querySelector('.fin-worknav')) return
    var anchor = el('fin-scr-triage')
    if (!anchor) return
    mounted = true
    window.FinanceEvidenceArchive = { currentRunId: null, refs: null, locate: locate }
    var card = document.createElement('div')
    card.className = 'fin-card'
    card.id = 'fin-archive-card'
    card.innerHTML =
      '<div class="fin-section-head"><div><p class="bss-eyebrow">Evidence trail</p><h2>研究留痕归档</h2></div></div>' +
      '<p class="fin-hint">回查本次研究登记的证据与计算；归档为运行时快照，不以当前行情替代历史证据。引用闭合只说明编号可解析，不代表推论正确或投资有效。</p>' +
      '<div class="fin-scenario-controls"><label>研究运行<select id="fin-archive-run"></select></label><span id="fin-archive-status" class="fin-status-tag"></span></div>' +
      '<p id="fin-archive-meta" class="fin-hint"></p>' +
      '<div id="fin-archive-list"></div>' +
      '<details class="fin-support"><summary>编号回查</summary><div id="fin-archive-detail"></div></details>'
    anchor.after(card)

    el('fin-archive-run').addEventListener('change', function () { loadRun(this.value) })
    el('fin-archive-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ev-ref]')
      if (btn) showRef(btn.dataset.evRef)
    })
    loadIndex()
  }

  async function loadIndex () {
    var sel = el('fin-archive-run'), meta = el('fin-archive-meta'), status = el('fin-archive-status')
    if (typeof fetch !== 'function') { meta.textContent = '当前环境无读取能力，保留空态。'; return }
    try {
      var r = await fetch(ARCHIVE_INDEX, { cache: 'no-store' })
      if (!r.ok) throw Error('HTTP ' + r.status)
      var idx = await r.json()
      var runs = (idx && idx.runs) || []
      if (!runs.length) { meta.textContent = '暂无已归档研究运行；当前预览形态不把浏览器存储当作文件归档。'; status.textContent = '未归档'; return }
      sel.innerHTML = runs.map(function (x) {
        return '<option value="' + esc(x.runId) + '">' + esc(x.runId) + '（' + esc(x.asOf || '日期未知') + ' · ' + esc(x.status) + '）</option>'
      }).join('')
      loadRun(runs[0].runId)
    } catch (e) {
      meta.textContent = '归档清单暂不可用；研究结果仍可在本页查看，但本次会话未持久化为文件归档。'
      status.textContent = '不可用'
    }
  }

  async function loadRun (runId) {
    var meta = el('fin-archive-meta'), status = el('fin-archive-status'), list = el('fin-archive-list'), detail = el('fin-archive-detail')
    detail.innerHTML = ''
    if (!runId) return
    try {
      var r = await fetch('/finance/data/research/archives/' + encodeURIComponent(runId) + '.json', { cache: 'no-store' })
      if (!r.ok) throw Error('HTTP ' + r.status)
      currentRun = await r.json()
      if (currentRun.corrupt) { meta.textContent = '归档损坏：' + esc(runId); status.textContent = '损坏'; list.innerHTML = ''; return }
      renderMeta()
      renderList()
      publishRefs()
    } catch (e) {
      currentRun = null
      meta.textContent = '归档读取失败：' + esc(runId)
      status.textContent = '不可用'
      list.innerHTML = ''
      publishRefs()
    }
  }

  function refsSummary () {
    if (!currentRun || currentRun.corrupt) return null
    return {
      runId: currentRun.manifest && currentRun.manifest.runId,
      evidence: currentRun.evidence.map(function (e) { return { id: e.id, source: e.source, status: e.status } }),
      calculations: currentRun.calculations.map(function (c) { return { id: c.id, fn: c.fn, refs: c.evidenceRefs || [] } })
    }
  }

  function publishRefs () {
    var summary = refsSummary()
    if (typeof window.FinanceEvidenceArchive === 'object' && window.FinanceEvidenceArchive) {
      window.FinanceEvidenceArchive.currentRunId = summary ? summary.runId : null
      window.FinanceEvidenceArchive.refs = summary
    }
    document.dispatchEvent(new CustomEvent('finance:archive-loaded', { detail: { refs: summary } }))
  }

  /** 在已加载归档内定位编号；展开回查并滚动到面板。找不到返回 false，不跳转其他运行。 */
  function locate (ref) {
    var hit = findInRun(currentRun, ref)
    if (!hit) return false
    showRef(hit.id)
    var card = el('fin-archive-card')
    if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    return true
  }

  function renderMeta () {
    var m = currentRun.manifest, status = el('fin-archive-status'), meta = el('fin-archive-meta')
    status.textContent = m.status === 'complete' ? '研究完整' : '研究不完整'
    var gaps = (m.gaps || []).length
    meta.textContent = '快照 ' + esc(m.asOf || '日期未知') + ' · 生成 ' + fmtTime(m.generatedAt) +
      (m.sampleRange ? ' · 样本 ' + esc(m.sampleRange) : '') +
      ' · 证据 ' + currentRun.evidence.length + ' · 计算 ' + currentRun.calculations.length +
      (gaps ? ' · 缺口 ' + gaps : '')
  }

  function renderList () {
    var list = el('fin-archive-list')
    var gaps = (currentRun.manifest && currentRun.manifest.gaps) || []
    var ev = currentRun.evidence.map(function (e) {
      var tag = e.status === 'failed' ? '失败' : '可用'
      return '<article class="fin-watch-row"><div><b>' + esc(e.id) + '</b> <small>' + esc(e.source || '') + '</small> <span class="fin-status-tag">' + tag + '</span></div>' +
        '<div><button class="fin-btn" type="button" data-ev-ref="' + esc(e.id) + '">回查 ' + esc(e.id) + '</button></div></article>'
    }).join('')
    var calc = currentRun.calculations.map(function (c) {
      return '<article class="fin-watch-row"><div><b>' + esc(c.id) + '</b> <small>' + esc(c.fn || '') + '</small></div>' +
        '<div><button class="fin-btn" type="button" data-ev-ref="' + esc(c.id) + '">回查 ' + esc(c.id) + '</button></div></article>'
    }).join('')
    list.innerHTML = ev + (ev && calc ? '<h3>计算记录</h3>' : '') + calc +
      (gaps.length ? '<p class="fin-hint">缺口：' + gaps.map(esc).join('；') + '</p>' : '')
  }

  function findInRun (run, ref) {
    if (!run || !ref) return null
    var parts = String(ref).split('::')
    var id = parts.length === 2 ? parts[1] : String(ref)
    if (parts.length === 2 && run.manifest && run.manifest.runId !== parts[0]) return null
    return run.evidence.find(function (e) { return e.id === id }) || run.calculations.find(function (c) { return c.id === id }) || null
  }

  function showRef (ref) {
    var detail = el('fin-archive-detail')
    var hit = findInRun(currentRun, ref)
    if (!hit) { detail.innerHTML = '<p class="fin-hint">引用不存在：' + esc(ref) + '（不在本次归档内，也不跳转其他运行的同名编号）。</p>'; return }
    var rows = []
    if (hit.kind === 'evidence') {
      rows = [
        ['来源', hit.source], ['取数时间', fmtTime(hit.fetchedAt)], ['条数', hit.count],
        ['状态', hit.status === 'failed' ? '失败（不作成功取数依据）' : '可用'], ['说明', hit.note]
      ]
      if (hit.snapshot) rows.push(['原始快照摘要', Array.isArray(hit.snapshot) ? hit.snapshot.length + ' 条' : '—'])
    } else {
      rows = [
        ['函数', hit.fn], ['输入', hit.inputs ? JSON.stringify(hit.inputs) : '—'],
        ['表达式', hit.expression], ['输出', hit.result != null ? JSON.stringify(hit.result) : '—'],
        ['依赖引用', (hit.evidenceRefs || []).map(esc).join('、') || '—']
      ]
    }
    detail.innerHTML = '<h3>' + esc(hit.id) + '</h3><ul class="fin-action-list">' +
      rows.map(function (r) { return '<li><b>' + esc(r[0]) + '：</b>' + esc(r[1] == null ? '—' : r[1]) + '</li>' }).join('') + '</ul>'
  }

  document.addEventListener('finance:workspace-ready', mount)
  document.addEventListener('finance:updated', function () { if (mounted && el('fin-archive-run')) loadIndex() })
  mount()
})()
