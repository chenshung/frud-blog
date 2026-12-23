/*
 * 博客前端配置文件
 * ---------------------------------------------------------------
 * 本地开发：mode = 'local'，所有内容来自 data/content.js，交互来自 content.interactions。
 * 接入后端：mode = 'remote'，只改 apiBase / endpoints，不需要改 index.html。
 * 后端可返回 { content, interactions, music } 覆盖本地配置；字段缺失时自动用本地值兜底。
 */
window.BLOG_CONFIG = {
  mode: 'auto',               // 'auto' | 'local' | 'remote'（auto：本地文件预览用 local，经后端访问自动用 remote）
  // Cloudflare 主站同源运行。GitHub Pages 作为静态镜像时，把需要后端的
  // 功能（网易云登录、歌单、文章管理等）转到同一个 Worker API。
  apiBase: (typeof location !== 'undefined' && /(^|\.)github\.io$/i.test(location.hostname))
    ? 'https://frud-blog.marathon-radar.workers.dev'
    : '',
  fallbackToLocal: true,      // 远程接口失败时是否使用本地内容
  overridesUrl: '/api/blog/config', // 启动时从后端读取音乐模式等配置（本地文件预览时自动跳过）

  endpoints: {
    content: '/api/blog/content',
    interactions: '/api/blog/interactions',
    notes: {
      list: '/api/blog/notes',
      create: '/api/blog/notes'
    },
    music: {
      playlist: '/api/blog/music/playlist',
      search: '/api/blog/music/search',
      url: '/api/blog/music/url',
      tracks: '/api/blog/music/tracks',
      song: '/api/blog/music/song',
      lyric: '/api/blog/music/lyric'
    },
    track: '/api/blog/interactions/track',
    docs: {
      catalog: '/api/blog/docs',
      article: '/api/blog/docs/article'
    }
  },

  /*
   * 音乐接入策略（auto / backend / embed / local）
   *   auto    ：先请求你的后端接口，失败则回退网易云官方外链播放器，再失败回退本地演示曲目
   *   backend ：只走你的后端代理（需要后端实现 endpoints.music）
   *   embed   ：直接用网易云官方外链播放器（无需后端，但需要公开歌单/歌曲 ID）
   *   local   ：只用 content.music.tracks 演示数据
   *
   * playlistId / songId 从网易云歌单或单曲分享链接里取最后的数字 ID。
   * 官方外链格式：
   *   歌单 https://music.163.com/outchain/player?type=0&id=<playlistId>&auto=0&height=450
   *   单曲 https://music.163.com/outchain/player?type=2&id=<songId>&auto=0&height=66
   */
  music: {
    mode: 'auto',
    playlistId: '',           // 例：'3098275264'
    songId: '',               // 例：'299757'
    embedType: 'playlist',    // 'playlist' | 'song'
    auto: 0,
    embedHeight: 450,
    backendTimeoutMs: 6000
  }
};
