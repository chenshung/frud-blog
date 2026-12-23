/* 博客管理后台：所有数据通过本地后端接口读写 */
'use strict';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

let content = {};

const titles = {
  posts: ['文章管理', '点击文章卡片可进入前台详情页；这里可新增、修改、删除。'],
  projects: ['开源项目', '数组中的每一项对应前台一张项目卡片。'],
  experiences: ['经历时间线', 'date / title / org / desc / tags，前台按时间轴展示。'],
  resources: ['资源导航', 'name / icon / desc / url，前台为卡片网格。'],
  photos: ['照片墙', 'image 字段填 assets/ 下的图片路径。'],
  talks: ['说说', '每条说说包含日期、图标和正文。'],
  notes: ['留言便签', '便签会同步到前台留言墙。'],
  links: ['友链', '标题与描述支持 emoji。'],
  site: ['站点与关于', '修改站点基础信息、关于页文案与天气卡片。'],
  music: ['音乐与网易云', 'backend 模式走自定义黑胶播放器；embed 模式自动回退网易云官方播放器。'],
  interactions: ['交互配置', '后端可开关全部前台交互与动效：导航、搜索、播放器、宠物、滚动入场、视差、光标、3D 卡片、打字机、主题揭示等。']
};

function toast(msg) {
  const box = document.getElementById('toast');
  box.textContent = msg;
  box.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('show'), 2400);
}

async function api(path, options) {
  const res = await fetch(path, Object.assign({ headers: { 'Accept': 'application/json' } }, options || {}));
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : {};
}

function field(label, key, value, textarea) {
  const id = 'f-' + key.replace(/\./g, '-');
  const input = textarea
    ? `<textarea data-key="${key}" id="${id}">${esc(value)}</textarea>`
    : `<input data-key="${key}" id="${id}" value="${esc(value)}">`;
  return `<div class="field"><label for="${id}">${label}</label>${input}</div>`;
}

function renderPosts() {
  const box = document.getElementById('postList');
  if (!box) return;
  const posts = content.posts || [];
  box.innerHTML = posts.map((p, i) => `
    <div class="post-item" data-index="${i}">
      <div class="title-line">
        <b>${esc(p.title)}</b>
        <div class="tool-btns">
          <a class="btn small secondary" href="post.html?id=${encodeURIComponent(p.id)}" target="_blank">查看</a>
          <button class="btn small secondary" data-act="save">保存</button>
          <button class="btn small danger" data-act="delete">删除</button>
        </div>
      </div>
      <div class="row">
        ${field('标题', 'title', p.title)}
        ${field('日期', 'date', p.date)}
        ${field('阅读数', 'views', p.views)}
      </div>
      <div class="row">
        ${field('标签（逗号分隔）', 'tags', (p.tags || []).join(', '))}
        ${field('封面路径（assets/...）', 'cover', p.cover)}
        ${field('封面位置（left / right）', 'coverSide', p.coverSide)}
      </div>
      <div class="row">${field('摘要', 'desc', p.desc, true)}</div>
      <div class="row">${field('正文（支持换行分段）', 'body', p.body, true)}</div>
    </div>`).join('') || '<div class="card">还没有文章，点“新增文章”开始。</div>';

  box.querySelectorAll('.post-item').forEach(item => {
    const index = Number(item.dataset.index);
    item.querySelectorAll('[data-act="save"]').forEach(btn => btn.addEventListener('click', async () => {
      const post = Object.assign({}, content.posts[index]);
      item.querySelectorAll('[data-key]').forEach(input => {
        const key = input.dataset.key;
        if (key === 'tags') post.tags = input.value.split(/[,，]/).map(s => s.trim()).filter(Boolean);
        else if (key === 'views') post.views = Number(input.value) || 0;
        else post[key] = input.value;
      });
      try {
        await api('/api/blog/posts/' + encodeURIComponent(post.id), {
          method: 'PUT',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(post)
        });
        await load();
        toast('文章已保存');
      } catch (e) { toast('保存失败：' + e.message); }
    }));
    item.querySelectorAll('[data-act="delete"]').forEach(btn => btn.addEventListener('click', async () => {
      if (!confirm('确定删除这篇文章吗？')) return;
      try {
        await api('/api/blog/posts/' + encodeURIComponent(content.posts[index].id), { method: 'DELETE' });
        await load();
        toast('文章已删除');
      } catch (e) { toast('删除失败：' + e.message); }
    }));
  });
}

