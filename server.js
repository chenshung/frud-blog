/*
 * Frud Blog 本地后端（零依赖，Node.js 18+）
 * 启动：node server.js
 * 访问：http://127.0.0.1:8787/
 * 后台：http://127.0.0.1:8787/admin.html
 * 数据：data/content.json（所有编辑自动写回该文件）
 */
'use strict';

const http = require('http');
const https = require('https');
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const docs = require('./docs.js');

const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, 'data', 'content.json');
const LOG_FILE = path.join(ROOT, 'data', 'track-log.jsonl');
const SESSION_FILE = path.join(ROOT, 'data', 'music-session.json');
const PORT = Number(process.env.PORT || 8787);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg'
};

function readContent() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    return {};
  }
}

function writeContent(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function send(res, code, data, type) {
  const body = type === 'text' ? String(data) : JSON.stringify(data);
  const origin = String((res.req && res.req.headers && res.req.headers.origin) || '');
  const trusted = /^https:\/\/(chenshung\.github\.io|wangcaiwork\.icu|www\.wangcaiwork\.icu)$/i.test(origin);
  const cors = trusted
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin' }
    : { 'Access-Control-Allow-Origin': '*' };
  res.writeHead(code, Object.assign({
    'Content-Type': type === 'text' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization'
  }, cors));
  res.end(body);
}

function readBody(req, maxBytes) {
  const limit = maxBytes || 4 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > limit) reject(new Error('body too large'));
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch (e) { reject(new Error('invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const hasVersion = /[?&]v=/.test(req.url || '');
    const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    const headers = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      'ETag': etag,
      'Cache-Control': ext === '.html' ? 'no-cache' : hasVersion ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'
    };
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { 'Cache-Control': headers['Cache-Control'], 'ETag': etag });
      return res.end();
    }
    // 视频需要 Range 支持：浏览器拖动进度与 Safari 起播都依赖 206 Partial Content
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m) {
        let start = m[1] === '' ? null : Number(m[1]);
        let end = m[2] === '' ? null : Number(m[2]);
        if (start === null && end !== null) { start = Math.max(0, stat.size - end); end = stat.size - 1; }
        if (start === null) start = 0;
        if (end === null || end >= stat.size) end = stat.size - 1;
        if (start > end || start >= stat.size) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + stat.size });
          return res.end();
        }
        res.writeHead(206, Object.assign({}, headers, {
          'Content-Range': 'bytes ' + start + '-' + end + '/' + stat.size,
          'Content-Length': end - start + 1
        }));
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
    }
    const compressible = new Set(['.html', '.css', '.js', '.json', '.svg', '.xml', '.txt', '.md']);
    const wantsGzip = req.method === 'GET' && stat.size > 1024
      && compressible.has(ext) && /\bgzip\b/i.test(req.headers['accept-encoding'] || '');
    if (wantsGzip) {
      res.writeHead(200, Object.assign({}, headers, {
        'Content-Encoding': 'gzip',
        'Vary': 'Accept-Encoding'
      }));
      return fs.createReadStream(file).pipe(zlib.createGzip({ level: 6 })).pipe(res);
    }
    res.writeHead(200, Object.assign({}, headers, { 'Content-Length': stat.size }));
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function newId(prefix) {
  return prefix + '-' + crypto.randomBytes(4).toString('hex');
}

/* ---------- 网易云登录态（仅本地存储 MUSIC_U，不存密码） ---------- */
const SESSION_TTL = 30 * 24 * 3600 * 1000;

function readSession() {
  try {
    const s = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
    if (!s.savedAt || Date.now() - s.savedAt > SESSION_TTL) return null;
    return s;
  } catch (e) { return null; }
}

function writeSession(musicU, profile, cookieHeader) {
  const s = {
    musicU: musicU,
    cookie: cookieHeader || ('MUSIC_U=' + musicU),
    profile: profile || null,
    savedAt: Date.now()
  };
  fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
  fs.writeFileSync(SESSION_FILE, JSON.stringify(s, null, 2), 'utf8');
  return s;
}

function clearSession() {
  try { fs.unlinkSync(SESSION_FILE); } catch (e) { /* 文件不存在 */ }
}

/* 从任意 cookie 串 / Set-Cookie 头里取出 MUSIC_U */
function extractMusicU(raw) {
  if (!raw) return '';
  const m = String(raw).match(/MUSIC_U=([^;,\s]+)/);
  return m ? m[1] : '';
}

/*
 * 803 成功响应取凭证：
 * 新版上游会把完整 cookie 串放在响应体 json.cookie 里，
 * 旧版则只在 Set-Cookie 头里下发，两边都要兼容。
 */
function collectSetCookie(headers) {
  try {
    const list = typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie') || ''];
    return (list || [])
      .map(s => String(s).split(';')[0].trim())
      .filter(s => /^[^=\s]+=/.test(s))
      .join('; ');
  } catch (e) { return ''; }
}

function pickLoginCookie(json, headers) {
  let bodyRaw = '';
  if (json && json.cookie) {
    bodyRaw = Array.isArray(json.cookie) ? json.cookie.join('; ') : String(json.cookie);
  }
  // Set-Cookie 头里带 Path/Expires/Max-Age 等属性，只保留 name=value 才能回传给上游
  const headerRaw = collectSetCookie(headers);
  const musicU = extractMusicU(bodyRaw) || extractMusicU(headerRaw);
  if (!musicU) return { musicU: '', cookie: '' };
  const combined = [bodyRaw.trim(), headerRaw.trim()].filter(Boolean).join('; ');
  return { musicU, cookie: combined || ('MUSIC_U=' + musicU) };
}

/* ---------- 网易云请求与 EAPI 客户端协议（type=3 桌面端扫码，带设备指纹） ---------- */
const EAPI_KEY = Buffer.from('e82ckenh8dichen8');
const EAPI_APPVER = '3.1.17.204416';
const DEVICE_FILE = path.join(ROOT, 'data', 'music-device.json');
const LOGIN_PROFILE_DIR = path.join(ROOT, 'data', 'music-login-profile');
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function neteaseFetch(url, timeout, cookie) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout || 12000);
  try {
    const headers = {
      'User-Agent': BROWSER_UA,
      'Referer': 'https://music.163.com/',
      'Accept': 'application/json,text/plain,*/*'
    };
    if (cookie) headers['Cookie'] = cookie;
    const res = await fetch(url, { signal: controller.signal, headers });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/* 稳定设备指纹：首次生成 52 位十六进制 deviceId 并长期复用 */
function getDeviceId() {
  try {
    const j = JSON.parse(fs.readFileSync(DEVICE_FILE, 'utf8'));
    if (j.deviceId && /^[0-9a-f]{52}$/i.test(j.deviceId)) return j.deviceId.toLowerCase();
  } catch (e) { /* 首次生成 */ }
  const deviceId = crypto.randomBytes(26).toString('hex');
  try {
    fs.mkdirSync(path.dirname(DEVICE_FILE), { recursive: true });
    fs.writeFileSync(DEVICE_FILE, JSON.stringify({ deviceId, createdAt: Date.now() }, null, 2), 'utf8');
  } catch (e) { /* 写入失败不影响本次使用 */ }
  return deviceId;
}

/* 合并 cookie 串（同名覆盖，只保留 name=value） */
function mergeCookieString() {
  const map = new Map();
  for (let i = 0; i < arguments.length; i++) {
    String(arguments[i] || '').split(';').forEach(function (pair) {
      const s = pair.trim();
      if (!s) return;
      const at = s.indexOf('=');
      if (at <= 0) return;
      map.set(s.slice(0, at).trim(), s.slice(at + 1).trim());
    });
  }
  return Array.from(map, function (kv) { return kv[0] + '=' + kv[1]; }).join('; ');
}

function eapiEncrypt(apiPath, obj) {
  const text = JSON.stringify(obj);
  const digest = crypto.createHash('md5').update('nobody' + apiPath + 'use' + text + 'md5forencrypt').digest('hex');
  const cipher = crypto.createCipheriv('aes-128-ecb', EAPI_KEY, null);
  const plain = apiPath + '-36cd479b6b5-' + text + '-36cd479b6b5-' + digest;
  return Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]).toString('hex').toUpperCase();
}

