/* ============================================================
 * 基金候选池筛选与组合分析 · 前端纯函数镜像（与 tools/finance/fund-screen.mjs 同源口径）
 * ------------------------------------------------------------
 * A 稳定型 / B 均衡型 / C 波段型；同类内部比较，不把债基与权益混排。
 * 产出仅为研究候选与角色适配，不自动执行买卖；风险参数未提供用可编辑示例值并标注。
 * 本模块不联网、不写账、不下单。
 * ============================================================ */
window.FinanceFundScreen = (function () {
  'use strict'

  var SCREEN_VERSION = 'fund-screen-v1'

  var GROUP_BY_CATEGORY = {
    bond: 'defensive', gold: 'defensive', money: 'defensive',
    equity: 'growth', index: 'growth', mix: 'growth',
    qdii: 'offshore'
  }

  function groupOf (category) {
    return GROUP_BY_CATEGORY[category] || 'unknown'
  }

  function parseRate (s) {
    if (s == null) return null
    var t = String(s).trim()
    if (!t || t === '--') return null
    var m = t.match(/^(\d+(?:\.\d+)?)\s*%$/)
    return m ? Number(m[1]) / 100 : null
  }

  function num (v) { var n = Number(v); return Number.isFinite(n) ? n : null }
  function round4 (n) { return Math.round(n * 1e4) / 1e4 }

  function bandLimits (text) {
    var s = String(text || '')
      .replace(/持有期限|持有时间|持有期/g, 't').replace(/[日\s]/g, '')
      .replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/小于/g, '<').replace(/大于等于/g, '>=')
    s = s.replace(/(\d+(?:\.\d+)?)\s*年/g, function (_, n) { return String(Math.round(Number(n) * 365)) })
    s = s.replace(/(\d+(?:\.\d+)?)\s*个月/g, function (_, n) { return String(Math.round(Number(n) * 30)) })
    s = s.replace(/(\d+(?:\.\d+)?)\s*个?月/g, function (_, n) { return String(Math.round(Number(n) * 30)) })
    s = s.replace(/[年月天d]/g, '')
    var m = s.match(/^(?:(\d+(?:\.\d+)?)(<=|<))?t(?:(<=|<|>=|>)(\d+(?:\.\d+)?))?$/)
    if (!m) return null
    return { lower: m[1] ? Number(m[1]) : null, lowerOp: m[2], upper: m[4] ? Number(m[4]) : null, upperOp: m[3] }
  }

  function matchBand (bands, days) {
    if (!Array.isArray(bands)) return null
    var hit = bands.find(function (b) {
      var lim = bandLimits(b.time)
      if (!lim) return true
      if (lim.lower != null) {
        if (lim.lowerOp === '<=' && days < lim.lower) return false
        if (lim.lowerOp === '<' && days <= lim.lower) return false
        if (lim.lowerOp === '>=' && days < lim.lower) return false
        if (lim.lowerOp === '>' && days <= lim.lower) return false
      }
      if (lim.upper != null) {
        if (lim.upperOp === '<' && days >= lim.upper) return false
        if (lim.upperOp === '<=' && days > lim.upper) return false
        if (lim.upperOp === '>' && days <= lim.upper) return false
        if (lim.upperOp === '>=' && days < lim.upper) return false
      }
      return true
    })
    return hit ? parseRate(hit.rate) : null
  }

  function ongoingFees (fees) {
    if (!fees) return null
    var m = parseRate(fees.management), c = parseRate(fees.custody), s = parseRate(fees.service)
    if (m == null || c == null || s == null) return null
    return round4(m + c + s)
  }

  function historyReturns (points) {
    if (!Array.isArray(points)) return []
    var rows = points
      .filter(function (p) { return p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.d)) })
      .map(function (p) { return { d: p.d, pct: num(p.pct), nav: num(p.nav) } })
      .sort(function (a, b) { return a.d.localeCompare(b.d) })
    var out = [], prevNav = null
    for (var i = 0; i < rows.length; i++) {
      var p = rows[i], r = null, src = null
      if (p.pct != null) { r = p.pct / 100; src = 'pct' }
      else if (p.nav != null && prevNav != null && prevNav > 0) { r = p.nav / prevNav - 1; src = 'nav' }
      if (r != null) out.push({ d: p.d, r: r, src: src })
      if (p.nav != null) prevNav = p.nav
    }
    return out
  }

  function volatility (returns) {
    var rs = (returns || []).map(function (x) { return x.r })
    if (rs.length < 60) return { value: null, sample: rs.length }
    var mean = rs.reduce(function (s, x) { return s + x }, 0) / rs.length
    var varc = rs.reduce(function (s, x) { return s + (x - mean) * (x - mean) }, 0) / rs.length
    return { value: Math.sqrt(varc) * Math.sqrt(252), sample: rs.length }
  }

  function drawdownRecovery (points) {
    var returns = historyReturns(points)
    if (returns.length < 60) return { value: null, sample: returns.length, recovered: null }
    var norm = 1, peak = 1, peakDate = returns[0].d
    var trough = 1, troughDate = null, maxDD = 0
    var afterTrough = []
    for (var i = 0; i < returns.length; i++) {
      var x = returns[i]
      norm *= (1 + x.r)
      if (norm > peak) { peak = norm; peakDate = x.d }
      var dd = 1 - norm / peak
      if (dd > maxDD) { maxDD = dd; trough = norm; troughDate = x.d }
      if (troughDate && x.d >= troughDate) afterTrough.push({ d: x.d, norm: norm })
    }
    var recovered = afterTrough.find(function (x) { return x.norm >= peak })
    var days = recovered ? Math.round((Date.parse(recovered.d + 'T00:00:00Z') - Date.parse(troughDate + 'T00:00:00Z')) / 864e5) : null
    return {
      value: maxDD, sample: returns.length,
      troughDate: troughDate, recovered: recovered ? true : false, recoverDate: recovered ? recovered.d : null, recoveryDays: days, peakDate: peakDate
    }
  }

  function ageYears (metrics) {
    if (!metrics || !metrics.start || !metrics.end) return null
    var a = Date.parse(metrics.start + 'T00:00:00Z'), b = Date.parse(metrics.end + 'T00:00:00Z')
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
    return Math.round((b - a) / 365.25 * 10) / 10
  }

  function dayDiff (a, b) {
    if (!a || !b) return null
    var x = Date.parse(a + 'T00:00:00Z'), y = Date.parse(b + 'T00:00:00Z')
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    return Math.round((y - x) / 864e5)
  }

  function riskLevelOf (f) {
    return typeof f.riskLevel === 'string' && /^R[1-5]$/.test(f.riskLevel) ? f.riskLevel : null
  }

  function fundIndicators (f, history) {
    var rank = f.rank || {}, metrics = f.metrics || {}, fees = f.fees || {}
    var returns = historyReturns(history)
    var vol = volatility(returns)
    var recovery = drawdownRecovery(history)
    var holdings = f.holdings || {}
    var itemCount = Array.isArray(holdings.items) ? holdings.items.length : 0
    var holdWeight = Array.isArray(holdings.items)
      ? holdings.items.reduce(function (s, x) { return s + (Number(x.weight) || 0) }, 0) : null
    return {
      code: f.code,
      name: f.name,
      category: f.category || null,
      group: groupOf(f.category),
      riskLevel: riskLevelOf(f),
      return1m: num(rank.return1m),
      return1y: num(rank.return1y),
      return3y: num(rank.return3y),
      metricsReturn: num(metrics.returnPct),
      maxDrawdown: num(metrics.maxDrawdown),
      volatility: vol.value,
      volatilitySample: vol.sample,
      recovery: recovery,
      ageYears: ageYears(metrics),
      size: num(rank.size),
      ongoingFee: ongoingFees(fees),
      buyStatus: fees.buyStatus || null,
      sellStatus: fees.sellStatus || null,
      holdingsReportDate: holdings.reportDate || null,
      holdingsItems: itemCount,
      holdingsWeightSum: holdWeight != null ? Math.round(holdWeight * 100) / 100 : null,
      dataQuality: {
        threeYearCoverage: !!metrics.threeYearCoverage,
        missing: num(metrics.missing) != null ? num(metrics.missing) : 0,
        anomalous: !!metrics.anomalous,
        sampleCount: num(metrics.count) != null ? num(metrics.count) : returns.length,
        metricsEnd: metrics.end || null
      },
      feeNote: fees.channel || null,
      managerChange: null,
      strategyChange: null
    }
  }

  function eligibility (f, ind, opts) {
    opts = opts || {}
    var asOf = opts.asOf || null
    var blocked = [], weak = []
    var dq = ind.dataQuality

    if (dq.missing > 0) blocked.push('历史净值缺失 ' + dq.missing + ' 条')
    if (dq.anomalous) blocked.push('历史序列检测到异常')
    if (!dq.threeYearCoverage) blocked.push('三年收益覆盖不足')
    if (ind.buyStatus && ['开放申购', '限大额'].indexOf(ind.buyStatus) < 0) blocked.push('申购状态：' + ind.buyStatus)
    else if (ind.buyStatus === '限大额') weak.push('限大额申购：仅限制大额资金，小额申赎需以销售渠道公告为准')
    if (ind.group === 'offshore') blocked.push('QDII / 跨时区标的，估值与申赎节奏特殊，不纳入常规池排序')

    var age = dayDiff(ind.dataQuality.metricsEnd, asOf)
    if (asOf && ind.dataQuality.metricsEnd && age != null && age > 10) weak.push('净值日期距基准日 ' + age + ' 天，参考性下降')

    if (!ind.holdingsReportDate) weak.push('披露持仓日期缺失，穿透重叠不可核对')
    else if (asOf) {
      var hAge = dayDiff(ind.holdingsReportDate, asOf)
      if (hAge != null && hAge > 200) weak.push('披露持仓超期（>200 天），穿透仅作弱参考')
    }
    if (ind.riskLevel == null) weak.push('无官方风险等级字段，不按大类映射')
    if (ind.ongoingFee == null) weak.push('运作年费字段不完整，费用对比降级')

    return { eligible: blocked.length === 0, blocked: blocked, weak: weak }
  }

  function sortKey (ind, pool) {
    if (pool === 'A') return [ind.maxDrawdown != null ? ind.maxDrawdown : Infinity, ind.volatility != null ? ind.volatility : Infinity]
    if (pool === 'B') return [-(ind.return3y != null ? ind.return3y : ind.return1y != null ? ind.return1y : ind.metricsReturn != null ? ind.metricsReturn : -Infinity), ind.maxDrawdown != null ? ind.maxDrawdown : Infinity]
    return [ind.dataQuality.sampleCount, ind.buyStatus === '开放申购' ? 1 : 0]
  }

  function compare (pool) {
    return function (x, y) {
      var a = sortKey(x.indicators, pool), b = sortKey(y.indicators, pool)
      for (var i = 0; i < a.length; i++) {
        if (a[i] < b[i]) return -1
        if (a[i] > b[i]) return 1
      }
      return 0
    }
  }

  function reasonsFor (pool, ind, profile) {
    var reasons = []
    if (pool === 'A') {
      if (ind.maxDrawdown != null) reasons.push('最大回撤 ' + ind.maxDrawdown.toFixed(1) + '%，处于稳定型上限 ' + profile.stableMaxDD + '% 以内')
      if (ind.volatility != null) reasons.push('年化波动 ' + (ind.volatility * 100).toFixed(1) + '%')
      reasons.push('历史样本完整、当前开放申购')
    } else if (pool === 'B') {
      if (ind.return1y != null) reasons.push('近一年收益 ' + ind.return1y.toFixed(2) + '%')
      if (ind.return3y != null) reasons.push('近三年收益 ' + ind.return3y.toFixed(2) + '%')
      if (ind.maxDrawdown != null) reasons.push('最大回撤 ' + ind.maxDrawdown.toFixed(1) + '%，处于均衡型上限 ' + profile.balancedMaxDD + '% 以内')
    } else {
      reasons.push('波动与回撤较高，归入波段观察；历史样本完整且开放申赎，交易可行性可核对')
      if (ind.maxDrawdown != null) reasons.push('最大回撤 ' + ind.maxDrawdown.toFixed(1) + '%，需自行承担较大波动')
    }
    if (ind.ongoingFee != null) reasons.push('运作年费 ' + (ind.ongoingFee * 100).toFixed(2) + '%')
    return reasons
  }

  function risksFor (pool, ind) {
    var risks = []
    if (ind.maxDrawdown != null && ind.maxDrawdown > 30) risks.push('历史回撤偏大，净值波动可能显著')
    if (ind.volatility != null && ind.volatility > 0.25) risks.push('年化波动较高')
    if (ind.holdingsWeightSum != null && ind.holdingsWeightSum > 105) risks.push('披露持仓合计异常，穿透口径需核对')
    if (ind.managerChange == null) risks.push('经理 / 策略变动字段未获取，需人工核对公告')
    if (ind.group === 'defensive' && ind.category === 'gold') risks.push('黄金联接受金价与汇率影响，不等同于稳健存款')
    risks.push('历史表现不代表未来收益；不承诺保本')
    return risks
  }

  function shareClassKey (name) {
    if (!name) return null
    return String(name).replace(/[A-Z]$/, '').trim()
  }

  function regionOf (f) {
    var name = String((f && f.name) || '')
    if (f && f.category === 'qdii') return { value: '海外/QDII', inferred: true }
    if (f && f.category === 'gold') return { value: '黄金/商品', inferred: true }
    if (/香港|港股|恒生|港股通/.test(name)) return { value: '港股', inferred: true }
    if (f && f.category && ['bond', 'money', 'equity', 'index', 'mix'].indexOf(f.category) >= 0) return { value: '境内', inferred: true }
    return { value: 'unknown', inferred: false }
  }

  function screenPool (funds, histories, opts) {
    histories = histories || {}
    opts = opts || {}
    var list = Array.isArray(funds) ? funds : Object.values(funds || {})
    var profile = Object.assign({
      sample: true,
      stableMaxDD: 10,
      balancedMaxDD: 30,
      minSample: 252
    }, opts.profile || {})

    var pools = { A: [], B: [], C: [] }
    var excluded = []
    var byCategory = {}, byGroup = {}
    var productKeys = {}

    for (var i = 0; i < list.length; i++) {
      var f = list[i]
      if (!f || !f.code) continue
      var cat = f.category || 'unknown'
      byCategory[cat] = (byCategory[cat] || 0) + 1
      var grp = groupOf(cat)
      byGroup[grp] = (byGroup[grp] || 0) + 1
      var pk = shareClassKey(f.name)
      if (pk) productKeys[pk] = true
      var ind = fundIndicators(f, histories[f.code])
      var elig = eligibility(f, ind, opts)
      var entry = { fund: f, indicators: ind, eligibility: elig }

      if (!elig.eligible) {
        excluded.push({ code: f.code, name: f.name, category: f.category, group: ind.group, reasons: elig.blocked, weak: elig.weak })
        continue
      }

      var dd = ind.maxDrawdown
      var positive = ind.return3y != null ? ind.return3y : ind.return1y != null ? ind.return1y : ind.metricsReturn
      var pool = null

      if (ind.group === 'defensive') {
        pool = dd != null && dd <= profile.stableMaxDD ? 'A' : 'C'
      } else if (ind.group === 'growth') {
        var ddOk = dd == null || dd <= profile.balancedMaxDD
        if (ddOk && (positive == null || positive >= 0)) pool = 'B'
        else pool = 'C'
      } else {
        excluded.push({ code: f.code, name: f.name, category: f.category, group: ind.group, reasons: ['类别暂不纳入常规池'], weak: elig.weak })
        continue
      }

      if (pool === 'C' && ind.dataQuality.sampleCount < profile.minSample) {
        excluded.push({ code: f.code, name: f.name, category: f.category, group: ind.group, reasons: ['样本不足 ' + profile.minSample + ' 个交易日，波段可行性无法验证'], weak: elig.weak })
        continue
      }

      var reasonsIn = reasonsFor(pool, ind, profile)
      var risks = risksFor(pool, ind)
      pools[pool].push(Object.assign({}, entry, { pool: pool, reasonsIn: reasonsIn, risks: risks }))
    }

    pools.A.sort(compare('A'))
    pools.B.sort(compare('B'))
    pools.C.sort(compare('C'))

    var validCount = list.filter(function (f) { return f && f.code }).length
    var uniqueProducts = Object.keys(productKeys).length
    return {
      version: SCREEN_VERSION,
      asOf: opts.asOf || null,
      sampleParams: profile.sample,
      profile: profile,
      inventory: {
        rawCount: validCount,
        uniqueProducts: uniqueProducts,
        byCategory: byCategory,
        byGroup: byGroup,
        shareClassNote: 'uniqueProducts 为按名称末尾 A/C/E 份额字母归并后的产品数；A/C 配对表未提供，归并结果仅供参考'
      },
      pools: pools,
      excluded: excluded,
      note: '候选仅为研究参考，不构成买入建议；收益为披露口径历史值，未计入未来申赎费用与市场变化。'
    }
  }

  function overlapMatrix (rows) {
    var items = rows.map(function (r) {
      var keys = (r.fund.holdings && r.fund.holdings.items || []).map(function (x) { return x.key }).filter(Boolean)
      return { code: r.indicators.code, keys: keys }
    })
    var out = []
    for (var i = 0; i < items.length; i++) {
      for (var j = i + 1; j < items.length; j++) {
        var a = items[i], b = items[j]
        var common = a.keys.filter(function (k) { return b.keys.indexOf(k) >= 0 })
        if (!common.length) continue
        out.push({
          a: a.code, b: b.code, common: common,
          aShare: Math.round(common.length / Math.max(a.keys.length, 1) * 100) / 100,
          bShare: Math.round(common.length / Math.max(b.keys.length, 1) * 100) / 100
        })
      }
    }
    return out
  }

  function correlation (histA, histB) {
    var ra = {}; historyReturns(histA).forEach(function (x) { ra[x.d] = x.r })
    var rb = {}; historyReturns(histB).forEach(function (x) { rb[x.d] = x.r })
    var days = Object.keys(ra).filter(function (d) { return d in rb })
    if (days.length < 30) return { value: null, sample: days.length }
    var xs = days.map(function (d) { return ra[d] }), ys = days.map(function (d) { return rb[d] })
    var mx = xs.reduce(function (s, v) { return s + v }, 0) / xs.length
    var my = ys.reduce(function (s, v) { return s + v }, 0) / ys.length
    var num = 0, dx = 0, dy = 0
    for (var i = 0; i < xs.length; i++) {
      num += (xs[i] - mx) * (ys[i] - my)
      dx += (xs[i] - mx) * (xs[i] - mx); dy += (ys[i] - my) * (ys[i] - my)
    }
    if (dx <= 0 || dy <= 0) return { value: null, sample: days.length }
    return { value: num / Math.sqrt(dx * dy), sample: days.length }
  }

  function industryConcentration (rows) {
    var map = {}
    rows.forEach(function (r) {
      (r.fund.holdings && r.fund.holdings.items || []).forEach(function (x) {
        var k = x.industry && x.industry !== '--' ? x.industry : '行业未披露'
        map[k] = (map[k] || 0) + (Number(x.weight) || 0)
      })
    })
    var total = Object.keys(map).reduce(function (s, k) { return s + map[k] }, 0)
    var industries = Object.keys(map).map(function (name) {
      var weight = map[name]
      return { name: name, weight: Math.round(weight * 100) / 100, pct: total > 0 ? Math.round(weight / total * 1000) / 10 : null }
    }).sort(function (a, b) { return b.weight - a.weight })
    return { industries: industries, totalWeight: Math.round(total * 100) / 100 }
  }

  function diversify (rows) {
    var count = function (key) {
      var m = {}
      rows.forEach(function (r) {
        var v = r[key] || 'unknown'
        m[v] = (m[v] || 0) + 1
      })
      return Object.keys(m).map(function (name) {
        var c = m[name]
        return { name: name, count: c, pct: rows.length ? Math.round(c / rows.length * 1000) / 10 : null }
      }).sort(function (a, b) { return b.count - a.count })
    }
    return {
      byGroup: count('group'),
      byCategory: count('category'),
      byRegion: count('region'),
      note: '地域标签由类别与名称关键词推断，非官方披露地域；风格分组为大类映射，不等同于基金合同风格。'
    }
  }

  function compareReason (pool, entry, benchmark) {
    if (!benchmark) return '同池候选数量不足'
    var a = sortKey(entry.indicators, pool), b = sortKey(benchmark.indicators, pool)
    return a.join(',') === b.join(',') ? '指标接近，按同序排序在后' : '关键指标排序靠后'
  }

  function buildPortfolio (screen, opts) {
    opts = opts || {}
    var quota = Object.assign({ A: [2, 3], B: [3, 4], C: [1, 2], total: [6, 8] }, opts.quota || {})
    var picked = []
    var pickedKeys = {}
    var alternatives = {}

    ;['A', 'B', 'C'].forEach(function (pool) {
      var list = screen.pools[pool]
      var lim = quota[pool]
      var take = Math.min(lim[1], list.length)
      var alts = []
      list.slice(0, take).forEach(function (entry) {
        var key = shareClassKey(entry.indicators.name)
        if (key && pickedKeys[key]) {
          alts.push({ code: entry.indicators.code, name: entry.indicators.name, reason: '同一基金的不同份额，未重复计入组合；A/C 份额选择需结合预期持有期与实际费率' })
          return
        }
        picked.push(entry)
        if (key) pickedKeys[key] = true
      })
      list.slice(take).forEach(function (e) {
        alts.push({ code: e.indicators.code, name: e.indicators.name, reason: '同池未入选：' + compareReason(pool, e, list[take - 1]) })
      })
      alternatives[pool] = alts
    })

    if (picked.length > quota.total[1]) {
      var byPool = function (p) { return picked.filter(function (x) { return x.pool === p }) }
      var excess = picked.length - quota.total[1]
      while (excess > 0 && byPool('C').length > quota.C[0]) { picked.pop(); excess-- }
      while (excess > 0 && byPool('B').length > quota.B[0]) {
        var lastB = byPool('B')[byPool('B').length - 1]
        picked.splice(picked.indexOf(lastB), 1); excess--
      }
    }

    var rows = picked.map(function (e) {
      var region = regionOf(e.fund)
      return {
        code: e.indicators.code,
        name: e.indicators.name,
        role: e.pool === 'A' ? '稳定' : e.pool === 'B' ? '核心均衡' : '波段',
        pool: e.pool,
        group: e.indicators.group,
        category: e.indicators.category,
        region: region.value,
        regionInferred: region.inferred,
        indicators: e.indicators,
        reasonsIn: e.reasonsIn,
        risks: e.risks,
        alternatives: alternatives[e.pool]
      }
    })

    var diversification = diversify(rows)
    var overlap = overlapMatrix(picked)
    var histories = opts.histories || {}
    var corr = []
    for (var i = 0; i < rows.length; i++) {
      for (var j = i + 1; j < rows.length; j++) {
        var c = correlation(histories[rows[i].code], histories[rows[j].code])
        corr.push(Object.assign({ a: rows[i].code, b: rows[j].code }, c))
      }
    }
    var industry = industryConcentration(picked)

    var notes = []
    if (rows.length < quota.total[0]) notes.push('候选不足 ' + quota.total[0] + ' 只，按现有合格候选少选，未强行凑数。')
    if (overlap.some(function (o) { return o.aShare >= 0.5 || o.bShare >= 0.5 })) notes.push('存在披露证券高度重叠，组合分散度需人工核对。')
    if (industry.industries.some(function (x) { return x.pct != null && x.pct > 40 })) notes.push('披露行业集中，单一行业暴露偏高。')
    ;['byCategory', 'byRegion', 'byGroup'].forEach(function (dim) {
      var top = diversification[dim][0]
      if (top && top.pct != null && top.pct > 60) notes.push('组合' + (dim === 'byCategory' ? '类别' : dim === 'byRegion' ? '地域' : '风格') + '高度集中于 ' + top.name + '（' + top.count + '/' + rows.length + '），同类风险重复配置，需人工核对。')
    })

    return {
      version: SCREEN_VERSION,
      asOf: screen.asOf,
      sampleParams: screen.sampleParams,
      selected: rows,
      alternatives: alternatives,
      overlap: overlap,
      correlation: corr,
      industry: industry,
      diversification: diversification,
      notes: notes,
      execution: { autoExecute: false, warning: '本组合仅为研究候选，不自动申赎；风险参数为示例设置，可由用户编辑后重算。' }
    }
  }

  function shareClassFit (fees, holdingDays) {
    if (!fees) return { available: false, reason: '缺费率资料，无法比较份额类型' }
    var days = Number(holdingDays)
    if (!Number.isFinite(days) || days < 0) return { available: false, reason: '持有期未提供或无效' }
    var redemption = matchBand(fees.redemption, days)
    var ongoing = ongoingFees(fees)
    return {
      available: true,
      holdingDays: days,
      redemptionRate: redemption,
      ongoingFee: ongoing,
      unlockDate: null,
      note: 'A/C 份额的申购费与销售服务费配对资料缺失；长期持有通常 C 类无申购费但销售服务费按日计提，短期持有需对照具体档位，不能一概认为某类更便宜。'
    }
  }

  return {
    SCREEN_VERSION: SCREEN_VERSION,
    version: SCREEN_VERSION,
    groupOf: groupOf,
    parseRate: parseRate,
    ongoingFees: ongoingFees,
    historyReturns: historyReturns,
    volatility: volatility,
    drawdownRecovery: drawdownRecovery,
    fundIndicators: fundIndicators,
    eligibility: eligibility,
    screenPool: screenPool,
    overlapMatrix: overlapMatrix,
    correlation: correlation,
    industryConcentration: industryConcentration,
    diversify: diversify,
    shareClassKey: shareClassKey,
    regionOf: regionOf,
    buildPortfolio: buildPortfolio,
    shareClassFit: shareClassFit
  }
})()