function fillJson(id, value) {
  const box = document.getElementById(id);
  if (box) box.value = JSON.stringify(value, null, 2);
}

function setDeep(obj, path, value) {
  const keys = path.split('.');
  let cur = obj;
  keys.slice(0, -1).forEach(k => { cur[k] = cur[k] || {}; cur = cur[k]; });
  cur[keys[keys.length - 1]] = value;
}

function renderJsonSections() {
  fillJson('json-projects', content.projects || []);
  fillJson('json-experiences', content.experiences || []);
  fillJson('json-resources', content.resources || []);
  fillJson('json-photos', content.photos || []);
  fillJson('json-talks', content.talks || []);
  fillJson('json-notes', content.notes || []);
  fillJson('json-links', content.links || []);
  fillJson('json-about', content.about || {});
  fillJson('json-weather', content.weather || {});
  fillJson('json-music-tracks', (content.music || {}).tracks || []);
  fillJson('json-interactions', content.interactions || {});
}

function avatarPickerHtml(site) {
  const list = Array.isArray(site.avatars) ? site.avatars : [];
  if (!list.length) return '<div class="avatar-empty">头像库为空：可点“上传新头像”，或在下方填写图片路径后保存。</div>';
  return list.map(a => {
    const on = a.src === site.avatar;
    return `<button type="button" class="avatar-opt${on ? ' is-on' : ''}" data-avatar-src="${esc(a.src)}" title="点击使用：${esc(a.name || a.src)}" aria-pressed="${on ? 'true' : 'false'}">
      <span class="avatar-opt-pic"><img src="${esc(a.src)}" alt="${esc(a.name || '头像')}" loading="lazy"></span>
      <span class="avatar-opt-name">${esc(a.name || a.id || '头像')}</span>
      <em class="avatar-opt-tag">${on ? '使用中' : '点击选择'}</em>
    </button>`;
  }).join('');
}

/* ---------- 首屏背景轮播（多张背景图）管理 ---------- */
let heroSlides = [];

function normHeroSlides(site) {
  site = site || {};
  const arr = Array.isArray(site.heroSlides) ? site.heroSlides.filter(s => s && s.src) : [];
  if (arr.length) {
    return arr.map((s, i) => ({ id: s.id || ('slide-' + i), src: String(s.src), caption: s.caption || '' }));
  }
  return [{ id: 'cat-star', src: site.hero || 'assets/hero-art.jpg', caption: '一方小小的灵感栖息地' }];
}

function heroSlideCardHtml(s, i, total) {
  const no = String(i + 1).padStart(2, '0');
  return `<div class="hero-slide${i === 0 ? ' is-cover' : ''}" data-hs-index="${i}">
    <div class="hero-slide-pic">
      <img src="${esc(s.src)}" alt="首屏背景 ${no}">
      <span class="hero-slide-no">${no}</span>
      ${i === 0 ? '<em class="hero-slide-cover">首屏封面</em>' : ''}
    </div>
    <div class="hero-slide-body">
      <label for="hsCap${i}">这张图的说明（显示在首页首屏右下角，可留空）</label>
      <input class="hero-slide-caption" id="hsCap${i}" data-hs-caption="${i}" value="${esc(s.caption || '')}" maxlength="40" placeholder="例如：一方小小的灵感栖息地">
      <div class="hero-slide-ops">
        <button type="button" class="btn small secondary" data-hs-act="left" ${i === 0 ? 'disabled' : ''}>↑ 前移</button>
        <button type="button" class="btn small secondary" data-hs-act="right" ${i === total - 1 ? 'disabled' : ''}>↓ 后移</button>
        <button type="button" class="btn small secondary" data-hs-act="cover" ${i === 0 ? 'disabled' : ''}>设为第一张</button>
        <button type="button" class="btn small danger" data-hs-act="del" ${total <= 1 ? 'disabled' : ''}>删除</button>
      </div>
    </div>
  </div>`;
}

