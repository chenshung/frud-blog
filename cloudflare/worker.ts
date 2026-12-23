const MARATHON_API = 'https://marathon-radar-api.marathon-radar.workers.dev';
const CONTENT_KEY = 'content:v1';
const TRACK_KEY = 'track-log:v1';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  BLOG_DATA: KVNamespace;
}

type BlogContent = Record<string, any>;
type VideoPart = { path: string; offset: number; size: number };
type VideoEntry = { size: number; parts: VideoPart[] };

let videoManifestPromise: Promise<Record<string, VideoEntry> | null> | null = null;

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  // GitHub Pages is the public static mirror. Reflecting this one trusted
  // origin keeps credentialed requests valid while the main Worker remains
  // same-origin.
  'Access-Control-Allow-Origin': 'https://chenshung.github.io',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: jsonHeaders });
}

/* ---------- 网易云扫码登录（Worker 兼容实现） ----------
 * 本地 Node 服务可以启动独立浏览器并复用浏览器 Cookie，Worker 没有桌面浏览器能力。
 * 网易云二维码接口本身支持普通 HTTPS 请求，因此云端走二维码接口，并把短期会话放在 KV。
 */
const MUSIC_QR_PREFIX = 'music:qr:';
const MUSIC_SESSION_PREFIX = 'music:session:';
const MUSIC_COOKIE_NAME = 'frud_music_sid';
const MUSIC_SESSION_TTL = 30 * 24 * 60 * 60;
const MUSIC_QR_TTL = 10 * 60;

function responseJson(value: unknown, status = 200, extra?: Record<string, string>): Response {
  const headers = new Headers(jsonHeaders);
  Object.entries(extra || {}).forEach(([key, val]) => headers.set(key, val));
  return new Response(JSON.stringify(value), { status, headers });
}

function randomToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function readCookie(request: Request, name: string): string {
  const raw = request.headers.get('Cookie') || '';
  const match = raw.match(new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&') + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : '';
}

function setMusicSidCookie(sid: string, maxAge = MUSIC_SESSION_TTL): string {
  return `${MUSIC_COOKIE_NAME}=${encodeURIComponent(sid)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None`;
}

function extractSetCookie(response: Response): string {
  // Cloudflare currently exposes the first Set-Cookie value through get(). The QR
  // endpoint normally sends one cookie, and only name=value pairs are forwarded.
  const raw = response.headers.get('set-cookie') || '';
  return raw.split(/,(?=[^;,=\s]+\s*=)/).map(item => item.split(';')[0].trim())
    .filter(item => /^[^=\s]+=/.test(item)).join('; ');
}

function mergeMusicCookies(...values: string[]): string {
  const map = new Map<string, string>();
  values.forEach(value => String(value || '').split(';').forEach(pair => {
    const item = pair.trim();
    const at = item.indexOf('=');
    if (at > 0) map.set(item.slice(0, at).trim(), item.slice(at + 1).trim());
  }));
  return Array.from(map, ([key, value]) => `${key}=${value}`).join('; ');
}

function musicUFromCookie(cookie: string): string {
  const match = String(cookie || '').match(/(?:^|;\s*)MUSIC_U=([^;]+)/);
  return match ? match[1] : '';
}

async function musicUpstream(path: string, cookie = ''): Promise<Response> {
  const headers = new Headers({
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
    'Referer': 'https://music.163.com/',
    'Origin': 'https://music.163.com',
    'Accept': 'application/json, text/plain, */*',
    'Cache-Control': 'no-cache',
  });
  if (cookie) headers.set('Cookie', cookie);
  return fetch(`https://music.163.com${path}`, { headers, cf: { cacheTtl: 0, cacheEverything: false } });
}

async function readMusicSession(env: Env, sid: string): Promise<any | null> {
  if (!sid) return null;
  const saved = await env.BLOG_DATA.get(MUSIC_SESSION_PREFIX + sid, 'json') as any;
  if (!saved || !saved.savedAt || Date.now() - saved.savedAt > MUSIC_SESSION_TTL * 1000) {
    if (saved) await env.BLOG_DATA.delete(MUSIC_SESSION_PREFIX + sid);
    return null;
  }
  return saved;
}

async function writeMusicSession(env: Env, sid: string, cookie: string, profile: any): Promise<any> {
  const session = { cookie, musicU: musicUFromCookie(cookie), profile: profile || null, savedAt: Date.now() };
  await env.BLOG_DATA.put(MUSIC_SESSION_PREFIX + sid, JSON.stringify(session), { expirationTtl: MUSIC_SESSION_TTL });
  return session;
}

async function handleMusicLogin(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith('/api/blog/music/login/')) return null;

  if (path === '/api/blog/music/login/qr/key' && method === 'GET') {
    try {
      const upstream = await musicUpstream(`/api/login/qrcode/unikey?type=3&noCheckToken=true&_=${Date.now()}`);
      const body = await upstream.json() as any;
      if (!body?.unikey) return responseJson({ error: body?.message || '获取二维码失败', key: '' }, 200);
      const sid = readCookie(request, MUSIC_COOKIE_NAME) || randomToken();
      const cookie = extractSetCookie(upstream);
      await env.BLOG_DATA.put(MUSIC_QR_PREFIX + body.unikey, JSON.stringify({ sid, cookie, createdAt: Date.now() }), { expirationTtl: MUSIC_QR_TTL });
      return responseJson({ key: body.unikey, type: 3, qrUrl: `https://music.163.com/login?codekey=${encodeURIComponent(body.unikey)}` }, 200, {
        'Set-Cookie': setMusicSidCookie(sid),
      });
    } catch (error: any) {
      return responseJson({ error: error?.message || '获取二维码失败', key: '' }, 200);
    }
  }

  if (path === '/api/blog/music/login/qr/check' && method === 'GET') {
    const key = url.searchParams.get('key') || '';
    if (!key) return responseJson({ code: 400, message: '缺少登录码' });
    // KV is eventually consistent across Worker regions. The upstream endpoint
    // already validates the key, so a just-created key may be checked without a
    // local record and still return the correct 801/802/803 state.
    const savedQr = await env.BLOG_DATA.get(MUSIC_QR_PREFIX + key, 'json') as any;
    const qr = savedQr && savedQr.createdAt && Date.now() - savedQr.createdAt <= MUSIC_QR_TTL * 1000
      ? savedQr
      : { sid: readCookie(request, MUSIC_COOKIE_NAME) || randomToken(), cookie: '', createdAt: Date.now() };
    try {
      const upstream = await musicUpstream(`/api/login/qrcode/client/login?key=${encodeURIComponent(key)}&type=3&noCheckToken=true&_=${Date.now()}`, qr.cookie || '');
      const body = await upstream.json() as any;
      const bodyCookie = Array.isArray(body?.cookie) ? body.cookie.join('; ') : String(body?.cookie || '');
      const cookie = mergeMusicCookies(qr.cookie || '', extractSetCookie(upstream), bodyCookie);
      if (cookie !== (qr.cookie || '')) {
        qr.cookie = cookie;
        await env.BLOG_DATA.put(MUSIC_QR_PREFIX + key, JSON.stringify(qr), { expirationTtl: MUSIC_QR_TTL });
      }
      const result: any = { code: body?.code, message: body?.message || '', type: 3 };
      if (body?.code === 802) {
        result.nickname = body.nickname || '';
        result.avatarUrl = body.avatarUrl || '';
      }
      if (body?.code === 803) {
        const sid = qr.sid || readCookie(request, MUSIC_COOKIE_NAME) || randomToken();
        const musicU = musicUFromCookie(cookie);
        let profile = body?.profile || null;
        if (musicU && !profile) {
          try {
            const account = await musicUpstream('/api/w/nuser/account/get', cookie);
            const accountBody = await account.json() as any;
            profile = accountBody?.profile || null;
          } catch (_) { /* 登录成功不应因头像接口失败而失败 */ }
        }
        if (musicU) {
          await writeMusicSession(env, sid, cookie, profile);
          result.loggedIn = true;
          result.profile = profile;
          result.message = '登录成功';
        } else {
          result.loggedIn = false;
          result.message = '登录成功但未取到凭证，请重试';
        }
        await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + key);
        return responseJson(result, 200, { 'Set-Cookie': setMusicSidCookie(sid) });
      }
      if (body?.code === 800) await env.BLOG_DATA.delete(MUSIC_QR_PREFIX + key);
      return responseJson(result, 200, { 'Set-Cookie': setMusicSidCookie(qr.sid || readCookie(request, MUSIC_COOKIE_NAME) || randomToken()) });
    } catch (error: any) {
      return responseJson({ code: 0, message: error?.message || '轮询失败', type: 3 });
    }
  }

  if (path === '/api/blog/music/login/status' && method === 'GET') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    const session = await readMusicSession(env, sid);
    if (!session) return responseJson({ loggedIn: false, profile: null });
    return responseJson({ loggedIn: true, profile: session.profile || null });
  }

  if (path === '/api/blog/music/login/logout' && method === 'POST') {
    const sid = readCookie(request, MUSIC_COOKIE_NAME);
    if (sid) await env.BLOG_DATA.delete(MUSIC_SESSION_PREFIX + sid);
    return responseJson({ ok: true }, 200, { 'Set-Cookie': setMusicSidCookie('', 0) });
  }

  // A Worker has no desktop browser process. Keep this a successful API response
  // so the UI can show a useful cloud-mode message instead of an HTTP 501 badge.
  if (path === '/api/blog/music/login/browser/start' && method === 'POST') {
    return responseJson({ ok: false, unsupported: true, error: '云端部署不支持本机浏览器窗口扫码，请使用上方二维码扫码登录。' });
  }
  if (path === '/api/blog/music/login/browser/status' && method === 'GET') {
    return responseJson({ state: 'unsupported', running: false, loggedIn: false, error: '云端部署不支持本机浏览器窗口扫码。' });
  }
  if (path === '/api/blog/music/login/browser/cancel' && method === 'POST') return responseJson({ ok: true });
  return responseJson({ ok: false, error: '网易云登录接口未找到' }, 404);
}

