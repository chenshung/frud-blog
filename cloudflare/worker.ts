const MARATHON_API = 'https://marathon-radar-api.marathon-radar.workers.dev';
const CONTENT_KEY = 'content:v1';
const TRACK_KEY = 'track-log:v1';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  BLOG_DATA: KVNamespace;
}

type BlogContent = Record<string, any>;

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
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
  if (path.startsWith('/api/blog/music/login/')) return json({ ok: false, error: '网易云扫码登录需要本地 Node 服务，Cloudflare 版本暂未启用' }, 501);
  return json({ error: 'api not found', path }, 404);
}

async function handleMarathon(request: Request, url: URL): Promise<Response> {
  const suffix = url.pathname.replace(/^\/api\/marathon(?=\/|$)/, '') || '/events';
  const upstreamPath = suffix === '/' ? '/api/events' : suffix.startsWith('/api/') ? suffix : `/api${suffix}`;
  const target = `${MARATHON_API}${upstreamPath}${url.search}`;
  return Response.redirect(target, 307);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: jsonHeaders });
    if (url.pathname.startsWith('/api/marathon')) return handleMarathon(request, url);
    if (url.pathname.startsWith('/api/blog')) return handleBlog(request, env, url);
    return env.ASSETS.fetch(request);
  },
};
