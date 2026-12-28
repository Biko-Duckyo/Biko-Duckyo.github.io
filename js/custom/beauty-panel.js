/*!
 * 访客美化设置面板 · 控制中心内嵌视图（对齐参考站四大分节结构）
 *
 * 挂载到 #bss-drawer[data-mode="beauty"]，复用控制中心这块独立面板，
 * 不再额外叠加独立浮窗或第二层玻璃；顶部仅保留「返回控制面板」按钮。
 * 四大分节对齐 hexo-theme-fomalhaut v1.1.0 并按本站约束实现。
 * 所有状态读写与首帧应用复用 window.BikoBeauty（beauty-boot.js）。
 */
;(function () {
  'use strict'

  if (window.__BIKO_BEAUTY_PANEL__) return
  window.__BIKO_BEAUTY_PANEL__ = true

  var B = window.BikoBeauty
  if (!B) return

  var WIN_ID = 'biko-beauty-win'
  var win = null

  function h (s) { return B.esc(s) }

  function create () {
    var drawer = document.getElementById('bss-drawer')
    if (!drawer || drawer.querySelector('#' + WIN_ID)) return drawer && drawer.querySelector('#' + WIN_ID)
    var s = B.read()
    win = document.createElement('section')
    win.id = WIN_ID
    win.className = 'biko-beauty-win'
    win.setAttribute('aria-label', '美化设置')
    win.innerHTML =
      '<div class="bbw-bar">' +
        '<button type="button" class="bbw-back" data-bs-back aria-label="返回控制面板"><i class="fas fa-arrow-left" aria-hidden="true"></i>返回控制面板</button>' +
      '</div>' +
      '<div class="bbw-body">' +
        '<div class="bs-head"><p class="bbw-lead">访客本地生效，刷新不丢 · 只影响你的浏览器</p>' +
        '<button type="button" class="bs-reset" data-bs-reset title="恢复默认设置"><i class="fas fa-arrows-rotate" aria-hidden="true"></i>恢复默认</button></div>' +

        '<h3 class="bs-h">一、显示偏好</h3>' +
        '<div class="bs-row">' +
          '<label for="bs-opacity">卡片不透明度 <output id="bs-opacity-out">' + s.opacity + '%</output></label>' +
          '<input id="bs-opacity" type="range" min="0" max="100" step="1" value="' + s.opacity + '">' +
          '<div class="bs-limits"><span>0% · 完全透明</span><span>100% · 不透明</span></div>' +
          '<div class="bs-footer"><button type="button" data-bs-reset-opacity>恢复默认 98%</button></div>' +
        '</div>' +
        '<label class="bs-switch"><span>背景滤镜<small>实时调节背景的模糊、饱和度与对比度</small></span>' +
          '<input type="checkbox" id="bs-bgfilter"' + (s.bgFilterOn ? ' checked' : '') + '></label>' +
        '<div class="bs-filter" id="bs-filter-group"' + (s.bgFilterOn ? '' : ' disabled') + '>' +
          '<div class="bs-row">' +
            '<label for="bs-blur">背景模糊程度 <output id="bs-blur-out">' + s.blur + 'px</output></label>' +
            '<input id="bs-blur" type="range" min="0" max="60" step="1" value="' + s.blur + '">' +
          '</div>' +
          '<div class="bs-row">' +
            '<label for="bs-saturate">饱和度 <output id="bs-saturate-out">' + s.saturate + '%</output></label>' +
            '<input id="bs-saturate" type="range" min="0" max="200" step="1" value="' + s.saturate + '">' +
          '</div>' +
          '<div class="bs-row">' +
            '<label for="bs-contrast">对比度 <output id="bs-contrast-out">' + s.contrast + '%</output></label>' +
            '<input id="bs-contrast" type="range" min="0" max="200" step="1" value="' + s.contrast + '">' +
          '</div>' +
          '<div class="bs-footer"><button type="button" data-bs-reset-filter>恢复滤镜默认值</button></div>' +
        '</div>' +
        '<label class="bs-switch"><span>帧率监测<small>下功能区调试用，平时可关</small></span>' +
          '<input type="checkbox" id="bs-fps"' + (fpsOn() ? ' checked' : '') + '></label>' +
        '<label class="bs-switch"><span>自动昼夜<small>按本地日出日落切换，手动切换优先</small></span>' +
          '<input type="checkbox" id="bs-autodn"' + (autoDnOn() ? ' checked' : '') + '></label>' +
        '<div class="bs-row"><label for="bs-dmtier">昼夜过场<small>切换深浅模式时的过场动画</small></label>' +
          '<select id="bs-dmtier">' +
            [['off', '瞬间切换'], ['light', '星球动画'], ['standard', '日落暮色'], ['flourish', '星夜流星']].map(function (t) {
              return '<option value="' + t[0] + '"' + (dmTier() === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'
            }).join('') + '</select></div>' +

        '<h4 class="bs-sub">氛围特效<small>默认仅萤火虫生效</small></h4>' +
        '<div class="bs-effects">' +
          [['universe', '星空特效', '夜间'], ['neon', '霓虹彩灯', '夜间'], ['snow', '雪花特效', '白天'],
           ['fireflies', '萤火虫微光', '默认'], ['cat', '猫咪挂件', '装饰'],
           ['mouse', '听话鼠标', '指针'], ['ripple', '点击涟漪', '点击']].map(function (e) {
            var on = !!(s.effects && s.effects[e[0]])
            return '<label class="bs-fx' + (on ? ' is-on' : '') + '"><input type="checkbox" data-bs-fx="' + e[0] + '"' + (on ? ' checked' : '') + '>' +
              '<span>' + e[1] + '<small>' + e[2] + '</small></span></label>'
          }).join('') + '</div>' +

        '<h3 class="bs-h">二、主题色设置</h3>' +
        '<div class="bs-colors" role="group" aria-label="主题色选择">' +
          '<button type="button" class="bs-color' + (s.color === 'default' ? ' is-on' : '') + '" data-bs-color="default" title="站点默认"><span class="bs-color-dot is-default">默认</span></button>' +
          Object.keys(B.THEME_COLORS).map(function (k) {
            var c = B.THEME_COLORS[k]
            return '<button type="button" class="bs-color' + (s.color === k ? ' is-on' : '') + '" data-bs-color="' + k + '" title="' + h(c[0]) + '" aria-label="' + h(c[0]) + '">' +
              '<span class="bs-color-dot" style="background:' + c[1] + '"></span></button>'
          }).join('') +
          '<label class="bs-color bs-color--custom' + (s.color === 'custom' ? ' is-on' : '') + '" id="bs-custom-label" title="自定义主题色">' +
            '<input type="color" id="bs-custom" value="' + h(s.custom) + '" aria-label="自定义主题色">' +
            '<span class="bs-color-dot is-rainbow"></span></label>' +
        '</div>' +
        '<p class="bs-status" id="bs-color-status">' + colorStatus(s) + '</p>' +

        '<h3 class="bs-h">三、字体设置</h3>' +
        '<label class="bs-select">常规字体<select id="bs-textfont">' +
          Object.keys(B.TEXT_FONTS).map(function (k) {
            return '<option value="' + k + '"' + (s.textFont === k ? ' selected' : '') + '>' + h(B.TEXT_FONTS[k][0]) + '</option>'
          }).join('') + '</select></label>' +
        '<label class="bs-select">代码字体<select id="bs-codefont">' +
          Object.keys(B.CODE_FONTS).map(function (k) {
            return '<option value="' + k + '"' + (s.codeFont === k ? ' selected' : '') + '>' + h(B.CODE_FONTS[k][0]) + '</option>'
          }).join('') + '</select></label>' +

        '<h3 class="bs-h">四、背景设置</h3>' +
        '<div class="bs-bgs" role="group" aria-label="背景选择">' +
          '<button type="button" class="bs-bg' + (s.bg === 'default' ? ' is-on' : '') + '" data-bs-bg="default">站点默认</button>' +
          Object.keys(B.BACKGROUNDS).map(function (k) {
            var g = B.BACKGROUNDS[k]
            return '<button type="button" class="bs-bg' + (s.bg === k ? ' is-on' : '') + '" data-bs-bg="' + k + '">' + h(g[0]) + '</button>'
          }).join('') +
        '</div>' +
        '<div class="bs-sub">壁纸组 · 本地自持</div>' +
        '<div class="bs-wp-cats">' + B.WALLPAPER_CATS.map(function (c, i) {
          return '<button type="button" class="bs-wp-cat' + (i === 0 ? ' is-on' : '') + '" data-bs-wpcat="' + c[0] + '">' + c[1] + '</button>'
        }).join('') + '</div>' +
        '<div class="bs-wp-grid" id="bs-wp-grid">' +
          B.WALLPAPERS.map(function (w) {
            return '<button type="button" class="bs-wp' + (s.bg === 'wp:' + w.id ? ' is-on' : '') + '" data-bs-wp="' + w.id + '" data-cat="' + w.category + '" title="' + h(w.name) + '">' +
              '<img src="' + w.src + '" alt="' + h(w.name) + '" loading="lazy"></button>'
          }).join('') + '</div>' +
        '<div class="bs-sub">动态壁纸 API · 同源代理</div>' +
        '<div class="bs-bgs" role="group" aria-label="动态壁纸">' +
          B.WALLPAPER_APIS.map(function (a) {
            return '<button type="button" class="bs-bg' + (s.bg === 'api:' + a.id ? ' is-on' : '') + '" data-bs-bg="api:' + a.id + '">' + h(a.name) + '</button>'
          }).join('') + '</div>' +
        '<div class="bs-custombg"><input id="bs-custombg" type="url" placeholder="自定义图片链接（https://…）" value="' + h(/^https?:\/\//i.test(s.customBg) ? s.customBg : '') + '" aria-label="自定义背景图片链接">' +
          '<button type="button" id="bs-custombg-apply">应用</button></div>' +
        '<p class="bs-status" id="bs-bg-status"></p>' +
      '</div>'

    var drawer = document.getElementById('bss-drawer')
    if (!drawer) return null
    drawer.appendChild(win)
    bind(win)
    return win
  }

  function fpsOn () {
    try { return localStorage.getItem(B.FPS_KEY) !== '0' } catch (e) { return true }
  }

  function autoDnOn () {
    return !!(window.BikoAutoDayNight && window.BikoAutoDayNight.enabled())
  }

  function dmTier () {
    try {
      var v = localStorage.getItem('biko-dm-tier')
      return ['off', 'light', 'standard', 'flourish'].indexOf(v) >= 0 ? v : 'standard'
    } catch (e) { return 'standard' }
  }

  function colorStatus (s) {
    if (s.color === 'default') return '当前 · 站点默认灰蓝'
    if (s.color === 'custom') return '当前 · 自定义 ' + s.custom.toUpperCase()
    var c = B.THEME_COLORS[s.color]
    return '当前 · ' + (c ? c[0] : '站点默认')
  }

  function fpsSync (on) {
    try { localStorage.setItem(B.FPS_KEY, on ? '1' : '0') } catch (e) { /* ignore */ }
    var btn = document.querySelector('#bss-dock [data-bss-action="fps"]')
    if (btn) {
      var cur = btn.getAttribute('aria-pressed') !== 'false'
      if (cur !== on) btn.click()
    }
  }


  function markWp (root, key) {
    root.querySelectorAll('[data-bs-wp]').forEach(function (b) {
      b.classList.toggle('is-on', key === 'wp:' + b.getAttribute('data-bs-wp'))
    })
    root.querySelectorAll('[data-bs-bg]').forEach(function (b) {
      b.classList.toggle('is-on', key === b.getAttribute('data-bs-bg'))
    })
  }

  function bind (root) {
    var s = B.read()
    function commit (patch) {
      s = Object.assign({}, s, patch)
      B.write(s)
    }
    function status (msg) {
      var el = root.querySelector('#bs-bg-status')
      if (el) el.textContent = msg
    }
    function setFilterEnabled (on) {
      var group = root.querySelector('#bs-filter-group')
      if (group) group.disabled = !on
    }

    // 滑块 input 即实时应用（面板非模态，背后卡片与背景实时可见）；change 落盘
    root.addEventListener('input', function (e) {
      var t = e.target
      if (t.id === 'bs-opacity') {
        root.querySelector('#bs-opacity-out').textContent = t.value + '%'
        commit({ opacity: Number(t.value) })
      } else if (t.id === 'bs-blur') {
        root.querySelector('#bs-blur-out').textContent = t.value + 'px'
        commit({ blur: Number(t.value) })
      } else if (t.id === 'bs-saturate') {
        root.querySelector('#bs-saturate-out').textContent = t.value + '%'
        commit({ saturate: Number(t.value) })
      } else if (t.id === 'bs-contrast') {
        root.querySelector('#bs-contrast-out').textContent = t.value + '%'
        commit({ contrast: Number(t.value) })
      } else if (t.id === 'bs-custom') {
        root.querySelector('#bs-custom-label').classList.add('is-on')
        commit({ custom: t.value, color: 'custom' })
        root.querySelector('#bs-color-status').textContent = colorStatus(B.read())
        markColor(root, 'custom')
      }
    })

    // 动态壁纸预检：同源代理返回图片才应用，失败回退到本地壁纸组，避免背景空白
    function applyDynamic (apiId, label) {
      var probe = new Image()
      var fallback = B.WALLPAPERS[0] ? B.WALLPAPERS[0].src : ''
      probe.onload = function () {
        commit({ bg: 'api:' + apiId })
        status('已应用动态壁纸 · ' + label)
      }
      probe.onerror = function () {
        commit({ bg: fallback ? 'wp:' + B.WALLPAPERS[0].id : 'default' })
        status('动态壁纸暂不可用，已回退本地壁纸')
      }
      probe.src = '/api/wallpaper?src=' + encodeURIComponent(apiId) + '&t=' + Date.now()
    }


    root.addEventListener('change', function (e) {
      var t = e.target
      if (t.id === 'bs-bgfilter') { commit({ bgFilterOn: t.checked }); setFilterEnabled(t.checked) }
      else if (t.id === 'bs-textfont') commit({ textFont: t.value })
      else if (t.id === 'bs-codefont') commit({ codeFont: t.value })
      else if (t.id === 'bs-fps') fpsSync(t.checked)
      else if (t.id === 'bs-autodn' && window.BikoAutoDayNight) window.BikoAutoDayNight.setEnabled(t.checked)
      else if (t.id === 'bs-dmtier') {
        try { localStorage.setItem('biko-dm-tier', t.value) } catch (err) { /* ignore */ }
      } else if (t.hasAttribute('data-bs-fx')) {
        var fx = Object.assign({}, B.read().effects)
        fx[t.getAttribute('data-bs-fx')] = t.checked
        t.closest('.bs-fx').classList.toggle('is-on', t.checked)
        commit({ effects: fx })
      }
    })

    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-bs-back]')) { back(); return }
      var btn = e.target.closest('[data-bs-color]')
      if (btn) {
        commit({ color: btn.getAttribute('data-bs-color') })
        markColor(root, btn.getAttribute('data-bs-color'))
        root.querySelector('#bs-color-status').textContent = colorStatus(B.read())
        return
      }
      var wpcat = e.target.closest('[data-bs-wpcat]')
      if (wpcat) {
        var cat = wpcat.getAttribute('data-bs-wpcat')
        root.querySelectorAll('[data-bs-wpcat]').forEach(function (b) {
          b.classList.toggle('is-on', b === wpcat)
        })
        root.querySelectorAll('[data-bs-wp]').forEach(function (b) {
          b.hidden = b.getAttribute('data-cat') !== cat
        })
        return
      }
      var wp = e.target.closest('[data-bs-wp]')
      if (wp) {
        var key = 'wp:' + wp.getAttribute('data-bs-wp')
        commit({ bg: key })
        markWp(root, key)
        status('已应用本地壁纸')
        return
      }
      var bg = e.target.closest('[data-bs-bg]')
      if (bg) {
        var val = bg.getAttribute('data-bs-bg')
        if (val.indexOf('api:') === 0) {
          var apiId = val.slice(4)
          var api = B.WALLPAPER_APIS.find(function (a) { return a.id === apiId })
          applyDynamic(apiId, api ? api.name : apiId)
          markWp(root, val)
          return
        }
        commit({ bg: val })
        markWp(root, val)
        status('已应用背景')
        return
      }
      if (e.target.closest('#bs-custombg-apply')) {
        var url = root.querySelector('#bs-custombg').value.trim()
        if (!/^https?:\/\/[^\s"')]+$/i.test(url)) { status('请输入有效的 https:// 图片链接'); return }
        commit({ bg: 'custom', customBg: url })
        markBg(root, 'custom')
        status('已应用自定义背景')
        return
      }
      if (e.target.closest('[data-bs-reset-opacity]')) {
        commit({ opacity: B.DEFAULTS.opacity })
        root.querySelector('#bs-opacity').value = B.DEFAULTS.opacity
        root.querySelector('#bs-opacity-out').textContent = B.DEFAULTS.opacity + '%'
        return
      }
      if (e.target.closest('[data-bs-reset-filter]')) {
        commit({ blur: B.DEFAULTS.blur, saturate: B.DEFAULTS.saturate, contrast: B.DEFAULTS.contrast })
        syncUI(root)
        return
      }
      if (e.target.closest('[data-bs-reset]')) {
        B.reset()
        syncUI(root)
        fpsSync(true)
        if (window.BikoAutoDayNight) window.BikoAutoDayNight.setEnabled(false)
        status('已恢复默认设置')
      }
    })
  }

  function markColor (root, key) {
    root.querySelectorAll('[data-bs-color]').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-bs-color') === key)
    })
    root.querySelector('#bs-custom-label').classList.toggle('is-on', key === 'custom')
  }

  function markBg (root, key) {
    root.querySelectorAll('[data-bs-bg]').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-bs-bg') === key)
    })
  }

  function syncUI (root) {
    var s = B.read()
    root.querySelector('#bs-opacity').value = s.opacity
    root.querySelector('#bs-opacity-out').textContent = s.opacity + '%'
    root.querySelector('#bs-bgfilter').checked = s.bgFilterOn
    root.querySelector('#bs-filter-group').disabled = !s.bgFilterOn
    root.querySelector('#bs-blur').value = s.blur
    root.querySelector('#bs-blur-out').textContent = s.blur + 'px'
    root.querySelector('#bs-saturate').value = s.saturate
    root.querySelector('#bs-saturate-out').textContent = s.saturate + '%'
    root.querySelector('#bs-contrast').value = s.contrast
    root.querySelector('#bs-contrast-out').textContent = s.contrast + '%'
    root.querySelector('#bs-fps').checked = fpsOn()
    root.querySelector('#bs-autodn').checked = autoDnOn()
    var tier = root.querySelector('#bs-dmtier')
    if (tier) tier.value = dmTier()
    root.querySelectorAll('[data-bs-fx]').forEach(function (cb) {
      var on = !!(s.effects && s.effects[cb.getAttribute('data-bs-fx')])
      cb.checked = on
      cb.closest('.bs-fx').classList.toggle('is-on', on)
    })
    root.querySelectorAll('[data-bs-wp]').forEach(function (b) {
      b.hidden = b.getAttribute('data-cat') !== 'anime'
    })
    root.querySelectorAll('[data-bs-wpcat]').forEach(function (b, i) {
      b.classList.toggle('is-on', i === 0)
    })
    markWp(root, s.bg)
    root.querySelector('#bs-textfont').value = s.textFont
    root.querySelector('#bs-codefont').value = s.codeFont
    root.querySelector('#bs-custom').value = s.custom
    root.querySelector('#bs-custombg').value = /^https?:\/\//i.test(s.customBg) ? s.customBg : ''
    root.querySelector('#bs-color-status').textContent = colorStatus(s)
    markColor(root, s.color)
    markBg(root, s.bg)
  }

  function open () {
    if (!create()) return
    syncUI(win)
    if (window.__bikoShellSample && window.__bikoShellSample.openBeauty) window.__bikoShellSample.openBeauty()
    else {
      var drawer = document.getElementById('bss-drawer')
      if (drawer) { drawer.dataset.mode = 'beauty'; drawer.classList.add('bss-beauty-mode'); drawer.showModal() }
    }
  }

  function back () {
    if (window.__bikoShellSample && window.__bikoShellSample.openControls) window.__bikoShellSample.openControls()
    else {
      var drawer = document.getElementById('bss-drawer')
      if (drawer) { drawer.dataset.mode = 'controls'; drawer.classList.remove('bss-beauty-mode') }
    }
  }

  function sync () { if (win) syncUI(win) }

  window.BikoBeautyPanel = { open: open, back: back, sync: sync }

  document.addEventListener('pjax:complete', function () { win = null; setTimeout(create, 80) })
  if (document.readyState !== 'loading') create()
  else document.addEventListener('DOMContentLoaded', create)
})()
