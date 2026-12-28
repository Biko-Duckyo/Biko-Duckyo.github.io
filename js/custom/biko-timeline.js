/*!
 * 旧时光 · 小站建设进程（控制中心内嵌视图）
 * ------------------------------------------------------------------
 * 与美化面板同构：复用 #bss-drawer 这块独立面板，data-mode="timeline"
 * 下隐藏原生头部/导航/随时可用/底栏，仅保留「返回控制面板」按钮。
 * 数据源：/json/timeline.json（构建期从手工维护的 timeline.yml 生成，零运行时外链）。
 */
;(function () {
  'use strict'
  if (window.__BIKO_TIMELINE__) return
  window.__BIKO_TIMELINE__ = true

  var VIEW_ID = 'biko-timeline'
  var view = null
  var cache = null

  function esc (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function create () {
    var drawer = document.getElementById('bss-drawer')
    if (!drawer) return null
    var existing = drawer.querySelector('#' + VIEW_ID)
    if (existing) { view = existing; return view }
    view = document.createElement('section')
    view.id = VIEW_ID
    view.className = 'biko-timeline'
    view.setAttribute('aria-label', '旧时光 · 小站建设进程')
    view.innerHTML =
      '<div class="bt-bar">' +
        '<button type="button" class="bt-back" data-bt-back aria-label="返回控制面板"><i class="fas fa-arrow-left" aria-hidden="true"></i>返回控制面板</button>' +
      '</div>' +
      '<div class="bt-body">' +
        '<div class="bt-head"><p>旧时光</p><h3>小站建设进程</h3><p class="bt-sub">记录每一次迭代，按日期倒序</p></div>' +
        '<div class="bt-filters">' +
          '<input class="bt-search" type="search" placeholder="搜索记录或日期" aria-label="筛选建设进程">' +
          '<select class="bt-period" aria-label="按年月筛选"><option value="">全部年月</option></select>' +
          '<select class="bt-kind" aria-label="按类别筛选"><option value="">全部类别</option></select>' +
          '<button type="button" data-bt-reset>重置</button>' +
        '</div><p class="bt-count" role="status" aria-live="polite"></p>' +
        '<div class="bt-list" id="bt-list"><p class="bt-empty">加载中…</p></div>' +
      '</div>'
    drawer.appendChild(view)
    view.addEventListener('click', function (e) {
      if (e.target.closest('[data-bt-back]')) back()
    })
    view.querySelector('.bt-search').addEventListener('input', render)
    view.querySelectorAll('select').forEach(function (el) { el.addEventListener('change', render) })
    view.querySelector('[data-bt-reset]').addEventListener('click', function () {
      view.querySelectorAll('input,select').forEach(function (el) { el.value = '' })
      render()
      view.querySelector('.bt-search').focus()
    })
    view.addEventListener('click', function (e) {
      if (e.target.closest('[data-bt-retry]')) sync()
    })
    return view
  }

  function textOf (it) {
    return typeof it === 'string' ? it : ((it && it.title) || '') + ' ' + ((it && it.summary) || '')
  }

  function category (it) {
    var m = /^【([^】]+)】/.exec(textOf(it))
    return m ? m[1] : '其他'
  }

  function options () {
    var periods = view.querySelector('.bt-period')
    if (periods.dataset.ready) return
    var kinds = new Set()
    var dates = new Set()
    cache.days.forEach(function (d) {
      dates.add(d.date.slice(0, 4))
      dates.add(d.date.slice(0, 7))
      d.items.forEach(function (it) { kinds.add(category(it)) })
    })
    dates.forEach(function (v) {
      periods.add(new Option(v.length === 4 ? v + ' 年全年' : v.replace('-', ' 年 ') + ' 月', v))
    })
    kinds.forEach(function (v) { view.querySelector('.bt-kind').add(new Option(v, v)) })
    periods.dataset.ready = '1'
  }

  function render () {
    if (!view || !cache) return
    options()
    var kw = view.querySelector('.bt-search').value.trim().toLowerCase()
    var period = view.querySelector('.bt-period').value
    var kind = view.querySelector('.bt-kind').value
    var html = ''
    var days = 0
    var total = 0
    var all = 0
    cache.days.forEach(function (day) {
      all += day.items.length
      if (!day.date.startsWith(period)) return
      var items = day.items.filter(function (it) {
        return (!kind || category(it) === kind) &&
          (!kw || day.date.includes(kw) || textOf(it).toLowerCase().includes(kw))
      })
      if (!items.length) return
      days++
      total += items.length
      html += '<div class="bt-day"><div class="bt-date"><span class="bt-dot"></span><time>' + esc(day.date) + '</time></div><ol class="bt-items">'
      items.forEach(function (it) {
        html += '<li class="bt-item"><span class="bt-tag">' + esc(category(it)) + '</span>' +
          esc(textOf(it).replace(/^【[^】]+】/, '').trim()) + '</li>'
      })
      html += '</ol></div>'
    })
    var filtered = kw || period || kind
    view.querySelector('.bt-count').textContent = (filtered ? '匹配 ' : '共 ') + days + ' 个更新日 · ' + total +
      ' 条记录' + (filtered ? ' / 共 ' + all + ' 条' : ' · 手工维护')
    view.querySelector('#bt-list').innerHTML = html || '<p class="bt-empty">' +
      (filtered ? '没有匹配的记录，请更改筛选条件' : '暂无建设记录') + '</p>'
  }

  var pending = false
  function sync () {
    if (!create()) return
    view.querySelector('[data-bt-back]').focus()
    if (cache) return render()
    if (pending) return
    pending = true
    view.querySelector('#bt-list').textContent = '加载中…'
    fetch('/json/timeline.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return r.json()
    }).then(function (data) {
      if (!data || !Array.isArray(data.days) || !data.days.every(function (d) {
        return d && typeof d.date === 'string' && Array.isArray(d.items)
      })) throw new Error('Invalid timeline')
      cache = data
      render()
    }).catch(function () {
      cache = null
      if (view) view.querySelector('#bt-list').innerHTML = '<p class="bt-empty">建设进程暂不可用 <button type="button" data-bt-retry>重试</button></p>'
    }).finally(function () { pending = false })
  }

  function back () {
    if (window.__bikoShellSample && window.__bikoShellSample.openControls) window.__bikoShellSample.openControls()
    else {
      var drawer = document.getElementById('bss-drawer')
      if (drawer) { drawer.dataset.mode = 'controls'; drawer.classList.remove('bss-timeline-mode') }
    }
  }

  function open () {
    if (!create()) return
    if (window.__bikoShellSample && window.__bikoShellSample.openTimeline) window.__bikoShellSample.openTimeline()
    else {
      var drawer = document.getElementById('bss-drawer')
      if (drawer) { drawer.dataset.mode = 'timeline'; drawer.classList.add('bss-timeline-mode'); drawer.showModal() }
    }
    sync()
  }

  window.BikoTimeline = { open: open, back: back, sync: sync }

  document.addEventListener('pjax:complete', function () { view = null; setTimeout(create, 80) })
  if (document.querySelector('#bss-drawer[open][data-mode="timeline"]')) sync()
  if (document.readyState !== 'loading') create()
  else document.addEventListener('DOMContentLoaded', create)
})()
