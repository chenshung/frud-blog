/* 外观设置坞 + 全站搜索 + 环境光斑：由后端 interactions 配置驱动 */
(function () {
  'use strict';

  const esc = str => String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const STORE = 'frud-appearance-v1';
  const defaults = { hue: 36, theme: 'system', layout: 'grid', sakura: true, cursor: true, reveal: true };
  let prefs = Object.assign({}, defaults);
  let content = {};
  let cfg = {};
  let searchCfg = {};
  let introCfg = {};
  let onNavigate = function () {};
  let api = null;

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORE);
      if (raw) prefs = Object.assign({}, defaults, JSON.parse(raw));
    } catch (e) { /* 忽略存储异常 */ }
    if (cfg.defaultHue !== undefined && !localStorage.getItem(STORE)) prefs.hue = cfg.defaultHue;
    if (cfg.themeMode && !localStorage.getItem(STORE)) prefs.theme = cfg.themeMode;
  }
  function savePrefs() {
    try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (e) { /* 忽略 */ }
  }

  /* ---------- 应用外观 ---------- */
  function systemDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme() {
    const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark());
    document.body.classList.toggle('dark', dark);
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = dark ? (cfg.darkIcon || '☀') : (cfg.lightIcon || '☾');
    // Dock 主题图标随昼夜切换：夜间太阳 / 白天月亮
    const dockTheme = document.querySelector('#macDock [data-action="theme"]');
    if (dockTheme) {
      const use = dockTheme.querySelector('use[href="#ic-moon"],use[href="#ic-sun"]');
      if (use) use.setAttribute('href', dark ? '#ic-sun' : '#ic-moon');
      const app = dockTheme.querySelector('.mac-app');
      if (app) app.classList.toggle('mac-app-sun', dark);
      const tip = dockTheme.querySelector('.mac-dock-tip');
      if (tip) tip.textContent = dark ? '切换浅色' : '切换深色';
      dockTheme.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    }
  }
  function applyHue() {
    document.documentElement.style.setProperty('--accent-hue', prefs.hue);
    const out = document.getElementById('hueOutput');
    if (out) out.textContent = prefs.hue + '°';
    const range = document.getElementById('hueRange');
    if (range && Number(range.value) !== prefs.hue) range.value = prefs.hue;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', 'hsl(' + prefs.hue + ' 76% 57%)');
  }
  function applyLayout() {
    document.body.classList.toggle('layout-list', prefs.layout === 'list');
    document.body.classList.toggle('layout-grid', prefs.layout !== 'list');
  }
  function applyEffects() {
    document.body.classList.toggle('sakura-off', prefs.sakura === false);
    const petals = document.getElementById('petals');
    if (petals) petals.style.display = prefs.sakura === false ? 'none' : '';
    document.body.classList.toggle('cursor-off', prefs.cursor === false);
    if (prefs.cursor === false) {
      const c = document.querySelector('.fx-cursor');
      if (c) c.style.display = 'none';
    }
    document.body.classList.toggle('reveal-off', prefs.reveal === false);
  }
  function applyAll() {
    applyTheme(); applyHue(); applyLayout(); applyEffects();
    if (api && api.track) api.track('appearance', Object.assign({}, prefs));
  }

  /* ---------- 外观设置坞 ---------- */
  function buildDock() {
    if (document.querySelector('.appearance-dock')) return;
    const wrap = document.createElement('aside');
    wrap.className = 'appearance-dock';
    wrap.innerHTML = `
      <button class="appearance-fab" id="appearanceFab" type="button" title="外观设置" aria-label="外观设置" aria-expanded="false">
        <span class="fab-palette">◕</span>
      </button>
      <div class="appearance-panel card" id="appearancePanel" role="dialog" aria-label="外观设置" aria-hidden="true">
        <header class="ap-head"><b>◐ 外观设置</b><button type="button" class="ap-close" id="apClose" aria-label="关闭">✕</button></header>
        <section class="ap-section">
          <div class="ap-title"><strong>主题模式</strong></div>
          <div class="segmented" id="themeSeg" role="group" aria-label="主题模式">
            <button type="button" data-theme-mode="system">跟随系统</button>
            <button type="button" data-theme-mode="light">浅色</button>
            <button type="button" data-theme-mode="dark">深色</button>
          </div>
        </section>
        <section class="ap-section" id="hueSection">
          <div class="ap-title"><strong>主题色相</strong><output id="hueOutput">${prefs.hue}°</output></div>
          <input id="hueRange" class="hue-range" type="range" min="0" max="360" step="1" value="${prefs.hue}" aria-label="主题色相">
          <div class="hue-preview"><i></i><i></i><i></i><i></i><i></i><i></i><button type="button" id="hueReset">恢复默认</button></div>
        </section>
        <section class="ap-section" id="layoutSection">
          <div class="ap-title"><strong>内容布局</strong></div>
          <div class="segmented" id="layoutSeg" role="group" aria-label="内容布局">
            <button type="button" data-layout="grid">▦ 卡片网格</button>
            <button type="button" data-layout="list">▤ 紧凑列表</button>
          </div>
        </section>
        <section class="ap-section" id="effectSection">
          <div class="ap-title"><strong>氛围特效</strong></div>
          <label class="ap-switch"><span>樱花飘落</span><input type="checkbox" id="fxSakura" ${prefs.sakura !== false ? 'checked' : ''}><em></em></label>
          <label class="ap-switch"><span>樱花光标</span><input type="checkbox" id="fxCursor" ${prefs.cursor !== false ? 'checked' : ''}><em></em></label>
          <label class="ap-switch"><span>滚动入场</span><input type="checkbox" id="fxReveal" ${prefs.reveal !== false ? 'checked' : ''}><em></em></label>
        </section>
        <section class="ap-section" id="introSection">
          <div class="ap-title"><strong>开场动画</strong></div>
          <button class="ap-intro-btn" id="apReplayIntro" type="button">▶ 重播开场动画</button>
        </section>`;
    document.body.appendChild(wrap);

    const fab = document.getElementById('appearanceFab');
    const panel = document.getElementById('appearancePanel');
    function toggle(open) {
      const show = open === undefined ? !panel.classList.contains('show') : open;
      panel.classList.toggle('show', show);
      panel.setAttribute('aria-hidden', show ? 'false' : 'true');
      fab.setAttribute('aria-expanded', show ? 'true' : 'false');
    }
    fab.addEventListener('click', () => toggle());
    document.getElementById('apClose').addEventListener('click', () => toggle(false));
    document.addEventListener('click', e => {
      if (!wrap.contains(e.target) && panel.classList.contains('show')) toggle(false);
    });

    document.getElementById('themeSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-theme-mode]');
      if (!b) return;
      prefs.theme = b.dataset.themeMode; savePrefs(); applyTheme();
      syncSeg();
    });
    document.getElementById('layoutSeg').addEventListener('click', e => {
      const b = e.target.closest('[data-layout]');
      if (!b) return;
      prefs.layout = b.dataset.layout; savePrefs(); applyLayout(); syncSeg();
    });
    const range = document.getElementById('hueRange');
    range.addEventListener('input', () => {
      prefs.hue = Number(range.value); applyHue(); savePrefs();
    });
    range.addEventListener('change', () => { if (api && api.track) api.track('hue', { hue: prefs.hue }); });
    document.querySelectorAll('.hue-preview i').forEach((dot, i) => {
      dot.style.background = 'hsl(' + (i * 60) + ' 76% 62%)';
      dot.title = (i * 60) + '°';
      dot.addEventListener('click', () => { prefs.hue = i * 60; applyHue(); savePrefs(); });
    });
    document.getElementById('hueReset').addEventListener('click', () => {
      prefs.hue = cfg.defaultHue !== undefined ? cfg.defaultHue : defaults.hue; applyHue(); savePrefs();
    });
    [['fxSakura', 'sakura'], ['fxCursor', 'cursor'], ['fxReveal', 'reveal']].forEach(([id, key]) => {
      document.getElementById(id).addEventListener('change', e => {
        prefs[key] = e.target.checked; applyEffects(); savePrefs();
      });
    });
    syncSeg();
  }
  function syncSeg() {
    document.querySelectorAll('[data-theme-mode]').forEach(b => b.classList.toggle('on', b.dataset.themeMode === prefs.theme));
    document.querySelectorAll('[data-layout]').forEach(b => b.classList.toggle('on', b.dataset.layout === prefs.layout));
  }

  /* ---------- 环境光斑 ---------- */
  function buildAmbient() {
    if (document.querySelector('.ambient-bg')) return;
    const box = document.createElement('div');
    box.className = 'ambient-bg';
    box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<i></i><i></i><i></i>';
    document.body.insertBefore(box, document.body.firstChild);
  }

  /* ---------- 全站搜索 ---------- */
  function buildIndex() {
    const idx = [];
    const push = (page, type, title, desc, anchor) => {
      idx.push({ page, type, title: String(title || ''), desc: String(desc || ''), anchor: anchor || '' });
    };
    push('workbench', '工作台', '工作台', '智能体与软件');
    (window.WORKBENCH_APPS || []).forEach(app => push(app.page || 'workbench', app.kind, app.title, app.description));
    (content.posts || []).forEach(p => push('home', '文章', p.title, p.desc, '[data-post-id="' + p.id + '"]'));
    (content.projects || []).forEach(p => push('projects', '项目', p.name, p.desc));
    (window.PROJECT_INSPIRATION || []).forEach(p => push(
      'projects', '毕业设计灵感 · ' + p.category, p.title,
      [p.summary, p.category, ...(p.tags || []), p.resource ? p.resource.name + ' ' + p.resource.role : ''].join(' '),
      '#idea-' + p.slug
    ));
    (content.photos || []).forEach(p => push('photos', '照片', p.title, p.desc));
    (content.talks || []).forEach(t => push('talks', '说说', t.text, t.date));
    (content.links || []).forEach(l => push('links', '友链', l.title, l.desc));
    (content.experiences || []).forEach(e => push('experiences', '经历', e.title, (e.org || '') + ' ' + (e.desc || '')));
    (content.resources || []).forEach(r => push('resources', '资源', r.name, r.desc));
    if (content.about) push('about', '关于', content.about.heading, (content.about.paragraphs || []).join(' '));
    return idx;
  }
  let index = [];
  function buildSearchDialog() {
    if (document.getElementById('globalSearch')) return;
    const dlg = document.createElement('div');
    dlg.className = 'global-search';
    dlg.id = 'globalSearch';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-label', '全站搜索');
    dlg.setAttribute('aria-hidden', 'true');
    dlg.innerHTML = `
      <div class="gs-backdrop" data-gs-close></div>
      <div class="gs-shell card">
        <header class="gs-head">
          <span class="gs-ico">⌕</span>
          <input id="gsInput" type="search" placeholder="搜索文章、项目、照片、资源…" autocomplete="off" aria-label="搜索全站">
          <kbd>ESC</kbd>
        </header>
        <div class="gs-status" id="gsStatus">输入关键词，检索这座博客</div>
        <div class="gs-results" id="gsResults"></div>
        <footer class="gs-foot"><span><kbd>↵</kbd> 打开</span><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span>Ctrl/⌘ + K 唤起</span></footer>
      </div>`;
    document.body.appendChild(dlg);
    const input = document.getElementById('gsInput');
    const status = document.getElementById('gsStatus');
    const results = document.getElementById('gsResults');
    let list = [], cursor = -1;

    function close() {
      dlg.classList.remove('show');
      dlg.setAttribute('aria-hidden', 'true');
      input.value = ''; results.innerHTML = '';
      status.textContent = '输入关键词，检索这座博客';
    }
    function open() {
      dlg.classList.add('show');
      dlg.setAttribute('aria-hidden', 'false');
      setTimeout(() => input.focus(), 30);
    }
    function paint() {
      results.innerHTML = list.map((r, i) => `
        <button class="gs-item ${i === cursor ? 'on' : ''}" data-gs-i="${i}">
          <span class="gs-type">${esc(r.type)}</span>
          <span class="gs-copy"><b>${esc(r.title)}</b><small>${esc(r.desc.slice(0, 80))}</small></span>
          <span class="gs-go">↗</span>
        </button>`).join('');
      status.textContent = list.length ? '找到 ' + list.length + ' 条结果' : '没有找到相关内容';
    }
    function search() {
      const q = input.value.trim().toLowerCase();
      if (!q) { list = []; cursor = -1; status.textContent = '输入关键词，检索这座博客'; results.innerHTML = ''; return; }
      list = index.filter(r => (r.title + ' ' + r.desc + ' ' + r.type).toLowerCase().includes(q)).slice(0, 30);
      cursor = list.length ? 0 : -1;
      paint();
    }
    function go(i) {
      const r = list[i];
      if (!r) return;
      close();
      onNavigate(r.page);
      if (r.page === 'projects' && r.anchor && r.anchor.indexOf('#idea-') === 0 && window.BlogProjectInspiration) {
        window.BlogProjectInspiration.reveal(r.anchor.slice(6));
      }
      setTimeout(() => {
        let target = null;
        if (r.anchor) target = document.querySelector(r.anchor);
        if (!target) {
          const pool = document.querySelectorAll('#page-' + r.page + ' .filter-item, #page-' + r.page + ' .talk, #page-' + r.page + ' .gs-match');
          for (const el of pool) {
            if ((el.dataset.text || el.textContent || '').toLowerCase().includes(r.title.toLowerCase())) { target = el; break; }
          }
        }
        if (target) {
          target.classList.add('search-hit');
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => target.classList.remove('search-hit'), 2200);
        }
      }, 360);
      if (api && api.track) api.track('globalSearch', { keyword: input.value, result: r.title });
    }
    input.addEventListener('input', search);
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); cursor = Math.min(cursor + 1, list.length - 1); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); cursor = Math.max(cursor - 1, 0); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(cursor); }
    });
    results.addEventListener('click', e => {
      const item = e.target.closest('[data-gs-i]');
      if (item) go(Number(item.dataset.gsI));
    });
    dlg.querySelector('[data-gs-close]').addEventListener('click', close);
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); dlg.classList.contains('show') ? close() : open(); }
      else if (e.key === 'Escape' && dlg.classList.contains('show')) { e.preventDefault(); close(); }
    });
    window.BlogAppearance.openSearch = open;
    window.BlogAppearance.closeSearch = close;
  }

  /* ---------- 对外接口 ---------- */
  window.BlogAppearance = {
    initAppearance: function (opts) {
      api = opts.api || null;
      content = opts.content || {};
      cfg = (opts.interactions && opts.interactions.appearance) || {};
      searchCfg = (opts.interactions && opts.interactions.globalSearch) || {};
      introCfg = (opts.interactions && opts.interactions.intro) || {};
      onNavigate = opts.showPage || function () {};
      if (cfg.enabled === false) return;
      loadPrefs();
      buildAmbient();
      buildDock();
      applyAll();
      if (document.getElementById('hueSection')) document.getElementById('hueSection').style.display = cfg.showHueSlider === false ? 'none' : '';
      if (document.getElementById('layoutSection')) document.getElementById('layoutSection').style.display = cfg.showLayoutToggle === false ? 'none' : '';
      if (document.getElementById('effectSection')) document.getElementById('effectSection').style.display = cfg.showEffectToggles === false ? 'none' : '';
      if (introCfg.enabled === false && document.getElementById('introSection')) document.getElementById('introSection').style.display = 'none';
      const replayIntro = document.getElementById('apReplayIntro');
      if (replayIntro) replayIntro.addEventListener('click', () => {
        if (window.BlogIntro && window.BlogIntro.replay) {
          const panel = document.getElementById('appearancePanel');
          const fab = document.getElementById('appearanceFab');
          if (panel) { panel.classList.remove('show'); panel.setAttribute('aria-hidden', 'true'); }
          if (fab) fab.setAttribute('aria-expanded', 'false');
          window.BlogIntro.replay();
        }
      });
      if (searchCfg.enabled !== false) {
        index = buildIndex();
        buildSearchDialog();
      }
      const nav = document.querySelector('.nav-actions') || document.querySelector('.nav-inner');
      if (nav && !document.getElementById('gsNavBtn')) {
        const b = document.createElement('button');
        b.className = 'nav-icon-button gs-nav-btn';
        b.id = 'gsNavBtn';
        b.type = 'button';
        b.title = '搜索全站 (Ctrl+K)';
        b.setAttribute('aria-label', '搜索全站');
        b.innerHTML = '⌕';
        b.addEventListener('click', () => { if (window.BlogAppearance.openSearch) window.BlogAppearance.openSearch(); });
        nav.appendChild(b);
      }
    },
    setTheme: function (mode) { prefs.theme = mode; savePrefs(); applyTheme(); syncSeg(); },
    syncThemeBtn: function () { applyTheme(); }
  };
})();
