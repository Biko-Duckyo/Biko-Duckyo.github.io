/*
 * 文章合并页（/archives/）：时间轴 × 专题 × 标签 × 图谱
 *
 * 数据来自构建期产物 /json/post-index.json（见 scripts/biko-index.js），每行是
 * [路径, 标题, 描述, 发布时间, 更新, 缩略图, [分类], [标签], { cover, kind, excerpt, links, series }]。
 *
 * 交互模型（v1.1 设计稿）：
 *   - 两个正交轴：视图 view = timeline|categories|tags|graph；显示密度 density = compact|standard|grid
 *   - 吸顶工具条两行：第 1 行视图 tabs + 密度分段 + 排序；第 2 行搜索 + 已选条件胶囊 + 摘要 + 更多筛选
 *   - 筛选面板默认收起，点「更多筛选」推挤展开（统计 + 分类 / 年份 / 标签 + 计数）
 *   - 关键词 / 分类 / 年份 / 标签 四维交叉过滤；排序 updated|published；全部状态进地址栏
 *   - 图谱视图懒创建 archives_graph.js 的画布实例，离开视图即销毁（rAF / 监听不泄漏）
 *
 * ⚠️ pjax：本文件带 data-pjax，每次进入会重新执行；文件头用 window.BikoArchives 单例
 *    拦成一次 refresh。document 级监听（click / keydown）由 attachOnce/detach 成对管理。
 */
