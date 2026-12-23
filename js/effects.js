/* 交互增强层：所有效果均由后端 interactions 配置开关，尊重 reduced-motion 与触屏设备 */
(function () {
  'use strict';

  var doc = document;
  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var on = function (cfg) { return !!cfg && cfg.enabled !== false; };
  var io = null;
  var revealDelay = 70;
  var currentLightboxImg = null;

  /* ---------- 顶部滚动进度条 ---------- */
  function progressBar() {
    var bar = doc.createElement('div');
    bar.className = 'fx-progress';
    doc.body.appendChild(bar);
    var update = function () {
      var h = doc.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? window.scrollY / h : 0;
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, p)) + ')';
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- 滚动入场 ---------- */
  var revealSelector = '.card,.post,.project,.photo,.talk,.note,.tl-item,.link-list a,.friend,.about-card,.music-panel,.board,.music-search';

  function refreshReveal() {
    if (!io || reduced) return;
    Array.prototype.forEach.call(doc.querySelectorAll(revealSelector), function (el) {
      if (el.classList.contains('reveal-ready')) return;
      el.classList.add('reveal-ready');
      var group = el.parentElement;
      var idx = 0;
      if (group) {
        var siblings = Array.prototype.filter.call(group.children, function (c) {
          return c.classList.contains('reveal-ready');
        });
        idx = Math.max(0, siblings.indexOf(el));
      }
      el.style.setProperty('--reveal-delay', (idx * revealDelay) + 'ms');
      io.observe(el);
    });
  }

  function scrollReveal(cfg) {
    if (reduced) return;
    revealDelay = cfg.stagger || 70;
    doc.body.classList.add('fx-reveal');
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('is-visible');
        var el = en.target;
        setTimeout(function () { el.style.setProperty('--reveal-delay', '0ms'); }, 900);
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    refreshReveal();
  }

  /* ---------- 首屏入场 ---------- */
  function heroEntrance() {
    if (reduced) return;
    doc.body.classList.add('fx-hero');
    var hero = doc.querySelector('.hero');
    var pill = doc.querySelector('.search-wrap .search-pill');
    if (hero) hero.classList.add('fx-hero-in');
    if (pill) pill.classList.add('fx-hero-in');
  }

  /* ---------- 鼠标视差 ---------- */
  function parallax(cfg) {
    if (reduced || coarse) return;
    var hero = doc.querySelector('.hero');
    if (!hero) return;
    var bg = hero.querySelector('.hero-bg');
    if (!bg) return;
    var strength = cfg.strength || 26;
    var raf = 0, tx = 0, ty = 0, cx = 0, cy = 0;
    hero.addEventListener('mousemove', function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 2 * strength;
      ty = ((e.clientY - r.top) / r.height - 0.5) * 2 * strength;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    hero.addEventListener('mouseleave', function () {
      tx = 0; ty = 0;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    function loop() {
      cx += (tx - cx) * 0.12;
      cy += (ty - cy) * 0.12;
      bg.style.transform = 'translate3d(' + cx.toFixed(2) + 'px,' + cy.toFixed(2) + 'px,0) scale(1.06)';
      if (Math.abs(tx - cx) > 0.2 || Math.abs(ty - cy) > 0.2) {
        raf = requestAnimationFrame(loop);
      } else { raf = 0; }
    }
  }

  /* ---------- 数字滚动 ---------- */
  function numberCount() {
    if (reduced) return;
    Array.prototype.forEach.call(doc.querySelectorAll('.stats b'), function (el) {
      var target = parseInt(String(el.textContent).replace(/[^\d]/g, ''), 10);
      if (!isFinite(target)) return;
      var start = 0, dur = 950;
      function step(t) {
        if (!start) start = t;
        var p = Math.min(1, (t - start) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * e));
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  /* ---------- 回到顶部 ---------- */
  function backToTop() {
    var btn = doc.createElement('button');
    btn.className = 'fx-top';
    btn.type = 'button';
    btn.title = '回到顶部';
    btn.setAttribute('aria-label', '回到顶部');
    btn.textContent = '↑';
    doc.body.appendChild(btn);
    var update = function () {
      btn.classList.toggle('show', window.scrollY > 420);
    };
    window.addEventListener('scroll', update, { passive: true });
    update();
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    });
  }

  /* ---------- 樱花鼠标光标 + 花瓣拖尾 ---------- */
  function cursor(cfg) {
    if (coarse) return;
    var core = doc.createElement('div');
    core.className = 'fx-cursor';
    core.innerHTML = '<i></i><b>✿</b>';
    core.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(core);
    doc.body.classList.add('fx-cursor-on');
    var color = cfg.color || '#e8a33c';
    core.style.setProperty('--fx-cursor', color);

    var x = -100, y = -100, cx = -100, cy = -100, lastX = -100, lastY = -100, raf = 0;
    window.addEventListener('mousemove', function (e) {
      x = e.clientX; y = e.clientY;
      if (Math.abs(x - lastX) + Math.abs(y - lastY) > 42) {
        if (doc.querySelectorAll('.fx-trail').length < 8) petalTrail(x, y, color);
        lastX = x; lastY = y;
      }
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    function loop() {
      cx += (x - cx) * 0.2;
      cy += (y - cy) * 0.2;
      core.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      if (Math.abs(x - cx) > 0.2 || Math.abs(y - cy) > 0.2) {
        raf = requestAnimationFrame(loop);
      } else {
        cx = x; cy = y; raf = 0;
        core.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      }
    }
    doc.addEventListener('mouseover', function (e) {
      if (e.target.closest('a,button,.card,.post,.project,.photo,.note,[data-action]')) core.classList.add('hot');
    });
    doc.addEventListener('mouseout', function (e) {
      if (e.target.closest('a,button,.card,.post,.project,.photo,.note,[data-action]')) core.classList.remove('hot');
    });
  }

  function petalTrail(x, y, color) {
    var p = doc.createElement('i');
    p.className = 'fx-trail';
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    p.style.setProperty('--fx-cursor', color);
    doc.body.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 900);
  }

  /* ---------- 项目卡片 3D 倾斜 ---------- */
  function tilt(cfg) {
    if (reduced || coarse) return;
    var max = cfg.max || 9;
    refreshTilt();
  }
  function refreshTilt() {
    Array.prototype.forEach.call(doc.querySelectorAll('.project'), function (card) {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.addEventListener('mousemove', function (e) {
        var r = card.getBoundingClientRect();
        var px = (e.clientX - r.left) / r.width - 0.5;
        var py = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = 'perspective(900px) rotateX(' + (-py * 9).toFixed(2) + 'deg) rotateY(' + (px * 9).toFixed(2) + 'deg) translateY(-4px)';
      });
      card.addEventListener('mouseleave', function () { card.style.transform = ''; });
    });
  }

  /* ---------- 标语打字机 ---------- */
  function typewriter(cfg) {
    if (reduced) return;
    var el = doc.querySelector('.profile-quote');
    if (!el || !el.textContent.trim()) return;
    var text = el.textContent.trim();
    var speed = cfg.speed || 18;
    el.textContent = '';
    el.classList.add('fx-typing');
    var i = 0;
    (function step() {
      if (i >= text.length) {
        el.classList.remove('fx-typing');
        el.textContent = text;
        return;
      }
      el.textContent = text.slice(0, ++i);
      setTimeout(step, speed);
    })();
  }

  /* ---------- 主题切换圆形揭示 ---------- */
  function circleReveal(anchor, apply) {
    if (typeof doc.startViewTransition !== 'function' || reduced) { apply(); return; }
    var r = anchor.getBoundingClientRect();
    var x = r.left + r.width / 2;
    var y = r.top + r.height / 2;
    var radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    var done = false;
    var safeApply = function () { if (!done) { done = true; apply(); } };
    var transition;
    try { transition = doc.startViewTransition(safeApply); }
    catch (e) { safeApply(); return; }
    setTimeout(function () { if (!done) safeApply(); }, 250);
    transition.ready.then(function () {
      doc.documentElement.animate({
        clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)']
      }, {
        duration: 520,
        easing: 'cubic-bezier(.22,1,.36,1)',
        pseudoElement: '::view-transition-new(root)'
      });
    }).catch(function () { /* 动画被中断时忽略 */ });
  }

  /* ---------- 灯箱导航 ---------- */
  function lightboxNav() {
    var box = doc.getElementById('lightbox');
    var img = doc.getElementById('lightboxImg');
    if (!box || !img) return;
    var prev = doc.createElement('button');
    prev.className = 'lb-nav lb-prev'; prev.type = 'button'; prev.textContent = '‹';
    var next = doc.createElement('button');
    next.className = 'lb-nav lb-next'; next.type = 'button'; next.textContent = '›';
    var count = doc.createElement('span');
    count.className = 'lb-count';
    box.appendChild(prev); box.appendChild(next); box.appendChild(count);

    var list = [], idx = 0;
    box.addEventListener('click', function (e) {
      if (e.target === prev || e.target === next) {
        e.stopPropagation();
        show(e.target === next ? idx + 1 : idx - 1);
      }
    }, true);
    doc.addEventListener('keydown', function (e) {
      if (!box.classList.contains('show')) return;
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });

    window.BlogEffects.setLightboxSource = function (source) {
      currentLightboxImg = source;
      var page = source.closest ? source.closest('.page') : null;
      if (!page) page = doc.querySelector('.page.active') || doc;
      list = Array.prototype.slice.call(page.querySelectorAll('.photo img'));
      idx = Math.max(0, list.indexOf(source));
      count.textContent = list.length ? (idx + 1) + ' / ' + list.length : '';
    };
    function show(n) {
      if (!list.length) return;
      idx = (n + list.length) % list.length;
      img.src = list[idx].src;
      currentLightboxImg = list[idx];
      count.textContent = (idx + 1) + ' / ' + list.length;
    }
  }

  /* ---------- 宠物点击花瓣爆发 ---------- */
  function petalBurst() {
    var pet = doc.getElementById('pet');
    var box = doc.getElementById('petals');
    if (!pet || !box) return;
    pet.addEventListener('click', function () {
      var r = pet.getBoundingClientRect();
      for (var i = 0; i < 12; i++) {
        var p = doc.createElement('i');
        p.className = 'fx-burst';
        p.style.left = (r.left + r.width / 2) + 'px';
        p.style.top = (r.top + r.height / 2) + 'px';
        var a = Math.random() * Math.PI * 2;
        var d = 45 + Math.random() * 80;
        p.style.setProperty('--dx', (Math.cos(a) * d).toFixed(1) + 'px');
        p.style.setProperty('--dy', (Math.sin(a) * d - 30).toFixed(1) + 'px');
        p.style.animationDelay = (Math.random() * 0.14).toFixed(2) + 's';
        box.appendChild(p);
        (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 1500); })(p);
      }
    });
  }

  /* ---------- 对外入口 ---------- */
  window.BlogEffects = {
    init: function (cfg) {
      cfg = cfg || {};
      if (on(cfg.progressBar)) progressBar();
      if (on(cfg.scrollReveal)) scrollReveal(cfg.scrollReveal);
      if (on(cfg.heroEntrance)) heroEntrance();
      if (on(cfg.parallax)) parallax(cfg.parallax);
      if (on(cfg.numberCount)) numberCount();
      if (on(cfg.backToTop)) backToTop();
      if (on(cfg.cursor)) cursor(cfg.cursor);
      if (on(cfg.tilt)) tilt(cfg.tilt);
      if (on(cfg.typewriter)) typewriter(cfg.typewriter);
      if (on(cfg.lightboxNav)) lightboxNav();
      if (on(cfg.petalBurst)) petalBurst();
      if (on(cfg.linkUnderline)) doc.body.classList.add('fx-underline');
    },
    refresh: function () { refreshReveal(); refreshTilt(); },
    circleReveal: circleReveal,
    setLightboxSource: function () {}
  };
})();