function eapiPost(apiPath, payload, cookie) {
  const body = Object.assign({}, payload, {
    header: JSON.stringify({
      os: 'pc',
      appver: EAPI_APPVER,
      osver: 'Microsoft Windows 10',
      clientver: EAPI_APPVER,
      deviceId: getDeviceId(),
      requestId: Date.now() + '_' + String(Math.floor(1000 + Math.random() * 9000))
    }),
    e_r: false
  });
  const headers = {
    'User-Agent': BROWSER_UA,
    'Referer': 'https://music.163.com/',
    'Origin': 'https://music.163.com',
    'Content-Type': 'application/x-www-form-urlencoded',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'Cookie': mergeCookieString(cookie || '', 'os=pc', 'appver=' + EAPI_APPVER)
  };
  return fetch('https://music.163.com' + apiPath.replace('/api/', '/eapi/'), {
    method: 'POST',
    headers: headers,
    body: 'params=' + eapiEncrypt(apiPath, body)
  });
}

/* 先访问一次官网拿到 NMTID / _ntes_nuid 等匿名 Cookie，再请求登录接口 */
async function warmNeteaseCookies(cookie) {
  let jar = cookie || '';
  try {
    const r = await neteaseFetch('https://music.163.com/', 10000, jar);
    jar = mergeCookieString(jar, collectSetCookie(r.headers));
  } catch (e) { /* 预热失败不阻断 */ }
  return jar;
}

/* ---------- 浏览器窗口扫码登录（真实浏览器，不复制 Cookie） ---------- */
const browserLogin = {
  state: 'idle', // idle | opening | waiting | verifying | success | closed | expired | error
  proc: null,
  ws: null,
  pollTimer: null,
  profile: null,
  error: '',
  intentional: false,
  startedAt: 0,
  mirrorKey: ''
};

function findLoginBrowser() {
  const local = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.BLOG_BROWSER_PATH,
    'C://Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C://Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C://Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C://Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    local ? path.join(local, 'Microsoft\\Edge\\Application\\msedge.exe') : '',
    local ? path.join(local, 'Google\\Chrome\\Application\\chrome.exe') : ''
  ].filter(Boolean);
  for (let i = 0; i < candidates.length; i++) {
    try { if (fs.existsSync(candidates[i])) return candidates[i]; } catch (e) { /* 忽略 */ }
  }
  return '';
}

function closeLoginBrowser() {
  const st = browserLogin;
  if (st.mirrorKey) {
    try { qrSessions.delete(st.mirrorKey); } catch (e) { /* 忽略 */ }
    st.mirrorKey = '';
  }
  if (st.pollTimer) { clearTimeout(st.pollTimer); st.pollTimer = null; }
  try { if (st.ws && st.ws.readyState === 1) st.ws.close(); } catch (e) { /* 忽略 */ }
  st.ws = null;
  const proc = st.proc;
  st.proc = null;
  if (proc && proc.exitCode === null && !proc.killed) {
    try {
      if (process.platform === 'win32' && proc.pid) {
        spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        proc.kill('SIGTERM');
      }
    } catch (e) { try { proc.kill(); } catch (e2) { /* 忽略 */ } }
  }
}

function waitForFile(file, timeoutMs) {
  return new Promise(function (resolve) {
    const t0 = Date.now();
    (function check() {
      try {
        if (fs.existsSync(file)) {
          const txt = fs.readFileSync(file, 'utf8').trim();
          if (txt) return resolve(txt);
        }
      } catch (e) { /* 忽略 */ }
      if (Date.now() - t0 > timeoutMs) return resolve('');
      setTimeout(check, 120);
    })();
  });
}

function waitForPortGone(port, timeoutMs) {
  return new Promise(function (resolve) {
    const t0 = Date.now();
    (function check() {
      if (Date.now() - t0 > timeoutMs) return resolve();
      fetch('http://127.0.0.1:' + port + '/json/version').then(function () {
        setTimeout(check, 150);
      }).catch(function () { resolve(); });
    })();
  });
}

function browserCookieHeader(cookies) {
  const now = Date.now() / 1000;
  const out = [];
  const seen = new Set();
  (cookies || []).forEach(function (c) {
    const domain = String(c.domain || '').replace(/^\./, '');
    if (!/(^|\.)music\.163\.com$/.test(domain) && !/(^|\.)163\.com$/.test(domain)) return;
    if (c.expires && c.expires > 0 && c.expires < now) return;
    if (seen.has(c.name)) return;
    seen.add(c.name);
    out.push(c.name + '=' + c.value);
  });
  return out.join('; ');
}