function renderHeroSlidesList() {
  const box = document.getElementById('heroSlidesList');
  if (!box) return;
  box.innerHTML = heroSlides.map((s, i) => heroSlideCardHtml(s, i, heroSlides.length)).join('');
}

function syncHeroSlideInputs() {
  document.querySelectorAll('#heroSlidesList .hero-slide-caption').forEach(input => {
    const i = Number(input.dataset.hsCaption);
    if (heroSlides[i]) heroSlides[i].caption = input.value.trim();
  });
}

/* ---------- 桌面组件默认布局（访客本地拖动/增删会覆盖此默认） ---------- */
const WIDGET_CATALOG = [
  { id: 'clock', name: '本地时钟', span: 'full' },
  { id: 'calendar', name: '月历', span: 'half' },
  { id: 'weather', name: '天气', span: 'full' },
  { id: 'music', name: '云音乐', span: 'full' },
  { id: 'profile', name: '个人名片', span: 'full' },
  { id: 'quote', name: '每日一句', span: 'full' },
  { id: 'note', name: '桌面便签', span: 'half' },
  { id: 'countdown', name: '倒数日', span: 'half' },
  { id: 'links', name: '快捷入口', span: 'full' },
  { id: 'stats', name: '站点统计', span: 'half' }
];
const DEFAULT_WIDGET_LAYOUT = [
  { id: 'clock', span: 'full' }, { id: 'calendar', span: 'half' },
  { id: 'weather', span: 'full' }, { id: 'music', span: 'full' }, { id: 'profile', span: 'full' }
];
let desktopWidgets = [];

function normDesktopWidgets(site) {
  const arr = Array.isArray(site && site.desktopWidgets) ? site.desktopWidgets : DEFAULT_WIDGET_LAYOUT;
  const seen = new Set();
  return arr.filter(it => it && WIDGET_CATALOG.some(d => d.id === it.id) && !seen.has(it.id) && seen.add(it.id))
    .map(it => ({ id: it.id, span: it.span === 'half' ? 'half' : 'full' }));
}

function renderWidgetDefaults() {
  const box = document.getElementById('widgetDefaultsList');
  if (!box) return;
  const enabled = new Map(desktopWidgets.map(w => [w.id, w]));
  const order = [
    ...desktopWidgets.map(w => WIDGET_CATALOG.find(d => d.id === w.id)),
    ...WIDGET_CATALOG.filter(d => !enabled.has(d.id))
  ].filter(Boolean);
  box.innerHTML = order.map((d, i) => {
    const on = enabled.get(d.id);
    const idx = on ? desktopWidgets.findIndex(w => w.id === d.id) : -1;
    return `<div class="wd-row${on ? ' is-on' : ''}">
      <span class="wd-ico">${esc(d.span === 'half' ? '◧' : '▭')}</span>
      <b>${esc(d.name)}</b>
      <label class="wd-check"><input type="checkbox" data-wd-enable="${esc(d.id)}" ${on ? 'checked' : ''}> 启用</label>
      <select data-wd-span="${esc(d.id)}" ${on ? '' : 'disabled'}>
        <option value="full" ${on && on.span === 'full' ? 'selected' : ''}>整行</option>
        <option value="half" ${on && on.span === 'half' ? 'selected' : ''}>半宽</option>
      </select>
      <button type="button" class="btn small secondary" data-wd-act="up" data-wd-id="${esc(d.id)}" ${idx <= 0 ? 'disabled' : ''}>↑</button>
      <button type="button" class="btn small secondary" data-wd-act="down" data-wd-id="${esc(d.id)}" ${idx < 0 || idx >= desktopWidgets.length - 1 ? 'disabled' : ''}>↓</button>
    </div>`;
  }).join('');
}

