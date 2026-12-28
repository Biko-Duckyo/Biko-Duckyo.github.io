/*!
 * 多线路实测延迟与节点参数表（配置驱动，零密钥、可降级）
 * ------------------------------------------------------------------
 * 数据源：/json/lines.json（由 scripts/lines-data.js 从 source/_data/lines.yml 构建）
 * 实测：对每条 online 线路向 /json/deploy.json 发同源/跨域 GET（带 cache-bust），
 *       用 performance.now() 计算 RTT，AbortController 5s 超时；
 *       仅展示真实在线线路，未部署线路如实显示「待部署」。
 * 节点参数：当前线路协议从 PerformanceNavigationTiming.nextHopProtocol 读取，
 *           TLS 版本由服务端/浏览器协商，不虚构未实测数值。
 */
;(function () {
  'use strict'
  if (window.__BIKO_LINE_PROBE__) return
  window.__BIKO_LINE_PROBE__ = true

  var TIMEOUT = 5000

  function esc (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function probe (line) {
    var url = line.url.replace(/\/$/, '') + '/json/deploy.json?_lp=' + Date.now()
    return new Promise(function (resolve) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      var timer = ctrl ? setTimeout(function () { ctrl.abort() }, TIMEOUT) : null
      var t0 = performance.now()
      fetch(url, { cache: 'no-store', mode: 'cors', signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) {
          if (timer) clearTimeout(timer)
          resolve(r.ok ? Math.round(performance.now() - t0) : null)
        })
        .catch(function () {
          if (timer) clearTimeout(timer)
          resolve(null)
        })
    })
  }

  function navProtocol () {
    try {
      var e = performance.getEntriesByType('navigation')[0]
      return (e && e.nextHopProtocol) || '—'
    } catch (err) { return '—' }
  }

  function tlsVersion () {
    // 浏览器不暴露 TLS 具体版本，仅能由协议与连接状态如实标注
    return navProtocol() === '—' ? '—' : '由浏览器与边缘节点协商（当前连接 ' + navProtocol() + '）'
  }

  function render (root, data) {
    var lines = Array.isArray(data.lines) ? data.lines : []
    var online = lines.filter(function (l) { return l.status === 'online' })
    var proto = navProtocol()
    var html = '<div class="lp-kpis">' +
      '<div class="lp-kpi"><span>在线线路</span><b>' + online.length + '</b></div>' +
      '<div class="lp-kpi"><span>配置线路</span><b>' + lines.length + '</b></div>' +
      '<div class="lp-kpi"><span>当前协议</span><b>' + esc(proto) + '</b></div>' +
      '</div>'
    html += '<div class="lp-table-wrap"><table class="lp-table"><thead><tr>' +
      '<th>线路</th><th>域名</th><th>平台</th><th>节点</th><th>角色</th><th>状态</th><th>实测延迟</th>' +
      '</tr></thead><tbody>'
    lines.forEach(function (l) {
      var isOnline = l.status === 'online'
      html += '<tr data-line-id="' + esc(l.id) + '" data-url="' + esc(l.url) + '">' +
        '<td>' + esc(l.name || l.id) + '</td>' +
        '<td><a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.host || l.url) + '</a></td>' +
        '<td>' + esc(l.platform || '—') + '</td>' +
        '<td>' + esc(l.region || '—') + '</td>' +
        '<td>' + (l.role === 'primary' ? '主线路' : '备用线路') + '</td>' +
        '<td><span class="lp-badge ' + (isOnline ? 'is-online' : 'is-standby') + '">' + (isOnline ? '在线' : '待部署') + '</span></td>' +
        '<td class="lp-ms" data-probe>' + (isOnline ? '测量中…' : '—') + '</td>' +
        '</tr>'
    })
    html += '</tbody></table></div>'
    html += '<p class="lp-note">实测延迟 = 浏览器到该线路 <code>/json/deploy.json</code> 的往返耗时（5 秒超时，点击重测）；TLS 协商：' + esc(tlsVersion()) + '。多线路部署：在对应平台绑定同一份构建产物后，在 <code>source/_data/lines.yml</code> 追加条目即可。</p>'
    root.innerHTML = html
    root.querySelector('.lp-note').insertAdjacentHTML('beforebegin', '<button type="button" class="lp-refresh">重新测速</button>')

    function run () {
      root.querySelectorAll('tr[data-line-id]').forEach(function (tr) {
        var cell = tr.querySelector('[data-probe]')
        if (tr.querySelector('.lp-badge').classList.contains('is-standby')) return
        cell.textContent = '测量中…'
        probe({ url: tr.getAttribute('data-url') }).then(function (ms) {
          cell.textContent = ms == null ? '超时' : ms + ' ms'
        })
      })
    }
    root.querySelector('.lp-refresh').addEventListener('click', run)
    run()
  }

  function boot () {
    var root = document.querySelector('#line-probe-root')
    if (!root || root.dataset.bound === '1') return
    root.dataset.bound = '1'
    fetch('/json/lines.json').then(function (r) { return r.ok ? r.json() : null })
      .then(function (data) { if (data) render(root, data); else root.textContent = '线路清单暂不可用' })
      .catch(function () { root.textContent = '线路清单暂不可用' })
  }

  document.addEventListener('pjax:complete', function () { setTimeout(boot, 80) })
  if (document.readyState !== 'loading') boot()
  else document.addEventListener('DOMContentLoaded', boot)
})()