async function startBrowserLogin() {
  closeLoginBrowser();
  const st = browserLogin;
  st.state = 'opening';
  st.profile = null;
  st.error = '';
  st.intentional = false;
  st.startedAt = Date.now();

  const exe = findLoginBrowser();
  if (!exe) {
    // 无桌面浏览器（如 Linux 服务器）时回退到同会话的大二维码镜像窗口，
    // 与 Worker 的登录兜底保持一致，不需要复制 Cookie；出站偶发失败重试一次。
    let mirrored = null;
    for (let attempt = 0; attempt < 2 && !mirrored; attempt++) {
      try {
        const jar = await warmNeteaseCookies('');
        const up = await eapiPost('/api/login/qrcode/unikey', { type: 3, noCheckToken: true }, jar);
        const json = await up.json();
        if (json && json.unikey) {
          mirrored = { key: String(json.unikey), cookie: mergeCookieString(jar, collectSetCookie(up.headers)) };
        }
      } catch (e) { /* retry */ }
    }
    if (mirrored) {
      const key = mirrored.key;
      qrSessions.set(key, { cookie: mirrored.cookie, type: 3, at: Date.now(), lastAt: 0, lastResult: null, polls: 0 });
      st.mirrorKey = key;
      st.state = 'waiting';
      st.error = '';
      st.profile = null;
      st.startedAt = Date.now();
      return {
        ok: true, mode: 'mirror', state: 'waiting', key,
        qrUrl: 'https://music.163.com/login?codekey=' + encodeURIComponent(key),
        openUrl: '/qr-login.html?key=' + encodeURIComponent(key), expiresIn: 300
      };
    }
    st.state = 'error';
    st.error = '扫码窗口创建失败，网络波动请重试';
    return { ok: false, state: st.state, error: st.error };
  }
  try { fs.mkdirSync(LOGIN_PROFILE_DIR, { recursive: true }); } catch (e) { /* 忽略 */ }
  const portFile = path.join(LOGIN_PROFILE_DIR, 'DevToolsActivePort');
  try { fs.unlinkSync(portFile); } catch (e) { /* 文件不存在 */ }

  const args = [
    '--user-data-dir=' + LOGIN_PROFILE_DIR,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-extensions',
    '--disable-features=msEdgeFirstRunExperience,Translate',
    '--lang=zh-CN',
    '--window-size=1120,820',
    '--app=https://music.163.com/login?targetUrl=https%3A%2F%2Fmusic.163.com%2F'
  ];
  if (process.env.BLOG_LOGIN_HEADLESS === '1') args.unshift('--headless=new', '--mute-audio');

  let proc;
  try {
    proc = spawn(exe, args, { stdio: 'ignore', windowsHide: false });
  } catch (e) {
    st.state = 'error';
    st.error = '无法启动浏览器：' + (e.message || '未知错误');
    return { ok: false, state: st.state, error: st.error };
  }
  st.proc = proc;
  proc.on('error', function (err) {
    if (browserLogin.proc !== proc) return;
    browserLogin.state = 'error';
    browserLogin.error = '浏览器启动失败：' + (err.message || '未知错误');
  });
  proc.on('exit', function () {
    if (browserLogin.proc !== proc) return;
    browserLogin.proc = null;
    if (browserLogin.intentional) return;
    if (browserLogin.state !== 'success' && browserLogin.state !== 'error' && browserLogin.state !== 'expired') {
      browserLogin.state = 'closed';
      browserLogin.error = '登录窗口已关闭';
    }
    if (browserLogin.pollTimer) { clearTimeout(browserLogin.pollTimer); browserLogin.pollTimer = null; }
    try { if (browserLogin.ws) browserLogin.ws.close(); } catch (e) { /* 忽略 */ }
    browserLogin.ws = null;
  });

  const portText = await waitForFile(portFile, 15000);
  const port = parseInt(String(portText).split(/\r?\n/)[0], 10);
  if (!port || !(port > 0 && port < 65536)) {
    st.intentional = true;
    closeLoginBrowser();
    st.state = 'error';
    st.error = proc.exitCode !== null ? '登录窗口已关闭' : '浏览器启动超时，请重试';
    return { ok: false, state: st.state, error: st.error };
  }

  let pageUrl = '';
  for (let i = 0; i < 30; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      const page = list.find(function (t) { return t.type === 'page' && /music\.163\.com/.test(t.url || ''); }) || list.find(function (t) { return t.type === 'page' && t.webSocketDebuggerUrl; });
      if (page && page.webSocketDebuggerUrl) { pageUrl = page.webSocketDebuggerUrl; break; }
    } catch (e) { /* 页面还没起来 */ }
    await new Promise(function (r) { setTimeout(r, 200); });
  }
  if (!pageUrl) {
    st.intentional = true;
    closeLoginBrowser();
    st.state = 'error';
    st.error = '登录页面加载失败，请重试';
    return { ok: false, state: st.state, error: st.error };
  }

  let ws;
  try {
    ws = new WebSocket(pageUrl);
    await new Promise(function (resolve, reject) {
      const timer = setTimeout(function () { reject(new Error('连接登录窗口超时')); }, 8000);
      ws.addEventListener('open', function () { clearTimeout(timer); resolve(); });
      ws.addEventListener('error', function () { clearTimeout(timer); reject(new Error('连接登录窗口失败')); });
    });
  } catch (e) {
    st.intentional = true;
    closeLoginBrowser();
    st.state = 'error';
    st.error = e.message || '连接登录窗口失败';
    return { ok: false, state: st.state, error: st.error };
  }

  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', function (ev) {
    try {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message || 'CDP error'));
        else p.resolve(msg.result || {});
      }
    } catch (e) { /* 忽略无法解析的消息 */ }
  });
  ws.addEventListener('close', function () {
    pending.forEach(function (p) { p.reject(new Error('ws closed')); });
    pending.clear();
  });
  st.ws = ws;
  st.state = 'waiting';

  function cdp(method, params) {
    return new Promise(function (resolve, reject) {
      if (!st.ws || st.ws.readyState !== 1) return reject(new Error('ws closed'));
      const id = ++seq;
      const timer = setTimeout(function () { pending.delete(id); reject(new Error('cdp timeout')); }, 6000);
      pending.set(id, {
        resolve: function (v) { clearTimeout(timer); resolve(v); },
        reject: function (e) { clearTimeout(timer); reject(e); }
      });
      try { st.ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }
      catch (e) { clearTimeout(timer); pending.delete(id); reject(e); }
    });
  }
  try { await cdp('Network.enable', {}); } catch (e) { /* 个别内核可省略 */ }

  async function poll() {
    st.pollTimer = null;
    if (st.state === 'success' || st.state === 'closed' || st.state === 'error' || st.state === 'expired' || st.state === 'idle') return;
    if (Date.now() - st.startedAt > 5 * 60 * 1000) {
      st.intentional = true;
      closeLoginBrowser();
      st.state = 'expired';
      st.error = '登录窗口已超时，请重新打开';
      return;
    }
    try {
      const r = await cdp('Network.getAllCookies', {});
      const header = browserCookieHeader(r.cookies || []);
      const musicU = extractMusicU(header);
      if (musicU) {
        st.state = 'verifying';
        const acc = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, header);
        const aj = await acc.json();
        if (aj && aj.profile) {
          writeSession(musicU, aj.profile, header);
          st.state = 'success';
          st.profile = aj.profile;
          st.error = '';
          st.intentional = true;
          closeLoginBrowser();
          console.log('[netease] browser qr login ok uid=' + (aj.profile.userId || 'unknown'));
          return;
        }
        st.state = 'waiting';
      }
      st.pollTimer = setTimeout(poll, 1000);
    } catch (e) {
      st.pollTimer = setTimeout(poll, 1500);
    }
  }
  st.pollTimer = setTimeout(poll, 900);
  return { ok: true, state: st.state };
}

process.on('exit', function () { try { if (browserLogin.proc) closeLoginBrowser(); } catch (e) { /* 忽略 */ } });

/* 每个二维码一个登录会话：把 unikey 下发的 NMTID 等 Cookie 串到轮询里，并做最小轮询间隔 */
const qrSessions = new Map();
function sweepQrSessions() {
  const now = Date.now();
  for (const [key, v] of qrSessions) {
    if (now - (v.at || 0) > 10 * 60 * 1000) qrSessions.delete(key);
  }
}

function sessionCookieHeader() {
  const s = readSession();
  if (!s) return '';
  return s.cookie || (s.musicU ? 'MUSIC_U=' + s.musicU : '');
}

/* ---------- 歌词：LRC 解析 + 网易云歌词代理（内存缓存） ---------- */
const LYRIC_CACHE_TTL = 6 * 3600 * 1000;
const ALT_LYRIC_CACHE_TTL = 7 * 24 * 3600 * 1000;
const lyricCache = new Map();
const altLyricCache = new Map();
const LYRIC_CREDIT_RE = /^(?:作词|作曲|编曲|制作人|制作助理|制作协力|制作统筹|音乐总监|音乐统筹|乐队总监|和声编写|和声|配唱制作人|配唱|人声编辑|人声|录音师|录音工程|录音助理|录音棚|混音师|混音工程|混音助理|混音|母带工程|母带|吉他|贝斯|鼓|键盘|钢琴|弦乐|小提琴|中提琴|大提琴|长笛|小号|萨克斯|OP|SP|出品人|出品|总策划|策划|监制|总监制|企划|统筹|营销|推广|宣发|发行|版权|词|曲)\s*[:：]/i;
const LRC_TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

