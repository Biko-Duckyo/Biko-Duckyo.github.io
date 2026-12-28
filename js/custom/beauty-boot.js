/*!
 * 访客美化设置 · 核心状态与首帧应用（同步加载，防闪）
 *
 * 参考 hexo-theme-fomalhaut v1.1.0「美化设置面板」的四大分节结构，
 * 改为本站本地自持实现：主题色 / 字体 / 背景 / 显示偏好全部走 CSS 变量覆盖，
 * 存 localStorage，不下载外部 CDN 字体或壁纸，不改 node_modules。
 *
 * 本文件在 inject.head 同步执行（无 defer）：
 *   1) 暴露 window.BikoBeauty 给控制中心面板（beauty-panel.js）复用同一套状态与渲染；
 *   2) 首帧立即 apply(read())，把访客已存的主题色/字体/背景/卡片透明度
 *      写成 <style id="biko-beauty-vars">，避免夜间或自定义色进站先闪一下默认色。
 */
;(function () {
  'use strict'

  if (window.BikoBeauty) return

  var KEY = 'biko-beauty:v1'
  var FPS_KEY = 'biko-fpson'

  // 11 预设主题色（对齐参考站色名）+ 自定义 HEX
  var THEME_COLORS = {
    red: ['珊瑚红', '#e05a5a'],
    orange: ['暖杏橙', '#e8914a'],
    yellow: ['蜂蜜金', '#d9ad3c'],
    matcha: ['抹茶绿', '#7fa650'],
    green: ['青绿', '#3aa888'],
    puregreen: ['玉石绿', '#2fb56b'],
    blue: ['晴空蓝', '#3a9bdc'],
    heoblue: ['柔靛蓝', '#5b7fd6'],
    darkblue: ['雾蓝灰', '#5a6b8c'],
    purepurple: ['紫罗兰', '#8b5fc8'],
    pink: ['樱花粉', '#d96a9e']
  }

  // 正文/常规字体：对齐参考站 Fomalhaut 的 7 款，全部本地自托管 woff2（source/fonts/），
  // @font-face 声明见 self-host-fonts.css；自托管字体名在前、本机字体栈兜底在后。
  // 默认系统默认（不引用任何 @font-face，首屏零字体下载），仅选中时才按需加载：
  //   LXGWScreen 走 89 片 unicode-range 分包，其余为整包 woff2。
  var TEXT_FONTS = {
    default: ['系统默认', ''],
    lxgwscreen: ['霞鹜文楷·屏幕版', '"LXGWScreen", "LXGW WenKai Screen", "LXGW WenKai", "霞鹜文楷", "Kaiti SC", serif'],
    lxgw: ['霞鹜文楷', '"LXGW", "LXGW WenKai", "霞鹜文楷", "Kaiti SC", serif'],
    neohei: ['霞鹜新晰黑', '"LXGWNeoXiHei", "LXGW Neo XiHei", "PingFang SC", "Microsoft YaHei", sans-serif'],
    sourcehan: ['思源宋体', '"SourceHanSerif", "Source Han Serif SC", "Noto Serif SC", "Songti SC", serif'],
    zhuziawan: ['筑紫 A 丸', '"ZhuZiAWan", "PingFang SC", "Microsoft YaHei", sans-serif'],
    hytmr: ['汉仪唐美人', '"HYTMR", "Kaiti SC", "STKaiti", "楷体", serif'],
    ttqhb: ['甜甜圈海报', '"TTQHB", "PingFang SC", "Microsoft YaHei", sans-serif']
  }

  // 代码字体：对齐参考站 4 款，本地自托管 woff2，本机等宽兜底
  var CODE_FONTS = {
    default: ['系统等宽', ''],
    monaco: ['Monaco', '"Monaco_1", Monaco, "SF Mono", Consolas, monospace'],
    consolas: ['Consolas', '"Consolas_1", Consolas, "Courier New", monospace'],
    maple: ['Maple Mono', '"MapleMono_1", "Maple Mono", "Fira Code", "JetBrains Mono", monospace'],
    hack: ['Hack', '"Hack_1", Hack, "JetBrains Mono", Consolas, monospace']
  }

  // 背景：本地渐变 / 纯色（无外链壁纸组与动态 API）
  var BACKGROUNDS = {
    'gradient-1': ['渐变 · 暮紫', 'linear-gradient(135deg, #544a7d, #ffd452)'],
    'gradient-2': ['渐变 · 晴空', 'linear-gradient(160deg, #7f7fd5, #86a8e7, #91eae4)'],
    'gradient-3': ['渐变 · 暮色', 'linear-gradient(135deg, #5c7d, #6c5b7b, #c06c84)'],
    'solid-1': ['纯色 · 雾粉', '#ecb1b1'],
    'solid-2': ['纯色 · 嫩绿', '#d3ebac'],
    'solid-3': ['纯色 · 薄荷', '#ace9ce']
  }

  var DEFAULTS = {
    color: 'default',      // default | 11 色键 | custom
    custom: '#c74bd0',
    textFont: 'default',
    codeFont: 'default',
    bg: 'default',         // default | BACKGROUNDS 键 | custom
    customBg: '',
    opacity: 100,          // 卡片不透明度 0-100
    blur: 6                // 背景模糊 0-20px
  }

  function esc (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    })
  }

  function validHex (s) { return /^#[0-9a-f]{6}$/i.test(String(s || '')) }

  function hexToRgb (hex) {
    return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) })
  }

  function mix (hex, other, ratio) {
    var a = hexToRgb(hex)
    var b = hexToRgb(other)
    return '#' + a.map(function (v, i) {
      return Math.round(v * (1 - ratio) + b[i] * ratio).toString(16).padStart(2, '0')
    }).join('')
  }

  // WCAG 相对亮度：决定强调色上的文字用深色还是白色
  function onInk (hex) {
    var lum = hexToRgb(hex).map(function (v) {
      v /= 255
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * lum[0] + 0.7152 * lum[1] + 0.0722 * lum[2] > 0.19 ? '#141a1c' : '#ffffff'
  }

  function read () {
    var s = {}
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch (e) { s = {} }
    var out = {}
    Object.keys(DEFAULTS).forEach(function (k) {
      out[k] = s[k] === undefined ? DEFAULTS[k] : s[k]
    })
    if (!validHex(out.custom)) out.custom = DEFAULTS.custom
    out.opacity = Math.min(100, Math.max(0, Number(out.opacity) || 0))
    out.blur = Math.min(20, Math.max(0, Number(out.blur) || 0))
    return out
  }

  function write (settings) {
    try { localStorage.setItem(KEY, JSON.stringify(settings)) } catch (e) { /* 隐私模式忽略 */ }
    apply(settings)
  }

  function reset () {
    try { localStorage.removeItem(KEY) } catch (e) { /* ignore */ }
    apply(DEFAULTS)
  }

  function buildCSS (s) {
    var rules = []
    var color = s.color === 'custom' ? s.custom : (THEME_COLORS[s.color] ? THEME_COLORS[s.color][1] : '')
    if (color && validHex(color)) {
      var ink = onInk(color)
      var rgb = hexToRgb(color).join(', ')
      rules.push(':root,html[data-theme=dark]{' +
        '--accent:' + color + ';--accent-2:' + mix(color, '#ffffff', 0.22) + ';' +
        '--accent-strong:' + mix(color, '#000000', 0.14) + ';' +
        '--accent-soft:rgba(' + rgb + ',.16);--accent-fg:' + ink + ';' +
        '--bss-selected:' + color + ';--bss-on-selected:' + ink +
        ';--biko-beauty-color:' + color + '}')
    }
    var tf = TEXT_FONTS[s.textFont]
    if (tf && tf[1]) rules.push(':root{--ui-font:' + tf[1] + ';--font-ui:' + tf[1] + '}')
    var cf = CODE_FONTS[s.codeFont]
    if (cf && cf[1]) rules.push(':root{--ui-mono:' + cf[1] + ';--ui-font-mono:' + cf[1] + ';--code-font:' + cf[1] + '}' +
      'code,pre,kbd,samp{font-family:' + cf[1] + '}')

    var filter = 'blur(' + s.blur + 'px) saturate(108%) contrast(105%)'
    var bg = ''
    if (BACKGROUNDS[s.bg]) bg = BACKGROUNDS[s.bg][1]
    else if (s.bg === 'custom' && /^https?:\/\/[^\s"')]+$/i.test(s.customBg)) {
      bg = 'url("' + esc(s.customBg) + '") no-repeat center center'
    }
    if (bg) rules.push('body::before{background:' + bg + ';background-size:cover!important}')
    rules.push('body::before{filter:' + filter + '}')
    if (s.opacity < 100) {
      rules.push(':root{--card:color-mix(in srgb, var(--ui-surface) ' + s.opacity + '%, transparent)}')
    }
    return rules.join('\n')
  }

  function apply (settings) {
    var s = settings || read()
    var style = document.getElementById('biko-beauty-vars')
    if (!style) {
      style = document.createElement('style')
      style.id = 'biko-beauty-vars'
    }
    style.textContent = buildCSS(s)
    // appendChild 对已存在节点是「移到末尾」，保证覆盖所有站点样式表
    document.head.appendChild(style)
    document.documentElement.setAttribute('data-beauty-color', s.color)
  }

  window.BikoBeauty = {
    KEY: KEY,
    FPS_KEY: FPS_KEY,
    THEME_COLORS: THEME_COLORS,
    TEXT_FONTS: TEXT_FONTS,
    CODE_FONTS: CODE_FONTS,
    BACKGROUNDS: BACKGROUNDS,
    DEFAULTS: DEFAULTS,
    read: read,
    write: write,
    reset: reset,
    apply: apply,
    buildCSS: buildCSS,
    validHex: validHex,
    esc: esc
  }

  apply(read())
  // 首帧 head 尚未解析完，DOMContentLoaded 后再置末一次，防止被后续样式表覆盖
  document.addEventListener('DOMContentLoaded', function () { apply() }, { once: true })
})()
