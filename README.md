# Frud Blog

个人博客、工作台与跑马雷达项目。线上统一部署在自有服务器，不再使用 Cloudflare。

## 部署方式

- 自有服务器 `123.60.221.95:9000`（`systemd` 服务 `frud-blog`，零依赖 Node `server.js`），对外 HTTPS 入口 `https://wangcaiwork.icu/blog/`
- GitHub `chenshung/frud-blog` 保存源码与静态镜像（GitHub Pages 作为静态备用入口）
- 跑马雷达独立页面位于 `marathon/`，赛事数据由服务器 `data/marathon/` 同源提供

## 本地运行

```powershell
npm install
node server.js
```

默认访问 `http://localhost:8787`。

## 线上地址

- 主入口：`https://wangcaiwork.icu/blog/`
- 源站直连：`http://123.60.221.95:9000/`
- 跑马雷达：`https://wangcaiwork.icu/blog/marathon/`
- 管理后台：`https://wangcaiwork.icu/blog/admin.html`

## 部署到服务器

```bash
scp server.js index.html post.html admin.html qr-login.html favicon.ico root@123.60.221.95:/opt/frud-blog/app/
scp js/*.js root@123.60.221.95:/opt/frud-blog/app/js/
scp data/content.json data/content.js root@123.60.221.95:/opt/frud-blog/app/data/
ssh root@123.60.221.95 'systemctl restart frud-blog && systemctl is-active frud-blog'
```

## 说明

`data/music-login-profile/`、本地音乐会话与日志不会提交到 GitHub。页面中的天气和赛历接口在不可用时会使用本地回退数据。