/* 解析 LRC：返回 metadata 与按时间排序的歌词行；同一句多时间戳会展开为多行 */
function parseLrc(raw) {
  const meta = [];
  const seenMeta = new Set();
  const lines = [];
  String(raw || '').split(/\r?\n/).forEach(function (line) {
    const s = String(line || '').trim();
    if (!s) return;
    // 跳过 [ti:..] [ar:..] [offset:..] 这类整行元数据
    if (/^\[[a-zA-Z#]+:[^\]]*\]$/.test(s)) return;
    const times = [];
    let m;
    LRC_TIME_RE.lastIndex = 0;
    while ((m = LRC_TIME_RE.exec(s))) {
      const frac = m[3] ? Number((m[3] + '000').slice(0, 3)) / 1000 : 0;
      times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
    }
    const text = s.replace(LRC_TIME_RE, '').trim();
    if (!text) return;
    if (!times.length) {
      lines.push({ time: null, text: text });
      return;
    }
    if (LYRIC_CREDIT_RE.test(text)) {
      const credit = text.replace(/\s+/g, ' ');
      if (!seenMeta.has(credit)) { seenMeta.add(credit); meta.push(credit); }
      return;
    }
    times.forEach(function (t) {
      lines.push({ time: Math.round(t * 100) / 100, text: text });
    });
  });
  // 带时间轴的行在前按时间排序；无时间轴的纯文本行保持原始顺序
  const timed = lines.filter(function (l) { return l.time != null; }).sort(function (a, b) { return a.time - b.time; });
  const plain = lines.filter(function (l) { return l.time == null; });
  return { meta: meta, lines: timed.concat(plain) };
}

function normalizeSongName(name) {
  return String(name || '').toLowerCase()
    .replace(/[（(].*?[）)]/g, '')
    .replace(/[\s\-_'"`.,，。!！?？:：&/\\|]+/g, '')
    .trim();
}

async function fetchJsonSafe(url, timeoutMs = 9000) {
  try {
    const up = await neteaseFetch(url, timeoutMs);
    if (!up.ok) return null;
    return await up.json();
  } catch (e) { return null; }
}

/* 下架 / 未收录歌词补查：先找网易云同曲其他版本，再查 LRCLIB 公开歌词库 */
async function backfillLyric(id, title, artist) {
  const cacheKey = id || (normalizeSongName(title) + '|' + normalizeSongName(artist));
  const hit = altLyricCache.get(cacheKey);
  if (hit && Date.now() - hit.at < ALT_LYRIC_CACHE_TTL) return hit.data;
  if (!title && /^\d+$/.test(id)) {
    const detail = await fetchJsonSafe('https://music.163.com/api/v3/song/detail?c=' +
      encodeURIComponent(JSON.stringify([{ id: Number(id) }])));
    const song = (detail && detail.songs && detail.songs[0]) || null;
    if (song) {
      title = song.name || '';
      artist = (song.ar || song.artists || []).map(a => a.name).join(' / ');
    }
  }
  if (!title) return null;
  const wantedName = normalizeSongName(title);
  const wantedArtist = normalizeSongName(artist);

  const q = encodeURIComponent((title + ' ' + artist).trim());
  const search = await fetchJsonSafe('https://music.163.com/api/search/get/web?s=' + q + '&type=1&offset=0&limit=8');
  const candidates = (((search && search.result && search.result.songs) || []).filter(s => {
    if (normalizeSongName(s.name) !== wantedName) return false;
    const names = (s.artists || s.ar || []).map(x => normalizeSongName(x.name)).filter(Boolean);
    return !wantedArtist || !names.length || names.some(na => na === wantedArtist);
  })).slice(0, 4);
  for (const cand of candidates) {
    const altId = String(cand.id);
    if (altId === id) continue;
    const body = await fetchJsonSafe('https://music.163.com/api/song/lyric?id=' + encodeURIComponent(altId) + '&lv=1&kv=1&tv=-1');
    const raw = (body && body.lrc && body.lrc.lyric) || '';
    if (!raw.trim()) continue;
    const parsed = parseLrc(raw);
    if (!parsed.lines.length) continue;
    const out = {
      id: id, source: 'netease-alt', altId: altId, altTitle: cand.name,
      lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
    };
    altLyricCache.set(cacheKey, { at: Date.now(), data: out });
    return out;
  }

  if (artist) {
    const firstArtist = String(artist).split(' / ')[0].trim();
    const lrclib = await fetchJsonSafe('https://lrclib.net/api/get?artist_name=' +
      encodeURIComponent(firstArtist) + '&track_name=' + encodeURIComponent(title));
    const raw = String((lrclib && (lrclib.syncedLyrics || lrclib.plainLyrics)) || '').trim();
    if (raw && lrclib && !lrclib.instrumental) {
      const parsed = lrclib.syncedLyrics
        ? parseLrc(raw)
        : { meta: [], lines: raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ time: null, text })) };
      if (parsed.lines.length) {
        const out = {
          id: id, source: 'lrclib', altTitle: lrclib.trackName || title,
          lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
        };
        altLyricCache.set(cacheKey, { at: Date.now(), data: out });
        return out;
      }
    }
  }

  // 3) LRCLIB title search (covers romanized artist names like "Lin You Jia")
  const found = await fetchJsonSafe('https://lrclib.net/api/search?q=' + encodeURIComponent(title));
  if (Array.isArray(found)) {
    for (const item of found) {
      if (normalizeSongName(item && item.trackName) !== wantedName || (item && item.instrumental)) continue;
      const raw = String((item && (item.syncedLyrics || item.plainLyrics)) || '').trim();
      if (!raw) continue;
      const parsed = item.syncedLyrics
        ? parseLrc(raw)
        : { meta: [], lines: raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ time: null, text })) };
      if (!parsed.lines.length) continue;
      const out = {
        id: id, source: 'lrclib', altTitle: item.trackName, altArtist: item.artistName,
        lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
      };
      altLyricCache.set(cacheKey, { at: Date.now(), data: out });
      return out;
    }
  }
  return null;
}

async function fetchNeteaseLyric(id, title, artist) {
  const hit = lyricCache.get(id);
  if (hit && Date.now() - hit.at < LYRIC_CACHE_TTL && !hit.data.missing) return hit.data;
  const apiUrl = 'https://music.163.com/api/song/lyric?id=' + encodeURIComponent(id) + '&lv=1&kv=1&tv=-1';
  let json = null;
  try {
    const up = await neteaseFetch(apiUrl, 12000, sessionCookieHeader());
    if (up.ok) json = await up.json();
  } catch (e) { /* 带登录态失败时再匿名重试 */ }
  if (!json || (!json.lrc && !json.tlyric)) {
    const up = await neteaseFetch(apiUrl, 12000);
    if (!up.ok) throw new Error('歌词接口 HTTP ' + up.status);
    json = await up.json();
  }
  const raw = (json.lrc && json.lrc.lyric) || '';
  if (!raw.trim()) {
    if (!json.nolyric) {
      const filled = await backfillLyric(id, title, artist);
      if (filled) {
        lyricCache.set(id, { at: Date.now(), data: filled });
        return filled;
      }
    }
    const out = {
      id: id, source: 'netease', lyricMeta: [], lines: [], lyrics: [], missing: true,
      message: json.nolyric ? '纯音乐，请欣赏' : '这首歌暂时没有歌词'
    };
    // 不缓存缺失结果，待同曲版本或歌词上架后可自动补回
    return out;
  }
  const parsed = parseLrc(raw);
  const transMap = new Map();
  const tRaw = (json.tlyric && json.tlyric.lyric) || '';
  if (tRaw.trim()) {
    parseLrc(tRaw).lines.forEach(function (l) {
      if (l.time != null && l.text) {
        const key = Math.round(l.time * 100);
        if (!transMap.has(key)) transMap.set(key, l.text);
      }
    });
  }
  const lines = parsed.lines.map(function (l) {
    if (l.time == null) return l;
    const tr = transMap.get(Math.round(l.time * 100));
    return tr && tr !== l.text ? { time: l.time, text: l.text, trans: tr } : l;
  });
  const out = {
    id: id, source: 'netease', lyricMeta: parsed.meta, lines: lines,
    lyrics: lines.map(function (l) { return l.text; })
  };
  lyricCache.set(id, { at: Date.now(), data: out });
  return out;
}

