/* Netease Cloud Music QR login + account music APIs for Cloudflare Workers.
 * Session cookies, QR polling state, and the device fingerprint live in KV;
 * no desktop browser process is required for QR login.
 */
import { eapiEncrypt } from './eapi-crypto';

export interface MusicEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  BLOG_DATA: KVNamespace;
}

const CONTENT_KEY = 'content:v1';
const MUSIC_QR_PREFIX = 'music:qr:';
const MUSIC_SESSION_PREFIX = 'music:session:';
const MUSIC_DEVICE_KEY = 'music:device:v1';
const MUSIC_LYRIC_PREFIX = 'music:lyric:';
const MUSIC_ALT_LYRIC_PREFIX = 'music:lyric:alt:';
const MUSIC_BROWSER_PREFIX = 'music:browser:';
const MUSIC_COOKIE_NAME = 'frud_music_sid';
const MUSIC_SESSION_TTL = 30 * 24 * 60 * 60;
const MUSIC_QR_TTL = 10 * 60;
const MUSIC_BROWSER_TTL = 5 * 60;
const LYRIC_CACHE_TTL = 6 * 60 * 60;
const ALT_LYRIC_CACHE_TTL = 7 * 24 * 60 * 60;
const EAPI_APPVER = '3.1.17.204416';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': 'https://chenshung.github.io',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization'
};

