import { handleMusicLogin, handleMusicApi } from './music';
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
  const musicApiResponse = await handleMusicApi(request, env, url);
  if (musicApiResponse) return musicApiResponse;
  if (path === '/api/blog/health' && method === 'GET') return json({ ok: true, service: 'frud-blog-cloudflare' });
  // Static pre-rendered docs catalog/articles are bundled with the Worker assets,
  // so the reader gets the same API contract without a Node runtime.
  if (path === '/api/blog/docs' && method === 'GET') {
    const asset = await env.ASSETS.fetch(new Request(new URL('/data/docs/catalog.json', url.origin)));
    if (!asset.ok || !/json/i.test(asset.headers.get('content-type') || '')) return json({ ok: false, error: 'docs catalog not found' }, 404);
    return json(await asset.json());
  }
  if (path === '/api/blog/docs/article' && method === 'GET') {
    const id = url.searchParams.get('id') || '001';
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) return json({ error: 'invalid article id' }, 400);
    const asset = await env.ASSETS.fetch(new Request(new URL(`/data/docs/articles/${id}.json`, url.origin)));
    if (!asset.ok || !/json/i.test(asset.headers.get('content-type') || '')) return json({ error: 'article not found', id }, 404);
    const data = await asset.json() as Record<string, any>;
    if (typeof data.html === 'string') data.html = data.html.replace(/(["'(])\/docs-img\//g, '$1data/docs/images/');
    return json(data);
  }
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
    if (url.pathname === '/api/health') return json({ ok: true, time: new Date().toISOString(), service: 'frud-blog-cloudflare' });
    if (url.pathname.startsWith('/api/marathon')) return handleMarathon(request, url);
    if (url.pathname.startsWith('/api/blog')) return handleBlog(request, env, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'api not found', path: url.pathname }, 404);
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
