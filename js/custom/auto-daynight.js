/*!
 * 自动昼夜（按本地日出日落）· 纯本地 / 零请求 / 手动优先
 * ==================================================================
 * 参考 Fomalhaut aside-calendar.js 的天文日出日落公式 D() 与时区经度回退，
 * 去掉 IP 定位（本站零外链、零密钥），只用本机时区经度 + 默认纬度估算：
 *   - 经度：-getTimezoneOffset()/4（东经为正，UTC+8 → 120°E）
 *   - 纬度：默认 22.5319°N（华南），可在控制面板按需调整
 * 首帧在 head 同步执行（位于主题初始化之后），开启时直接定 data-theme 防闪；
 * 常驻每分钟校准，页面隐藏暂停，跟随 pjax:complete。
 *
 * 手动优先：用户一旦通过齿轮/右键/控制中心手动切主题，写 biko-auto-dn:manual
 * 时间戳并暂停自动覆盖 12 小时（或直接关闭自动昼夜），之后自动逻辑不介入。
 * 默认关闭，尊重本站「手动 / 跟随系统」现状。
 */
;(function () {
  'use strict'

  if (window.__BIKO_AUTO_DAYNIGHT__) return
  window.__BIKO_AUTO_DAYNIGHT__ = true

  var KEY = 'biko-auto-dn'          // 'on' | 'off'
  var MANUAL_KEY = 'biko-dn-manual'  // 手动切换时间戳（ms）
  var MANUAL_HOLD = 12 * 3600 * 1000 // 手动后 12 小时内不自动覆盖
  var FALLBACK_LAT = 22.5319
  var TICK_MS = 60000

  function ls (k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k)
      localStorage.setItem(k, v)
    } catch (e) { return null }
  }

  function enabled () { return ls(KEY) === 'on' }

  function manualHeld () {
    var t = Number(ls(MANUAL_KEY))
    return t > 0 && Date.now() - t < MANUAL_HOLD
  }

  function timezoneLon () { return -(new Date()).getTimezoneOffset() / 4 }

  function sin (deg) { return Math.sin(deg * Math.PI / 180) }

  function julianToDate (j) { return new Date(86400000 * (j - 2440587.5)) }

  /* NOAA 简化日出日落算法（与参考站 aside-calendar.js D() 同口径） */
  function sunTimes (date, lat, lon) {
    var t = Math.ceil((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2000, 0, 1, 12)) / 86400000 + 0.0008) - lon / 360
    var anomalies = (357.5291 + 0.98560028 * t) % 360
    var center = (anomalies + (1.9148 * sin(anomalies) + 0.02 * sin(2 * anomalies) + 0.0003 * sin(3 * anomalies)) + 180 + 102.9372) % 360
    var j = 2451545 + t + 0.0053 * sin(anomalies) - 0.0069 * sin(2 * center)
    var declSin = sin(center) * sin(23.44)
    var declCos = Math.sqrt(1 - declSin * declSin)
    var cosH = (sin(-0.833) - sin(lat) * declSin) / (Math.cos(lat * Math.PI / 180) * declCos)
    if (!isFinite(cosH) || cosH > 1 || cosH < -1) return null
    var halfDay = 180 * Math.acos(cosH) / Math.PI
    return { rise: julianToDate(j - halfDay / 360), set: julianToDate(j + halfDay / 360) }
  }

  function isDayNow (date, lat, lon) {
    var d = date || new Date()
    var times = sunTimes(d, lat == null ? FALLBACK_LAT : lat, lon == null ? timezoneLon() : lon)
    if (!times) return d.getHours() >= 7 && d.getHours() < 19
    return d >= times.rise && d < times.set
  }

  /* 手动切换检测：观察 data-theme 变化，非本脚本触发的即视为手动 */
  var selfChanging = false
  var obs = null
  function watchManual () {
    if (obs || typeof MutationObserver === 'undefined') return
    obs = new MutationObserver(function () {
      if (selfChanging || !enabled()) return
      ls(MANUAL_KEY, String(Date.now()))
      // 手动优先：暂停自动覆盖 12 小时（面板保持开启，但让位给用户选择）
    })
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  }

  function applyTheme (dark) {
    var root = document.documentElement
    var want = dark ? 'dark' : 'light'
    if (root.getAttribute('data-theme') === want) return
    selfChanging = true
    root.setAttribute('data-theme', want)
    var meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', dark ? '#0d1018' : '#f2f5fa')
    document.body && document.body.classList.toggle('DarkMode', dark)
    var icon = document.getElementById('modeicon')
    if (icon) icon.setAttribute('xlink:href', dark ? '#icon-sun' : '#icon-moon')
    if (window.btf) {
      if (dark && window.btf.activateDarkMode) window.btf.activateDarkMode()
      else if (!dark && window.btf.activateLightMode) window.btf.activateLightMode()
      if (window.btf.saveToLocal) window.btf.saveToLocal.set('theme', want, 2)
    }
    // 同步所有主题切换入口的目标语义图标与文案（右键 / 齿轮 / 顶栏）
    if (typeof window.__bikoUpdateModeIcons === 'function') window.__bikoUpdateModeIcons()
    // MutationObserver 是微任务，下一拍清除自标记
    setTimeout(function () { selfChanging = false }, 0)
  }

  function sync () {
    if (!enabled() || manualHeld()) return
    applyTheme(!isDayNow())
  }

  var timer = null
  function boot () {
    sync()
    watchManual()
    if (enabled() && !timer) {
      timer = setInterval(function () { if (!document.hidden) sync() }, TICK_MS)
    }
    if (!enabled() && timer) { clearInterval(timer); timer = null }
  }

  // 首帧同步：主题初始化之后执行，开启时立即定 data-theme 防闪
  sync()
  document.addEventListener('DOMContentLoaded', boot)
  document.addEventListener('pjax:complete', boot)
  document.addEventListener('visibilitychange', function () { if (!document.hidden) sync() })

  window.BikoAutoDayNight = {
    enabled: enabled,
    isDayNow: isDayNow,
    sunTimes: sunTimes,
    sync: sync,
    manualHeld: manualHeld,
    setEnabled: function (on) {
      ls(KEY, on ? 'on' : 'off')
      if (on) ls(MANUAL_KEY, '0')
      boot()
    },
    KEY: KEY,
    MANUAL_KEY: MANUAL_KEY
  }
})()
