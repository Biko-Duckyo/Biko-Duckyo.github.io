// DOM 查询：找不到元素时返回安全 Proxy，避免 null.addEventListener 报错
export function $(sel, root) {
  const el = (root || document).querySelector(sel);
  if (el) return el;
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'addEventListener' || prop === 'removeEventListener') {
        return function () {};
      }
      if (prop === 'classList') {
        return { add() {}, remove() {}, toggle() {}, contains() { return false; } };
      }
      if (prop === 'style') {
        return {};
      }
      return undefined;
    },
    set() { return true; }
  });
}

export function $$(sel, root) {
  return Array.from((root || document).querySelectorAll(sel));
}
