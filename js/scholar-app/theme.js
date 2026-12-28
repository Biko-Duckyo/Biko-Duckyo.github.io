import { state } from './state.js';
import { $ } from './dom.js';

// 读取本地主题配置
function siteTheme() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved) return JSON.parse(saved);
  } catch (e) {}
  return { isDark: false };
}

// 初始化主题（支持 URL 参数 ?theme= 覆盖）
export function initTheme() {
  const params = new URLSearchParams(location.search);
  const override = params.get('theme');
  if (override === 'dark' || override === 'light') {
    state.theme = override;
    applyTheme();
    return;
  }
  const cfg = siteTheme();
  if (cfg.isDark) {
    state.theme = 'dark';
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    state.theme = 'dark';
  }
  applyTheme();
}

// 应用主题到根元素与主题色
export function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#0c0e14' : '#f4f6fb');
  const icon = $('#themeToggle .icon');
  if (icon) icon.textContent = state.theme === 'dark' ? '☀' : '☾';
}

// 切换明暗主题
export function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  const cfg = siteTheme();
  cfg.isDark = state.theme === 'dark';
  try { localStorage.setItem('theme', JSON.stringify(cfg)); } catch (e) {}

  // 支持 View Transition API：圆形揭示过渡
  if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const toggle = $('#themeToggle');
    const rect = toggle.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxRadius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => { applyTheme(); });
    transition.ready.then(() => {
      const clip = state.theme === 'dark'
        ? ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + maxRadius + 'px at ' + x + 'px ' + y + 'px)']
        : ['circle(' + maxRadius + 'px at ' + x + 'px ' + y + 'px)', 'circle(0px at ' + x + 'px ' + y + 'px)'];
      document.documentElement.animate(
        { clipPath: clip },
        { duration: 420, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' }
      );
    });
  } else {
    applyTheme();
  }
}
