/* ============================================================
 * 候选池条件三态核对 · 前端纯函数镜像（与 tools/finance/screen-triage.mjs 同源口径）
 * ------------------------------------------------------------
 * 三组互斥：satisfied / missing / failed；优先级 failed > missing > satisfied。
 * 缺值画「—」并写原因，不当 0；只做条件核对与分组，不排名、不打分。
 * 本模块不联网、不写账、不下单。
 * ============================================================ */
window.FinanceScreenTriage = (function () {
  'use strict'

  var TRIAGE_VERSION = 'screen-triage-v1'

  function formatActual (v) { return Number.isFinite(Number(v)) ? Number(v) : String(v) }
  function formatThreshold (t) { return Array.isArray(t) ? '[' + t.join(', ') + ']' : String(t) }

  function judgeCondition (condition) {
    var c = condition || {}
    var label = c.label || c.key || '条件'
    var threshold = c.threshold
    var op = c.op || '>='
    var actual = c.value

    var missing = actual == null || actual === '' || actual === '--' ||
      (['>=', '<=', '>', '<', '==', 'between'].indexOf(op) >= 0 && !Number.isFinite(Number(actual)))

    if (missing) return { status: 'missing', actual: actual == null ? null : actual, reason: '缺数据' }

    var v = Number(actual)
    var ok = false
    if (op === 'between') {
      var lo = Array.isArray(threshold) ? threshold[0] : null
      var hi = Array.isArray(threshold) ? threshold[1] : null
      ok = Number.isFinite(lo) && Number.isFinite(hi) && v >= lo && v <= hi
    } else if (op === 'any') {
      ok = Array.isArray(threshold) ? threshold.some(function (t) { return String(t) === String(actual) }) : false
    } else {
      if (threshold == null || threshold === '') return { status: 'missing', actual: actual, reason: '阈值未配置，无法判定' }
      var t = Number(threshold)
      if (!Number.isFinite(t)) return { status: 'missing', actual: actual, reason: '阈值未配置，无法判定' }
      if (op === '>=') ok = v >= t
      else if (op === '<=') ok = v <= t
      else if (op === '>') ok = v > t
      else if (op === '<') ok = v < t
      else if (op === '==') ok = v === t
    }

    if (ok) return { status: 'pass', actual: actual, reason: null }
    return { status: 'fail', actual: actual, reason: label + ' 不满足（实际 ' + formatActual(actual) + '，要求 ' + op + ' ' + formatThreshold(threshold) + '）' }
  }

  function triageItem (row) {
    var r = row || {}
    var conditions = Array.isArray(r.conditions) ? r.conditions : []
    var items = conditions.map(function (c) {
      var j = judgeCondition(c)
      return Object.assign({ key: c.key || null, label: c.label || c.key || null }, j)
    })

    var failed = items.filter(function (i) { return i.status === 'fail' })
    var missing = items.filter(function (i) { return i.status === 'missing' })
    var state = failed.length > 0 ? 'failed' : missing.length > 0 ? 'missing' : 'satisfied'

    return {
      code: r.code || null,
      name: r.name || null,
      state: state,
      items: items,
      failed: failed.map(function (i) { return { key: i.key, label: i.label, reason: i.reason, actual: i.actual } }),
      missing: missing.map(function (i) { return { key: i.key, label: i.label, reason: i.reason, actual: i.actual } })
    }
  }

  function triageRows (rows) {
    var list = Array.isArray(rows) ? rows : []
    var groups = { satisfied: [], missing: [], failed: [] }
    list.forEach(function (row) {
      if (!row || !row.code) return
      var item = triageItem(row)
      groups[item.state].push(item)
    })
    var counts = {
      satisfied: groups.satisfied.length,
      missing: groups.missing.length,
      failed: groups.failed.length,
      total: groups.satisfied.length + groups.missing.length + groups.failed.length
    }
    return { version: TRIAGE_VERSION, groups: groups, counts: counts, note: '三组互斥；counts 之和等于 total；本结果不排名、不打分。' }
  }

  return {
    TRIAGE_VERSION: TRIAGE_VERSION,
    version: TRIAGE_VERSION,
    judgeCondition: judgeCondition,
    triageItem: triageItem,
    triageRows: triageRows
  }
})()
