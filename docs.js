/*
 * 知识专栏（飞书知识库本地归档）
 * 数据源：../scrape/feishu/{notes,images,tree.json,crawl_state.json}
 *   - GET /api/blog/docs                 文件夹目录（章节 → 笔记列表）
 *   - GET /api/blog/docs/article?id=027  单篇笔记（服务端渲染为 HTML + 目录）
 *   - GET /docs-img/<name>               笔记配图（长缓存）
 * 依赖：markdown-it（仅渲染，不执行任何脚本）
 */
'use strict';

const fs = require('fs');
const path = require('path');
const MarkdownIt = require('markdown-it');
/* 飞书导出的强调经常紧贴中文/全角标点（如「**加粗，**其中」），CommonMark 默认不认，需要 CJK 友好规则 */
const cjkFriendlyMod = require('markdown-it-cjk-friendly');
const cjkFriendly = cjkFriendlyMod.default || cjkFriendlyMod;

const ORIGIN = 'https://kcnd4kn8i6ap.feishu.cn/wiki/NeAQwqst2iWgXyk6C1QcaEAUnEc';
const DOC_TITLE = '大语言模型基础与实践学习笔记';

/* 章节目录图标（卷首语 + 15 个一级章节按顺序） */
const CHAPTER_ICONS = ['✦', '🧠', '🏛', '🌱', '🎯', '🤖', '⚙', '🧩', '📦', '📄', '🛠', '🎤', '🕸', '📊', '🔬', '🔄'];
const PRE_TITLE = '卷首语 · 学习指南';

/* ---------- 数据目录定位 ---------- */
function locate() {
  const roots = [
    process.env.BLOG_DOCS_DIR,
    path.join(__dirname, 'data', 'docs'),
    path.join(__dirname, '..', 'scrape', 'feishu')
  ].filter(Boolean);
  for (const base of roots) {
    const notes = path.join(base, 'notes');
    const images = path.join(base, 'images');
    if (fs.existsSync(notes) && fs.existsSync(images)) {
      return { base, notes, images };
    }
  }
  return null;
}

/* ---------- 工具 ---------- */
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function cleanTitle(title) {
  return String(title || '').replace(/[*`_~]/g, '').replace(/\s+/g, ' ').trim();
}

function countChars(raw) {
  return raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*`|\-\[\]()!_~]/g, '')
    .replace(/\s+/g, '')
    .length;
}

