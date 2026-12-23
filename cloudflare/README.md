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

The current Worker does not implement the local Node music-login process or
image upload endpoint. Large intro videos above the Workers 25 MiB per-file
limit are also excluded from the static bundle and should move to R2 or
Cloudflare Stream.