function bindWidgetDefaults() {
  const box = document.getElementById('widgetDefaultsList');
  if (!box) return;
  box.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('[data-wd-enable]')) {
      const id = t.dataset.wdEnable;
      const def = WIDGET_CATALOG.find(d => d.id === id);
      if (t.checked) { if (!desktopWidgets.some(w => w.id === id)) desktopWidgets.push({ id, span: def.span }); }
      else desktopWidgets = desktopWidgets.filter(w => w.id !== id);
    } else if (t.matches('[data-wd-span]')) {
      const w = desktopWidgets.find(x => x.id === t.dataset.wdSpan);
      if (w) w.span = t.value === 'half' ? 'half' : 'full';
    } else return;
    renderWidgetDefaults();
    persistSite('桌面默认布局已保存');
  });
  box.addEventListener('click', e => {
    const btn = e.target.closest('[data-wd-act]');
    if (!btn || btn.disabled) return;
    const i = desktopWidgets.findIndex(w => w.id === btn.dataset.wdId);
    const j = i + (btn.dataset.wdAct === 'up' ? -1 : 1);
    if (i < 0 || j < 0 || j >= desktopWidgets.length) return;
    const t = desktopWidgets[i]; desktopWidgets[i] = desktopWidgets[j]; desktopWidgets[j] = t;
    renderWidgetDefaults();
    persistSite('桌面组件顺序已保存');
  });
}

/* 把站点字段 + 首屏背景列表 + 桌面组件默认布局一起写回后端 */
async function persistSite(msg) {
  const next = JSON.parse(JSON.stringify(content));
  document.querySelectorAll('#siteFields [data-key]').forEach(input => setDeep(next, input.dataset.key, input.value));
  next.site = next.site || {};
  next.site.heroSlides = heroSlides.map((s, i) => ({ id: s.id || ('slide-' + i), src: s.src, caption: s.caption || '' }));
  next.site.hero = heroSlides.length ? heroSlides[0].src : '';
  next.site.desktopWidgets = desktopWidgets.map(w => ({ id: w.id, span: w.span }));
  await api('/api/blog/content', {
    method: 'PUT',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(next)
  });
  await load();
  if (msg) toast(msg);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('读取图片失败'));
    fr.readAsDataURL(file);
  });
}