/* ---------- 目录构建 ---------- */
let cache = null;      // { stamp, catalog }
let tokenToId = {};    // 飞书 wiki token → 本地笔记 id
let titleById = {};    // id → 标题
let idOrder = [];      // 全局顺序

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function buildCatalog() {
  const loc = locate();
  if (!loc) return null;
  const tree = readJSON(path.join(loc.base, 'tree.json'), null);
  const stateRaw = readJSON(path.join(loc.base, 'crawl_state.json'), {}) || {};
  /* crawl_state.json 结构为 { done: { token: { title, file, ... } } } */
  const state = (stateRaw && stateRaw.done) || stateRaw;

  /* 文件 → 飞书 token（用于章节归属与站内互链） */
  const fileToken = {};
  const tokenTitle = {};
  Object.keys(state).forEach(token => {
    const info = state[token];
    if (info && info.file) {
      fileToken[info.file] = token;
      if (info.title) tokenTitle[token] = info.title;
    }
  });

  /* 树路径：token → 祖先链 */
  const pathByToken = {};
  if (tree && tree.token) {
    (function dfs(node, ancestors) {
      const p = ancestors.concat([{ token: node.token, title: node.title }]);
      pathByToken[node.token] = p;
      (node.children || []).forEach(child => dfs(child, p));
    })(tree, []);
  }

  /* 一级章节（按树顺序） */
  const topNodes = (tree && tree.children) || [];
  const chapterByToken = {};
  const chapters = [];

  const files = fs.readdirSync(loc.notes).filter(f => /\.md$/i.test(f)).sort();

  /* 先按文件序号扫描，归入章节 */
  const pending = [];
  files.forEach(file => {
    const m = /^(\d+)/.exec(file);
    const id = m ? m[1] : file.replace(/\.md$/i, '');
    const raw = fs.readFileSync(path.join(loc.notes, file), 'utf8');
    const h = /^\s*#\s+(.+)$/m.exec(raw);
    const title = cleanTitle(h ? h[1] : file.replace(/\.md$/i, ''));
    const numMatch = /^(\d+(?:\.\d+)*)\s+/.exec(title);
    const num = numMatch ? numMatch[1] : '';
    const chars = countChars(raw);
    const token = fileToken[file] || '';
    let p = token ? pathByToken[token] : null;
    /* 路径第一位是根节点（大语言模型基础与实践学习笔记），章节归属从它的下一层开始算 */
    if (p && tree && p[0] && p[0].token === tree.token) p = p.slice(1);
    pending.push({ id, file, title, num, chars, token, path: p });
  });

  /* 卷首语（根文档，或文件名首篇 001）单独成章 */
  const rootToken = tree && tree.token;
  const preNotes = [];
  const groups = new Map(); // topToken → notes[]

  pending.forEach(item => {
    if (item.path && item.path.length >= 1) {
      const topToken = item.path[0].token;
      if (!groups.has(topToken)) groups.set(topToken, []);
      groups.get(topToken).push(item);
    } else {
      preNotes.push(item);
    }
  });

  function chapterTitleFor(token) {
    const node = topNodes.find(n => n.token === token);
    if (node && node.title) return cleanTitle(node.title);
    const inState = Object.keys(state).find(t => state[t] && state[t].file && tokenTitle[t]);
    return inState ? cleanTitle(state[inState].title) : token;
  }

  if (preNotes.length) {
    const ch = { id: 'pre', key: 'pre', title: PRE_TITLE, icon: CHAPTER_ICONS[0], notes: [] };
    preNotes.forEach(n => ch.notes.push(toNote(n)));
    chapters.push(ch);
  }

  /* 按树顺序输出；树里没出现但抓取状态里有的章节追加在后 */
  const orderedTokens = topNodes.map(n => n.token).filter(t => groups.has(t));
  groups.forEach((_, t) => { if (!orderedTokens.includes(t)) orderedTokens.push(t); });
  orderedTokens.forEach((t, i) => {
    const key = 'ch-' + i;
    chapterByToken[t] = key;
    chapters.push({ id: key, key: t, title: chapterTitleFor(t), icon: CHAPTER_ICONS[i + 1] || '📁', notes: [] });
  });

  /* 填充笔记并生成映射 */
  let order = 0;
  const articles = {};
  chapters.forEach(ch => {
    const src = ch.id === 'pre' ? [] : (groups.get(ch.key) || []);
    const list = ch.id === 'pre' ? null : src;
    if (list) list.forEach(n => { ch.notes.push(toNote(n)); });
  });

  function toNote(n) {
    // 面包屑父级（如 "8.1 技术报告详解"）
    let section = '';
    if (n.path && n.path.length >= 3) {
      const parent = n.path[n.path.length - 2];
      if (parent && parent.token !== n.path[0].token) section = cleanTitle(parent.title);
    }
    return { id: n.id, title: n.title, num: n.num, section, chars: n.chars, readMin: Math.max(1, Math.round(n.chars / 420)), file: n.file, token: n.token };
  }

  /* 重新按章节顺序走一遍，写入全局顺序 / token 映射 / 字数 */
  const flat = [];
  chapters.forEach(ch => {
    ch.notes.forEach(n => {
      order += 1;
      n.no = order;
      n.chapter = ch.id;
      n.chapterTitle = ch.title;
      flat.push(n);
      tokenToId[n.token] = n.id;
      titleById[n.id] = n.title;
      articles[n.id] = n;
    });
    ch.count = ch.notes.length;
  });
  idOrder = flat.map(n => n.id);

  let words = 0;
  flat.forEach(n => { words += n.chars; });

  const catalog = {
    ok: true,
    title: DOC_TITLE,
    source: ORIGIN,
    count: flat.length,
    chaptersCount: chapters.filter(c => c.count > 0).length,
    words,
    updatedAt: new Date().toISOString(),
    chapters: chapters.filter(c => c.count > 0).map(c => ({
      id: c.id, title: c.title, icon: c.icon, count: c.count,
      notes: c.notes.map(n => ({
        id: n.id, no: n.no, title: n.title, num: n.num, section: n.section,
        chars: n.chars, readMin: n.readMin
      }))
    })),
    articles
  };
  return catalog;
}

