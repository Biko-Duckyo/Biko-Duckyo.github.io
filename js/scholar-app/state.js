// 全局应用状态（单例）
export const state = {
  panel: 'dashboard',
  phd: {},
  news: {},
  sections: [],
  todos: [],
  journal: [],
  journalTypeFilter: 'all',
  activeNewsTab: 'all',
  newsView: (() => {
    try { return localStorage.getItem('scholar-news-view') || 'card'; }
    catch (e) { return 'card'; }
  })(),
  theme: 'light',
  lit: { journals: [], glossary: [], queries: [] },
  library: { directions: {}, folders: {}, items: [] },
  libraryFilter: { direction: 'all', folder: 'all', query: '' },
  activeLitTab: 'journals',
  journalFilter: '',
  glossaryQuery: ''
};

// 面板标题映射
export const PANEL_TITLES = {
  dashboard: '概览',
  news: '资讯动态',
  literature: '文献工具',
  reader: '文献阅读',
  sections: '文献分类',
  journal: '研究日志'
};
