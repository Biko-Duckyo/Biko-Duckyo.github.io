// ======================================================
// Biko 自定义顶栏交互（复刻 superq314.github.io）
// 1) 中间时钟每秒刷新
// 2) 菜单条鼠标滚轮横向滚动
// 3) 移动端导航独立于主题节点，与桌面菜单共用构建期数据
// 4) 统一明暗切换 switchNightMode（星球旋转动画），齿轮/顶栏共用
// ======================================================
(function () {
  var timer = null
  function addZero(v) { return v < 10 ? '0' + v : '' + v }
  var weekMap = { 0: '日', 1: '一', 2: '二', 3: '三', 4: '四', 5: '五', 6: '六' }

  // 时钟：与左侧天气/定位胶囊同风格，带时钟图标
  function setTime() {
    if (window.innerWidth <= 768 || document.hidden) return
    var box = document.getElementById('message-date-box')
    if (!box) return
    var t = new Date()
    var timeStr =
      addZero(t.getHours()) + ':' + addZero(t.getMinutes()) + ':' + addZero(t.getSeconds())
    var html = '<i class="fas fa-clock"></i><span>' + timeStr + '</span>' +
      '<span class="bn-weekday">星期' + weekMap[t.getDay()] + '</span>'
    if (box._bikoHtml !== html) { box.innerHTML = html; box._bikoHtml = html }
  }

  // 顶栏右区按钮：改写为「图标 + 文字」结构，文字常规收起、悬停右区展开。
  // 同时兼容原本就是 <i> 图标 的写法（保留原图标作为 glyph）。
  // 注意：只做「视觉包装」，不要动 #search-button / .search 的类名与层级，
  // 也不要在本文件里给搜索按钮额外绑定 click —— 主题 local_search 已卸载，
  // 点击由 /js/custom/site-search.js 在 document 上委托接管，重复绑定会双开/双关。
  function decorateIcon(btn, label) {
    if (!btn || btn.__bikoDecorated) return
    btn.__bikoDecorated = true
    // 纯图标按钮（如明暗切换）：只保留 ☀/🌙 图标，不包「图标 + 文字」结构。
    // 由顶栏标记 data-bn-no-label="true" 控制，便于后续按需增删。
    if (btn.getAttribute('data-bn-no-label') === 'true') {
      btn.classList.add('bn-icon-only')
      if (!btn.getAttribute('title')) btn.setAttribute('title', label)
      if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', label)
      return
    }
    var glyph = document.createElement('span')
    glyph.className = 'bn-icon-glyph'
    var inner = btn.querySelector('i, svg')
    if (inner) glyph.appendChild(inner)
    var text = document.createElement('span')
    text.className = 'bn-icon-text'
    text.textContent = label
    btn.textContent = ''
    btn.appendChild(glyph)
    btn.appendChild(text)
    if (!btn.getAttribute('title')) btn.setAttribute('title', label)
    if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', label)
  }
  function decorateNavIcons() {
    var icons = document.querySelectorAll('.bn-right .bn-icon')
    for (var i = 0; i < icons.length; i++) {
      var btn = icons[i]
      var label = btn.getAttribute('data-bn-label') || btn.getAttribute('title') || '切换'
      decorateIcon(btn, label)
    }
  }

  // 顶栏搜索按钮：不要在这里绑定！
  // 主题 local_search 已卸载（search.use 置空），#local-search 弹层与
  // local-search.js 均不再注入；点击由 site-search.js 委托
  // #search-button > .search 打开自建聚合面板。这里只需保证该选择器
  // 能命中（结构见 scripts/biko-index.js 拼出的右区 HTML）。

  var pageTools = [
    ['biko-assistant-load', '多多助手', 'fa-comment'],
    ['mobile-toc-button', '文章目录', 'fa-list'],
    ['readmode', '阅读模式', 'fa-book-open'],
    ['translateLink', '简繁转换', 'fa-language'],
    ['hide-aside-btn', '切换侧栏', 'fa-columns'],
    ['music-toggle', '音乐播放器', 'fa-music'],
    ['go-up', '回到顶部', 'fa-arrow-up']
  ]
  function syncMobileTools() {
    var box = document.getElementById('bn-page-tools')
    if (!box) return
    box.textContent = ''
    pageTools.forEach(function (tool) {
      if (!document.getElementById(tool[0])) return
      if (tool[0] === 'go-up' && window.scrollY <= 400) return
      if (tool[0] === 'music-toggle' && /^\/music\/?$/.test(location.pathname)) return
      if (tool[0] === 'hide-aside-btn' && window.matchMedia && window.matchMedia('(max-width: 768px)').matches) return
      var button = document.createElement('button')
      button.type = 'button'
      button.dataset.navTool = tool[0]
      var glyph = document.createElement('i')
      glyph.className = 'fas ' + tool[2]
      glyph.setAttribute('aria-hidden', 'true')
      button.appendChild(glyph)
      button.appendChild(document.createTextNode(tool[1]))
      box.appendChild(button)
    })
    box.parentElement.hidden = !box.children.length
  }
  function closeMobileNav() {
    var dialog = document.getElementById('bn-mobile-nav')
    if (dialog && dialog.open) dialog.close()
  }
  window.Navvisible = function () {
    var dialog = document.getElementById('bn-mobile-nav')
    if (!dialog) return
    if (dialog.open) { closeMobileNav(); return }
    syncMobileTools()
    dialog.showModal()
    document.body.classList.add('biko-menu-open')
    var trigger = document.querySelector('.bn-burger')
    if (trigger) trigger.setAttribute('aria-expanded', 'true')
  }
  function bindMobileNav() {
    var dialog = document.getElementById('bn-mobile-nav')
    if (!dialog || dialog.__bikoBound) return
    dialog.__bikoBound = true
    dialog.addEventListener('close', function () {
      document.body.classList.remove('biko-menu-open')
      var trigger = document.querySelector('.bn-burger')
      if (trigger) trigger.setAttribute('aria-expanded', 'false')
    })
    dialog.addEventListener('click', function (event) {
      var action = event.target.closest('[data-nav-close], [data-nav-tool], a[href]')
      // Native dialog backdrop clicks target the dialog itself; its inner padding remains usable.
      var rect = dialog.getBoundingClientRect()
      var outside = event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)
      if (!action && !outside) return
      closeMobileNav()
      if (action && action.dataset.navTool) {
        var target = document.getElementById(action.dataset.navTool)
        if (target) target.click()
      }
    })
  }
  function syncMobilePage() {
    var title = document.querySelector('.bn-page-title')
    var heading = document.querySelector('#content-inner h1, #post-info h1, #page-site-info h1')
    if (title) title.textContent = location.pathname === '/' ? 'Home' : heading ? heading.textContent : document.title.split(' | ')[0]
    document.querySelectorAll('.bn-drawer-links a').forEach(function (link) {
      var path = location.pathname
      var href = link.getAttribute('href')
      var active = href === '/' ? path === '/' : path.indexOf(href) === 0
      if (href === '/archives/' && /^\/(\d{4}\/|tags\/|categories\/)/.test(path)) active = true
      if (active) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
  }
  // Persistent listeners use fresh DOM nodes after Pjax, rather than retaining old dialogs.
  if (!window.__bikoMobileNavEvents) {
    window.__bikoMobileNavEvents = true
    window.addEventListener('resize', function () {
      if (window.innerWidth > 768) closeMobileNav()
    })
    window.addEventListener('scroll', function () {
      document.body.classList.toggle('biko-scrolled', window.scrollY > 400)
    }, { passive: true })
    document.addEventListener('pjax:send', closeMobileNav)
    document.addEventListener('keydown', function (event) {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.bn-right [role="button"]')) {
        event.preventDefault()
        event.target.click()
      }
      // Esc 清二级菜单的 :focus-within 残留焦点与手机抽屉，避免返回后子菜单常开。
      if (event.key === 'Escape') {
        var active = document.activeElement
        if (active && active.closest && active.closest('.bn-menu .menu-item-main.has-child, .bn-right [role="button"]')) active.blur()
        closeMobileNav()
      }
    })
    // BFCache 恢复时清掉可能残留的抽屉状态与滚动锁（Pjax 不触发 pageshow）。
    window.addEventListener('pageshow', function (event) {
      if (!event.persisted) return
      closeMobileNav()
      document.body.classList.remove('biko-menu-open')
      var trigger = document.querySelector('.bn-burger')
      if (trigger) trigger.setAttribute('aria-expanded', 'false')
      clearStaleSky()
    })
  }

  // 菜单条横向滚轮
  function bindWheel() {
    var item = document.querySelector('.menu-container .menu-item')
    if (!item || item.__wheelBound) return
    item.__wheelBound = true
    item.addEventListener('wheel', function (e) {
      if (item.scrollWidth <= item.clientWidth) return
      e.preventDefault()
      item.scrollLeft += -e.deltaY
    }, { passive: false })
  }

  function realDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark'
  }
  // 统一「目标语义」：图标与文案都表达「点击后切换到哪种外观」。
  // 深夜模式显示太阳 /「切换到浅色外观」，浅昼模式显示月亮 /「切换到深色外观」，
  // 与参考站 Fomalhaut 及灵动岛控制中心一致，避免「显示当前还是目标」的歧义。
  function updateAllIcons() {
    var nowDark = realDark()
    var goal = nowDark ? '浅色' : '深色'
    var goalLabel = '切换到' + goal + '外观'
    var modeIcon = document.getElementById('modeicon')
    if (modeIcon) modeIcon.setAttribute('xlink:href', nowDark ? '#icon-sun' : '#icon-moon')
    var gearIcons = document.querySelectorAll('#rightside-config-show button[title*="dark"] i, ' +
      '#rightside-config-show button[title*="night"] i, #rightside-config-hide #darkmode i')
    for (var i = 0; i < gearIcons.length; i++) {
      gearIcons[i].className = nowDark ? 'fas fa-sun' : 'fas fa-moon'
    }
    // 右键菜单图标曾写死 fa-moon，随主题同步并明确目标文案
    var rmIcon = document.querySelector('#menu-darkmode i')
    if (rmIcon) rmIcon.className = nowDark ? 'fas fa-sun' : 'fas fa-moon'
    var rmText = document.querySelector('#menu-darkmode span')
    if (rmText) rmText.textContent = goalLabel
    // 顶栏与齿轮按钮的 title 明确为切换目标，取代中性的「日间和夜间模式切换」
    var darkmodeBtn = document.getElementById('darkmode')
    if (darkmodeBtn) darkmodeBtn.title = goalLabel
    var navThemeBtn = document.querySelector('.bn-icon[onclick*="switchNightMode"]')
    if (navThemeBtn) navThemeBtn.title = goalLabel
  }
  window.__bikoUpdateModeIcons = updateAllIcons

  function clearStaleSky() {
    document.querySelectorAll('.Cuteen_DarkSky,.dm-stage').forEach(function (sky) {
      if (sky.parentNode) sky.parentNode.removeChild(sky)
    })
    window.__bikoSkyPlaying = false
  }

  /* 昼夜过场四档（对齐参考站 dm-tier，存 localStorage['biko-dm-tier']）：
     off       瞬时切换，无动画
     light     本站既有星球动画（Cuteen_DarkSky）
     standard  日落 → 暮色 → 星夜过场（dm-stage）
     flourish  在 standard 基础上增加星光与流星
     尊重 prefers-reduced-motion，自动降为 off。 */
  function dmTier() {
    try {
      var v = localStorage.getItem('biko-dm-tier')
      return ['off', 'light', 'standard', 'flourish'].indexOf(v) >= 0 ? v : 'standard'
    } catch (e) { return 'standard' }
  }
  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }
  function dmOrigin() {
    var icon = document.getElementById('modeicon')
    if (icon && icon.getBoundingClientRect) {
      var r = icon.getBoundingClientRect()
      if (r.width || r.height) return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
    }
    return { x: window.innerWidth - 48, y: 64 }
  }
  function buildStage(toDark, tier) {
    var node = document.createElement('div')
    node.className = 'dm-stage'
    node.setAttribute('data-to', toDark ? 'dark' : 'light')
    node.setAttribute('data-tier', tier)
    var stars = ''
    if (tier === 'flourish') {
      var n = 36
      for (var i = 0; i < n; i++) {
        stars += '<i style="--sx:' + (Math.random() * 100).toFixed(1) + '%;--sy:' + (Math.random() * 65 + 2).toFixed(1) +
          '%;--sd:' + (450 + Math.random() * 700).toFixed(0) + 'ms"></i>'
      }
    }
    node.innerHTML = '<div class="dm-sky"></div><div class="dm-dusk"></div><div class="dm-stars">' + stars +
      '</div><div class="dm-sun"></div><div class="dm-moon"></div><div class="dm-horizon"></div><div class="dm-meteor"></div>'
    var o = dmOrigin()
    node.style.setProperty('--dm-x', o.x + 'px')
    node.style.setProperty('--dm-y', o.y + 'px')
    document.body.appendChild(node)
    setTimeout(function () { node.classList.add('is-reveal') }, 60)
    setTimeout(function () {
      node.classList.add('is-done')
      setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node) }, 700)
    }, tier === 'flourish' ? 1500 : 1200)
    return node
  }

  // 统一明暗切换：按档位播放过场 → 触发原生 #darkmode → 同步图标
  window.__bikoSwitching = false
  window.switchNightMode = function () {
    if (window.__bikoSwitching || window.__bikoSkyPlaying) return
    var tier = reducedMotion() ? 'off' : dmTier()
    if (tier === 'off') {
      var btn = document.getElementById('darkmode')
      if (btn) btn.click()
      updateAllIcons()
      return
    }
    var toDark = document.documentElement.getAttribute('data-theme') !== 'dark'
    window.__bikoSkyPlaying = true
    if (tier === 'light') {
      var existedSky = document.getElementsByClassName('Cuteen_DarkSky')[0]
      if (!existedSky) {
        document.body.insertAdjacentHTML('beforeend',
          '<div class="Cuteen_DarkSky"><div class="Cuteen_DarkPlanet"></div></div>')
      }
      setTimeout(function () {
        window.__bikoSwitching = true
        var btn0 = document.getElementById('darkmode')
        if (btn0) btn0.click()
        setTimeout(function () { window.__bikoSwitching = false; updateAllIcons() }, 80)
        var sky = document.getElementsByClassName('Cuteen_DarkSky')[0]
        setTimeout(function () {
          if (sky) {
            sky.style.transition = 'opacity 1.2s'
            sky.style.opacity = '0'
            setTimeout(function () {
              if (sky && sky.parentNode) sky.parentNode.removeChild(sky)
              window.__bikoSkyPlaying = false
            }, 1300)
          } else {
            window.__bikoSkyPlaying = false
          }
        }, 900)
      }, 1000)
    } else {
      // standard / flourish
      buildStage(toDark, tier)
      setTimeout(function () {
        window.__bikoSwitching = true
        var btn1 = document.getElementById('darkmode')
        if (btn1) btn1.click()
        setTimeout(function () { window.__bikoSwitching = false; updateAllIcons() }, 80)
      }, 520)
      setTimeout(function () { window.__bikoSkyPlaying = false }, tier === 'flourish' ? 1600 : 1300)
    }
  }

  // 齿轮面板里的 #darkmode：拦截并改走星球动画（重入时放行原生切换）
  document.addEventListener('click', function (e) {
    var t = e.target
    if (!t || !t.closest) return
    var d = t.closest('#darkmode')
    if (d && !window.__bikoSwitching) {
      e.preventDefault()
      e.stopPropagation()
      window.switchNightMode()
    }
  }, true)

  // 顶栏三栏避让：实测左/右区实际宽度写入 CSS 变量，
  // 供 .bn-menu 的 max-width 精确扣除（见 custom_nav.css），避免中区菜单压到胶囊。
  // 注意：JS 未执行 / pjax 中元素缺失时不要写入兜底大值（旧代码写 300/110，
  // 会让 600~1100px 视口下的 max-width 变成负数），改为写 0 并交给 CSS 的
  // min() 上限与媒体查询分段预算兜底。
  var navRO = null
  var navROTargets = null
  function syncNavMetrics() {
    var nav = document.querySelector('.menu-container .biko-nav') || document.querySelector('.biko-nav')
    var menu = document.querySelector('.bn-menu')
    if (!nav || !menu) return
    var left = nav.querySelector('.bn-left')
    var right = nav.querySelector('.bn-right')
    var lw = left ? left.offsetWidth : 0
    var rw = right ? right.offsetWidth : 0
    menu.style.setProperty('--bn-left-w', lw + 'px')
    menu.style.setProperty('--bn-right-w', rw + 'px')
  }
  function watchNavMetrics() {
    if (typeof ResizeObserver !== 'function') return
    var left = document.querySelector('.bn-left')
    var right = document.querySelector('.bn-right')
    if (!left && !right) return
    // Pjax 换页会用新节点替换 .bn-left/.bn-right，而 ResizeObserver 仍盯着旧引用，
    // 于是三栏避让变量在换页后不再更新（只有手动改窗口宽度才偶发修正）。
    // 这里检测目标已失效 / 已变更就重建观察器，确保始终盯着当前文档里的节点。
    var next = [left, right].filter(Boolean)
    var same = navRO && navROTargets && navROTargets.length === next.length &&
      next.every(function (el, i) { return el === navROTargets[i] })
    if (same) return
    if (navRO) { navRO.disconnect(); navRO = null }
    navROTargets = next
    navRO = new ResizeObserver(function () { syncNavMetrics() })
    next.forEach(function (el) { navRO.observe(el) })
  }

  function init() {
    if (!document.querySelector('#bn-mobile-nav[open]')) document.body.classList.remove('biko-menu-open')
    document.body.classList.toggle('biko-scrolled', window.scrollY > 400)
    bindMobileNav()
    syncMobilePage()
    setTime()
    if (!timer) timer = setInterval(setTime, 1000)
    decorateNavIcons()
    bindWheel()
    updateAllIcons()
    syncNavMetrics()
    watchNavMetrics()
  }

  if (document.readyState !== 'loading') init()
  else document.addEventListener('DOMContentLoaded', init)
  document.addEventListener('pjax:complete', function () {
    clearStaleSky()
    window.__bikoSwitching = false
    setTimeout(init, 200)
  })
})()
