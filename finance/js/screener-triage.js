/* ============================================================
 * 候选池三态接线适配器 · 前端镜像（与 tools/finance/screener-triage.mjs 同源口径）
 * 依赖同页已加载的 FinanceScreenTriage；本模块不联网、不写账、不下单。
 * ============================================================ */
window.FinanceScreenerTriage = (function () {
  'use strict'

  var SCREENER_TRIAGE_VERSION = 'screener-triage-v1'
  var DEFAULT_PROFILE = { stableMaxDD: 10, balancedMaxDD: 30, minSample: 252 }

  function triage () { return window.FinanceScreenTriage }

  function drawdownThreshold (group, profile) {
    if (group === 'defensive') return profile.stableMaxDD
    if (group === 'growth') return profile.balancedMaxDD
    return null
  }

  function conditionsFor (ind, group, profile) {
    var dq = (ind && ind.dataQuality) || {}
    var coverage = dq.threeYearCoverage == null ? null : dq.threeYearCoverage === true
    var cleanSeries = dq.anomalous == null ? null : dq.anomalous !== true
    return [
      { key: 'maxDrawdown', label: '最大回撤', value: ind && ind.maxDrawdown != null ? ind.maxDrawdown : null, op: '<=', threshold: drawdownThreshold(group, profile) },
      { key: 'sampleCount', label: '样本交易日', value: dq.sampleCount != null ? dq.sampleCount : null, op: '>=', threshold: profile.minSample },
      { key: 'buyStatus', label: '申购状态', value: ind && ind.buyStatus != null ? ind.buyStatus : null, op: 'any', threshold: ['开放申购', '限大额'] },
      { key: 'coverage', label: '三年样本覆盖', value: coverage, op: '==', threshold: true },
      { key: 'cleanSeries', label: '序列无异常', value: cleanSeries, op: '==', threshold: true },
      { key: 'feeComplete', label: '年费字段完整', value: ind && ind.ongoingFee == null ? null : true, op: '==', threshold: true }
    ]
  }

  function fromPool (entry, pool, profile, opts) {
    var ind = entry.indicators || {}
    var code = ind.code
    return {
      code: code,
      name: ind.name || null,
      pool: pool,
      category: ind.category || null,
      group: ind.group || null,
      indicators: ind,
      conditions: conditionsFor(ind, ind.group, profile),
      locked: !!(opts.locked && opts.locked[code]),
      userExcluded: !!(opts.excluded && opts.excluded[code]),
      reasons: [],
      weak: (entry.eligibility && entry.eligibility.weak) || []
    }
  }

  function fromExcluded (ex, opts) {
    return {
      code: ex.code,
      name: ex.name || null,
      pool: 'excluded',
      category: ex.category || null,
      group: ex.group || null,
      indicators: null,
      conditions: [{ key: 'admission', label: '准入资格', value: false, op: '==', threshold: true }],
      locked: !!(opts.locked && opts.locked[ex.code]),
      userExcluded: !!(opts.excluded && opts.excluded[ex.code]),
      reasons: ex.reasons || [],
      weak: ex.weak || []
    }
  }

  function triageScreen (screen, opts) {
    opts = opts || {}
    var profile = Object.assign({}, DEFAULT_PROFILE, (screen && screen.profile) || {}, opts.profile || {})
    var options = { locked: opts.locked || {}, excluded: opts.excluded || {} }
    var rows = []
    var pools = (screen && screen.pools) || {}
    var poolNames = ['A', 'B', 'C']
    for (var p = 0; p < poolNames.length; p++) {
      var key = poolNames[p]
      var list = pools[key] || []
      for (var i = 0; i < list.length; i++) rows.push(fromPool(list[i], key, profile, options))
    }
    var excluded = (screen && screen.excluded) || []
    for (var e = 0; e < excluded.length; e++) rows.push(fromExcluded(excluded[e], options))
    rows.sort(function (a, b) { return String(a.code).localeCompare(String(b.code)) })

    var groups = { satisfied: [], missing: [], failed: [] }
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r]
      var item = triage().triageItem({ code: row.code, name: row.name, conditions: row.conditions })
      var copy = Object.assign({}, row, { state: item.state, items: item.items, failed: item.failed, missing: item.missing })
      groups[item.state].push(copy)
    }
    var counts = {
      satisfied: groups.satisfied.length,
      missing: groups.missing.length,
      failed: groups.failed.length,
      total: groups.satisfied.length + groups.missing.length + groups.failed.length
    }
    return {
      version: SCREENER_TRIAGE_VERSION,
      triageVersion: triage().TRIAGE_VERSION,
      profile: profile,
      groups: groups,
      counts: counts,
      note: '条件判定与锁定/排除操作分离；三组互斥，计数之和等于总数；不排名、不打分。'
    }
  }

  return {
    SCREENER_TRIAGE_VERSION: SCREENER_TRIAGE_VERSION,
    version: SCREENER_TRIAGE_VERSION,
    conditionsFor: conditionsFor,
    triageScreen: triageScreen
  }
})()