function getCatalog() {
  const loc = locate();
  if (!loc) return null;
  let stamp = '';
  try {
    const st = fs.statSync(loc.notes);
    stamp = st.mtimeMs + ':' + fs.readdirSync(loc.notes).length;
  } catch (e) { /* ignore */ }
  if (cache && cache.stamp === stamp) return cache.catalog;
  const catalog = buildCatalog();
  cache = { stamp, catalog };
  return catalog;
}

/* ---------- Markdown 渲染 ---------- */
const md = new MarkdownIt({ html: true, breaks: true, linkify: true, typographer: false });
md.use(cjkFriendly);

md.renderer.rules.heading_open = function (tokens, idx, options, env, self) {
  const inline = tokens[idx + 1];
  const level = Number(String(tokens[idx].tag || 'h2').replace('h', '')) || 2;
  const text = cleanTitle(inline && inline.type === 'inline' ? inline.content : '');
  const id = 'h' + ((env.headings && env.headings.length) || 0);
  tokens[idx].attrSet('id', id);
  if (env.headings) env.headings.push({ id, text, level });
  return self.renderToken(tokens, idx, options);
};

const defaultLinkOpen = md.renderer.rules.link_open || function (tokens, idx, options, env, self) {
  return self.renderToken(tokens, idx, options);
};
md.renderer.rules.link_open = function (tokens, idx, options, env, self) {
  const token = tokens[idx];
  const href = token.attrGet('href') || '';
  const wiki = /feishu\.cn\/wiki\/([A-Za-z0-9]+)/.exec(href);
  if (wiki && env.tokenToId && env.tokenToId[wiki[1]]) {
    const id = env.tokenToId[wiki[1]];
    token.attrSet('href', '#docs/' + id);
    token.attrSet('data-doc-link', id);
    token.attrSet('class', 'doc-inlink');
    token.attrSet('title', '站内阅读 · ' + (titleById[id] || ''));
  } else if (/^https?:/i.test(href)) {
    token.attrSet('target', '_blank');
    token.attrSet('rel', 'noopener noreferrer');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};

md.renderer.rules.image = function (tokens, idx, options, env, self) {
  const token = tokens[idx];
  const src = token.attrGet('src') || '';
  const alt = cleanTitle(self.renderInlineAsText(token.children || [], options, env)) || '笔记配图';
  let out = src;
  if (/^https?:/i.test(src)) out = src;
  else if (/^data:/i.test(src)) out = '';
  else out = '/docs-img/' + encodeURIComponent(path.basename(src));
  if (!out) return '';
  return '<img class="doc-img" src="' + escapeHtml(out) + '" alt="' + escapeHtml(alt) + '" loading="lazy" decoding="async">';
};

md.renderer.rules.fence = function (tokens, idx, options, env, self) {
  const token = tokens[idx];
  const lang = String(token.info || '').trim().split(/\s+/)[0] || '';
  const code = md.utils.escapeHtml(token.content);
  return '<div class="doc-code"><div class="doc-code-bar"><span class="doc-code-lang">' + escapeHtml(lang || 'code') +
    '</span><button type="button" class="doc-copy" data-copy-code>复制</button></div><pre><code' +
    (lang ? ' class="language-' + escapeHtml(lang) + '"' : '') + '>' + code + '</code></pre></div>';
};

md.renderer.rules.table_open = function () { return '<div class="doc-table-wrap"><table class="doc-table">'; };
md.renderer.rules.table_close = function () { return '</table></div>'; };

/*
 * 渲染前预处理（只处理代码块 / 行内代码以外的正文，避免误伤代码）：
 * 1) 飞书导出的相邻加粗写成 **A****B**（4 个星号 = 关+开），CommonMark 会把它当成一个分隔符，
 *    导致整段加粗失效；两段都是加粗，合并成一段即可。
 * 2) 笔记里有大量充当文字的尖括号记号（如 PRE / EOS / think / tool_call），若按 HTML 解析
 *    会被吞掉标签，甚至把后面整篇内容吞成纯文本；这里统一转义，只保留真正的换行标签 br。
 */
function preprocess(src) {
  const parts = String(src).split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return parts.map((part, i) => {
    if (i % 2) return part;
    return part
      .replace(/\*{4}/g, '')
      .replace(/<(\/?)([A-Za-z][A-Za-z0-9_-]*)(\s[^<>]*)?\/?>/g, function (m, slash, name, attrs) {
        if (/^br$/i.test(name)) return m;
        return '&lt;' + slash + name + (attrs || '') + '&gt;';
      });
  }).join('');
}

/*
 * 飞书把代码里的加粗记号拆得七零八落（如 num_solutions**=**6、(******kwargs)、=**False**），
 * CommonMark 认不出这些强调，就会把 ** 原样显示出来。渲染完成后统一清理：
 * 保留真正的 Python 可变参数（**kwargs / **args）与乘方运算符（x**2、d**-0.5、) ** 2），
 * 其余残留的 ** 都是加粗记号碎片，直接去掉；代码块与行内代码不参与处理。
 */
function cleanResidualStars(text) {
  if (text.indexOf('**') === -1) return text;
  let s = text;
  s = s.replace(/\*\*(?=(?:kwargs|args)\b)/g, '\u0001');            // **kwargs / **args
  s = s.replace(/([\w)\]])( ?)\*\*(?=[-+]?\d)/g, '$1$2\u0002');    // x**2 / d**-0.5 / a**+1
  s = s.replace(/([0-9)\]])\*\*(?=[-+][A-Za-z_])/g, '$1\u0002');   // 1**-D
  s = s.replace(/(\)\s*)\*\*(\s*(?=\d))/g, '$1\u0002$2');           // ") ** 2"
  s = s.replace(/\*{2,}/g, '');
  return s.replace(/[\u0001\u0002]/g, '**');
}