;(function () {
  'use strict'
  if (window.BikoArchives) { window.BikoArchives.refresh(); return }

  var ROOT_SEL = '#ar-root'
  var DATA_URL = '/json/post-index.json'
  var PAGE_SIZE = 24
  var VIEWS = ['timeline', 'categories', 'tags', 'graph']
  var DENSITIES = ['compact', 'standard', 'grid']
  var SORTS = ['updated', 'published']
  var DEFAULT_DENSITY = 'grid'
  var DEFAULT_SORT = 'updated'
  var LS_DENSITY = 'ar-density'
  var LS_SORT = 'ar-sort'
  var GROUP_PREVIEW = 6 // 专题视图每组默认展示条数，其余点「展开」
  var VISIBLE_TAGS = 3 // 卡片上最多直接露出的标签数

  var CAT_COLORS = {
    '前沿知识讲义': { fg: '#0f766e', bg: '#e3f3ef' },
    '会议笔记': { fg: '#2563eb', bg: '#e7effe' },
    'NMR知识图谱': { fg: '#7c3aed', bg: '#f0e9fe' },
    'MRI对比剂与分子影像': { fg: '#be185d', bg: '#fce8f1' },
    '磁性纳米材料与磁学基础': { fg: '#b45309', bg: '#fbf0dc' },
    'Hexo 教程': { fg: '#475569', bg: '#eaeef3' },
    'PhD之路': { fg: '#b91c1c', bg: '#fbe9e9' },
    '实验方法笔记': { fg: '#15803d', bg: '#e4f3e8' },
    '资源备份': { fg: '#6b7280', bg: '#eef0f3' }
  }
  var FALLBACK_COLORS = [
    { fg: '#0f766e', bg: '#e3f3ef' }, { fg: '#2563eb', bg: '#e7effe' },
    { fg: '#7c3aed', bg: '#f0e9fe' }, { fg: '#be185d', bg: '#fce8f1' },
    { fg: '#b45309', bg: '#fbf0dc' }, { fg: '#475569', bg: '#eaeef3' }
  ]

  function colorFor (cat) {
    if (cat && CAT_COLORS[cat]) return CAT_COLORS[cat]
    var name = String(cat || '')
    var hash = 0
    for (var i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
    return FALLBACK_COLORS[hash % FALLBACK_COLORS.length]
  }

  var indexTask
  function loadIndex () {
    if (!indexTask) {
      indexTask = fetch(DATA_URL, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status) })
        .then(function (data) {
          if (!data || !Array.isArray(data.posts)) throw new Error('文章索引格式无效')
          return data
        })
        .catch(function (error) { indexTask = null; throw error })
    }
    return indexTask
  }

  var state = {
    view: 'timeline',
    density: DEFAULT_DENSITY,
    sort: DEFAULT_SORT,
    q: '',
    cat: '',
    tag: '',
    year: '',
    limit: PAGE_SIZE,
    posts: [],
    topics: {},
    stats: null,
    tagExpanded: false,
    cloudExpanded: false,
    expandedCats: {},
    panelOpen: false,
    sortOpen: false,
    loading: false,
    graph: null,
    gLinks: true,
    gSeries: true,
    gIsolated: false,
    root: null
  }

  var densityTouched = false
  var expandedTags = {}
  var searchTimer = 0
  var lastGraphSig = ''
  var navItem = null

  var escapeHTML = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function pad2 (n) { return n < 10 ? '0' + n : String(n) }
  function fmtDate (ms) {
    var d = new Date(ms)
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
  }
  function fmtShortDate (ms) {
    var d = new Date(ms)
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate())
  }
  function yearOf (p) { return String(new Date(p[3]).getFullYear()) }

  function savedDensity () {
    try {
      var d = window.localStorage.getItem(LS_DENSITY)
      return DENSITIES.indexOf(d) === -1 ? DEFAULT_DENSITY : d
    } catch (e) { return DEFAULT_DENSITY }
  }
  function rememberDensity (d) {
    try { window.localStorage.setItem(LS_DENSITY, d) } catch (e) { /* 忽略 */ }
  }
  function savedSort () {
    try {
      var s = window.localStorage.getItem(LS_SORT)
      return SORTS.indexOf(s) === -1 ? DEFAULT_SORT : s
    } catch (e) { return DEFAULT_SORT }
  }
  function rememberSort (s) {
    try { window.localStorage.setItem(LS_SORT, s) } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 地址栏同步 ---------------- */

  function graphFlagString () {
    return [state.gLinks ? 'l' : '', state.gSeries ? 's' : '', state.gIsolated ? 'i' : ''].filter(Boolean).join(',')
  }

  function readQuery () {
    var q = new URLSearchParams(location.search)
    var view = q.get('view')
    var density = q.get('density')
    var sort = q.get('sort')
    state.view = VIEWS.indexOf(view) === -1 ? 'timeline' : view
    state.density = DENSITIES.indexOf(density) === -1 ? savedDensity() : density
    if (DENSITIES.indexOf(density) !== -1) densityTouched = true
    state.sort = SORTS.indexOf(sort) === -1 ? savedSort() : sort
    state.q = (q.get('q') || '').slice(0, 80)
    state.cat = q.get('cat') || ''
    state.tag = q.get('tag') || ''
    state.year = q.get('y') || ''
    var g = q.get('g')
    if (g === null) {
      state.gLinks = true; state.gSeries = true; state.gIsolated = false
    } else {
      var tokens = g.split(',')
      state.gLinks = tokens.indexOf('l') !== -1
      state.gSeries = tokens.indexOf('s') !== -1
      state.gIsolated = tokens.indexOf('i') !== -1
    }
    state.limit = PAGE_SIZE
  }

  function writeQuery () {
    var q = new URLSearchParams()
    if (state.view !== 'timeline') q.set('view', state.view)
    if (densityTouched || state.density !== DEFAULT_DENSITY) q.set('density', state.density)
    if (state.sort !== DEFAULT_SORT) q.set('sort', state.sort)
    if (state.q) q.set('q', state.q)
    if (state.cat) q.set('cat', state.cat)
    if (state.tag) q.set('tag', state.tag)
    if (state.year) q.set('y', state.year)
    var g = graphFlagString()
    if (g !== 'l,s') q.set('g', g)
    var qs = q.toString()
    var url = location.pathname + (qs ? '?' + qs : '')
    if (url !== location.pathname + location.search) history.replaceState(null, '', url)
  }

  function querySignature (search) {
    var q = new URLSearchParams(search)
    var view = q.get('view')
    var density = q.get('density')
    var sort = q.get('sort')
    var g = q.get('g')
    return [
      VIEWS.indexOf(view) === -1 ? 'timeline' : view,
      DENSITIES.indexOf(density) === -1 ? savedDensity() : density,
      SORTS.indexOf(sort) === -1 ? savedSort() : sort,
      (q.get('q') || '').slice(0, 80),
      q.get('cat') || '',
      q.get('tag') || '',
      q.get('y') || '',
      g === null ? 'l,s' : g
    ].join('\u0000')
  }

  function signatureOf (s) {
    return [s.view, s.density, s.sort, s.q, s.cat, s.tag, s.year, graphFlagString()].join('\u0000')
  }

  /* ---------------- 数据筛选 / 排序 ---------------- */

  function countBy (list, index) {
    var map = new Map()
    list.forEach(function (p) {
      (p[index] || []).forEach(function (name) { map.set(name, (map.get(name) || 0) + 1) })
    })
    return map
  }
  function sortedEntries (map) {
    return Array.from(map.entries()).sort(function (a, b) {
      return b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hans-CN')
    })
  }

  function matchesQuery (p, q) {
    if (!q) return true
    var meta = p[8] || {}
    var hay = [p[1], p[2], meta.excerpt].concat(p[6] || []).concat(p[7] || []).join(' ').toLowerCase()
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (word) { return hay.indexOf(word) !== -1 })
  }
  function matchesExceptTag (p) {
    if (state.cat && (p[6] || []).indexOf(state.cat) === -1) return false
    if (state.year && yearOf(p) !== state.year) return false
    return matchesQuery(p, state.q)
  }

  function sortComparator (a, b) {
    var av = state.sort === 'published' ? a[3] : (a[4] || a[3])
    var bv = state.sort === 'published' ? b[3] : (b[4] || b[3])
    return bv - av || b[3] - a[3] || String(a[1]).localeCompare(String(b[1]), 'zh-Hans-CN')
  }

  function filtered () {
    return state.posts.filter(function (p) {
      if (state.cat && (p[6] || []).indexOf(state.cat) === -1) return false
      if (state.tag && (p[7] || []).indexOf(state.tag) === -1) return false
      if (state.year && yearOf(p) !== state.year) return false
      return matchesQuery(p, state.q)
    }).sort(sortComparator)
  }

  function activeFilterCount () {
    return [state.cat, state.tag, state.year, state.q].filter(Boolean).length
  }

  /* ---------------- 通用片段 ---------------- */

  function catPill (cat) {
    var c = colorFor(cat)
    return '<button type="button" class="ar-catpill" data-cat="' + escapeHTML(cat) + '" ' +
      'style="--cat-color:' + c.fg + ';--cat-bg:' + c.bg + '" title="按分类筛选：' + escapeHTML(cat) + '">' +
      escapeHTML(cat) + '</button>'
  }

  function tagButtons (p, tags, max) {
    var html = ''
    var expanded = !!expandedTags[p[0]]
    tags.slice(0, max).forEach(function (t) {
      html += '<button type="button" class="ar-tag" data-tag="' + escapeHTML(t) + '">' + escapeHTML(t) + '</button>'
    })
    if (tags.length > max) {
      html += '<button type="button" class="ar-tag-more' + (expanded ? ' is-open' : '') + '" data-expand="1" ' +
        'aria-expanded="' + expanded + '" aria-label="展开其余 ' + (tags.length - max) + ' 个标签">+' + (tags.length - max) + '</button>'
      html += '<span class="ar-tags-rest"' + (expanded ? '' : ' hidden') + '>' +
        tags.slice(max).map(function (t) {
          return '<button type="button" class="ar-tag" data-tag="' + escapeHTML(t) + '">' + escapeHTML(t) + '</button>'
        }).join('') + '</span>'
    }
    return html
  }

  // 构建期 scripts/biko-index.js 已把标题拆成 titleParts；
  // 这里做一次本地兜底，保证旧索引或测试假数据也能正确分层。
  function splitTitleOf (p) {
    var parts = (p[8] || {}).titleParts
    if (parts && parts.topic) return parts
    var raw = String(p[1] || '')
    var kicker = '', rest = raw
    var dot = raw.indexOf('·')
    if (dot > 0 && dot <= 30) { kicker = raw.slice(0, dot).trim(); rest = raw.slice(dot + 1).trim() }
    var topic = rest, subtitle = ''
    var colon = rest.indexOf('：')
    if (colon > 0) { topic = rest.slice(0, colon).trim(); subtitle = rest.slice(colon + 1).trim() }
    return { kicker: kicker, topic: topic || raw, subtitle: subtitle }
  }

  function kickerBadge (kicker) {
    if (!kicker) return ''
    return '<span class="ar-kicker" title="系列徽标">' + escapeHTML(kicker) + '</span>'
  }

  function topicFor (name) {
    return state.topics[name] || { title: name || '随笔', description: '沿着这个主题继续阅读', icon: 'fa-book-open', theme: 'build' }
  }

  function safeImage (src) {
    src = String(src || '')
    return /^(\/(?!\/)|https?:\/\/)/i.test(src) ? src : ''
  }

  function coverHTML (topic, src, kind, cat, label) {
    var icon = /^fa-[a-z0-9-]+$/.test(topic.icon) ? topic.icon : 'fa-book-open'
    src = safeImage(src)
    var tint = colorFor(cat)
    var watermark = '<span class="ar-cover-wm" aria-hidden="true">' +
      '<i class="fas ' + icon + '"></i>' +
      '<span class="ar-cover-cat">' + escapeHTML(cat || '随笔') + '</span>' +
      '<span class="ar-cover-label">' + escapeHTML(String(label || '').slice(0, 12)) + '</span>' +
      '</span>'
    return watermark.replace('<span class="ar-cover-wm"', '<span class="ar-cover-wm" style="--cat-color:' + tint.fg + '"') +
      (src ? '<img src="' + escapeHTML(src) + '" data-raw="' + escapeHTML(src.split('?')[0]) +
        '" alt="" width="640" height="360" loading="lazy" decoding="async" class="' + (kind === 'diagram' ? 'is-diagram' : '') + '">' : '')
  }

  function bindCoverFallback (container) {
    Array.prototype.forEach.call(container.querySelectorAll('img'), function (img) {
      if (img.dataset.fallbackBound === '1') return
      img.dataset.fallbackBound = '1'
      var retry = function () {
        img.removeEventListener('error', retry)
        var raw = img.getAttribute('data-raw')
        if (raw && img.getAttribute('src') !== raw && !img.dataset.coverRetried) {
          img.dataset.coverRetried = '1'
          img.src = raw
          img.addEventListener('error', retry, { once: true })
        } else {
          img.hidden = true
        }
      }
      img.addEventListener('error', retry)
      if (img.complete && img.naturalWidth === 0) retry()
    })
  }

  /* ---------------- 渲染：单条文章（三密度） ---------------- */

  function itemHTML (p, mode) {
    var path = escapeHTML(p[0])
    var title = escapeHTML(p[1]) // 完整标题：仅用于 a[title] 与无障碍
    var parts = splitTitleOf(p)
    var topic = escapeHTML(parts.topic)
    var subtitle = escapeHTML(parts.subtitle || '')
    var presentation = p[8] || {}
    var desc = escapeHTML(p[2] || presentation.excerpt || '')
    var cats = p[6] || []
    var tags = p[7] || []
    var topicInfo = topicFor(cats[0])
    var legacy = String(p[5] || '')
    var thumb = presentation.cover || (legacy.split('?')[0] !== '/img/banner.jpg' ? legacy : '')
    var date = fmtDate(p[3])
    var cat = cats.length ? catPill(cats[0]) : ''
    var moreCats = cats.length > 1 ? cats.slice(1).map(catPill).join('') : ''
    var coverTint = colorFor(cats[0])
    var thumbStyle = ' style="--cat-color:' + coverTint.fg + ';--cat-ink:' + coverTint.bg + '"'
    var kickerBadgeHTML = kickerBadge(parts.kicker)

    if (mode === 'compact') {
      var meta = tagButtons(p, tags, VISIBLE_TAGS)
      var inlineKicker = parts.kicker
        ? '<span class="ar-kicker-inline">' + escapeHTML(parts.kicker) + '</span>'
        : ''
      return '<article class="ar-rowcard" data-path="' + path + '">' +
        '<time class="ar-date" datetime="' + date + '">' + fmtShortDate(p[3]) + '</time>' +
        (cat ? '<span class="ar-rowcard-cat">' + cat + '</span>' : '') +
        '<h2 class="ar-title"><a href="' + path + '" title="' + title + '">' + inlineKicker + topic + '</a></h2>' +
        (meta ? '<div class="ar-meta">' + meta + '</div>' : '') +
      '</article>'
    }

    var isGrid = mode === 'grid'
    var meta2 = tagButtons(p, tags, VISIBLE_TAGS)
    return '<article class="ar-card ' + (isGrid ? 'ar-card-grid' : 'ar-card-std') + '" data-path="' + path + '">' +
      '<a class="ar-thumb" href="' + path + '" tabindex="-1" aria-hidden="true" data-topic="' + escapeHTML(topicInfo.theme || 'build') + '"' + thumbStyle + '>' +
        coverHTML(topicInfo, thumb, presentation.kind, cats[0], parts.topic) +
      '</a>' +
      '<div class="ar-body">' +
        '<div class="ar-top">' + (cat || '<span></span>') + kickerBadgeHTML + moreCats + '<time class="ar-date" datetime="' + date + '">' + date + '</time></div>' +
        '<h2 class="ar-title"><a href="' + path + '" title="' + title + '">' + topic + '</a></h2>' +
        (subtitle ? '<p class="ar-subtitle">' + subtitle + '</p>' : '') +
        (desc ? '<p class="ar-desc">' + desc + '</p>' : '') +
        (meta2 ? '<div class="ar-meta">' + meta2 + '</div>' : '') +
      '</div>' +
    '</article>'
  }

  /* ---------------- 渲染：时间轴 ---------------- */

  function renderTimeline () {
    var list = filtered()
    var tl = state.root.querySelector('#ar-timeline')
    var more = state.root.querySelector('#ar-more')
    tl.className = 'ar-timeline is-' + state.density
    if (!list.length) {
      tl.innerHTML = ''
      more.hidden = true
      return
    }
    var byYear = new Map()
    list.forEach(function (p) { var y = yearOf(p); byYear.set(y, (byYear.get(y) || 0) + 1) })

    var html = ''
    var shown = 0
    var year = ''
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      var y = yearOf(p)
      // 截断面落在「年」的边界上，避免一年被劈成两半
      if (shown >= state.limit && y === year) break
      if (y !== year) {
        if (year) html += '</ul>'
        year = y
        html += '<div class="ar-year"><b class="ar-year-n">' + y + '</b><span class="ar-year-c">· ' + byYear.get(y) + ' 篇</span><i></i></div>' +
          '<ul class="ar-list">'
      }
      html += '<li class="ar-item">' + itemHTML(p, state.density) + '</li>'
      shown++
    }
    if (year) html += '</ul>'
    tl.innerHTML = html
    bindCoverFallback(tl)
    more.hidden = shown >= list.length
    more.textContent = '加载更多 · 已显示 ' + shown + ' / ' + list.length
  }

  function renderSkeleton () {
    var tl = state.root.querySelector('#ar-timeline')
    if (!tl || state.posts.length) return
    tl.className = 'ar-timeline is-grid'
    var cards = ''
    for (var i = 0; i < 6; i++) {
      cards += '<li class="ar-item"><div class="ar-skel-card"><span class="ar-skel-cover"></span>' +
        '<span class="ar-skel-line w60"></span><span class="ar-skel-line"></span><span class="ar-skel-line w80"></span></div></li>'
    }
    tl.innerHTML = '<ul class="ar-list">' + cards + '</ul>'
  }

  /* ---------------- 渲染：专题 ---------------- */

  function renderCategories () {
    var box = state.root.querySelector('#ar-catgroups')
    var list = filtered()
    box.className = 'ar-catgroups is-' + state.density
    if (!list.length) { box.innerHTML = ''; return }

    var groups = new Map()
    list.forEach(function (p) {
      var cat = (p[6] || [])[0] || '未分类'
      if (!groups.has(cat)) groups.set(cat, [])
      groups.get(cat).push(p)
    })
    var entries = Array.from(groups.entries()).sort(function (a, b) {
      return b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh-Hans-CN')
    })

    box.innerHTML = entries.map(function (entry) {
      var cat = entry[0]
      var items = entry[1]
      var expanded = !!state.expandedCats[cat] || (state.cat && state.cat === cat) || items.length <= GROUP_PREVIEW
      var visible = expanded ? items : items.slice(0, GROUP_PREVIEW)
      var rows = visible.map(function (p) { return '<li class="ar-item">' + itemHTML(p, state.density) + '</li>' }).join('')
      var toggle = items.length > GROUP_PREVIEW
        ? '<button type="button" class="ar-catgroup-toggle" data-cat-more="' + escapeHTML(cat) + '" aria-expanded="' + expanded + '">' +
          (expanded ? '收起' : '展开其余 ' + (items.length - GROUP_PREVIEW) + ' 篇') + '</button>'
        : ''
      return '<section class="ar-catgroup" data-cat="' + escapeHTML(cat) + '">' +
        '<header class="ar-catgroup-h">' + catPill(cat) + '<span class="ar-catgroup-n">' + items.length + ' 篇</span>' + toggle + '</header>' +
        '<ul class="ar-list ar-catgroup-b">' + rows + '</ul>' +
      '</section>'
    }).join('')
    bindCoverFallback(box)
  }

  /* ---------------- 渲染：标签 ---------------- */

  function renderTags () {
    var cloud = state.root.querySelector('#ar-cloud')
    var results = state.root.querySelector('#ar-tag-results')
    var rows = sortedEntries(countBy(state.posts, 7))
    var max = rows.length ? rows[0][1] : 1
    var min = rows.length ? rows[rows.length - 1][1] : 1
    var effective = state.tag || (rows[0] && rows[0][0]) || ''
    var sizeOf = function (n) {
      return max === min ? 13 : 12 + (n - min) / (max - min) * 3
    }
    // 全站约 300 个标签，其中大多数只出现一次：默认只铺「出现 ≥ 2 次」的常见标签，
    // 其余收进「显示全部 N 个标签」，避免标签云变成一面 300 个胶囊的墙。
    var common = rows.filter(function (row) { return row[1] >= 2 })
    var cloudRows = state.cloudExpanded ? rows : common
    if (!state.cloudExpanded && effective && !cloudRows.some(function (row) { return row[0] === effective })) {
      var picked = rows.filter(function (row) { return row[0] === effective })[0]
      if (picked) cloudRows = cloudRows.concat([picked])
    }

    cloud.innerHTML = cloudRows.map(function (row) {
      var on = row[0] === effective
      return '<button type="button" class="ar-cloud-tag' + (on ? ' is-on' : '') + '" data-tag="' + escapeHTML(row[0]) + '" ' +
        'aria-pressed="' + on + '" style="font-size:' + sizeOf(row[1]).toFixed(1) + 'px">' +
        '#' + escapeHTML(row[0]) + '<span class="ar-cloud-n">' + row[1] + '</span></button>'
    }).join('') +
      (rows.length > common.length
        ? '<button type="button" class="ar-cloud-toggle" data-cloud-toggle="1">' +
          (state.cloudExpanded ? '只看出现 ≥ 2 次的 ' + common.length + ' 个' : '显示全部 ' + rows.length + ' 个标签') + '</button>'
        : '')

    if (!effective) { results.innerHTML = ''; return }
    var list = state.posts.filter(function (p) {
      return (p[7] || []).indexOf(effective) !== -1 && matchesExceptTag(p)
    }).sort(sortComparator)
    results.className = 'ar-tag-results is-' + state.density
    results.innerHTML = '<div class="ar-tag-head"><b>#' + escapeHTML(effective) + '</b><span>· ' + list.length + ' 篇</span></div>' +
      (list.length
        ? '<ul class="ar-list">' + list.map(function (p) { return '<li class="ar-item">' + itemHTML(p, state.density) + '</li>' }).join('') + '</ul>'
        : '<p class="ar-tag-empty">该标签下暂无符合其他条件的随笔</p>')
    bindCoverFallback(results)
  }

  /* ---------------- 渲染：图谱 ---------------- */

  function graphOptions () {
    return { showLinks: state.gLinks, showSeries: state.gSeries, hideIsolated: state.gIsolated }
  }

  function destroyGraph () {
    if (state.graph) {
      state.graph.destroy()
      state.graph = null
    }
    lastGraphSig = ''
  }

  function renderGraph (list) {
    var host = state.root.querySelector('#ar-graph')
    if (!window.BikoArchivesGraph) {
      host.innerHTML = '<p class="ar-gempty">图谱脚本未加载，请刷新页面重试。</p>'
      return
    }
    if (!state.graph) {
      state.graph = window.BikoArchivesGraph.createGraph(host, {
        colorFor: colorFor,
        labelFor: function (cat) { return (state.topics[cat] && state.topics[cat].title) || cat || '未分类' },
        options: graphOptions(),
        onOpen: function (path) { navigate(path) },
        onOptionsChange: function (opts) {
          state.gLinks = !!opts.showLinks
          state.gSeries = !!opts.showSeries
          state.gIsolated = !!opts.hideIsolated
          writeQuery()
          lastGraphSig = ''
          render()
        }
      })
    }
    var sig = list.map(function (p) { return p[0] }).join('|') + '#' + JSON.stringify(graphOptions())
    if (sig !== lastGraphSig) {
      lastGraphSig = sig
      state.graph.update(list, graphOptions())
    }
  }

  /* ---------------- 渲染：工具条 / 筛选面板 ---------------- */

  function renderTabs () {
    Array.prototype.forEach.call(state.root.querySelectorAll('.ar-tabs button'), function (b) {
      var on = b.getAttribute('data-view') === state.view
      b.setAttribute('aria-selected', on ? 'true' : 'false')
      b.tabIndex = on ? 0 : -1
    })
    Array.prototype.forEach.call(state.root.querySelectorAll('.ar-view'), function (v) {
      v.hidden = v.getAttribute('data-view') !== state.view
    })
    var densityBox = state.root.querySelector('#ar-density')
    var graph = state.view === 'graph'
    densityBox.classList.toggle('is-muted', graph)
    densityBox.setAttribute('aria-hidden', graph ? 'true' : 'false')
    Array.prototype.forEach.call(densityBox.querySelectorAll('button'), function (b) { b.disabled = graph })
  }

  function renderDensity () {
    Array.prototype.forEach.call(state.root.querySelectorAll('#ar-density button'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-density') === state.density ? 'true' : 'false')
    })
  }

  function renderSort () {
    var label = state.sort === 'published' ? '最新发布' : '最近更新'
    state.root.querySelector('#ar-sort-label').textContent = label
    var densityLabel = state.density === 'compact' ? '紧凑' : state.density === 'standard' ? '标准' : '网格'
    var densitySpan = state.root.querySelector('#ar-sort-density')
    if (densitySpan) densitySpan.textContent = densityLabel
    var btn = state.root.querySelector('#ar-sort')
    btn.setAttribute('aria-expanded', state.sortOpen ? 'true' : 'false')
    var menu = state.root.querySelector('#ar-sortmenu')
    menu.hidden = !state.sortOpen
    Array.prototype.forEach.call(menu.querySelectorAll('[data-sort]'), function (item) {
      item.setAttribute('aria-checked', item.getAttribute('data-sort') === state.sort ? 'true' : 'false')
    })
    Array.prototype.forEach.call(menu.querySelectorAll('[data-density]'), function (item) {
      item.setAttribute('aria-checked', item.getAttribute('data-density') === state.density ? 'true' : 'false')
    })
  }

  function renderSummary () {
    var box = state.root.querySelector('#ar-summary')
    var total = state.posts.length
    var hit = filtered().length
    if (activeFilterCount()) {
      box.innerHTML = '命中 <b>' + hit + '</b> / ' + total + ' 篇'
    } else {
      var cats = state.stats ? state.stats.cats : countBy(state.posts, 6).size
      var tags = state.stats ? state.stats.tags : countBy(state.posts, 7).size
      box.textContent = total + ' 篇 · ' + cats + ' 专题 · ' + tags + ' 标签'
    }
  }

  function activeChipsHTML () {
    var chips = []
    if (state.cat) {
      chips.push('<button type="button" class="ar-actchip" data-clear="cat" aria-label="取消分类筛选：' + escapeHTML(state.cat) + '">' +
        '<span class="ar-dot" style="background:' + colorFor(state.cat).fg + '"></span>' + escapeHTML(state.cat) + '<i class="fas fa-times" aria-hidden="true"></i></button>')
    }
    if (state.tag) {
      chips.push('<button type="button" class="ar-actchip" data-clear="tag" aria-label="取消标签筛选：' + escapeHTML(state.tag) + '">#' + escapeHTML(state.tag) + '<i class="fas fa-times" aria-hidden="true"></i></button>')
    }
    if (state.year) {
      chips.push('<button type="button" class="ar-actchip" data-clear="year" aria-label="取消年份筛选：' + escapeHTML(state.year) + '">' + escapeHTML(state.year) + ' 年<i class="fas fa-times" aria-hidden="true"></i></button>')
    }
    if (!chips.length) return ''
    var shown = chips.slice(0, 2)
    if (chips.length > 2) {
      shown.push('<button type="button" class="ar-actchip is-more" data-open-panel="1" aria-label="查看全部已选条件">+' + (chips.length - 2) + '</button>')
    }
    return shown.join('')
  }

  function renderActive () {
    var box = state.root.querySelector('#ar-active')
    var html = activeChipsHTML()
    box.innerHTML = html
    box.hidden = !html
  }

  function renderMoreBtn () {
    var btn = state.root.querySelector('#ar-morebtn')
    var count = activeFilterCount()
    var badge = state.root.querySelector('#ar-more-n')
    btn.classList.toggle('is-open', state.panelOpen)
    btn.setAttribute('aria-expanded', state.panelOpen ? 'true' : 'false')
    state.root.querySelector('#ar-morebtn-text').textContent = state.panelOpen ? '收起' : '更多筛选'
    badge.hidden = !count
    badge.textContent = count ? String(count) : ''
    var panel = state.root.querySelector('#ar-panel')
    panel.hidden = !state.panelOpen
  }

  function renderPanel () {
    var root = state.root
    var stats = state.stats || {}
    var total = state.posts.length
    var cats = countBy(state.posts, 6)
    var tags = countBy(state.posts, 7)
    var years = Array.from(new Set(state.posts.map(yearOf))).sort(function (a, b) { return b - a })

    root.querySelector('#ar-stats').innerHTML =
      '<div class="ar-stat"><b>' + total + '</b><span>篇文章</span></div>' +
      '<div class="ar-stat"><b>' + (stats.cats !== undefined ? stats.cats : cats.size) + '</b><span>个专题</span></div>' +
      '<div class="ar-stat"><b>' + (stats.tags !== undefined ? stats.tags : tags.size) + '</b><span>个标签</span></div>' +
      '<div class="ar-stat"><b>' + (years.length ? years[years.length - 1] + (years.length > 1 ? '–' + years[0] : '') : '—') + '</b><span>年份跨度</span></div>'

    var catHTML = '<button type="button" class="ar-chip" data-cat="" aria-pressed="' + (state.cat === '') + '">全部<i>' + total + '</i></button>'
    sortedEntries(cats).forEach(function (row) {
      catHTML += '<button type="button" class="ar-chip" data-cat="' + escapeHTML(row[0]) + '" aria-pressed="' + (state.cat === row[0]) + '">' +
        '<span class="ar-dot" style="background:' + colorFor(row[0]).fg + '"></span>' + escapeHTML(row[0]) + '<i>' + row[1] + '</i></button>'
    })
    root.querySelector('#ar-catbar').innerHTML = catHTML

    var yearCounts = new Map()
    state.posts.forEach(function (p) { var y = yearOf(p); yearCounts.set(y, (yearCounts.get(y) || 0) + 1) })
    var yearHTML = '<button type="button" class="ar-chip" data-year="" aria-pressed="' + (state.year === '') + '">全部<i>' + total + '</i></button>'
    sortedEntries(yearCounts).forEach(function (row) {
      yearHTML += '<button type="button" class="ar-chip" data-year="' + escapeHTML(row[0]) + '" aria-pressed="' + (state.year === row[0]) + '">' + escapeHTML(row[0]) + '<i>' + row[1] + '</i></button>'
    })
    root.querySelector('#ar-yearbar').innerHTML = yearHTML

    var tagRows = sortedEntries(tags)
    var commonTags = tagRows.filter(function (row) { return row[1] >= 2 })
    var visible = state.tagExpanded ? commonTags.slice() : tagRows.slice(0, 12)
    if (state.tag && !visible.some(function (row) { return row[0] === state.tag })) {
      var hit = tagRows.filter(function (row) { return row[0] === state.tag })[0]
      if (hit) visible.unshift(hit)
    }
    var tagHTML = visible.map(function (row) {
      return '<button type="button" class="ar-chip" data-tag="' + escapeHTML(row[0]) + '" aria-pressed="' + (state.tag === row[0]) + '">#' + escapeHTML(row[0]) + '<i>' + row[1] + '</i></button>'
    }).join('')
    if (tagRows.length > 12) {
      tagHTML += '<button type="button" class="ar-chip is-more" data-tag-toggle="1">' +
        (state.tagExpanded ? '收起标签' : '展开更多标签（共 ' + tagRows.length + ' 个）') + '<i class="fas fa-chevron-' + (state.tagExpanded ? 'up' : 'down') + '" aria-hidden="true"></i></button>'
    }
    root.querySelector('#ar-tagbar').innerHTML = tagHTML

    root.querySelector('#ar-shown').textContent = filtered().length
    root.querySelector('#ar-total').textContent = total
    root.querySelector('#ar-clearall').disabled = activeFilterCount() === 0
  }

  function renderEmpty () {
    var hit = filtered().length
    var box = state.root.querySelector('#ar-empty')
    var show = state.posts.length > 0 && hit === 0
    box.hidden = !show
    if (show) {
      box.querySelector('p').textContent = state.q
        ? '没有匹配「' + state.q + '」的随笔'
        : '没有符合当前筛选的随笔'
    }
  }

  function render () {
    if (!state.root) return
    renderTabs()
    renderDensity()
    renderSort()
    renderSummary()
    renderActive()
    renderMoreBtn()
    renderPanel()
    // 只渲染当前视图：隐藏视图等切过去再画，避免三份 DOM 重复与无效开销
    if (state.view === 'timeline') renderTimeline()
    else if (state.view === 'categories') renderCategories()
    else if (state.view === 'tags') renderTags()
    renderEmpty()

    if (state.view === 'graph') {
      var list = filtered()
      if (list.length) renderGraph(list)
      else destroyGraph()
    } else {
      destroyGraph()
    }

    if (state.posts.length && !state.root.dataset.viewRestored) {
      state.root.dataset.viewRestored = '1'
      var saved = window.BikoView?.read('archives')
      if (saved?.query === location.search && !location.hash) window.BikoView?.restoreScroll(saved.y, state.root)
    }
  }

  /* ---------------- 交互 ---------------- */

  function apply (patch) {
    Object.keys(patch).forEach(function (k) { state[k] = patch[k] })
    state.limit = PAGE_SIZE
    writeQuery()
    render()
  }

  function navigate (path) {
    if (window.pjax && typeof window.pjax.loadUrl === 'function') window.pjax.loadUrl(path)
    else window.location.href = path
  }

  function scrollToRoot () {
    var top = state.root.getBoundingClientRect().top
    if (top < -120) state.root.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function syncSearchInput () {
    var input = state.root.querySelector('#ar-q')
    if (input && input.value !== state.q) input.value = state.q
  }

  function clearAll () {
    var input = state.root.querySelector('#ar-q')
    if (input) input.value = ''
    apply({ cat: '', tag: '', year: '', q: '' })
  }

  function onRootClick (e) {
    var root = state.root
    if (!root) return
    var target = e.target.closest ? e.target.closest('button, [data-path]') : null
    if (!target || !root.contains(target)) return

    if (target.tagName !== 'BUTTON') {
      // 点在卡片空白处：走卡片跳转；点在链接 / 按钮上交给默认行为
      if (e.target.closest('a, button')) return
      var path = target.getAttribute('data-path')
      if (path) navigate(path)
      return
    }

    e.preventDefault()
    e.stopPropagation()

    if (target.id === 'ar-morebtn' || target.hasAttribute('data-open-panel')) {
      state.panelOpen = target.hasAttribute('data-open-panel') ? true : !state.panelOpen
      renderMoreBtn()
      renderPanel()
      return
    }
    if (target.id === 'ar-sort') {
      state.sortOpen = !state.sortOpen
      renderSort()
      return
    }
    var sort = target.getAttribute('data-sort')
    if (sort) {
      state.sortOpen = false
      rememberSort(sort)
      apply({ sort: sort })
      return
    }
    if (target.hasAttribute('data-tag-toggle')) {
      state.tagExpanded = !state.tagExpanded
      renderPanel()
      return
    }
    if (target.hasAttribute('data-cloud-toggle')) {
      state.cloudExpanded = !state.cloudExpanded
      renderTags()
      return
    }
    if (target.id === 'ar-clearall' || target.id === 'ar-reset') {
      clearAll()
      return
    }
    if (target.id === 'ar-more') {
      state.limit += PAGE_SIZE
      renderTimeline()
      renderPanel()
      return
    }

    var view = target.getAttribute('data-view')
    if (view) {
      apply({ view: view })
      return
    }

    var density = target.getAttribute('data-density')
    if (density) {
      state.sortOpen = false
      rememberDensity(density)
      densityTouched = true
      apply({ density: density })
      return
    }

    if (target.hasAttribute('data-expand')) {
      var card = target.closest('[data-path]')
      var cardPath = card ? card.getAttribute('data-path') : ''
      if (cardPath) {
        if (expandedTags[cardPath]) delete expandedTags[cardPath]
        else expandedTags[cardPath] = true
        render()
      }
      return
    }

    var catMore = target.getAttribute('data-cat-more')
    if (catMore) {
      if (state.expandedCats[catMore]) delete state.expandedCats[catMore]
      else state.expandedCats[catMore] = true
      renderCategories()
      return
    }

    var year = target.getAttribute('data-year')
    if (target.hasAttribute('data-year')) {
      apply({ year: state.year === year ? '' : year })
      scrollToRoot()
      return
    }

    if (target.hasAttribute('data-cat')) {
      var cat = target.getAttribute('data-cat')
      apply({ cat: state.cat === cat ? '' : cat })
      scrollToRoot()
      return
    }

    if (target.hasAttribute('data-tag')) {
      var tag = target.getAttribute('data-tag')
      apply({ tag: state.tag === tag ? '' : tag })
      scrollToRoot()
      return
    }

    var clear = target.getAttribute('data-clear')
    if (clear === 'cat') return apply({ cat: '' })
    if (clear === 'tag') return apply({ tag: '' })
    if (clear === 'year') return apply({ year: '' })
    if (clear === 'q') {
      var input = state.root.querySelector('#ar-q')
      if (input) input.value = ''
      return apply({ q: '' })
    }
  }

  function onRootInput (e) {
    if (e.target && e.target.id === 'ar-q') {
      var value = e.target.value.trim()
      if (searchTimer) clearTimeout(searchTimer)
      searchTimer = setTimeout(function () {
        searchTimer = 0
        if (state.q === value) return
        apply({ q: value })
      }, 200)
    }
  }

  function onRootKeydown (e) {
    var tabs = e.target.closest ? e.target.closest('.ar-tabs') : null
    if (tabs && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      var btns = Array.prototype.slice.call(tabs.querySelectorAll('button'))
      var i = btns.indexOf(document.activeElement)
      if (i === -1) return
      e.preventDefault()
      var next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length]
      next.focus()
      next.click()
    }
  }

  /* ---------------- document 级监听（成对管理） ---------------- */

  var listening = false

  function onDocClick (event) {
    // 点击排序菜单外部 → 收起
    if (state.sortOpen && state.root && !event.target.closest('.ar-sort')) {
      state.sortOpen = false
      renderSort()
    }
  }

  function onDocKeydown (event) {
    if (!state.root || !state.root.isConnected) return
    var target = event.target
    var typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)

    if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      var input = state.root.querySelector('#ar-q')
      if (input) {
        event.preventDefault()
        input.focus()
        input.select()
      }
      return
    }
    if (event.key === 'Escape') {
      if (target && target.id === 'ar-q') {
        if (target.value) {
          target.value = ''
          if (state.q) apply({ q: '' })
        }
        target.blur()
        event.preventDefault()
        return
      }
      if (state.sortOpen) {
        state.sortOpen = false
        renderSort()
        var sortBtn = state.root.querySelector('#ar-sort')
        if (sortBtn) sortBtn.focus()
        return
      }
      if (state.panelOpen) {
        state.panelOpen = false
        renderMoreBtn()
        renderPanel()
        var moreBtn = state.root.querySelector('#ar-morebtn')
        if (moreBtn) moreBtn.focus()
        event.preventDefault()
      }
    }
  }

  function attachOnce () {
    if (listening) return
    listening = true
    document.addEventListener('click', onDocClick)
    document.addEventListener('keydown', onDocKeydown)
  }

  function detach () {
    state.root = null
    if (searchTimer) { clearTimeout(searchTimer); searchTimer = 0 }
    destroyGraph()
    document.removeEventListener('click', onDocClick)
    document.removeEventListener('keydown', onDocKeydown)
    listening = false
  }

  /* ---------------- 顶栏高亮 ---------------- */

  function refreshNavHighlight () {
    var items = document.querySelectorAll('#menu-container .menu-item-main')
    if (!items.length) return
    if (!navItem) {
      navItem = Array.prototype.filter.call(items, function (li) {
        return !!li.querySelector('a[href="/archives/"]')
      })[0] || false
    }
    if (!navItem) return
    navItem.classList.add('is-active')
  }

  /* ---------------- 启动 ---------------- */

  function bindRootOnce (root) {
    if (root.dataset.arBound === '1') return
    root.dataset.arBound = '1'
    root.addEventListener('click', onRootClick)
    root.addEventListener('input', onRootInput)
    root.addEventListener('keydown', onRootKeydown)
  }

  function boot () {
    var root = document.querySelector(ROOT_SEL)
    if (!root) { detach(); return }

    state.root = root
    if (!root._initialEmpty) root._initialEmpty = root.querySelector('#ar-empty').innerHTML
    var savedView = window.BikoView?.read('archives')
    if (root.dataset.arBound !== '1' && !location.search && savedView?.query) history.replaceState(history.state, '', location.pathname + savedView.query)
    window.BikoView?.register('archives', function () { return { query: location.search, limit: state.limit, y: window.scrollY } })
    attachOnce()
    readQuery()
    if (savedView?.query === location.search && Number.isFinite(savedView.limit)) state.limit = Math.max(PAGE_SIZE, Math.min(savedView.limit, 500))
    refreshNavHighlight()
    bindRootOnce(root)
    syncSearchInput()

    if (state.posts.length) {
      render()
      return
    }

    root.setAttribute('aria-busy', 'true')
    state.loading = true
    renderSkeleton()
    renderEmpty()
    var loading = root.querySelector('#ar-loading')
    if (loading) {
      loading.hidden = false
      loading.setAttribute('role', 'status')
      loading.setAttribute('aria-live', 'polite')
    }
    root.querySelector('#ar-empty').hidden = true

    loadIndex()
      .then(function (data) {
        if (state.root !== root || !root.isConnected) return
        state.loading = false
        state.posts = (data.posts || []).slice()
        state.topics = data.topics || {}
        state.stats = data.stats || null
        root.removeAttribute('aria-busy')
        if (loading) loading.hidden = true
        root.querySelector('#ar-empty').innerHTML = root._initialEmpty
        render()
      })
      .catch(function () {
        if (state.root !== root || !root.isConnected) return
        state.loading = false
        root.removeAttribute('aria-busy')
        if (loading) loading.hidden = true
        var box = root.querySelector('#ar-empty')
        box.hidden = false
        box.setAttribute('role', 'status')
        box.innerHTML = '<p>文章暂时加载失败，请检查网络后重试。</p><button class="ar-retry ui-retry" type="button">重试</button>'
        box.querySelector('button').onclick = function () { boot() }
      })
  }

  function syncFromUrl () {
    var root = document.querySelector(ROOT_SEL)
    if (!root) { detach(); return }
    if (!state.root) { boot(); return }
    if (querySignature(location.search) === signatureOf(state)) return
    readQuery()
    syncSearchInput()
    render()
  }

  function onPjax () {
    if (!document.querySelector(ROOT_SEL)) { detach(); navItem = null; return }
    boot()
    syncFromUrl()
  }

  function onPop () { syncFromUrl() }

  window.BikoArchives = { refresh: onPjax }
  document.addEventListener('pjax:complete', onPjax)
  window.addEventListener('popstate', onPop)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true })
  } else {
    boot()
  }
})()
