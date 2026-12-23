/* ============================================================
   呆猫八条 · 博客可拖拽宠物
   - 2D：手绘 SVG 八条（银渐层、大圆眼、粉耳朵、小短手），支持拖拽/甩飞/落地弹跳/摸头/打滚
   - 3D：Three.js 本地程序化建模，拖拽、弹跳、眨眼、视线跟随、表情切换
   - 数据由 content.interactions.pet 驱动
   ============================================================ */
(function () {
  'use strict';

  var doc = document;
  var win = window;
  var STORE = 'frudblog.bata.v1';
  var CFG = {};
  var mode = '2d';
  var inited = false;
  var reduced = false;

  /* ---------- 运行时状态 ---------- */
  var st = {
    x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0,
    pvx: 0, pvy: 0, tiltZ: 0, tiltY: 0, tiltX: 0, squash: 0, landAt: 0,
    dragging: false, candidate: false, downX: 0, downY: 0, downT: 0, grabX: 0, grabY: 0,
    settled: true, lastDownWasPet: false,
    pointer: { x: -9999, y: -9999, has: false },
    mood: 'neutral', moodUntil: 0,
    blink: 0, nextBlink: 0, nextSpeak: 0, nextTwitch: 0,
    pats: 0, lastInteract: Date.now(), asleep: false,
    jumping: 0, trickAt: 0, spin: 0,
    fx: []
  };

  var pet, rig, tilt, svg, bubbleEl, barEl, barModeBtn, bar3dBtn, fxLayer, tipEl;
  var three = null;
  var raycaster = null;
  var lastPaint3D = 0, lastPaint2D = 0;

  /* ---------- 工具 ---------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) {
    if (!arr || !arr.length) return '';
    if (arr.length === 1) return arr[0];
    var i = Math.floor(Math.random() * arr.length);
    if (i === pick.last) i = (i + 1) % arr.length;
    pick.last = i;
    return arr[i];
  }
  function reducedMotion() {
    return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function isMobile() { return win.innerWidth <= 860; }
  function petSize() { return (pet && pet.offsetWidth) || (isMobile() ? 124 : 156); }
  function readSave() {
    try { return JSON.parse(win.localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; }
  }
  function writeSave() {
    try {
      win.localStorage.setItem(STORE, JSON.stringify({ mode: mode, x: Math.round(st.x) }));
    } catch (e) { /* ignore */ }
  }

  /* 地面高度：宠物中心 y。右侧音乐坞上方可落，其它地方落到页面底部 */
  function groundFor(x) {
    var half = petSize() / 2;
    var floor = win.innerHeight - 12 - half;
    var dock = doc.querySelector('.dock');
    if (dock) {
      var r = dock.getBoundingClientRect();
      if (r.height > 0 && r.width > 0 && x + half * 0.55 > r.left && x - half * 0.55 < r.right) {
        var above = r.top - 8 - half;
        return Math.min(floor, above);
      }
    }
    return floor;
  }
  function clampX(x) {
    var half = petSize() / 2;
    return clamp(x, half + 8, win.innerWidth - half - 8);
  }

  /* ============================================================
     DOM 构建（2D SVG + 气泡 + 工具条 + 粒子层）
     ============================================================ */
  function headPath() {
    return 'M270 104 C392 104 512 154 520 254 C527 338 432 392 270 392 C108 392 13 338 20 254 C28 154 148 104 270 104 Z';
  }
  function facePath() {
    return 'M10 350 C58 356 100 350 130 338 C166 324 196 320 214 302 C232 284 252 276 270 276 C288 276 308 284 326 302 C344 320 374 324 410 338 C440 350 482 356 530 350 L530 448 L10 448 Z';
  }
  function earMarkup() {
    return '' +
      '<g class="bata-ear">' +
        '<path d="M34 254 C44 172 76 96 114 56 Q132 35 156 37 Q178 39 194 58 C224 88 252 122 284 144 Z" fill="url(#bataHoodG)" stroke="#151416" stroke-width="10" stroke-linejoin="round"/>' +
        '<path d="M98 164 C106 122 124 88 144 70 C158 58 176 60 188 74 C202 94 218 120 230 148 C194 170 138 176 98 164 Z" fill="#f9c9d2"/>' +
      '</g>';
  }
  function eyeMarkup(side) {
    var cx = side === 'l' ? 170 : 370;
    return '' +
      '<g transform="translate(' + cx + ' 252)">' +
        '<g class="bata-eye bata-eye-' + side + '">' +
          '<circle r="86" fill="#151416"/>' +
          '<circle r="77" fill="url(#bataRing)"/>' +
          '<g class="bata-pupil-grp">' +
            '<circle r="62" fill="#0b0b0d"/>' +
            '<ellipse cx="-21" cy="-25" rx="15" ry="12" fill="#fff" opacity=".9"/>' +
            '<circle cx="16" cy="18" r="6.5" fill="#fff" opacity=".55"/>' +
          '</g>' +
        '</g>' +
      '</g>';
  }
  function svgMarkup() {
    var H = headPath();
    var F = facePath();
    return '' +
      '<svg class="bata-svg" viewBox="0 0 540 540" data-mood="neutral" role="img" aria-label="呆猫八条">' +
        '<defs>' +
          '<radialGradient id="bataRing" cx="42%" cy="36%" r="74%">' +
            '<stop offset="0" stop-color="#f5f8c8"/><stop offset=".6" stop-color="#e7eca1"/><stop offset="1" stop-color="#d3db82"/>' +
          '</radialGradient>' +
          '<linearGradient id="bataHoodG" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0" stop-color="#e9e8ec"/><stop offset="1" stop-color="#dad9df"/>' +
          '</linearGradient>' +
          '<linearGradient id="bataBodyG" x1="0" y1="0" x2="1" y2="1">' +
            '<stop offset="0" stop-color="#ffffff"/><stop offset=".72" stop-color="#ffffff"/><stop offset="1" stop-color="#efeef1"/>' +
          '</linearGradient>' +
          '<clipPath id="bataHeadClip"><path d="' + H + '"/></clipPath>' +
        '</defs>' +

        /* 尾巴 */
        '<g class="bata-tail">' +
          '<path d="M386 452 C472 474 512 430 492 380 C483 357 455 352 443 372" fill="none" stroke="#151416" stroke-width="36" stroke-linecap="round"/>' +
          '<path d="M386 452 C472 474 512 430 492 380 C483 357 455 352 443 372" fill="none" stroke="#dedde2" stroke-width="20" stroke-linecap="round"/>' +
        '</g>' +

        /* 身体 + 小短手 */
        '<g class="bata-body">' +
          '<path d="M154 336 C124 400 130 470 184 506 C218 528 322 528 356 506 C410 470 416 400 386 336 Z" fill="url(#bataBodyG)" stroke="#151416" stroke-width="10" stroke-linejoin="round"/>' +
          '<path d="M236 428 Q270 444 304 428" fill="none" stroke="#ebe9ee" stroke-width="9" stroke-linecap="round"/>' +
          '<g class="bata-paws" fill="#fff" stroke="#151416" stroke-width="9" stroke-linejoin="round">' +
            '<path d="M226 534 C222 508 234 496 249 496 C263 496 269 509 269 534 Z"/>' +
            '<path d="M271 534 C267 503 280 492 292 494 C304 496 309 510 307 534 Z"/>' +
            '<path d="M309 534 C307 509 318 498 330 500 C342 502 347 516 343 534 Z"/>' +
          '</g>' +
        '</g>' +

        /* 头：耳朵在后、头骨、白色脸颊、眼睛、嘴 */
        '<g class="bata-head">' +
          earMarkup() +
          '<g transform="matrix(-1 0 0 1 540 0)">' + earMarkup() + '</g>' +
          '<path d="' + H + '" fill="url(#bataHoodG)"/>' +
          '<g clip-path="url(#bataHeadClip)">' +
            '<path d="' + F + '" fill="#fff"/>' +
            '<path d="M232 398 Q270 412 308 398" fill="none" stroke="#efedf1" stroke-width="8" stroke-linecap="round"/>' +
            '<ellipse class="bata-blush" cx="116" cy="356" rx="37" ry="19" fill="#f8a4b3"/>' +
            '<ellipse class="bata-blush" cx="424" cy="356" rx="37" ry="19" fill="#f8a4b3"/>' +
          '</g>' +
          '<path d="' + H + '" fill="none" stroke="#151416" stroke-width="10" stroke-linejoin="round"/>' +
          eyeMarkup('l') + eyeMarkup('r') +
          '<g class="bata-mouths">' +
            /* 呆萌默认小横线（带小勾） */
            '<path class="bata-mouth m-neutral" d="M246 350 Q262 353 276 350 Q285 349 287 356" fill="none" stroke="#151416" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path class="bata-mouth m-sleepy" d="M248 353 Q259 361 270 353 Q281 345 292 353" fill="none" stroke="#151416" stroke-width="9" stroke-linecap="round"/>' +
            '<g class="bata-mouth m-wink">' +
              '<path d="M244 350 Q270 368 296 350" fill="none" stroke="#151416" stroke-width="9" stroke-linecap="round"/>' +
            '</g>' +
            '<g class="bata-mouth m-happy">' +
              '<path d="M232 342 Q270 400 308 342 Q270 362 232 342 Z" fill="#2b1a1a" stroke="#151416" stroke-width="8" stroke-linejoin="round"/>' +
              '<ellipse cx="270" cy="371" rx="13" ry="8" fill="#f58fa2"/>' +
            '</g>' +
            '<g class="bata-mouth m-wow">' +
              '<ellipse cx="270" cy="358" rx="12" ry="15" fill="#2b1a1a" stroke="#151416" stroke-width="7"/>' +
            '</g>' +
            '<g class="bata-mouth m-tongue">' +
              '<path d="M257 352 L283 352 L281 376 Q270 387 259 376 Z" fill="#f58fa2" stroke="#151416" stroke-width="7" stroke-linejoin="round"/>' +
              '<path d="M246 350 Q262 353 276 350 Q285 349 287 356" fill="none" stroke="#151416" stroke-width="9" stroke-linecap="round"/>' +
            '</g>' +
            '<path class="bata-mouth m-annoyed" d="M240 362 Q270 341 300 362" fill="none" stroke="#151416" stroke-width="9" stroke-linecap="round"/>' +
          '</g>' +
        '</g>' +
      '</svg>';
  }

  function buildDom() {
    pet = doc.getElementById('pet');
    if (!pet) return false;
    pet.classList.add('bata');
    pet.innerHTML = svgMarkup();
    /* 外层：位置（JS transform）→ .bata-rig（待机/跳跃动画）→ .bata-tilt（拖拽倾斜）→ svg */
    svg = pet.querySelector('.bata-svg');
    tilt = doc.createElement('div'); tilt.className = 'bata-tilt';
    rig = doc.createElement('div'); rig.className = 'bata-rig';
    pet.removeChild(svg);
    rig.appendChild(svg);
    tilt.appendChild(rig);
    pet.appendChild(tilt);
    pet.setAttribute('role', 'button');
    pet.setAttribute('tabindex', '0');
    pet.setAttribute('aria-label', '呆猫八条：可拖拽、点一下摸摸头');
    pet.title = '';

    bubbleEl = doc.createElement('div');
    bubbleEl.className = 'bata-say';
    bubbleEl.setAttribute('role', 'status');
    bubbleEl.setAttribute('aria-live', 'polite');
    doc.body.appendChild(bubbleEl);

    fxLayer = doc.createElement('div');
    fxLayer.className = 'bata-fx-layer';
    fxLayer.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(fxLayer);

    barEl = doc.createElement('div');
    barEl.className = 'bata-bar';
    barEl.innerHTML =
      '<button type="button" data-pet-mode="2d" class="on" title="2D 手绘版八条">2D</button>' +
      '<button type="button" data-pet-mode="3d" title="3D 立体版八条">3D</button>' +
      '<span class="bata-sep"></span>' +
      '<button type="button" data-pet-act="trick" title="八条打个滚">↻ 打滚</button>' +
      '<button type="button" data-pet-act="say" title="让八条说句话">◍ 说话</button>';
    doc.body.appendChild(barEl);
    barModeBtn = barEl.querySelector('[data-pet-mode="2d"]');
    bar3dBtn = barEl.querySelector('[data-pet-mode="3d"]');

    tipEl = doc.createElement('div');
    tipEl.className = 'bata-tip';
    doc.body.appendChild(tipEl);

    barEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    barEl.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      var m = b.getAttribute('data-pet-mode');
      if (m) { setMode(m); return; }
      var act = b.getAttribute('data-pet-act');
      if (act === 'trick') doTrick();
      else if (act === 'say') { wake(); say(pick(phrases())); setMood(Math.random() < .5 ? 'happy' : 'tongue', 1600); }
    });
    barEl.addEventListener('mouseenter', function () { showBar(true); });
    barEl.addEventListener('mouseleave', function () { showBar(false); });
    return true;
  }

  /* ============================================================
     2D 位置 / 姿态 / 表情
     ============================================================ */
  var _lastTilt = { z: 0, y: 0, x: 0 };
  function apply2D() {
    if (!pet) return;
    var s = petSize();
    pet.style.transform = 'translate3d(' + (st.x - s / 2).toFixed(1) + 'px,' + (st.y - s / 2).toFixed(1) + 'px,0)';
    var sq = st.squash;
    var tz = st.tiltZ, ty = st.tiltY, tx = st.tiltX;
    if (tilt) tilt.style.transform =
      'rotateZ(' + tz.toFixed(2) + 'deg) rotateY(' + ty.toFixed(2) + 'deg) rotateX(' + tx.toFixed(2) + 'deg) scale(' +
      (1 + sq * 0.55).toFixed(3) + ',' + (1 - sq * 0.5).toFixed(3) + ')';
    /* 眼睛跟随指针 */
    if (svg) {
      var dx = 0, dy = 0;
      if (st.pointer.has && !st.dragging) {
        var s2 = petSize();
        dx = clamp((st.pointer.x - st.x) / (s2 * 1.5), -1, 1);
        dy = clamp((st.pointer.y - (st.y - s2 * 0.08)) / (s2 * 1.5), -1, 1);
      }
      var pupils = svg.querySelectorAll('.bata-pupil-grp');
      for (var i = 0; i < pupils.length; i++) {
        pupils[i].setAttribute('transform', 'translate(' + (dx * 6.5).toFixed(1) + ' ' + (dy * 5.5).toFixed(1) + ')');
      }
    }
  }
  function applyMood() {
    if (svg) {
      svg.setAttribute('data-mood', st.mood);
      svg.classList.toggle('is-wink', st.mood === 'wink');
    }
    if (three && three.applyMood3D) three.applyMood3D();
  }
  function setMood(m, ms) {
    st.mood = m;
    st.moodUntil = ms ? performance.now() + ms : 0;
    applyMood();
  }
  function neutralMood() {
    if (st.asleep) setMood('sleepy');
    else setMood('neutral');
  }
  function wake() {
    st.lastInteract = Date.now();
    if (st.asleep) { st.asleep = false; neutralMood(); }
  }

  /* ============================================================
     2D / 3D 模式切换
     ============================================================ */
  async function setMode(next, silent) {
    next = next === '3d' ? '3d' : '2d';
    if (next === mode && !silent) { updateBar(); return; }
    if (next === '3d') {
      try {
        await ensure3D();
      } catch (e) {
        if (win.console) console.warn('[BlogPet] 3D init failed:', e && (e.stack || e.message || e));
        mode = '2d';
        tip('3D 场景加载失败，已切回 2D 八条');
        updateBar();
        return;
      }
      mode = '3d';
      doc.body.classList.add('bata-3d');
      if (three) resize3D();
    } else {
      mode = '2d';
      doc.body.classList.remove('bata-3d', 'bata-hover');
    }
    st.tiltZ = st.tiltY = st.tiltX = 0;
    stdMoodReset();
    updateBar();
    writeSave();
  }
  function stdMoodReset() {
    if (st.asleep) setMood('sleepy'); else setMood('neutral');
  }
  function updateBar() {
    if (!barEl) return;
    barModeBtn.classList.toggle('on', mode === '2d');
    if (bar3dBtn) bar3dBtn.classList.toggle('on', mode === '3d');
  }

  /* ============================================================
     气泡 / 粒子 / 提示
     ============================================================ */
  var sayTimer = null;
  function say(text) {
    if (!bubbleEl || !text) return;
    bubbleEl.textContent = text;
    layoutBubble();
    bubbleEl.classList.add('show');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { bubbleEl.classList.remove('show'); }, 2900);
  }
  /* 宠物可见轮廓的顶部（3D 模型比 2D 盒子略高，需要额外上移） */
  function petVisualTop() {
    var s = petSize();
    var extra = 0;
    if (mode === '3d' && three) {
      extra = Math.max(0, 2.30 * three.ppu - s + 8);
    }
    return st.y - s / 2 - extra;
  }
  function layoutBubble() {
    if (!bubbleEl) return;
    var s = petSize();
    var bw = bubbleEl.offsetWidth || 140;
    var cx = clamp(st.x, bw / 2 + 10, win.innerWidth - bw / 2 - 10);
    var vtop = petVisualTop();
    var barUp = !!(barEl && barEl.classList.contains('show'));
    var upOffset = barUp ? 52 : 12;
    var top = vtop - upOffset;
    var below = top < 74;
    bubbleEl.classList.toggle('is-above', !below);
    bubbleEl.classList.toggle('below', below);
    bubbleEl.style.left = cx.toFixed(1) + 'px';
    bubbleEl.style.top = (below ? st.y + s / 2 + 14 : vtop + (barUp ? -44 : -4)).toFixed(1) + 'px';
  }
  function layoutBar() {
    if (!barEl) return;
    var w = barEl.offsetWidth || 168;
    var x = clamp(st.x - w / 2, 8, win.innerWidth - w - 8);
    var y = clamp(petVisualTop() - 40, 8, win.innerHeight - 44);
    barEl.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
  }
  var barShowTimer = null;
  function showBar(show) {
    if (!barEl) return;
    clearTimeout(barShowTimer);
    if (show) { layoutBar(); barEl.classList.add('show'); layoutBubble(); }
    else barShowTimer = setTimeout(function () { if (!barEl.matches(':hover')) barEl.classList.remove('show'); }, 260);
  }
  function spawnFx(emojis, n, ox, oy) {
    if (!fxLayer || reducedMotion()) return;
    var s = petSize();
    for (var i = 0; i < n; i++) {
      var el = doc.createElement('span');
      el.className = 'bata-fx';
      el.textContent = emojis[(i + Math.floor(Math.random() * 2)) % emojis.length];
      el.style.left = (st.x + (ox || 0) + rand(-s * 0.28, s * 0.28)) + 'px';
      el.style.top = (st.y + (oy || -s * 0.12) + rand(-8, 10)) + 'px';
      el.style.fontSize = rand(13, 22).toFixed(0) + 'px';
      el.style.setProperty('--dx', rand(-70, 70).toFixed(1) + 'px');
      el.style.setProperty('--dy', rand(-120, -52).toFixed(1) + 'px');
      el.style.setProperty('--rot', rand(-40, 40).toFixed(0) + 'deg');
      el.style.animationDelay = (i * 0.04).toFixed(2) + 's';
      fxLayer.appendChild(el);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 1250); })(el);
    }
  }
  var tipTimer = null;
  function tip(text) {
    if (!tipEl) return;
    tipEl.textContent = text;
    tipEl.classList.add('show');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { tipEl.classList.remove('show'); }, 2400);
  }

  /* ============================================================
     语料
     ============================================================ */
  function phrases() {
    return CFG.phrases && CFG.phrases.length ? CFG.phrases : [
      '八条正呆呆地看着你 👀', '别问，问就是不想上班。', '没事哒，八条不内耗～',
      '贴贴！今天也要开心呀', '喵？你刚刚是不是在摸鱼', '翻个白眼，烦恼退散 🙄',
      '你开心就行，别管别人怎么看', '八条饿了，有小鱼干吗？', 'Never say never ✨'
    ];
  }
  function patPhrases() {
    return CFG.patPhrases && CFG.patPhrases.length ? CFG.patPhrases : [
      '嘿嘿，再来一下～', '摸摸头，八条很满意', '贴贴！', '喵呜～舒服', '八条给你加好运 ✨', '别停呀，继续摸'
    ];
  }
  function dragPhrases() {
    return CFG.dragPhrases && CFG.dragPhrases.length ? CFG.dragPhrases : [
      '哇——飞起来了！', '放我下来喵！', '八条恐高……', '起飞！', '轻点放呀～'
    ];
  }

  /* ============================================================
     动作
     ============================================================ */
  function pat() {
    wake();
    st.pats++;
    if (Math.random() < 0.3) { st.pats = 0; }
    setMood(Math.random() < .72 ? 'happy' : 'wink', 1700);
    if (!reducedMotion()) {
      pet.classList.remove('is-jump', 'is-pet');
      void pet.offsetWidth;
      pet.classList.add('is-jump');
      setTimeout(function () { pet.classList.remove('is-jump'); }, 560);
    }
    spawnFx(['💗', '✨', '🐾'], 5);
    say(pick(patPhrases()));
    if (window.BlogEffects && window.BlogEffects.petalBurst && mode === '2d') { /* 由 effects.js 自带 click 监听触发 */ }
    try { win.dispatchEvent(new CustomEvent('blogpet:pat')); } catch (e) { /* ignore */ }
  }
  function doTrick() {
    wake();
    if (Date.now() - st.trickAt < 1100) return;
    st.trickAt = Date.now();
    setMood('happy', 1700);
    spawnFx(['💫', '✨', '💗'], 8);
    say('八条给你表演一个打滚！');
    if (mode === '2d') {
      pet.classList.remove('is-trick');
      void pet.offsetWidth;
      pet.classList.add('is-trick');
      setTimeout(function () { pet.classList.remove('is-trick'); }, 940);
    } else {
      st.spin = 1;
    }
  }
  function blinkOnce() {
    if (st.mood === 'wink') return;
    if (svg) svg.classList.add('is-blink');
    if (three) st.blink = 1;
    setTimeout(function () { if (svg) svg.classList.remove('is-blink'); }, 115);
  }
  function landSquash(impact) {
    st.landAt = performance.now();
    st.squash = clamp(impact / 5200, 0.045, 0.16);
  }

  /* ============================================================
     指针交互（拖拽 + 点击 + 惯性）
     ============================================================ */
  function onDown(e) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    wake();
    st.candidate = true;
    st.dragging = false;
    st.downX = e.clientX; st.downY = e.clientY; st.downT = performance.now();
    st.grabX = st.x - e.clientX; st.grabY = st.y - e.clientY;
    st.pvx = st.pvy = 0;
    st.lastPointerT = performance.now();
    st.lastPointerX = e.clientX; st.lastPointerY = e.clientY;
    win.addEventListener('pointermove', onMove, { passive: false });
    win.addEventListener('pointerup', onUp);
    win.addEventListener('pointercancel', onUp);
  }
  function onMove(e) {
    st.pointer.x = e.clientX; st.pointer.y = e.clientY; st.pointer.has = true;
    if (!st.candidate) return;
    var dx = e.clientX - st.downX, dy = e.clientY - st.downY;
    if (!st.dragging && Math.sqrt(dx * dx + dy * dy) > 5) {
      st.dragging = true;
      st.settled = false;
      pet.classList.add('is-dragging');
      doc.body.classList.add('bata-dragging');
      if (Math.random() < .55) say(pick(dragPhrases()));
      if (e.cancelable) e.preventDefault();
    }
    if (st.dragging) {
      var now = performance.now();
      var dt = Math.max(8, now - (st.lastPointerT || now)) / 1000;
      var nvx = (e.clientX - st.lastPointerX) / dt;
      var nvy = (e.clientY - st.lastPointerY) / dt;
      st.pvx = st.pvx * 0.62 + nvx * 0.38;
      st.pvy = st.pvy * 0.62 + nvy * 0.38;
      st.lastPointerT = now; st.lastPointerX = e.clientX; st.lastPointerY = e.clientY;
      st.tx = clamp(e.clientX + st.grabX, petSize() / 2 + 4, win.innerWidth - petSize() / 2 - 4);
      st.ty = clamp(e.clientY + st.grabY, petSize() / 2 + 4, win.innerHeight - petSize() / 2 - 4);
      if (e.cancelable) e.preventDefault();
    }
  }
  function onUp(e) {
    win.removeEventListener('pointermove', onMove);
    win.removeEventListener('pointerup', onUp);
    win.removeEventListener('pointercancel', onUp);
    if (!st.candidate) return;
    st.candidate = false;
    if (!st.dragging) {
      pet.classList.remove('is-dragging');
      pat();
      return;
    }
    st.dragging = false;
    pet.classList.remove('is-dragging');
    doc.body.classList.remove('bata-dragging');
    st.vx = clamp(st.pvx * 0.85, -2400, 2400);
    st.vy = clamp(st.pvy * 0.85, -2200, 2200);
    st.settled = false;
    setMood(st.mood === 'neutral' ? 'wow' : st.mood, 900);
    suppressClick();
  }
  var suppressUntil = 0;
  function suppressClick() { suppressUntil = Date.now() + 260; }
  function installGuards() {
    win.addEventListener('click', function (e) {
      if (Date.now() < suppressUntil) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }

  /* 3D：在任意位置按下，如果射线命中八条则接管拖拽 */
  function onWindowDown3D(e) {
    if (mode !== '3d' || !three) return;
    if (e.target && e.target.closest && e.target.closest('.bata-bar, .bata-say, a, button, input, textarea, select')) return;
    if (hitTest3D(e.clientX, e.clientY)) {
      suppressClick();
      if (e.cancelable) e.preventDefault();
      onDown(e);
    }
  }
  function onWindowMoveHover(e) {
    st.pointer.x = e.clientX; st.pointer.y = e.clientY; st.pointer.has = true;
    if (mode !== '3d' || !three || st.dragging) return;
    var hit = hitTest3D(e.clientX, e.clientY);
    doc.body.classList.toggle('bata-hover', hit);
    if (hit) showBar(true); else if (!barEl.matches(':hover')) showBar(false);
  }

  /* 2D 上绑定 */
  function bind2D() {
    pet.addEventListener('pointerdown', function (e) {
      if (st.downLock) return;
      onDown(e);
      if (e.cancelable) e.preventDefault();
    });
    pet.addEventListener('pointerenter', function () {
      if (mode === '2d') showBar(true);
    });
    pet.addEventListener('pointerleave', function () {
      if (mode === '2d') showBar(false);
    });
    pet.addEventListener('dblclick', function (e) { e.preventDefault(); doTrick(); });
    pet.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pat(); }
      if (e.key === '3') setMode('3d');
      if (e.key === '2') setMode('2d');
    });
    win.addEventListener('pointermove', function (e) {
      st.pointer.x = e.clientX; st.pointer.y = e.clientY; st.pointer.has = true;
    }, { passive: true });
    pet.addEventListener('pointerleave', function () {
      st.pointer.has = false;
    });
  }

  /* ============================================================
     主循环
     ============================================================ */
  var lastT = 0;
  function frame(now) {
    var dt = lastT ? Math.min(0.034, (now - lastT) / 1000) : 0.016;
    lastT = now;
    var t = now / 1000;

    /* 开场动画播放时完全跳过宠物更新与渲染，把 GPU 留给 1080p 视频 */
    if (doc.body.classList.contains('intro-lock')) {
      lastT = 0;
      win.requestAnimationFrame(frame);
      return;
    }

    if (!st.candidate && !st.dragging) {
      /* 物理：重力、惯性、落地弹跳、边界反弹 */
      if (!st.settled) {
        var half = petSize() / 2;
        st.vy += 2350 * dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        if (st.x < half + 6) { st.x = half + 6; st.vx = Math.abs(st.vx) * 0.5; }
        if (st.x > win.innerWidth - half - 6) { st.x = win.innerWidth - half - 6; st.vx = -Math.abs(st.vx) * 0.5; }
        var g = groundFor(st.x);
        if (st.y >= g) {
          st.y = g;
          if (st.vy > 300) {
            var impact = st.vy;
            st.vy = -impact * 0.42;
            st.vx *= 0.76;
            landSquash(impact);
          } else {
            st.vy = 0;
            st.vx *= Math.pow(0.0025, dt);
            if (Math.abs(st.vx) < 14) {
              st.vx = 0; st.settled = true;
              writeSave();
              if (st.mood === 'wow') setMood('neutral');
            }
          }
        }
      } else {
        st.y = groundFor(st.x);
      }
    } else if (st.dragging) {
      st.x += (st.tx - st.x) * Math.min(1, dt * 20);
      st.y += (st.ty - st.y) * Math.min(1, dt * 20);
    }

    /* 拖拽倾斜（速度驱动，带弹簧回正） */
    var vx = st.dragging ? st.pvx : st.vx;
    var vy = st.dragging ? st.pvy : st.vy;
    var rz = st.dragging ? clamp(-vx * 0.016, -17, 17) : 0;
    var ry = clamp(vx * 0.017, -20, 20);
    var rx = st.dragging ? clamp(vy * 0.012, -13, 13) : clamp(-vy * 0.006, -12, 12);
    var k = Math.min(1, dt * 12);
    st.tiltZ += (rz - st.tiltZ) * k;
    st.tiltY += (ry - st.tiltY) * k;
    st.tiltX += (rx - st.tiltX) * k;

    /* 落地压扁回弹 */
    if (st.squash > 0) {
      st.squash *= Math.pow(0.0008, dt);
      if (st.squash < 0.002) st.squash = 0;
    }

    /* 空闲行为 */
    if (now > st.nextBlink) {
      st.nextBlink = now + rand(2200, 5600);
      if (!st.dragging && st.mood !== 'sleepy') blinkOnce();
    }
    if (st.moodUntil && now > st.moodUntil) {
      st.moodUntil = 0;
      neutralMood();
    }
    if (!st.asleep && Date.now() - st.lastInteract > 95000 && !st.dragging) {
      st.asleep = true;
      setMood('sleepy');
    }
    if (now > st.nextSpeak && !st.asleep && !st.dragging && CFG.autoSpeak !== false) {
      st.nextSpeak = now + rand(26000, 46000);
      if (!bubbleEl.classList.contains('show')) say(pick(phrases()));
    }
    if (st.asleep && now > st.nextSpeak) {
      st.nextSpeak = now + rand(16000, 24000);
      say('Zzz… 八条打盹中');
    }

    var fast = st.dragging || st.candidate || st.spin > 0;

    /* 2D 应用变换：静止时 30fps 写 DOM，拖拽/抛起时满帧；CSS 呼吸与摇尾动画不受影响 */
    if (mode === '2d' && (fast || !lastPaint2D || now - lastPaint2D >= 30)) {
      apply2D();
      lastPaint2D = now;
    }

    /* 气泡 / 工具条跟随 */
    if (bubbleEl && bubbleEl.classList.contains('show')) layoutBubble();
    if (barEl && barEl.classList.contains('show')) layoutBar();

    /* 3D 渲染：画布仅覆盖宠物周边小块区域，静止约 30fps，拖拽/旋转时满帧；分辨率不变 */
    if (mode === '3d' && three && (fast || !lastPaint3D || now - lastPaint3D >= 30)) {
      render3D(dt, t, vx, vy);
      lastPaint3D = now;
    }
    win.requestAnimationFrame(frame);
  }

  /* ============================================================
     3D：Three.js 程序化八条
     ============================================================ */
  async function ensure3D() {
    if (three) return three;
    var THREE;
    try {
      THREE = await import(new URL('assets/vendor/three.module.min.js', doc.baseURI).href);
    } catch (e) {
      throw new Error('three load failed');
    }
    var canvas = doc.createElement('canvas');
    canvas.className = 'bata-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(canvas);
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
      doc.body.removeChild(canvas);
      throw new Error('webgl unavailable');
    }
    renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

    /* 柔和的三点布光（暖主光 + 冷补光 + 轮廓光） */
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfc4, 1.15));
    var keyL = new THREE.DirectionalLight(0xfff4e6, 2.3); keyL.position.set(2.8, 4.0, 7.5); scene.add(keyL);
    var fillL = new THREE.DirectionalLight(0xdfe8ff, 0.85); fillL.position.set(-5.0, 1.0, 4.0); scene.add(fillL);
    var rimL = new THREE.DirectionalLight(0xffffff, 1.3); rimL.position.set(-1.5, 3.0, -6.0); scene.add(rimL);

    /* 材质 */
    var matWhite = new THREE.MeshPhysicalMaterial({ color: 0xfbfaf7, roughness: 0.62, clearcoat: 0.26, clearcoatRoughness: 0.6, sheen: 0.45, sheenColor: 0xffffff, sheenRoughness: 0.55 });
    var matGray = new THREE.MeshPhysicalMaterial({ color: 0xd2d1db, roughness: 0.78, clearcoat: 0.1, clearcoatRoughness: 0.7 });
    var matPink = new THREE.MeshPhysicalMaterial({ color: 0xf7b2c2, roughness: 0.66, clearcoat: 0.08 });
    var matInk = new THREE.MeshPhysicalMaterial({ color: 0x141318, roughness: 0.32, clearcoat: 0.78, clearcoatRoughness: 0.2 });
    var matBlack = new THREE.MeshPhysicalMaterial({ color: 0x070709, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    var matRing = new THREE.MeshPhysicalMaterial({ color: 0xe8ee9d, emissive: 0x555c1e, emissiveIntensity: 0.18, roughness: 0.46, clearcoat: 0.32 });
    var matGlint = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var matBlush = new THREE.MeshBasicMaterial({ color: 0xf7a5b6, transparent: true, opacity: 0.42, depthWrite: false });
    var matTongue = new THREE.MeshPhysicalMaterial({ color: 0xf07f96, roughness: 0.52 });

    function mesh(geo, mat, x, y, z) {
      var m = new THREE.Mesh(geo, mat);
      if (x !== undefined) m.position.set(x || 0, y || 0, z || 0);
      return m;
    }
    function ell(r, mat, sx, sy, sz, seg) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(r, seg || 36, (seg || 36) - 10), mat);
      m.scale.set(sx, sy, sz);
      return m;
    }

    var root = new THREE.Group();
    root.scale.setScalar(0.86);
    scene.add(root);

    /* 身体：梨形（上窄下宽，短圆身子） */
    var bodyGeo = new THREE.SphereGeometry(1, 56, 40);
    (function taper(g) {
      var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var y = p.getY(i);
        var wide = 1 - 0.17 * Math.max(0, y) + 0.09 * Math.max(0, -y);
        p.setX(i, p.getX(i) * wide);
        p.setZ(i, p.getZ(i) * wide);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    })(bodyGeo);
    var body = new THREE.Mesh(bodyGeo, matWhite);
    body.scale.set(0.82, 0.73, 0.80);
    body.position.set(0, -0.895, 0);
    root.add(body);

    /* 头：宽扁大圆头（宽 3.24 × 高 1.92），占据全身一半以上 */
    var head = new THREE.Group();
    head.position.set(0, 0.235, 0);
    root.add(head);
    var skull = ell(1, matWhite, 1.62, 0.96, 1.14, 64);
    head.add(skull);

    /* 灰色头罩：用球面参数化裁出弧形边界——正脸中央高、两颊与后脑低
       （观察多张参考图：灰色覆盖头顶与耳，白色脸从两眼下方呈拱形展开） */
    function makeHoodGeometry(cols, rows) {
      var geo = new THREE.BufferGeometry();
      var pos = [], uv = [], idx = [];
      function edgeY(phi) {
        var c = Math.cos(phi);                       // φ=0 为正前方 +Z
        var k = clamp((c - 0.10) / 0.90, 0, 1);
        var s = k * k * (3 - 2 * k);
        return -0.41 + (0.06 + 0.41) * s;            // 正前 0.06，两侧/后脑 -0.41
      }
      for (var j = 0; j <= rows; j++) {
        for (var i = 0; i <= cols; i++) {
          var phi = (i / cols) * Math.PI * 2;
          var thetaMax = Math.acos(clamp(edgeY(phi), -1, 1));
          var theta = (j / rows) * thetaMax;
          var st = Math.sin(theta), ct = Math.cos(theta);
          pos.push(st * Math.sin(phi), ct, st * Math.cos(phi));
          uv.push(i / cols, 1 - j / rows);
        }
      }
      for (var jj = 0; jj < rows; jj++) {
        for (var ii = 0; ii < cols; ii++) {
          var a = jj * (cols + 1) + ii, b = a + 1, c = a + cols + 1, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      return geo;
    }
    var hood = new THREE.Mesh(makeHoodGeometry(72, 20), matGray);
    hood.scale.set(1.638, 0.984, 1.158);
    head.add(hood);

    /* 耳朵：宽底圆尖三角，灰外粉内（比旧版更矮、更宽、粉内耳更大） */
    var earShape = new THREE.Shape();
    earShape.moveTo(-0.47, 0);
    earShape.quadraticCurveTo(-0.45, 0.34, -0.13, 0.64);
    earShape.quadraticCurveTo(0.02, 0.74, 0.16, 0.64);
    earShape.quadraticCurveTo(0.42, 0.38, 0.45, 0);
    earShape.closePath();
    var earGeo = new THREE.ExtrudeGeometry(earShape, { depth: 0.20, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.14, bevelSegments: 5, curveSegments: 24 });
    earGeo.translate(0, -0.06, -0.10);
    var innerGeo = new THREE.ExtrudeGeometry(earShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 20 });
    innerGeo.translate(0, -0.06, 0);
    /* 耳朵从根部到耳尖逐渐变薄（楔形），侧面不再是平板 */
    function taperEar(g) {
      var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var t = clamp((p.getY(i) + 0.06) / 0.98, 0, 1);
        p.setZ(i, p.getZ(i) * (1 - 0.5 * t));
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    }
    taperEar(earGeo);
    taperEar(innerGeo);
    var ears = [];
    [-1, 1].forEach(function (side) {
      var g = new THREE.Group();
      g.add(mesh(earGeo, matGray));
      var inner = mesh(innerGeo, matPink);
      inner.scale.set(0.68, 0.68, 0.55);
      inner.position.set(0, 0.005, 0.152);
      g.add(inner);
      g.position.set(0.69 * side, 0.65, 0.0);
      g.rotation.z = -0.24 * side;
      g.rotation.x = -0.06;
      head.add(g);
      ears.push(g);
    });

    /* 眼睛：外黑边 r0.575 + 黄绿环 r0.512 + 超大黑瞳 r0.412 + 双高光
       （参考多图：双眼几乎占满脸宽，两瞳间距很小；黄绿环只在瞳周四边露出窄边） */
    var eyes = [];
    var pupils = [];
    function makeEye(side) {
      var g = new THREE.Group();
      var rim = ell(0.575, matInk, 1, 1, 0.19, 48);
      g.add(rim);
      var ring = ell(0.512, matRing, 1, 1, 0.19, 48);
      ring.position.z = 0.024;
      g.add(ring);
      var gaze = new THREE.Group();
      var pupil = ell(0.412, matBlack, 1, 1, 0.20, 48);
      pupil.position.z = 0.052;
      gaze.add(pupil);
      var gl1 = mesh(new THREE.SphereGeometry(0.086, 20, 14), matGlint, -0.112, 0.122, 0.118);
      gl1.scale.set(1, 1, 0.35);
      var gl2 = mesh(new THREE.SphereGeometry(0.038, 16, 12), matGlint, 0.10, -0.098, 0.121);
      gl2.scale.set(1, 1, 0.35);
      gaze.add(gl1, gl2);
      g.add(gaze);
      g.position.set(0.655 * side, 0.02, 0.972);
      g.rotation.y = 0.20 * side;
      head.add(g);
      eyes.push(g);
      pupils.push(gaze);
    }
    makeEye(-1); makeEye(1);

    /* 腮红（只在开心/吐舌/眨眼时出现） */
    var blushes = [];
    [-1, 1].forEach(function (side) {
      var b = ell(0.20, matBlush, 1.0, 0.46, 0.16, 20);
      b.position.set(1.06 * side, -0.46, 0.70);
      b.rotation.y = 0.72 * side;
      b.rotation.z = -0.12 * side;
      head.add(b);
      blushes.push(b);
    });

    /* 嘴：多套表情，位置下移到两眼下方的白色口鼻区 */
    var mouth = new THREE.Group();
    mouth.position.set(0, -0.675, 0.815);
    head.add(mouth);
    function lineMesh(len, r) {
      var m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), matInk);
      m.rotation.z = Math.PI / 2;
      return m;
    }
    var mNeutral = lineMesh(0.22, 0.033);
    var mNeutralHook = ell(0.04, matInk, 0.55, 1.25, 0.8, 12);
    mNeutralHook.position.set(0.145, -0.028, 0);
    var gNeutral = new THREE.Group(); gNeutral.add(mNeutral, mNeutralHook);

    var mHappyArc = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.032, 12, 36, Math.PI), matInk);
    mHappyArc.rotation.z = Math.PI;
    mHappyArc.position.y = -0.05;
    var mHappyTongue = ell(0.095, matTongue, 1.0, 0.62, 0.55, 18);
    mHappyTongue.position.set(0, -0.118, 0.012);
    var gHappy = new THREE.Group(); gHappy.add(mHappyArc, mHappyTongue);

    var mWow = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.032, 12, 30), matInk);
    var mWowInner = ell(0.068, matTongue, 1, 1, 0.4, 16);
    mWowInner.position.z = 0.006;
    var gWow = new THREE.Group(); gWow.add(mWow, mWowInner);

    var mTongue = ell(0.088, matTongue, 0.8, 1.25, 0.55, 18);
    mTongue.position.set(0, -0.10, 0.012);
    var gTongue = new THREE.Group(); gTongue.add(lineMesh(0.20, 0.030), mTongue);

    var mFrown = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.030, 12, 32, Math.PI), matInk);
    mFrown.position.y = 0.06;
    var gAnnoyed = new THREE.Group(); gAnnoyed.add(mFrown);

    var mWink = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.030, 12, 32, Math.PI), matInk);
    mWink.rotation.z = Math.PI;
    mWink.position.y = -0.04;
    var gWink = new THREE.Group(); gWink.add(mWink);

    var mSleepy = lineMesh(0.15, 0.028);
    var mSleepy2 = lineMesh(0.09, 0.025);
    mSleepy2.position.set(0.145, -0.036, 0);
    mSleepy2.rotation.z = Math.PI / 3;
    var gSleepy = new THREE.Group(); gSleepy.add(mSleepy, mSleepy2);

    var mouthSets = { neutral: gNeutral, happy: gHappy, wow: gWow, tongue: gTongue, annoyed: gAnnoyed, wink: gWink, sleepy: gSleepy };
    Object.keys(mouthSets).forEach(function (k) { mouth.add(mouthSets[k]); });

    function applyMood3D() {
      var m = st.mood;
      Object.keys(mouthSets).forEach(function (k) { mouthSets[k].visible = (k === m); });
      var showBlush = (m === 'happy' || m === 'tongue' || m === 'wink');
      blushes.forEach(function (b) { b.visible = showBlush; });
    }

    /* 小短手（身体两侧的圆钝小手） */
    [-1, 1].forEach(function (side) {
      var arm = ell(0.19, matWhite, 0.86, 1.28, 0.95, 24);
      arm.position.set(0.81 * side, -1.0, 0.16);
      arm.rotation.z = -0.42 * side;
      root.add(arm);
    });

    /* 脚趾：底部正前方三颗小豆丁（与 2D 手绘版一致） */
    [-0.22, 0, 0.22].forEach(function (x) {
      var toe = ell(0.145, matWhite, 1, 0.92, 1.18, 24);
      toe.position.set(x, -1.475 - Math.abs(x) * 0.05, 0.40 - Math.abs(x) * 0.06);
      root.add(toe);
    });

    /* 尾巴：从身后右侧绕出并向上翘，正面可看到灰色尾尖 */
    var tailGroup = new THREE.Group();
    tailGroup.position.set(0.24, -1.30, -0.66);
    root.add(tailGroup);
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.44, -0.02, 0.08),
      new THREE.Vector3(0.78, 0.12, 0.14),
      new THREE.Vector3(0.96, 0.40, 0.18),
      new THREE.Vector3(0.90, 0.62, 0.20)
    ]);
    var tail = mesh(new THREE.TubeGeometry(curve, 40, 0.115, 18, false), matGray);
    tailGroup.add(tail);
    var tailTip = mesh(new THREE.SphereGeometry(0.118, 22, 16), matGray);
    tailTip.position.copy(curve.getPoint(1));
    tailGroup.add(tailTip);
    var tailRootCap = mesh(new THREE.SphereGeometry(0.118, 18, 14), matGray);
    tailRootCap.position.copy(curve.getPoint(0));
    tailGroup.add(tailRootCap);

    /* 透明射线拾取球（扩大点击区域） */
    var hitBall = new THREE.Mesh(new THREE.SphereGeometry(1.72, 14, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hitBall.position.set(0, 0.0, 0);
    hitBall.scale.set(1.02, 1.04, 1.0);
    root.add(hitBall);

    /* 地面阴影 */
    var shadowMat = new THREE.MeshBasicMaterial({ color: 0x2a2118, transparent: true, opacity: 0.2, depthWrite: false });
    var shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 44), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);

    three = {
      THREE: THREE, renderer: renderer, scene: scene, camera: camera, canvas: canvas,
      root: root, head: head, eyes: eyes, pupils: pupils, ears: ears, tailGroup: tailGroup,
      shadow: shadow, mouthSets: mouthSets, applyMood3D: applyMood3D, earBase: 0.24,
      ppu: 52, floorLocalY: -1.62, eyeBlink: 1, gazeX: 0, gazeY: 0, spinStarted: 0
    };
    applyMood3D();
    resize3D();
    return three;
  }

  function resize3D() {
    if (!three) return;
    var T = three;
    var fullW = Math.max(1, win.innerWidth), fullH = Math.max(1, win.innerHeight);
    var size = petSize();
    /* 只给宠物周围留一块方形画布（约 3.15 倍宠物宽），代替整屏 WebGL 缓冲 */
    var tw = Math.min(fullW, Math.max(320, Math.round(size * 3.15)));
    var th = Math.min(fullH, tw);
    T.renderer.setPixelRatio(Math.min(win.devicePixelRatio || 1, 2));
    T.renderer.setSize(tw, th, false);
    T.canvas.style.width = tw + 'px';
    T.canvas.style.height = th + 'px';
    T.tile = { x: -1, y: -1, w: tw, h: th };
    /* 宠物模型总高约 3.3 世界单位，按页面宠物像素高度换算 */
    T.ppu = (size * 1.5) / 3.3;
    var viewH = fullH / T.ppu;
    T.camera.aspect = fullW / fullH;
    T.camera.position.z = viewH / (2 * Math.tan(T.THREE.MathUtils.degToRad(15)));
    T.camera.updateProjectionMatrix();
    position3DTile(true);
  }

  /* 相机 view offset：小画布显示整屏投影里宠物所在的子区域，比例与整屏渲染完全一致 */
  function position3DTile(force) {
    if (!three || !three.tile) return;
    var T = three;
    var size = petSize();
    var cx = st.x;
    var anchorY = st.y + size / 2 - 8;
    var cy = anchorY - size * 0.62;
    var maxX = Math.max(0, win.innerWidth - T.tile.w);
    var maxY = Math.max(0, win.innerHeight - T.tile.h);
    var left = Math.round(clamp(cx - T.tile.w / 2, 0, maxX));
    var top = Math.round(clamp(cy - T.tile.h / 2, 0, maxY));
    if (!force && left === T.tile.x && top === T.tile.y) return;
    T.tile.x = left; T.tile.y = top;
    T.canvas.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';
    T.camera.setViewOffset(win.innerWidth, win.innerHeight, left, top, T.tile.w, T.tile.h);
  }
  function toWorldPx(px, py) {
    var T = three;
    return {
      x: (px - win.innerWidth / 2) / T.ppu,
      y: (win.innerHeight / 2 - py) / T.ppu
    };
  }
  function hitTest3D(px, py) {
    if (!three) return false;
    var T = three;
    if (!raycaster) raycaster = new T.THREE.Raycaster();
    var tl = T.tile || { x: 0, y: 0, w: win.innerWidth, h: win.innerHeight };
    var ndc = new T.THREE.Vector2(((px - tl.x) / tl.w) * 2 - 1, -((py - tl.y) / tl.h) * 2 + 1);
    raycaster.setFromCamera(ndc, T.camera);
    var hits = raycaster.intersectObject(T.root, true);
    return hits.length > 0;
  }
  function render3D(dt, t, vx, vy) {
    var T = three;
    position3DTile(false);
    var half = petSize() / 2;
    var feetLocal = 1.62 * 0.86;
    var w = toWorldPx(st.x, st.y);
    /* 让 3D 八条的双脚落在 2D 盒子的底边（与地面/音乐坞高度一致），模型向上生长 */
    var anchorPxY = st.y + half - 8;
    T.root.position.set(w.x, (win.innerHeight / 2 - anchorPxY) / T.ppu + feetLocal, 0);

    /* 朝向 / 倾斜：拖拽速度 + 视线 */
    var gx = 0, gy = 0;
    if (st.pointer.has && !st.dragging) {
      gx = clamp((st.pointer.x - st.x) / (win.innerWidth * 0.32), -1, 1);
      gy = clamp((st.pointer.y - st.y) / (win.innerHeight * 0.32), -1, 1);
    }
    var sway = Math.sin(t * 1.15) * 0.045;
    T.root.rotation.z = (st.tiltZ * Math.PI / 180) + Math.sin(t * 0.9) * 0.012;
    T.root.rotation.x = (st.tiltX * Math.PI / 180) * 0.6;
    T.root.rotation.y = (st.tiltY * Math.PI / 180) * 0.55 + gx * 0.16 + sway * 0.5;

    /* 呼吸 / 落地压扁 / 打滚 */
    var breathe = (st.dragging || reducedMotion()) ? 0 : Math.sin(t * 2.1) * 0.011;
    var sy = 1 - st.squash * 0.85 + breathe;
    var sx = 1 + st.squash * 0.55 - breathe * 0.5;
    T.root.scale.set(0.86 * sx, 0.86 * sy, 0.86 * sx);
    if (st.dragging && !reducedMotion()) {
      T.root.position.y += Math.sin(t * 9) * 0.01;
    }
    if (st.spin > 0) {
      if (!T.spinStarted) { T.spinStarted = t; T.spinBase = 0; }
      var dur = 0.92;
      var p = (t - T.spinStarted) / dur;
      if (p >= 1) { st.spin = 0; T.spinStarted = 0; T.root.rotation.y = 0; }
      else {
        var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        T.root.rotation.y += e * Math.PI * 2;
        T.root.position.y += Math.sin(p * Math.PI) * 0.32;
      }
    }

    /* 眼睛：视线跟随 + 眨眼 */
    var tx = gx * 0.052, ty = -gy * 0.042;
    T.gazeX += (tx - T.gazeX) * Math.min(1, dt * 9);
    T.gazeY += (ty - T.gazeY) * Math.min(1, dt * 9);
    for (var i = 0; i < T.pupils.length; i++) {
      T.pupils[i].position.x = T.gazeX;
      T.pupils[i].position.y = T.gazeY;
    }
    if (st.blink > 0) {
      st.blink = Math.max(0, st.blink - dt / 0.13);
      var k = st.blink > 0.5 ? (1 - st.blink) * 2 : st.blink * 2;
      T.eyeBlink += (clamp(k, 0.08, 1) - T.eyeBlink) * Math.min(1, dt * 26);
    } else {
      T.eyeBlink += (1 - T.eyeBlink) * Math.min(1, dt * 14);
    }
    var winkL = st.mood === 'wink';
    T.eyes[0].scale.set(1, winkL ? 0.08 : T.eyeBlink, 1);
    T.eyes[1].scale.set(1, T.eyeBlink, 1);

    /* 耳朵轻抖 + 尾巴摇摆 */
    var twitch = Math.sin(t * 0.7) > 0.985 ? 0.06 : 0;
    T.ears[0].rotation.z = T.earBase + Math.sin(t * 1.3) * 0.02 + twitch;
    T.ears[1].rotation.z = -T.earBase - Math.sin(t * 1.3 + 0.4) * 0.02 - twitch;
    T.tailGroup.rotation.y = Math.sin(t * 1.9) * 0.32;
    T.tailGroup.rotation.z = Math.sin(t * 1.9 - 0.7) * 0.10;
    T.tailGroup.rotation.x = Math.sin(t * 1.35) * 0.08;

    /* 阴影：贴在地面，随高度缩小变淡 */
    var groundRootY = (win.innerHeight / 2 - (groundFor(st.x) + half - 8)) / T.ppu + feetLocal;
    var hover = Math.max(0, groundRootY - T.root.position.y);
    var sc = clamp(1 - hover * 0.16, 0.5, 1.0);
    T.shadow.position.set(T.root.position.x, groundRootY - feetLocal + 0.02, 0);
    T.shadow.scale.setScalar(sc * 1.18);
    T.shadow.material.opacity = 0.24 * clamp(1 - hover * 0.25, 0.3, 1);

    T.renderer.render(T.scene, T.camera);
  }

  /* ============================================================
     初始化
     ============================================================ */
  function init(opts) {
    if (inited) return;
    opts = opts || {};
    CFG = (opts && opts.cfg) || {};
    if (CFG.enabled === false) { return; }
    if (!buildDom()) return;
    inited = true;
    reduced = reducedMotion();

    var saved = readSave();
    var size = petSize();
    var half = size / 2;
    /* 默认落在音乐坞左侧，避免遮挡播放器 */
    var defaultX = win.innerWidth - half - 16;
    var dock = doc.querySelector('.dock');
    if (dock) {
      var dr = dock.getBoundingClientRect();
      if (dr.width > 0 && dr.left > half * 2 + 40) defaultX = dr.left - half - 26;
    }
    st.x = clampX(typeof saved.x === 'number' ? saved.x : defaultX);
    st.y = groundFor(st.x);
    st.nextBlink = performance.now() + 1400;
    st.nextSpeak = performance.now() + 16000;
    st.settled = true;

    bind2D();
    installGuards();
    win.addEventListener('pointerdown', onWindowDown3D, { capture: true });
    win.addEventListener('pointermove', onWindowMoveHover, { passive: true });
    win.addEventListener('resize', function () {
      st.x = clampX(st.x);
      st.y = groundFor(st.x);
      if (three) resize3D();
    });
    doc.addEventListener('visibilitychange', function () {
      if (!doc.hidden) lastT = 0;
    });

    /* 用户上次选择优先，其次后台默认模式 */
    var wantMode = (saved.mode === '3d' || saved.mode === '2d') ? saved.mode : (CFG.defaultMode === '3d' ? '3d' : '2d');
    setMode(wantMode, true).catch(function () {});
    updateBar();
    layoutBar();
    win.requestAnimationFrame(frame);
  }

  win.BlogPet = {
    init: init,
    say: function (t) { say(t || pick(phrases())); },
    pat: pat,
    trick: doTrick,
    setMode: function (m) { setMode(m); },
    get mode() { return mode; },
    _three: function () { return three; }
  };
})();
