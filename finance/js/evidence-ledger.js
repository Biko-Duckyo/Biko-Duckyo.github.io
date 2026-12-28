/* ============================================================
 * 研究证据 / 计算留痕账本 · 前端纯函数镜像（与 tools/finance/evidence-ledger.mjs 同源口径）
 * ------------------------------------------------------------
 * 最小字段：evidence / calculations / conflicts / manifest。
 * 编号 ev-<n> / calc-<n>；失败端点单列；引用基础闭合校验。
 * 账本为内存结构；本模块不联网、不写账、不下单。
 * ============================================================ */
window.FinanceEvidenceLedger = (function () {
  'use strict'

  var LEDGER_VERSION = 'evidence-ledger-v1'

  function clone (ledger) {
    return {
      manifest: Object.assign({}, ledger.manifest),
      evidence: ledger.evidence.map(function (e) { return Object.assign({}, e) }),
      calculations: ledger.calculations.map(function (c) { return Object.assign({}, c) }),
      conflicts: ledger.conflicts.map(function (c) { return Object.assign({}, c) }),
      _nextEv: ledger._nextEv,
      _nextCalc: ledger._nextCalc
    }
  }

  function createLedger (opts) {
    opts = opts || {}
    return {
      manifest: {
        runId: opts.runId || null,
        asOf: opts.asOf || null,
        version: opts.version || LEDGER_VERSION,
        createdAt: opts.createdAt || new Date().toISOString()
      },
      evidence: [],
      calculations: [],
      conflicts: [],
      _nextEv: 1,
      _nextCalc: 1
    }
  }

  function addEvidence (ledger, entry) {
    entry = entry || {}
    var next = clone(ledger)
    var id = 'ev-' + next._nextEv++
    next.evidence.push({
      id: id,
      kind: 'evidence',
      source: entry.source || null,
      fetchedAt: entry.fetchedAt || null,
      count: Number.isFinite(Number(entry.count)) ? Number(entry.count) : null,
      url: entry.url || null,
      page: entry.page || null,
      snapshot: entry.snapshot != null ? entry.snapshot : null,
      status: entry.status === 'failed' ? 'failed' : 'ok',
      note: entry.note || null
    })
    return next
  }

  function addCalculation (ledger, entry) {
    entry = entry || {}
    var next = clone(ledger)
    var id = 'calc-' + next._nextCalc++
    var refs = Array.isArray(entry.evidenceRefs) ? entry.evidenceRefs.slice() : []
    next.calculations.push({
      id: id,
      kind: 'calculation',
      fn: entry.fn || null,
      inputs: entry.inputs != null ? entry.inputs : null,
      expression: entry.expression || null,
      result: entry.result != null ? entry.result : null,
      evidenceRefs: refs,
      note: entry.note || null
    })
    return next
  }

  function addConflict (ledger, entry) {
    entry = entry || {}
    var next = clone(ledger)
    next.conflicts.push({
      topic: entry.topic || null,
      sources: Array.isArray(entry.sources) ? entry.sources.slice() : [],
      detail: entry.detail || null
    })
    return next
  }

  function findCircular (ledger) {
    var edges = {}
    ledger.calculations.forEach(function (c) {
      edges[c.id] = (c.evidenceRefs || []).filter(Boolean)
    })
    var state = {}, cycles = []
    var stack = []
    function dfs (id) {
      if (state[id] === 1) {
        var idx = stack.indexOf(id)
        if (idx >= 0) { for (var k = idx; k < stack.length; k++) { if (cycles.indexOf(stack[k]) < 0) cycles.push(stack[k]) } }
        return
      }
      if (state[id] === 2) return
      state[id] = 1; stack.push(id)
      ;(edges[id] || []).forEach(function (ref) { if (edges[ref]) dfs(ref) })
      state[id] = 2; stack.pop()
    }
    Object.keys(edges).forEach(function (id) { dfs(id) })
    return cycles
  }

  function verifyReferences (ledger, refs) {
    refs = Array.isArray(refs) ? refs : []
    var known = {}
    ledger.evidence.forEach(function (e) { known[e.id] = e })
    ledger.calculations.forEach(function (c) { known[c.id] = c })
    var unknownRefs = []
    var unavailableEvidence = []
    ledger.calculations.forEach(function (c) {
      ;(c.evidenceRefs || []).forEach(function (ref) {
        var target = known[ref]
        if (!target) { unknownRefs.push({ calc: c.id, ref: ref }); return }
        if (target.kind === 'evidence' && target.status === 'failed') {
          unavailableEvidence.push({ calc: c.id, ref: ref })
        }
      })
    })
    var unverified = []
    refs.forEach(function (ref) { if (!known[ref]) unverified.push(ref) })
    var circular = findCircular(ledger)
    var failedEvidence = ledger.evidence.filter(function (e) { return e.status === 'failed' })
    var complete = unknownRefs.length === 0 && unverified.length === 0 &&
      unavailableEvidence.length === 0 && circular.length === 0
    return {
      unknownRefs: unknownRefs,
      unverified: unverified,
      unverifiedCount: unverified.length,
      unavailableEvidence: unavailableEvidence,
      circular: circular,
      evidenceCount: ledger.evidence.length,
      calculationCount: ledger.calculations.length,
      conflictCount: ledger.conflicts.length,
      failedEvidenceCount: failedEvidence.length,
      complete: complete,
      note: '引用闭合仅说明编号可解析且依赖可用，不验证推论正确性或投资有效性。'
    }
  }

  function findReference (ledger, id) {
    var i
    for (i = 0; i < ledger.evidence.length; i++) if (ledger.evidence[i].id === id) return ledger.evidence[i]
    for (i = 0; i < ledger.calculations.length; i++) if (ledger.calculations[i].id === id) return ledger.calculations[i]
    return null
  }

  function serialize (ledger) {
    return {
      manifest: Object.assign({}, ledger.manifest),
      evidence: ledger.evidence.map(function (e) { return Object.assign({}, e) }),
      calculations: ledger.calculations.map(function (c) { return Object.assign({}, c) }),
      conflicts: ledger.conflicts.map(function (c) { return Object.assign({}, c) })
    }
  }

  return {
    LEDGER_VERSION: LEDGER_VERSION,
    version: LEDGER_VERSION,
    createLedger: createLedger,
    addEvidence: addEvidence,
    addCalculation: addCalculation,
    addConflict: addConflict,
    verifyReferences: verifyReferences,
    findReference: findReference,
    serialize: serialize
  }
})()