function json(value: unknown, status = 200, extra?: Record<string, string>): Response {
  const headers = new Headers(jsonHeaders);
  Object.entries(extra || {}).forEach(([k, v]) => headers.set(k, v));
  return new Response(JSON.stringify(value), { status, headers });
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

function readCookie(request: Request, name: string): string {
  const raw = request.headers.get('Cookie') || '';
  const match = raw.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

function setMusicSidCookie(sid: string, maxAge = MUSIC_SESSION_TTL): string {
  return `${MUSIC_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None`;
}

function extractSetCookie(response: Response): string {
  const list = typeof (response.headers as any).getSetCookie === 'function'
    ? (response.headers as any).getSetCookie() as string[]
    : [response.headers.get('set-cookie') || ''];
  return list.map(s => String(s).split(';')[0].trim()).filter(s => /^[^=\s]+=/.test(s)).join('; ');
}

function mergeCookies(...values: string[]): string {
  const map = new Map<string, string>();
  values.forEach(value => String(value || '').split(';').forEach(pair => {
    const item = pair.trim();
    const at = item.indexOf('=');
    if (at > 0) map.set(item.slice(0, at).trim(), item.slice(at + 1).trim());
  }));
  return Array.from(map, ([k, v]) => `${k}=${v}`).join('; ');
}

function musicUFromCookie(cookie: string): string {
  const match = String(cookie || '').match(/MUSIC_U=([^;,\s]+)/);
  return match ? match[1] : '';
}

function pickLoginCookie(body: any, response: Response): { musicU: string; cookie: string } {
  const bodyRaw = Array.isArray(body?.cookie) ? body.cookie.join('; ') : String(body?.cookie || '');
  const headerRaw = extractSetCookie(response);
  const musicU = musicUFromCookie(bodyRaw) || musicUFromCookie(headerRaw);
  if (!musicU) return { musicU: '', cookie: '' };
  return { musicU, cookie: [bodyRaw.trim(), headerRaw.trim()].filter(Boolean).join('; ') || `MUSIC_U=${musicU}` };
}

function msToTime(ms: number): string {
  const total = Math.max(0, Math.floor((ms || 0) / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

async function getDeviceId(env: MusicEnv): Promise<string> {
  const saved = await env.BLOG_DATA.get(MUSIC_DEVICE_KEY, 'json') as any;
  if (saved?.deviceId && /^[0-9a-f]{52}$/i.test(saved.deviceId)) return saved.deviceId.toLowerCase();
  const deviceId = randomHex(26);
  await env.BLOG_DATA.put(MUSIC_DEVICE_KEY, JSON.stringify({ deviceId, createdAt: Date.now() }));
  return deviceId;
}

async function musicFetch(pathOrUrl: string, cookie = '', timeoutMs = 12000): Promise<Response> {
  const url = /^https:\/\//.test(pathOrUrl) ? pathOrUrl : `https://music.163.com${pathOrUrl}`;
  const headers = new Headers({
    'User-Agent': BROWSER_UA,
    'Referer': 'https://music.163.com/',
    'Accept': 'application/json,text/plain,*/*'
  });
  if (cookie) headers.set('Cookie', cookie);
  return fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs), cf: { cacheTtl: 0, cacheEverything: false } } as RequestInit);
}

async function eapiPost(env: MusicEnv, apiPath: string, payload: Record<string, any>, cookie = ''): Promise<Response> {
  const deviceId = await getDeviceId(env);
  const body = {
    ...payload,
    header: JSON.stringify({
      os: 'pc', appver: EAPI_APPVER, osver: 'Microsoft Windows 10',
      clientver: EAPI_APPVER, deviceId,
      requestId: `${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`
    }),
    e_r: false
  };
  const headers = new Headers({
    'User-Agent': BROWSER_UA,
    'Referer': 'https://music.163.com/',
    'Origin': 'https://music.163.com',
    'Content-Type': 'application/x-www-form-urlencoded',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache',
    'Cookie': mergeCookies(cookie, 'os=pc', `appver=${EAPI_APPVER}`)
  });
  return fetch(`https://music.163.com${apiPath.replace('/api/', '/eapi/')}`, {
    method: 'POST', headers, body: `params=${eapiEncrypt(apiPath, body)}`,
    signal: AbortSignal.timeout(15000), cf: { cacheTtl: 0, cacheEverything: false }
  } as RequestInit);
}

async function warmNeteaseCookies(cookie = ''): Promise<string> {
  try {
    const r = await musicFetch('/', cookie, 10000);
    return mergeCookies(cookie, extractSetCookie(r));
  } catch { return cookie; }
}

async function loadContent(request: Request, env: MusicEnv): Promise<Record<string, any>> {
  const saved = await env.BLOG_DATA.get(CONTENT_KEY, 'json');
  if (saved && typeof saved === 'object') return saved as Record<string, any>;
  const response = await env.ASSETS.fetch(new Request(new URL('/data/content.json', request.url)));
  return response.ok ? await response.json() as Record<string, any> : {};
}

async function readSession(env: MusicEnv, sid: string): Promise<any | null> {
  if (!sid) return null;
  const saved = await env.BLOG_DATA.get(MUSIC_SESSION_PREFIX + sid, 'json') as any;
  if (!saved || !saved.savedAt || Date.now() - saved.savedAt > MUSIC_SESSION_TTL * 1000) {
    if (saved) await env.BLOG_DATA.delete(MUSIC_SESSION_PREFIX + sid);
    return null;
  }
  return saved;
}

async function writeSession(env: MusicEnv, sid: string, cookie: string, profile: any): Promise<any> {
  const session = { cookie, musicU: musicUFromCookie(cookie), profile: profile || null, savedAt: Date.now() };
  await env.BLOG_DATA.put(MUSIC_SESSION_PREFIX + sid, JSON.stringify(session), { expirationTtl: MUSIC_SESSION_TTL });
  return session;
}

function sessionCookie(session: any | null): string {
  if (!session) return '';
  return session.cookie || (session.musicU ? `MUSIC_U=${session.musicU}` : '');
}

async function accountProfile(cookie: string): Promise<any | null> {
  const musicU = musicUFromCookie(cookie);
  const attempts = [cookie, musicU ? `MUSIC_U=${musicU}` : ''].filter(Boolean);
  for (const c of attempts) {
    try {
      const r = await musicFetch('/api/w/nuser/account/get', c, 8000);
      if (!r.ok) continue;
      const body = await r.json() as any;
      if (body?.profile) return body.profile;
    } catch { /* try next */ }
  }
  return null;
}

/* ---------- Shared QR issuance & polling (inline + mirror-window fallback) ---------- */
async function issueQrKey(env: MusicEnv, request: Request): Promise<{ key: string; qrUrl: string; cookie: string; sid: string; error?: string }> {
  const sid = readCookie(request, MUSIC_COOKIE_NAME) || randomHex(18);
  try {
    const jar = await warmNeteaseCookies('');
    const upstream = await eapiPost(env, '/api/login/qrcode/unikey', { type: 3, noCheckToken: true }, jar);
    const body = await upstream.json() as any;
    if (!body?.unikey) return { key: '', qrUrl: '', cookie: jar, sid, error: body?.message || '获取二维码失败' };
    const cookie = mergeCookies(jar, extractSetCookie(upstream));
    const key = String(body.unikey);
    const qr = { sid, cookie, type: 3, createdAt: Date.now(), lastAt: 0, lastResult: null, polls: 0 };
    await env.BLOG_DATA.put(MUSIC_QR_PREFIX + key, JSON.stringify(qr), { expirationTtl: MUSIC_QR_TTL });
    return { key, qrUrl: `https://music.163.com/login?codekey=${encodeURIComponent(key)}`, cookie, sid };
  } catch (error: any) {
    return { key: '', qrUrl: '', cookie: '', sid, error: error?.message || '获取二维码失败' };
  }
}

async function pollQrState(env: MusicEnv, key: string, qr: any, request: Request): Promise<{ result: any; setCookie?: string }> {
  qr.polls = (qr.polls || 0) + 1;
  if (qr.lastResult && Date.now() - qr.lastAt < 900) return { result: qr.lastResult };
  qr.lastAt = Date.now();
  const sid = qr.sid || readCookie(request, MUSIC_COOKIE_NAME) || randomHex(18);
  const setCookie = setMusicSidCookie(sid);
  try {
    const upstream = await eapiPost(env, '/api/login/qrcode/client/login', { key, type: qr.type || 3, noCheckToken: true }, qr.cookie || '');
    const body = await upstream.json() as any;
    qr.cookie = mergeCookies(qr.cookie || '', extractSetCookie(upstream));
    const result: any = { code: body?.code, message: body?.message || '', type: qr.type || 3 };

    if (body?.code === 802) {
      result.nickname = body.nickname || '';
      result.avatarUrl = body.avatarUrl || '';
    }
    if (body?.code === 800) {
      await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + key);
    }
    if (body?.code === 8821 || body?.risk) {
      result.risk = true;
      result.rawMessage = body?.message || '';
      if (body?.verifyId || body?.verifyType || body?.verifyToken) {
        result.verify = { verifyId: body.verifyId || '', verifyType: body.verifyType || '', verifyToken: body.verifyToken || '' };
      }
      result.message = '扫码后被网易云风控拦截（8821）';
      await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + key);
    }
    if (body?.code === 803) {
      const picked = pickLoginCookie(body, upstream);
      const fullCookie = mergeCookies(qr.cookie || '', picked.cookie);
      if (picked.musicU) {
        const profile = body?.profile || await accountProfile(fullCookie);
        await writeSession(env, sid, fullCookie, profile);
        result.loggedIn = true;
        result.profile = profile;
        result.message = '登录成功';
      } else {
        result.loggedIn = false;
        result.message = '登录成功但未取到凭证，请重试';
      }
      await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + key);
      return { result, setCookie };
    }
    if (body?.code === 801 || body?.code === 802) {
      qr.lastResult = result;
      await env.BLOG_DATA.put(MUSIC_QR_PREFIX + key, JSON.stringify(qr), { expirationTtl: MUSIC_QR_TTL });
    }
    return { result, setCookie };
  } catch (error: any) {
    return { result: { code: 0, message: error?.message || '轮询失败' } };
  }
}