async function seedContent(request: Request, env: Env): Promise<BlogContent> {
  const saved = await env.BLOG_DATA.get(CONTENT_KEY, 'json');
  if (saved && typeof saved === 'object') return saved as BlogContent;
  const response = await env.ASSETS.fetch(new Request(new URL('/data/content.json', request.url)));
  if (!response.ok) return {};
  return await response.json() as BlogContent;
}

async function saveContent(env: Env, content: BlogContent): Promise<void> {
  await env.BLOG_DATA.put(CONTENT_KEY, JSON.stringify(content));
}

function createPost(body: Record<string, any>): Record<string, any> {
  return {
    id: body.id || `p${Date.now().toString(36)}`,
    title: body.title || '未命名文章', desc: body.desc || '',
    date: body.date || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
    views: body.views || 0, tags: body.tags || [], cover: body.cover || '',
    coverSide: body.coverSide || 'left', gradientText: body.gradientText || '', body: body.body || '', ...body,
  };
}

async function handleBlog(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const musicLoginResponse = await handleMusicLogin(request, env, url);
  if (musicLoginResponse) return musicLoginResponse;
  if (path === '/api/blog/health' && method === 'GET') return json({ ok: true, service: 'frud-blog-cloudflare' });
  if (path === '/api/blog/config' && method === 'GET') {
    const content = await seedContent(request, env);
    return json({ music: content.music?.config || {} });
  }
  const content = await seedContent(request, env);
  if (path === '/api/blog/content') {
    if (method === 'GET') return json(content);
    if (method === 'PUT') { await saveContent(env, await request.json()); return json({ ok: true, updatedAt: new Date().toISOString() }); }
    if (method === 'PATCH') { Object.assign(content, await request.json()); await saveContent(env, content); return json({ ok: true }); }
  }
  if (path === '/api/blog/interactions') {
    if (method === 'GET') return json(content.interactions || {});
    if (method === 'PUT' || method === 'PATCH') {
      const body = await request.json() as Record<string, any>;
      content.interactions = Object.assign({}, content.interactions || {}, body.interactions || body);
      await saveContent(env, content);
      return json({ ok: true, interactions: content.interactions });
    }
  }
  if (path === '/api/blog/posts') {
    if (method === 'GET') return json({ posts: content.posts || [] });
    if (method === 'POST') {
      const post = createPost(await request.json());
      content.posts = [post, ...(content.posts || [])]; await saveContent(env, content);
      return json({ ok: true, post }, 201);
    }
  }
  const postMatch = path.match(/^\/api\/blog\/posts\/([^/]+)$/);
  if (postMatch) {
    const id = decodeURIComponent(postMatch[1]);
    const index = (content.posts || []).findIndex((post: any) => post.id === id);
    if (method === 'GET') return index >= 0 ? json(content.posts[index]) : json({ error: 'post not found' }, 404);
    if (index < 0) return json({ error: 'post not found' }, 404);
    if (method === 'PUT') { content.posts[index] = { ...content.posts[index], ...(await request.json()), id }; await saveContent(env, content); return json({ ok: true, post: content.posts[index] }); }
    if (method === 'DELETE') { content.posts.splice(index, 1); await saveContent(env, content); return json({ ok: true }); }
  }
  if (path === '/api/blog/notes') {
    if (method === 'GET') return json({ notes: content.notes || [] });
    if (method === 'POST') {
      const body = await request.json() as Record<string, any>;
      const note = { author: '', text: '', date: new Date().toISOString().slice(0, 16).replace('T', ' ').replace(/-/g, '.'), tone: `n${1 + Math.floor(Math.random() * 9)}`, doodle: '✿', ...body };
      content.notes = [note, ...(content.notes || [])]; await saveContent(env, content); return json({ ok: true, note }, 201);
    }
  }
  const noteMatch = path.match(/^\/api\/blog\/notes\/(\d+)$/);
  if (noteMatch && method === 'DELETE') {
    const index = Number(noteMatch[1]);
    if (!Number.isInteger(index) || !content.notes?.[index]) return json({ error: 'note not found' }, 404);
    content.notes.splice(index, 1); await saveContent(env, content); return json({ ok: true });
  }
  if (path === '/api/blog/interactions/track' && method === 'POST') {
    const existing = await env.BLOG_DATA.get(TRACK_KEY, 'json') as any[] || [];
    existing.push({ at: new Date().toISOString(), ...(await request.json() as object) });
    await env.BLOG_DATA.put(TRACK_KEY, JSON.stringify(existing.slice(-1000)));
    return json({ ok: true });
  }
  if (path === '/api/blog/upload' && method === 'POST') return json({ ok: false, error: 'Cloudflare 版本暂未启用上传，请使用静态资源或 R2 版本' }, 501);
  return json({ error: 'api not found', path }, 404);
}

