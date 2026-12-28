/*!
 * BikoMood —— 鸭喵屋状态核心（纯计算 / 零 DOM / 零请求）
 * ==================================================================
 * 五插槽（首页身份带 / 网站信息卡 / 页脚卡、内页公告卡 / 作者卡）共用这一份状态：
 *   1) 四态：😴 睡觉中zzz（23:00–07:00）· 🏖️ 放假摸鱼中（周末+法定节假日）
 *             🐟 上班摸鱼中（工作日 07:00–18:00）· 🎮 下班玩耍中（工作日 18:00–23:00）
 *   2) 去秒到分的「本站已运行」（自 2022，与版权行一致）
 *   3) 随星期变化的签语
 *   4) 距下一个法定假日的倒计时与区间推进度（供日历卡底部方案 A 使用）
 *
 * 放假/调休表内置本地，年份不在表里时只按「周末 = 放假」判断；
 * 通过 subscribe(fn) 订阅状态变化（每秒 tick、页面隐藏暂停、状态变化才通知）。
 * 挂载逻辑见 biko-mood-slots.js，本文件只负责算，不知道自己会挂在哪。
 */
;(function () {
  'use strict'

  if (window.__BIKO_HOME_FOOTER_FUN__) return
  window.__BIKO_HOME_FOOTER_FUN__ = true

  var WEEK_QUOTES = [
    '周一，先从一杯咖啡和一次校准开始 ☕',
    '周二，把复杂的东西拆开看看 🔬',
    '周三，过半了，方向盘握稳 🧭',
    '周四，离周末只差一个实验的距离 🧪',
    '周五，今晚适合放空，也适合写两行代码 🌙',
    '周六，慢一点，把想读的那篇论文读完 📖',
    '周日，给下周的自己留点余地 🐱'
  ]

  /* 本地放假区间（照国务院办公厅公布日期；格式 YYYY-MM-DD）。
     展开成放假日期集合 + 调休补班集合，供 isRestDay 与 nextHoliday 共用。 */
  var HOLIDAY_GROUPS = [
    { name: '元旦', start: '2026-01-01', end: '2026-01-03' },
    { name: '元旦', start: '2027-01-01', end: '2027-01-03' },
    { name: '春节', start: '2026-02-15', end: '2026-02-23' },
    { name: '清明', start: '2026-04-04', end: '2026-04-06' },
    { name: '劳动节', start: '2026-05-01', end: '2026-05-05' },
    { name: '端午', start: '2026-06-19', end: '2026-06-21' },
    { name: '中秋', start: '2026-09-25', end: '2026-09-27' },
    { name: '国庆', start: '2026-10-01', end: '2026-10-07' }
  ]
  var WORKDAYS = [
    '2026-01-04', '2026-02-14', '2026-02-28', '2026-05-09', '2026-09-20', '2026-10-10'
  ]
  var DAY_MAP = {}
  var HOLIDAY_SPANS = []
  HOLIDAY_GROUPS.forEach(function (g) {
    HOLIDAY_SPANS.push({ name: g.name, start: parseDay(g.start), end: parseDay(g.end) })
    forEachDay(g.start, g.end, function (key) { DAY_MAP[key] = 'holiday' })
  })
  WORKDAYS.forEach(function (d) { DAY_MAP[d] = 'workday' })
  HOLIDAY_SPANS.sort(function (a, b) { return a.start - b.start })

  var SITE_START = Date.UTC(2022, 0, 1)
  var MOODS = {
    sleep: { key: 'sleep', emoji: '😴', text: '睡觉中zzz', title: '夜深了，早点休息~' },
    rest: { key: 'rest', emoji: '🏖️', text: '放假摸鱼中', title: '放假啦，光明正大地摸鱼~' },
    work: { key: 'work', emoji: '🐟', text: '上班摸鱼中', title: '上班偷偷摸鱼，别被发现~' },
    play: { key: 'play', emoji: '🎮', text: '下班玩耍中', title: '下班啦，好好放松一下~' }
  }

  var listeners = []
  var ticker = null
  var lastKey = ''

  function pad (n) { return n < 10 ? '0' + n : '' + n }

  function dateKey (d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  }

  function parseDay (s) {
    var p = s.split('-')
    return new Date(+p[0], +p[1] - 1, +p[2]).getTime()
  }

  function forEachDay (startStr, endStr, fn) {
    var t = parseDay(startStr)
    var end = parseDay(endStr)
    while (t <= end) {
      var d = new Date(t)
      fn(dateKey(d))
      t += 86400000
    }
  }

  function isRestDay (d) {
    var mark = DAY_MAP[dateKey(d)]
    if (mark) return mark === 'holiday'
    var day = d.getDay()
    return day === 0 || day === 6
  }

  /* 四态，第一命中即用（与参考站 author-status.js 口径一致） */
  function statusOf (d) {
    var now = d || new Date()
    var h = now.getHours()
    if (h >= 23 || h < 7) return MOODS.sleep
    if (isRestDay(now)) return MOODS.rest
    if (h >= 7 && h < 18) return MOODS.work
    return MOODS.play
  }

  function uptimeText () {
    var sec = Math.floor(Math.max(0, Date.now() - SITE_START) / 1000)
    var years = Math.floor(sec / 31536000); sec -= years * 31536000
    var days = Math.floor(sec / 86400); sec -= days * 86400
    var hours = Math.floor(sec / 3600); sec -= hours * 3600
    var mins = Math.floor(sec / 60)
    return years + ' 年 ' + days + ' 天 ' + pad(hours) + ':' + pad(mins)
  }

  function weekQuote () {
    var d = new Date().getDay() // 周日=0 … 周六=6
    return WEEK_QUOTES[(d + 6) % 7] // 周一对应第 0 条
  }

  /* 距下一个法定假日：返回 { name, days, inHoliday, progress }
     - 今天落在某假期区间内 → inHoliday=true, days=0, progress=1
     - 否则取下一个假期 start，days = 相差整天数，
       progress = 上一段假期结束→本段开始的区间推进度（0~1） */
  function nextHoliday (d) {
    var now = d || new Date()
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    var prevEnd = null
    for (var i = 0; i < HOLIDAY_SPANS.length; i++) {
      var span = HOLIDAY_SPANS[i]
      if (today >= span.start && today <= span.end) {
        return { name: span.name, days: 0, inHoliday: true, progress: 1 }
      }
      if (span.start > today) {
        var spanLen = Math.max(1, span.start - (prevEnd == null ? span.start - 45 * 86400000 : prevEnd))
        var passed = today - (prevEnd == null ? span.start - spanLen : prevEnd)
        var progress = Math.max(0, Math.min(1, passed / spanLen))
        return {
          name: span.name,
          days: Math.round((span.start - today) / 86400000),
          inHoliday: false,
          progress: progress
        }
      }
      prevEnd = span.end
    }
    return { name: '', days: 0, inHoliday: false, progress: 0 }
  }

  function state () {
    var mood = statusOf()
    var holiday = nextHoliday()
    return {
      mood: mood,
      uptime: uptimeText(),
      quote: weekQuote(),
      holiday: holiday,
      restDay: isRestDay(new Date())
    }
  }

  function stateKey (s) {
    return s.mood.key + '|' + s.uptime + '|' + s.quote + '|' + s.holiday.name + '|' + s.holiday.days
  }

  function emit () {
    var s = state()
    var key = stateKey(s)
    if (key === lastKey) return
    lastKey = key
    listeners.forEach(function (fn) {
      try { fn(s) } catch (e) { /* 单个插槽异常不影响其余插槽 */ }
    })
  }

  function subscribe (fn) {
    if (typeof fn !== 'function') return function () {}
    listeners.push(fn)
    if (!ticker) {
      ticker = setInterval(function () { if (!document.hidden) emit() }, 1000)
    }
    try { fn(state()) } catch (e) {}
    return function () {
      listeners = listeners.filter(function (f) { return f !== fn })
      if (!listeners.length && ticker) { clearInterval(ticker); ticker = null }
    }
  }

  window.BikoMood = {
    isRestDay: isRestDay,
    statusOf: statusOf,
    uptimeText: uptimeText,
    weekQuote: weekQuote,
    nextHoliday: nextHoliday,
    state: state,
    subscribe: subscribe,
    MOODS: MOODS
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) emit() })
})()
