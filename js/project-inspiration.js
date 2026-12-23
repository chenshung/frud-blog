(function () {
  'use strict';

  const items = Array.isArray(window.PROJECT_INSPIRATION) ? window.PROJECT_INSPIRATION : [];
  const storeKey = 'frud.workbench.v1';
  const section = document.getElementById('projectInspiration');
  if (!section || !items.length) return;

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const icons = {
    '嵌入式与物联网': '⌘',
    '视觉与图像': '◈',
    '文本与 NLP': 'Aa',
    '预测与数据分析': '⌁',
    '控制与通信仿真': '⇄',
    'Web 与 AI 应用': '◇',
    '网络安全': '⌑',
    '课程实验': '✳'
  };
  const search = document.getElementById('piSearch');
  const filterRoot = document.getElementById('piFilters');
  const cardRoot = document.getElementById('piCards');
  const status = document.getElementById('piResultCount');
  const empty = document.getElementById('piNoResults');
  let selectedCategory = '全部';

  function savedUrls() {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || '[]');
      return new Set(Array.isArray(saved) ? saved.filter(app => app && typeof app.url === 'string').map(app => app.url) : []);
    } catch (error) {
      return new Set();
    }
  }

  function evidenceLabel(item) {
    if (item.evidenceType === 'video' && Number(item.videoSeconds) > 0) {
      return '实机演示 · ' + item.videoSeconds + ' 秒';
    }
    if (item.evidenceType === 'screenshots' && Number(item.screenshotCount) > 0) {
      return '原站附 ' + item.screenshotCount + ' 张实测截图';
    }
    return '作者图文介绍';
  }

  function cardMarkup(item) {
    const tags = (item.tags || []).slice(0, 4).map(tag => '<span>' + esc(tag) + '</span>').join('');
    const ref = item.resource;
    const resource = ref
      ? '<aside class="pi-resource"><div><small>相关开源开发资源</small><a class="pi-resource-link" href="' + esc(ref.url) + '" target="_blank" rel="noopener noreferrer">' + esc(ref.name) + ' <span aria-hidden="true">↗</span></a></div><p>' + esc(ref.role) + '</p><span class="pi-license">许可证 · ' + esc(ref.license) + '</span></aside>'
      : '<aside class="pi-resource pi-resource-empty"><small>暂未找到可核验的对应开源开发资源</small></aside>';
    const demo = item.demoUrl
      ? '<a class="pi-evidence-link" href="' + esc(item.demoUrl) + '" target="_blank" rel="noopener noreferrer">观看作者的实机演示 <span aria-hidden="true">↗</span></a>'
      : '';
    return '<article class="pi-card card filter-item" id="idea-' + esc(item.slug) + '" data-inspiration-id="' + esc(item.slug) + '" data-category="' + esc(item.category) + '" data-text="' + esc([item.title, item.category, item.summary, ...(item.tags || []), ref ? ref.name + ' ' + ref.role : ''].join(' ')) + '">' +
      '<div class="pi-card-top"><span class="pi-category-mark" aria-hidden="true">' + esc(icons[item.category] || '✳') + '</span><span class="pi-category">' + esc(item.category) + '</span><span class="pi-evidence">' + esc(evidenceLabel(item)) + '</span></div>' +
      '<h3>' + esc(item.title) + '</h3><p class="pi-summary">' + esc(item.summary) + '</p>' +
      '<div class="pi-tags" aria-label="涉及技术">' + tags + '</div>' +
      resource +
      '<footer class="pi-card-foot"><a class="pi-original-link" href="' + esc(item.url) + '" target="_blank" rel="noopener noreferrer">作者原项目 <span aria-hidden="true">↗</span></a>' + demo +
      '<button class="pi-save-button" type="button" data-save-inspiration="' + esc(item.slug) + '">＋ 收藏灵感</button></footer></article>';
  }

  function renderFilters() {
    const counts = new Map();
    items.forEach(item => counts.set(item.category, (counts.get(item.category) || 0) + 1));
    const categories = ['全部', ...counts.keys()];
    filterRoot.innerHTML = categories.map(category => {
      const count = category === '全部' ? items.length : counts.get(category);
      return '<button type="button" class="pi-filter' + (category === selectedCategory ? ' is-selected' : '') + '" data-inspiration-filter="' + esc(category) + '" aria-pressed="' + (category === selectedCategory) + '"><span>' + esc(category) + '</span><small>' + String(count).padStart(2, '0') + '</small></button>';
    }).join('');
  }

  function syncFilterButtons() {
    filterRoot.querySelectorAll('[data-inspiration-filter]').forEach(button => {
      const isSelected = button.dataset.inspirationFilter === selectedCategory;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    });
  }

  function syncSavedButtons() {
    const saved = savedUrls();
    cardRoot.querySelectorAll('[data-save-inspiration]').forEach(button => {
      const item = items.find(entry => entry.slug === button.dataset.saveInspiration);
      const isSaved = !!item && saved.has(item.url);
      button.textContent = isSaved ? '已收进工作台' : '＋ 收藏灵感';
      button.classList.toggle('is-saved', isSaved);
      button.disabled = isSaved;
      button.setAttribute('aria-label', isSaved ? item.title + '，已收进工作台' : '将 ' + item.title + ' 收藏到工作台');
    });
  }

  function applyFilter() {
    const term = (search.value || '').trim().toLocaleLowerCase('zh-CN');
    let visible = 0;
    cardRoot.querySelectorAll('[data-inspiration-id]').forEach(card => {
      const categoryMatches = selectedCategory === '全部' || card.dataset.category === selectedCategory;
      const termMatches = !term || card.dataset.text.toLocaleLowerCase('zh-CN').includes(term);
      card.hidden = !(categoryMatches && termMatches);
      if (!card.hidden) visible++;
    });
    status.textContent = '显示 ' + visible + ' / ' + items.length + ' 个项目案例';
    empty.hidden = visible > 0;
    syncSavedButtons();
  }

  function mount() {
    cardRoot.innerHTML = items.map(cardMarkup).join('');
    document.getElementById('piTotal').textContent = String(items.length);
    document.getElementById('piCategoryTotal').textContent = String(new Set(items.map(item => item.category)).size).padStart(2, '0');
    renderFilters();
    applyFilter();

    filterRoot.addEventListener('click', event => {
      const button = event.target.closest('[data-inspiration-filter]');
      if (!button) return;
      selectedCategory = button.dataset.inspirationFilter;
      syncFilterButtons();
      applyFilter();
    });
    search.addEventListener('input', applyFilter);
    cardRoot.addEventListener('click', event => {
      const button = event.target.closest('[data-save-inspiration]');
      if (!button || button.disabled) return;
      const item = items.find(entry => entry.slug === button.dataset.saveInspiration);
      if (!item || !window.BlogWorkbench || typeof window.BlogWorkbench.saveInspiration !== 'function') return;
      const result = window.BlogWorkbench.saveInspiration({
        title: item.title,
        url: item.url,
        icon: icons[item.category] || '✳',
        description: item.category + ' · ' + item.summary
      });
      if (result && result.ok) {
        syncSavedButtons();
      } else {
        status.textContent = result && result.reason === 'storage'
          ? '浏览器暂时无法保存，请检查站点存储设置。'
          : '收藏没有完成，请稍后再试。';
      }
    });
    window.addEventListener('storage', event => {
      if (event.key === storeKey || event.key === null) syncSavedButtons();
    });
    window.addEventListener('hashchange', syncSavedButtons);
  }

  function reveal(slug) {
    const item = items.find(entry => entry.slug === slug);
    if (!item) return null;
    selectedCategory = '全部';
    search.value = '';
    syncFilterButtons();
    applyFilter();
    return document.getElementById('idea-' + slug);
  }

  window.BlogProjectInspiration = { mount: mount, reveal: reveal, refreshSaved: syncSavedButtons };
})();