async function handleApi(req, res, pathname, query) {
  const method = req.method.toUpperCase();
  const data = readContent();

  if (pathname === '/api/health') return send(res, 200, { ok: true, time: new Date().toISOString() });

  // 知识专栏（本地归档的飞书笔记）：目录 / 单篇正文
  if (pathname.startsWith('/api/blog/docs') && docs.handleApi(req, res, pathname, query, send)) return;

  if (pathname === '/api/blog/config' && method === 'GET') {
    return send(res, 200, { music: (data.music && data.music.config) || {} });
  }

  // 后台上传图片（首屏主视觉等）：前端读成 dataURL 传上来，存到 assets/uploads/
  if (pathname === '/api/blog/upload' && method === 'POST') {
    try {
      const body = await readBody(req, 14 * 1024 * 1024);
      const m = /^data:(image\/(?:png|jpe?g|webp|gif|avif));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(body.dataUrl || ''));
      if (!m) return send(res, 400, { ok: false, error: '只支持 PNG / JPG / WebP / GIF / AVIF 图片' });
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > 10 * 1024 * 1024) return send(res, 400, { ok: false, error: '图片不能超过 10MB' });
      const ext = (m[1] === 'image/jpeg' || m[1] === 'image/jpg') ? '.jpg' : '.' + m[1].split('/')[1];
      const base = String(body.name || 'image').replace(/\.[^.]+$/, '').replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'image';
      const dir = path.join(ROOT, 'assets', 'uploads');
      fs.mkdirSync(dir, { recursive: true });
      const filename = base + '-' + Date.now().toString(36) + ext;
      fs.writeFileSync(path.join(dir, filename), buf);
      console.log('[upload] ' + filename + ' ' + Math.round(buf.length / 1024) + 'KB');
      return send(res, 200, { ok: true, url: 'assets/uploads/' + filename });
    } catch (e) {
      return send(res, 400, { ok: false, error: e.message || '上传失败' });
    }
  }

  if (pathname === '/api/blog/content') {
    if (method === 'GET') return send(res, 200, data);
    if (method === 'PUT') {
      const body = await readBody(req);
      writeContent(body);
      return send(res, 200, { ok: true, updatedAt: new Date().toISOString() });
    }
    if (method === 'PATCH') {
      const body = await readBody(req);
      Object.keys(body).forEach(k => { data[k] = body[k]; });
      writeContent(data);
      return send(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/blog/interactions') {
    if (method === 'GET') return send(res, 200, data.interactions || {});
    if (method === 'PUT' || method === 'PATCH') {
      const body = await readBody(req);
      data.interactions = Object.assign({}, data.interactions || {}, body.interactions || body);
      writeContent(data);
      return send(res, 200, { ok: true, interactions: data.interactions });
    }
  }

  if (pathname === '/api/blog/posts') {
    if (method === 'GET') return send(res, 200, { posts: data.posts || [] });
    if (method === 'POST') {
      const body = await readBody(req);
      const post = Object.assign({
        id: newId('p'),
        title: '未命名文章',
        desc: '',
        date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
        views: 0,
        tags: [],
        cover: '',
        coverSide: 'left',
        gradientText: '',
        body: ''
      }, body);
      post.id = body.id || post.id;
      data.posts = data.posts || [];
      data.posts.unshift(post);
      writeContent(data);
      return send(res, 201, { ok: true, post });
    }
  }

  const postMatch = pathname.match(/^\/api\/blog\/posts\/([^/]+)$/);
  if (postMatch) {
    const id = decodeURIComponent(postMatch[1]);
    const index = (data.posts || []).findIndex(p => p.id === id);
    if (method === 'GET') {
      return index >= 0 ? send(res, 200, data.posts[index]) : send(res, 404, { error: 'post not found' });
    }
    if (method === 'PUT') {
      if (index < 0) return send(res, 404, { error: 'post not found' });
      const body = await readBody(req);
      data.posts[index] = Object.assign({}, data.posts[index], body, { id });
      writeContent(data);
      return send(res, 200, { ok: true, post: data.posts[index] });
    }
    if (method === 'DELETE') {
      if (index < 0) return send(res, 404, { error: 'post not found' });
      data.posts.splice(index, 1);
      writeContent(data);
      return send(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/blog/notes') {
    if (method === 'GET') return send(res, 200, { notes: data.notes || [] });
    if (method === 'POST') {
      const body = await readBody(req);
      const note = Object.assign({
        author: '',
        text: '',
        date: new Date().toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '.'),
        tone: 'n' + (1 + Math.floor(Math.random() * 9)),
        doodle: '✿'
      }, body);
      data.notes = data.notes || [];
      data.notes.unshift(note);
      writeContent(data);
      return send(res, 201, { ok: true, note });
    }
  }

  const noteMatch = pathname.match(/^\/api\/blog\/notes\/([^/]+)$/);
  if (noteMatch && method === 'DELETE') {
    const i = Number(noteMatch[1]);
    if (Number.isInteger(i) && data.notes && data.notes[i]) {
      data.notes.splice(i, 1);
      writeContent(data);
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'note not found' });
  }

  function msToTime(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ---------- 登录与账号 ---------- */
  if (pathname === '/api/blog/music/login/qr/key' && method === 'GET') {
    try {
      sweepQrSessions();
      let jar = await warmNeteaseCookies('');
      const up = await eapiPost('/api/login/qrcode/unikey', { type: 3, noCheckToken: true }, jar);
      jar = mergeCookieString(jar, collectSetCookie(up.headers));
      const json = await up.json();
      if (!json.unikey) return send(res, 200, { error: json.message || '获取二维码失败', key: '' });
      qrSessions.set(json.unikey, {
        cookie: jar,
        type: 3,
        at: Date.now(),
        lastAt: 0,
        lastResult: null,
        polls: 0
      });
      return send(res, 200, { key: json.unikey, type: 3, qrUrl: 'https://music.163.com/login?codekey=' + json.unikey });
    } catch (e) {
      return send(res, 200, { error: e.message || '获取二维码失败', key: '' });
    }
  }

  if (pathname === '/api/blog/music/login/qr/check' && method === 'GET') {
    const key = query.get('key') || '';
    if (!key) return send(res, 200, { code: 400, message: '缺少登录码' });
    const qs = qrSessions.get(key) || { cookie: '', type: 3, at: Date.now(), lastAt: 0, lastResult: null, polls: 0 };
    qs.polls = (qs.polls || 0) + 1;
    // 同一二维码 900ms 内重复轮询直接复用上次结果，避免无效请求
    if (qs.lastResult && Date.now() - qs.lastAt < 900) return send(res, 200, qs.lastResult);
    qs.lastAt = Date.now();
    try {
      const up = await eapiPost('/api/login/qrcode/client/login', { key: key, type: 3, noCheckToken: true }, qs.cookie);
      const setCookie = collectSetCookie(up.headers);
      qs.cookie = mergeCookieString(qs.cookie, setCookie);
      const json = await up.json();
      const result = { code: json.code, message: json.message || '', type: 3 };
      if (json.code === 802) {
        result.nickname = json.nickname || '';
        result.avatarUrl = json.avatarUrl || '';
      }
      if (json.code === 803) {
        const bodyCookie = json && json.cookie ? (Array.isArray(json.cookie) ? json.cookie.join('; ') : String(json.cookie)) : '';
        const fullCookie = mergeCookieString(qs.cookie, bodyCookie);
        const musicU = extractMusicU(fullCookie);
        if (musicU) {
          let profile = null;
          try {
            const acc = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, fullCookie);
            const aj = await acc.json();
            profile = aj.profile || null;
          } catch (e) { /* 头像昵称获取失败不影响登录 */ }
          if (!profile) {
            try {
              const acc2 = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, 'MUSIC_U=' + musicU);
              const aj2 = await acc2.json();
              profile = aj2.profile || null;
            } catch (e) { /* 重试失败忽略 */ }
          }
          profile = profile || json.profile || null;
          writeSession(musicU, profile, fullCookie);
          result.loggedIn = true;
          result.profile = profile;
          result.message = '登录成功';
          console.log('[netease] qr login ok uid=' + (profile && profile.userId ? profile.userId : 'unknown'));
        } else {
          result.loggedIn = false;
          result.message = '登录成功但未取到凭证，请重试';
          console.warn('[netease] 803 without MUSIC_U; keys=' + Object.keys(json).join(','));
        }
        qrSessions.delete(key);
      }
      if (json.code === 800) qrSessions.delete(key);
      if (json.code === 8821) {
        result.risk = true;
        result.rawMessage = json.message || '';
        if (json.verifyId || json.verifyType || json.verifyToken) {
          result.verify = { verifyId: json.verifyId || '', verifyType: json.verifyType || '', verifyToken: json.verifyToken || '' };
        }
        result.message = '扫码后被网易云风控拦截（8821）';
        console.warn('[netease] qr risk 8821 polls=' + qs.polls + ' type=' + qs.type + ' keys=' + Object.keys(json).join(','));
        qrSessions.delete(key);
      }
      if (json.code === 801 || json.code === 802) qrSessions.set(key, qs);
      qs.lastResult = result;
      return send(res, 200, result);
    } catch (e) {
      return send(res, 200, { code: 0, message: e.message || '轮询失败' });
    }
  }

  /* ---------- 浏览器窗口扫码登录（8821 风控时的兜底，不复制 Cookie） ---------- */
  if (pathname === '/api/blog/music/login/browser/start' && method === 'POST') {
    try {
      const r = await startBrowserLogin();
      return send(res, 200, r);
    } catch (e) {
      return send(res, 200, { ok: false, state: 'error', error: e.message || '打开登录窗口失败' });
    }
  }

  if (pathname === '/api/blog/music/login/browser/status' && method === 'GET') {
    const st = browserLogin;
    if (st.mirrorKey) {
      if (Date.now() - st.startedAt > 5 * 60 * 1000) {
        st.state = 'expired'; st.mirrorKey = ''; st.error = '扫码窗口已超时，请重新打开';
      } else if (st.state === 'waiting' || st.state === 'verifying') {
        const key = st.mirrorKey;
        const qs = qrSessions.get(key) || { cookie: '', type: 3, at: Date.now(), lastAt: 0, lastResult: null, polls: 0 };
        try {
          const up = await eapiPost('/api/login/qrcode/client/login', { key, type: 3, noCheckToken: true }, qs.cookie);
          qs.cookie = mergeCookieString(qs.cookie, collectSetCookie(up.headers));
          const json = await up.json();
          if (json.code === 803) {
            const bodyCookie = json && json.cookie ? (Array.isArray(json.cookie) ? json.cookie.join('; ') : String(json.cookie)) : '';
            const fullCookie = mergeCookieString(qs.cookie, bodyCookie);
            const musicU = extractMusicU(fullCookie);
            if (musicU) {
              let profile = json.profile || null;
              if (!profile) {
                try {
                  const acc = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, fullCookie);
                  profile = (await acc.json()).profile || null;
                } catch (e) { /* 头像昵称失败不影响登录 */ }
              }
              writeSession(musicU, profile || json.profile || null, fullCookie);
              st.state = 'success'; st.profile = profile || json.profile || null; st.mirrorKey = ''; st.error = '';
            } else {
              st.state = 'error'; st.mirrorKey = ''; st.error = '登录成功但未取到凭证，请重试';
            }
            qrSessions.delete(key);
          } else if (json.code === 802) {
            st.state = 'verifying';
            qrSessions.set(key, qs);
          } else if (json.code === 800 || json.code === 8821) {
            st.state = 'expired'; st.mirrorKey = ''; st.error = json.message || '二维码已失效，请重新打开';
            qrSessions.delete(key);
          } else {
            qrSessions.set(key, qs);
          }
        } catch (e) { /* 网络波动，保持 waiting */ }
      }
      return send(res, 200, {
        state: st.state,
        running: st.state === 'waiting' || st.state === 'verifying',
        loggedIn: st.state === 'success',
        profile: st.profile || null,
        error: st.error || ''
      });
    }
    const alive = !!(st.proc && st.proc.exitCode === null);
    return send(res, 200, {
      state: st.state,
      running: alive && (st.state === 'opening' || st.state === 'waiting' || st.state === 'verifying'),
      loggedIn: st.state === 'success',
      profile: st.profile || null,
      error: st.error || ''
    });
  }

  if (pathname === '/api/blog/music/login/browser/cancel' && method === 'POST') {
    browserLogin.intentional = true;
    if (browserLogin.mirrorKey) {
      qrSessions.delete(browserLogin.mirrorKey);
      browserLogin.mirrorKey = '';
      browserLogin.state = 'idle';
      browserLogin.error = '';
      return send(res, 200, { ok: true });
    }
    closeLoginBrowser();
    browserLogin.state = 'idle';
    browserLogin.error = '';
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/blog/music/login/status' && method === 'GET') {
    const s = readSession();
    if (!s) return send(res, 200, { loggedIn: false, profile: null });
    try {
      const up = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, sessionCookieHeader());
      const json = await up.json();
      if (json.profile) {
        s.profile = json.profile;
        fs.writeFileSync(SESSION_FILE, JSON.stringify(s, null, 2), 'utf8');
        return send(res, 200, { loggedIn: true, profile: json.profile });
      }
      if (json.code === 200 && !json.profile) {
        // 凭证已过期 / 被风控失效，清理本地会话，让前端回到未登录态
        clearSession();
        return send(res, 200, { loggedIn: false, profile: null, expired: true });
      }
      return send(res, 200, { loggedIn: true, profile: s.profile });
    } catch (e) {
      return send(res, 200, { loggedIn: true, profile: s.profile, offline: true });
    }
  }

  if (pathname === '/api/blog/music/login/account' && method === 'GET') {
    const s = readSession();
    if (!s) return send(res, 200, { loggedIn: false });
    return send(res, 200, { loggedIn: true, profile: s.profile, savedAt: s.savedAt });
  }

  if (pathname === '/api/blog/music/login/logout' && method === 'POST') {
    clearSession();
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/blog/music/user/playlist' && method === 'GET') {
    const s = readSession();
    if (!s) return send(res, 200, { loggedIn: false, playlists: [] });
    const cookie = sessionCookieHeader();
    let uid = query.get('uid') || ((s.profile || {}).userId || '');
    if (!uid) {
      // 登录时没拿到资料的兜底：用会话 cookie 再查一次账号信息
      try {
        const acc = await neteaseFetch('https://music.163.com/api/w/nuser/account/get', 8000, cookie);
        const aj = await acc.json();
        if (aj.profile && aj.profile.userId) {
          uid = aj.profile.userId;
          s.profile = aj.profile;
          s.cookie = s.cookie || cookie;
          fs.writeFileSync(SESSION_FILE, JSON.stringify(s, null, 2), 'utf8');
        }
      } catch (e) { /* 忽略，走下方提示 */ }
    }
    if (!uid) return send(res, 200, { loggedIn: true, playlists: [], error: '未获取到用户 ID' });
    try {
      const up = await neteaseFetch('https://music.163.com/api/user/playlist?uid=' + encodeURIComponent(uid) + '&limit=60&offset=0', 10000, cookie);
      const json = await up.json();
      if (json.code === 301 || json.code === 401 || json.code === 403) {
        return send(res, 200, { loggedIn: false, playlists: [], error: json.message || json.msg || '登录凭证已失效' });
      }
      const playlists = (json.playlist || []).map(p => ({
        id: String(p.id),
        name: p.name,
        cover: p.coverImgUrl || '',
        count: p.trackCount || 0,
        playCount: p.playCount || 0,
        specialType: p.specialType || 0,
        description: p.description || ''
      }));
      return send(res, 200, { loggedIn: true, uid, playlists });
    } catch (e) {
      return send(res, 200, { loggedIn: true, playlists: [], error: e.message || '获取歌单失败' });
    }
  }

  if (pathname === '/api/blog/music/user/likelist' && method === 'GET') {
    const s = readSession();
    if (!s) return send(res, 200, { loggedIn: false, ids: [] });
    const cookie = sessionCookieHeader();
    const uid = query.get('uid') || ((s.profile || {}).userId || '');
    if (!uid) return send(res, 200, { loggedIn: true, ids: [] });
    let ids = [];
    try {
      const up = await neteaseFetch('https://music.163.com/api/song/like/get?uid=' + encodeURIComponent(uid), 10000);
      const json = await up.json();
      if (Array.isArray(json.ids)) ids = json.ids.map(String);
    } catch (e) { /* 走歌单回退 */ }
    if (!ids.length) {
      // 旧接口被风控时，从「我喜欢的音乐」歌单（specialType=5）的 trackIds 取
      try {
        const up = await neteaseFetch('https://music.163.com/api/user/playlist?uid=' + encodeURIComponent(uid) + '&limit=60&offset=0', 10000, cookie);
        const json = await up.json();
        const liked = (json.playlist || []).find(p => p.specialType === 5);
        if (liked) {
          const d = await neteaseFetch('https://music.163.com/api/playlist/detail?id=' + liked.id, 12000, cookie);
          const dj = await d.json();
          const pl = dj.playlist || dj.result || {};
          ids = (pl.trackIds || []).map(t => String(t.id));
          if (!ids.length) ids = (pl.tracks || []).map(t => String(t.id));
        }
      } catch (e) { /* 回退失败返回空 */ }
    }
    return send(res, 200, { loggedIn: true, ids });
  }

  if (pathname === '/api/blog/music/playlist/detail' && method === 'GET') {
    const id = query.get('id') || '';
    if (!/^\d+$/.test(id)) return send(res, 200, { songs: [] });
    try {
      const cookie = sessionCookieHeader();
      const up = await neteaseFetch('https://music.163.com/api/playlist/detail?id=' + id, 12000, cookie);
      const json = await up.json();
      const pl = json.playlist || json.result || {};
      const tracks = (pl.tracks || []).map(t => ({
        id: String(t.id),
        title: t.name,
        artist: (t.artists || t.ar || []).map(a => a.name).join(' / '),
        album: (t.album || t.al || {}).name || '',
        cover: (t.album || t.al || {}).picUrl || '',
        duration: msToTime(t.duration || (t.dt || 0)),
        neteaseId: String(t.id)
      }));
      return send(res, 200, { id, name: pl.name || '', songs: tracks });
    } catch (e) {
      return send(res, 200, { id, songs: [], error: e.message || '获取歌单详情失败' });
    }
  }

  if (pathname === '/api/blog/music/songs' && method === 'GET') {
    const ids = (query.get('ids') || '').split(',').filter(x => /^\d+$/.test(x)).slice(0, 60);
    if (!ids.length) return send(res, 200, { songs: [] });
    try {
      const cookie = sessionCookieHeader();
      // 旧 /api/song/detail?ids=[] 现在返回空，改走 v3 批量详情
      const c = encodeURIComponent(JSON.stringify(ids.map(id => ({ id: Number(id) }))));
      const up = await neteaseFetch('https://music.163.com/api/v3/song/detail?c=' + c, 12000, cookie);
      const json = await up.json();
      const songs = (json.songs || []).map(s => ({
        id: String(s.id),
        title: s.name,
        artist: (s.ar || s.artists || []).map(a => a.name).join(' / '),
        album: (s.al || s.album || {}).name || '',
        cover: (s.al || s.album || {}).picUrl || '',
        duration: msToTime(s.dt || s.duration || 0),
        neteaseId: String(s.id)
      }));
      return send(res, 200, { songs });
    } catch (e) {
      return send(res, 200, { songs: [], error: e.message || '获取歌曲失败' });
    }
  }

  if (pathname === '/api/blog/music/search' && method === 'GET') {
    const keyword = (query.get('keyword') || '').trim();
    if (!keyword) return send(res, 200, { songs: [] });
    try {
      const url = 'https://music.163.com/api/search/get/web?s=' + encodeURIComponent(keyword) +
        '&type=1&offset=0&limit=' + Math.min(30, Number(query.get('limit') || 20));
      const up = await neteaseFetch(url);
      const json = await up.json();
      const songs = (((json.result || {}).songs) || []).map(s => ({
        id: String(s.id),
        title: s.name,
        artist: (s.artists || []).map(a => a.name).join(' / '),
        album: (s.album || {}).name || '',
        cover: (s.album || {}).picUrl || '',
        duration: msToTime(s.duration),
        fee: s.fee,
        neteaseId: String(s.id)
      }));
      return send(res, 200, { keyword, songs });
    } catch (e) {
      return send(res, 200, { keyword, songs: [], error: e.message || '搜索失败' });
    }
  }

  if ((pathname === '/api/blog/music/url' || pathname === '/api/blog/music/song/url') && method === 'GET') {
    const id = query.get('id') || '';
    if (!/^\d+$/.test(id)) return send(res, 200, { id, url: '' });
    try {
      const apiUrl = 'https://music.163.com/api/song/enhance/player/url?id=' + id +
        '&ids=' + encodeURIComponent('[' + id + ']') + '&br=320000';
      const up = await neteaseFetch(apiUrl, 12000, sessionCookieHeader());
      const json = await up.json();
      let url = (((json.data || [])[0] || {}).url) || '';
      if (!url) {
        const outer = 'https://music.163.com/song/media/outer/url?id=' + id + '.mp3';
        try {
          const check = await neteaseFetch(outer);
          if ((check.headers.get('content-type') || '').includes('audio')) url = outer;
        } catch (e) { /* 外链不可用 */ }
      }
      return send(res, 200, { id, url, from: url ? 'netease' : '' });
    } catch (e) {
      return send(res, 200, { id, url: '', error: e.message || '获取播放地址失败' });
    }
  }

  if (pathname === '/api/blog/music/tracks' && method === 'POST') {
    const body = await readBody(req);
    data.music = data.music || {};
    data.music.tracks = data.music.tracks || [];
    const track = Object.assign({
      title: '未命名歌曲',
      artist: '',
      duration: '00:00',
      cover: 'assets/album.jpg',
      neteaseId: '',
      lyricMeta: [],
      lyrics: []
    }, body);
    data.music.tracks.unshift(track);
    writeContent(data);
    return send(res, 201, { ok: true, track });
  }

  if (pathname === '/api/blog/music/playlist' && method === 'GET') {
    const music = data.music || {};
    return send(res, 200, {
      source: 'backend',
      playlistId: music.playlistId || '',
      tracks: music.tracks || []
    });
  }

  if (pathname === '/api/blog/music/lyric' && method === 'GET') {
    const id = String(query.get('id') || '').trim();
    if (!id && !String(query.get('title') || '').trim()) return send(res, 200, { id, lyricMeta: [], lines: [], lyrics: [], missing: true });
    // 1) 本地曲目自带歌词优先（演示曲目）
    const tracks = (data.music && data.music.tracks) || [];
    const track = tracks.find(t => (t.neteaseId && String(t.neteaseId) === id) ||
      (!t.neteaseId && ((t.id && String(t.id) === id) || (t.title && t.title === id))));
    if (track && Array.isArray(track.lyrics) && track.lyrics.length) {
      const lines = track.lyrics.map(l => (typeof l === 'string' ? { time: null, text: l } : l))
        .filter(l => l && l.text);
      return send(res, 200, {
        id, source: 'local', lyricMeta: track.lyricMeta || [], lines,
        lyrics: lines.map(l => l.text)
      });
    }
    // 2) 网易云曲目：按 song id 取真实歌词；下架/未收录时走同曲与 LRCLIB 补查
    const title = String(query.get('title') || '').trim() || (track && track.title) || '';
    const artist = String(query.get('artist') || '').trim() || (track && track.artist) || '';
    if (!/^\d+$/.test(id)) {
      if (!title) return send(res, 200, { id, lyricMeta: [], lines: [], lyrics: [], missing: true });
      try {
        const filled = await backfillLyric('', title, artist);
        return send(res, 200, filled || { id, lyricMeta: [], lines: [], lyrics: [], missing: true });
      } catch (e) {
        return send(res, 200, { id, lyricMeta: [], lines: [], lyrics: [], error: e.message || '歌词补查失败' });
      }
    }
    try {
      const lyric = await fetchNeteaseLyric(id, title, artist);
      return send(res, 200, lyric);
    } catch (e) {
      return send(res, 200, { id, lyricMeta: [], lines: [], lyrics: [], error: e.message || '歌词获取失败' });
    }
  }

  if (pathname === '/api/blog/music/song' && method === 'POST') {
    return send(res, 200, { ok: true });
  }

  if (pathname === '/api/blog/interactions/track' && method === 'POST') {
    const body = await readBody(req);
    try {
      fs.appendFileSync(LOG_FILE, JSON.stringify({ at: new Date().toISOString(), ...body }) + '\n', 'utf8');
    } catch (e) { /* 忽略日志失败 */ }
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'api not found', path: pathname });
}

