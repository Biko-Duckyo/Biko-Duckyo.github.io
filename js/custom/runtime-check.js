/*!
 * 运行期模块自检 —— window.__bikoCheck()
 * ==================================================================
 * 参考 Fomalhaut fomal.js 的 __fomal.check()：集中声明各自定义脚本
 * 「应暴露的公共符号」，加载后在控制台一行自查，缺文件 / 被改名 / 加载顺序错立即可见。
 *
 * 只列稳定的公共 API，不列内部临时变量；按页面类型可选检查（部分脚本仅首页或
 * 特定页注入）。控制台执行 __bikoCheck() 返回 { version, ok, missing, checked }。
 * 调试模式（?debug=1 或 localhost）在 load 后自动打印结果，平时零输出。
 */
;(function () {
  'use strict'

  if (window.__bikoCheck) return

  var VERSION = '2026-12-28'

  // 全站必载：核心引导 / 导航 / 右键 / 反馈 / 美化 / 状态核心
  var CORE = {
    'beauty-boot.js': ['BikoBeauty'],
    'auto-daynight.js': ['BikoAutoDayNight'],
    'home-footer-fun.js': ['BikoMood'],
    'biko-mood-slots.js': ['__BIKO_MOOD_SLOTS__'],
    'nav.js': ['switchNightMode'],
    'rightmenu.js': ['__BIKO_RIGHTMENU__'],
    'interaction-feedback.js': ['BikoFeedback'],
    'home-entry.js': ['BikoHomeEntry'],
    'fontawesome-guard.js': ['__BIKO_FA__'],
    'dock-read-progress.js': ['__BIKO_DOCK_READ_PROGRESS__'],
    'share-card.js': ['__BIKO_POST_SHARE__'],
    'desktop-shell-sample.js': ['__bikoShellSample'],
    'beauty-panel.js': ['__BIKO_BEAUTY_PANEL__'],
    'access-gates.js': ['BikoAccessGate'],
    'site-search.js': ['BikoSearch']
  }

  // 全站注入、加载即暴露的附加模块（存在脚本标签才校验其符号）。
  // 页面级单例（worklog_calendar / gallery_page / subpage_theme 等）只在对应页面 boot 后才挂符号，
  // 不属于「脚本是否加载」范畴，由构建期 jsdom 测试保证，故不列于此避免误报。
  var OPTIONAL = {
    'home_hub.js': ['__bikoShowWelcome'],
    'weather.js': ['__BIKO_WX_BIND__'],
    'music_page.js': ['__BIKO_MP_BOOTED'],
    'code-image.js': ['BikoCodeImage'],
    'tool-electric.js': ['BikoToolElectric']
  }

  function hasScript (name) {
    var tags = document.getElementsByTagName('script')
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].src && tags[i].src.indexOf('/' + name) !== -1) return true
    }
    return false
  }

  function check () {
    var missing = []
    var checked = 0
    function verify (map, optional) {
      Object.keys(map).forEach(function (file) {
        if (optional && !hasScript(file)) return
        checked++
        map[file].forEach(function (sym) {
          if (typeof window[sym] === 'undefined') missing.push(file + ' → ' + sym)
        })
      })
    }
    verify(CORE, false)
    verify(OPTIONAL, true)
    return { version: VERSION, ok: missing.length === 0, missing: missing, checked: checked }
  }

  window.__bikoCheck = check

  var debug = /[?&]debug=1(&|$)/.test(location.search) ||
    location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  if (debug) {
    window.addEventListener('load', function () {
      setTimeout(function () {
        var r = check()
        if (r.ok) console.log('%c[biko] 站点脚本自检通过 ' + r.version, 'color:#4f90d9')
        else console.warn('[biko] 自检发现缺失（有文件没加载或被改名）:', r.missing)
      }, 300)
    })
  }
})()