function renderSite() {
  const box = document.getElementById('siteFields');
  const site = content.site || {};
  const profile = content.profile || {};
  heroSlides = normHeroSlides(site);
  desktopWidgets = normDesktopWidgets(site);
  box.innerHTML = `<div class="row">
    ${field('站点标题', 'site.title', site.title)}
    ${field('首页标语', 'site.slogan', site.slogan)}
  </div><div class="row">
    ${field('首屏主标题', 'site.heroTitle', site.heroTitle || '')}
    ${field('首屏副标题', 'site.heroMotto', site.heroMotto || '')}
  </div><div class="row">
    ${field('首屏简介', 'site.heroIntro', site.heroIntro || '')}
  </div>
  <div class="hero-slides">
    <div class="hero-slides-head">
      <div class="hero-slides-title">
        <b>首屏背景轮播（可添加多张）</b>
        <small>开场动画结束后，首页首屏画布会全屏展示这些背景图并自动轮播（约 8 秒一张），访客可在底部指示点切换。建议 16:9 横图，单张不超过 10MB。</small>
      </div>
      <label class="btn small secondary hero-slides-upload" for="heroSlidesUpload">＋ 上传背景图（可多选）</label>
      <input type="file" id="heroSlidesUpload" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
    </div>
    <div class="hero-slides-list" id="heroSlidesList">${heroSlides.map((s, i) => heroSlideCardHtml(s, i, heroSlides.length)).join('')}</div>
    <div class="hero-slides-add">
      <input id="heroSlidePath" type="text" placeholder="或填写图片路径后添加，如 assets/hero-art.jpg" autocomplete="off">
      <button type="button" class="btn small secondary" id="heroSlideAddPath">添加路径</button>
    </div>
  </div>
  <div class="hero-slides widget-defaults">
    <div class="hero-slides-head">
      <div class="hero-slides-title">
        <b>桌面组件库默认布局</b>
        <small>设置访客首次进入首页时的桌面组件、顺序与整行/半宽；访客在前台自己拖动、增删的调整保存在各自浏览器，点「恢复默认布局」即可回到这里。</small>
      </div>
    </div>
    <div class="widget-defaults-list" id="widgetDefaultsList"></div>
  </div>
  <div class="row">
    <div class="field avatar-field">
      <label>头像（后端头像库 site.avatars，点选即切换并保存）</label>
      <div class="avatar-picker" id="avatarPicker">${avatarPickerHtml(site)}</div>
      <div class="avatar-tools">
        <input data-key="site.avatar" id="f-site-avatar" value="${esc(site.avatar)}" aria-label="当前头像路径">
        <label class="btn small secondary avatar-upload-btn" for="avatarUpload">上传新头像</label>
        <input type="file" id="avatarUpload" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
      </div>
      <small class="avatar-hint">头像列表保存在 data/content.json 的 site.avatars（id / name / src），当前使用 site.avatar；前台个人卡片与关于页同步读取。上传的图片存入 assets/uploads/ 并自动加入头像库、设为当前头像。</small>
    </div>
    ${field('宠物图片', 'site.pet', site.pet)}
  </div><div class="row">
    ${field('作者名', 'profile.name', profile.name)}
    ${field('作者简介', 'profile.quote', profile.quote, true)}
  </div>`;

  /* 首屏背景列表：前移 / 后移 / 删除 / 改说明 / 上传 / 添加路径 */
  const hsList = document.getElementById('heroSlidesList');
  if (hsList) {
    hsList.addEventListener('click', async e => {
      const btn = e.target.closest('[data-hs-act]');
      if (!btn || btn.disabled) return;
      const card = btn.closest('.hero-slide');
      const i = Number(card && card.dataset.hsIndex);
      if (!heroSlides[i]) return;
      syncHeroSlideInputs();
      const act = btn.dataset.hsAct;
      if (act === 'left' && i > 0) { const t = heroSlides[i - 1]; heroSlides[i - 1] = heroSlides[i]; heroSlides[i] = t; }
      else if (act === 'right' && i < heroSlides.length - 1) { const t = heroSlides[i + 1]; heroSlides[i + 1] = heroSlides[i]; heroSlides[i] = t; }
      else if (act === 'cover' && i > 0) { const s = heroSlides.splice(i, 1)[0]; heroSlides.unshift(s); }
      else if (act === 'del' && heroSlides.length > 1) {
        const name = heroSlides[i].src.split('/').pop();
        if (!window.confirm('确定删除这张首屏背景吗？\n' + name)) return;
        heroSlides.splice(i, 1);
      }
      try { await persistSite('首屏背景已更新'); } catch (err) { toast('保存失败：' + err.message); }
    });
    hsList.addEventListener('change', async e => {
      if (!e.target.matches('.hero-slide-caption')) return;
      syncHeroSlideInputs();
      try { await persistSite('说明文字已保存'); } catch (err) { toast('保存失败：' + err.message); }
    });
  }
  const hsUp = document.getElementById('heroSlidesUpload');
  if (hsUp) hsUp.addEventListener('change', async () => {
    const files = Array.prototype.slice.call(hsUp.files || []);
    if (!files.length) return;
    let added = 0;
    try {
      for (let k = 0; k < files.length; k++) {
        const file = files[k];
        if (file.size > 10 * 1024 * 1024) { toast('「' + file.name + '」超过 10MB，已跳过'); continue; }
        toast('正在上传第 ' + (k + 1) + ' / ' + files.length + ' 张…');
        const dataUrl = await fileToDataUrl(file);
        const r = await api('/api/blog/upload', {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name || 'hero-bg', dataUrl })
        });
        if (!r.ok || !r.url) { toast('上传失败：' + (r.error || '未知错误')); continue; }
        syncHeroSlideInputs();
        heroSlides.push({ id: 'slide-' + Date.now().toString(36) + '-' + k, src: r.url, caption: String(file.name || '').replace(/\.[^.]+$/, '').slice(0, 20) });
        added++;
      }
      if (added) await persistSite('已添加 ' + added + ' 张首屏背景');
    } catch (err) {
      toast('上传失败：' + err.message);
    }
    hsUp.value = '';
  });
  const hsAdd = document.getElementById('heroSlideAddPath');
  if (hsAdd) hsAdd.addEventListener('click', async () => {
    const input = document.getElementById('heroSlidePath');
    const src = input ? input.value.trim() : '';
    if (!src) { toast('请先填写图片路径'); return; }
    syncHeroSlideInputs();
    heroSlides.push({ id: 'slide-' + Date.now().toString(36), src: src, caption: '' });
    try { await persistSite('已添加首屏背景'); } catch (err) { toast('保存失败：' + err.message); }
  });

  renderWidgetDefaults();
  bindWidgetDefaults();

  /* 头像库：点选即写入后端并设为当前头像 */
  const picker = document.getElementById('avatarPicker');
  if (picker) picker.addEventListener('click', async (e) => {
    const btn = e.target.closest('.avatar-opt');
    if (!btn || btn.classList.contains('is-on')) return;
    const src = btn.getAttribute('data-avatar-src');
    const next = JSON.parse(JSON.stringify(content));
    document.querySelectorAll('#siteFields [data-key]').forEach(input => setDeep(next, input.dataset.key, input.value));
    next.site = next.site || {};
    next.site.avatar = src;
    if (!Array.isArray(next.site.avatars)) next.site.avatars = [];
    if (!next.site.avatars.some(a => a.src === src)) {
      next.site.avatars.push({ id: 'av-' + Date.now().toString(36), name: '自定义头像', src: src });
    }
    try {
      toast('正在切换头像…');
      await api('/api/blog/content', {
        method: 'PUT',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      await load();
      toast('头像已切换并保存到后端');
    } catch (err) { toast('切换失败：' + err.message); }
  });

  /* 上传新头像：存入 assets/uploads/ 并自动加入头像库、设为当前头像 */
  const avUp = document.getElementById('avatarUpload');
  if (avUp) avUp.addEventListener('change', async () => {
    const file = avUp.files && avUp.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast('图片太大，请压缩到 10MB 以内'); avUp.value = ''; return; }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(new Error('读取图片失败'));
        fr.readAsDataURL(file);
      });
      toast('正在上传头像…');
      const r = await api('/api/blog/upload', {
        method: 'POST',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name || 'avatar', dataUrl })
      });
      if (!r.ok || !r.url) { toast('上传失败：' + (r.error || '未知错误')); avUp.value = ''; return; }
      const next = JSON.parse(JSON.stringify(content));
      document.querySelectorAll('#siteFields [data-key]').forEach(input => setDeep(next, input.dataset.key, input.value));
      next.site = next.site || {};
      if (!Array.isArray(next.site.avatars)) next.site.avatars = [];
      const cleanName = String(file.name || '新头像').replace(/\.[^.]+$/, '').slice(0, 20) || '新头像';
      next.site.avatars.push({ id: 'av-' + Date.now().toString(36), name: cleanName, src: r.url });
      next.site.avatar = r.url;
      await api('/api/blog/content', {
        method: 'PUT',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      await load();
      toast('新头像已上传并设为当前头像');
    } catch (err) {
      toast('上传失败：' + err.message);
    }
    avUp.value = '';
  });
}