// 跑马雷达数据仓库：赛事数据存放于本地 data/marathon/*.json，由定时刷新脚本更新，
// 这里同源读取，前端不再跨域请求任何外部接口。
const MARATHON_STORE_DIR = path.join(ROOT, 'data', 'marathon');
const MARATHON_FILES = { events: 'events.json', status: 'status.json' };

async function readMarathonStore(kind) {
  const name = MARATHON_FILES[kind];
  if (!name) return null;
  const file = path.join(MARATHON_STORE_DIR, name);
  try {
    const stat = await fs.promises.stat(file);
    const raw = await fs.promises.readFile(file, 'utf8');
    return { data: JSON.parse(raw), mtime: stat.mtimeMs };
  } catch (error) {
    console.error('[marathon store]', kind, error.message);
    return null;
  }
}

async function serveMarathonStore(req, res, kind) {
  const hit = await readMarathonStore(kind);
  if (!hit) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ error: '赛事数据仓库为空，请稍后重试' }));
  }
  const body = JSON.stringify(hit.data);
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    'X-Marathon-Source': 'local-store',
    'X-Marathon-Updated-At': new Date(hit.mtime).toISOString()
  });
  return res.end(req.method === 'HEAD' ? undefined : body);
}

async function handleMarathonApi(req, res, url) {
  const suffix = (url.pathname.replace(/^\/api\/marathon(?=\/|$)/, '') || '/events').replace(/\/+$/, '') || '/events';
  const method = req.method || 'GET';
  // 前端探测接口：GET /api/marathon/events、/api/marathon/status；旧前端也会请求 /api/marathon/api/events
  if (suffix === '/events' || suffix === '/api/events') {
    if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
    return serveMarathonStore(req, res, 'events');
  }
  if (suffix === '/status' || suffix === '/api/status') {
    if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'method not allowed' });
    return serveMarathonStore(req, res, 'status');
  }
  // 采集端只在境外可控环境运行；站内「更新赛事信息」改为重新读取服务器上的最新仓库，
  // 返回最近一次采集状态（finishedAt 均为真实采集时间），前端随后会重新拉取 events。
  if ((suffix === '/refresh' || suffix === '/api/refresh') && method === 'POST') {
    const hit = await readMarathonStore('status');
    if (!hit) return send(res, 503, { error: '赛事采集服务暂不可用，请稍后重试' });
    return send(res, 200, Object.assign({}, hit.data, { servedFrom: 'local-store' }));
  }
  // 城市配图：站内已内置本地图片，这里返回空映射让前端直接走本地回退。
  if ((suffix === '/city-images' || suffix === '/api/city-images') && (method === 'GET' || method === 'HEAD')) {
    return send(res, 200, {});
  }
  return send(res, 404, { error: 'marathon api not found', path: url.pathname });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  try {
    if (pathname === '/marathon' || pathname === '/marathon/') {
      res.writeHead(302, { Location: '/marathon/index.html' + url.search, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (pathname === '/study' || pathname === '/study/') {
      // 相对 Location：兼容 /blog/study/ 子路径反代
      const loc = pathname.endsWith('/') ? 'index.html' + url.search : '/study/index.html' + url.search;
      res.writeHead(302, { Location: loc, 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (pathname === '/api/marathon' || pathname.startsWith('/api/marathon/')) return await handleMarathonApi(req, res, url);
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname, url.searchParams);
    // 知识专栏配图（长缓存）
    if (pathname.startsWith('/docs-img/')) return docs.serveImage(req, res, pathname.slice('/docs-img/'.length));
    return serveStatic(req, res, pathname);
  } catch (e) {
    console.error('[server]', e);
    return send(res, 500, { error: e.message || 'internal error' });
  }
});

server.listen(PORT, () => {
  try { const w = docs.warm(); if (w) console.log('[docs] 知识专栏已索引：' + w.count + ' 篇 / ' + w.chapters + ' 个章节'); }
  catch (e) { console.log('[docs] 索引失败：' + e.message); }
  console.log('Frud Blog backend running at http://127.0.0.1:' + PORT);
  console.log('Admin console: http://127.0.0.1:' + PORT + '/admin.html');
});
