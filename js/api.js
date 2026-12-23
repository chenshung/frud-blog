/*
 * 数据接口适配层
 * 前端所有数据读写都经过这里；后续接后端只需改 config.js 的 mode / apiBase / endpoints。
 */
(function () {
  'use strict';

  const LOCAL_NOTES_KEY = 'frudblog.notes.v1';

  function deepMerge(base, extra) {
    if (!extra || typeof extra !== 'object') return base;
    const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
    Object.keys(extra).forEach(key => {
      if (extra[key] && typeof extra[key] === 'object' && !Array.isArray(extra[key]) && out[key] && typeof out[key] === 'object') {
        out[key] = deepMerge(out[key], extra[key]);
      } else {
        out[key] = extra[key];
      }
    });
    return out;
  }

  function localContent() {
    if (window.BLOG_CONTENT) return window.BLOG_CONTENT;
    return null;
  }

  class BlogAPI {
    constructor(config) {
      this.config = config || window.BLOG_CONFIG || {};
      const requested = this.config.mode || 'auto';
      this.mode = requested === 'auto'
        ? (location.protocol === 'file:' ? 'local' : 'remote')
        : (requested === 'remote' ? 'remote' : 'local');
      this.remote = {};
    }

    url(path) {
      if (!path) return '';
      return (this.config.apiBase || '').replace(/\/$/, '') + '/' + String(path).replace(/^\//, '');
    }

    async request(path, options) {
      const opts = options || {};
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeout = opts.timeout || 8000;
      let timer = null;
      if (controller) timer = setTimeout(() => controller.abort(), timeout);
      try {
        const res = await fetch(this.url(path), Object.assign({
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          signal: controller ? controller.signal : undefined,
          headers: { 'Accept': 'application/json' }
        }, opts, controller ? { signal: controller.signal } : {}));
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const text = await res.text();
        return text ? JSON.parse(text) : {};
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    async loadConfigOverrides() {
      const url = this.config.overridesUrl;
      if (!url) return {};
      try {
        return await this.request(url, { timeout: 5000 });
      } catch (e) {
        return {};
      }
    }

    async loadContent() {
      const local = localContent() || {};
      if (this.mode === 'local') return local;
      try {
        const remote = await this.request(this.config.endpoints.content);
        this.remote.content = remote;
        return deepMerge(local, remote.content || remote);
      } catch (e) {
        return this.config.fallbackToLocal === false ? local : local;
      }
    }

    async loadInteractions() {
      const local = (localContent() || {}).interactions || {};
      if (this.mode === 'local') return local;
      try {
        const remote = await this.request(this.config.endpoints.interactions);
        this.remote.interactions = remote;
        const fromRemote = remote.interactions || remote;
        return deepMerge(local, fromRemote);
      } catch (e) {
        return local;
      }
    }

    localNotes() {
      let stored = [];
      try {
        stored = JSON.parse(localStorage.getItem(LOCAL_NOTES_KEY) || '[]');
      } catch (e) {
        stored = [];
      }
      const base = ((localContent() || {}).notes || []).slice();
      return stored.concat(base);
    }

    async loadNotes() {
      if (this.mode !== 'remote') return this.localNotes();
      try {
        const res = await this.request(this.config.endpoints.notes.list);
        const list = Array.isArray(res) ? res : (res.notes || []);
        return list.length ? list : this.localNotes();
      } catch (e) {
        return this.config.fallbackToLocal === false ? [] : this.localNotes();
      }
    }

    async createNote(note) {
      if (this.mode === 'remote') {
        try {
          const saved = await this.request(this.config.endpoints.notes.create, {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify(note)
          });
          return saved && saved.note ? saved.note : note;
        } catch (e) {
          if (this.config.fallbackToLocal === false) throw e;
        }
      }
      let stored = [];
      try {
        stored = JSON.parse(localStorage.getItem(LOCAL_NOTES_KEY) || '[]');
      } catch (e) {
        stored = [];
      }
      stored.unshift(note);
      try {
        localStorage.setItem(LOCAL_NOTES_KEY, JSON.stringify(stored.slice(0, 100)));
      } catch (e) { /* 隐私模式下忽略 */ }
      return note;
    }

    async searchMusic(keyword, limit) {
      const q = String(keyword || '').trim();
      if (!q) return [];
      if (this.mode !== 'remote') {
        const tracks = ((localContent() || {}).music || {}).tracks || [];
        return tracks.filter(t => (t.title + t.artist).toLowerCase().includes(q.toLowerCase()));
      }
      try {
        const path = this.config.endpoints.music.search + '?keyword=' + encodeURIComponent(q) + '&limit=' + (limit || 20);
        const res = await this.request(path, { timeout: 15000 });
        return res.songs || [];
      } catch (e) {
        return [];
      }
    }

    async getSongUrl(id) {
      if (!id || this.mode !== 'remote') return '';
      try {
        const res = await this.request(this.config.endpoints.music.url + '?id=' + encodeURIComponent(id), { timeout: 15000 });
        return res.url || '';
      } catch (e) {
        return '';
      }
    }

    async addTrack(track) {
      if (this.mode !== 'remote') return track;
      try {
        const res = await this.request(this.config.endpoints.music.tracks, {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify(track)
        });
        return res.track || track;
      } catch (e) {
        return track;
      }
    }

    searchEmbedUrl(songId) {
      return 'https://music.163.com/outchain/player?type=2&id=' + encodeURIComponent(songId) + '&auto=0&height=86';
    }

    buildEmbedUrl(music) {
      const cfg = this.config.music || {};
      const isSong = (cfg.embedType || music.embedType) === 'song';
      const id = isSong
        ? ((cfg.songId || music.songId) || '')
        : ((cfg.playlistId || music.playlistId) || '');
      if (!id) return '';
      const type = isSong ? 2 : 0;
      const height = isSong ? 86 : (cfg.embedHeight || music.embedHeight || 450);
      const auto = cfg.auto !== undefined ? cfg.auto : (music.auto || 0);
      return 'https://music.163.com/outchain/player?type=' + type + '&id=' + encodeURIComponent(id) + '&auto=' + auto + '&height=' + height;
    }

    async loadMusic() {
      const local = (localContent() || {}).music || {};
      const cfg = this.config.music || {};
      const mode = (cfg.mode || 'auto').toLowerCase();
      const embedUrl = this.buildEmbedUrl(local);

      if (mode === 'local') {
        return { source: 'local', tracks: local.tracks || [], embedUrl: '', playlistId: local.playlistId || '' };
      }
      if (mode === 'embed') {
        return { source: embedUrl ? 'embed' : 'local', tracks: local.tracks || [], embedUrl, playlistId: local.playlistId || '' };
      }

      if (mode === 'backend' || mode === 'auto') {
        try {
          const res = await this.request(this.config.endpoints.music.playlist, {
            timeout: cfg.backendTimeoutMs || 6000
          });
          const tracks = Array.isArray(res) ? res : (res.tracks || []);
          if (!tracks.length) throw new Error('empty playlist');
          return {
            source: 'backend',
            tracks: tracks,
            embedUrl: '',
            playlistId: res.playlistId || local.playlistId || ''
          };
        } catch (e) {
          if (mode === 'backend' && this.config.fallbackToLocal === false) {
            return { source: 'backend-error', tracks: [], embedUrl: '', playlistId: '' };
          }
          if (embedUrl) {
            return { source: 'embed', tracks: local.tracks || [], embedUrl, playlistId: local.playlistId || '' };
          }
          return { source: 'local', tracks: local.tracks || [], embedUrl: '', playlistId: local.playlistId || '' };
        }
      }

      return { source: 'local', tracks: local.tracks || [], embedUrl: '', playlistId: local.playlistId || '' };
    }

    async loadLyric(songId) {
      if (this.mode !== 'remote' || !songId) return null;
      try {
        return await this.request(this.config.endpoints.music.lyric + '?id=' + encodeURIComponent(songId), { timeout: 15000 });
      } catch (e) {
        return null;
      }
    }

    /* ---------- 网易云账号 ---------- */
    ne(path) { return '/api/blog/music/' + String(path).replace(/^\//, ''); }

    async loginQrKey(type) {
      if (this.mode !== 'remote') return { error: '需要后端模式' };
      try { return await this.request(this.ne('login/qr/key') + '?type=' + (type === 3 || type === '3' ? '3' : '1') + '&_=' + Date.now(), { timeout: 15000 }); }
      catch (e) { return { error: e.message || '获取二维码失败' }; }
    }

    async loginQrCheck(key, type) {
      if (this.mode !== 'remote') return { code: 0, message: '需要后端模式' };
      try {
        return await this.request(this.ne('login/qr/check') + '?key=' + encodeURIComponent(key) +
          '&type=' + (type === 3 || type === '3' ? '3' : '1') + '&_=' + Date.now(), { timeout: 15000 });
      } catch (e) { return { code: 0, message: e.message || '轮询失败' }; }
    }

    /* 浏览器窗口扫码登录：后端拉起独立浏览器窗口，扫码后自动取回凭证（无需手动复制 Cookie） */
    async browserLoginStart() {
      if (this.mode !== 'remote') return { ok: false, error: '需要后端模式' };
      try {
        return await this.request(this.ne('login/browser/start'), {
          method: 'POST',
          timeout: 25000,
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: '{}'
        });
      } catch (e) { return { ok: false, error: e.message || '打开登录窗口失败' }; }
    }

    async browserLoginStatus() {
      if (this.mode !== 'remote') return { state: 'idle', loggedIn: false };
      try { return await this.request(this.ne('login/browser/status') + '?_=' + Date.now(), { timeout: 6000 }); }
      catch (e) { return { state: 'waiting', loggedIn: false }; }
    }

    async browserLoginCancel() {
      if (this.mode !== 'remote') return { ok: true };
      try {
        return await this.request(this.ne('login/browser/cancel'), {
          method: 'POST',
          timeout: 6000,
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: '{}'
        });
      } catch (e) { return { ok: true }; }
    }

    async loginStatus() {
      if (this.mode !== 'remote') return { loggedIn: false };
      try { return await this.request(this.ne('login/status'), { timeout: 10000 }); }
      catch (e) { return { loggedIn: false }; }
    }

    async logout() {
      if (this.mode !== 'remote') return { ok: true };
      try {
        return await this.request(this.ne('login/logout'), {
          method: 'POST',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: '{}'
        });
      } catch (e) { return { ok: true }; }
    }

    async userPlaylists(uid) {
      if (this.mode !== 'remote') return { loggedIn: false, playlists: [] };
      try {
        return await this.request(this.ne('user/playlist') + (uid ? '?uid=' + encodeURIComponent(uid) : ''), { timeout: 12000 });
      } catch (e) {
        // 网络异常不等同于退出登录：保留会话，仅标记错误交给上层提示
        return { error: e.message || '获取歌单失败', playlists: [] };
      }
    }

    async userLiked(uid) {
      if (this.mode !== 'remote') return { ids: [] };
      try {
        return await this.request(this.ne('user/likelist') + (uid ? '?uid=' + encodeURIComponent(uid) : ''), { timeout: 12000 });
      } catch (e) { return { ids: [] }; }
    }

    async playlistDetail(id) {
      if (this.mode !== 'remote') return { songs: [] };
      try { return await this.request(this.ne('playlist/detail') + '?id=' + encodeURIComponent(id), { timeout: 15000 }); }
      catch (e) { return { songs: [], error: e.message || '获取歌单失败' }; }
    }

    async songsByIds(ids) {
      if (this.mode !== 'remote' || !ids.length) return { songs: [] };
      try { return await this.request(this.ne('songs') + '?ids=' + encodeURIComponent(ids.join(',')), { timeout: 15000 }); }
      catch (e) { return { songs: [] }; }
    }

    track(action, state) {
      if (this.mode !== 'remote' || !this.config.endpoints.track) return;
      try {
        fetch(this.url(this.config.endpoints.track), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, state, at: new Date().toISOString() })
        }).catch(() => {});
      } catch (e) { /* 忽略 */ }
    }
  }

  window.BlogAPI = BlogAPI;
})();