/* ---------- QR login & session APIs ---------- */
export async function handleMusicLogin(request: Request, env: MusicEnv, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith('/api/blog/music/login/')) return null;

  if (path === '/api/blog/music/login/qr/key' && method === 'GET') {
    const issued = await issueQrKey(env, request);
    return json({ key: issued.key, type: 3, qrUrl: issued.qrUrl, ...(issued.error ? { error: issued.error } : {}) }, 200, {
      'Set-Cookie': setMusicSidCookie(issued.sid)
    });
  }

  if (path === '/api/blog/music/login/qr/check' && method === 'GET') {
    const key = url.searchParams.get('key') || '';
    if (!key) return json({ code: 400, message: '缺少登录码' });
    // KV is eventually consistent across regions; fall back to an anonymous state
    // so a just-created key still gets the correct upstream 801/802/803 state.
    let qr = await env.BLOG_DATA.get(MUSIC_QR_PREFIX + key, 'json') as any;
    if (!qr || !qr.createdAt || Date.now() - qr.createdAt > MUSIC_QR_TTL * 1000) {
      qr = { sid: readCookie(request, MUSIC_COOKIE_NAME) || randomHex(18), cookie: '', type: 3, createdAt: Date.now(), lastAt: 0, lastResult: null, polls: 0 };
    }
    const polled = await pollQrState(env, key, qr, request);
    return json(polled.result, 200, polled.setCookie ? { 'Set-Cookie': polled.setCookie } : undefined);
  }

  if (path === '/api/blog/music/login/status' && method === 'GET') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    const session = await readSession(env, sid);
    if (!session) return json({ loggedIn: false, profile: null });
    try {
      const r = await musicFetch('/api/w/nuser/account/get', sessionCookie(session), 8000);
      const body = await r.json() as any;
      if (body?.profile) {
        await writeSession(env, sid, sessionCookie(session), body.profile);
        return json({ loggedIn: true, profile: body.profile });
      }
      if (body?.code === 200 && !body?.profile) {
        await env.BLOG_DATA.delete(MUSIC_SESSION_PREFIX + sid);
        return json({ loggedIn: false, profile: null, expired: true });
      }
      return json({ loggedIn: true, profile: session.profile || null });
    } catch {
      return json({ loggedIn: true, profile: session.profile || null, offline: true });
    }
  }

  if (path === '/api/blog/music/login/account' && method === 'GET') {
    const session = await readSession(env, readCookie(request, MUSIC_COOKIE_NAME));
    if (!session) return json({ loggedIn: false });
    return json({ loggedIn: true, profile: session.profile || null, savedAt: session.savedAt });
  }

  if (path === '/api/blog/music/login/logout' && method === 'POST') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    if (sid) await env.BLOG_DATA.delete(MUSIC_SESSION_PREFIX + sid);
    return json({ ok: true }, 200, { 'Set-Cookie': setMusicSidCookie('', 0) });
  }

  // Mirror-window fallback: opens our own large-QR window bound to the same
  // unikey. Workers need no desktop process, and no cookie is copied from
  // music.163.com; the App scan is verified through the same EAPI poll.
  if (path === '/api/blog/music/login/browser/start' && method === 'POST') {
    const issued = await issueQrKey(env, request);
    if (!issued.key) {
      return json({ ok: false, error: issued.error || '获取二维码失败' }, 200, { 'Set-Cookie': setMusicSidCookie(issued.sid) });
    }
    await env.BLOG_DATA.put(MUSIC_BROWSER_PREFIX + issued.sid, JSON.stringify({
      sid: issued.sid, key: issued.key, createdAt: Date.now(), state: 'waiting'
    }), { expirationTtl: MUSIC_BROWSER_TTL });
    return json({
      ok: true, mode: 'mirror', state: 'waiting', key: issued.key, qrUrl: issued.qrUrl,
      openUrl: `/qr-login.html?key=${encodeURIComponent(issued.key)}`, expiresIn: MUSIC_BROWSER_TTL
    }, 200, { 'Set-Cookie': setMusicSidCookie(issued.sid) });
  }
  if (path === '/api/blog/music/login/browser/status' && method === 'GET') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    const b = sid ? await env.BLOG_DATA.get(MUSIC_BROWSER_PREFIX + sid, 'json') as any : null;
    if (!b || !b.key || Date.now() - (b.createdAt || 0) > MUSIC_BROWSER_TTL * 1000) {
      return json({ state: 'expired', running: false, loggedIn: false, error: '扫码窗口已超时，请重新打开' });
    }
    const existing = await readSession(env, sid);
    if (existing) {
      await env.BLOG_DATA.delete(MUSIC_BROWSER_PREFIX + sid);
      return json({ state: 'success', running: false, loggedIn: true, profile: existing.profile || null });
    }
    let qr = await env.BLOG_DATA.get(MUSIC_QR_PREFIX + b.key, 'json') as any;
    if (!qr || !qr.createdAt || Date.now() - qr.createdAt > MUSIC_QR_TTL * 1000) {
      return json({ state: 'expired', running: false, loggedIn: false, error: '二维码已过期，请重新打开' });
    }
    const polled = await pollQrState(env, b.key, qr, request);
    const code = polled.result.code;
    if (polled.result.loggedIn) {
      await env.BLOG_DATA.delete(MUSIC_BROWSER_PREFIX + sid);
      return json({ state: 'success', running: false, loggedIn: true, profile: polled.result.profile || null }, 200,
        polled.setCookie ? { 'Set-Cookie': polled.setCookie } : undefined);
    }
    if (code === 802) {
      return json({ state: 'verifying', running: true, loggedIn: false,
        profile: { nickname: polled.result.nickname || '', avatarUrl: polled.result.avatarUrl || '' } });
    }
    if (code === 800 || code === 8821 || polled.result.risk) {
      await env.BLOG_DATA.delete(MUSIC_BROWSER_PREFIX + sid);
      return json({ state: 'expired', running: false, loggedIn: false, error: polled.result.message || '二维码已失效，请重新打开', code });
    }
    if (!code) return json({ state: 'error', running: false, loggedIn: false, error: polled.result.message || '查询扫码状态失败' });
    return json({ state: 'waiting', running: true, loggedIn: false });
  }
  if (path === '/api/blog/music/login/browser/cancel' && method === 'POST') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    const b = sid ? await env.BLOG_DATA.get(MUSIC_BROWSER_PREFIX + sid, 'json') as any : null;
    if (b?.key) await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + b.key);
    if (sid) await env.BLOG_DATA.delete(MUSIC_BROWSER_PREFIX + sid);
    return json({ ok: true });
  }
  return json({ ok: false, error: '网易云登录接口未找到' }, 404);
}

