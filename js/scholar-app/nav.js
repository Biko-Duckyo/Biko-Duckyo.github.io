import { state, PANEL_TITLES } from './state.js';
import { $, $$ } from './dom.js';

// 滚动记忆：通过 BikoView 持久化各面板的滚动位置
// 滚动容器是 .panels（外壳固定、内容区内部滚动），不再是 window。
const scroller = document.querySelector('.panels');
const scrollPos = () => (scroller ? scroller.scrollTop : window.scrollY) || 0;
const scrollMemory = window.BikoView?.read('scholar')?.scroll || {};
const supportBox = document.querySelector('.scholar-support');
if (supportBox) supportBox.open = window.BikoView?.read('scholar')?.supportOpen === true;
window.BikoView?.register('scholar', function () {
  scrollMemory[state.panel] = scrollPos();
  return { scroll: scrollMemory, panel: state.panel, supportOpen: !!supportBox?.open };
});

export function rememberScroll() { scrollMemory[state.panel] = scrollPos(); }

function restoreScroll(panel) {
  const y = scrollMemory[panel] || 0;
  if (!scroller || y <= 0) return;
  // 先同步立即恢复（内容已就绪的常见路径）；入场动画使高度滞后时再按时间重试。
  // 用 setTimeout 而非 rAF，后台标签恢复时也能生效；用户主动滚动立即让位。
  const start = Date.now();
  let stopped = false;
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = function () { stopped = true; events.forEach(function (ev) { window.removeEventListener(ev, stop, true); }); };
  events.forEach(function (ev) { window.addEventListener(ev, stop, { capture: true, passive: true }); });
  const apply = function () {
    if (stopped) return;
    scroller.scrollTop = y;
    if (Math.abs(scroller.scrollTop - y) > 1 && Date.now() - start < 1500) setTimeout(apply, 50);
    else stop();
  };
  apply();
}

export function switchPanel(panel) {
  const prev = state.panel;
  if (prev && prev !== panel) scrollMemory[prev] = scrollPos();
  state.panel = panel;
  $$('.nav-item').forEach(function (btn) {
    btn.classList.toggle('active', btn.dataset.panel === panel);
  });
  $$('.panel').forEach(function (p) {
    p.classList.toggle('active', p.id === 'panel-' + panel);
  });
  $('#panelTitle').textContent = PANEL_TITLES[panel] || '';
  staggerCards(panel);
  positionNavInk(true);
  syncHash(panel);
  restoreScroll(panel);
}

export function staggerCards(panel) {
  const container = $('#panel-' + panel);
  if (!container) return;
  const cards = container.querySelectorAll('.card, .section-card, .news-item, .todo-card, .timeline-item, .journal-card, .glossary-item, .query-item, .hs-item, .sum-card');
  cards.forEach(function (card, i) {
    card.style.animationDelay = (Math.min(i, 11) * 0.045) + 's';
  });
}

// 滑动导航胶囊
let navInk = null;

export function ensureNavInk() {
  const nav = $('.sidebar-nav');
  if (!nav) return;
  if (!navInk) {
    navInk = document.createElement('span');
    navInk.className = 'nav-ink';
    nav.insertBefore(navInk, nav.firstChild);
    // 字体换入、侧栏尺寸变化都会改变行高，需重算胶囊位置
    window.addEventListener('resize', function () { positionNavInk(false); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { positionNavInk(false); });
    }
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { positionNavInk(false); }).observe(nav); } catch (e) {}
    }
  }
}

// 定位算法：用 rect 差值，不能用 active.offsetTop（相对定位祖先会造成误差）
export function positionNavInk(animate) {
  if (!navInk) return;
  const nav = $('.sidebar-nav');
  const active = $('.nav-item.active');
  if (!nav || !active) { navInk.classList.remove('ready'); return; }
  const ir = active.getBoundingClientRect();
  const nr = nav.getBoundingClientRect();
  const y = (ir.top - nr.top) - nav.clientTop + nav.scrollTop;
  const x = (ir.left - nr.left) - nav.clientLeft + nav.scrollLeft;
  if (!animate) navInk.style.transition = 'none';
  navInk.style.height = ir.height + 'px';
  navInk.style.width = ir.width + 'px';
  navInk.style.left = x + 'px';
  navInk.style.transform = 'translateY(' + (Math.round(y * 100) / 100) + 'px)';
  navInk.classList.add('ready');
  if (!animate) {
    void navInk.offsetHeight;
    navInk.style.transition = '';
  }
}

// 顶栏吸顶态
export function initTopbarStuck() {
  const bar = $('.topbar');
  if (!bar) return;
  const onScroll = function () {
    // 内部滚动容器是 .panels；回退兼容旧的整页滚动。
    const y = scroller ? scroller.scrollTop : (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0);
    bar.classList.toggle('is-stuck', y > 6);
  };
  if (scroller) scroller.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('resize', onScroll, { passive: true });
  onScroll();
}

// URL 深链：#panel
function syncHash(panel) {
  const h = '#' + panel;
  if (location.hash !== h) {
    try { history.replaceState(null, '', h); } catch (err) { location.hash = panel; }
  }
}

export function applyHash() {
  const raw = (location.hash || '').replace(/^#/, '');
  if (!raw) return false;
  const panel = raw.split('/')[0];
  if (!document.querySelector('.nav-item[data-panel="' + panel + '"]')) return false;
  switchPanel(panel);
  return true;
}
