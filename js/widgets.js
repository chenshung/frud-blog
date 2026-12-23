/* 首页桌面组件库：整行/半宽双列网格、拖拽排序、删除撤销、组件增删与本地持久化
 * 既有 5 个组件只做 DOM 移动、不重建 innerHTML，保留时钟/日历/天气/音乐/名片的原有事件绑定。 */
(function () {
  'use strict';

  const grid = document.getElementById('macWidgets');
  const root = document.getElementById('macDesktop');
  const lib = document.getElementById('widgetLib');
  const libBtn = document.getElementById('widgetLibBtn');
  const activeBox = document.getElementById('wlActive');
  const catalogBox = document.getElementById('wlCatalog');
  const activeHint = document.getElementById('wlActiveHint');
  const toastEl = document.getElementById('widgetToast');
  if (!grid || !root) return;

  const STORE_KEY = 'frud.desktopWidgets.v1';
  const NOTE_KEY = 'frud.desktopNote.v1';
  const COUNTDOWN_KEY = 'frud.desktopCountdown.v1';
  const QUOTE_KEY = 'frud.desktopQuote.v1';

  const DEFAULT_LAYOUT = [
    { id: 'clock', span: 'full' },
    { id: 'calendar', span: 'half' },
    { id: 'weather', span: 'full' },
    { id: 'music', span: 'full' },
    { id: 'profile', span: 'full' }
  ];

  const CATALOG = [
    { id: 'clock', name: '本地时钟', icon: '◷', span: 'full', desc: '实时时间与日期，随天气城市显示' },
    { id: 'calendar', name: '月历', icon: '▦', span: 'half', desc: '当月日历，今天高亮，适合半宽' },
    { id: 'weather', name: '天气', icon: '☁', span: 'full', desc: '城市天气、未来四日与湿度风级' },
    { id: 'music', name: '云音乐', icon: '♪', span: 'full', desc: '桌面迷你播放器与快捷控制' },
    { id: 'profile', name: '个人名片', icon: '☺', span: 'full', desc: '头像、签名、社交入口与统计' },
    { id: 'quote', name: '每日一句', icon: '❝', span: 'full', desc: '点按切换一句话，轻盈的留白卡片' },
    { id: 'note', name: '桌面便签', icon: '✎', span: 'half', desc: '随手记点什么，自动存在当前浏览器' },
    { id: 'countdown', name: '倒数日', icon: '⌛', span: 'half', desc: '自定义目标日期，显示剩余天数' },
    { id: 'links', name: '快捷入口', icon: '⌘', span: 'full', desc: '专栏、音乐、照片墙、归档一键直达' },
    { id: 'stats', name: '站点统计', icon: '▤', span: 'half', desc: '文章、分类、标签概览' }
  ];

  const QUOTES = [
    '穷则独善其身，达则兼善天下。',
    'Never forget what you are. The rest of the world will not.',
    '把日子过成自己喜欢的样子，慢一点也没关系。',
    '在漫长的路上，保持好奇与安静。',
    'Never Say Never.'
  ];

  const defOf = id => CATALOG.find(c => c.id === id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* 保存原有 5 个组件的 DOM 引用（不销毁，不重建内部 HTML） */
  const nodes = {};
  grid.querySelectorAll('.mac-widget[data-widget]').forEach(el => { nodes[el.dataset.widget] = el; });

  function normalize(arr) {
    const seen = new Set();
    const out = [];
    (Array.isArray(arr) ? arr : []).forEach(item => {
      const id = typeof item === 'string' ? item : item && item.id;
      const def = id && defOf(id);
      if (!def || seen.has(id)) return;
      seen.add(id);
      const span = item && (item.span === 'half' || item.span === 'full') ? item.span : def.span;
      out.push(Object.assign({ id, span }, item && typeof item === 'object' ? { target: item.target } : {}));
    });
    return out.length ? out : DEFAULT_LAYOUT.map(x => Object.assign({}, x));
  }

  function loadLayout() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) {}
    const site = window.BLOG_CONTENT && window.BLOG_CONTENT.site;
    if (site && Array.isArray(site.desktopWidgets) && site.desktopWidgets.length) return normalize(site.desktopWidgets);
    return DEFAULT_LAYOUT.map(x => Object.assign({}, x));
  }

  let layout = loadLayout();
  let dragId = null;      // 拖动中的组件 id（move）或 '__add:' + id（add）
  let dropIdx = -1;
  let dropPreview = null;
  let toastTimer = null;
  let lastRemoved = null;

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(layout)); } catch (e) {}
  }

  /* ---------- 额外组件 DOM 构建 ---------- */
  function nextNewYear() {
    const y = new Date().getFullYear() + 1;
    return y + '-01-01';
  }
  function buildExtra(id) {
    const el = document.createElement('div');
    el.className = 'mac-widget w-extra';
    el.dataset.widget = id;
    if (id === 'quote') {
      el.classList.add('w-quote');
      el.innerHTML = '<small>MOMENT · 一句话</small><p></p><span>点按换一句</span>';
      let i = 0;
      try { i = Math.max(0, Number(localStorage.getItem(QUOTE_KEY)) || 0) % QUOTES.length; } catch (e) {}
      const setQuote = () => {
        el.querySelector('p').textContent = QUOTES[i];
      };
      setQuote();
      el.addEventListener('click', e => {
        if (e.target.closest('.mac-widget-tools')) return;
        i = (i + 1) % QUOTES.length;
        setQuote();
        try { localStorage.setItem(QUOTE_KEY, String(i)); } catch (err) {}
      });
    } else if (id === 'note') {
      el.classList.add('w-note');
      let val = '';
      try { val = localStorage.getItem(NOTE_KEY) || ''; } catch (e) {}
      el.innerHTML = '<small>STICKY · 桌面便签</small><textarea placeholder="随手记点什么…（自动保存在本机）"></textarea>';
      const ta = el.querySelector('textarea');
      ta.value = val;
      ta.addEventListener('input', () => { try { localStorage.setItem(NOTE_KEY, ta.value); } catch (e) {} });
    } else if (id === 'countdown') {
      el.classList.add('w-countdown');
      let target = nextNewYear();
      try { target = localStorage.getItem(COUNTDOWN_KEY) || nextNewYear(); } catch (e) {}
      el.innerHTML = '<small>COUNTDOWN · 倒数日</small><strong></strong><b></b><input type="date" aria-label="目标日期" style="margin-top:6px;width:100%;height:24px;border-radius:7px;border:1px solid var(--mac-sep);background:var(--mac-chip);color:var(--mac-ink);font-size:10px;padding:0 6px;outline:none">';
      const num = el.querySelector('strong');
      const label = el.querySelector('b');
      const input = el.querySelector('input');
      input.value = target;
      const update = () => {
        const t = new Date((input.value || nextNewYear()) + 'T00:00:00');
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const days = Math.ceil((t - today) / 86400000);
        num.innerHTML = (days > 0 ? days : 0) + '<em>天</em>';
        label.textContent = days >= 0 ? '距离 ' + (input.value || nextNewYear()) : '已过去 ' + Math.abs(days) + ' 天';
      };
      input.addEventListener('change', () => { update(); try { localStorage.setItem(COUNTDOWN_KEY, input.value); } catch (e) {} });
      update();
    } else if (id === 'links') {
      el.classList.add('w-links');
      el.innerHTML = '<small>QUICK LINKS · 快捷入口</small><div class="w-links-row">'
        + '<a href="#" data-page="docs">▤ 知识专栏</a>'
        + '<a href="#" data-page="music">♪ 音乐</a>'
        + '<a href="#" data-page="photos">◈ 照片墙</a>'
        + '<a href="#" data-page="archive">⌕ 归档</a></div>';
      el.addEventListener('click', e => {
        const a = e.target.closest('a[data-page]');
        if (a) { e.preventDefault(); e.stopPropagation(); window.dispatchEvent(new CustomEvent('blog:navigate', { detail: a.dataset.page })); }
      });
    } else if (id === 'stats') {
      el.classList.add('w-stats');
      const c = window.BLOG_CONTENT || {};
      const stats = Array.isArray(c.profile && c.profile.stats) ? c.profile.stats : [];
      const docs = document.querySelector('[data-docs-count]');
      const items = stats.length ? stats : [
        { value: String((c.posts || []).length), label: '文章' },
        { value: '8', label: '分类' },
        { value: '60', label: '标签' }
      ];
      el.innerHTML = items.map(s => '<div><b>' + esc(s.value) + '</b><span>' + esc(s.label) + '</span></div>').join('')
        + (docs ? '' : '');
    }
    return el;
  }

  function ensureTools(el) {
    if (el.querySelector('.mac-widget-tools')) return;
    const t = document.createElement('div');
    t.className = 'mac-widget-tools';
    t.innerHTML = '<button type="button" class="w-tool w-drag" draggable="true" title="拖动排序" aria-label="拖动排序">⠿</button>'
      + '<button type="button" class="w-tool w-span" title="切换整行 / 半宽" aria-label="切换宽度">⤢</button>'
      + '<button type="button" class="w-tool w-del" title="移除组件" aria-label="移除组件">×</button>';
    el.appendChild(t);
  }

  function getNode(id) {
    if (!nodes[id]) nodes[id] = buildExtra(id);
    const el = nodes[id];
    ensureTools(el);
    const item = layout.find(it => it.id === id);
    el.dataset.span = item && item.span === 'half' ? 'half' : 'full';
    const spanBtn = el.querySelector('.w-span');
    if (spanBtn) {
      const full = el.dataset.span === 'full';
      spanBtn.classList.toggle('is-full', full);
      spanBtn.title = full ? '当前整行，点按改为半宽' : '当前半宽，点按改为整行';
    }
    return el;
  }

  /* ---------- 渲染网格：双列网格 + 半宽落单时补一个「＋ 添加组件」空位 ---------- */
  function makeSlot() {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'widget-slot';
    btn.dataset.action = 'open-lib';
    btn.innerHTML = '<i aria-hidden="true">＋</i><b>添加组件</b><small>从组件库挑一个</small>';
    return btn;
  }
  function makeDropSlot() {
    const d = document.createElement('div');
    d.className = 'widget-drop-slot';
    d.textContent = '放在这里';
    return d;
  }

  function render() {
    const seq = layout.map(it => ({ widget: it.id, span: it.span }));
    const frag = document.createDocumentFragment();
    let col = 0; // 0：新行起点；1：本行已占半宽
    seq.forEach(s => {
      if (s.span === 'full') {
        if (col === 1) { frag.appendChild(makeSlot()); col = 0; }
        frag.appendChild(getNode(s.widget));
        col = 0;
      } else {
        frag.appendChild(getNode(s.widget));
        col = 1 - col;
      }
    });
    if (col === 1) frag.appendChild(makeSlot());
    grid.replaceChildren(frag);
  }

  /* 拖拽预览只插入一条指示线，不 detach 正在拖动的节点 */
  function showDropPreview(idx, excludeId) {
    clearDropPreview(false);
    const visible = excludeId ? layout.filter(it => it.id !== excludeId) : layout;
    dropPreview = makeDropSlot();
    const ref = visible[idx] && nodes[visible[idx].id];
    if (ref && ref.isConnected) grid.insertBefore(dropPreview, ref);
    else grid.appendChild(dropPreview);
    grid.querySelectorAll('.widget-slot').forEach(s => { s.style.display = 'none'; });
  }
  function clearDropPreview(restoreSlots = true) {
    if (dropPreview) { dropPreview.remove(); dropPreview = null; }
    if (restoreSlots) grid.querySelectorAll('.widget-slot').forEach(s => { s.style.display = ''; });
  }

  /* ---------- 组件操作 ---------- */
  function toast(msg, undo) {
    if (!toastEl) return;
    toastEl.innerHTML = esc(msg) + (undo ? ' <button type="button" id="widgetToastUndo">撤销</button>' : '');
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), undo ? 4500 : 2200);
    const btn = toastEl.querySelector('#widgetToastUndo');
    if (btn) btn.addEventListener('click', () => {
      if (!lastRemoved) return;
      layout.splice(Math.min(lastRemoved.index, layout.length), 0, lastRemoved.item);
      lastRemoved = null;
      save();
      render();
      if (lib && !lib.hidden) renderLibrary();
      toastEl.classList.remove('show');
    });
  }

  function firstFreeHalfIndex() {
    let col = 0;
    for (let i = 0; i < layout.length; i++) {
      if (layout[i].span === 'full') { col = 0; continue; }
      col = 1 - col;
      if (col === 1) return i + 1; // 该半宽组件单独占了一行，右侧正好留空
    }
    return layout.length;
  }
  function addWidget(id, index) {
    const def = defOf(id);
    if (!def || layout.some(it => it.id === id)) return;
    const item = { id, span: def.span };
    const at = index == null ? (def.span === 'half' ? firstFreeHalfIndex() : layout.length) : Math.min(index, layout.length);
    layout.splice(at, 0, item);
    save();
    render();
    if (lib && !lib.hidden) renderLibrary();
    toast('已添加「' + def.name + '」');
  }

  function removeWidget(id) {
    const i = layout.findIndex(it => it.id === id);
    if (i < 0) return;
    const def = defOf(id);
    lastRemoved = { item: layout[i], index: i };
    layout.splice(i, 1);
    save();
    render();
    if (lib && !lib.hidden) renderLibrary();
    toast('已移除「' + (def ? def.name : id) + '」', true);
  }

  function toggleSpan(id) {
    const item = layout.find(it => it.id === id);
    if (!item) return;
    item.span = item.span === 'full' ? 'half' : 'full';
    save();
    render();
    if (lib && !lib.hidden) renderLibrary();
  }

  function moveWidget(id, delta) {
    const i = layout.findIndex(it => it.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= layout.length) return;
    const t = layout[i]; layout[i] = layout[j]; layout[j] = t;
    save();
    render();
    renderLibrary();
  }

  /* ---------- 桌面上的组件工具条 ---------- */
  grid.addEventListener('click', e => {
    const slot = e.target.closest('[data-action="open-lib"]');
    if (slot) { e.stopPropagation(); openLib(); return; }
    const btn = e.target.closest('.w-tool');
    if (!btn) return;
    const widget = btn.closest('.mac-widget[data-widget]');
    if (!widget) return;
    e.stopPropagation();
    const id = widget.dataset.widget;
    if (btn.classList.contains('w-del')) removeWidget(id);
    else if (btn.classList.contains('w-span')) toggleSpan(id);
  });

  /* ---------- 拖拽排序（桌面网格 + 组件库当前列表，支持从组件库拖入新增） ---------- */
  function dropIndexFromPointer(e, excludeId) {
    const items = excludeId ? layout.filter(it => it.id !== excludeId) : layout;
    let idx = items.length;
    for (let i = 0; i < items.length; i++) {
      const el = nodes[items[i].id];
      if (!el || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      const inRow = e.clientY >= r.top && e.clientY <= r.bottom;
      const before = inRow ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2;
      if (before) { idx = i; break; }
    }
    return idx;
  }

  grid.addEventListener('dragstart', e => {
    const handle = e.target.closest('.w-drag');
    const widget = handle && handle.closest('.mac-widget[data-widget]');
    if (!widget) { e.preventDefault(); return; }
    dragId = widget.dataset.widget;
    dropIdx = -1;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/widget-id', dragId);
    e.dataTransfer.setData('text/plain', dragId);
    widget.classList.add('is-dragging');
    if (lib && !lib.hidden) renderLibrary(dragId);
  });

  grid.addEventListener('dragover', e => {
    const types = e.dataTransfer && e.dataTransfer.types ? Array.from(e.dataTransfer.types) : [];
    const isMove = types.indexOf('text/widget-id') >= 0;
    const isAdd = types.indexOf('text/widget-add') >= 0;
    if (!isMove && !isAdd) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = isMove ? 'move' : 'copy';
    if (!dragId) dragId = isAdd ? '__add' : '__external';
    const exclude = isMove && dragId !== '__add' && dragId !== '__external' ? dragId : null;
    const idx = dropIndexFromPointer(e, exclude);
    if (idx !== dropIdx) {
      dropIdx = idx;
      showDropPreview(idx, exclude);
    }
  });

  grid.addEventListener('dragleave', e => {
    if (e.relatedTarget && grid.contains(e.relatedTarget)) return;
    clearDropPreview();
    dropIdx = -1;
  });

  grid.addEventListener('drop', e => {
    const addId = e.dataTransfer.getData('text/widget-add');
    const moveId = e.dataTransfer.getData('text/widget-id');
    if (!addId && !moveId) return;
    e.preventDefault();
    const exclude = moveId && dragId === moveId ? moveId : null;
    const target = dropIdx >= 0 ? dropIdx : (exclude ? layout.length - 1 : layout.length);
    if (addId) {
      addWidget(addId, target);
    } else if (moveId) {
      const item = layout.find(it => it.id === moveId);
      if (item) {
        const visible = layout.filter(it => it.id !== moveId);
        visible.splice(Math.min(Math.max(target, 0), visible.length), 0, item);
        layout = visible;
        save();
        render();
        if (lib && !lib.hidden) renderLibrary();
        toast('已更新组件顺序');
      }
    }
    cleanupDrag();
  });

  function cleanupDrag() {
    dragId = null;
    dropIdx = -1;
    clearDropPreview();
    Object.values(nodes).forEach(n => n.classList.remove('is-dragging', 'drop-before', 'drop-after'));
    if (lib && !lib.hidden) renderLibrary();
  }
  document.addEventListener('dragend', cleanupDrag);

  /* ---------- 组件库抽屉 ---------- */
  function renderLibrary(dragging) {
    if (!activeBox || !catalogBox) return;
    const used = new Set(layout.map(it => it.id));
    activeBox.innerHTML = layout.map((it, i) => {
      const def = defOf(it.id);
      if (!def) return '';
      const full = it.span === 'full';
      return '<div class="wl-row' + (dragging === it.id ? ' is-dragging' : '') + '" data-wl-id="' + esc(it.id) + '">'
        + '<span class="wl-handle" draggable="true" title="拖动调整顺序">⠿</span>'
        + '<span class="wl-row-ico">' + esc(def.icon) + '</span>'
        + '<span class="wl-row-main"><b>' + esc(def.name) + '</b><small>' + (full ? '整行' : '半宽') + '</small></span>'
        + '<span class="wl-row-ops">'
        + '<button type="button" class="wl-btn' + (full ? ' wl-span-on' : '') + '" data-wl-act="span" title="切换整行/半宽">' + (full ? '▭' : '◧') + '</button>'
        + '<button type="button" class="wl-btn" data-wl-act="up" title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
        + '<button type="button" class="wl-btn" data-wl-act="down" title="下移"' + (i === layout.length - 1 ? ' disabled' : '') + '>↓</button>'
        + '<button type="button" class="wl-btn wl-del" data-wl-act="del" title="移除">×</button>'
        + '</span></div>';
    }).join('');
    if (activeHint) activeHint.textContent = layout.length + ' 个组件 · 拖动 ⠿ 或用 ↑↓ 调整';

    catalogBox.innerHTML = CATALOG.map(def => {
      const added = used.has(def.id);
      return '<div class="wl-card' + (added ? ' is-added' : '') + '" data-wl-add="' + esc(def.id) + '" draggable="' + (added ? 'false' : 'true') + '">'
        + '<div class="wl-card-top"><span class="wl-card-ico">' + esc(def.icon) + '</span>'
        + '<span class="wl-card-size">' + (def.span === 'full' ? '整行' : '半宽') + '</span></div>'
        + '<b>' + esc(def.name) + '</b><p>' + esc(def.desc) + '</p>'
        + '<button type="button" class="wl-card-add">' + (added ? '✓ 已添加' : '＋ 添加') + '</button></div>';
    }).join('');
  }

  const SIZE_KEY = 'frud.widgetLib.size.v1';
  let minTimer = null;

  function applyWidthClass() {
    if (!lib) return;
    const w = lib.getBoundingClientRect().width || lib.offsetWidth;
    lib.classList.toggle('wide', w >= 400);
    lib.classList.toggle('xwide', w >= 660);
  }
  function syncLibSize() {
    if (!lib) return;
    if (window.innerWidth < 1180 || lib.classList.contains('lib-zoom')) {
      lib.style.width = '';
      lib.style.height = '';
      applyWidthClass();
      return;
    }
    try {
      const s = JSON.parse(localStorage.getItem(SIZE_KEY) || 'null');
      if (s && s.w >= 250 && s.h >= 240) {
        const stage = root.getBoundingClientRect();
        const left = lib.getBoundingClientRect().left - stage.left || 24;
        const top = lib.getBoundingClientRect().top - stage.top || 24;
        lib.style.width = Math.min(stage.width - left - 16, Math.round(s.w)) + 'px';
        lib.style.height = Math.min(stage.height - top - 84, Math.round(s.h)) + 'px';
      }
    } catch (err) {}
    applyWidthClass();
  }
  function openLib() {
    if (!lib) return;
    if (minTimer) { clearTimeout(minTimer); minTimer = null; }
    lib.hidden = false;
    lib.classList.remove('lib-min', 'is-opening');
    void lib.offsetWidth;
    lib.classList.add('is-opening');
    window.setTimeout(() => lib.classList.remove('is-opening'), 300);
    if (root.classList.contains('win-zoom')) root.classList.remove('win-zoom');
    root.classList.add('widgets-editing');
    if (libBtn) libBtn.classList.add('is-lib-open');
    syncLibSize();
    renderLibrary();
  }
  function closeLib() {
    if (!lib) return;
    if (minTimer) { clearTimeout(minTimer); minTimer = null; }
    lib.hidden = true;
    lib.classList.remove('lib-min', 'lib-zoom', 'is-opening', 'wide', 'xwide');
    lib.style.width = '';
    lib.style.height = '';
    root.classList.remove('widgets-editing');
    if (libBtn) libBtn.classList.remove('is-lib-open');
  }
  function minimizeLib() {
    if (!lib) return;
    lib.classList.remove('is-opening', 'lib-zoom');
    lib.classList.add('lib-min');
    minTimer = window.setTimeout(() => {
      lib.hidden = true;
      lib.classList.remove('lib-min', 'lib-zoom');
      lib.style.width = '';
      lib.style.height = '';
      root.classList.remove('widgets-editing');
      if (libBtn) libBtn.classList.remove('is-lib-open');
      minTimer = null;
      toast('组件库已最小化 · 点左侧「组件库」图标打开');
    }, 240);
  }
  function zoomLib() {
    if (!lib) return;
    const zoomed = lib.classList.toggle('lib-zoom');
    const btn = lib.querySelector('[data-lib="zoom"]');
    if (btn) {
      btn.title = zoomed ? '还原窗口' : '放大窗口';
      btn.setAttribute('aria-label', btn.title);
    }
    if (zoomed) { lib.style.width = ''; lib.style.height = ''; }
    else syncLibSize();
    applyWidthClass();
  }
  if (libBtn) libBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (lib && !lib.hidden && !lib.classList.contains('lib-min')) closeLib();
    else openLib();
  });
  window.addEventListener('resize', () => { if (lib && !lib.hidden) syncLibSize(); });
  if (lib) {
    // 右下角手柄：自由拖拽放大 / 缩小窗口
    const grip = lib.querySelector('[data-lib-resize]');
    if (grip) grip.addEventListener('pointerdown', e => {
      if (window.innerWidth < 1180 || lib.classList.contains('lib-zoom')) return;
      e.preventDefault();
      e.stopPropagation();
      const stage = root.getBoundingClientRect();
      const r = lib.getBoundingClientRect();
      const sx = e.clientX, sy = e.clientY, sw = r.width, sh = r.height;
      const left = r.left - stage.left, top = r.top - stage.top;
      const maxW = Math.max(300, stage.width - left - 16);
      const maxH = Math.max(260, stage.height - top - 84);
      try { grip.setPointerCapture(e.pointerId); } catch (err) {}
      const move = ev => {
        lib.style.width = Math.round(Math.min(maxW, Math.max(250, sw + ev.clientX - sx))) + 'px';
        lib.style.height = Math.round(Math.min(maxH, Math.max(240, sh + ev.clientY - sy))) + 'px';
        applyWidthClass();
      };
      const up = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
        try { localStorage.setItem(SIZE_KEY, JSON.stringify({ w: lib.offsetWidth, h: lib.offsetHeight })); } catch (err) {}
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    });

    lib.addEventListener('click', e => {
      const winBtn = e.target.closest('[data-lib]');
      if (winBtn) {
        const act = winBtn.dataset.lib;
        if (act === 'close') closeLib();
        else if (act === 'min') minimizeLib();
        else if (act === 'zoom') zoomLib();
        return;
      }
      const rowBtn = e.target.closest('[data-wl-act]');
      if (rowBtn) {
        const row = rowBtn.closest('[data-wl-id]');
        if (!row) return;
        const id = row.dataset.wlId;
        const act = rowBtn.dataset.wlAct;
        if (act === 'del') removeWidget(id);
        else if (act === 'span') toggleSpan(id);
        else if (act === 'up') moveWidget(id, -1);
        else if (act === 'down') moveWidget(id, 1);
        return;
      }
      const card = e.target.closest('[data-wl-add]');
      if (card && !card.classList.contains('is-added')) addWidget(card.dataset.wlAdd);
    });
    // 从组件库卡片直接拖到桌面网格
    catalogBox.addEventListener('dragstart', e => {
      const card = e.target.closest('[data-wl-add]');
      if (!card || card.classList.contains('is-added')) { e.preventDefault(); return; }
      const id = card.dataset.wlAdd;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/widget-add', id);
      e.dataTransfer.setData('text/plain', id);
    });
    // 抽屉内「当前桌面」排序
    let libDragId = null;
    let libDropIdx = -1;
    activeBox.addEventListener('dragstart', e => {
      const handle = e.target.closest('.wl-handle');
      const row = handle && handle.closest('[data-wl-id]');
      if (!row) { e.preventDefault(); return; }
      libDragId = row.dataset.wlId;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/widget-id', libDragId);
      row.classList.add('is-dragging');
    });
    activeBox.addEventListener('dragover', e => {
      if (!libDragId) return;
      e.preventDefault();
      const rows = Array.from(activeBox.querySelectorAll('.wl-row:not(.is-dragging)'));
      let idx = rows.length;
      for (let i = 0; i < rows.length; i++) {
        if (e.clientY < rows[i].getBoundingClientRect().top + rows[i].offsetHeight / 2) { idx = i; break; }
      }
      if (idx !== libDropIdx) {
        libDropIdx = idx;
        rows.forEach((r, i) => { r.classList.toggle('drop-before', i === idx); r.classList.remove('drop-after'); });
      }
    });
    activeBox.addEventListener('drop', e => {
      if (!libDragId) return;
      e.preventDefault();
      const item = layout.find(it => it.id === libDragId);
      if (item) {
        const visible = layout.filter(it => it.id !== libDragId);
        visible.splice(Math.min(libDropIdx, visible.length), 0, item);
        layout = visible;
        save();
        render();
        renderLibrary();
        toast('已更新组件顺序');
      }
      libDragId = null; libDropIdx = -1;
    });
    activeBox.addEventListener('dragend', () => { libDragId = null; libDropIdx = -1; renderLibrary(); });
    const reset = document.getElementById('wlReset');
    if (reset) reset.addEventListener('click', () => {
      layout = DEFAULT_LAYOUT.map(x => Object.assign({}, x));
      save();
      render();
      renderLibrary();
      toast('已恢复默认桌面布局');
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && lib && !lib.hidden) closeLib();
  });

  /* 天气/音乐/名片等模块会异步重绘自身 innerHTML，工具条被覆盖时自动补回 */
  if (window.MutationObserver) {
    const observer = new MutationObserver(() => {
      grid.querySelectorAll('.mac-widget[data-widget]').forEach(el => {
        if (!el.querySelector('.mac-widget-tools')) ensureTools(el);
      });
    });
    observer.observe(grid, { childList: true, subtree: true });
  }

  render();
})();
