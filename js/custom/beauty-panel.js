/*!
 * 访客美化设置面板 · 控制中心面板 UI
 *
 * 挂载到下功能区控制中心的 #bss-drawer[data-mode="controls"]，作为「美化设置」分区。
 * 四大分节对齐 hexo-theme-fomalhaut v1.1.0，并按本站实际删减：
 *   一、显示偏好：只保留卡片透明度 / 背景模糊 / 帧率监测三项可落地控件，
 *       删去本站无对应实现的氛围特效、互动挂件与侧栏布局类开关；
 *   二、主题色设置：11 预设色 + 自定义 HEX（完整保留）；
 *   三、字体设置：常规字体 / 代码字体（本机字体栈，不下载 CDN）；
 *   四、背景设置：渐变 / 纯色 / 自定义图片链接，删去外链壁纸组与动态接口。
 * 所有状态读写与首帧应用复用 window.BikoBeauty（beauty-boot.js）。
 */
;(function () {
  'use strict'

  if (window.__BIKO_BEAUTY_PANEL__) return
  window.__BIKO_BEAUTY_PANEL__ = true

  var B = window.BikoBeauty
  if (!B) return

  function h (s) { return B.esc(s) }

  function mount () {
    var drawer = document.getElementById('bss-drawer')
    if (!drawer || drawer.querySelector('.bss-beauty')) return
    var s = B.read()

    var section = document.createElement('section')
    section.className = 'bss-beauty'
    section.setAttribute('aria-label', '美化设置')
    section.innerHTML =
      '<div class="bs-head"><p class="bss-section-title">美化设置</p>' +
      '<button type="button" class="bs-reset" data-bs-reset title="恢复默认设置"><i class="fas fa-arrows-rotate" aria-hidden="true"></i>恢复默认</button></div>' +
      '<p class="bs-note">访客本地生效，刷新不丢 · 只影响你的浏览器</p>' +

      '<h3 class="bs-h">一、显示偏好</h3>' +
      '<div class="bs-row">' +
        '<label for="bs-opacity">卡片不透明度 <output id="bs-opacity-out">' + s.opacity + '%</output></label>' +
        '<input id="bs-opacity" type="range" min="0" max="100" step="1" value="' + s.opacity + '">' +
      '</div>' +
      '<div class="bs-row">' +
        '<label for="bs-blur">背景模糊 <output id="bs-blur-out">' + s.blur + 'px</output></label>' +
        '<input id="bs-blur" type="range" min="0" max="20" step="1" value="' + s.blur + '">' +
      '</div>' +
      '<label class="bs-switch"><span>帧率监测<small>下功能区调试用，平时可关</small></span>' +
        '<input type="checkbox" id="bs-fps"' + (fpsOn() ? ' checked' : '') + '></label>' +
      '<label class="bs-switch"><span>自动昼夜<small>按本地日出日落切换，手动切换优先</small></span>' +
        '<input type="checkbox" id="bs-autodn"' + (autoDnOn() ? ' checked' : '') + '></label>' +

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
      '<div class="bs-custombg"><input id="bs-custombg" type="url" placeholder="自定义图片链接（https://…）" value="' + h(/^https?:\/\//i.test(s.customBg) ? s.customBg : '') + '" aria-label="自定义背景图片链接">' +
        '<button type="button" id="bs-custombg-apply">应用</button></div>' +
      '<p class="bs-status" id="bs-bg-status"></p>'

    drawer.appendChild(section)
    bind(section)
  }

  function fpsOn () {
    try { return localStorage.getItem(B.FPS_KEY) !== '0' } catch (e) { return true }
  }

  function autoDnOn () {
    return !!(window.BikoAutoDayNight && window.BikoAutoDayNight.enabled())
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

    root.addEventListener('input', function (e) {
      var t = e.target
      if (t.id === 'bs-opacity') {
        root.querySelector('#bs-opacity-out').textContent = t.value + '%'
        commit({ opacity: Number(t.value) })
      } else if (t.id === 'bs-blur') {
        root.querySelector('#bs-blur-out').textContent = t.value + 'px'
        commit({ blur: Number(t.value) })
      } else if (t.id === 'bs-custom') {
        root.querySelector('#bs-custom-label').classList.add('is-on')
        commit({ custom: t.value, color: 'custom' })
        root.querySelector('#bs-color-status').textContent = colorStatus(B.read())
        markColor(root, 'custom')
      }
    })

    root.addEventListener('change', function (e) {
      var t = e.target
      if (t.id === 'bs-textfont') commit({ textFont: t.value })
      else if (t.id === 'bs-codefont') commit({ codeFont: t.value })
      else if (t.id === 'bs-fps') fpsSync(t.checked)
      else if (t.id === 'bs-autodn' && window.BikoAutoDayNight) window.BikoAutoDayNight.setEnabled(t.checked)
    })

    root.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-bs-color]')
      if (btn) {
        commit({ color: btn.getAttribute('data-bs-color') })
        markColor(root, btn.getAttribute('data-bs-color'))
        root.querySelector('#bs-color-status').textContent = colorStatus(B.read())
        return
      }
      var bg = e.target.closest('[data-bs-bg]')
      if (bg) {
        commit({ bg: bg.getAttribute('data-bs-bg') })
        markBg(root, bg.getAttribute('data-bs-bg'))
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
    root.querySelector('#bs-blur').value = s.blur
    root.querySelector('#bs-blur-out').textContent = s.blur + 'px'
    root.querySelector('#bs-fps').checked = fpsOn()
    root.querySelector('#bs-autodn').checked = autoDnOn()
    root.querySelector('#bs-textfont').value = s.textFont
    root.querySelector('#bs-codefont').value = s.codeFont
    root.querySelector('#bs-custom').value = s.custom
    root.querySelector('#bs-custombg').value = /^https?:\/\//i.test(s.customBg) ? s.customBg : ''
    root.querySelector('#bs-color-status').textContent = colorStatus(s)
    markColor(root, s.color)
    markBg(root, s.bg)
  }

  document.addEventListener('pjax:complete', function () { setTimeout(mount, 80) })
  if (document.readyState !== 'loading') mount()
  else document.addEventListener('DOMContentLoaded', mount)
})()
