/*
 * 音乐模块：本地演示 / 后端代理 / 网易云外链三种数据源
 * 支持：真实歌词（LRC 时间轴高亮）、播放队列、顺序/列表循环/单曲循环
 * 对外暴露 togglePlay / playRemote / playQueue / next / previous / cyclePlayMode。
 */
(function () {
  'use strict';

  const PLAY_MODE_KEY = 'frudblog.music.playmode';
  const MODE_ORDER = ['order', 'loop', 'single'];
  const MODE_META = {
    order: {
      label: '顺序播放',
      hint: '按顺序播放，播完最后一首自动停止',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M4 12h10M4 18h10"/><path d="M18 4v13"/><path d="M15 14l3 3 3-3"/></svg>'
    },
    loop: {
      label: '列表循环',
      hint: '播完最后一首后回到第一首继续',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>'
    },
    single: {
      label: '单曲循环',
      hint: '当前歌曲播放完后自动重播',
      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/><text x="12" y="15.4" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">1</text></svg>'
    }
  };

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function modeMetaOf(playMode) {
    return MODE_META[playMode] || MODE_META.loop;
  }

  /* 用于匹配队列 / 当前歌曲的网易云 ID；本地演示曲返回空 */
  function normId(t) {
    if (!t) return '';
    if (t.neteaseId) return String(t.neteaseId);
    const id = t.id != null ? String(t.id) : '';
    return id && !/^local-/.test(id) ? id : '';
  }

  function sameSong(a, b) {
    if (!a || !b) return false;
    const ai = normId(a);
    const bi = normId(b);
    if (ai && bi) return ai === bi;
    return String(a.title || '') === String(b.title || '') && String(a.artist || '') === String(b.artist || '');
  }

  function miniMarkup(track, source, playMode) {
    const badge = source === 'embed' ? '网易云外链' : (source === 'backend' ? '已接入音乐库' : '演示曲目');
    const m = modeMetaOf(playMode);
    return `
      <div class="mini-head"><span>CLOUD MUSIC</span><span class="mini-source">${esc(badge)}</span></div>
      <div class="mini-body">
        <div class="mini-disc" data-disc><img src="${esc(track.cover || 'assets/album.jpg')}" alt="专辑封面"></div>
        <div class="mini-info">
          <b>${esc(track.title)}</b><small>${esc(track.artist)}</small>
          <div class="bar"><i style="width:0%"></i></div>
          <div class="mini-time"><span>00:00</span><span>${esc(track.duration || '00:00')}</span></div>
          <div class="mini-controls">
            <button type="button" data-action="prev" aria-label="上一首" title="上一首">⏮</button>
            <button type="button" data-action="player" aria-label="播放/暂停" title="播放/暂停">▶</button>
            <button type="button" data-action="next" aria-label="下一首" title="下一首">⏭</button>
            <button type="button" class="mini-mode" data-action="playmode" aria-label="播放模式：${esc(m.label)}" title="播放模式：${esc(m.label)}（点击切换）"><span class="mode-ico" data-playmode-ico>${m.icon}</span></button>
            <button type="button" data-action="open-music" aria-label="打开音乐页" title="打开音乐页">♪</button>
          </div>
        </div>
      </div>`;
  }

  function dockMarkup(track) {
    return `
      <div class="dock-disc" data-disc><img src="${esc(track.cover || 'assets/album.jpg')}" alt="正在播放"></div>
      <div class="dock-info"><b>${esc(track.title)}</b><small>${esc(track.artist)}</small><div class="bar"><i style="width:0%"></i></div></div>
      <button class="dock-play" data-action="player" aria-label="播放/暂停" title="播放/暂停">▶</button>`;
  }

  function tonearmSvg() {
    return `
    <svg viewBox="0 0 100 262" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ttMetal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#f6f8f9"/><stop offset=".28" stop-color="#dfe3e7"/>
          <stop offset=".55" stop-color="#aeb6bd"/><stop offset=".78" stop-color="#8d959c"/><stop offset="1" stop-color="#cfd4d9"/>
        </linearGradient>
        <linearGradient id="ttDark" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#565d63"/><stop offset=".4" stop-color="#2f3438"/>
          <stop offset=".75" stop-color="#1c2023"/><stop offset="1" stop-color="#3d4349"/>
        </linearGradient>
        <linearGradient id="ttBase" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#f1f3f5"/><stop offset=".45" stop-color="#b9c0c6"/><stop offset="1" stop-color="#6f777e"/>
        </linearGradient>
        <radialGradient id="ttBaseIn" cx=".35" cy=".3" r=".8">
          <stop offset="0" stop-color="#e8ecef"/><stop offset=".5" stop-color="#9aa2a9"/><stop offset="1" stop-color="#5e666d"/>
        </radialGradient>
        <linearGradient id="ttShell" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#434a50"/><stop offset=".35" stop-color="#1f2428"/>
          <stop offset=".7" stop-color="#171b1e"/><stop offset="1" stop-color="#30363b"/>
        </linearGradient>
      </defs>
      <!-- 配重 -->
      <rect x="36" y="0" width="28" height="33" rx="10" fill="url(#ttDark)"/>
      <rect x="36" y="0" width="28" height="6" rx="3" fill="#0d0f11" opacity=".55"/>
      <rect x="46" y="2" width="4" height="29" rx="2" fill="#fff" opacity=".22"/>
      <!-- 臂管 -->
      <rect x="46.2" y="46" width="7.6" height="152" rx="3.8" fill="url(#ttMetal)"/>
      <rect x="47.4" y="48" width="1.8" height="148" rx="1" fill="#fff" opacity=".55"/>
      <!-- 唱头壳 / 唱头 / 唱针（偏置角） -->
      <g transform="translate(50 194) rotate(-22)">
        <path d="M-11 0 Q0 -6 11 0 L9.2 34 Q0 39 -9.2 34 Z" fill="url(#ttShell)" stroke="#0e1113" stroke-width=".8"/>
        <rect x="-7.2" y="25" width="14.4" height="19" rx="3.2" fill="#262b2f" stroke="#4a5157" stroke-width=".7"/>
        <rect x="-5.4" y="27.5" width="10.8" height="3" rx="1.5" fill="#8f979e" opacity=".55"/>
        <circle cx="-4.6" cy="12" r="1.5" fill="#c9ced3"/>
        <circle cx="4.6" cy="12" r="1.5" fill="#c9ced3"/>
        <path d="M-2.2 44 L2.2 44 L0.9 57 L-0.9 57 Z" fill="#e3e7ea" stroke="#7c848b" stroke-width=".6"/>
        <path d="M-0.9 57 L0.9 57 L0 64 Z" fill="#f4f6f8"/>
      </g>
      <!-- 枢轴基座 -->
      <circle cx="50" cy="42" r="19" fill="url(#ttBase)" stroke="#586067" stroke-width="1.2"/>
      <circle cx="50" cy="42" r="13.5" fill="url(#ttBaseIn)" stroke="#454c52" stroke-width="1"/>
      <circle cx="50" cy="42" r="6.5" fill="#2b3136"/>
      <circle cx="50" cy="42" r="6.5" fill="none" stroke="#0f1214" stroke-width="1"/>
      <circle cx="48.2" cy="40.2" r="1.8" fill="#fff" opacity=".6"/>
    </svg>`;
  }

  function turntableMarkup(track) {
    return `
      <div class="turntable" data-turntable>
        <div class="tt-platter" aria-hidden="true"></div>
        <div class="vinyl" data-disc role="button" tabindex="0" aria-label="点击唱片播放或暂停，当前：${esc(track.title)}">
          <div class="vinyl-label"><img src="${esc(track.cover || 'assets/album.jpg')}" alt="专辑封面"></div>
          <div class="vinyl-spindle" aria-hidden="true"></div>
        </div>
        <div class="tt-armrest" aria-hidden="true"></div>
        <div class="tonearm" aria-hidden="true">${tonearmSvg()}</div>
        <span class="tt-led" aria-hidden="true"></span>
      </div>
      <div class="tt-hint"><span class="tt-rpm">33⅓ RPM</span><span>点击唱片可播放 / 暂停</span></div>`;
  }

  function playerSideMarkup(track, source, queueName, playMode) {
    const note = source === 'embed' ? '<span class="source-badge">网易云外链</span>' : '';
    const qBadge = queueName ? `<span class="queue-badge" title="当前播放队列">♪ ${esc(queueName)}</span>` : '';
    const badges = note || qBadge ? `<div class="ps-badges">${note}${qBadge}</div>` : '';
    const m = modeMetaOf(playMode);
    return `
      <div class="player-side">
        ${badges}
        ${turntableMarkup(track)}
        <h2>${esc(track.title)}</h2><p>${esc(track.artist)}</p>
        <div class="bar player-bar"><i style="width:0%"></i></div>
        <div class="mini-time"><span>00:00</span><span>${esc(track.duration || '00:00')}</span></div>
        <div class="player-controls">
          <button type="button" class="pc-btn" data-action="prev" aria-label="上一首" title="上一首">⏮</button>
          <button type="button" class="big-play" data-action="player" aria-label="播放/暂停" title="播放/暂停">▶</button>
          <button type="button" class="pc-btn" data-action="next" aria-label="下一首" title="下一首">⏭</button>
          <button type="button" class="pc-mode" data-action="playmode" aria-label="播放模式：${esc(m.label)}" title="播放模式：${esc(m.label)}（点击切换）"><span class="mode-ico" data-playmode-ico>${m.icon}</span><span class="pc-mode-label" data-playmode-label>${esc(m.label)}</span></button>
        </div>
        <div class="player-mode-hint" data-mode-hint>${esc(m.hint)}</div>
      </div>`;
  }

  /* 歌词面板内容（独立重绘，不触碰左侧播放器） */
  function lyricBoxMarkup(lyric) {
    const meta = lyric.meta && lyric.meta.length
      ? `<div class="lyric-meta">${lyric.meta.map(m => `<span>${esc(m)}</span>`).join('')}</div>`
      : '';
    if (lyric.status === 'ready') {
      return meta + `<div class="lyric-lines">${lyric.lines.map((l, i) => {
        const timed = l.time != null;
        const attrs = timed ? ` data-lyric-time="${l.time}" role="button" tabindex="0"` : '';
        const cls = 'lyric-line' + (timed ? '' : ' is-plain') + (i === lyric.active ? ' on' : '') + (lyric.active >= 0 && i < lyric.active ? ' past' : '');
        return `<div class="${cls}" data-lyric-index="${i}"${attrs}>${esc(l.text)}${l.trans ? `<small class="lyric-trans">${esc(l.trans)}</small>` : ''}</div>`;
      }).join('')}</div>`;
    }
    if (lyric.status === 'loading') {
      return meta + '<div class="lyric-empty is-loading"><i class="lyric-spin"></i><small>正在加载歌词…</small></div>';
    }
    if (lyric.status === 'empty') {
      return meta + `<div class="lyric-empty"><span class="lyric-empty-ico">♫</span><b>${esc(lyric.message || '这首歌暂时没有歌词')}</b><small>换一首歌试试，或继续享受旋律</small></div>`;
    }
    if (lyric.status === 'error') {
      return meta + `<div class="lyric-empty is-error"><span class="lyric-empty-ico">!</span><b>歌词加载失败</b><small>${esc(lyric.message || '网络波动，请稍后再试')}</small><button type="button" class="lyric-retry" data-lyric-retry>重新加载</button></div>`;
    }
    return '';
  }

  function lyricSideMarkup(rows, current, queueName, opts) {
    const list = rows || [];
    const rowHtml = list.map((t, i) => {
      const on = opts.queueMode ? i === opts.currentIndex : sameSong(t, current);
      return `
        <div class="track${on ? ' on' : ''}" data-queue-index="${i}" role="button" tabindex="0">
          <span>${String(i + 1).padStart(2, '0')}</span><b>${esc(t.title)}</b><small>${esc(t.artist)}</small><span>${esc(t.duration || '00:00')}</span>
        </div>`;
    }).join('');
    const head = list.length
      ? `<div class="queue-head"><b>${esc(opts.queueMode ? (queueName || '播放队列') : '演示曲目')}</b><small>${list.length} 首 · 点击切换</small></div>`
      : '';
    const tab = opts.activeTab === 'list' ? 'list' : 'lyric';
    return `
      <div class="lyric-side">
        <div class="tabs" role="tablist">
          <button type="button" class="${tab === 'lyric' ? 'on' : ''}" data-action="tab" data-tab="lyric" role="tab">歌词</button>
          <button type="button" class="${tab === 'list' ? 'on' : ''}" data-action="tab" data-tab="list" role="tab">播放队列</button>
        </div>
        <div class="tab-panel${tab === 'lyric' ? ' active' : ''}" id="tabLyric">${lyricBoxMarkup(opts.lyric)}</div>
        <div class="tab-panel${tab === 'list' ? ' active' : ''}" id="tabList">${head}${rowHtml || '<div class="acct-hint">队列里还没有歌曲。</div>'}</div>
      </div>`;
  }

  function embedMarkup(embedUrl, track) {
    return `
      <div class="embed-side">
        <div class="embed-head"><b>♪ 正在使用网易云音乐外链</b><small>${esc(track.title)} · ${esc(track.artist)}</small></div>
        <iframe src="${esc(embedUrl)}" frameborder="no" allowtransparency="true" allow="autoplay" title="网易云音乐播放器"></iframe>
        <p class="embed-tip">这是网易云官方播放器；外链模式下暂不支持歌词同步与播放模式切换，可点「下一首 / 上一首」切回站内播放。</p>
      </div>`;
  }

  function initMusic(options) {
    const api = options.api;
    const interactions = options.interactions || {};
    const playerCfg = interactions.player || {};

    const state = {
      tracks: [],
      current: null,
      source: 'local',
      playing: false,
      progress: 0,
      audio: null,
      audioUrl: '',
      playToken: 0,
      queue: [],
      queueIndex: -1,
      queueName: '',
      queueKey: '',
      playMode: loadPlayMode(),
      activeTab: 'lyric',
      lyric: { songKey: '', status: 'idle', lines: [], meta: [], active: -1, message: '' },
      searchSongs: []
    };

    /* ---------- 通用工具 ---------- */
    function loadPlayMode() {
      try {
        const v = localStorage.getItem(PLAY_MODE_KEY);
        if (v && MODE_META[v]) return v;
      } catch (e) { /* 隐私模式下忽略 */ }
      return 'loop';
    }

    function normalizeSong(s) {
      s = s || {};
      const rawId = s.id != null && String(s.id) !== '' ? String(s.id) : '';
      let nid = s.neteaseId != null && String(s.neteaseId) !== '' ? String(s.neteaseId) : '';
      if (!nid && /^\d+$/.test(rawId)) nid = rawId;
      const title = s.title || s.name || '未命名歌曲';
      const artist = s.artist || '';
      return {
        id: rawId || nid || ('local-' + title + '-' + artist),
        neteaseId: nid,
        title: title,
        artist: artist,
        album: s.album || '',
        duration: s.duration || '00:00',
        cover: s.cover || 'assets/album.jpg',
        lyrics: Array.isArray(s.lyrics) ? s.lyrics : [],
        lyricMeta: Array.isArray(s.lyricMeta) ? s.lyricMeta : []
      };
    }

    function songKey(t) {
      if (!t) return '';
      const id = normId(t);
      return id ? 'n:' + id : 'l:' + String(t.title || '') + '|' + String(t.artist || '');
    }

    function allDiscs() { return Array.from(document.querySelectorAll('[data-disc]')); }
    function allPlayButtons() { return Array.from(document.querySelectorAll('[data-action="player"]')); }
    function allBars() { return Array.from(document.querySelectorAll('.bar i')); }

    function fmtTime(sec) {
      sec = Math.max(0, Math.floor(Number(sec) || 0));
      return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    }

    function parseDuration(text) {
      const m = /^(\d{1,3}):(\d{2})$/.exec(String(text || '').trim());
      return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    }

    function durationOf() {
      const a = state.audio;
      if (a && isFinite(a.duration) && a.duration > 0) return a.duration;
      return parseDuration(state.current && state.current.duration);
    }

    function timeOf() {
      const a = state.audio;
      return a && isFinite(a.currentTime) ? a.currentTime : 0;
    }

    function setSearchStatus(msg) {
      const el = document.getElementById('musicSearchStatus');
      if (el) el.textContent = msg;
    }

    function emitChange() {
      try {
        document.dispatchEvent(new CustomEvent('blog:musicchange', {
          detail: {
            track: state.current, queueKey: state.queueKey, queueName: state.queueName,
            queueIndex: state.queueIndex, playing: state.playing, playMode: state.playMode
          }
        }));
      } catch (e) { /* 旧浏览器忽略 */ }
    }

    /* ---------- 进度 / 播放状态 ---------- */
    function paintProgress() {
      const dur = durationOf();
      const cur = Math.max(0, Math.min(timeOf(), dur || Infinity));
      const pct = dur > 0 ? Math.min(100, cur / dur * 100) : 0;
      state.progress = pct;
      allBars().forEach(b => { b.style.width = pct.toFixed(2) + '%'; });
      document.querySelectorAll('.mini-time').forEach(row => {
        const spans = row.querySelectorAll('span');
        if (spans[0]) spans[0].textContent = fmtTime(cur);
        if (spans[1]) spans[1].textContent = dur > 0 ? fmtTime(dur) : ((state.current && state.current.duration) || '00:00');
      });
      updateActiveLyric(false);
    }

    function paintPlay() {
      allDiscs().forEach(d => d.classList.toggle('spin', !!state.playing));
      document.querySelectorAll('.turntable').forEach(t => t.classList.toggle('playing', !!state.playing));
      allPlayButtons().forEach(b => { b.textContent = state.playing ? '❚❚' : '▶'; });
    }

    function paintModeUI() {
      const m = modeMetaOf(state.playMode);
      document.querySelectorAll('[data-playmode-ico]').forEach(el => { el.innerHTML = m.icon; });
      document.querySelectorAll('[data-playmode-label]').forEach(el => { el.textContent = m.label; });
      document.querySelectorAll('[data-action="playmode"]').forEach(el => {
        el.setAttribute('title', '播放模式：' + m.label + '（点击切换）');
        el.setAttribute('aria-label', '播放模式：' + m.label + '，点击切换');
      });
      document.querySelectorAll('[data-mode-hint]').forEach(el => { el.textContent = m.hint; });
    }

    function setPlayMode(mode, silent) {
      if (!MODE_META[mode]) return;
      state.playMode = mode;
      try { localStorage.setItem(PLAY_MODE_KEY, mode); } catch (e) { /* 忽略 */ }
      paintModeUI();
      if (!silent) setSearchStatus('播放模式：' + MODE_META[mode].label + ' · ' + MODE_META[mode].hint);
      emitChange();
    }

    function cyclePlayMode() {
      const i = MODE_ORDER.indexOf(state.playMode);
      setPlayMode(MODE_ORDER[(i + 1) % MODE_ORDER.length]);
    }

    /* ---------- 音频引擎 ---------- */
    function initAudio() {
      if (state.audio) return;
      const audio = new Audio();
      audio.preload = 'auto';
      audio.addEventListener('play', () => { state.playing = true; paintPlay(); });
      audio.addEventListener('playing', () => { state.playing = true; paintPlay(); paintProgress(); });
      audio.addEventListener('pause', () => {
        if (audio.getAttribute('src')) { state.playing = false; paintPlay(); paintProgress(); }
      });
      audio.addEventListener('ended', () => {
        state.playing = false;
        paintPlay();
        paintProgress();
        onTrackEnded();
      });
      ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'seeked', 'canplay'].forEach(ev => {
        audio.addEventListener(ev, paintProgress);
      });
      audio.addEventListener('error', () => {
        if (!state.audioUrl) return;
        const failed = state.current;
        state.playing = false;
        state.audioUrl = '';
        paintPlay();
        setSearchStatus('这首歌曲暂无可播放音源，已切换为网易云官方播放器。');
        if (failed && failed.neteaseId) showSongEmbed(failed.neteaseId, failed);
      });
      state.audio = audio;
    }

    function resetAudio() {
      const a = state.audio;
      if (!a) return;
      try { a.pause(); } catch (e) { /* 忽略 */ }
      state.audioUrl = '';
      state.playing = false;
      try { a.removeAttribute('src'); a.load(); } catch (e) { /* 忽略 */ }
    }

    /* ---------- 歌词 ---------- */
    function normalizeLine(l) {
      if (typeof l === 'string') return { time: null, text: l, trans: '' };
      if (!l) return null;
      return {
        time: typeof l.time === 'number' && isFinite(l.time) ? l.time : null,
        text: String(l.text == null ? '' : l.text),
        trans: l.trans || ''
      };
    }

    function linesFromTrack(track) {
      const lines = (track.lyrics || []).map(normalizeLine).filter(l => l && l.text && l.text.trim());
      return { lines: lines, meta: Array.isArray(track.lyricMeta) ? track.lyricMeta.slice() : [] };
    }

    function setLyricState(next) {
      state.lyric = Object.assign({ songKey: '', status: 'idle', lines: [], meta: [], active: -1, message: '' }, next || {});
      const box = document.getElementById('tabLyric');
      if (!box) return;
      box.innerHTML = lyricBoxMarkup(state.lyric);
      bindLyricBox(box);
      if (state.activeTab === 'lyric') requestAnimationFrame(() => paintLyricActive(true));
    }

    function bindLyricBox(box) {
      if (!box) return;
      const retry = box.querySelector('[data-lyric-retry]');
      if (retry && !retry._bound) {
        retry._bound = true;
        retry.addEventListener('click', () => { if (state.current) loadLyrics(state.current, state.playToken, true); });
      }
      box.querySelectorAll('[data-lyric-time]').forEach(el => {
        if (el._bound) return;
        el._bound = true;
        const seek = () => seekToTime(Number(el.dataset.lyricTime));
        el.addEventListener('click', seek);
        el.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seek(); }
        });
      });
    }

    async function loadLyrics(track, token, force) {
      if (!track) return;
      const key = songKey(track);
      if (!force && state.lyric.songKey === key && state.lyric.status !== 'idle') return;
      const base = { songKey: key, active: -1 };
      if (!track.neteaseId) {
        const local = linesFromTrack(track);
        setLyricState(Object.assign({}, base, local.lines.length
          ? { status: 'ready', lines: local.lines, meta: local.meta }
          : { status: 'empty', message: '这首歌暂时没有歌词' }));
        updateActiveLyric(true);
        return;
      }
      setLyricState(Object.assign({}, base, { status: 'loading' }));
      let res = null;
      try { res = await api.loadLyric(track.neteaseId); } catch (e) { res = null; }
      if (token !== state.playToken || state.current !== track) return;
      if (!res) {
        setLyricState(Object.assign({}, base, { status: 'error', message: '无法连接歌词服务，请稍后重试' }));
        return;
      }
      if (res.error) {
        setLyricState(Object.assign({}, base, { status: 'error', message: res.error }));
        return;
      }
      const raw = Array.isArray(res.lines) ? res.lines : (Array.isArray(res.lyrics) ? res.lyrics : []);
      const lines = raw.map(normalizeLine).filter(l => l && l.text && l.text.trim());
      if (!lines.length) {
        setLyricState(Object.assign({}, base, { status: 'empty', message: res.message || '这首歌暂时没有歌词' }));
        return;
      }
      setLyricState(Object.assign({}, base, {
        status: 'ready', lines: lines,
        meta: Array.isArray(res.lyricMeta) ? res.lyricMeta : []
      }));
      updateActiveLyric(true);
    }

    function updateActiveLyric(force) {
      const lyr = state.lyric;
      if (lyr.status !== 'ready') return;
      if (!lyr.lines.some(l => l.time != null)) {
        if (force) paintLyricActive(true);
        return;
      }
      const t = timeOf() + 0.15;
      let active = -1;
      for (let i = 0; i < lyr.lines.length; i++) {
        const lt = lyr.lines[i].time;
        if (lt != null && lt <= t) active = i;
      }
      if (force || active !== lyr.active) {
        lyr.active = active;
        paintLyricActive(force);
      }
    }

    function paintLyricActive(forceScroll) {
      const lyr = state.lyric;
      const box = document.getElementById('tabLyric');
      if (!box || lyr.status !== 'ready') return;
      const cur = lyr.active;
      const els = box.querySelectorAll('.lyric-line');
      els.forEach((el, i) => {
        el.classList.toggle('on', i === cur);
        el.classList.toggle('past', cur >= 0 && i < cur);
      });
      if (!box.classList.contains('active')) return;
      const target = cur >= 0 ? els[cur] : els[0];
      if (!target) return;
      const top = target.offsetTop - box.clientHeight / 2 + target.offsetHeight / 2;
      // 直接定位而非平滑滚动：拖动进度 / 连续切歌时不会排队滞后
      try { box.scrollTo({ top: Math.max(0, top), behavior: 'auto' }); }
      catch (e) { box.scrollTop = Math.max(0, top); }
    }

    /* ---------- 面板渲染 ---------- */
    function renderShell() {
      const mini = document.querySelector('.music-mini');
      const dock = document.querySelector('.dock');
      if (mini) mini.innerHTML = miniMarkup(state.current, state.source, state.playMode);
      if (dock) dock.innerHTML = dockMarkup(state.current);
      paintPlay();
      paintModeUI();
    }

    function renderPanel() {
      const panel = document.querySelector('.music-panel');
      if (!panel || !state.current) return;
      panel.classList.remove('embed-mode');
      const queueMode = state.queue.length > 0;
      const rows = queueMode ? state.queue : state.tracks;
      panel.innerHTML = playerSideMarkup(state.current, state.source, state.queueName, state.playMode) +
        lyricSideMarkup(rows, state.current, state.queueName, {
          activeTab: state.activeTab, lyric: state.lyric,
          queueMode: queueMode, currentIndex: state.queueIndex
        });
      bindPanel();
      paintPlay();
      paintModeUI();
      if (state.activeTab === 'lyric') requestAnimationFrame(() => paintLyricActive(true));
    }

    function bindPanel() {
      document.querySelectorAll('#tabList [data-queue-index]').forEach(row => {
        row.addEventListener('click', () => {
          const idx = Number(row.dataset.queueIndex);
          if (state.queue.length) playQueueIndex(idx);
          else selectLocalIndex(idx);
        });
        row.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
        });
      });
      document.querySelectorAll('.vinyl').forEach(v => {
        v.addEventListener('click', togglePlay);
        v.addEventListener('keydown', e => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePlay(); }
        });
      });
      document.querySelectorAll('[data-action="tab"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tab = btn.dataset.tab === 'list' ? 'list' : 'lyric';
          state.activeTab = tab;
          document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
          document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
          const box = document.getElementById(tab === 'lyric' ? 'tabLyric' : 'tabList');
          if (box) box.classList.add('active');
          if (tab === 'lyric') requestAnimationFrame(() => paintLyricActive(true));
        });
      });
      bindLyricBox(document.getElementById('tabLyric'));
    }

    /* ---------- 播放控制 ---------- */
    function togglePlay() {
      if (playerCfg.enabled === false) return;
      if (state.source === 'embed') {
        const panel = document.getElementById('page-music');
        const embed = panel && panel.querySelector('.embed-side');
        if (embed) embed.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (state.audio && state.audioUrl) {
        if (state.audio.paused) {
          const p = state.audio.play();
          if (p && p.catch) p.catch(() => {});
        } else {
          state.audio.pause();
        }
      } else {
        // 本地演示曲目没有真实音源：保留唱片机播放/暂停的视觉演示
        state.playing = !state.playing;
        paintPlay();
      }
      api.track('player', { playing: state.playing, title: state.current ? state.current.title : '' });
    }

    /* 点击进度条跳转：按真实时长换算 */
    function seekTo(ratio) {
      const a = state.audio;
      const dur = durationOf();
      if (!a || !state.audioUrl || !dur || !isFinite(dur)) return;
      ratio = Math.max(0, Math.min(1, ratio));
      try { a.currentTime = Math.max(0, Math.min(dur - 0.1, ratio * dur)); } catch (e) { /* 忽略 */ }
      paintProgress();
    }

    function seekToTime(sec) {
      const a = state.audio;
      if (!a || !state.audioUrl || !isFinite(sec) || sec < 0) return;
      const dur = durationOf();
      try { a.currentTime = Math.max(0, Math.min(sec, Math.max(0, dur - 0.05))); } catch (e) { /* 忽略 */ }
      paintProgress();
    }

    let seekBound = false;
    function bindSeek() {
      if (seekBound) return;
      seekBound = true;
      document.addEventListener('click', e => {
        const bar = e.target && e.target.closest ? e.target.closest('.bar') : null;
        if (!bar || bar.closest('.song-result')) return;
        const r = bar.getBoundingClientRect();
        if (!r.width) return;
        seekTo((e.clientX - r.left) / r.width);
      });
    }

    function showSongEmbed(id, track) {
      state.source = 'embed';
      state.audioUrl = '';
      if (state.audio) { try { state.audio.pause(); } catch (e) { /* 忽略 */ } }
      const url = api.searchEmbedUrl(id);
      const panel = document.querySelector('.music-panel');
      if (panel) {
        panel.classList.add('embed-mode');
        panel.innerHTML = playerSideMarkup(track, 'embed', state.queueName, state.playMode) + embedMarkup(url, track);
      }
      renderShell();
      emitChange();
    }

    function updateShell() {
      const mini = document.querySelector('.music-mini');
      const dock = document.querySelector('.dock');
      if (mini) mini.innerHTML = miniMarkup(state.current, state.source, state.playMode);
      if (dock) dock.innerHTML = dockMarkup(state.current);
      paintPlay();
      paintModeUI();
    }

    async function startSong(track) {
      initAudio();
      const token = ++state.playToken;
      resetAudio();
      state.current = track;
      state.progress = 0;
      state.playing = false;
      state.source = track.neteaseId ? 'backend' : 'local';
      state.lyric = { songKey: '', status: 'idle', lines: [], meta: [], active: -1, message: '' };
      renderShell();
      renderPanel();
      paintProgress();
      emitChange();
      loadLyrics(track, token);

      if (!track.neteaseId) {
        setSearchStatus('正在播放：' + track.title + ' · ' + track.artist + '（本地演示曲目，暂无在线音源）');
        return;
      }
      setSearchStatus('正在获取「' + track.title + '」的播放地址...');
      let url = '';
      try { url = await api.getSongUrl(track.neteaseId); } catch (e) { url = ''; }
      if (token !== state.playToken) return; // 等待期间已经切歌，丢弃这次结果
      if (url) {
        state.source = 'backend';
        state.audioUrl = url;
        state.audio.src = url;
        state.audio.load();
        paintProgress();
        const p = state.audio.play();
        if (p && p.catch) p.catch(() => {});
        setSearchStatus('正在播放：' + track.title + ' · ' + track.artist);
      } else {
        state.source = 'embed';
        state.audioUrl = '';
        showSongEmbed(track.neteaseId, track);
        setSearchStatus('这首歌曲无直链，已打开网易云官方播放器：' + track.title);
      }
      paintPlay();
      paintModeUI();
    }

    function playQueueIndex(i) {
      if (!state.queue.length) return;
      const len = state.queue.length;
      i = ((Number(i) % len) + len) % len;
      state.queueIndex = i;
      return startSong(state.queue[i]);
    }

    function selectLocalIndex(i) {
      const t = state.tracks[i];
      if (!t) return;
      return startSong(t);
    }

    function onTrackEnded() {
      if (state.playMode === 'single') {
        const a = state.audio;
        if (a && state.audioUrl) {
          try { a.currentTime = 0; } catch (e) { /* 忽略 */ }
          paintProgress();
          const p = a.play();
          if (p && p.catch) p.catch(() => {});
        }
        return;
      }
      if (!state.queue.length) return;
      const nextIdx = state.queueIndex + 1;
      if (nextIdx < state.queue.length) {
        playQueueIndex(nextIdx);
        return;
      }
      if (state.playMode === 'loop') {
        playQueueIndex(0);
        return;
      }
      // 顺序播放：播完最后一首停止
      state.playing = false;
      paintPlay();
      setSearchStatus('队列已播放完毕（顺序播放），可点上一首或切换为列表循环继续。');
    }

    function step(delta) {
      if (!state.queue.length) {
        if (!state.tracks.length) return;
        const cur = state.tracks.findIndex(t => sameSong(t, state.current));
        const next = ((cur < 0 ? 0 : cur) + delta + state.tracks.length) % state.tracks.length;
        selectLocalIndex(next);
        return;
      }
      if (state.queue.length === 1) {
        playQueueIndex(0);
        return;
      }
      playQueueIndex(state.queueIndex + delta);
    }

    function previous() { step(-1); }
    function next() { step(1); }

    /*
     * 播放远程歌曲（也兼容本地曲目）。opts:
     *   queue: 歌单/搜索结果数组；index: 当前索引；queueName / queueKey: 队列来源
     */
    function playRemote(song, opts) {
      if (!song) return Promise.resolve();
      opts = opts || {};
      const item = normalizeSong(song);
      if (Array.isArray(opts.queue) && opts.queue.length) {
        const q = opts.queue.map(normalizeSong);
        let idx = typeof opts.index === 'number' ? opts.index : -1;
        if (idx < 0) idx = q.findIndex(x => sameSong(x, item));
        if (idx < 0) { q.unshift(item); idx = 0; }
        state.queue = q;
        state.queueIndex = Math.max(0, Math.min(q.length - 1, idx));
        state.queueName = opts.queueName || '';
        state.queueKey = opts.queueKey || '';
        return startSong(state.queue[state.queueIndex]);
      }
      let idx = state.queue.findIndex(x => sameSong(x, item));
      if (idx >= 0) {
        state.queueIndex = idx;
        if (opts.queueName) state.queueName = opts.queueName;
        if (opts.queueKey) state.queueKey = opts.queueKey;
      } else {
        state.queue = [item];
        state.queueIndex = 0;
        state.queueName = opts.queueName || '';
        state.queueKey = opts.queueKey || '';
      }
      return startSong(state.queue[state.queueIndex]);
    }

    function playQueue(songs, index, opts) {
      if (!Array.isArray(songs) || !songs.length) return Promise.resolve();
      const i = Math.max(0, Math.min(songs.length - 1, Number(index) || 0));
      return playRemote(songs[i], Object.assign({}, opts || {}, { queue: songs, index: i }));
    }

    /* ---------- 站内搜索 ---------- */
    function resultMarkup(songs) {
      if (!songs.length) return '<div class="no-result">没有找到歌曲，换个关键词试试。</div>';
      return songs.map(s => `
        <div class="song-result">
          <img src="${esc(s.cover || 'assets/album.jpg')}" alt="封面">
          <div class="song-info"><b>${esc(s.title)}</b><small>${esc(s.artist)}${s.album ? ' · ' + esc(s.album) : ''}</small></div>
          <span class="song-dur">${esc(s.duration)}</span>
          <button class="song-play" data-song-id="${esc(s.id)}">▶ 播放</button>
          <button class="song-add" data-add-id="${esc(s.id)}">＋ 加入曲目</button>
        </div>`).join('');
    }

    async function addRemoteTrack(song) {
      await api.addTrack({
        title: song.title,
        artist: song.artist,
        duration: song.duration,
        cover: song.cover || 'assets/album.jpg',
        neteaseId: song.id,
        lyricMeta: [],
        lyrics: []
      });
      setSearchStatus('已加入曲目列表：' + song.title);
    }

    function mountSearch() {
      const box = document.getElementById('musicSearch');
      if (!box) return;
      box.innerHTML = `
        <h3>♪ 站内搜歌 · 网易云曲库</h3>
        <div class="music-search-row">
          <input id="musicKeyword" type="search" placeholder="输入歌名或歌手，例如：周杰伦" autocomplete="off">
          <button id="musicSearchBtn">搜索</button>
        </div>
        <div class="music-search-status" id="musicSearchStatus">直接搜索就能在这里听歌，也可以把歌曲加入曲目列表。</div>
        <div class="music-results" id="musicResults"></div>`;
      const input = document.getElementById('musicKeyword');
      const btn = document.getElementById('musicSearchBtn');
      const results = document.getElementById('musicResults');
      let timer = null;
      const run = async () => {
        const q = input.value.trim();
        if (!q) {
          state.searchSongs = [];
          results.innerHTML = '';
          setSearchStatus('输入歌名或歌手开始搜索。');
          return [];
        }
        setSearchStatus('搜索中...');
        const songs = (await api.searchMusic(q, 20)) || [];
        if (input.value.trim() !== q) return songs; // 输入已变化，忽略旧结果
        state.searchSongs = songs;
        results.innerHTML = resultMarkup(songs);
        setSearchStatus(songs.length ? '找到 ' + songs.length + ' 首歌曲，点「播放」即可收听，播放队列即当前搜索结果。' : '没有找到歌曲，换个关键词试试。');
        return songs;
      };
      btn.addEventListener('click', run);
      const params = new URLSearchParams(location.search);
      const preset = params.get('q');
      const playId = params.get('play');
      if (preset) {
        input.value = preset;
        run().then(songs => {
          const idx = playId ? songs.findIndex(s => String(s.id) === String(playId)) : -1;
          if (idx >= 0) playQueue(songs, idx, { queueName: '搜索：' + preset, queueKey: 'search:' + preset });
        });
      }
      input.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
      input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 500); });
      results.addEventListener('click', e => {
        const playBtn = e.target.closest('[data-song-id]');
        const addBtn = e.target.closest('[data-add-id]');
        if (!playBtn && !addBtn) return;
        const id = playBtn ? playBtn.dataset.songId : addBtn.dataset.addId;
        const songs = state.searchSongs || [];
        let song = songs.find(s => String(s.id) === String(id));
        if (!song) {
          const row = (playBtn || addBtn).closest('.song-result');
          song = {
            id: id,
            title: row.querySelector('.song-info b').textContent,
            artist: row.querySelector('.song-info small').textContent.split(' · ')[0],
            album: '',
            duration: row.querySelector('.song-dur').textContent,
            cover: row.querySelector('img').src
          };
        }
        if (playBtn) {
          const q = input.value.trim();
          const idx = songs.findIndex(s => String(s.id) === String(id));
          const list = songs.length ? songs : [song];
          playQueue(list, Math.max(0, idx), { queueName: '搜索：' + q, queueKey: 'search:' + q });
        } else {
          addRemoteTrack(song);
        }
      });
    }

    /* ---------- 挂载 ---------- */
    async function mount() {
      initAudio();
      bindSeek();
      mountSearch();
      paintModeUI();
      const music = await api.loadMusic();
      state.source = music.source;
      const rawTracks = (music.tracks && music.tracks.length)
        ? music.tracks
        : (((options.content || {}).music || {}).tracks || []);
      state.tracks = rawTracks.map(normalizeSong);
      state.queue = [];
      state.queueIndex = -1;
      state.queueName = '';
      state.queueKey = '';
      state.current = state.tracks[0] || normalizeSong({ title: '暂无歌曲', artist: '', duration: '00:00', cover: 'assets/album.jpg' });
      state.lyric = { songKey: '', status: 'idle', lines: [], meta: [], active: -1, message: '' };
      state.activeTab = 'lyric';
      renderShell();

      const panel = document.querySelector('.music-panel');
      if (music.source === 'embed' && music.embedUrl) {
        state.source = 'embed';
        if (panel) {
          panel.classList.add('embed-mode');
          panel.innerHTML = playerSideMarkup(state.current, 'embed', '', state.playMode) + embedMarkup(music.embedUrl, state.current);
        }
      } else if (panel) {
        renderPanel();
        loadLyrics(state.current, state.playToken);
      }
      paintPlay();
      paintModeUI();
      paintProgress();
      return state;
    }

    return {
      mount, togglePlay, playRemote, playQueue, playQueueIndex,
      next, previous, cyclePlayMode, setPlayMode, state
    };
  }

  window.BlogMusic = { initMusic };
})();
