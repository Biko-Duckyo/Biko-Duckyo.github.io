// 天气图标系统：线性 SVG，统一 24 网格 / 1.7 描边 / currentColor
const WX_PATH = {
  sun:      '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6"/>',
  partly:   '<circle cx="8.4" cy="8.2" r="3.1"/><path d="M8.4 2.7v1.5M2.9 8.2h1.5M4.4 4.2l1.1 1.1M12.4 4.2l-1.1 1.1"/><path d="M17.4 19.4H9.4a3.4 3.4 0 0 1-.3-6.8 4.6 4.6 0 0 1 8.5 1.3 2.8 2.8 0 0 1-.2 5.5z"/>',
  cloud:    '<path d="M17.6 18.6H7.6a3.9 3.9 0 0 1-.4-7.8 5.2 5.2 0 0 1 9.8 1.5 3.2 3.2 0 0 1 .6 6.3z"/>',
  rain:     '<path d="M17.4 15.2H7.8a3.7 3.7 0 0 1-.4-7.4 4.9 4.9 0 0 1 9.3 1.4 3 3 0 0 1 .7 6z"/><path d="M9.4 18l-1.2 2.8M13.4 18l-1.2 2.8M17.4 18l-1.2 2.8"/>',
  rainHeavy:'<path d="M17.4 14.6H7.8a3.7 3.7 0 0 1-.4-7.4 4.9 4.9 0 0 1 9.3 1.4 3 3 0 0 1 .7 6z"/><path d="M9 17.6l-1.8 4M13.2 17.6l-1.8 4M17.4 17.6l-1.8 4"/>',
  thunder:  '<path d="M17.4 14.4H7.8a3.7 3.7 0 0 1-.4-7.4 4.9 4.9 0 0 1 9.3 1.4 3 3 0 0 1 .7 6z"/><path d="M12.8 16.4l-2.4 4h2.9l-1.2 3.4"/>',
  snow:     '<path d="M17.4 14.6H7.8a3.7 3.7 0 0 1-.4-7.4 4.9 4.9 0 0 1 9.3 1.4 3 3 0 0 1 .7 6z"/><path d="M9.4 18v2.8M8.2 18.7l2.4 1.4M10.6 18.7l-2.4 1.4M15.6 18v2.8M14.4 18.7l2.4 1.4M16.8 18.7l-2.4 1.4"/>',
  fog:      '<path d="M4.6 9.4h11.2"/><path d="M7.8 12.8h12"/><path d="M3.8 16.2h11.6"/>',
  wind:     '<path d="M3 8h9a2.6 2.6 0 1 0-2.6-2.6"/><path d="M3 12.5h13.6a2.6 2.6 0 1 1-2.6 2.6"/><path d="M3 17h7.2a2.2 2.2 0 1 1-2.2 2.2"/>',
  thermo:   '<path d="M13.8 13.6V5.4a1.8 1.8 0 0 0-3.6 0v8.2a3.8 3.8 0 1 0 3.6 0z"/><path d="M12 8.4v6.6"/>',
  humidity: '<path d="M12 3.4c3.4 3.7 5.6 6.3 5.6 9.1a5.6 5.6 0 0 1-11.2 0c0-2.8 2.2-5.4 5.6-9.1z"/>',
  gauge:    '<path d="M6.1 17.9A8.4 8.4 0 1 1 17.9 17.9"/><path d="M12 12.4l3.6-3"/><circle cx="12" cy="12.4" r="1.15" fill="currentColor" stroke="none"/>',
  eye:      '<path d="M2.6 12S6 6.2 12 6.2 21.4 12 21.4 12 18 17.8 12 17.8 2.6 12 2.6 12z"/><circle cx="12" cy="12" r="2.8"/>',
  uv:       '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6"/>',
  sunrise:  '<path d="M3.4 18.6h17.2"/><path d="M7.8 14.6a4.2 4.2 0 0 1 8.4 0"/><path d="M12 3.6v2.6"/><path d="M6.2 6.6l1.5 1.5M17.8 6.6l-1.5 1.5"/>',
  activity: '<path d="M3.4 12h3l2.2-5.2 3.2 10.4 2.4-5.2h4.4"/>',
  car:      '<path d="M4.4 15.2h15.2"/><path d="M6.4 15.2l1.4-4.2h8.4l1.4 4.2"/><circle cx="8" cy="17.4" r="1.4"/><circle cx="16" cy="17.4" r="1.4"/>',
  shirt:    '<path d="M9.4 4.4L5.6 6.8l1.6 3 1.2-.6v8.6h7.2V9.2l1.2.6 1.6-3-3.8-2.4"/><path d="M9.4 4.4a2.6 2.6 0 0 0 5.2 0"/>',
  pin:      '<path d="M12 20.6s5.8-5 5.8-9.2a5.8 5.8 0 0 0-11.6 0c0 4.2 5.8 9.2 5.8 9.2z"/><circle cx="12" cy="11.2" r="2.2"/>',
  pollen:   '<path d="M4.4 19.6C4.4 11.6 9.6 6.4 19.6 6.4c0 9.6-5.2 13.2-11.6 13.2z"/><path d="M8.2 15.8c1.6-3.4 3.8-5.6 7-7"/>',
  fish:     '<path d="M3.6 12c3-4.6 7-4.6 10.4-2.2l4 2.2-4 2.2C10.6 16.6 6.6 16.6 3.6 12z"/><circle cx="8.2" cy="11.2" r=".95" fill="currentColor" stroke="none"/>',
  hanger:   '<path d="M12 7.4a2.1 2.1 0 1 1 2.1-2.1"/><path d="M12 7.4L4.4 14.4h15.2z"/>',
  sparkle:  '<path d="M12 3.6l1.7 4.7 4.7 1.7-4.7 1.7L12 16.4l-1.7-4.7L5.6 10l4.7-1.7z"/><path d="M18.4 16l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>',
  route:    '<circle cx="6.6" cy="6.6" r="2.4"/><circle cx="17.4" cy="17.4" r="2.4"/><path d="M6.6 9v5a3.6 3.6 0 0 0 3.6 3.6h5"/>',
  smile:    '<circle cx="12" cy="12" r="8.4"/><path d="M8.6 14.2a4.6 4.6 0 0 0 6.8 0"/><circle cx="9.2" cy="9.6" r=".95" fill="currentColor" stroke="none"/><circle cx="14.8" cy="9.6" r=".95" fill="currentColor" stroke="none"/>',
  dot:      '<circle cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>'
};

function wxSvg(key, cls) {
  const path = WX_PATH[key] || WX_PATH.thermo;
  return '<svg class="wx-ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + path + '</svg>';
}

// 把页面里所有 [data-wx-ico] 占位符渲染成对应图标
export function paintWxIcons(root) {
  const list = (root || document).querySelectorAll('[data-wx-ico]');
  for (let i = 0; i < list.length; i++) {
    list[i].innerHTML = wxSvg(list[i].getAttribute('data-wx-ico'));
  }
}
