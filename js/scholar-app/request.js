import { $ } from './dom.js';

// 统一 fetch：非 JSON 响应或网络错误均返回空对象，避免渲染中断
export function api(url, options) {
  return fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options))
    .then(r => {
      const contentType = r.headers.get('content-type');
      if (contentType && contentType.indexOf('application/json') === -1) {
        return {};
      }
      return r.json().catch(() => {});
    })
    .catch(() => {});
}

// 轻量提示：优先用全局反馈组件，否则用本地 toast 节点
export function toast(msg) {
  if (window.BikoFeedback) { window.BikoFeedback.show(msg); return; }
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => { el.classList.remove('show'); }, 2400);
}
