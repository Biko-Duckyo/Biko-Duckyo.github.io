/*!
 * 下功能区外圈彩虹阅读进度条
 *
 * 做什么：
 *   仅博客文章页给 #bss-dock 外圈画一条从左上角顺时针推进的彩虹边线，
 *   进度 = 正文滚动位置 / 可滚动高度，随滚动实时更新一个 CSS 变量
 *   --read-progress (0~1)，由 dock-read-progress.css 渲染成 conic-gradient 环。
 *
 * 文章页判定：
 *   用 Hexo 构建期给 #body-wrap 打的 class：文章页为 class="post"（无 type-*），
 *   自定义页为 "page" 或 "post type-mods" 等，能覆盖 /lect/02/ 这类非日期 permalink。
 *
 * 性能与生命周期：
 *   - passive 滚动监听 + rAF 节流，一帧最多写一次变量；
 *   - 非文章页彻底移除监听与 body 类，不空转；
 *   - Pjax 换页 / popstate / resize 时重算，页面隐藏跳过；
 *   - 幂等守卫，defer 加载（非 data-pjax），自带 pjax:complete。
 */
;(function () {
  'use strict'

  if (window.__BIKO_DOCK_READ_PROGRESS__) return
  window.__BIKO_DOCK_READ_PROGRESS__ = true

  var raf = 0
  var bound = false

  function isBlogPost () {
    var wrap = document.getElementById('body-wrap')
    if (!wrap) return false
    var cls = wrap.className || ''
    return /(^|\s)post(\s|$)/.test(cls) && !/\btype-/.test(cls)
  }

  function compute () {
    var doc = document.documentElement
    var max = Math.max(0, doc.scrollHeight - window.innerHeight)
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
    var dock = document.getElementById('bss-dock')
    if (dock) dock.style.setProperty('--read-progress', p.toFixed(4))
  }

  function schedule () {
    if (raf) return
    raf = requestAnimationFrame(function () {
      raf = 0
      if (!document.hidden) compute()
    })
  }

  function onScroll () { schedule() }

  function teardown () {
    window.removeEventListener('scroll', onScroll, { passive: true })
    window.removeEventListener('resize', schedule)
    bound = false
    document.body.classList.remove('bss-read-progress')
    var dock = document.getElementById('bss-dock')
    if (dock) dock.style.removeProperty('--read-progress')
  }

  function boot () {
    if (raf) { cancelAnimationFrame(raf); raf = 0 }
    var post = isBlogPost()
    var dock = document.getElementById('bss-dock')
    document.body.classList.toggle('bss-read-progress', !!(post && dock))
    if (!post || !dock) {
      if (bound) teardown()
      return
    }
    if (!bound) {
      window.addEventListener('scroll', onScroll, { passive: true })
      window.addEventListener('resize', schedule, { passive: true })
      bound = true
    }
    compute()
  }

  document.addEventListener('pjax:complete', function () { setTimeout(boot, 60) })
  window.addEventListener('popstate', function () { setTimeout(boot, 60) })
  document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule() })
  if (document.readyState !== 'loading') boot()
  else document.addEventListener('DOMContentLoaded', boot)
})()
