/*
 * 知识专栏前端：一只会打开的文件夹 + 书架阅读器
 * 数据全部来自后端：/api/blog/docs（目录）、/api/blog/docs/article?id=（正文，服务端渲染好）
 * 交互：文件夹开合动画、章节折叠、搜索过滤、目录滚动高亮、阅读进度、上一篇/下一篇、图片放大、公式渲染
 */
(function () {
  'use strict';

  const LS_LAST = 'frudblog.docs.last';
  const NAV_H = () => {
    const nav = document.querySelector('header.nav');
    return (nav && nav.offsetHeight) || 74;
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function stripLeadNum(title, num) {
    if (num && String(title).indexOf(num) === 0) {
      const rest = String(title).slice(num.length).trim();
      if (rest) return rest;
    }
    return title;
  }

  function initDocs(opts) {
    opts = opts || {};
    const api = opts.api;
    const page = document.getElementById('page-docs');
    if (!page || !api) return { mount() {}, openFolder() {}, closeFolder() {}, openDoc() {}, isOpen: () => false };

    const els = {
      page,
      stage: document.getElementById('docsStage'),
      cover: document.getElementById('docsCover'),
      folder: document.getElementById('docsFolder'),
      folderMeta: document.getElementById('docsFolderMeta'),
      coverCount: document.getElementById('docsCoverCount'),
      library: document.getElementById('docsLibrary'),
      close: document.getElementById('docsClose'),
      menu: document.getElementById('docsMenu'),
      topMeta: document.getElementById('docsTopMeta'),
      search: document.getElementById('docsSearch'),
      body: document.getElementById('docsBody'),
      side: document.getElementById('docsSide'),
      reader: document.getElementById('docsReader'),
      progress: document.getElementById('docsProgress')
    };

    let cat = null;
    let catPromise = null;
    let open = false;
    let currentId = null;
    let currentChapter = null;
    let loadSeq = 0;
    let settleTimer = null;
    let closeTimer = null;
    let zoomEl = null;
    let pendingDocId = null;
    const noteMap = new Map();   // id → note（含 chapter 信息）
    const chapterMap = new Map(); // chapterId → chapter {title, icon}

    /* ---------- 目录数据 ---------- */
    function endpoint(name, fallback) {
      const e = (api.config && api.config.endpoints && api.config.endpoints.docs) || {};
      return e[name] || fallback;
    }

    /* GitHub Pages and other static hosts do not expose the Node docs API.
     * The build process also emits a browser-readable catalog and pre-rendered
     * article JSON, so the same reader works without a server-side runtime. */
    async function staticRequest(path) {
      const url = new URL(path, document.baseURI).href;
      const res = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }

    async function loadStaticCatalog() {
      return staticRequest('data/docs/catalog.json');
    }

    async function loadStaticArticle(id) {
      const data = await staticRequest('data/docs/articles/' + encodeURIComponent(id) + '.json');
      if (data && typeof data.html === 'string') {
        data.html = data.html.replace(/(["'(])\/docs-img\//g, '$1data/docs/images/');
      }
      return data;
    }

    function ensureCatalog() {
      if (cat) return Promise.resolve(cat);
      if (catPromise) return catPromise;
      catPromise = api.request(endpoint('catalog', '/api/blog/docs'), { timeout: 15000 })
        .then(data => {
          if (!data || !data.ok) throw new Error((data && data.error) || '目录加载失败');
          cat = data;
          indexCatalog();
          updateCounts();
          return cat;
        })
        .catch(async err => {
          try {
            const data = await loadStaticCatalog();
            if (!data || !data.ok) throw new Error((data && data.error) || '静态目录加载失败');
            cat = data;
            indexCatalog();
            updateCounts();
            return cat;
          } catch (_) {
            catPromise = null;
            throw err;
          }
        });
      return catPromise;
    }

    function indexCatalog() {
      noteMap.clear();
      chapterMap.clear();
      cat.chapters.forEach(ch => {
        chapterMap.set(ch.id, { title: ch.title, icon: ch.icon, count: ch.count });
        ch.notes.forEach(n => {
          noteMap.set(n.id, Object.assign({ chapter: ch.id, chapterTitle: ch.title, chapterIcon: ch.icon }, n));
        });
      });
    }

    function updateCounts() {
      if (!cat) return;
      document.querySelectorAll('[data-docs-count]').forEach(el => { el.textContent = cat.count; });
      document.querySelectorAll('[data-docs-chapters]').forEach(el => { el.textContent = cat.chapters.length; });
      if (els.folderMeta) els.folderMeta.textContent = cat.count + ' 篇笔记 · ' + cat.chapters.length + ' 个章节文件夹';
      if (els.coverCount) els.coverCount.textContent = cat.count;
      if (els.topMeta && !currentId) els.topMeta.textContent = cat.count + ' 篇 · ' + cat.chapters.length + ' 个章节 · 约 ' + Math.round(cat.words / 10000) + ' 万字';
    }

    /* ---------- 侧边栏 ---------- */
    function renderSide() {
      const html = '<div class="docs-side-head"><span>章节文件夹</span><b>' + cat.count + ' 篇 · ' + cat.chapters.length +
        ' 章</b></div>' + cat.chapters.map(ch => {
          const notes = ch.notes.map(n => {
            const search = (n.title + ' ' + (n.num || '') + ' ' + (n.section || '')).toLowerCase();
            return '<li><button class="dc-note" type="button" data-doc="' + esc(n.id) + '" data-chapter="' + esc(ch.id) +
              '" data-search="' + esc(search) + '"><span class="dc-num">' + esc(n.num || '·') + '</span><span class="dc-t">' +
              esc(stripLeadNum(n.title, n.num)) + '</span></button></li>';
          }).join('');
          return '<div class="dc-folder" data-chapter="' + esc(ch.id) + '">' +
            '<button class="dc-head" type="button" aria-expanded="false" data-chapter-toggle>' +
            '<span class="dc-ico" aria-hidden="true">' + esc(ch.icon || '📁') + '</span>' +
            '<span class="dc-name">' + esc(ch.title) + '</span>' +
            '<span class="dc-count">' + ch.count + '</span>' +
            '<span class="dc-caret" aria-hidden="true">›</span></button>' +
            '<div class="dc-body"><div class="dc-inner"><ul class="dc-list">' + notes + '</ul></div></div></div>';
        }).join('') + '<div class="dc-empty" id="dcEmpty" hidden>没有找到匹配的笔记，换个关键词试试。</div>';
      els.side.innerHTML = html;
    }

    function setChapterOpen(folderEl, state) {
      if (!folderEl) return;
      folderEl.classList.toggle('open', !!state);
      const head = folderEl.querySelector('.dc-head');
      if (head) head.setAttribute('aria-expanded', state ? 'true' : 'false');
    }

    function openChapterOnly(chapterId) {
      els.side.querySelectorAll('.dc-folder').forEach(f => {
        setChapterOpen(f, f.dataset.chapter === chapterId);
      });
    }

    function scrollSideToNote(noteEl) {
      if (!noteEl) return;
      const side = els.side;
      const sideTop = side.getBoundingClientRect().top;
      const noteTop = noteEl.getBoundingClientRect().top - sideTop + side.scrollTop;
      const folder = noteEl.closest('.dc-folder');
      const head = folder && folder.querySelector('.dc-head');
      const headTop = head ? head.getBoundingClientRect().top - sideTop + side.scrollTop : 0;
      // 本章节较短时让章节标题留在可见区顶部；很长（如论文阅读 50+ 篇）时直接定位到当前篇
      const target = (noteTop - headTop > side.clientHeight - 150) ? noteTop - 60 : headTop - 4;
      side.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
    }

    function markActiveNote(id) {
      els.side.querySelectorAll('.dc-note.is-current').forEach(el => el.classList.remove('is-current'));
      if (!id) return;
      const btn = els.side.querySelector('.dc-note[data-doc="' + id + '"]');
      if (btn) btn.classList.add('is-current');
    }

    /* ---------- 搜索过滤 ---------- */
    function filterSide(q) {
      q = String(q || '').trim().toLowerCase();
      const folders = els.side.querySelectorAll('.dc-folder');
      let anyShown = false;
      folders.forEach(folder => {
        let shown = 0;
        folder.querySelectorAll('.dc-note').forEach(btn => {
          const hit = !q || (btn.dataset.search || '').indexOf(q) >= 0;
          btn.classList.toggle('is-hidden', !hit);
          if (btn.parentElement) btn.parentElement.classList.toggle('is-hidden', !hit);
          if (hit) shown++;
        });
        const hideFolder = !!q && shown === 0;
        folder.classList.toggle('is-hidden', hideFolder);
        if (q) {
          if (shown > 0) { anyShown = true; setChapterOpen(folder, true); }
        } else {
          setChapterOpen(folder, folder.dataset.chapter === currentChapter);
        }
      });
      const empty = els.side.querySelector('#dcEmpty');
      if (empty) empty.hidden = !(q && !anyShown);
      if (q && els.body) els.body.classList.add('side-open');
    }

    /* ---------- 阅读区 ---------- */
    function skeletonHTML() {
      return '<article class="doc-article"><div class="doc-skeleton"><i></i><i></i><i></i><i></i><i></i><i></i></div></article>' +
        '<aside class="doc-toc" aria-hidden="true"></aside>';
    }

    function resetReaderError(message, retryId) {
      els.reader.innerHTML = '<article class="doc-article"><div class="docs-error"><b>这一页暂时没翻出来</b>' +
        esc(message || '请确认博客后端正在运行，然后再试一次。') +
        '<br><button type="button" data-docs-retry' + (retryId ? ' data-id="' + esc(retryId) + '"' : '') + '>重新加载</button></div></article><aside class="doc-toc"></aside>';
    }

    function tocHTML(headings, cls) {
      if (!headings || !headings.length) return '';
      return '<nav class="' + (cls || '') + '">' + headings.map(h => {
        const lv = Math.min(Math.max(h.level || 2, 1), 3);
        const text = String(h.text || '').replace(/\$/g, '');
        return '<a href="#' + esc(h.id) + '" data-toc="' + esc(h.id) + '" class="lv' + lv + '">' + esc(text) + '</a>';
      }).join('') + '</nav>';
    }

    function renderArticle(data) {
      const ch = chapterMap.get(data.chapter) || { title: data.chapterTitle || '', icon: '📁' };
      const toc = tocHTML(data.headings, '');
      const crumb = '<div class="doc-crumb">' +
        '<button class="crumb-ch" type="button" data-goto-chapter="' + esc(data.chapter) + '" title="在章节目录中定位">' +
        '<span aria-hidden="true">' + esc(ch.icon) + '</span> ' + esc(ch.title) + '</button>' +
        (data.section ? '<span class="sep">/</span><span>' + esc(data.section) + '</span>' : '') +
        '</div>';

      const meta = '<div class="doc-meta">' +
        '<span>' + Number(data.chars || 0).toLocaleString() + ' 字</span><span class="dot"></span>' +
        '<span>约 ' + Number(data.readMin || 1) + ' 分钟</span><span class="dot"></span>' +
        '<span>第 ' + data.no + ' / ' + data.total + ' 篇</span>' +
        (data.fetchedAt ? '<span class="dot"></span><span>归档于 ' + esc(data.fetchedAt) + '</span>' : '') +
        '<a class="doc-src" href="' + esc(data.origin || data.source || '#') + '" target="_blank" rel="noopener noreferrer">飞书原文 ↗</a>' +
        '</div>';

      const inlineToc = (data.headings && data.headings.length > 1)
        ? '<details class="doc-toc-inline"><summary>目录 · ' + data.headings.length + ' 节</summary>' + toc + '</details>'
        : '';

      const navBtn = (dir, item) => {
        if (!item) {
          return '<button class="doc-nav ' + dir + '" type="button" disabled><small>' + (dir === 'prev' ? '已经是第一篇' : '已经是最后一篇') +
            '</small><b>—</b></button>';
        }
        return '<button class="doc-nav ' + dir + '" type="button" data-doc="' + esc(item.id) + '"><small>' +
          (dir === 'prev' ? '← 上一篇' : '下一篇 →') + '</small><b>' + esc(item.title) + '</b></button>';
      };

      els.reader.innerHTML =
        '<article class="doc-article">' +
          crumb +
          '<h1 class="doc-title">' + esc(data.title) + '</h1>' +
          meta +
          inlineToc +
          '<div class="doc-content">' + (data.html || '') + '</div>' +
          '<div class="doc-foot">' + navBtn('prev', data.prev) + navBtn('next', data.next) + '</div>' +
        '</article>' +
        '<aside class="doc-toc" aria-label="本文目录"><b>本文目录</b>' + (toc || '<div class="dc-empty">本篇没有小标题</div>') + '</aside>';

      // 记录已读
      try {
        const arr = JSON.parse(localStorage.getItem('frudblog.docs.read') || '[]');
        const set = new Set(Array.isArray(arr) ? arr : []);
        set.add(data.id);
        localStorage.setItem('frudblog.docs.read', JSON.stringify(Array.from(set).slice(-400)));
      } catch (e) { /* 忽略 */ }

      runMath();
      updateProgress();
      spyTOC();
    }

    function runMath() {
      const content = els.reader.querySelector('.doc-content');
      if (!content || typeof window.renderMathInElement !== 'function') return;
      try {
        window.renderMathInElement(content, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '\\(', right: '\\)', display: false },
            { left: '$', right: '$', display: false }
          ],
          throwOnError: false,
          errorColor: '#b4543a',
          strict: false,
          ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option']
        });
      } catch (e) { /* 公式渲染失败不影响正文 */ }
    }

    function scrollTopOfPage() {
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) { window.scrollTo(0, 0); }
    }

    async function openDoc(id, o) {
      o = o || {};
      if (!cat) {
        try { await ensureCatalog(); }
        catch (e) { resetReaderError(e.message || '目录加载失败'); return; }
      }
      if (!els.side.querySelector('.dc-folder')) renderSide();
      if (!id || !noteMap.has(id)) {
        const first = cat.chapters[0] && cat.chapters[0].notes[0];
        id = first ? first.id : null;
      }
      if (!id) { resetReaderError('目录里还没有笔记'); return; }

      const meta = noteMap.get(id);
      const token = ++loadSeq;
      currentId = id;
      currentChapter = meta.chapter;

      // 侧栏状态
      const q = els.search ? els.search.value : '';
      if (q) filterSide(q); else openChapterOnly(currentChapter);
      markActiveNote(id);
      const noteBtn = els.side.querySelector('.dc-note[data-doc="' + id + '"]');
      scrollSideToNote(noteBtn);

      // 地址与标题
      try { localStorage.setItem(LS_LAST, id); } catch (e) { /* 忽略 */ }
      if (location.hash.indexOf('#docs') === 0) {
        try { history.replaceState(null, '', '#docs/' + id); } catch (e) { /* 忽略 */ }
      }
      if (els.topMeta) els.topMeta.textContent = '第 ' + meta.no + ' / ' + cat.count + ' 篇 · 约 ' + meta.readMin + ' 分钟 · ' + (chapterMap.get(currentChapter) || {}).title;

      // 加载态
      const article = els.reader.querySelector('.doc-article');
      if (article && article.querySelector('.doc-content')) {
        article.classList.add('is-loading');
      } else {
        els.reader.innerHTML = skeletonHTML();
      }
      if (!o.keepScroll) scrollTopOfPage();
      if (els.progress) els.progress.style.width = '0%';

      try {
        const ep = endpoint('article', '/api/blog/docs/article');
        let data;
        try {
          data = await api.request(ep + '?id=' + encodeURIComponent(id), { timeout: 20000 });
          if (!data || !data.ok) throw new Error((data && data.error) || '笔记读取失败');
        } catch (_) {
          data = await loadStaticArticle(id);
        }
        if (token !== loadSeq) return; // 快速连点时只认最后一次
        if (!data || !data.ok) throw new Error((data && data.error) || '笔记读取失败');
        if (!open) return;
        renderArticle(data);
        if (els.body) els.body.classList.remove('side-open');
        if (!o.keepScroll) scrollTopOfPage();
      } catch (e) {
        if (token !== loadSeq) return;
        resetReaderError(e.message || '笔记读取失败', id);
      }
    }

    /* ---------- 读数动效：进度条 / 目录高亮 ---------- */
    function updateProgress() {
      if (!els.progress) return;
      if (!open) { els.progress.style.width = '0%'; return; }
      const content = els.reader.querySelector('.doc-content');
      if (!content) { els.progress.style.width = '0%'; return; }
      const rect = content.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const nav = NAV_H();
      const start = rect.top + window.scrollY;
      const total = Math.max(1, rect.height - vh * 0.55);
      const done = (window.scrollY + vh * 0.35 - start) / total;
      els.progress.style.width = Math.max(0, Math.min(1, done)).toFixed(3) * 100 + '%';
    }

    function spyTOC() {
      if (!open) return;
      const links = Array.from(els.reader.querySelectorAll('.doc-toc a[data-toc]'));
      if (!links.length) return;
      const heads = links.map(a => ({ a, el: document.getElementById(a.dataset.toc) })).filter(x => x.el);
      if (!heads.length) return;
      const offset = NAV_H() + 138;
      let active = heads[0];
      for (const h of heads) {
        if (h.el.getBoundingClientRect().top <= offset) active = h;
        else break;
      }
      // 页面滚动到底部时高亮最后一条
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) active = heads[heads.length - 1];
      links.forEach(a => a.classList.toggle('is-active', a === active.a));
      // 侧栏目录同步高亮（移动端展开的 inline 目录）
      els.reader.querySelectorAll('.doc-toc-inline a[data-toc]').forEach(a => {
        a.classList.toggle('is-active', a.dataset.toc === active.a.dataset.toc);
      });
    }

    let rafPending = false;
    function onScroll() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => { rafPending = false; if (open) { updateProgress(); spyTOC(); } });
    }

    /* ---------- 文件夹开合 ---------- */
    function openFolder(o) {
      o = o || {};
      if (open) {
        if (o.docId) openDoc(o.docId);
        return;
      }
      open = true;
      if (els.search) els.search.value = '';
      els.stage.classList.remove('is-closing', 'is-settled');
      els.stage.classList.add('is-open');
      document.body.classList.add('docs-reading');
      els.library.setAttribute('aria-hidden', 'false');
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { if (open) els.stage.classList.add('is-settled'); }, 900);
      if (location.hash.indexOf('#docs') !== 0) {
        try { history.replaceState(null, '', '#docs'); } catch (e) { /* 忽略 */ }
      }

      const start = () => {
        if (!open) return;
        if (!els.side.querySelector('.dc-folder')) renderSide();
        let last = null;
        try { last = localStorage.getItem(LS_LAST); } catch (e) { last = null; }
        const want = (o.docId && noteMap.has(o.docId)) ? o.docId
          : (currentId || (last && noteMap.has(last) ? last : null)
            || (cat.chapters[0] && cat.chapters[0].notes[0] && cat.chapters[0].notes[0].id));
        if (!els.reader.querySelector('.doc-content')) els.reader.innerHTML = skeletonHTML();
        openDoc(want, { keepScroll: false });
      };

      if (cat) start();
      else {
        els.reader.innerHTML = skeletonHTML();
        ensureCatalog().then(start).catch(err => {
          if (open) resetReaderError(err.message || '目录加载失败');
        });
      }
    }

    function closeFolder() {
      if (!open) return;
      open = false;
      loadSeq++;
      closeZoom();
      els.stage.classList.remove('is-open', 'is-settled');
      document.body.classList.remove('docs-reading');
      els.library.setAttribute('aria-hidden', 'true');
      els.stage.classList.add('is-closing');
      if (els.progress) els.progress.style.width = '0%';
      if (location.hash.indexOf('#docs') === 0) {
        try { history.replaceState(null, '', '#docs'); } catch (e) { /* 忽略 */ }
      }
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => { els.stage.classList.remove('is-closing'); }, 800);
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
    }

    /* ---------- 图片放大 ---------- */
    function ensureZoom() {
      if (zoomEl) return zoomEl;
      zoomEl = document.createElement('div');
      zoomEl.className = 'doc-zoom';
      zoomEl.id = 'docZoom';
      zoomEl.innerHTML = '<img alt="笔记配图大图"><button class="doc-zoom-close" type="button" aria-label="关闭大图">✕</button><small>点击空白处或按 Esc 关闭 · 滚轮可继续放大查看细节</small>';
      document.body.appendChild(zoomEl);
      zoomEl.addEventListener('click', e => {
        if (e.target === zoomEl || e.target.classList.contains('doc-zoom-close') || e.target.tagName === 'IMG') closeZoom();
      });
      return zoomEl;
    }

    function openZoom(src, alt) {
      const z = ensureZoom();
      const img = z.querySelector('img');
      img.src = src;
      img.alt = alt || '笔记配图大图';
      z.classList.add('show');
      document.body.classList.add('docs-open');
    }

    function closeZoom() {
      if (zoomEl) zoomEl.classList.remove('show');
    }

    /* ---------- 事件 ---------- */
    function bind() {
      if (els.folder) {
        els.folder.addEventListener('click', e => {
          e.preventDefault();
          openFolder({});
        });
      }
      if (els.close) els.close.addEventListener('click', closeFolder);
      if (els.menu) {
        els.menu.addEventListener('click', () => {
          if (els.body) els.body.classList.toggle('side-open');
        });
      }
      if (els.search) {
        els.search.addEventListener('input', () => {
          if (!cat) return;
          if (!els.side.querySelector('.dc-folder')) renderSide();
          filterSide(els.search.value);
        });
      }
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', () => { if (open) { updateProgress(); } });

      // 统一事件委托（#page-docs 内）
      page.addEventListener('click', e => {
        const t = e.target;

        // 章节文件夹开合
        const chead = t.closest('.dc-head');
        if (chead) {
          const folder = chead.closest('.dc-folder');
          if (folder) setChapterOpen(folder, !folder.classList.contains('open'));
          return;
        }

        // 侧栏笔记
        const note = t.closest('.dc-note');
        if (note && note.dataset.doc) {
          e.preventDefault();
          if (!open) { openFolder({ docId: note.dataset.doc }); return; }
          if (note.dataset.doc !== currentId) openDoc(note.dataset.doc);
          else if (els.body) els.body.classList.remove('side-open');
          return;
        }

        // 面包屑章节 → 定位侧栏章节
        const goto = t.closest('[data-goto-chapter]');
        if (goto) {
          const cid = goto.dataset.gotoChapter;
          openChapterOnly(cid);
          if (els.body) els.body.classList.add('side-open');
          const folder = els.side.querySelector('.dc-folder[data-chapter="' + cid + '"]');
          if (folder) folder.scrollIntoView({ block: 'nearest' });
          return;
        }

        // 正文中的站内互链
        const inlink = t.closest('a[data-doc-link]');
        if (inlink) {
          e.preventDefault();
          const id = inlink.dataset.docLink;
          if (noteMap.has(id)) openDoc(id);
          return;
        }

        // 目录锚点
        const tocA = t.closest('[data-toc]');
        if (tocA) {
          e.preventDefault();
          const target = document.getElementById(tocA.dataset.toc);
          if (target) {
            const top = target.getBoundingClientRect().top + window.scrollY - NAV_H() - 110;
            try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
            catch (err) { window.scrollTo(0, Math.max(0, top)); }
            const details = tocA.closest('details');
            if (details) details.open = false;
          }
          return;
        }

        // 上一篇 / 下一篇
        const nav = t.closest('.doc-nav[data-doc]');
        if (nav) {
          openDoc(nav.dataset.doc);
          return;
        }

        // 复制代码
        const copy = t.closest('[data-copy-code]');
        if (copy) {
          const code = copy.closest('.doc-code') && copy.closest('.doc-code').querySelector('pre code');
          if (code) {
            const text = code.textContent || '';
            const done = () => {
              const old = copy.textContent;
              copy.textContent = '已复制 ✓';
              setTimeout(() => { copy.textContent = old; }, 1400);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(text).then(done).catch(() => {});
            } else {
              try {
                const ta = document.createElement('textarea');
                ta.value = text; document.body.appendChild(ta); ta.select();
                document.execCommand('copy'); document.body.removeChild(ta); done();
              } catch (err) { /* 忽略 */ }
            }
          }
          return;
        }

        // 重试
        const retry = t.closest('[data-docs-retry]');
        if (retry) {
          if (!cat) {
            catPromise = null;
            ensureCatalog().then(() => { if (open) openDoc(retry.dataset.id || currentId || undefined); })
              .catch(err => resetReaderError(err.message, retry.dataset.id));
          } else {
            openDoc(retry.dataset.id || currentId || undefined);
          }
          return;
        }

        // 正文图片 → 放大
        const img = t.closest('.doc-content img.doc-img');
        if (img) {
          openZoom(img.currentSrc || img.src, img.alt);
          return;
        }
      });

      // Esc：优先关大图，其次合上文件夹
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (zoomEl && zoomEl.classList.contains('show')) { closeZoom(); return; }
        if (!open) return;
        const ae = document.activeElement;
        if (ae && ae.tagName === 'INPUT') { ae.blur(); return; }
        closeFolder();
      });
    }

    function mount() {
      bind();
      // 预取目录，让封面上的统计与首页入口先有真实数字；失败静默，打开时再提示
      ensureCatalog().catch(() => {});
    }

    return {
      mount,
      openFolder,
      closeFolder,
      openDoc,
      isOpen: () => open,
      getCatalog: () => cat
    };
  }

  window.BlogDocs = { initDocs };
})();