/* ---------- LRC parsing ---------- */
const CREDIT_RE = /^(?:作词|作曲|编曲|制作人|制作助理|制作协力|制作统筹|音乐总监|音乐统筹|乐队总监|和声编写|和声|配唱制作人|配唱|人声编辑|人声|录音师|录音工程|录音助理|录音棚|混音师|混音工程|混音助理|混音|母带工程|母带|吉他|贝斯|鼓|键盘|钢琴|弦乐|小提琴|中提琴|大提琴|长笛|小号|萨克斯|OP|SP|出品人|出品|总策划|策划|监制|总监制|企划|统筹|营销|推广|宣发|发行|版权|词|曲)\s*[:：]/i;
const TIME_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

function parseLrc(raw: string): { meta: string[]; lines: Array<{ time: number | null; text: string }> } {
  const meta: string[] = [];
  const seen = new Set<string>();
  const lines: Array<{ time: number | null; text: string }> = [];
  String(raw || '').split(/\r?\n/).forEach(line => {
    const s = line.trim();
    if (!s || /^\[[a-zA-Z#]+:[^\]]*\]$/.test(s)) return;
    const times: number[] = [];
    TIME_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TIME_RE.exec(s))) {
      const frac = m[3] ? Number((m[3] + '000').slice(0, 3)) / 1000 : 0;
      times.push(Number(m[1]) * 60 + Number(m[2]) + frac);
    }
    const text = s.replace(TIME_RE, '').trim();
    if (!text) return;
    if (!times.length) { lines.push({ time: null, text }); return; }
    if (CREDIT_RE.test(text)) {
      const credit = text.replace(/\s+/g, ' ');
      if (!seen.has(credit)) { seen.add(credit); meta.push(credit); }
      return;
    }
    times.forEach(t => lines.push({ time: Math.round(t * 100) / 100, text }));
  });
  const timed = lines.filter(l => l.time != null).sort((a, b) => (a.time || 0) - (b.time || 0));
  return { meta, lines: timed.concat(lines.filter(l => l.time == null)) };
}

/* ---------- Lyric backfill for uncollected / delisted songs ---------- */
function normalizeSongName(name: string): string {
  return String(name || '').toLowerCase()
    .replace(/[（(].*?[）)]/g, '')
    .replace(/[\s\-_'"`.,，。!！?？:：&/\\|]+/g, '')
    .trim();
}

async function fetchJsonSafe(url: string, cookie = '', timeout = 9000): Promise<any | null> {
  try {
    const r = await musicFetch(url, cookie, timeout);
    if (!r.ok) return null;
    return await r.json() as any;
  } catch { return null; }
}

async function backfillLyric(env: MusicEnv, id: string, title = '', artist = ''): Promise<any | null> {
  const cacheKey = MUSIC_ALT_LYRIC_PREFIX + (id || `${normalizeSongName(title)}|${normalizeSongName(artist)}`);
  const cached = await env.BLOG_DATA.get(cacheKey, 'json') as any;
  if (cached && cached.at && Date.now() - cached.at < ALT_LYRIC_CACHE_TTL * 1000) return cached.data;

  if (!title && /^\d+$/.test(id)) {
    const detail = await fetchJsonSafe(`/api/v3/song/detail?c=${encodeURIComponent(JSON.stringify([{ id: Number(id) }]))}`);
    const song = (detail?.songs || [])[0];
    title = song?.name || '';
    artist = (song?.ar || song?.artists || []).map((a: any) => a.name).join(' / ');
  }
  if (!title) return null;
  const wantedName = normalizeSongName(title);
  const wantedArtist = normalizeSongName(artist);

  // 1) The same song hosted under another (available) Netease ID
  const q = encodeURIComponent(`${title} ${artist}`.trim());
  const search = await fetchJsonSafe(`/api/search/get/web?s=${q}&type=1&offset=0&limit=8`);
  const candidates = ((search?.result || {}).songs || []).filter((s: any) => {
    if (normalizeSongName(s.name) !== wantedName) return false;
    const names = (s.artists || s.ar || []).map((x: any) => normalizeSongName(x.name)).filter(Boolean);
    return !wantedArtist || !names.length || names.some((na: string) => na === wantedArtist);
  }).slice(0, 4);
  for (const cand of candidates) {
    const altId = String(cand.id);
    if (altId === id) continue;
    const body = await fetchJsonSafe(`/api/song/lyric?id=${encodeURIComponent(altId)}&lv=1&kv=1&tv=-1`);
    const raw = (body?.lrc && body.lrc.lyric) || '';
    if (!raw.trim()) continue;
    const parsed = parseLrc(raw);
    if (!parsed.lines.length) continue;
    const data = {
      id, source: 'netease-alt', altId, altTitle: cand.name,
      lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
    };
    await env.BLOG_DATA.put(cacheKey, JSON.stringify({ at: Date.now(), data }), { expirationTtl: ALT_LYRIC_CACHE_TTL });
    return data;
  }

  // 2) LRCLIB exact artist + track lookup (public, no API key)
  if (artist) {
    const firstArtist = String(artist).split(' / ')[0].trim();
    const lrclib = await fetchJsonSafe(`https://lrclib.net/api/get?artist_name=${encodeURIComponent(firstArtist)}&track_name=${encodeURIComponent(title)}`);
    const raw = String((lrclib?.syncedLyrics || lrclib?.plainLyrics || '')).trim();
    if (raw && !lrclib?.instrumental) {
      const parsed = lrclib.syncedLyrics
        ? parseLrc(raw)
        : { meta: [], lines: raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ time: null as number | null, text })) };
      if (parsed.lines.length) {
        const data = {
          id, source: 'lrclib', altTitle: lrclib.trackName || title,
          lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
        };
        await env.BLOG_DATA.put(cacheKey, JSON.stringify({ at: Date.now(), data }), { expirationTtl: ALT_LYRIC_CACHE_TTL });
        return data;
      }
    }
  }

  // 3) LRCLIB title search (covers romanized artist names like "Lin You Jia")
  const found = await fetchJsonSafe(`https://lrclib.net/api/search?q=${encodeURIComponent(title)}`);
  if (Array.isArray(found)) {
    for (const item of found) {
      if (normalizeSongName(item?.trackName) !== wantedName || item?.instrumental) continue;
      const raw = String(item.syncedLyrics || item.plainLyrics || '').trim();
      if (!raw) continue;
      const parsed = item.syncedLyrics
        ? parseLrc(raw)
        : { meta: [], lines: raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ time: null as number | null, text })) };
      if (!parsed.lines.length) continue;
      const data = {
        id, source: 'lrclib', altTitle: item.trackName, altArtist: item.artistName,
        lyricMeta: parsed.meta, lines: parsed.lines, lyrics: parsed.lines.map(l => l.text)
      };
      await env.BLOG_DATA.put(cacheKey, JSON.stringify({ at: Date.now(), data }), { expirationTtl: ALT_LYRIC_CACHE_TTL });
      return data;
    }
  }
  return null;
}

