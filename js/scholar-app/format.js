// 转义 HTML，防止注入
export function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}

// 完整日期中文格式
export function formatDate(d) {
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + days[d.getDay()];
}

// 解析 YYYY-MM-DD 为本地零点日期；非法返回 null
export function parseISODate(str) {
  if (!str || typeof str !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

// 两个日期相差天数
export function dayDiff(a, b) {
  return Math.round((a.getTime() - b.getTime()) / 86400000);
}

// 数字滚动动画
export function countUp(el, target, duration) {
  if (!el) return;
  duration = duration || 1200;
  const start = performance.now();
  const isFloat = String(target).indexOf('.') > -1;
  function step() {
    const elapsed = performance.now() - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const val = target * eased;
    el.textContent = isFloat ? val.toFixed(1) : Math.round(val);
    if (progress < 1) setTimeout(step, 16);
  }
  step();
}
