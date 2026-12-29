/*
 * 网易云账号模块：二维码登录、我的歌单、收藏歌曲。
 * 登录凭证只保存在本地后端 data/music-session.json，前端不接触密码。
 */
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function fmtPlayCount(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1) + '万';
    return String(n);
  }

  function initAccount(options) {
    const api = options.api;
    const getMusic = options.getMusic;
    const cfg = options.config || {};
    const enabled = cfg.enabled !== false;
    const EXPAND_KEY = 'frudblog.acct.expanded';
    let expandedPref = false;
    try { expandedPref = localStorage.getItem(EXPAND_KEY) === '1'; } catch (e) { /* 隐私模式 */ }

    const state = {
      loggedIn: false, profile: null, playlists: [], likedIds: [], likedSongs: [],
      view: 'playlists', expanded: expandedPref, activePlaylistId: '', detailCache: {},
      plToken: 0, viewToken: 0,
      pollTimer: null, browserTimer: null, browserOpen: false, browserWin: null, browserMode: '', channel: 3
    };

    function shell() {
      return document.getElementById('musicAccount');
    }

    function summaryText() {
      if (!state.playlists.length && !state.likedIds.length) return '正在同步你的歌单…';
      return state.playlists.length + ' 个歌单 · 喜欢 ' + state.likedIds.length + ' 首';
    }

    function viewCountText() {
      if (state.view === 'liked') return state.likedIds.length ? '喜欢 ' + state.likedIds.length + ' 首' : '';
      return state.playlists.length ? '共 ' + state.playlists.length + ' 个歌单' : '';
    }

    function updateCount() {
      const el = document.getElementById('acctCount');
      if (el) el.textContent = viewCountText();
      const sum = document.getElementById('acctSummary');
      if (sum) sum.textContent = summaryText();
    }

    function render(justLoggedIn) {
      const box = shell();
      if (!box || !enabled) return;
      if (!state.loggedIn) {
        box.innerHTML = `
          <div class="acct-off">
            <div class="acct-off-ico">🎧</div>
            <div class="acct-off-copy"><b>登录网易云，听你自己的歌</b><small>扫码登录后可在这里看到你的歌单、喜欢的音乐与收藏</small></div>
            <button class="acct-login" id="acctLoginBtn">扫码登录</button>
          </div>`;
        document.getElementById('acctLoginBtn')?.addEventListener('click', openLogin);
        return;
      }
      const p = state.profile || {};
      const open = !!state.expanded;
      box.innerHTML = `
        <div class="acct-on${justLoggedIn ? ' just-login' : ''}${open ? ' is-open' : ''}">
          <div class="acct-user">
            <img class="acct-avatar" src="${esc(p.avatarUrl || 'assets/avatar-cat.jpg')}" alt="头像">
            <div class="acct-meta">
              <b>${esc(p.nickname || '我的网易云')}<span class="acct-badge">已登录</span></b>
              <small id="acctSummary">${esc(summaryText())}</small>
            </div>
            <button class="acct-toggle" id="acctToggle" type="button" aria-expanded="${open}" aria-controls="acctDrawer"><span>${open ? '收起' : '我的歌单'}</span><i class="acct-caret">▾</i></button>
            <button class="acct-refresh" id="acctRefresh" type="button" title="刷新歌单与喜欢" aria-label="刷新歌单与喜欢">↻</button>
            <button class="acct-logout" id="acctLogout" type="button">退出</button>
          </div>
          <div class="acct-drawer" id="acctDrawer"${open ? '' : ' hidden'}>
            <div class="acct-tabs-row">
              <div class="acct-tabs">
                <button type="button" class="${state.view === 'liked' ? '' : 'on'}" data-acct-view="playlists">我的歌单</button>
                <button type="button" class="${state.view === 'liked' ? 'on' : ''}" data-acct-view="liked">我喜欢的音乐</button>
              </div>
              <span class="acct-count" id="acctCount">${esc(viewCountText())}</span>
            </div>
            <div class="acct-body" id="acctBody"></div>
          </div>
        </div>`;
      document.getElementById('acctLogout')?.addEventListener('click', logout);
      document.getElementById('acctRefresh')?.addEventListener('click', () => loadPlaylists(true));
      document.getElementById('acctToggle')?.addEventListener('click', () => setExpanded(!state.expanded, true));
      box.querySelectorAll('[data-acct-view]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.view = btn.dataset.acctView === 'liked' ? 'liked' : 'playlists';
          box.querySelectorAll('[data-acct-view]').forEach(b => b.classList.toggle('on', b === btn));
          updateCount();
          renderBody();
        });
      });
      if (open) renderBody();
    }

    /* 展开 / 收起：收起时只保留一条窄账号栏，不再占用整屏 */
    function setExpanded(open, persist) {
      state.expanded = !!open;
      if (persist) { try { localStorage.setItem(EXPAND_KEY, state.expanded ? '1' : '0'); } catch (e) { /* 忽略 */ } }
      const drawer = document.getElementById('acctDrawer');
      if (!drawer) return;
      drawer.hidden = !state.expanded;
      const wrap = drawer.closest('.acct-on');
      if (wrap) wrap.classList.toggle('is-open', state.expanded);
      const btn = document.getElementById('acctToggle');
      if (btn) {
        btn.setAttribute('aria-expanded', String(state.expanded));
        const label = btn.querySelector('span');
        if (label) label.textContent = state.expanded ? '收起' : '我的歌单';
      }
      if (state.expanded) renderBody();
    }

    function switchView(view) {
      state.view = view === 'liked' ? 'liked' : 'playlists';
      const box = shell();
      if (box) box.querySelectorAll('[data-acct-view]').forEach(b => b.classList.toggle('on', b.dataset.acctView === state.view));
      updateCount();
      if (state.expanded) renderBody();
    }

    function renderBody() {
      const body = document.getElementById('acctBody');
      if (!body) return;
      const token = ++state.viewToken;
      if (state.view === 'liked') { renderLiked(body, token); return; }
      renderPlaylists(body);
    }

    /* ---------- 我的歌单：横向歌单条 + 紧凑歌曲列表 ---------- */
    function songRowMarkup(s, i) {
      const payload = esc(JSON.stringify({
        id: s.id, title: s.title, artist: s.artist, duration: s.duration, cover: s.cover
      }));
      return `
        <div class="acct-song" data-play-id="${esc(s.id)}" data-song-id="${esc(s.id)}" data-song="${payload}">
          <span>${String(i + 1).padStart(2, '0')}</span>
          <img src="${esc(s.cover || 'assets/album.jpg')}" alt="" loading="lazy">
          <b>${esc(s.title)} <small>${esc(s.artist)}</small></b>
          <span class="acct-dur">${esc(s.duration || '--:--')}</span>
          <button class="acct-add" type="button" data-add-id="${esc(s.id)}" title="加入曲目列表" aria-label="加入曲目列表">＋</button>
          <button class="acct-play" type="button" tabindex="-1" aria-label="播放">▶</button>
        </div>`;
    }

    function parseRowSong(row) {
      if (row._song) return row._song;
      let song = null;
      if (row.dataset.song) {
        try { song = JSON.parse(row.dataset.song); } catch (e) { song = null; }
      }
      if (!song) {
        const b = row.querySelector('b');
        song = {
          id: row.dataset.playId || '', title: b ? b.textContent : '未命名歌曲',
          artist: '', duration: '--:--', cover: 'assets/album.jpg'
        };
      }
      song.id = song.id != null ? String(song.id) : String(row.dataset.playId || '');
      return song;
    }

    function renderPlaylists(body) {
      if (!state.playlists.length) {
        body.innerHTML = '<div class="acct-hint">还没有歌单，点右上角「↻」刷新一下。</div>';
        return;
      }
      // 默认选中第一个普通歌单（跳过「我喜欢的音乐」），避免一上来就拉 200+ 首
      let active = state.activePlaylistId;
      if (!active || !state.playlists.some(p => p.id === active)) {
        const normal = state.playlists.find(p => Number(p.specialType) !== 5);
        active = (normal || state.playlists[0]).id;
        state.activePlaylistId = active;
      }
      body.innerHTML = `
        <div class="acct-pl-strip" id="acctPlStrip">${state.playlists.map(p => `
          <button type="button" class="acct-pl-chip${p.id === active ? ' on' : ''}" data-pl-id="${esc(p.id)}" title="${esc(p.name)}（${p.count} 首）">
            <img src="${esc(p.cover || 'assets/album.jpg')}" alt="" loading="lazy">
            <b>${esc(p.name)}</b><small>${p.count} 首</small>
          </button>`).join('')}</div>
        <div id="acctDetail"></div>`;
      body.querySelectorAll('#acctPlStrip [data-pl-id]').forEach(btn => {
        btn.addEventListener('click', () => selectPlaylist(btn.dataset.plId));
      });
      scrollChipToActive(false);
      loadPlaylistDetail(active);
    }

    function scrollChipToActive(smooth) {
      const strip = document.getElementById('acctPlStrip');
      if (!strip) return;
      const chip = strip.querySelector('.acct-pl-chip.on');
      if (!chip) return;
      const left = Math.max(0, chip.offsetLeft - 8);
      try { strip.scrollTo({ left: left, behavior: smooth ? 'smooth' : 'auto' }); }
      catch (e) { strip.scrollLeft = left; }
    }

    function selectPlaylist(id) {
      if (!id) return;
      state.activePlaylistId = id;
      document.querySelectorAll('#acctPlStrip [data-pl-id]').forEach(b => b.classList.toggle('on', b.dataset.plId === id));
      scrollChipToActive(true);
      loadPlaylistDetail(id);
    }

    async function loadPlaylistDetail(id) {
      const box = document.getElementById('acctDetail');
      if (!box) return;
      const token = ++state.plToken;
      const cached = state.detailCache[id];
      if (cached) { paintPlaylistDetail(box, cached, id); return; }
      box.innerHTML = '<div class="acct-detail-skeleton"><i class="lyric-spin"></i><span>正在加载歌单…</span></div>';
      const res = await api.playlistDetail(id);
      if (token !== state.plToken || state.activePlaylistId !== id) return;
      const target = document.getElementById('acctDetail');
      if (!target) return;
      const pl = state.playlists.find(p => p.id === id) || {};
      const data = { name: res.name || pl.name || '我的歌单', songs: res.songs || [] };
      if (data.songs.length && !res.error) state.detailCache[id] = data;
      paintPlaylistDetail(target, data, id);
    }

    function paintPlaylistDetail(box, data, id) {
      const songs = data.songs || [];
      const head = `<div class="acct-track-head"><b>${esc(data.name)}</b><small>${songs.length} 首</small>${songs.length ? '<button type="button" class="acct-playall" data-play-all>▶ 播放全部</button>' : ''}</div>`;
      if (!songs.length) {
        box.innerHTML = head + '<div class="acct-hint">这个歌单暂时没有歌曲。</div>';
        return;
      }
      box.innerHTML = head + `<div class="acct-list acct-list-compact">${songs.map((s, i) => songRowMarkup(s, i)).join('')}</div>`;
      const list = box.querySelector('.acct-list');
      bindPlayRows(list, songs, { queueName: data.name, queueKey: 'playlist:' + id });
      const all = box.querySelector('[data-play-all]');
      if (all) all.addEventListener('click', () => playSongs(songs, 0, data.name, 'playlist:' + id, '正在播放歌单：' + data.name));
    }

    /* ---------- 我喜欢的音乐 ---------- */
    async function renderLiked(body, token) {
      const ids = state.likedIds || [];
      if (!ids.length) {
        body.innerHTML = '<div class="acct-hint">还没有加载喜欢的音乐，点右上角「↻」刷新歌单。</div>';
        return;
      }
      if (state.likedSongs && state.likedSongs.length) { paintLiked(body, state.likedSongs); return; }
      body.innerHTML = '<div class="acct-detail-skeleton"><i class="lyric-spin"></i><span>正在加载我喜欢的音乐…</span></div>';
      const top = ids.slice(0, 60);
      const res = await api.songsByIds(top);
      if (token !== state.viewToken || state.view !== 'liked') return;
      const target = document.getElementById('acctBody');
      if (!target) return;
      const map = {};
      (res.songs || []).forEach(s => { map[String(s.id)] = s; });
      const songs = top.map(id => map[String(id)]).filter(Boolean);
      if (!songs.length) {
        target.innerHTML = '<div class="acct-hint">暂时无法获取喜欢的歌曲，点右上角「↻」重试。</div>';
        return;
      }
      state.likedSongs = songs;
      paintLiked(target, songs);
    }

    function paintLiked(body, songs) {
      const more = state.likedIds.length > songs.length ? ' · 展示前 ' + songs.length + ' 首' : '';
      body.innerHTML = `
        <div class="acct-track-head"><b>我喜欢的音乐</b><small>${songs.length} 首${more}</small><button type="button" class="acct-playall" data-play-all>▶ 播放全部</button></div>
        <div class="acct-list acct-list-compact">${songs.map((s, i) => songRowMarkup(s, i)).join('')}</div>`;
      bindPlayRows(body.querySelector('.acct-list'), songs, { queueName: '我喜欢的音乐', queueKey: 'liked' });
      const all = body.querySelector('[data-play-all]');
      if (all) all.addEventListener('click', () => playSongs(songs, 0, '我喜欢的音乐', 'liked', '正在播放：我喜欢的音乐'));
    }

    function playSongs(songs, index, queueName, queueKey, note) {
      const music = getMusic && getMusic();
      if (!music || !songs || !songs.length) return;
      if (music.playQueue) music.playQueue(songs, index, { queueName: queueName, queueKey: queueKey });
      else if (music.playRemote) music.playRemote(songs[index]);
      if (note) setStatus(note);
    }

    function bindPlayRows(container, queue, meta) {
      if (!container) return;
      container.querySelectorAll('[data-play-id]').forEach(row => {
        if (row._bound) return;
        row._bound = true;
        const song = parseRowSong(row);
        row._song = song;
        const addBtn = row.querySelector('[data-add-id]');
        if (addBtn && !addBtn._bound) {
          addBtn._bound = true;
          addBtn.addEventListener('click', async e => {
            e.stopPropagation();
            if (addBtn._busy) return;
            addBtn._busy = true;
            await api.addTrack({
              title: song.title, artist: song.artist, duration: song.duration,
              cover: song.cover || 'assets/album.jpg', neteaseId: song.id,
              lyricMeta: [], lyrics: []
            });
            addBtn._busy = false;
            addBtn.textContent = '✓';
            setStatus('已加入曲目：' + song.title);
          });
        }
        const play = () => {
          const list = queue && queue.length ? queue : [song];
          let idx = list.findIndex(s => String(s.id) === String(song.id));
          if (idx < 0) idx = 0;
          const music = getMusic && getMusic();
          if (music && music.playQueue) music.playQueue(list, idx, meta || {});
          else if (music && music.playRemote) music.playRemote(song);
          setStatus('正在播放：' + song.title);
        };
        row.addEventListener('click', e => {
          if (e.target.closest('[data-add-id]')) return;
          play();
        });
        row.addEventListener('keydown', e => {
          if (e.target.closest('button')) return;
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); }
        });
      });
      syncCurrent();
    }

    /* 当前播放歌曲高亮（队列切歌时同步） */
    function syncCurrent() {
      const music = getMusic && getMusic();
      const cur = music && music.state && music.state.current;
      document.querySelectorAll('#acctBody .acct-song').forEach(row => {
        const song = row._song || parseRowSong(row);
        let on = false;
        if (cur && song) {
          const cid = cur.neteaseId || '';
          const sid = String(song.id || '');
          on = cid ? String(cid) === sid : (cur.title === song.title && cur.artist === song.artist);
        }
        row.classList.toggle('is-current', !!on);
        const btn = row.querySelector('.acct-play');
        if (btn) btn.textContent = on ? '♪' : '▶';
      });
    }

    function setStatus(msg) {
      const el = document.getElementById('acctStatus');
      if (el) el.textContent = msg;
      const toast = document.getElementById('acctToast');
      if (toast) {
        toast.textContent = msg;
        toast.classList.add('show');
        clearTimeout(setStatus._t);
        setStatus._t = setTimeout(() => toast.classList.remove('show'), 3600);
      }
    }

    async function loadPlaylists(refresh) {
      const res = await api.userPlaylists(state.profile && state.profile.userId);
      if (res.loggedIn === false) {
        state.loggedIn = false;
        state.profile = null;
        state.playlists = [];
        state.likedIds = [];
        state.likedSongs = [];
        state.detailCache = {};
        state.activePlaylistId = '';
        state.plToken++;
        state.viewToken++;
        render();
        setStatus((res.error ? res.error + '，' : '') + '登录状态已失效，请重新扫码登录。');
        return res;
      }
      state.loggedIn = true;
      state.playlists = res.playlists || [];
      if (res.profile) state.profile = res.profile;
      if (refresh) {
        state.detailCache = {};
        state.activePlaylistId = '';
        state.likedSongs = [];
        state.plToken++;
      }
      const like = await api.userLiked(state.profile && state.profile.userId);
      state.likedIds = (like && like.ids) || [];
      state.likedSongs = state.likedSongs || [];
      render();
      if (res.error) {
        setStatus('歌单加载失败：' + res.error + '，可点右上角 ↻ 重试。');
        return res;
      }
      setStatus('已加载 ' + state.playlists.length + ' 个歌单' + (refresh ? '，已同步' : ''));
      return res;
    }

    function closeModal(animated) {
      const modal = document.getElementById('acctModal');
      stopPoll();
      stopBrowserPoll();
      if (state.browserOpen) {
        state.browserOpen = false;
        api.browserLoginCancel();
      }
      if (state.browserWin && !state.browserWin.closed) {
        try { state.browserWin.close(); } catch (e) { /* 忽略 */ }
      }
      state.browserWin = null;
      state.browserMode = '';
      if (!modal) return;
      if (!animated) { modal.classList.remove('show', 'closing'); return; }
      modal.classList.add('closing');
      setTimeout(() => modal.classList.remove('show', 'closing'), 240);
    }

    /* ---------- 登录弹层（官方扫码 + 浏览器窗口扫码兜底，不使用 Cookie 登录） ---------- */
    async function openLogin() {
      const modal = document.getElementById('acctModal');
      const content = document.getElementById('acctModalContent');
      if (!modal || !content) return;
      modal.classList.remove('closing');
      content.innerHTML = `
        <div class="acct-modal-head"><h3>登录网易云音乐</h3><button id="acctModalClose" aria-label="关闭">✕</button></div>
        <div class="qr-login" id="qrLogin">
          <div class="qr-stage">
            <div class="qr-box" id="qrBox"><div class="qr-loading">正在生成二维码...</div></div>
            <div class="qr-mask" id="qrMask">
              <span class="qr-mask-ico" id="qrMaskIco">✓</span>
              <b id="qrMaskTitle"></b>
              <small id="qrMaskSub"></small>
            </div>
          </div>
          <p class="qr-tip" id="qrTip">请用<a href="https://music.163.com/" target="_blank" rel="noopener">网易云音乐 App</a>扫码，并在手机上确认登录。</p>
          <div class="qr-state" id="qrState"><i></i><span id="qrStateText">正在连接网易云…</span></div>
          <div class="qr-actions">
            <button id="qrRefresh">刷新二维码</button>
            <button id="qrBrowserBtn" class="ghost">改用浏览器窗口扫码</button>
          </div>
          <div class="qr-browser" id="qrBrowser" hidden>
            <p class="qr-browser-tip"><b>改用独立扫码窗口</b><br>云端会打开本站的大二维码窗口，本地会打开独立的网易云登录窗口；用网易云 App 扫码确认后自动完成，不需要复制任何内容。</p>
            <div class="qr-browser-state" id="qrBrowserState">正在打开扫码窗口…</div>
            <a id="qrBrowserOpenLink" href="#" target="_blank" rel="noopener" hidden style="margin:8px 0;font-size:12.5px;text-decoration:underline">若未自动弹出，点此打开扫码窗口 ↗</a>
            <div class="qr-browser-actions">
              <button id="qrBrowserReopen" type="button">重新打开窗口</button>
              <button id="qrBrowserCancel" type="button">取消</button>
            </div>
          </div>
        </div>`;
      modal.classList.add('show');
      document.getElementById('acctModalClose').addEventListener('click', () => closeModal(false));
      modal.onclick = e => { if (e.target === modal) closeModal(false); };
      document.getElementById('qrRefresh').addEventListener('click', () => startLogin(3));
      document.getElementById('qrBrowserBtn').addEventListener('click', () => startBrowserFlow());
      document.getElementById('qrBrowserReopen').addEventListener('click', () => startBrowserFlow());
      document.getElementById('qrBrowserCancel').addEventListener('click', cancelBrowserFlow);
      modal.classList.remove('show');
      void modal.offsetWidth;
      modal.classList.add('show');
      await startLogin(3);
    }

    function stopBrowserPoll() {
      if (state.browserTimer) { clearTimeout(state.browserTimer); state.browserTimer = null; }
    }

    function setBrowserText(text, kind) {
      const el = document.getElementById('qrBrowserState');
      if (!el) return;
      el.textContent = text;
      el.className = 'qr-browser-state' + (kind ? ' is-' + kind : '');
    }

    function cancelBrowserFlow() {
      stopBrowserPoll();
      state.browserOpen = false;
      state.browserMode = '';
      if (state.browserWin && !state.browserWin.closed) {
        try { state.browserWin.close(); } catch (e) { /* 忽略 */ }
      }
      state.browserWin = null;
      const panel = document.getElementById('qrBrowser');
      if (panel) panel.hidden = true;
      api.browserLoginCancel();
    }

    async function startBrowserFlow() {
      const panel = document.getElementById('qrBrowser');
      const btn = document.getElementById('qrBrowserReopen');
      const link = document.getElementById('qrBrowserOpenLink');
      if (!panel) return;
      stopPoll();
      stopBrowserPoll();
      panel.hidden = false;
      state.browserOpen = true;
      setBrowserText('正在打开扫码窗口…', 'waiting');
      if (btn) btn.disabled = true;
      if (link) link.hidden = true;
      setLoginState('waiting', '正在打开扫码窗口…');
      const r = await api.browserLoginStart();
      if (btn) btn.disabled = false;
      if (!document.getElementById('qrBrowser')) return;
      if (r && r.unsupported) {
        state.browserOpen = false;
        panel.hidden = true;
        setLoginState('error', r.error || '云端部署请使用二维码扫码登录');
        return;
      }
      if (!r || r.ok === false) {
        state.browserOpen = false;
        setBrowserText('打开失败：' + ((r && (r.error || r.message)) || '没有找到可用的 Edge / Chrome 浏览器'), 'error');
        setLoginState('error', (r && (r.error || r.message)) || '打开扫码窗口失败，请重试');
        return;
      }
      if (r.mode === 'mirror' && r.openUrl) {
        state.browserMode = 'mirror';
        // 部署在 /blog/ 等子路径时，服务端返回的是站点根路径，需补上前缀
        const prefix = location.pathname.replace(/\/[^/]*$/, '');
        const openPath = r.openUrl.charAt(0) === '/' ? prefix + r.openUrl : r.openUrl;
        const opened = window.open(openPath, 'frudQrLogin', 'width=460,height=640,menubar=no,toolbar=no,location=no');
        if (opened) {
          state.browserWin = opened;
          try { opened.focus(); } catch (e) { /* 忽略 */ }
        } else if (link) {
          link.href = openPath;
          link.hidden = false;
        }
        showQrMask('browser', '已打开大二维码窗口', '请用网易云 App 扫码并确认登录');
        setLoginState('waiting', '已打开独立扫码窗口，请用网易云 App 扫码并确认登录…');
        setBrowserText(opened ? '等待扫码窗口中确认…' : '浏览器拦截了弹窗，请点上方链接打开扫码窗口', 'waiting');
        scheduleBrowserPoll();
        return;
      }
      state.browserMode = '';
      showQrMask('browser', '请在浏览器窗口扫码', '已打开独立的网易云官方登录窗口');
      setLoginState('waiting', '已打开浏览器窗口，请在弹出的窗口里扫码并确认登录…');
      setBrowserText('等待窗口中扫码并确认…', 'waiting');
      scheduleBrowserPoll();
    }

    function scheduleBrowserPoll() {
      stopBrowserPoll();
      state.browserTimer = setTimeout(browserPoll, 1100);
    }

    async function browserPoll() {
      state.browserTimer = null;
      if (!state.browserOpen || !document.getElementById('qrBrowser')) return;
      const r = await api.browserLoginStatus();
      if (!state.browserOpen || !document.getElementById('qrBrowser')) return;
      if (r.state === 'success' && r.loggedIn) {
        stopBrowserPoll();
        state.browserOpen = false;
        setBrowserText('登录成功，正在同步…', 'success');
        await doLoginSuccess(r.profile, '扫码登录成功');
        return;
      }
      if (r.state === 'closed') {
        state.browserOpen = false;
        setBrowserText('扫码窗口已关闭；可点「重新打开窗口」再试', 'error');
        setLoginState('error', '扫码窗口已关闭，请重新打开窗口扫码');
        return;
      }
      if (r.state === 'expired') {
        state.browserOpen = false;
        setBrowserText((r.error || '扫码窗口已超时') + '，可点「重新打开窗口」再试', 'error');
        setLoginState('error', '扫码窗口已超时，请重新打开窗口扫码');
        return;
      }
      if (r.state === 'error') {
        state.browserOpen = false;
        setBrowserText('出错：' + (r.error || '浏览器登录失败'), 'error');
        setLoginState('error', r.error || '浏览器窗口登录失败，请重试');
        return;
      }
      if (r.state === 'verifying') {
        setBrowserText('已检测到登录，正在验证账号…', 'waiting');
        setLoginState('waiting', '已检测到登录，正在验证账号…');
      } else {
        const mirror = state.browserMode === 'mirror';
        setBrowserText(mirror ? '等待扫码窗口中确认…' : '等待窗口中扫码并确认…', 'waiting');
        setLoginState('waiting', mirror
          ? '已打开独立扫码窗口，请用网易云 App 扫码并确认登录…'
          : '已打开浏览器窗口，请在弹出的窗口里扫码并确认登录…');
      }
      scheduleBrowserPoll();
    }

    function setLoginState(kind, text) {
      const wrap = document.getElementById('qrLogin');
      const stateEl = document.getElementById('qrState');
      const textEl = document.getElementById('qrStateText');
      if (wrap) {
        wrap.classList.remove('state-waiting', 'state-scanned', 'state-success', 'state-expired', 'state-error');
        wrap.classList.add('state-' + kind);
      }
      if (stateEl) stateEl.dataset.state = kind;
      if (textEl) textEl.textContent = text;
    }

    function showQrMask(kind, title, sub) {
      const mask = document.getElementById('qrMask');
      if (!mask) return;
      // 重置动画类，让成功时的回弹每次都能重新播放
      mask.className = 'qr-mask';
      const ico = document.getElementById('qrMaskIco');
      const t = document.getElementById('qrMaskTitle');
      const s = document.getElementById('qrMaskSub');
      if (ico) ico.textContent = kind === 'browser' ? '↗' : ((kind === 'success' || kind === 'scanned') ? '✓' : '!');
      if (t) t.textContent = title || '';
      if (s) s.textContent = sub || '';
      void mask.offsetWidth;
      mask.className = 'qr-mask show mask-' + kind;
    }

    function hideQrMask() {
      const mask = document.getElementById('qrMask');
      if (mask) mask.className = 'qr-mask';
    }

    async function doLoginSuccess(profile, note) {
      stopPoll();
      stopBrowserPoll();
      state.browserOpen = false;
      state.browserMode = '';
      hideQrMask();
      state.loggedIn = true;
      state.profile = profile || state.profile || null;
      state.expanded = true;
      state.detailCache = {};
      state.activePlaylistId = '';
      state.likedSongs = [];
      state.view = 'playlists';
      try { localStorage.setItem(EXPAND_KEY, '1'); } catch (e) { /* 忽略 */ }
      showQrMask('success', '登录成功', profile && profile.nickname ? '欢迎回来，' + profile.nickname : '正在进入你的音乐');
      setLoginState('success', '登录成功，正在同步你的歌单…');
      await wait(860);
      closeModal(true);
      render(true);
      setStatus('✓ ' + (note || '登录成功') + '，正在同步你的歌单…');
      setTimeout(() => {
        const box = document.getElementById('musicAccount');
        if (box && box.scrollIntoView) {
          try { box.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { box.scrollIntoView(); }
        }
      }, 240);
      const res = await loadPlaylists(true);
      if (!state.loggedIn) return;
      if (res && res.error) setStatus('登录成功，但歌单同步失败：' + res.error + '（可点右上角 ↻ 重试）');
      else setStatus('✓ 登录成功，已同步 ' + state.playlists.length + ' 个歌单');
    }

    async function startLogin(channel) {
      stopPoll();
      stopBrowserPoll();
      state.channel = 3;
      const box = document.getElementById('qrBox');
      const tip = document.getElementById('qrTip');
      const browserPanel = document.getElementById('qrBrowser');
      if (!box) return;
      if (state.browserOpen) { state.browserOpen = false; api.browserLoginCancel(); }
      if (browserPanel) browserPanel.hidden = true;
      hideQrMask();
      box.innerHTML = '<div class="qr-loading">正在生成二维码...</div>';
      setLoginState('waiting', '正在生成新的登录二维码…');
      if (tip) tip.innerHTML = '请用<a href="https://music.163.com/" target="_blank" rel="noopener">网易云音乐 App</a>扫码，并在手机上确认登录。';
      const res = await api.loginQrKey(state.channel);
      if (!document.getElementById('qrLogin')) return;
      if (!res.key) {
        box.innerHTML = '<div class="qr-loading">二维码获取失败</div>';
        setLoginState('error', res.error || '二维码获取失败，请点「刷新二维码」重试');
        return;
      }
      box.innerHTML = '';
      if (window.QRCode) {
        new window.QRCode(box, { text: res.qrUrl, width: 190, height: 190, colorDark: '#332c26', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
      } else {
        box.innerHTML = '<div class="qr-loading">二维码组件未加载</div>';
        setLoginState('error', '二维码组件未加载');
        return;
      }
      setLoginState('waiting', '等待扫码…');
      let failures = 0;

      const schedule = ms => { state.pollTimer = setTimeout(poll, ms); };

      const poll = async () => {
        state.pollTimer = null;
        const r = await api.loginQrCheck(res.key, state.channel);
        // 还在弹窗里才继续处理（用户可能已关闭）
        if (!document.getElementById('qrLogin')) return;
        if (!r || !r.code) {
          failures += 1;
          if (failures >= 3) {
            setLoginState('error', (r && r.message) || '无法查询扫码状态，请点「刷新二维码」重试');
            return;
          }
          setLoginState('waiting', '网络波动，正在重试（' + failures + '/3）…');
          schedule(3000);
          return;
        }
        failures = 0;
        if (r.code === 801) {
          setLoginState('waiting', '等待扫码…');
          schedule(2200);
          return;
        }
        if (r.code === 802) {
          const who = r.nickname ? '「' + r.nickname + '」' : '你的账号';
          showQrMask('scanned', '已扫码', who + '，请在手机上确认');
          setLoginState('scanned', '已扫码' + (r.nickname ? '（' + r.nickname + '）' : '') + '，请在手机上点「确认登录」');
          schedule(1800);
          return;
        }
        if (r.code === 803) {
          if (r.loggedIn === false) {
            showQrMask('error', '未取到登录凭证', '正在改用浏览器窗口重新登录…');
            setLoginState('error', r.message || '登录成功但未取到凭证，正在改用浏览器窗口登录…');
            startBrowserFlow();
            return;
          }
          await doLoginSuccess(r.profile, '登录成功');
          return;
        }
        if (r.code === 800) {
          showQrMask('expired', '二维码已过期', '点下方「刷新二维码」重新获取');
          setLoginState('expired', '二维码已过期，请点「刷新二维码」');
          return;
        }
        if (r.code === 8821 || r.risk) {
          // 网易云账号级风控：接口扫码被拦截时，自动改用真实浏览器窗口打开官方登录页扫码
          setLoginState('waiting', '检测到扫码风控（8821），正在打开浏览器窗口…');
          setStatus('扫码被网易云风控拦截，已改用浏览器窗口扫码登录');
          startBrowserFlow();
          return;
        }
        showQrMask('error', '登录状态异常', r.message || '请刷新二维码重试');
        setLoginState('error', (r.message || '登录状态异常') + '（code ' + r.code + '），请刷新二维码重试');
      };
      schedule(1600);
    }

    function wait(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

    function stopPoll() {
      if (state.pollTimer) { clearTimeout(state.pollTimer); state.pollTimer = null; }
    }

    async function logout() {
      await api.logout();
      state.loggedIn = false;
      state.profile = null;
      state.playlists = [];
      state.likedIds = [];
      state.likedSongs = [];
      state.detailCache = {};
      state.activePlaylistId = '';
      state.view = 'playlists';
      state.plToken++;
      state.viewToken++;
      render();
      setStatus('已退出网易云账号。');
    }

    async function mount() {
      if (!enabled || !shell()) return;
      document.addEventListener('blog:musicchange', syncCurrent);
      window.addEventListener('message', function (e) {
        if (e.origin !== location.origin || !e.data || e.data.type !== 'frud:music-login') return;
        if (e.data.state === 'reopen' && document.getElementById('qrBrowserReopen')) startBrowserFlow();
      });
      const res = await api.loginStatus();
      state.loggedIn = !!res.loggedIn;
      state.profile = res.profile || null;
      render();
      if (res.expired) setStatus('网易云登录已过期，请重新扫码登录。');
      if (state.loggedIn) await loadPlaylists(false);
    }

    return { mount, state, openLogin, loadPlaylists };
  }

  window.BlogAccount = { initAccount };
})();
