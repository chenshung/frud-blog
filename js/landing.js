/* 首页首屏画布：多背景轮播 + 幻影交互
 * - 背景：读取 site.heroSlides（后台可添加多张），交叉淡入 + 缓慢推拉；指示点 / 方向键切换
 * - 幻影：跟随指针的光晕（spot）、三层残影圆环（echo）、背景与文案视差、浮尘（motes）
 * - 互动：点击空白处 / 按钮 / 向下滑动 → 平滑进入下方桌面式正式主页；点击处绽放涟漪与花瓣
 */
(function () {
  'use strict';

  const doc = document;
  const canvas = doc.getElementById('homeCanvas');
  if (!canvas) return;

  const slidesBox = doc.getElementById('canvasSlides');
  const dotsBox = doc.getElementById('canvasDots');
  const captionEl = doc.getElementById('canvasCaption');
  const indexEl = doc.getElementById('canvasIndex');
  const spot = doc.getElementById('canvasSpot');
  const echoBox = doc.getElementById('canvasEcho');
  const fxBox = doc.getElementById('canvasFx');
  const motesBox = doc.getElementById('canvasMotes');
  const copyEl = doc.getElementById('homeHero');
  const desktop = doc.getElementById('macDesktop');

  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  const FALLBACK = [{ src: 'assets/hero-art.jpg', caption: '一方小小的灵感栖息地', focus: '' }];
  const AUTO_MS = 8200;

  let slides = [];
  let index = 0;
  let timer = 0;
  let inited = false;
  let slidesVisible = true;

  const pad2 = n => String(n).padStart(2, '0');
  const escAttr = s => String(s == null ? '' : s).replace(/["\\<>]/g, '');

  /* ---------- 数据 → 幻灯片 ---------- */
  function normSlides(site) {
    site = site || {};
    let list = Array.isArray(site.heroSlides) ? site.heroSlides : [];
    list = list.filter(s => s && String(s.src || '').trim()).map(s => ({
      src: String(s.src).trim(),
      caption: String(s.caption == null ? '' : s.caption).trim(),
      focus: s.focus ? String(s.focus).trim() : ''
    }));
    if (!list.length) {
      const single = String(site.hero || '').trim();
      list = [{ src: single || FALLBACK[0].src, caption: FALLBACK[0].caption, focus: '' }];
    }
    return list;
  }

  function renderSlides() {
    if (!slidesBox) return;
    index = 0;
    slidesBox.innerHTML = slides.map((s, i) =>
      `<div class="canvas-slide${i === 0 ? ' is-active' : ''}" data-index="${i}">` +
        `<img src="${escAttr(s.src)}" alt="" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"'}` +
        `${s.focus ? ` style="object-position:${escAttr(s.focus)}"` : ''}>` +
      `</div>`
    ).join('');
    renderDots();
    renderCaption();
  }

  function renderDots() {
    if (!dotsBox) return;
    dotsBox.innerHTML = slides.length > 1 ? slides.map((s, i) =>
      `<button class="canvas-dot${i === index ? ' is-active' : ''}" type="button" role="tab" aria-selected="${i === index}" ` +
      `aria-label="切换到背景 ${i + 1}${s.caption ? '：' + escAttr(s.caption) : ''}" data-slide="${i}"></button>`
    ).join('') : '';
  }

  function renderCaption() {
    const s = slides[index] || slides[0] || FALLBACK[0];
    if (indexEl) indexEl.textContent = pad2(index + 1) + (slides.length > 1 ? ' / ' + pad2(slides.length) : '');
    if (captionEl) captionEl.textContent = s.caption || FALLBACK[0].caption;
  }

  function goSlide(n, byUser) {
    if (slides.length < 2) return;
    index = (n + slides.length) % slides.length;
    if (slidesBox) {
      Array.prototype.forEach.call(slidesBox.querySelectorAll('.canvas-slide'), (el, i) => {
        el.classList.toggle('is-active', i === index);
      });
    }
    if (dotsBox) {
      Array.prototype.forEach.call(dotsBox.querySelectorAll('.canvas-dot'), (d, i) => {
        d.classList.toggle('is-active', i === index);
        d.setAttribute('aria-selected', i === index ? 'true' : 'false');
      });
    }
    renderCaption();
    if (byUser) restartAuto();
  }

  function restartAuto() {
    window.clearInterval(timer);
    if (reduceMotion || slides.length < 2) return;
    timer = window.setInterval(() => {
      if (!inited || !slidesVisible || doc.hidden || !doc.body.classList.contains('home-active')) return;
      goSlide(index + 1, false);
    }, AUTO_MS);
  }

  /* ---------- 进入正式主页 ---------- */
  function enterDesktop(opts) {
    opts = opts || {};
    const target = desktop || doc.getElementById('featured');
    if (!target) return;
    if (doc.body.classList.contains('home-active')) {
      try { target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); }
      catch (e) { target.scrollIntoView(); }
    }
    if (opts.focusSearch) {
      window.setTimeout(() => {
        const input = doc.getElementById('homeSearch');
        if (!input) return;
        if (window.matchMedia && !window.matchMedia('(min-width: 1180px)').matches) return;
        try { input.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
      }, 700);
    }
  }

  /* ---------- 幻影层：光晕 / 残影 / 视差 ---------- */
  const echoes = echoBox ? Array.prototype.slice.call(echoBox.children) : [];
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: false, nx: 0, ny: 0 };
  let raf = 0;
  let echoState = echoes.map(() => ({ x: 0, y: 0 }));

  function updatePointerVars() {
    // nx / ny ∈ [-1, 1]：用于背景与文案视差
    if (slidesBox) slidesBox.style.transform = `translate3d(${(-pointer.nx * 9).toFixed(2)}px,${(-pointer.ny * 7).toFixed(2)}px,0)`;
    if (copyEl) copyEl.style.transform = `translate3d(${(pointer.nx * 6).toFixed(2)}px,${(pointer.ny * 5).toFixed(2)}px,0)`;
  }

  function loop() {
    raf = 0;
    pointer.x += (pointer.tx - pointer.x) * 0.18;
    pointer.y += (pointer.ty - pointer.y) * 0.18;
    if (spot) spot.style.transform = `translate3d(${pointer.x.toFixed(1)}px,${pointer.y.toFixed(1)}px,0)`;
    let moving = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.5;
    echoes.forEach((el, i) => {
      const k = 0.14 - i * 0.04;
      const s = echoState[i];
      s.x += (pointer.x - s.x) * k;
      s.y += (pointer.y - s.y) * k;
      el.style.transform = `translate3d(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px,0) translate(-50%,-50%) scale(${(1 - i * 0.22).toFixed(2)})`;
      if (Math.abs(pointer.x - s.x) + Math.abs(pointer.y - s.y) > 0.5) moving = true;
    });
    if (moving) raf = window.requestAnimationFrame(loop);
  }

  function kick() {
    if (!raf) raf = window.requestAnimationFrame(loop);
  }

  function onMove(e) {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    pointer.tx = e.clientX - r.left;
    pointer.ty = e.clientY - r.top;
    pointer.nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    pointer.ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
    if (!pointer.on) {
      pointer.on = true;
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
      echoState.forEach(s => { s.x = pointer.tx; s.y = pointer.ty; });
      canvas.classList.add('is-pointer');
      if (!reduceMotion) updatePointerVars();
    }
    if (!reduceMotion) {
      updatePointerVars();
      kick();
    }
  }

  function onLeave() {
    pointer.on = false;
    canvas.classList.remove('is-pointer');
    if (!reduceMotion) {
      pointer.nx = 0; pointer.ny = 0;
      if (slidesBox) slidesBox.style.transform = '';
      if (copyEl) copyEl.style.transform = '';
    }
  }

  /* ---------- 点击涟漪 + 花瓣 ---------- */
  function burst(x, y) {
    if (!fxBox || reduceMotion) return;
    const ring = doc.createElement('span');
    ring.className = 'fx-ripple';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    fxBox.appendChild(ring);
    window.setTimeout(() => ring.remove(), 900);

    for (let i = 0; i < 10; i++) {
      const p = doc.createElement('i');
      p.className = 'fx-petal';
      p.style.left = x + 'px';
      p.style.top = y + 'px';
      const a = Math.random() * Math.PI * 2;
      const d = 46 + Math.random() * 96;
      p.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(a) * d - 26).toFixed(1) + 'px');
      p.style.setProperty('--rot', (Math.random() * 320 - 160).toFixed(0) + 'deg');
      p.style.animationDelay = (Math.random() * 0.08).toFixed(2) + 's';
      fxBox.appendChild(p);
      window.setTimeout(() => p.remove(), 1300);
    }
  }

  /* ---------- 浮尘 ---------- */
  function buildMotes() {
    if (!motesBox || reduceMotion) return;
    const n = coarse ? 8 : 16;
    let html = '';
    for (let i = 0; i < n; i++) {
      const left = (Math.random() * 100).toFixed(1);
      const size = (2 + Math.random() * 4).toFixed(1);
      const dur = (13 + Math.random() * 16).toFixed(1);
      const delay = (-Math.random() * 26).toFixed(1);
      const drift = (Math.random() * 60 - 30).toFixed(0);
      const op = (0.25 + Math.random() * 0.5).toFixed(2);
      html += `<i style="left:${left}%;width:${size}px;height:${size}px;--dur:${dur}s;--delay:${delay}s;--drift:${drift}px;opacity:${op}"></i>`;
    }
    motesBox.innerHTML = html;
  }

  /* ---------- 滚动状态：盖在画布上时导航透明，进入桌面后恢复毛玻璃菜单栏 ---------- */
  function syncScrollState() {
    const scrolled = window.scrollY > 30;
    doc.body.classList.toggle('home-scrolled', scrolled);
  }

  /* ---------- 初始化 ---------- */
  function init() {
    if (inited) return;
    inited = true;

    if (copyEl) copyEl.classList.add('is-ready');
    buildMotes();
    restartAuto();

    // 指示点
    if (dotsBox) {
      dotsBox.addEventListener('click', e => {
        const dot = e.target.closest('.canvas-dot');
        if (!dot) return;
        e.stopPropagation();
        goSlide(Number(dot.dataset.slide) || 0, true);
      });
    }

    // 指针幻影
    if (!coarse && !reduceMotion) {
      canvas.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('pointerleave', onLeave);
      canvas.addEventListener('pointercancel', onLeave);
    }

    // 点击空白处：涟漪 + 进入主页（按钮 / 链接 / 指示点等交互元素不触发）
    canvas.addEventListener('click', e => {
      if (e.target.closest('button, a, input, [data-action], .canvas-foot')) return;
      const r = canvas.getBoundingClientRect();
      burst(e.clientX - r.left, e.clientY - r.top);
      enterDesktop({ focusSearch: true });
    });

    // 键盘：左右切换背景；PageDown / 空格 / 回车进入主页
    doc.addEventListener('keydown', e => {
      if (!doc.body.classList.contains('home-active')) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
      if (window.scrollY > 30) return;
      if (e.key === 'ArrowRight') { goSlide(index + 1, true); }
      else if (e.key === 'ArrowLeft') { goSlide(index - 1, true); }
      else if (e.key === 'PageDown') { e.preventDefault(); enterDesktop({}); }
    });

    // 图片加载失败时回退到默认图
    if (slidesBox) {
      slidesBox.addEventListener('error', e => {
        const img = e.target;
        if (img && img.tagName === 'IMG' && img.getAttribute('src') !== FALLBACK[0].src) {
          img.src = FALLBACK[0].src;
        }
      }, true);
    }

    // 滚到桌面时暂停轮播
    if ('IntersectionObserver' in window && desktop) {
      try {
        new IntersectionObserver(entries => {
          entries.forEach(en => {
            slidesVisible = en.isIntersecting && en.intersectionRatio > 0.28;
          });
        }, { threshold: [0, 0.28, 0.6] }).observe(desktop);
      } catch (e) { /* 忽略 */ }
    }

    window.addEventListener('scroll', syncScrollState, { passive: true });
    syncScrollState();

    doc.addEventListener('visibilitychange', () => {
      if (!doc.hidden) restartAuto();
    });
  }

  /* ---------- 对外接口 ---------- */
  window.BlogLanding = {
    applyHero(site) {
      slides = normSlides(site);
      renderSlides();
      restartAuto();
    },
    init,
    goDesktop: enterDesktop,
    goSlide(n) { goSlide(n, true); },
    count() { return slides.length; }
  };
})();