async function fetchNeteaseLyric(env: MusicEnv, id: string, cookie: string, title = '', artist = ''): Promise<any> {
  const cached = await env.BLOG_DATA.get(MUSIC_LYRIC_PREFIX + id, 'json') as any;
  if (cached && cached.at && Date.now() - cached.at < LYRIC_CACHE_TTL * 1000) return cached.data;
  const apiUrl = `/api/song/lyric?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`;
  let body: any = null;
  try {
    const r = await musicFetch(apiUrl, cookie);
    if (r.ok) body = await r.json() as any;
  } catch { /* retry anonymous */ }
  if (!body || (!body.lrc && !body.tlyric)) {
    const r = await musicFetch(apiUrl);
    if (!r.ok) throw new Error(`歌词接口 HTTP ${r.status}`);
    body = await r.json() as any;
  }
  const raw = (body.lrc && body.lrc.lyric) || '';
  let data: any;
  if (!raw.trim()) {
    if (!body?.nolyric) {
      const backfilled = await backfillLyric(env, id, title, artist);
      if (backfilled) {
        await env.BLOG_DATA.put(MUSIC_LYRIC_PREFIX + id, JSON.stringify({ at: Date.now(), data: backfilled }), { expirationTtl: LYRIC_CACHE_TTL });
        return backfilled;
      }
    }
    data = { id, source: 'netease', lyricMeta: [], lines: [], lyrics: [], missing: true, message: body.nolyric ? '纯音乐，请欣赏' : '这首歌暂时没有歌词' };
  } else {
    const parsed = parseLrc(raw);
    const trans = new Map<number, string>();
    const tRaw = (body.tlyric && body.tlyric.lyric) || '';
    if (tRaw.trim()) {
      parseLrc(tRaw).lines.forEach(l => {
        if (l.time != null && l.text) {
          const key = Math.round(l.time * 100);
          if (!trans.has(key)) trans.set(key, l.text);
        }
      });
    }
    const lines = parsed.lines.map(l => {
      if (l.time == null) return l;
      const tr = trans.get(Math.round(l.time * 100));
      return tr && tr !== l.text ? { ...l, trans: tr } : l;
    });
    data = { id, source: 'netease', lyricMeta: parsed.meta, lines, lyrics: lines.map(l => l.text) };
  }
  if (!data.missing) {
    await env.BLOG_DATA.put(MUSIC_LYRIC_PREFIX + id, JSON.stringify({ at: Date.now(), data }), { expirationTtl: LYRIC_CACHE_TTL });
  }
  return data;
}

