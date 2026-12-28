/*!
 * 访客氛围特效统一控制器（对齐参考站 7 档开关，默认仅萤火虫生效）
 * ------------------------------------------------------------------
 * 由 window.BikoBeauty.read().effects 驱动，订阅 localStorage 变化与
 * pjax:complete，所有特效层一律 pointer-events:none，避免遮挡点击；
 * 首页 dashboard 有 #biko-dash-veil(z-index:2) 与 .dash-card(z-index:110)，
 * 因此背景类特效固定 z-index:3（在遮罩之上、卡片之下），
 * 交互类特效（涟漪/听话鼠标）z-index:1200 但 pointer-events:none，
 * 低于灵动岛/抽屉(1250+)，杜绝叠层与层级冲突。
 */
;(function () {
  'use strict'
  if (window.__BIKO_EFFECTS__) return
  window.__BIKO_EFFECTS__ = true

  var B = window.BikoBeauty
  if (!B) return

  var LAYER_ID = 'biko-effects-layer'
  var layer = null
  var timers = []
  var fxListeners = []
  var rafId = 0
  var state = {}

  function clearAll () {
    timers.forEach(clearInterval)
    timers = []
    fxListeners.forEach(function (item) {
      item[3].removeEventListener(item[0], item[1], item[2])
    })
    fxListeners = []
    if (rafId) cancelAnimationFrame(rafId)
    rafId = 0
    if (layer) layer.innerHTML = ''
  }

  function ensureLayer () {
    if (layer && layer.isConnected) return layer
    layer = document.getElementById(LAYER_ID)
    if (!layer) {
      layer = document.createElement('div')
      layer.id = LAYER_ID
      layer.setAttribute('aria-hidden', 'true')
      document.body.appendChild(layer)
    }
    return layer
  }

  function on (target, type, fn, opts) {
    if (!target) return
    target.addEventListener(type, fn, opts)
    fxListeners.push([type, fn, opts, target])
  }

  function isNight () { return document.documentElement.getAttribute('data-theme') === 'dark' }
  function reduced () { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches }

  /* 1. 星空特效（夜间） */
  function mountStars (root) {
    if (reduced()) return
    var box = document.createElement('div')
    box.className = 'biko-fx biko-fx-stars'
    var n = 42
    var html = ''
    for (var i = 0; i < n; i++) {
      html += '<i style="--sx:' + (Math.random() * 100).toFixed(1) + '%;--sy:' + (Math.random() * 100).toFixed(1) +
        '%;--sd:' + (1.5 + Math.random() * 3).toFixed(1) + 's;--so:' + (0.3 + Math.random() * 0.6).toFixed(2) + '"></i>'
    }
    box.innerHTML = html
    root.appendChild(box)
  }

  /* 2. 霓虹彩灯（夜间） */
  function mountNeon (root) {
    if (reduced()) return
    var box = document.createElement('div')
    box.className = 'biko-fx biko-fx-neon'
    root.appendChild(box)
  }

  /* 3. 雪花特效（白天，底部薄积雪） */
  function mountSnow (root) {
    if (reduced()) return
    var box = document.createElement('div')
    box.className = 'biko-fx biko-fx-snow'
    var html = '<div class="biko-fx-snow-ground"></div>'
    for (var i = 0; i < 28; i++) {
      html += '<i style="--fx:' + (Math.random() * 100).toFixed(1) + '%;--fd:' + (6 + Math.random() * 8).toFixed(1) +
        's;--fde:' + (Math.random() * 5).toFixed(1) + 's;--fs:' + (3 + Math.random() * 4).toFixed(1) + 'px"></i>'
    }
    box.innerHTML = html
    root.appendChild(box)
  }

  /* 4. 萤火虫微光（默认开启） */
  function mountFireflies (root) {
    if (reduced()) return
    var box = document.createElement('div')
    box.className = 'biko-fx biko-fx-fireflies'
    var html = ''
    for (var i = 0; i < 26; i++) {
      html += '<i style="--px:' + (Math.random() * 100).toFixed(1) + '%;--py:' + (Math.random() * 100).toFixed(1) +
        '%;--pd:' + (4 + Math.random() * 6).toFixed(1) + 's;--pde:' + (Math.random() * 4).toFixed(1) +
        's;--ps:' + (3 + Math.random() * 4).toFixed(1) + 'px"></i>'
    }
    box.innerHTML = html
    root.appendChild(box)
  }

  /* 5. 猫咪挂件（右下角，pointer-events:none 不挡下功能区） */
  function mountCat (root) {
    var box = document.createElement('div')
    box.className = 'biko-fx biko-fx-cat'
    box.textContent = '🐱'
    root.appendChild(box)
  }

  /* 6. 听话鼠标（光点跟随） */
  function mountMouse (root) {
    if (reduced()) return
    var dot = document.createElement('div')
    dot.className = 'biko-fx biko-fx-mouse'
    root.appendChild(dot)
    on(document, 'pointermove', function (e) {
      dot.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)'
      dot.classList.add('is-on')
    }, { passive: true })
    on(document, 'pointerleave', function () { dot.classList.remove('is-on') })
  }

  /* 7. 点击涟漪 */
  function mountRipple (root) {
    if (reduced()) return
    on(document, 'click', function (e) {
      var r = document.createElement('span')
      r.className = 'biko-fx-ripple'
      r.style.left = e.clientX + 'px'
      r.style.top = e.clientY + 'px'
      root.appendChild(r)
      setTimeout(function () { if (r.parentNode) r.parentNode.removeChild(r) }, 700)
    })
  }

  function sync () {
    var s = B.read()
    var fx = s.effects || B.EFFECT_DEFAULTS
    var key = JSON.stringify([fx, document.documentElement.getAttribute('data-theme')])
    if (state.key === key) return
    state.key = key
    clearAll()
    var root = ensureLayer()
    root.className = 'biko-effects-layer'
    if (fx.universe && isNight()) mountStars(root)
    if (fx.neon && isNight()) mountNeon(root)
    if (fx.snow && !isNight()) mountSnow(root)
    if (fx.fireflies) mountFireflies(root)
    if (fx.cat) mountCat(root)
    if (fx.mouse) mountMouse(root)
    if (fx.ripple) mountRipple(root)
  }

  // 状态变更监听（永久）+ 主题变化 + Pjax
  window.addEventListener('storage', function (e) { if (e.key === B.KEY) sync() })
  if (window.MutationObserver) {
    var obs = new MutationObserver(sync)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  }
  document.addEventListener('pjax:complete', function () { setTimeout(sync, 60) })
  document.addEventListener('DOMContentLoaded', sync)
  if (document.readyState !== 'loading') sync()

  window.BikoEffects = { sync: sync }
})()
