/* 主页开场动画：GPT / Claude / Gemini / DeepSeek 四款主题短片
 * 素材：wynneceles/ai-boot-animations（CC BY-NC-ND 4.0，仅本地个人非商用）
 * 画质：本地 1080p H.264 高码率版本（assets/intro/web/），不依赖任何外部地址
 * 展示：全屏画面 + 原声，底部半透明控制坞（暂停/继续、快退/快进 5 秒、可拖拽进度条、
 *       声音、切换片源、跳过）与快捷键提示；播完停在末帧，点击或回车进入主页
 * 快捷键：空格/K 暂停，←/→ 快退/快进 5 秒，1–4 或 ↑/↓ 切换片源，M 声音，Esc 跳过
 */
(function () {
  'use strict';

  var SEEN_KEY = 'frud-intro-seen';
  var CHOICE_KEY = 'frud-intro-choice';
  var V = '?v=1080p';
  var SEEK_STEP = 5;

  var PROVIDERS = {
    deepseek: {
      name: 'DeepSeek', color: '#6d8bff',
      src: 'assets/intro/web/deepseek-intro.mp4' + V,
      poster: 'assets/intro/web/deepseek-poster.jpg' + V
    },
    gpt: {
      name: 'GPT / Codex', color: '#35c39a',
      src: 'assets/intro/web/gpt-intro.mp4' + V,
      poster: 'assets/intro/web/gpt-poster.jpg' + V
    },
    claude: {
      name: 'Claude', color: '#e08a63',
      src: 'assets/intro/web/claude-intro.mp4' + V,
      poster: 'assets/intro/web/claude-poster.jpg' + V
    },
    gemini: {
      name: 'Gemini', color: '#8a7dff',
      src: 'assets/intro/web/gemini-intro.mp4' + V,
      poster: 'assets/intro/web/gemini-poster.jpg' + V
    }
  };
  var DEFAULT_ORDER = ['deepseek', 'gpt', 'claude', 'gemini'];

  var ICON = {
    back: '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><polygon points="11,5 3.5,12 11,19"/><polygon points="20,5 12.5,12 20,19"/></svg>',
    fwd: '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><polygon points="4,5 11.5,12 4,19"/><polygon points="13,5 20.5,12 13,19"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="7" y="5.5" width="3.2" height="13" rx="1.1"/><rect x="13.8" y="5.5" width="3.2" height="13" rx="1.1"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a.8.8 0 0 0 1.22.68l10.1-6.4a.8.8 0 0 0 0-1.36L9.22 4.92A.8.8 0 0 0 8 5.6z"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.4l4.6 3.8V5.7L7.4 9.5H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6"/><path d="M17.8 6.8a7.6 7.6 0 0 1 0 10.4"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.4l4.6 3.8V5.7L7.4 9.5H4z"/><path d="M16 9.6l4.4 4.8M20.4 9.6L16 14.4"/></svg>'
  };

  var cfg = {};
  var order = DEFAULT_ORDER.slice();
  var current = '';
  var active = false;
  var finishing = false;
  var muted = false;
  var failures = 0;
  var built = false;

  var root, video, stage, spinEl, enterBtn;
  var hudEl, soundBtn, playBtn, backBtn, fwdBtn, skipBtn, progEl, timeEl, themesEl, toastEl;
  var rafId = 0;
  var idleTimer = 0;
  var toastTimer = 0;
  var scrubbing = false;
  var resumeAfterScrub = false;
  var lastScrubTime = 0;

  function safeGet(store, key) {
    try { return store.getItem(key); } catch (e) { return null; }
  }
  function safeSet(store, key, val) {
    try { store.setItem(key, val); } catch (e) { /* 隐私模式下忽略 */ }
  }

  function palette() {
    var src = Array.isArray(cfg.order) && cfg.order.length ? cfg.order : DEFAULT_ORDER;
    var list = [];
    src.forEach(function (key) {
      key = String(key || '').toLowerCase();
      if (PROVIDERS[key] && list.indexOf(key) === -1) list.push(key);
    });
    DEFAULT_ORDER.forEach(function (key) {
      if (list.indexOf(key) === -1) list.push(key);
    });
    return list;
  }

  function preferredKey() {
    var saved = safeGet(localStorage, CHOICE_KEY);
    if (saved && PROVIDERS[saved] && order.indexOf(saved) !== -1) return saved;
    var def = String(cfg.default || '').toLowerCase();
    if (def === 'random') return order[Math.floor(Math.random() * order.length)];
    if (PROVIDERS[def] && order.indexOf(def) !== -1) return def;
    return order[0];
  }

  function build() {
    if (built) return;
    built = true;
    root = document.createElement('div');
    root.className = 'intro';
    root.id = 'blogIntro';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', '开场动画');
    root.innerHTML =
      '<div class="intro-stage" id="introStage">' +
        '<video class="intro-video" id="introVideo" playsinline webkit-playsinline preload="auto" aria-label="开场动画画面"></video>' +
      '</div>' +
      '<div class="intro-spin" id="introSpin" aria-hidden="true"></div>' +
      '<div class="intro-toast" id="introToast" role="status" aria-live="polite"></div>' +
      '<div class="intro-hud" id="introHud">' +
        '<div class="intro-bar" id="introBar" role="group" aria-label="开场动画控制">' +
          '<button class="intro-btn" id="introBack" type="button" aria-label="快退 5 秒" title="快退 5 秒 (←)">' + ICON.back + '</button>' +
          '<button class="intro-btn intro-btn-main" id="introPlay" type="button" aria-label="暂停" title="暂停 / 继续 (空格)">' +
            '<span class="ic-pause">' + ICON.pause + '</span><span class="ic-play">' + ICON.play + '</span>' +
          '</button>' +
          '<button class="intro-btn" id="introFwd" type="button" aria-label="快进 5 秒" title="快进 5 秒 (→)">' + ICON.fwd + '</button>' +
          '<div class="intro-progress" id="introProgress" role="slider" tabindex="0" aria-label="播放进度" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0">' +
            '<div class="intro-progress-track"><div class="intro-progress-fill"></div><div class="intro-progress-thumb"></div></div>' +
          '</div>' +
          '<span class="intro-time" id="introTime">0:00 / 0:00</span>' +
          '<div class="intro-themes" id="introThemes" role="group" aria-label="切换片源"></div>' +
          '<button class="intro-btn intro-sound" id="introSound" type="button" aria-label="关闭声音" title="声音：开 (M)">' +
            '<span class="ic-on">' + ICON.soundOn + '</span><span class="ic-off">' + ICON.soundOff + '</span>' +
          '</button>' +
          '<button class="intro-skip" id="introSkip" type="button" aria-label="跳过开场动画" title="跳过 (Esc)"><span>跳过</span><kbd>Esc</kbd></button>' +
        '</div>' +
        '<div class="intro-hints" id="introHints" aria-label="快捷键提示">' +
          '<span><kbd>空格</kbd>暂停</span>' +
          '<span><kbd>←</kbd><kbd>→</kbd>快退 / 快进</span>' +
          '<span><kbd>1</kbd>–<kbd>4</kbd>切换动画</span>' +
          '<span><kbd>M</kbd>声音</span>' +
          '<span><kbd>Esc</kbd>跳过</span>' +
        '</div>' +
      '</div>' +
      '<button class="intro-enter" id="introEnter" type="button" aria-label="点击进入博客主页"><span>点击进入</span><i aria-hidden="true">→</i></button>';
    document.body.appendChild(root);

    video = root.querySelector('#introVideo');
    stage = root.querySelector('#introStage');
    enterBtn = root.querySelector('#introEnter');
    spinEl = root.querySelector('#introSpin');
    hudEl = root.querySelector('#introHud');
    soundBtn = root.querySelector('#introSound');
    playBtn = root.querySelector('#introPlay');
    backBtn = root.querySelector('#introBack');
    fwdBtn = root.querySelector('#introFwd');
    skipBtn = root.querySelector('#introSkip');
    progEl = root.querySelector('#introProgress');
    timeEl = root.querySelector('#introTime');
    themesEl = root.querySelector('#introThemes');
    toastEl = root.querySelector('#introToast');

    // 片源切换圆点
    order.forEach(function (key, i) {
      var p = PROVIDERS[key];
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'intro-theme';
      b.setAttribute('data-key', key);
      b.setAttribute('aria-label', '切换到 ' + p.name);
      b.title = p.name + ' (' + (i + 1) + ')';
      b.style.setProperty('--c', p.color);
      b.innerHTML = '<i></i>';
      b.addEventListener('click', function (e) { e.stopPropagation(); select(key); });
      themesEl.appendChild(b);
    });

    enterBtn.addEventListener('click', function (e) { e.stopPropagation(); finish(false); });

    soundBtn.addEventListener('click', function (e) { e.stopPropagation(); toggleSound(); });
    playBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (root.classList.contains('is-ended') || video.ended) { finish(false); return; }
      togglePause();
    });
    skipBtn.addEventListener('click', function (e) { e.stopPropagation(); finish(false); });

    bindHold(backBtn, -1);
    bindHold(fwdBtn, 1);
    bindProgress();

    stage.addEventListener('click', function () {
      if (!active) return;
      if (root.classList.contains('is-ended') || video.ended) { finish(false); return; }
      if (muted) { toggleSound(true); return; }
      togglePause();
    });

    // 鼠标/触控/按键活动时唤醒控制坞，播放中静止一段时间后变淡
    root.addEventListener('pointermove', wake, { passive: true });
    root.addEventListener('pointerdown', wake, { passive: true });

    video.addEventListener('loadedmetadata', function () {
      root.classList.remove('is-buffering');
      syncProgress();
    });
    video.addEventListener('durationchange', syncProgress);
    video.addEventListener('timeupdate', syncProgress);
    video.addEventListener('seeking', syncProgress);
    video.addEventListener('playing', function () {
      failures = 0;
      root.classList.remove('is-buffering', 'is-paused', 'is-ended');
      wake();
    });
    video.addEventListener('waiting', function () {
      if (active && !video.ended) root.classList.add('is-buffering');
    });
    video.addEventListener('canplay', function () { root.classList.remove('is-buffering'); });
    video.addEventListener('play', function () {
      root.classList.remove('is-paused', 'is-ended');
      wake();
    });
    video.addEventListener('pause', function () {
      if (!active || finishing || video.ended) return;
      if (root.classList.contains('is-switching') || !video.getAttribute('src')) return;
      root.classList.add('is-paused');
      root.classList.remove('is-idle');
    });
    video.addEventListener('ended', function () {
      if (!active || finishing) return;
      if (cfg.waitEndClick === false) { finish(false); return; }
      markEnded();
    });
    video.addEventListener('error', function () {
      if (!active || finishing || !video.getAttribute('src')) return;
      handleVideoError();
    });

    syncUI();
    syncProgress();
  }

  /* 快退/快进按钮：单击 ±5 秒，按住连续步进 */
  function bindHold(btn, dir) {
    var holdTimer = 0;
    var repTimer = 0;
    var held = false;
    function stop() {
      clearTimeout(holdTimer); holdTimer = 0;
      clearInterval(repTimer); repTimer = 0;
    }
    btn.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      held = false;
      stop();
      holdTimer = window.setTimeout(function () {
        held = true;
        seekBy(dir * 2, { quiet: true });
        repTimer = window.setInterval(function () { seekBy(dir * 2, { quiet: true }); }, 140);
      }, 360);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      btn.addEventListener(ev, stop);
    });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (held) { e.preventDefault(); held = false; return; }
      seekBy(dir * SEEK_STEP);
    });
  }

  function bindProgress() {
    function ratioFromEvent(e) {
      var rect = progEl.getBoundingClientRect();
      if (!rect.width) return 0;
      return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    }
    progEl.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      var d = video.duration;
      if (!isFinite(d) || d <= 0) return;
      e.preventDefault();
      e.stopPropagation();
      wake();
      var wasEnded = root.classList.contains('is-ended') || video.ended;
      resumeAfterScrub = wasEnded || !video.paused;
      scrubbing = true;
      progEl.classList.add('is-dragging');
      try { progEl.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      if (wasEnded) {
        root.classList.remove('is-ended');
        try { enterBtn.blur(); } catch (err) { /* 忽略 */ }
      }
      if (!video.paused) { try { video.pause(); } catch (err) { /* 忽略 */ } }
      lastScrubTime = ratioFromEvent(e) * d;
      if (lastScrubTime > d - 0.04) lastScrubTime = Math.max(0, d - 0.04);
      try { video.currentTime = lastScrubTime; } catch (err) { /* 忽略 */ }
      syncProgress();
    });
    progEl.addEventListener('pointermove', function (e) {
      if (!scrubbing) return;
      var d = video.duration;
      if (!isFinite(d) || d <= 0) return;
      var t = ratioFromEvent(e) * d;
      if (t > d - 0.04) t = Math.max(0, d - 0.04);
      lastScrubTime = t;
      try { video.currentTime = t; } catch (err) { /* 忽略 */ }
      syncProgress();
    });
    function endScrub(e) {
      if (!scrubbing) return;
      scrubbing = false;
      progEl.classList.remove('is-dragging');
      try { progEl.releasePointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      if (resumeAfterScrub) {
        resumeAfterScrub = false;
        root.classList.remove('is-paused');
        playCurrent();
      }
      wake();
    }
    progEl.addEventListener('pointerup', endScrub);
    progEl.addEventListener('pointercancel', endScrub);
  }

  /* 快捷键 */
  document.addEventListener('keydown', function (e) {
    if (!active) return;
    wake();
    var ended = root.classList.contains('is-ended') || video.ended;
    if (e.key === 'Escape') { e.preventDefault(); finish(false); return; }
    if (e.key === 'Enter' && ended) { e.preventDefault(); finish(false); return; }
    if (e.key === ' ' || e.code === 'Space') {
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (ended) { finish(false); return; }
      togglePause();
      return;
    }
    if (e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      if (ended) { finish(false); return; }
      togglePause();
      return;
    }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); toggleSound(); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); seekBy(-SEEK_STEP); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); seekBy(SEEK_STEP); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!order.length) return;
      var i = order.indexOf(current);
      var n = (i + (e.key === 'ArrowDown' ? 1 : -1) + order.length) % order.length;
      select(order[n]);
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      var idx = Number(e.key) - 1;
      if (order[idx]) select(order[idx]);
    }
  });

  function syncUI() {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', muted ? 'false' : 'true');
    soundBtn.setAttribute('aria-label', muted ? '开启声音' : '关闭声音');
    soundBtn.title = muted ? '声音：关 (M)' : '声音：开 (M)';
    root.classList.toggle('is-muted', muted);
  }

  function syncThemes() {
    if (!themesEl) return;
    var btns = themesEl.querySelectorAll('.intro-theme');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-key') === current;
      btns[i].classList.toggle('is-active', on);
      btns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var s = Math.floor(sec);
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function syncProgress() {
    if (!progEl || !video) return;
    var d = video.duration;
    var hasD = isFinite(d) && d > 0;
    var cur = video.currentTime || 0;
    var ratio = hasD ? Math.max(0, Math.min(1, cur / d)) : 0;
    progEl.style.setProperty('--p', (ratio * 100).toFixed(2) + '%');
    if (timeEl) timeEl.textContent = fmtTime(cur) + ' / ' + fmtTime(hasD ? d : 0);
    progEl.setAttribute('aria-valuemax', String(Math.round(hasD ? d : 0)));
    progEl.setAttribute('aria-valuenow', String(Math.round(cur)));
    progEl.setAttribute('aria-valuetext', fmtTime(cur) + ' / ' + fmtTime(hasD ? d : 0));
  }

  function tick() {
    if (!active) { rafId = 0; return; }
    if (!scrubbing) syncProgress();
    rafId = window.requestAnimationFrame(tick);
  }
  function startTick() {
    if (!rafId) rafId = window.requestAnimationFrame(tick);
  }
  function stopTick() {
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
  }

  function wake() {
    if (!root) return;
    root.classList.remove('is-idle');
    clearTimeout(idleTimer);
    idleTimer = 0;
    if (!active) return;
    idleTimer = window.setTimeout(function () {
      if (active && !video.paused && !video.ended && !scrubbing && !root.classList.contains('is-ended')) {
        root.classList.add('is-idle');
      }
    }, 2800);
  }

  function flashToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-show'); }, 1300);
  }

  function playCurrent() {
    if (!video.getAttribute('src')) return;
    video.volume = 0.9;
    video.muted = muted;
    var p;
    try { p = video.play(); } catch (err) { fallbackMuted(); return; }
    if (p && p.catch) {
      p.catch(function (err) {
        if (!active) return;
        if (err && err.name === 'AbortError') return;
        if (err && (err.name === 'NotAllowedError' || err.name === 'NotSupportedError')) {
          if (!muted) { fallbackMuted(); return; }
          return;
        }
        handleVideoError();
      });
    }
  }

  function fallbackMuted() {
    muted = true;
    video.muted = true;
    syncUI();
    try {
      var p2 = video.play();
      if (p2 && p2.catch) p2.catch(function (err) {
        if (err && err.name === 'AbortError') return;
        handleVideoError();
      });
    } catch (err) { handleVideoError(); }
  }

  function toggleSound(explicit) {
    if (!active) return;
    if (explicit === true && !muted) return;
    muted = !muted;
    video.muted = muted;
    if (!muted) {
      video.volume = 0.9;
      if (video.paused && !video.ended && !root.classList.contains('is-ended')) playCurrent();
    }
    syncUI();
    flashToast(muted ? '已静音' : '声音已开启');
  }

  function togglePause() {
    if (root.classList.contains('is-ended') || video.ended) return;
    if (video.paused) {
      root.classList.remove('is-paused');
      playCurrent();
    } else {
      video.pause();
    }
  }

  function seekBy(delta, opts) {
    if (!active || !video.getAttribute('src')) return;
    var d = video.duration;
    if (!isFinite(d) || d <= 0) return;
    var ended = root.classList.contains('is-ended') || video.ended;
    if (ended && delta > 0) return;
    var base = ended ? d : video.currentTime;
    var target = Math.max(0, Math.min(d - 0.04, base + delta));
    if (ended) {
      root.classList.remove('is-ended');
      try { enterBtn.blur(); } catch (err) { /* 忽略 */ }
    }
    scrubbing = false;
    progEl.classList.remove('is-dragging');
    try { video.currentTime = target; } catch (err) { return; }
    syncProgress();
    if (ended) playCurrent();
    if (!(opts && opts.quiet)) {
      flashToast((delta < 0 ? '快退 ' : '快进 ') + Math.abs(delta) + ' 秒');
    }
    wake();
  }

  function select(key, opts) {
    var p = PROVIDERS[key];
    if (!p) return;
    opts = opts || {};
    var changed = current !== key;
    current = key;
    if (!opts.silent) safeSet(localStorage, CHOICE_KEY, key);
    root.style.setProperty('--intro-accent', p.color);
    syncThemes();
    if (!opts.initial && changed) {
      var idx = order.indexOf(key);
      flashToast('已切换：' + p.name + ' · ' + (idx + 1) + '/' + order.length);
    }
    var swap = function () {
      scrubbing = false;
      resumeAfterScrub = false;
      progEl.classList.remove('is-dragging');
      video.poster = p.poster;
      video.src = p.src;
      video.load();
      root.classList.remove('is-paused', 'is-ended', 'is-switching');
      root.classList.add('is-buffering');
      try { enterBtn.blur(); } catch (err) { /* 忽略 */ }
      try { video.currentTime = 0; } catch (err) { /* 忽略 */ }
      syncProgress();
      if (opts.autoplay !== false) playCurrent();
    };
    if (opts.initial) {
      swap();
    } else {
      root.classList.add('is-switching');
      window.setTimeout(swap, 180);
    }
  }

  function handleVideoError() {
    failures += 1;
    root.classList.remove('is-buffering');
    if (failures >= order.length) { finish(true); return; }
    var i = order.indexOf(current);
    var next = order[(i + 1) % order.length];
    if (next !== current) select(next, { silent: true });
    else finish(true);
  }

  function markEnded() {
    root.classList.add('is-ended');
    root.classList.remove('is-paused', 'is-buffering', 'is-switching', 'is-idle');
    if (enterBtn) {
      try { enterBtn.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    }
  }

  function open(isReplay) {
    if (active) return;
    if (cfg.enabled === false) return;
    active = true;
    finishing = false;
    failures = 0;
    muted = false;
    scrubbing = false;
    resumeAfterScrub = false;
    root.hidden = false;
    document.body.classList.add('intro-lock');
    root.classList.remove('is-leaving', 'is-paused', 'is-switching', 'is-buffering', 'is-ended', 'is-muted', 'is-idle');
    if (toastEl) toastEl.classList.remove('is-show');
    syncUI();
    startTick();
    wake();
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () { root.classList.add('is-on'); });
    });
    if (!current || isReplay) {
      current = isReplay && current ? current : preferredKey();
      select(current, { initial: true, silent: !isReplay });
    } else {
      select(current, { initial: true, silent: true });
    }
  }

  function finish(skipped) {
    if (!active || finishing) return;
    finishing = true;
    safeSet(sessionStorage, SEEN_KEY, '1');
    try { video.pause(); } catch (e) { /* 忽略 */ }
    stopTick();
    clearTimeout(idleTimer);
    clearTimeout(toastTimer);
    scrubbing = false;
    resumeAfterScrub = false;
    if (toastEl) toastEl.classList.remove('is-show');
    root.classList.remove('is-on', 'is-idle');
    root.classList.add('is-leaving');
    window.setTimeout(function () {
      root.hidden = true;
      root.classList.remove('is-leaving', 'is-buffering', 'is-paused', 'is-ended', 'is-switching');
      active = false;
      finishing = false;
      /* 释放 1080p 视频解码器与缓冲，重播时由 select() 重新装载 */
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* 忽略 */ }
      document.body.classList.remove('intro-lock');
      if (!skipped) {
        document.body.classList.add('intro-arrived');
        window.setTimeout(function () { document.body.classList.remove('intro-arrived'); }, 1500);
      }
    }, skipped ? 420 : 560);
  }

  function init(opts) {
    cfg = (opts && opts.interactions && opts.interactions.intro) || {};
    if (cfg.enabled === false) return;
    order = palette();
    build();
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (reduced) return;
    if (cfg.oncePerSession !== false && safeGet(sessionStorage, SEEN_KEY) === '1') return;
    var hash = (location.hash || '').replace('#', '');
    if (hash && hash !== 'home') return;
    open(false);
  }

  window.BlogIntro = {
    init: init,
    open: open,
    replay: function () { open(true); },
    finish: function () { finish(true); },
    isActive: function () { return active; },
    current: function () { return current; }
  };
})();