/* ---------- Account music APIs ---------- */
export async function handleMusicApi(request: Request, env: MusicEnv, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith('/api/blog/music/')) return null;

  const sid = readCookie(request, MUSIC_COOKIE_NAME);
  const session = await readSession(env, sid);
  const cookie = sessionCookie(session);

  if (path === '/api/blog/music/playlist' && method === 'GET') {
    const content = await loadContent(request, env);
    const music = content.music || {};
    return json({ source: 'backend', playlistId: music.playlistId || '', tracks: music.tracks || [] });
  }

  if (path === '/api/blog/music/user/playlist' && method === 'GET') {
    if (!session) return json({ loggedIn: false, playlists: [] });
    let uid = url.searchParams.get('uid') || String(session.profile?.userId || '');
    if (!uid) {
      const profile = await accountProfile(cookie);
      if (profile?.userId) {
        uid = String(profile.userId);
        session.profile = profile;
        await writeSession(env, sid, cookie, profile);
      }
    }
    if (!uid) return json({ loggedIn: true, playlists: [], error: '未获取到用户 ID' });
    try {
      const r = await musicFetch(`/api/user/playlist?uid=${encodeURIComponent(uid)}&limit=60&offset=0`, cookie, 10000);
      const body = await r.json() as any;
      if (body.code === 301 || body.code === 401 || body.code === 403) {
        return json({ loggedIn: false, playlists: [], error: body.message || body.msg || '登录凭证已失效' });
      }
      const playlists = (body.playlist || []).map((p: any) => ({
        id: String(p.id), name: p.name, cover: p.coverImgUrl || '',
        count: p.trackCount || 0, playCount: p.playCount || 0,
        specialType: p.specialType || 0, description: p.description || ''
      }));
      return json({ loggedIn: true, uid, playlists });
    } catch (e: any) {
      return json({ loggedIn: true, playlists: [], error: e?.message || '获取歌单失败' });
    }
  }

  if (path === '/api/blog/music/user/likelist' && method === 'GET') {
    if (!session) return json({ loggedIn: false, ids: [] });
    const uid = url.searchParams.get('uid') || String(session.profile?.userId || '');
    if (!uid) return json({ loggedIn: true, ids: [] });
    let ids: string[] = [];
    try {
      const r = await musicFetch(`/api/song/like/get?uid=${encodeURIComponent(uid)}`, cookie, 10000);
      const body = await r.json() as any;
      if (Array.isArray(body.ids)) ids = body.ids.map(String);
    } catch { /* fall through */ }
    if (!ids.length) {
      try {
        const r = await musicFetch(`/api/user/playlist?uid=${encodeURIComponent(uid)}&limit=60&offset=0`, cookie, 10000);
        const body = await r.json() as any;
        const liked = (body.playlist || []).find((p: any) => p.specialType === 5);
        if (liked) {
          const d = await musicFetch(`/api/playlist/detail?id=${liked.id}`, cookie, 12000);
          const dj = await d.json() as any;
          const pl = dj.playlist || dj.result || {};
          ids = (pl.trackIds || []).map((t: any) => String(t.id));
          if (!ids.length) ids = (pl.tracks || []).map((t: any) => String(t.id));
        }
      } catch { /* return empty */ }
    }
    return json({ loggedIn: true, ids });
  }

  if (path === '/api/blog/music/playlist/detail' && method === 'GET') {
    const id = url.searchParams.get('id') || '';
    if (!/^\d+$/.test(id)) return json({ songs: [] });
    try {
      const r = await musicFetch(`/api/playlist/detail?id=${encodeURIComponent(id)}`, cookie, 12000);
      const body = await r.json() as any;
      const pl = body.playlist || body.result || {};
      const songs = (pl.tracks || []).map((t: any) => ({
        id: String(t.id), title: t.name,
        artist: (t.artists || t.ar || []).map((a: any) => a.name).join(' / '),
        album: (t.album || t.al || {}).name || '',
        cover: (t.album || t.al || {}).picUrl || '',
        duration: msToTime(t.duration || t.dt || 0),
        neteaseId: String(t.id)
      }));
      return json({ id, name: pl.name || '', songs });
    } catch (e: any) {
      return json({ id, songs: [], error: e?.message || '获取歌单详情失败' });
    }
  }

  if (path === '/api/blog/music/songs' && method === 'GET') {
    const ids = (url.searchParams.get('ids') || '').split(',').filter(x => /^\d+$/.test(x)).slice(0, 60);
    if (!ids.length) return json({ songs: [] });
    try {
      const c = encodeURIComponent(JSON.stringify(ids.map(id => ({ id: Number(id) }))));
      const r = await musicFetch(`/api/v3/song/detail?c=${c}`, cookie, 12000);
      const body = await r.json() as any;
      const songs = (body.songs || []).map((s: any) => ({
        id: String(s.id), title: s.name,
        artist: (s.ar || s.artists || []).map((a: any) => a.name).join(' / '),
        album: (s.al || s.album || {}).name || '',
        cover: (s.al || s.album || {}).picUrl || '',
        duration: msToTime(s.dt || s.duration || 0),
        neteaseId: String(s.id)
      }));
      return json({ songs });
    } catch (e: any) {
      return json({ songs: [], error: e?.message || '获取歌曲失败' });
    }
  }

  if (path === '/api/blog/music/search' && method === 'GET') {
    const keyword = (url.searchParams.get('keyword') || '').trim();
    if (!keyword) return json({ songs: [] });
    try {
      const limit = Math.min(30, Number(url.searchParams.get('limit') || 20));
      const r = await musicFetch(`/api/search/get/web?s=${encodeURIComponent(keyword)}&type=1&offset=0&limit=${limit}`, cookie);
      const body = await r.json() as any;
      const mapSong = (s: any) => ({
        id: String(s.id), title: s.name,
        artist: (s.artists || s.ar || []).map((a: any) => a.name).join(' / '),
        album: (s.album || s.al || {}).name || '',
        cover: (s.album || s.al || {}).picUrl || '',
        duration: msToTime(s.duration || s.dt), fee: s.fee, neteaseId: String(s.id)
      });
      let songs = (((body.result || {}).songs) || []).map(mapSong);
      // Some Cloudflare egress IPs get an empty legacy search result; retry via
      // the signed EAPI search endpoint with the KV device fingerprint.
      if (!songs.length) {
        try {
          const er = await eapiPost(env, '/api/cloudsearch/pc', { s: keyword, type: 1, offset: 0, limit }, cookie);
          const eb = await er.json() as any;
          songs = ((eb?.result?.songs) || []).map(mapSong);
        } catch { /* keep empty result */ }
      }
      return json({ keyword, songs, ...(!songs.length && (body?.code || body?.message) ? { code: body.code, message: body.message } : {}) });
    } catch (e: any) {
      return json({ keyword, songs: [], error: e?.message || '搜索失败' });
    }
  }

  if ((path === '/api/blog/music/url' || path === '/api/blog/music/song/url') && method === 'GET') {
    const id = url.searchParams.get('id') || '';
    if (!/^\d+$/.test(id)) return json({ id, url: '' });
    try {
      const apiUrl = `/api/song/enhance/player/url?id=${id}&ids=${encodeURIComponent('[' + id + ']')}&br=320000`;
      const r = await musicFetch(apiUrl, cookie, 12000);
      const body = await r.json() as any;
      let songUrl = (((body.data || [])[0] || {}).url) || '';
      if (!songUrl) {
        const outer = `https://music.163.com/song/media/outer/url?id=${id}.mp3`;
        try {
          const check = await musicFetch(outer);
          if ((check.headers.get('content-type') || '').includes('audio')) songUrl = outer;
        } catch { /* outer unavailable */ }
      }
      return json({ id, url: songUrl, from: songUrl ? 'netease' : '' });
    } catch (e: any) {
      return json({ id, url: '', error: e?.message || '获取播放地址失败' });
    }
  }

  if (path === '/api/blog/music/lyric' && method === 'GET') {
    const id = (url.searchParams.get('id') || '').trim();
    if (!id && !(url.searchParams.get('title') || '').trim()) return json({ id, lyricMeta: [], lines: [], lyrics: [], missing: true });
    const content = await loadContent(request, env);
    const track = ((content.music && content.music.tracks) || []).find((t: any) =>
      (t.neteaseId && String(t.neteaseId) === id) ||
      (!t.neteaseId && ((t.id && String(t.id) === id) || (t.title && t.title === id))));
    if (track && Array.isArray(track.lyrics) && track.lyrics.length) {
      const lines = track.lyrics.map((l: any) => (typeof l === 'string' ? { time: null, text: l } : l)).filter((l: any) => l && l.text);
      return json({ id, source: 'local', lyricMeta: track.lyricMeta || [], lines, lyrics: lines.map((l: any) => l.text) });
    }
    const title = (url.searchParams.get('title') || '').trim() || (track && track.title) || '';
    const artist = (url.searchParams.get('artist') || '').trim() || (track && track.artist) || '';
    if (!/^\d+$/.test(id)) {
      if (!title) return json({ id, lyricMeta: [], lines: [], lyrics: [], missing: true });
      try {
        const found = await backfillLyric(env, '', title, artist);
        return json(found || { id, lyricMeta: [], lines: [], lyrics: [], missing: true });
      } catch (e: any) {
        return json({ id, lyricMeta: [], lines: [], lyrics: [], error: e?.message || '歌词补查失败' });
      }
    }
    try {
      return json(await fetchNeteaseLyric(env, id, cookie, title, artist));
    } catch (e: any) {
      return json({ id, lyricMeta: [], lines: [], lyrics: [], error: e?.message || '歌词获取失败' });
    }
  }

  if (path === '/api/blog/music/tracks' && method === 'POST') {
    let body: any = {};
    try { body = await request.json(); } catch { body = {}; }
    const content = await loadContent(request, env);
    content.music = content.music || {};
    content.music.tracks = content.music.tracks || [];
    const track = Object.assign({
      title: '未命名歌曲', artist: '', duration: '00:00',
      cover: 'assets/album.jpg', neteaseId: '', lyricMeta: [], lyrics: []
    }, body);
    content.music.tracks.unshift(track);
    await env.BLOG_DATA.put(CONTENT_KEY, JSON.stringify(content));
    return json({ ok: true, track }, 201);
  }

  if (path === '/api/blog/music/song' && method === 'POST') return json({ ok: true });
  return null;
}