async function handleMarathon(request: Request, url: URL): Promise<Response> {
  const suffix = url.pathname.replace(/^\/api\/marathon(?=\/|$)/, '') || '/events';
  const upstreamPath = suffix === '/' ? '/api/events' : suffix.startsWith('/api/') ? suffix : `/api${suffix}`;
  const target = `${MARATHON_API}${upstreamPath}${url.search}`;
  return Response.redirect(target, 307);
}

async function handleChunkedVideo(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  if (!videoManifestPromise) {
    videoManifestPromise = (async () => {
      const response = await env.ASSETS.fetch(new Request(new URL('/video-parts.json', url.origin)));
      if (!response.ok) return null;
      return await response.json() as Record<string, VideoEntry>;
    })().catch(() => null);
  }
  const manifest = await videoManifestPromise;
  const entry = manifest?.[url.pathname];
  if (!entry || !entry.parts?.length) return null;

  const rangeHeader = request.headers.get('Range');
  let start = 0;
  let end = entry.size - 1;
  let partial = false;
  if (rangeHeader) {
    const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
    if (!match || (!match[1] && !match[2])) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${entry.size}`, 'Accept-Ranges': 'bytes' } });
    }
    if (!match[1]) {
      const suffixLength = Number(match[2]);
      if (!suffixLength) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${entry.size}`, 'Accept-Ranges': 'bytes' } });
      start = Math.max(0, entry.size - suffixLength);
    } else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(entry.size - 1, Number(match[2]));
    }
    if (start >= entry.size || end < start) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${entry.size}`, 'Accept-Ranges': 'bytes' } });
    }
    partial = true;
  }

  const selected = entry.parts.filter(part => part.offset <= end && part.offset + part.size > start);
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Length': String(end - start + 1),
  });
  if (partial) headers.set('Content-Range', `bytes ${start}-${end}/${entry.size}`);
  if (request.method === 'HEAD') return new Response(null, { status: partial ? 206 : 200, headers });

  let partIndex = 0;
  let partReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let bytesReadInPart = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (partIndex < selected.length) {
          const part = selected[partIndex];
          if (!partReader) {
            const response = await env.ASSETS.fetch(new Request(new URL(part.path, url.origin)));
            if (!response.ok || !response.body) throw new Error(`Video piece unavailable: ${part.path}`);
            partReader = response.body.getReader();
            bytesReadInPart = 0;
          }
          const next = await partReader.read();
          if (next.done) {
            partReader = null;
            partIndex++;
            continue;
          }
          const chunkStart = part.offset + bytesReadInPart;
          bytesReadInPart += next.value.byteLength;
          const chunkEnd = chunkStart + next.value.byteLength;
          const from = Math.max(start, chunkStart);
          const to = Math.min(end + 1, chunkEnd);
          if (from < to) {
            controller.enqueue(next.value.subarray(from - chunkStart, to - chunkStart));
            return;
          }
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel(reason) {
      if (partReader) await partReader.cancel(reason);
    },
  });
  return new Response(body, { status: partial ? 206 : 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonHeaders });
    if (url.pathname.startsWith('/api/marathon')) return handleMarathon(request, url);
    if (url.pathname.startsWith('/api/blog')) return handleBlog(request, env, url);
    const videoResponse = await handleChunkedVideo(request, env, url);
    if (videoResponse) return videoResponse;
    // Keep the standalone radar URL directory-shaped so its relative Vite
    // assets also resolve when a visitor enters /marathon without a slash.
    if (url.pathname === '/marathon') {
      return Response.redirect(new URL('/marathon/', request.url), 308);
    }
    return env.ASSETS.fetch(request);
  },
};
