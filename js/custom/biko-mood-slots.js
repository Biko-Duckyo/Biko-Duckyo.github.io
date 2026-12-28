/*!
 * biko-mood-slots.js —— 五插槽状态挂载器
 * ==================================================================
 * 订阅 window.BikoMood（home-footer-fun.js），把同一份四态状态分发到：
 *   首页（body.home-dashboard）：
 *     1) 身份带 dash-identity       → 名字/签名下迷你状态胶囊
 *     2) 网站信息卡 dash-siteinfo   → 「当前状态」键值行
 *     3) 页脚卡 #footer             → 星期签语 + 去秒计时 + 两段式徽章（完整版）
 *   内页（有 #aside-content）：
 *     4) 公告卡 card-announcement   → 文末两段式徽章
 *     5) 作者卡 card-info           → 签名下迷你状态胶囊
 *
 * 每个注入节点带 data-biko-mood-slot 属性；sync() 按页面类型互斥卸载另一组，
 * 保证 Pjax 切页/幂等复调不残留、不重复。零 DOM 耦合、零外部请求。
 */
;(function () {
  'use strict'

  if (window.__BIKO_MOOD_SLOTS__) return
  window.__BIKO_MOOD_SLOTS__ = true

  var SLOT = 'data-biko-mood-slot'
  var HOME_SLOTS = ['footer', 'identity', 'siteinfo']
  var ASIDE_SLOTS = ['announcement', 'info']

  function el (tag, cls, text) {
    var node = document.createElement(tag)
    if (cls) node.className = cls
    if (text != null) node.textContent = text
    node.setAttribute(SLOT, '')
    return node
  }

  function ensure (parent, name, tag, cls, insert) {
    if (!parent) return null
    var found = parent.querySelector('[' + SLOT + '="' + name + '"]')
    if (found) return found
    var node = el(tag, cls)
    node.setAttribute(SLOT, name)
    if (insert === 'before') parent.insertBefore(node, parent.firstChild)
    else if (insert === 'after') parent.parentNode.insertBefore(node, parent.nextSibling)
    else parent.appendChild(node)
    return node
  }

  /* 两段式徽章：左「鸭喵屋」，右「emoji + 四态文案」，title 气泡 */
  function badgeMarkup (s) {
    return '<span class="biko-mood-badge__site">鸭喵屋</span>' +
      '<span class="biko-mood-badge__state">' + s.mood.emoji + ' ' + s.mood.text + '</span>'
  }

  function applyBadge (node, s) {
    if (!node) return
    var state = node.querySelector('.biko-mood-badge__state')
    var want = s.mood.emoji + ' ' + s.mood.text
    if (state && state.textContent !== want) state.textContent = want
    if (node.getAttribute('title') !== s.mood.title) node.setAttribute('title', s.mood.title)
  }

  /* --- 首页 1：身份带迷你状态 --- */
  function renderIdentity (s) {
    var meta = document.querySelector('.dash-identity .dash-identity__meta')
    var node = ensure(meta, 'identity', 'span', 'biko-mood-mini biko-mood-mini--identity')
    if (!node) return
    var want = s.mood.emoji + ' ' + s.mood.text
    if (node.textContent !== want) node.textContent = want
    node.setAttribute('title', s.mood.title)
  }

  /* --- 首页 2：网站信息卡「当前状态」行 --- */
  function renderSiteInfo (s) {
    var rows = document.getElementById('dash-siteinfo-rows')
    if (!rows) return
    var row = ensure(rows, 'siteinfo', 'div', 'dash-siteinfo__row')
    if (!row) return
    var key = row.querySelector('.dash-siteinfo__key')
    var val = row.querySelector('.dash-siteinfo__val')
    if (!key) { key = el('span', 'dash-siteinfo__key', '当前状态'); row.appendChild(key) }
    if (!val) { val = el('span', 'dash-siteinfo__val'); row.appendChild(val) }
    var want = s.mood.emoji + ' ' + s.mood.text
    if (val.textContent !== want) val.textContent = want
    row.setAttribute('title', s.mood.title)
  }

  /* --- 首页 3：页脚卡完整版 --- */
  function renderFooter (s) {
    var footer = document.getElementById('footer')
    if (!footer) return
    var box = ensure(footer, 'footer', 'div', 'footer-fun', 'before')
    if (!box) return
    if (!box.querySelector('.footer-fun__text')) {
      var text = el('div', 'footer-fun__text')
      text.removeAttribute(SLOT)
      var week = el('p', 'footer-fun__line ff-week')
      week.removeAttribute(SLOT)
      var up = el('p', 'footer-fun__line')
      up.removeAttribute(SLOT)
      up.innerHTML = '本站已经运行了 <b id="ff-uptime"></b> ❤️'
      text.appendChild(week); text.appendChild(up)
      box.appendChild(text)
    }
    var badge = ensure(box, 'footer-badge', 'span', 'biko-mood-badge')
    badge.setAttribute('role', 'img')
    if (!badge.querySelector('.biko-mood-badge__site')) badge.innerHTML = badgeMarkup(s)
    applyBadge(badge, s)
    var weekEl = box.querySelector('.ff-week')
    if (weekEl && weekEl.textContent !== s.quote) weekEl.textContent = s.quote
    var upEl = box.querySelector('#ff-uptime')
    if (upEl && upEl.textContent !== s.uptime) upEl.textContent = s.uptime
  }

  /* --- 内页 4：公告卡文末徽章 --- */
  function renderAnnouncement (s) {
    var content = document.querySelector('.card-announcement .announcement_content')
    if (!content) return
    var wrap = ensure(content, 'announcement', 'div', 'biko-mood-aside')
    if (!wrap) return
    var badge = ensure(wrap, 'announcement-badge', 'span', 'biko-mood-badge')
    badge.setAttribute('role', 'img')
    if (!badge.querySelector('.biko-mood-badge__site')) badge.innerHTML = badgeMarkup(s)
    applyBadge(badge, s)
  }

  /* --- 内页 5：作者卡签名下状态 --- */
  function renderInfo (s) {
    var desc = document.querySelector('.card-info .author-info-description')
    if (!desc) return
    var node = ensure(desc.parentNode, 'info', 'div', 'biko-mood-mini biko-mood-mini--info')
    if (!node) return
    // 插在签名正下方（site-data 之前），而非卡片末尾
    var siteData = desc.parentNode.querySelector('.site-data')
    if (siteData && node.nextSibling !== siteData) desc.parentNode.insertBefore(node, siteData)
    var want = s.mood.emoji + ' ' + s.mood.text
    if (node.textContent !== want) node.textContent = want
    node.setAttribute('title', s.mood.title)
  }

  function removeSlots (names) {
    names.forEach(function (name) {
      var nodes = document.querySelectorAll('[' + SLOT + '="' + name + '"]')
      for (var i = 0; i < nodes.length; i++) {
        // 带子 key 的徽章在父容器内，父容器删掉即可，避免二次查询遗漏
        if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i])
      }
    })
  }

  function render (s) {
    var isHome = document.body.classList.contains('home-dashboard')
    if (isHome) {
      removeSlots(ASIDE_SLOTS)
      renderFooter(s)
      renderIdentity(s)
      renderSiteInfo(s)
    } else {
      removeSlots(HOME_SLOTS)
      renderAnnouncement(s)
      renderInfo(s)
    }
  }

  function boot () {
    if (!window.BikoMood || typeof window.BikoMood.subscribe !== 'function') {
      setTimeout(boot, 60)
      return
    }
    window.BikoMood.subscribe(render)
    document.addEventListener('pjax:complete', function () { setTimeout(function () { render(window.BikoMood.state()) }, 120) })
    if (typeof MutationObserver !== 'undefined') {
      var obs = new MutationObserver(function () {
        var isHome = document.body.classList.contains('home-dashboard')
        removeSlots(isHome ? ASIDE_SLOTS : HOME_SLOTS)
        render(window.BikoMood.state())
      })
      obs.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    }
  }

  if (document.readyState !== 'loading') boot()
  else document.addEventListener('DOMContentLoaded', boot)
})()
