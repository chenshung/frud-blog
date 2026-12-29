(function () {
  'use strict';
  const storeKey = 'frud.workbench.v1';
  const get = id => document.getElementById(id);
  const apps = get('wbApps');
  const editor = get('wbEditor');
  const form = get('wbForm');
  const fields = form.elements;
  const error = get('wbError');
  const remove = get('wbDelete');
  const kinds = ['智能体', '软件', '灵感'];
  let editing = -1;

  function address(raw) {
    if (typeof raw !== 'string' || !/^(https?:\/\/|\/(?![\\/]))/i.test(raw)) return null;
    try {
      const url = new URL(raw, location.origin);
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
      return url.href;
    } catch { return null; }
  }
  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(storeKey) || '[]');
      return Array.isArray(data) ? data.filter(item => typeof item?.title === 'string' && kinds.includes(item.kind) && address(item.url)) : [];
    } catch { return []; }
  }
  let personal = read();

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function card(app, index) {
    const page = index < 0 && app.page;
    const url = page ? '#' + page : address(app.url);
    if (!url || (page && !get('page-' + page))) return;
    const radar = page === 'marathon';
    const launch = app.launch || (radar ? '进入跑马雷达　→' : '进入应用　→');
    const article = element('article', '', radar ? 'wb-card wb-radar' : 'wb-card');
    const link = element('a');
    link.href = url;
    if (page) {
      link.dataset.page = page;
      link.dataset.action = 'navigate';
    } else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const type = element('small', app.kind + (index < 0 ? ' · 已连接' : ' · 本机'));
    const icon = element('span', app.icon || (radar ? '🏃' : app.kind === '智能体' ? '✳' : '⌘'), 'wb-app-icon');
    const description = app.description || (page ? '' : new URL(url).host);
    link.append(type, icon, element('h2', app.title), element('p', description),
      element('span', page ? launch : '打开应用　↗', 'wb-launch'));
    article.append(link);
    if (index >= 0) {
      const edit = element('button', '•••', 'wb-edit');
      edit.type = 'button';
      edit.setAttribute('aria-label', '编辑 ' + app.title);
      edit.title = '编辑快捷方式';
      edit.onclick = () => openEditor(index);
      article.append(edit);
    }
    return article;
  }

  function render() {
    apps.replaceChildren();
    const publicApps = (window.WORKBENCH_APPS || []).filter(item => item && kinds.includes(item.kind));
    const allApps = [
      ...publicApps.map((item, index) => ({ item, index: -index - 1 })),
      ...personal.map((item, index) => ({ item, index })),
    ];
    const visibleApps = allApps.filter(({ item }) => kinds.includes(item.kind));
    for (const kind of kinds) {
      const members = visibleApps.filter(({ item }) => item.kind === kind);
      const section = element('section', '', 'wb-app-group');
      section.setAttribute('aria-label', kind + '应用');
      const heading = element('header', '', 'wb-group-heading');
      const labels = kind === '智能体' ? ['01', 'INTELLIGENCE'] : kind === '软件' ? ['02', 'TOOLS'] : ['03', 'INSPIRATION'];
      const name = element('h3', '', 'wb-group-title');
      name.append(element('span', kind), element('small', labels[1]));
      heading.append(name, element('span', String(members.length).padStart(2, '0'), 'wb-group-count'));
      const grid = element('div', '', 'wb-app-grid');
      members.forEach(({ item, index }) => {
        const node = card(item, index);
        if (node) grid.append(node);
      });
      if (!members.length) {
        const empty = element('button', '', 'wb-empty-app');
        empty.type = 'button';
        empty.append(element('span', kind === '智能体' ? '✳' : '⌘', 'wb-empty-icon'));
        const copy = element('span', '', 'wb-empty-copy');
        copy.append(element('b', kind === '智能体' ? '为你的工作接入一个智能体' : kind === '软件' ? '把常用的小软件放进来' : '保存项目案例和技术灵感'), element('small', kind === '灵感' ? '在项目灵感库收藏条目后显示在这里' : '点击挑选一个入口'));
        empty.append(copy, element('span', '＋', 'wb-empty-plus'));
        empty.onclick = () => openEditor(-1, kind);
        grid.append(empty);
      }
      section.append(heading, grid);
      apps.append(section);
    }
    get('wbCount').textContent = String(visibleApps.length).padStart(2, '0');
  }

  function openEditor(index, kind) {
    const item = personal[index];
    editing = index;
    get('wbEditorTitle').textContent = item ? '编辑应用' : '添加快捷入口';
    fields.namedItem('title').value = item?.title || '';
    fields.namedItem('kind').value = item?.kind || kind || '智能体';
    fields.namedItem('url').value = item?.url || '';
    error.textContent = '';
    remove.hidden = !item;
    editor.showModal();
  }
  function persist(next) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      error.textContent = '浏览器无法保存，请检查站点存储设置。';
      return;
    }
    personal = next;
    editor.close();
    render();
  }
  form.onsubmit = event => {
    event.preventDefault();
    const title = fields.namedItem('title').value.trim();
    const kind = fields.namedItem('kind').value;
    const url = address(fields.namedItem('url').value.trim());
    if (!title) { error.textContent = '请填写应用名称。'; return; }
    if (!url) { error.textContent = '请输入有效的 HTTP、HTTPS 地址或以 / 开头的站内路径。'; return; }
    if (personal.some((item, i) => i !== editing && item.url === url)) {
      error.textContent = '该地址已添加。';
      return;
    }
    const next = personal.slice();
    next[editing < 0 ? next.length : editing] = { title, kind, url };
    persist(next);
  };
  remove.onclick = () => {
    if (editing >= 0 && confirm('从本机工作台移除「' + personal[editing].title + '」？')) {
      persist(personal.filter((_, index) => index !== editing));
    }
  };
  const add = () => openEditor(-1);
  get('wbAdd').onclick = add;
  get('wbAddSecondary').onclick = add;
  get('wbCancel').onclick = () => editor.close();
  window.addEventListener('storage', event => {
    if (event.key !== storeKey && event.key !== null) return;
    if (editor.open) editor.close();
    personal = read();
    render();
  });

  // 项目灵感是单独的入口类型，保存原作者详情页，便于从工作台回看。
  window.BlogWorkbench = {
    saveInspiration: function (item) {
      const url = address(item && item.url);
      const title = String(item && item.title || '').trim();
      if (!url || !title) return { ok: false, reason: 'invalid' };
      const existing = personal.find(app => app.url === url);
      if (existing) return { ok: true, reason: 'exists' };
      const next = personal.concat({
        title: title.slice(0, 32),
        kind: '灵感',
        url,
        icon: String(item.icon || '✳').slice(0, 8),
        description: String(item.description || '项目灵感与作者原文入口').slice(0, 220)
      });
      try {
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {
        return { ok: false, reason: 'storage' };
      }
      personal = next;
      render();
      return { ok: true, reason: 'saved' };
    }
  };

  function updateClock() {
    const now = new Date();
    get('wbClock').textContent = new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(now);
  }
  updateClock();
  window.setInterval(updateClock, 30000);
  render();
})();