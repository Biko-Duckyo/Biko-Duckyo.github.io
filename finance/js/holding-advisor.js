/* ============================================================
 * 持仓操作建议 · 前端纯函数镜像（与 tools/finance/holding-advisor.mjs 同源口径）
 * ------------------------------------------------------------
 * 动作倾向：hold 继续持有 / stop-add 停止加仓 / rebalance 再平衡 /
 *   trim-step 分步减仓 / exit 退出 / conditional-add 附条件补仓。
 * 仅产出建议文本与条件：不写账、不下单、不自动申赎。
 * 缺成本/份额/净值只给受限提示；浮亏不默认补仓，浮盈不默认止盈。
 * ============================================================ */
window.FinanceHoldingAdvisor = (function () {
  'use strict'

  var HOLDING_ADVISOR_VERSION = 'holding-advisor-v1'
  var ACTIONS = {
    hold: '继续持有',
    'stop-add': '停止加仓',
    rebalance: '再平衡（建议）',
    'trim-step': '分步减仓',
    exit: '退出',
    'conditional-add': '附条件补仓'
  }
  var DEFAULTS = { positionCap: 20, drawdownTolerance: -15, addWeightHeadroom: 5 }

  var THESIS = ['holds', 'broken', 'unknown']
  var VALUATION = ['cheap', 'fair', 'expensive', 'unknown']
  var TREND = ['up', 'down', 'flat', 'unknown']
  var PRODUCT = ['stable', 'changed', 'unknown']

  function evidence (field, value, date) {
    var n = Number(value)
    return { field: field, value: Number.isFinite(n) ? n : (value == null ? null : value), date: date || null }
  }
  function num (v) { var n = Number(v); return Number.isFinite(n) ? n : null }

  function profileConfig (profile) {
    var p = profile || {}
    var provided = {
      horizon: p.horizon != null,
      drawdownTolerance: Number.isFinite(Number(p.drawdownTolerance)),
      positionCap: Number.isFinite(Number(p.positionCap)),
      targetWeight: Number.isFinite(Number(p.targetWeight))
    }
    return {
      horizon: p.horizon || null,
      drawdownTolerance: provided.drawdownTolerance ? Number(p.drawdownTolerance) : DEFAULTS.drawdownTolerance,
      positionCap: provided.positionCap ? Number(p.positionCap) : DEFAULTS.positionCap,
      targetWeight: provided.targetWeight ? Number(p.targetWeight) : null,
      example: !provided.positionCap || !provided.drawdownTolerance
    }
  }

  function insufficient (row, reason) {
    return {
      action: null, label: '资料待核对', insufficientData: true,
      basis: reason, dataTime: row.navDate || null, trigger: null,
      invalidation: '补齐净值、成本、份额与行情口径后重新评估。',
      risk: '关键数据缺失，无法形成有效操作建议；勿据此申赎。',
      feeImpact: '赎回费档位与可卖份额未登记，费用影响无法估算。',
      alternative: '不操作：维持现状，待资料补齐后再复核。',
      stopCondition: null, positionCap: null,
      evidence: [evidence('navDate', row.navDate), evidence('priced', row.priced), evidence('cost', row.cost), evidence('shares', row.shares)],
      warnings: ['信息不足时不输出买卖倾向。']
    }
  }

  function describeFee (ctx) {
    var parts = []
    if (num(ctx.redemptionFee) != null) parts.push('当前赎回费率约 ' + (ctx.redemptionFee * 100).toFixed(2) + '%（按持有期档位）')
    if (num(ctx.holdingDays) != null) parts.push('已持有 ' + ctx.holdingDays + ' 天')
    if (ctx.horizon) parts.push('资金使用期限：' + ctx.horizon)
    if (ctx.feeNote) parts.push(ctx.feeNote)
    if (!parts.length) return '赎回费档位与持有期未登记，费用影响需对照基金公告与实际持有天数计算。'
    return parts.join('；') + '。若持有期跨越免费档或资金期限紧张，减仓/退出的实际到账成本需单独核算。'
  }

  function adviseHolding (row, ctx) {
    ctx = ctx || {}
    if (!row || !row.code) return insufficient({ priced: false }, '缺少标的标识。')
    var cfg = profileConfig(ctx.profile)
    var warnings = []

    if (!row.priced || num(row.profitRate) == null || !(num(row.cost) > 0) || !(num(row.shares) > 0)) {
      return insufficient(row, '净值、成本或份额口径不完整，建议受限。')
    }

    var weight = num(ctx.weight) != null ? num(ctx.weight) : 0
    var complete = ctx.complete !== false
    var profitRate = num(row.profitRate)
    var drawdownPct = num(ctx.drawdownPct)
    var thesis = THESIS.indexOf(ctx.thesisStatus) >= 0 ? ctx.thesisStatus : 'unknown'
    var valuation = VALUATION.indexOf(ctx.valuation) >= 0 ? ctx.valuation : 'unknown'
    var trend = TREND.indexOf(ctx.trend) >= 0 ? ctx.trend : 'unknown'
    var product = PRODUCT.indexOf(ctx.productChange) >= 0 ? ctx.productChange : 'unknown'

    var evidenceList = [
      evidence('profitRate', profitRate, row.navDate),
      evidence('weight', weight),
      evidence('thesisStatus', thesis),
      evidence('valuation', valuation),
      evidence('trend', trend),
      evidence('productChange', product)
    ]

    var cap = cfg.positionCap
    var overCap = complete && weight > cap
    var nearCap = complete && weight > cap - DEFAULTS.addWeightHeadroom
    var feeImpact = describeFee(ctx)

    var action = 'hold'
    var basis = [], trigger = [], invalidation = [], risk = []
    var stopCondition = null, addPlan = null

    if (cfg.example) warnings.push('风险参数为示例设置（仓位上限/回撤容忍未由本人提供），结论需按实际承受能力调整。')

    if (thesis === 'broken') {
      if (overCap || product === 'changed') {
        action = 'exit'
        basis.push('原投资逻辑已不成立，且仓位超限或产品已发生变化。')
        trigger.push('投资逻辑复核为 broken；仓位 ' + weight.toFixed(1) + '% 超过上限 ' + cap + '%。')
      } else {
        action = 'trim-step'
        basis.push('原投资逻辑已不成立，建议分步减仓复核，而非一次性清仓。')
        trigger.push('投资逻辑复核为 broken。')
      }
      invalidation.push('逻辑重新成立、产品与仓位口径复核通过后，本减仓倾向解除。')
      risk.push('退出或减仓可能错过后续反弹；分步执行可平滑择时风险，但仍承担继续回落风险。')
    }

    if (product === 'changed' && action === 'hold') {
      basis.push('产品近期发生变动，需复核经理、策略、规模与费率是否仍匹配原逻辑。')
      trigger.push('产品状态标记为 changed。')
      invalidation.push('公告复核确认策略与经理稳定、规模与费率未显著恶化后解除。')
      risk.push('产品变更可能改变风险收益特征，沿用旧逻辑持有存在错配风险。')
      warnings.push('产品变化仅触发复核提醒，不构成自动卖出依据。')
    }

    if (overCap && action === 'hold') {
      action = 'stop-add'
      basis.push('单只占组合 ' + weight.toFixed(1) + '%，超过仓位上限 ' + cap + '%。')
      trigger.push('权重超过提醒线 ' + cap + '%。')
      invalidation.push('占比回落至上限以内，或其余持仓补入后权重被稀释。')
      risk.push('单一标的波动对组合影响放大。')
    }
    if (cfg.targetWeight != null && complete && Math.abs(weight - cfg.targetWeight) > cap * 0.5) {
      basis.push('当前占比 ' + weight.toFixed(1) + '% 与目标配比 ' + cfg.targetWeight + '% 偏离较大，可考虑再平衡。')
      if (action === 'hold') action = 'rebalance'
      trigger.push('权重偏离目标配比超过半档上限。')
      invalidation.push('权重回到目标配比附近后解除。')
    }

    if (profitRate > 0 && valuation === 'expensive' && (overCap || nearCap) && action === 'hold') {
      action = 'trim-step'
      basis.push('估值偏贵且仓位偏高，可分步兑现部分收益；并非因盈利本身触发止盈。')
      trigger.push('估值 expensive 且权重接近/超过上限。')
      invalidation.push('估值回到合理区间或仓位回落至上限以内后解除。')
      risk.push('分步减仓可能降低后续上涨参与度。')
    }

    if (profitRate < 0 && action === 'hold') {
      var canAdd = thesis === 'holds' && (valuation === 'cheap' || valuation === 'fair') &&
        trend !== 'down' && !nearCap && complete
      if (canAdd && !cfg.example) {
        action = 'conditional-add'
        addPlan = { currentWeight: weight, positionCap: cap, maxAddWeight: Math.max(0, cap - weight), note: '补仓后单只权重不得超过仓位上限 ' + cap + '%；仅在下列停止条件未触发时分批进行。' }
        stopCondition = [
          '估值转为 expensive 或趋势转 down',
          '投资逻辑转为 broken',
          '组合回撤超过容忍线 ' + cfg.drawdownTolerance + '%',
          '补仓后权重触及上限 ' + cap + '% 即停止'
        ]
        basis.push('账面浮亏但投资逻辑仍成立、估值不贵、趋势未走弱且仓位有余量，可讨论附条件补仓。')
        trigger.push('仅在估值、趋势、逻辑与仓位条件同时满足时分批补入。')
        invalidation.push('上述任一停止条件触发即停止补仓并重新评估；逻辑 broken 时转入减仓复核。')
        risk.push('补仓会放大单一标的暴露；浮亏可能继续扩大，须预留资金期限与回撤承受空间。')
      } else {
        action = nearCap || overCap ? 'stop-add' : 'hold'
        basis.push('账面浮亏，但条件不足以支持补仓：不摊低成本，先核对逻辑、估值、趋势与仓位。')
        trigger.push(thesis === 'unknown' ? '投资逻辑状态未知' : trend === 'down' ? '趋势走弱' : nearCap ? '仓位接近上限' : '风险参数为示例或口径不完整')
        invalidation.push('逻辑明确成立、估值不贵、趋势企稳且仓位有余量后，再重新评估补仓可行性。')
        risk.push('在逻辑或趋势未确认前补仓，可能加大亏损与集中度。')
        warnings.push('浮亏不代表必须止损，也不代表必须补仓。')
      }
    }

    if (action === 'hold') {
      basis.push('现有信息未触发减仓、再平衡或补仓条件，继续按既定观察线持有。')
      trigger.push('未达到复核阈值。')
      invalidation.push('估值、趋势、逻辑、仓位或产品状态发生变化后重新评估。')
    }

    if (profitRate < 0) warnings.push('浮亏为账面浮动盈亏，非已实现盈亏，亦非组合峰值回撤。')
    if (profitRate > 0) warnings.push('浮盈不自动止盈；是否兑现取决于估值、仓位与资金期限。')
    warnings.push('历史表现不代表未来收益；以上倾向为参考，申赎由本人决策执行。')

    return {
      action: action,
      label: ACTIONS[action],
      insufficientData: false,
      basis: basis.join('；') || '现有口径下继续观察。',
      dataTime: row.navDate || ctx.asOf || null,
      trigger: trigger.join('；') || null,
      invalidation: invalidation.join('；') || '条件解除或口径更新后重评。',
      risk: risk.join('；') || '市场波动可能使持仓继续偏离预期。',
      feeImpact: feeImpact,
      alternative: '不操作：维持当前份额与仓位，按上述触发/失效条件继续观察，待条件明确后再决定。',
      stopCondition: stopCondition,
      addPlan: addPlan,
      positionCap: cap,
      exampleProfile: cfg.example,
      evidence: evidenceList,
      warnings: warnings
    }
  }

  function summarizeHoldings (rows, ctx) {
    ctx = ctx || {}
    var lists = rows.map(function (r) {
      var c = Object.assign({}, ctx, { weight: ctx.weightOf ? ctx.weightOf(r) : 0 })
      return adviseHolding(r, c)
    })
    var byAction = {}
    for (var i = 0; i < lists.length; i++) {
      var k = lists[i].action || 'insufficient'
      ;(byAction[k] = byAction[k] || []).push(lists[i])
    }
    return { version: HOLDING_ADVISOR_VERSION, lists: lists, byAction: byAction }
  }

  return { adviseHolding: adviseHolding, summarizeHoldings: summarizeHoldings, ACTIONS: ACTIONS, DEFAULTS: DEFAULTS, version: HOLDING_ADVISOR_VERSION }
})()