function stripStrayStars(html) {
  if (html.indexOf('**') === -1) return html;
  const blocks = html.split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>)/g);
  return blocks.map((seg, i) => {
    if (i % 2) return seg; // 代码块 / 行内代码原样保留
    const nodes = seg.split(/(<[^>]+>)/g);
    return nodes.map((node, j) => (j % 2 ? node : cleanResidualStars(node))).join('');
  }).join('');
}

/* ---------- 单篇渲染（带 LRU 缓存） ---------- */
const articleCache = new Map();
const ARTICLE_CACHE_MAX = 40;

function renderArticle(id) {
  const catalog = getCatalog();
  if (!catalog) return { error: '文档库尚未就绪' };
  const meta = catalog.articles[id];
  if (!meta) return { error: '没有这篇笔记' };

  const loc = locate();
  const key = id + '|' + catalog.count;
  if (articleCache.has(key)) {
    const hit = articleCache.get(key);
    articleCache.delete(key);
    articleCache.set(key, hit);
    return hit;
  }

  let raw = '';
  try { raw = fs.readFileSync(path.join(loc.notes, meta.file), 'utf8'); }
  catch (e) { return { error: '笔记文件读取失败' }; }

  const env = { headings: [], tokenToId: Object.assign({}, tokenToId) };
  let html = stripStrayStars(md.render(preprocess(raw), env));

  // 顶部「> 来源：… · 抓取时间：…」引用块改写为可用于展示的来源信息，保留原文结构
  const sourceMatch = />\s*来源[:：]\s*(\S+)\s*(?:·\s*抓取时间[:：]\s*([\d-]+))?/.exec(raw);
  const source = sourceMatch ? sourceMatch[1] : catalog.source;
  const fetchedAt = sourceMatch && sourceMatch[2] ? sourceMatch[2] : '';

  // 目录只保留 h1~h3（正文里 h4 以下很少）
  const headings = env.headings.filter(h => h.level <= 3 && h.text);

  // 去掉与正文标题重复的首个 h1（正文标题区单独渲染）
  html = html.replace(/^<h1[^>]*>[\s\S]*?<\/h1>\s*/i, '');
  // 顶部「来源 / 抓取时间」引用块改由阅读区头部元信息展示，这里从正文移除
  html = html.replace(/^<blockquote>\s*<p>来源：[\s\S]*?<\/blockquote>\s*/i, '');

  const idx = idOrder.indexOf(id);
  const prevId = idx > 0 ? idOrder[idx - 1] : null;
  const nextId = idx >= 0 && idx < idOrder.length - 1 ? idOrder[idx + 1] : null;
  const brief = x => x ? { id: x.id, title: x.title, chapterTitle: x.chapterTitle } : null;

  const out = {
    ok: true,
    id: meta.id,
    no: meta.no,
    num: meta.num,
    title: meta.title,
    chapter: meta.chapter,
    chapterTitle: meta.chapterTitle,
    section: meta.section,
    chars: meta.chars,
    readMin: meta.readMin,
    source,
    fetchedAt,
    origin: catalog.source,
    headings,
    html,
    prev: brief(prevId ? catalog.articles[prevId] : null),
    next: brief(nextId ? catalog.articles[nextId] : null),
    total: catalog.count
  };

  articleCache.set(key, out);
  while (articleCache.size > ARTICLE_CACHE_MAX) {
    articleCache.delete(articleCache.keys().next().value);
  }
  return out;
}