function renderMusicConfig() {
  const cfg = (content.music || {}).config || {};
  document.getElementById('musicMode').value = cfg.mode || 'backend';
  document.getElementById('musicPlaylistId').value = cfg.playlistId || '';
  document.getElementById('musicSongId').value = cfg.songId || '';
  document.getElementById('musicEmbedType').value = cfg.embedType || 'playlist';
  document.getElementById('musicAuto').value = cfg.auto !== undefined ? cfg.auto : 0;
}

async function saveSection(path) {
  try {
    const raw = document.querySelector('[data-save="' + path + '"]').closest('.card').querySelector('textarea.json').value;
    const value = JSON.parse(raw);
    const next = JSON.parse(JSON.stringify(content));
    setDeep(next, path, value);
    await api('/api/blog/content', {
      method: 'PUT',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(next)
    });
    await load();
    toast('已保存：' + path);
  } catch (e) {
    toast('保存失败，请检查 JSON 格式：' + e.message);
  }
}

async function load() {
  content = await api('/api/blog/content');
  renderPosts();
  renderJsonSections();
  renderSite();
  renderMusicConfig();
}

function switchTab(name) {
  document.querySelectorAll('.side button[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'panel-' + name));
  document.getElementById('pageTitle').textContent = (titles[name] || [name])[0];
  document.getElementById('pageHint').textContent = (titles[name] || [name, ''])[1];
}

document.querySelectorAll('.side button[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('addPost').addEventListener('click', async () => {
  try {
    await api('/api/blog/posts', {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '未命名文章', desc: '在这里写摘要', body: '在这里写正文。\n支持换行分段。', tags: ['新文章'] })
    });
    await load();
    toast('已新增文章');
  } catch (e) { toast('新增失败：' + e.message); }
});

