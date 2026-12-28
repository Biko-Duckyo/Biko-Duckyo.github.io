/* ============================================================
 * Biko · 追番页 UI 组件层（无业务状态、无网络请求、无凭据）
 * ------------------------------------------------------------
 * 供 anime_page.js / anime-cloud.js 共用：
 *   · 片段组件：statusPill / progressBar / progressText / scoreBadge
 *   · 状态组件：skeleton / state / emptyState / errorState
 *   · 反馈组件：toast / confirm / promptSecret
 *   · 封面组件：Cover（多候选回退 + 超时推进 + 首字占位）
 *
 * 约定：所有颜色、圆角、字号、动效均引用 common_layout.css 令牌；
 * 组件只依赖 DOM 与全局配置，可被 jsdom 直接加载测试。
 * ============================================================ */
;(function (global) {
  'use strict'

  var STATUS_LABEL = { watching: '还在看', completed: '已看完' }
  var COVER_TIMEOUT_MS = 20000

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }

  function statusOf(s) { return s === 'completed' ? 'completed' : 'watching' }
  function statusLabel(s) { return STATUS_LABEL[statusOf(s)] || '还在看' }
  function scoreNum(a) { return Number(a && a.score) || 0 }
  function scoreText(a) {
    var n = scoreNum(a)
    return n > 0 ? Number(n).toFixed(1) : '暂无评分'
  }

  function statusPill(status) {
    var s = statusOf(status)
    return '<span class="anime-status-pill s-' + s + '">' + escHtml(STATUS_LABEL[s]) + '</span>'
  }

  function scoreBadge(a) {
    var n = scoreNum(a)
    return n > 0 ? '<span class="anime-score-badge" aria-label="个人评分 ' + n.toFixed(1) + '">★ ' + n.toFixed(1) + '</span>' : ''
  }

  function progressText(a) {
    var total = Number(a && a.eps) || 0
    var watched = Number(a && a.epsWatched) || 0
    if (statusOf(a && a.status) === 'completed') return '已看完' + (total ? ' · ' + total + ' 集' : '')
    if (watched > 0) return '看到第 ' + watched + ' 集' + (total ? ' / ' + total : '')
    return total ? '尚未开始 · 共 ' + total + ' 集' : '尚未开始'
  }

  function progressBar(watched, total, opts) {
    var o = opts || {}
    var t = Number(total) || 0
    var w = Math.max(0, Math.min(t || 0, Number(watched) || 0))
    var pct = t > 0 ? Math.min(100, Math.round(w / t * 100)) : 0
    var label = o.label || ('观看进度 ' + w + ' / ' + t + ' 集')
    return '<div class="anime-progress' + (o.className ? ' ' + escHtml(o.className) : '') + '"'
      + ' role="progressbar" aria-valuemin="0" aria-valuemax="' + t + '" aria-valuenow="' + w + '" aria-label="' + escHtml(label) + '">'
      + '<div class="anime-progress-bar" style="width:' + pct + '%"></div>'
      + '</div>'
  }

  function skeleton(n) {
    var html = ''
    for (var i = 0; i < (Number(n) || 8); i++) {
      html += '<div class="anime-skeleton" aria-hidden="true">'
        + '<div class="sk-cover"></div><div class="sk-line"></div><div class="sk-line short"></div></div>'
    }
    return '<div class="anime-loading-note" role="status" aria-live="polite">正在加载番剧清单…</div>' + html
  }

  /* 统一空态 / 加载态 / 异常态。
   * opts: { tone: 'empty'|'loading'|'error', icon, title, desc, actionLabel, onAction, compact }
   * 返回 DOM 节点；传入 onAction 时自动绑定按钮事件。 */
  function state(opts) {
    var o = opts || {}
    var tone = o.tone || 'empty'
    var el = document.createElement('div')
    el.className = 'anime-state anime-state--' + tone + (o.compact ? ' anime-state--compact' : '')
    el.setAttribute('role', tone === 'error' ? 'alert' : 'status')
    el.innerHTML = '<span class="anime-state-icon" aria-hidden="true">' + escHtml(o.icon || (tone === 'error' ? '!' : '○')) + '</span>'
      + '<h2 class="anime-state-title">' + escHtml(o.title || '') + '</h2>'
      + (o.desc ? '<p class="anime-state-desc">' + escHtml(o.desc) + '</p>' : '')
      + (o.actionLabel ? '<button type="button" class="anime-state-action">' + escHtml(o.actionLabel) + '</button>' : '')
    if (o.actionLabel && typeof o.onAction === 'function') {
      el.querySelector('.anime-state-action').addEventListener('click', o.onAction)
    }
    return el
  }

  function emptyState(title, desc, actionLabel, onAction) {
    return state({ tone: 'empty', icon: '◇', title: title, desc: desc, actionLabel: actionLabel, onAction: onAction })
  }

  function errorState(title, desc, actionLabel, onAction) {
    return state({ tone: 'error', icon: '!', title: title, desc: desc, actionLabel: actionLabel, onAction: onAction })
  }

  /* 轻量反馈条：替代 alert / 静默状态变更；支持「撤销」等一次性动作。 */
  function toast(message, opts) {
    var o = opts || {}
    var doc = document
    var stack = doc.getElementById('animeToastStack')
    if (!stack) {
      stack = doc.createElement('div')
      stack.id = 'animeToastStack'
      stack.className = 'anime-toast-stack'
      stack.setAttribute('aria-live', 'polite')
      stack.setAttribute('aria-atomic', 'false')
      doc.body.appendChild(stack)
    }
    var item = doc.createElement('div')
    item.className = 'anime-toast anime-toast--' + (o.type || 'info')
    item.setAttribute('role', o.type === 'error' ? 'alert' : 'status')
    var text = doc.createElement('span')
    text.className = 'anime-toast-text'
    text.textContent = String(message || '')
    item.appendChild(text)
    if (o.actionLabel && typeof o.onAction === 'function') {
      var btn = doc.createElement('button')
      btn.type = 'button'
      btn.className = 'anime-toast-action'
      btn.textContent = o.actionLabel
      btn.addEventListener('click', function () {
        close()
        o.onAction()
      })
      item.appendChild(btn)
    }
    var closeBtn = doc.createElement('button')
    closeBtn.type = 'button'
    closeBtn.className = 'anime-toast-close'
    closeBtn.setAttribute('aria-label', '关闭提示')
    closeBtn.textContent = '×'
    closeBtn.addEventListener('click', close)
    item.appendChild(closeBtn)
    stack.appendChild(item)
    var timer = setTimeout(close, Number(o.duration) || 4200)
    function close() {
      clearTimeout(timer)
      if (!item.isConnected) return
      item.classList.add('is-leaving')
      setTimeout(function () { item.remove() }, 250)
    }
    return close
  }

  function overlayDialog(opts) {
    var o = opts || {}
    return new Promise(function (resolve) {
      var doc = document
      var dialog = doc.createElement('div')
      dialog.className = 'anime-dialog'
      dialog.setAttribute('role', 'dialog')
      dialog.setAttribute('aria-modal', 'true')
      var box = doc.createElement('div')
      box.className = 'anime-dialog-box'
      var title = doc.createElement('h2')
      title.className = 'anime-dialog-title'
      title.textContent = o.title || '请确认'
      box.appendChild(title)
      if (o.message) {
        var msg = doc.createElement('p')
        msg.className = 'anime-dialog-message'
        msg.textContent = o.message
        box.appendChild(msg)
      }
      var input = null
      if (o.input === 'secret') {
        input = doc.createElement('input')
        input.type = 'password'
        input.autocomplete = 'off'
        input.spellcheck = false
        input.className = 'anime-dialog-input'
        input.placeholder = o.placeholder || ''
        input.setAttribute('aria-label', o.title || '输入内容')
        box.appendChild(input)
      }
      var foot = doc.createElement('div')
      foot.className = 'anime-dialog-actions'
      var cancel = doc.createElement('button')
      cancel.type = 'button'
      cancel.className = 'anime-dialog-btn'
      cancel.textContent = o.cancelText || '取消'
      var ok = doc.createElement('button')
      ok.type = 'button'
      ok.className = 'anime-dialog-btn primary'
      ok.textContent = o.confirmText || '确认'
      foot.append(cancel, ok)
      box.appendChild(foot)
      dialog.appendChild(box)
      doc.body.appendChild(dialog)
      var settled = false
      function finish(value) {
        if (settled) return
        settled = true
        doc.removeEventListener('keydown', onKey)
        dialog.remove()
        resolve(value)
      }
      function onKey(e) {
        if (e.key === 'Escape') { e.preventDefault(); finish(null) }
        else if (e.key === 'Enter' && (o.input !== 'secret' || document.activeElement === input)) {
          e.preventDefault(); finish(input ? input.value.trim() : true)
        }
      }
      cancel.addEventListener('click', function () { finish(null) })
      ok.addEventListener('click', function () { finish(input ? input.value.trim() : true) })
      dialog.addEventListener('click', function (e) { if (e.target === dialog) finish(null) })
      doc.addEventListener('keydown', onKey)
      ;(input || ok).focus()
    })
  }

  function confirm(opts) {
    return overlayDialog(opts).then(function (v) { return v === true })
  }

  function promptSecret(opts) {
    return overlayDialog(Object.assign({ input: 'secret' }, opts || {}))
  }

  /* 封面组件：多域名候选顺序回退、加载超时推进、首字渐变占位 */
  var Cover = {
    timeoutMs: COVER_TIMEOUT_MS,
    placeholderDataUri: function (name) {
      var title = (name || '?').trim() || '?'
      var ch = title.charAt(0)
      var h = 0
      for (var i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) >>> 0
      var hue = h % 360
      var c1 = 'hsl(' + hue + ',42%,30%)'
      var c2 = 'hsl(' + ((hue + 30) % 360) + ',46%,17%)'
      var fg = 'hsl(' + hue + ',62%,86%)'
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450">'
        + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
        + '<stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/>'
        + '</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>'
        + '<circle cx="252" cy="76" r="118" fill="rgba(255,255,255,0.06)"/>'
        + '<text x="50%" y="46%" fill="' + fg + '" font-size="76" font-weight="700" text-anchor="middle" dy=".3em">' + escHtml(ch) + '</text>'
        + '<text x="50%" y="63%" fill="rgba(255,255,255,0.55)" font-size="13" text-anchor="middle">封面暂缺</text></svg>'
      return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
    },
    fallback: function (img, name) {
      if (!img || img.dataset.fallbacked) return
      img.dataset.fallbacked = '1'
      img.src = Cover.placeholderDataUri(name || img.alt || '番剧')
    },
    arm: function (img, getCandidates, getName) {
      if (!img) return
      if (img.dataset.timer) { clearTimeout(Number(img.dataset.timer)); img.dataset.timer = '' }
      if (img.__coverOnOk) img.removeEventListener('load', img.__coverOnOk)
      var onOk = function () {
        if (img.dataset.timer) { clearTimeout(Number(img.dataset.timer)); img.dataset.timer = '' }
      }
      img.__coverOnOk = onOk
      img.addEventListener('load', onOk, { once: true })
      img.dataset.timer = String(setTimeout(function () {
        if (!img.isConnected) return
        if (img.naturalWidth > 0 || img.dataset.fbk === '1') return
        Cover.next(img, getCandidates, getName)
      }, Cover.timeoutMs))
    },
    next: function (img, getCandidates, getName) {
      if (!img || img.dataset.fbk === '1') return
      var list = (typeof getCandidates === 'function' ? getCandidates(img.dataset.cid) : getCandidates) || []
      var idx = Number(img.dataset.idx || '0') + 1
      while (idx < list.length) {
        if (list[idx]) {
          img.dataset.idx = String(idx)
          img.src = list[idx]
          Cover.arm(img, getCandidates, getName)
          return
        }
        idx++
      }
      img.dataset.fbk = '1'
      Cover.fallback(img, (typeof getName === 'function' ? getName(img.dataset.cid) : getName) || img.alt || '番剧')
    }
  }

  global.BikoAnimeUI = {
    escHtml: escHtml,
    statusOf: statusOf,
    statusLabel: statusLabel,
    statusPill: statusPill,
    scoreNum: scoreNum,
    scoreText: scoreText,
    scoreBadge: scoreBadge,
    progressText: progressText,
    progressBar: progressBar,
    skeleton: skeleton,
    state: state,
    emptyState: emptyState,
    errorState: errorState,
    toast: toast,
    confirm: confirm,
    promptSecret: promptSecret,
    Cover: Cover
  }
})(window)
