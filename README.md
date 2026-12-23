# Frud Blog

个人博客、工作台与跑马雷达项目。当前部署采用以下方式

- Cloudflare Worker 提供线上博客和 API，作为可直接访问的免费入口
- GitHub 保存源码、构建配置和后续自动化工作流
- GitHub Pages 作为静态备用入口
- 跑马雷达独立页面位于 `marathon/`

## 本地运行

```powershell
npm install
node server.js
```

默认访问 `http://localhost:5173`。Cloudflare 构建

```powershell
npm run cloudflare:build
```

## 线上地址

- 博客 Worker：`https://frud-blog.marathon-radar.workers.dev`
- 跑马雷达 API：`https://marathon-radar-api.marathon-radar.workers.dev`

## 说明

`data/music-login-profile/`、本地音乐会话和 Cloudflare 生成目录不会提交到 GitHub。页面中的天气和赛历接口在不可用时会使用本地回退数据。
