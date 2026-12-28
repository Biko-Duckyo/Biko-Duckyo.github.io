/*
 * 随笔页 · 知识图谱视图（/archives/?view=graph）
 *
 * 零依赖：原生 Canvas 2D + 自写力导向布局，不引 D3 / ECharts。
 * 数据：/json/post-index.json 每篇的 meta.links（正文站内互链）与 meta.series（同系列）。
 *
 * 结构（createGraph 在容器内生成）：
 *   .ar-gtool   统计 + 复选（正文互链 / 同系列串联 / 隐去孤立点）+ 工具按钮
 *   canvas      画布（拖拽节点 / 拖拽空白平移 / 滚轮缩放 / 单击锁定 / 双击打开）
 *   .ar-gdetail 节点详情卡（DOM 浮层，不是画布内绘制）
 *   .ar-glegend 图例（线型 + 分类色）
 *   .ar-glist   视觉隐藏的文章列表（无障碍与降级）
 *
 * 纯函数 buildGraph / stepSimulation / placeLabels 同时导出给 Node 测试：
 *   require('archives_graph.js') → { buildGraph, stepSimulation, placeLabels, createGraph }
 */
;(function (global) {
  'use strict'

  var TAU = Math.PI * 2
  var GOLDEN = 2.399963229728653

  function clamp (value, min, max) {
    return value < min ? min : value > max ? max : value
  }

  function num (value) {
    return typeof value === 'number' && isFinite(value) ? value : 0
  }

  /* ---------------- 纯函数：构图 ---------------- */

  /**
   * 由 post-index 行构造图数据。
   * @param {Array} posts post-index 行（[path,title,desc,date,updated,thumb,cats,tags,meta]）
   * @param {{showLinks?:boolean, showSeries?:boolean, hideIsolated?:boolean}} options
   */
  function buildGraph (posts, options) {
    var opts = options || {}
    var showLinks = opts.showLinks !== false
    var showSeries = opts.showSeries !== false
    var hideIsolated = !!opts.hideIsolated

    var nodes = []
    var byId = new Map()
    ;(posts || []).forEach(function (p) {
      if (!p || !p[0]) return
      var meta = p[8] || {}
      var parts = meta.titleParts || {}
      var node = {
        id: p[0],
        title: parts.topic || p[1] || '',
        fullTitle: p[1] || '',
        kicker: parts.kicker || '',
        subtitle: parts.subtitle || '',
        desc: p[2] || meta.excerpt || '',
        date: p[3] || 0,
        updated: p[4] || p[3] || 0,
        thumb: p[5] || '',
        cats: p[6] || [],
        tags: p[7] || [],
        meta: meta,
        degree: 0,
        linkOut: 0,
        linkIn: 0,
        seriesPeers: 0,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fixed: false,
        r: 4
      }
      byId.set(node.id, nodes.length)
      nodes.push(node)
    })

    var edges = []
    var edgeKeys = new Set()

    function addEdge (s, t, type) {
      if (s === t) return
      // 同一对节点只去重「同类型」重复边；互链与同系列允许并存（渲染为实线箭头 + 弧状虚线）
      var key = type + '|' + Math.min(s, t) + '|' + Math.max(s, t)
      if (edgeKeys.has(key)) return
      edgeKeys.add(key)
      edges.push({ s: s, t: t, type: type })
      nodes[s].degree++
      nodes[t].degree++
    }

    if (showLinks) {
      nodes.forEach(function (node, i) {
        var links = node.meta.links || []
        links.forEach(function (target) {
          var j = byId.get(target)
          if (j === undefined) return
          // 引用 / 被引按原始链接方向计数（双向互链各算一次），不受去重影响
          node.linkOut++
          nodes[j].linkIn++
          addEdge(i, j, 'link')
        })
      })
    }

    if (showSeries) {
      var groups = new Map()
      nodes.forEach(function (node, i) {
        var series = node.meta.series
        if (!series) return
        if (!groups.has(series)) groups.set(series, [])
        groups.get(series).push(i)
      })
      groups.forEach(function (members) {
        if (members.length < 2) return
        members.sort(function (a, b) { return nodes[a].date - nodes[b].date })
        for (var k = 1; k < members.length; k++) addEdge(members[k - 1], members[k], 'series')
      })
    }

    // 同系列关系统计（仅用于详情卡；与是否绘制虚线无关）
    var seriesMembers = new Map()
    nodes.forEach(function (node) {
      if (!node.meta.series) return
      seriesMembers.set(node.meta.series, (seriesMembers.get(node.meta.series) || 0) + 1)
    })
    nodes.forEach(function (node) {
      node.seriesPeers = node.meta.series ? Math.max(0, (seriesMembers.get(node.meta.series) || 1) - 1) : 0
    })

    var isolated = 0
    nodes.forEach(function (node) { if (!node.degree) isolated++ })

    if (hideIsolated) {
      var keep = []
      var remap = new Map()
      nodes.forEach(function (node, i) {
        if (node.degree > 0) {
          remap.set(i, keep.length)
          keep.push(node)
        }
      })
      nodes = keep
      edges = edges.filter(function (edge) {
        return remap.has(edge.s) && remap.has(edge.t)
      }).map(function (edge) {
        return { s: remap.get(edge.s), t: remap.get(edge.t), type: edge.type }
      })
    }

    nodes.forEach(function (node) {
      node.r = 4 + Math.min(10, node.degree * 1.6)
    })

    var linkCount = 0
    var seriesCount = 0
    edges.forEach(function (edge) {
      if (edge.type === 'link') linkCount++
      else seriesCount++
    })

    return {
      nodes: nodes,
      edges: edges,
      byId: byId,
      stats: { nodes: nodes.length, links: linkCount, series: seriesCount, isolated: isolated }
    }
  }

  /* ---------------- 纯函数：力导向一步 ---------------- */

  function stepSimulation (nodes, edges, alpha, width, height) {
    var n = nodes.length
    if (!n) return
    var repulse = 1400
    var springK = 0.012
    var centerK = 0.008
    var damping = 0.82
    var cx = width / 2
    var cy = height / 2
    var i, j, node

    for (i = 0; i < n; i++) {
      node = nodes[i]
      node._fx = 0
      node._fy = 0
    }

    for (i = 0; i < n; i++) {
      var a = nodes[i]
      for (j = i + 1; j < n; j++) {
        var b = nodes[j]
        var dx = b.x - a.x
        var dy = b.y - a.y
        var d2 = dx * dx + dy * dy
        if (d2 < 1) { dx = (i - j) * 0.5 || 0.5; dy = (j - i) * 0.5 || 0.5; d2 = dx * dx + dy * dy }
        var dist2 = Math.max(d2, 36)
        var f = repulse * alpha / dist2
        var dist = Math.sqrt(d2) || 1
        var ux = dx / dist
        var uy = dy / dist
        a._fx -= ux * f
        a._fy -= uy * f
        b._fx += ux * f
        b._fy += uy * f
      }
    }

    for (i = 0; i < edges.length; i++) {
      var edge = edges[i]
      var s = nodes[edge.s]
      var t = nodes[edge.t]
      if (!s || !t) continue
      var ex = t.x - s.x
      var ey = t.y - s.y
      var elen = Math.sqrt(ex * ex + ey * ey) || 1
      var rest = edge.type === 'series' ? 110 : 96
      var force = (elen - rest) * springK * alpha
      var fx = (ex / elen) * force
      var fy = (ey / elen) * force
      s._fx += fx
      s._fy += fy
      t._fx -= fx
      t._fy -= fy
    }

    for (i = 0; i < n; i++) {
      node = nodes[i]
      node._fx += (cx - node.x) * centerK * alpha
      node._fy += (cy - node.y) * centerK * alpha
      if (!node.fixed) {
        node.vx = (node.vx + node._fx) * damping
        node.vy = (node.vy + node._fy) * damping
        node.x += clamp(node.vx, -60, 60)
        node.y += clamp(node.vy, -60, 60)
        node.x = clamp(node.x, 16, Math.max(16, width - 16))
        node.y = clamp(node.y, 16, Math.max(16, height - 16))
      } else {
        node.vx = 0
        node.vy = 0
      }
      delete node._fx
      delete node._fy
    }
  }

  /* ---------------- 纯函数：标签避让 ---------------- */

  /**
   * 贪心标签布局：只给「度数 ≥ 3 / hover / 选中」的节点打标签，重叠则跳过。
   * @param {Array} nodes 带 x,y,r,degree 的节点
   * @param {{selected?:string, hover?:string, zoom?:number, width?:number, height?:number, measure?:Function}} opts
   * @returns {Array<{node:Object,x:number,y:number}>}
   */
  function placeLabels (nodes, opts) {
    var o = opts || {}
    var zoom = o.zoom === undefined ? 1 : o.zoom
    var width = o.width || 1000
    var measure = typeof o.measure === 'function'
      ? o.measure
      : function (text) { return Math.min(160, String(text || '').length * 12) }
    var selected = o.selected || ''
    var hover = o.hover || ''
    var placed = []
    var boxes = []
    var order = nodes.slice().sort(function (a, b) { return b.degree - a.degree })

    order.forEach(function (node) {
      var isFocus = node.id === selected || node.id === hover
      if (!isFocus) {
        if (zoom < 0.8) return
        if (node.degree < 3) return
      }
      var text = String(node.title || '')
      if (text.length > 16) text = text.slice(0, 15) + '…'
      var w = measure(text) + 10
      var h = 16
      var x = node.x + node.r + 4
      var y = node.y - h / 2
      if (x + w > width - 6) x = Math.max(6, node.x - node.r - 4 - w)
      var box = { x: x, y: y, w: w, h: h }
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i]
        if (box.x < b.x + b.w + 4 && box.x + box.w + 4 > b.x && box.y < b.y + b.h + 2 && box.y + box.h + 2 > b.y) return
      }
      boxes.push(box)
      placed.push({ node: node, x: x, y: y, text: text, focus: isFocus })
    })
    return placed
  }

  /* ---------------- 画布实例 ---------------- */

  function escapeHTML (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function fmtDate (ms) {
    var d = new Date(ms)
    var p = function (n) { return n < 10 ? '0' + n : String(n) }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
  }

  function createGraph (container, options) {
    var opts = Object.assign({
      colorFor: function () { return { fg: '#60646c', bg: '#eef1f5' } },
      labelFor: function (cat) { return cat || '未分类' },
      onOpen: function (path) { window.location.href = path },
      onOptionsChange: function () {},
      options: { showLinks: true, showSeries: true, hideIsolated: false }
    }, options || {})

    var rawPosts = []
    var graph = { nodes: [], edges: [], stats: { nodes: 0, links: 0, series: 0, isolated: 0 } }
    var selectedId = ''
    var hoverId = ''
    var camera = { k: 1, tx: 0, ty: 0 }
    var width = 960
    var height = 560
    var dpr = 1
    var alpha = 0
    var rafId = 0
    var destroyed = false
    var reduced = false
    var dragging = null
    var panning = null
    var pointers = new Map()
    var pinch = null

    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch (e) { reduced = false }

    container.innerHTML =
      '<div class="ar-gtool">' +
        '<div class="ar-gstats" id="ar-gstats"></div>' +
        '<div class="ar-gchecks">' +
          '<label class="ar-gcheck"><input type="checkbox" data-gopt="links"' + (opts.options.showLinks !== false ? ' checked' : '') + '>正文互链</label>' +
          '<label class="ar-gcheck"><input type="checkbox" data-gopt="series"' + (opts.options.showSeries !== false ? ' checked' : '') + '>同系列串联</label>' +
          '<label class="ar-gcheck"><input type="checkbox" data-gopt="isolated"' + (opts.options.hideIsolated ? ' checked' : '') + '>隐去孤立点</label>' +
        '</div>' +
        '<div class="ar-gtools" role="group" aria-label="图谱操作">' +
          '<button type="button" data-gact="zoomout" aria-label="缩小" title="缩小">−</button>' +
          '<button type="button" data-gact="zoomin" aria-label="放大" title="放大">+</button>' +
          '<button type="button" data-gact="reset" aria-label="重置视图" title="重置视图"><i class="fas fa-crosshairs"></i></button>' +
          '<button type="button" data-gact="relayout" aria-label="重新布局" title="重新布局"><i class="fas fa-rotate"></i></button>' +
          '<button type="button" data-gact="fullscreen" aria-label="全屏" title="全屏"><i class="fas fa-expand"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="ar-gstage">' +
        '<canvas class="ar-gcanvas" id="ar-gcanvas" tabindex="0" role="img" aria-label="文章知识图谱：节点为文章，实线为正文互链，虚线为同系列"></canvas>' +
        '<p class="ar-ghint">拖拽节点 · 滚轮缩放 · 单击锁定详情 · 双击阅读全文</p>' +
        '<aside class="ar-gdetail" id="ar-gdetail" hidden></aside>' +
      '</div>' +
      '<div class="ar-glegend" id="ar-glegend"></div>' +
      '<ul class="ar-sr-only" id="ar-glist"></ul>'

    var tool = container.querySelector('.ar-gtool')
    var stage = container.querySelector('.ar-gstage')
    var canvas = container.querySelector('#ar-gcanvas')
    var detail = container.querySelector('#ar-gdetail')
    var legend = container.querySelector('#ar-glegend')
    var statsBox = container.querySelector('#ar-gstats')
    var listBox = container.querySelector('#ar-glist')
    var ctx = null
    try { ctx = canvas.getContext('2d') } catch (e) { ctx = null }
    if (!ctx) {
      // 极旧浏览器 / 无 Canvas 环境：不抛错，由调用方展示提示
      container.innerHTML = '<p class="ar-gempty">当前浏览器不支持 Canvas，请切换到时间轴视图浏览。</p>'
      return {
        update: function () {},
        destroy: function () { container.innerHTML = '' },
        focusNode: function () {},
        resize: function () {},
        getState: function () { return { selectedId: '', stats: { nodes: 0, links: 0, series: 0, isolated: 0 } } }
      }
    }

    function colorOf (node) {
      return opts.colorFor((node.cats && node.cats[0]) || '')
    }

    function nodeById (id) {
      for (var i = 0; i < graph.nodes.length; i++) if (graph.nodes[i].id === id) return graph.nodes[i]
      return null
    }

    function seedPositions (nodes, keep) {
      var cx = width / 2
      var cy = height / 2
      var scale = Math.min(width, height) * 0.035
      nodes.forEach(function (node, i) {
        var prev = keep && keep.get(node.id)
        if (prev) {
          node.x = prev.x
          node.y = prev.y
          node.vx = prev.vx
          node.vy = prev.vy
          node.fixed = prev.fixed
          return
        }
        var radius = scale * Math.sqrt(i + 1)
        node.x = cx + Math.cos(i * GOLDEN) * radius
        node.y = cy + Math.sin(i * GOLDEN) * radius
      })
    }

    function resize () {
      var rect = stage.getBoundingClientRect()
      width = Math.max(280, Math.round(rect.width || 960))
      height = Math.max(360, Math.round(rect.height || 560))
      dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = width + 'px'
      canvas.style.height = height + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function fit () {
      if (!graph.nodes.length) {
        camera = { k: 1, tx: 0, ty: 0 }
        return
      }
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      graph.nodes.forEach(function (n) {
        if (n.x < minX) minX = n.x
        if (n.x > maxX) maxX = n.x
        if (n.y < minY) minY = n.y
        if (n.y > maxY) maxY = n.y
      })
      var spanX = Math.max(60, maxX - minX)
      var spanY = Math.max(60, maxY - minY)
      var pad = 70
      var k = Math.min(1.25, (width - pad * 2) / spanX, (height - pad * 2) / spanY)
      k = clamp(k, 0.4, 1.6)
      camera.k = k
      camera.tx = width / 2 - ((minX + maxX) / 2) * k
      camera.ty = height / 2 - ((minY + maxY) / 2) * k
    }

    function screenOf (node) {
      return { x: node.x * camera.k + camera.tx, y: node.y * camera.k + camera.ty }
    }

    function worldOf (sx, sy) {
      return { x: (sx - camera.tx) / camera.k, y: (sy - camera.ty) / camera.k }
    }

    function hitTest (sx, sy) {
      var best = null
      var bestDist = Infinity
      graph.nodes.forEach(function (node) {
        var p = screenOf(node)
        var dx = p.x - sx
        var dy = p.y - sy
        var radius = Math.max(10, node.r * camera.k + 6)
        var d2 = dx * dx + dy * dy
        if (d2 <= radius * radius && d2 < bestDist) {
          best = node
          bestDist = d2
        }
      })
      return best
    }

    function neighborSet (id) {
      var set = new Set()
      if (!id) return set
      set.add(id)
      graph.edges.forEach(function (edge) {
        var s = graph.nodes[edge.s]
        var t = graph.nodes[edge.t]
        if (!s || !t) return
        if (s.id === id) set.add(t.id)
        if (t.id === id) set.add(s.id)
      })
      return set
    }

    function render () {
      if (destroyed || !ctx) return
      ctx.clearRect(0, 0, width, height)
      var focusId = selectedId || hoverId
      var focus = neighborSet(focusId)
      var dim = focusId ? 0.16 : 1

      graph.edges.forEach(function (edge) {
        var s = graph.nodes[edge.s]
        var t = graph.nodes[edge.t]
        if (!s || !t) return
        var ps = screenOf(s)
        var pt = screenOf(t)
        var hot = focusId && (s.id === focusId || t.id === focusId)
        var fade = focusId && !hot ? dim : 1
        ctx.save()
        ctx.globalAlpha = (hot ? 0.8 : 0.32) * fade
        ctx.strokeStyle = edge.type === 'link' ? '#8b8d98' : '#9aa3af'
        ctx.lineWidth = hot ? 1.6 : 1
        ctx.setLineDash(edge.type === 'series' ? [4, 5] : [])
        ctx.beginPath()
        ctx.moveTo(ps.x, ps.y)
        if (edge.type === 'series') {
          // 同系列虚线走弧线：与同一对节点的正文互链实线并存时仍可辨认
          var mx = (ps.x + pt.x) / 2
          var my = (ps.y + pt.y) / 2
          var nx = -(pt.y - ps.y)
          var ny = pt.x - ps.x
          var nlen = Math.sqrt(nx * nx + ny * ny) || 1
          var bend = Math.min(14, Math.max(6, nlen * 0.12))
          ctx.quadraticCurveTo(mx + (nx / nlen) * bend, my + (ny / nlen) * bend, pt.x, pt.y)
        } else {
          ctx.lineTo(pt.x, pt.y)
        }
        ctx.stroke()
        if (edge.type === 'link' && hot) {
          var ang = Math.atan2(pt.y - ps.y, pt.x - ps.x)
          var ax = pt.x - Math.cos(ang) * (t.r * camera.k + 2)
          var ay = pt.y - Math.sin(ang) * (t.r * camera.k + 2)
          var size = 5
          ctx.setLineDash([])
          ctx.beginPath()
          ctx.moveTo(ax, ay)
          ctx.lineTo(ax - Math.cos(ang - 0.5) * size, ay - Math.sin(ang - 0.5) * size)
          ctx.lineTo(ax - Math.cos(ang + 0.5) * size, ay - Math.sin(ang + 0.5) * size)
          ctx.closePath()
          ctx.fillStyle = '#8b8d98'
          ctx.fill()
        }
        ctx.restore()
      })

      graph.nodes.forEach(function (node) {
        var p = screenOf(node)
        var r = Math.max(2.5, node.r * camera.k)
        var color = colorOf(node).fg
        var fade = focusId && !focus.has(node.id) ? dim : 1
        ctx.save()
        ctx.globalAlpha = fade
        if (node.id === selectedId) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, r + 5, 0, TAU)
          ctx.strokeStyle = color
          ctx.globalAlpha = 0.45 * fade
          ctx.lineWidth = 2
          ctx.stroke()
          ctx.globalAlpha = fade
        }
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, TAU)
        ctx.fillStyle = color
        ctx.fill()
        ctx.lineWidth = node.id === selectedId || node.id === hoverId ? 2 : 1
        ctx.strokeStyle = '#ffffff'
        ctx.stroke()
        ctx.restore()
      })

      ctx.save()
      ctx.font = '12px -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.textBaseline = 'middle'
      var labels = placeLabels(graph.nodes, {
        selected: selectedId,
        hover: hoverId,
        zoom: camera.k,
        width: width,
        height: height,
        measure: function (text) { return ctx.measureText(text).width }
      })
      labels.forEach(function (item) {
        var p = screenOf(item.node)
        var x = item.x * camera.k + camera.tx
        var y = p.y - 8
        ctx.lineWidth = 3.5
        ctx.strokeStyle = 'rgba(255,255,255,0.92)'
        ctx.fillStyle = item.focus ? '#1c2024' : '#3a3f46'
        ctx.strokeText(item.text, x, y)
        ctx.fillText(item.text, x, y)
      })
      ctx.restore()
    }

    function tick () {
      rafId = 0
      if (destroyed) return
      alpha *= 0.985
      stepSimulation(graph.nodes, graph.edges, alpha, width, height)
      render()
      if (alpha > 0.02) rafId = window.requestAnimationFrame(tick)
    }

    function kick (value) {
      alpha = Math.max(alpha, value === undefined ? 0.9 : value)
      if (reduced) {
        for (var i = 0; i < 160; i++) {
          alpha *= 0.985
          stepSimulation(graph.nodes, graph.edges, alpha, width, height)
        }
        alpha = 0
        render()
        return
      }
      if (!rafId) rafId = window.requestAnimationFrame(tick)
    }

    function updateStats () {
      statsBox.innerHTML =
        '<span><b>' + graph.stats.nodes + '</b> 节点</span>' +
        '<span><b>' + graph.stats.links + '</b> 正文互链</span>' +
        '<span><b>' + graph.stats.series + '</b> 系列串联</span>'
    }

    function updateLegend () {
      var seen = new Map()
      graph.nodes.forEach(function (node) {
        var cat = (node.cats && node.cats[0]) || ''
        if (!seen.has(cat)) seen.set(cat, colorOf(node).fg)
      })
      var html = '<span><i class="ar-gline"></i>正文互链</span>' +
        '<span><i class="ar-gline is-dash"></i>同系列串联</span>'
      seen.forEach(function (color, cat) {
        html += '<span><i class="ar-gdot" style="background:' + color + '"></i>' + escapeHTML(opts.labelFor(cat)) + '</span>'
      })
      legend.innerHTML = html
    }

    function updateList () {
      listBox.innerHTML = graph.nodes.map(function (node) {
        return '<li><a href="' + escapeHTML(node.id) + '">' + escapeHTML(node.title) + '</a></li>'
      }).join('')
    }

    function renderDetail () {
      var node = selectedId ? nodeById(selectedId) : null
      if (!node) {
        detail.hidden = true
        detail.innerHTML = ''
        return
      }
      var color = colorOf(node)
      var cat = (node.cats && node.cats[0]) || ''
      var meta = node.meta || {}
      var cover = meta.cover || (String(node.thumb || '').split('?')[0] !== '/img/banner.jpg' ? node.thumb : '')
      var related = []
      graph.nodes.forEach(function (other) {
        if (other.id === node.id) return
        var sameSeries = node.meta.series && other.meta.series === node.meta.series
        var linked = (node.meta.links || []).indexOf(other.id) !== -1 || (other.meta.links || []).indexOf(node.id) !== -1
        if (sameSeries) related.unshift({ node: other, kind: '同系列' })
        else if (linked) related.push({ node: other, kind: '互链' })
      })
      var relHTML = related.slice(0, 6).map(function (item) {
        return '<button type="button" class="ar-grel" data-grel="' + escapeHTML(item.node.id) + '">' + escapeHTML(item.node.title) + '</button>'
      }).join('')
      if (related.length > 6) relHTML += '<span class="ar-grel-more">+' + (related.length - 6) + '</span>'

      detail.innerHTML =
        '<div class="ar-gd-cover' + (cover ? '' : ' is-fallback') + '"' + (cover ? '' : ' style="background:linear-gradient(140deg,' + color.fg + ',#1c2024)"') + '>' +
          (cover ? '<img src="' + escapeHTML(cover) + '" alt="" loading="lazy" decoding="async">' : '<span>' + escapeHTML((node.title || '·').slice(0, 1)) + '</span>') +
          '<button type="button" class="ar-gd-close" data-gact="close" aria-label="关闭详情">×</button>' +
        '</div>' +
        '<div class="ar-gd-meta">' +
          (cat ? '<span class="ar-catpill" style="--cat-color:' + color.fg + ';--cat-bg:' + color.bg + '">' + escapeHTML(cat) + '</span>' : '') +
          '<time class="ar-gd-date">' + fmtDate(node.date) + '</time>' +
        '</div>' +
        (node.kicker ? '<span class="ar-gd-kicker">' + escapeHTML(node.kicker) + '</span>' : '') +
        '<h3 class="ar-gd-title"><a href="' + escapeHTML(node.id) + '" title="' + escapeHTML(node.fullTitle || node.title) + '">' + escapeHTML(node.title) + '</a></h3>' +
        (node.subtitle ? '<p class="ar-gd-subtitle">' + escapeHTML(node.subtitle) + '</p>' : '') +
        '<p class="ar-gd-desc">' + escapeHTML(node.desc) + '</p>' +
        '<div class="ar-gd-stats">' +
          '<span>→ 引用 <b>' + node.linkOut + '</b> 篇</span>' +
          '<span>← 被引 <b>' + node.linkIn + '</b> 篇</span>' +
          '<span>同系列 <b>' + node.seriesPeers + '</b> 篇</span>' +
        '</div>' +
        (relHTML ? '<div class="ar-gd-rel">' + relHTML + '</div>' : '') +
        '<a class="ar-gd-cta" href="' + escapeHTML(node.id) + '">阅读全文 →</a>'
      detail.hidden = false
    }

    function select (id, keepDetailFocus) {
      selectedId = id || ''
      renderDetail()
      render()
      if (id && !keepDetailFocus) {
        var closeBtn = detail.querySelector('[data-gact="close"]')
        if (closeBtn) closeBtn.focus({ preventScroll: true })
      }
    }

    function zoomBy (factor, cx, cy) {
      var next = clamp(camera.k * factor, 0.4, 3)
      var px = cx === undefined ? width / 2 : cx
      var py = cy === undefined ? height / 2 : cy
      var wx = (px - camera.tx) / camera.k
      var wy = (py - camera.ty) / camera.k
      camera.k = next
      camera.tx = px - wx * next
      camera.ty = py - wy * next
      render()
    }

    function resetView () {
      fit()
      render()
    }

    function relayout () {
      seedPositions(graph.nodes, null)
      alpha = 0.95
      kick(0.95)
      render()
    }

    function toggleFullscreen () {
      var doc = document
      if (doc.fullscreenElement === container) {
        if (doc.exitFullscreen) doc.exitFullscreen()
        return
      }
      if (container.requestFullscreen) container.requestFullscreen().catch(function () { container.classList.toggle('is-fauxfull') })
      else container.classList.toggle('is-fauxfull')
      setTimeout(function () { resize(); fit(); render() }, 60)
    }

    function onPointerDown (event) {
      canvas.focus({ preventScroll: true })
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      var rect = canvas.getBoundingClientRect()
      var sx = event.clientX - rect.left
      var sy = event.clientY - rect.top
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values())
        pinch = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), k: camera.k }
        dragging = null
        panning = null
        return
      }
      var node = hitTest(sx, sy)
      if (node) {
        dragging = { node: node, moved: false, startX: sx, startY: sy }
      } else {
        panning = { startX: event.clientX, startY: event.clientY, tx: camera.tx, ty: camera.ty, moved: false }
      }
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(event.pointerId) } catch (e) { /* ignore */ }
      }
    }

    function onPointerMove (event) {
      var rect = canvas.getBoundingClientRect()
      var sx = event.clientX - rect.left
      var sy = event.clientY - rect.top
      if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })

      if (pinch && pointers.size === 2) {
        var pts = Array.from(pointers.values())
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1
        var midX = (pts[0].x + pts[1].x) / 2 - rect.left
        var midY = (pts[0].y + pts[1].y) / 2 - rect.top
        zoomBy((pinch.k * dist / pinch.dist) / camera.k, midX, midY)
        return
      }
      if (dragging) {
        var node = dragging.node
        if (Math.abs(sx - dragging.startX) + Math.abs(sy - dragging.startY) > 3) dragging.moved = true
        var world = worldOf(sx, sy)
        node.x = world.x
        node.y = world.y
        node.vx = 0
        node.vy = 0
        node.fixed = true
        render()
        return
      }
      if (panning) {
        var dx = event.clientX - panning.startX
        var dy = event.clientY - panning.startY
        if (Math.abs(dx) + Math.abs(dy) > 3) panning.moved = true
        camera.tx = panning.tx + dx
        camera.ty = panning.ty + dy
        render()
        return
      }
      var hovered = hitTest(sx, sy)
      var nextHover = hovered ? hovered.id : ''
      if (nextHover !== hoverId) {
        hoverId = nextHover
        canvas.style.cursor = hovered ? 'pointer' : 'grab'
        render()
      }
    }

    function onPointerUp (event) {
      pointers.delete(event.pointerId)
      if (pointers.size < 2) pinch = null
      if (dragging) {
        var drag = dragging
        dragging = null
        if (!drag.moved) {
          select(drag.node.id)
        } else {
          kick(0.25)
        }
      } else if (panning) {
        var pan = panning
        panning = null
        if (!pan.moved) {
          // 点空白处：取消锁定
          if (selectedId) select('')
        }
      }
    }

    function onWheel (event) {
      event.preventDefault()
      var rect = canvas.getBoundingClientRect()
      var factor = Math.exp(-event.deltaY * 0.0015)
      zoomBy(factor, event.clientX - rect.left, event.clientY - rect.top)
    }

    function onDblClick (event) {
      var rect = canvas.getBoundingClientRect()
      var node = hitTest(event.clientX - rect.left, event.clientY - rect.top)
      if (node) opts.onOpen(node.id)
    }

    function onKeyDown (event) {
      var step = 40
      if (event.key === 'ArrowLeft') { camera.tx += step; render(); event.preventDefault() }
      else if (event.key === 'ArrowRight') { camera.tx -= step; render(); event.preventDefault() }
      else if (event.key === 'ArrowUp') { camera.ty += step; render(); event.preventDefault() }
      else if (event.key === 'ArrowDown') { camera.ty -= step; render(); event.preventDefault() }
      else if (event.key === '+' || event.key === '=') { zoomBy(1.2); event.preventDefault() }
      else if (event.key === '-') { zoomBy(1 / 1.2); event.preventDefault() }
      else if (event.key === 'Enter' && selectedId) { opts.onOpen(selectedId); event.preventDefault() }
      else if (event.key === 'Escape') { if (selectedId) { select(''); event.preventDefault() } }
    }

    function onToolClick (event) {
      var btn = event.target.closest ? event.target.closest('button') : null
      if (!btn) return
      var act = btn.getAttribute('data-gact')
      if (!act) return
      if (act === 'zoomin') zoomBy(1.2)
      else if (act === 'zoomout') zoomBy(1 / 1.2)
      else if (act === 'reset') resetView()
      else if (act === 'relayout') relayout()
      else if (act === 'fullscreen') toggleFullscreen()
      else if (act === 'close') select('')
    }

    function onDetailClick (event) {
      var rel = event.target.closest ? event.target.closest('[data-grel]') : null
      if (!rel) return
      var id = rel.getAttribute('data-grel')
      select(id, true)
      var node = nodeById(id)
      if (node) {
        // 把关联节点平移到视野中心
        camera.tx = width / 2 - node.x * camera.k
        camera.ty = height / 2 - node.y * camera.k
        render()
      }
    }

    function onCheckChange (event) {
      var input = event.target
      if (!input || input.getAttribute('data-gopt') === null) return
      opts.options = {
        showLinks: !!container.querySelector('[data-gopt="links"]').checked,
        showSeries: !!container.querySelector('[data-gopt="series"]').checked,
        hideIsolated: !!container.querySelector('[data-gopt="isolated"]').checked
      }
      opts.onOptionsChange(opts.options)
    }

    function onFullscreenChange () {
      if (!document.fullscreenElement) container.classList.remove('is-fauxfull')
      resize()
      render()
    }

    function bind () {
      canvas.addEventListener('pointerdown', onPointerDown)
      canvas.addEventListener('pointermove', onPointerMove)
      canvas.addEventListener('pointerup', onPointerUp)
      canvas.addEventListener('pointercancel', onPointerUp)
      canvas.addEventListener('wheel', onWheel, { passive: false })
      canvas.addEventListener('dblclick', onDblClick)
      canvas.addEventListener('keydown', onKeyDown)
      tool.addEventListener('click', onToolClick)
      tool.addEventListener('change', onCheckChange)
      detail.addEventListener('click', onDetailClick)
      document.addEventListener('fullscreenchange', onFullscreenChange)
    }

    bind()
    resize()
    if (typeof ResizeObserver !== 'undefined') {
      var ro = new ResizeObserver(function () {
        if (destroyed) return
        resize()
        render()
      })
      ro.observe(stage)
    }

    function update (posts, options) {
      rawPosts = posts || []
      if (options) opts.options = options
      var keep = new Map()
      graph.nodes.forEach(function (node) { keep.set(node.id, node) })
      var next = buildGraph(rawPosts, {
        showLinks: opts.options.showLinks !== false,
        showSeries: opts.options.showSeries !== false,
        hideIsolated: !!opts.options.hideIsolated
      })
      seedPositions(next.nodes, keep)
      graph = next
      if (selectedId && !nodeById(selectedId)) selectedId = ''
      resize()
      updateStats()
      updateLegend()
      updateList()
      renderDetail()
      fit()
      render()
      kick(0.9)
    }

    function destroy () {
      destroyed = true
      if (document.fullscreenElement === container && document.exitFullscreen) {
        try { document.exitFullscreen() } catch (e) { /* ignore */ }
      }
      container.classList.remove('is-fauxfull')
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = 0
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      if (ro) ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('dblclick', onDblClick)
      canvas.removeEventListener('keydown', onKeyDown)
      tool.removeEventListener('click', onToolClick)
      tool.removeEventListener('change', onCheckChange)
      detail.removeEventListener('click', onDetailClick)
      container.innerHTML = ''
    }

    function focusNode (id) {
      var node = nodeById(id)
      if (!node) return
      camera.tx = width / 2 - node.x * camera.k
      camera.ty = height / 2 - node.y * camera.k
      select(id, true)
    }

    return {
      update: update,
      destroy: destroy,
      focusNode: focusNode,
      resize: resize,
      getState: function () { return { selectedId: selectedId, stats: graph.stats } }
    }
  }

  var api = {
    buildGraph: buildGraph,
    stepSimulation: stepSimulation,
    placeLabels: placeLabels,
    createGraph: createGraph
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = api
  if (global) global.BikoArchivesGraph = api
})(typeof window !== 'undefined' ? window : null)
