# Frud Blog Cloudflare Worker

## Build and deploy

From the blog directory run

```powershell
pnpm cloudflare:build
pnpm dlx wrangler deploy --config cloudflare/wrangler.toml
```

The build copies public HTML, CSS, JavaScript, images, the `/marathon/` embed,
and browser seed data into `cloudflare/public`. Local music sessions, device
identifiers, browser profiles, and track logs are excluded.

## Routes

- `/` serves the blog.
- `/marathon/` serves the embedded Marathon Radar app.
- `/api/blog/*` serves content, posts, notes, interactions, and health APIs.
- `/api/marathon/*` proxies to the Marathon Radar Worker.

The Worker supports网易云二维码登录 and stores the short-lived login session in
the `BLOG_DATA` KV namespace. The local Node service additionally supports an
independent desktop-browser scan window. That browser-window fallback is not
available in the Worker environment, so cloud visitors should use the QR code.
The image upload endpoint is still disabled. Large intro videos above the
Workers 25 MiB per-file limit are also excluded from the static bundle and
should move to R2 or Cloudflare Stream.
