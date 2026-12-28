/*!
 * 分享本页：文章页可视化分享卡片弹窗
 *
 * 做什么：
 *   在文章页 #post-info 内注入一个「分享本页」按钮，点击弹出带封面/标题/
 *   摘要/链接的分享卡片，可复制链接、复制分享文案，或调系统原生分享。
 *   与右键菜单「复制本文地址」（rightmenu.js）、sharejs 社交分享、
 *   构建期 og-card.js 互补，不重复造分享海报。
 *
 * 为什么独立脚本 + defer（非 data-pjax）：
 *   与 rightmenu.js / home_dashboard.js 同理，脚本幂等、事件委托到 document，
 *   只绑一次；监听 pjax:complete 在换页后重新注入按钮即可，避免重复绑定。
 *
 * 数据来源：全部来自当前页已有的 <meta>/<h1>，零额外接口、零外部依赖。
 */
;(function () {
  'use strict'

  if (window.__BIKO_POST_SHARE__) return
  window.__BIKO_POST_SHARE__ = true

  var CLOSE_ATTR = 'data-share-close'
  var TRIGGER_ATTR = 'data-share-open'

  function toast (msg, opts) {
    if (window.BikoFeedback && window.BikoFeedback.show) window.BikoFeedback.show(msg, opts)
  }

  function meta (selector) {
    var el = document.querySelector(selector)
    return el ? (el.getAttribute('content') || '').trim() : ''
  }

  function legacyCopy (text) {
    try {
      var ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;'
      document.body.appendChild(ta)
      ta.select()
      var ok = document.execCommand('copy')
      ta.parentNode.removeChild(ta)
      return ok
    } catch (e) { return false }
  }

  function copy (text, okMsg) {
    var done = function () { toast(okMsg) }
    var fail = function () { toast('复制失败，请手动复制', { kind: 'error' }) }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text) ? done() : fail() })
    } else {
      legacyCopy(text) ? done() : fail()
    }
  }

  function pageInfo () {
    var h1 = document.querySelector('h1.post-title')
    var title = (h1 && (h1.getAttribute('data-full-title') || h1.getAttribute('aria-label'))) ||
      meta('meta[property="og:title"]') || document.title || ''
    var desc = meta('meta[name="description"]') || meta('meta[property="og:description"]') || ''
    var og = meta('meta[property="og:image"]')
    var cover = '/img/banner.jpg'
    if (og) {
      try { cover = new URL(og, location.origin).pathname || cover } catch (e) { /* 用默认封面 */ }
    }
    // 去掉调试参数与锚点，保留干净的规范链接
    var url = location.origin + location.pathname
    return { title: title.trim(), desc: desc.trim(), cover: cover, url: url }
  }

  function ensureTrigger () {
    var info = document.getElementById('post-info')
    if (!info || info.querySelector('[' + TRIGGER_ATTR + ']')) return
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'post-share-trigger'
    btn.setAttribute(TRIGGER_ATTR, '')
    btn.setAttribute('aria-label', '分享本页')
    btn.setAttribute('title', '分享本页')
    btn.innerHTML = '<i class="fas fa-share-nodes" aria-hidden="true"></i><span>分享本页</span>'
    info.appendChild(btn)
  }

  function ensureDialog () {
    if (document.getElementById('post-share')) return document.getElementById('post-share')
    var box = document.createElement('div')
    box.id = 'post-share'
    box.className = 'post-share'
    box.hidden = true
    box.innerHTML =
      '<div class="post-share__mask" ' + CLOSE_ATTR + '></div>' +
      '<div class="post-share__dialog" role="dialog" aria-modal="true" aria-label="分享本页">' +
        '<div class="post-share__head"><span>分享本页</span>' +
          '<button type="button" class="post-share__x" ' + CLOSE_ATTR + ' aria-label="关闭"><i class="fas fa-xmark" aria-hidden="true"></i></button>' +
        '</div>' +
        '<div class="post-share__card">' +
          '<div class="post-share__cover"><img alt="" width="640" height="360" loading="lazy"></div>' +
          '<div class="post-share__body">' +
            '<div class="post-share__brand"><i class="fas fa-compass" aria-hidden="true"></i>鸭喵屋 · biko-duckyo</div>' +
            '<div class="post-share__title"></div>' +
            '<div class="post-share__desc"></div>' +
            '<div class="post-share__url"></div>' +
          '</div>' +
        '</div>' +
        '<div class="post-share__actions">' +
          '<button type="button" data-share-act="copy"><i class="fas fa-link" aria-hidden="true"></i>复制链接</button>' +
          '<button type="button" data-share-act="copytext"><i class="fas fa-align-left" aria-hidden="true"></i>复制分享文案</button>' +
          '<button type="button" data-share-act="system" hidden><i class="fas fa-arrow-up-from-bracket" aria-hidden="true"></i>系统分享</button>' +
        '</div>' +
      '</div>'
    document.body.appendChild(box)
    return box
  }

  var lastFocus = null
  function open () {
    var box = ensureDialog()
    var info = pageInfo()
    box.querySelector('.post-share__cover img').setAttribute('src', info.cover)
    box.querySelector('.post-share__title').textContent = info.title
    box.querySelector('.post-share__desc').textContent = info.desc
    box.querySelector('.post-share__url').textContent = info.url
    box.querySelector('[data-share-act="system"]').hidden = typeof navigator.share !== 'function'
    lastFocus = document.activeElement
    box.hidden = false
    document.body.classList.add('post-share-open')
    var closeBtn = box.querySelector('.post-share__x')
    if (closeBtn) closeBtn.focus()
  }

  function close () {
    var box = document.getElementById('post-share')
    if (!box || box.hidden) return
    box.hidden = true
    document.body.classList.remove('post-share-open')
    if (lastFocus && lastFocus.isConnected && lastFocus.focus) lastFocus.focus()
  }

  function boot () {
    ensureTrigger()
    ensureDialog()
  }

  document.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return
    if (t.closest('[' + TRIGGER_ATTR + ']')) { e.preventDefault(); open(); return }
    if (t.closest('[' + CLOSE_ATTR + ']')) { e.preventDefault(); close(); return }
    var act = t.closest('[data-share-act]')
    if (!act) return
    e.preventDefault()
    var info = pageInfo()
    var kind = act.getAttribute('data-share-act')
    if (kind === 'copy') {
      copy(info.url, '已复制链接')
    } else if (kind === 'copytext') {
      var text = info.title + '\n' + (info.desc ? info.desc + '\n' : '') + info.url
      copy(text, '已复制分享文案')
    } else if (kind === 'system' && typeof navigator.share === 'function') {
      navigator.share({ title: info.title, text: info.desc, url: info.url })
        .catch(function (err) { if (err && err.name !== 'AbortError') toast('系统分享未完成', { kind: 'error' }) })
    }
  })

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      var box = document.getElementById('post-share')
      if (box && !box.hidden) { e.preventDefault(); close() }
    }
  })

  document.addEventListener('pjax:complete', function () { setTimeout(boot, 60) })
  if (document.readyState !== 'loading') boot()
  else document.addEventListener('DOMContentLoaded', boot)
})()