document.getElementById('reloadPosts').addEventListener('click', load);

document.querySelectorAll('[data-save]').forEach(btn => {
  btn.addEventListener('click', () => saveSection(btn.dataset.save));
});

document.getElementById('saveSite').addEventListener('click', async () => {
  syncHeroSlideInputs();
  try { await persistSite('站点信息已保存'); } catch (err) { toast('保存失败：' + err.message); }
});

document.getElementById('saveMusicConfig').addEventListener('click', async () => {
  const next = JSON.parse(JSON.stringify(content));
  next.music = next.music || {};
  next.music.config = {
    mode: document.getElementById('musicMode').value.trim(),
    playlistId: document.getElementById('musicPlaylistId').value.trim(),
    songId: document.getElementById('musicSongId').value.trim(),
    embedType: document.getElementById('musicEmbedType').value.trim(),
    auto: Number(document.getElementById('musicAuto').value) || 0,
    embedHeight: 450
  };
  await api('/api/blog/content', {
    method: 'PUT',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(next)
  });
  await load();
  toast('音乐配置已保存，刷新前台生效');
});

document.getElementById('saveInteractions').addEventListener('click', async () => {
  try {
    const value = JSON.parse(document.getElementById('json-interactions').value);
    await api('/api/blog/interactions', {
      method: 'PUT',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ interactions: value })
    });
    await load();
    toast('交互配置已保存');
  } catch (e) { toast('保存失败，请检查 JSON 格式：' + e.message); }
});

const params = new URLSearchParams(location.search);
if (params.get('tab') === 'posts') switchTab('posts');
load().catch(e => toast('加载失败：' + e.message));