/* ---------- 配图静态服务 ---------- */
const IMG_MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.avif': 'image/avif'
};

function serveImage(req, res, rawName) {
  const loc = locate();
  if (!loc) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('docs not ready'); }
  let name = '';
  try { name = decodeURIComponent(rawName); } catch (e) { name = ''; }
  const base = path.basename(name);
  const file = path.join(loc.images, base);
  if (!base || !file.startsWith(loc.images)) { res.writeHead(403); return res.end('forbidden'); }
  const ext = path.extname(base).toLowerCase();
  if (!IMG_MIME[ext]) { res.writeHead(403); return res.end('forbidden'); }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    res.writeHead(200, {
      'Content-Type': IMG_MIME[ext],
      'Content-Length': stat.size,
      'Cache-Control': 'public, max-age=2592000, immutable',
      'Access-Control-Allow-Origin': '*'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

/* ---------- API 入口 ---------- */
function handleApi(req, res, pathname, query, send) {
  if (pathname === '/api/blog/docs' && req.method === 'GET') {
    const catalog = getCatalog();
    if (!catalog) return send(res, 200, { ok: false, error: '文档库尚未就绪：未找到 scrape/feishu/notes' }), true;
    const { articles, ...pub } = catalog;
    send(res, 200, pub);
    return true;
  }
  if (pathname === '/api/blog/docs/article' && req.method === 'GET') {
    const id = String(query.get('id') || '').trim() || (idOrder[0] || '001');
    const data = renderArticle(id);
    if (data.error) { send(res, 404, data); return true; }
    send(res, 200, data);
    return true;
  }
  return false;
}

function warm() {
  const cat = getCatalog();
  return cat ? { count: cat.count, chapters: cat.chapters.length } : null;
}

module.exports = { handleApi, serveImage, warm, getCatalog, renderArticle, locate };
