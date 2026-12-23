import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cloudflareDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(cloudflareDir, '..');
const publicDir = path.join(cloudflareDir, 'public');

await rm(publicDir, { recursive: true, force: true });
await mkdir(publicDir, { recursive: true });

const files = [
  'index.html', 'post.html', 'admin.html', 'app.js', 'admin.js', 'config.js',
  'docs.js', 'home.css', 'intro.css', 'styles.css', 'workbench.css',
  'admin.css', 'inspiration.css', 'glass.css', 'calm-dark.css',
];
const directories = ['assets', 'js', 'marathon', 'data/docs'];

for (const file of files) await cp(path.join(root, file), path.join(publicDir, file));

async function copyDirectoryFiltered(source, target) {
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const targetPath = path.join(target, entry.name);
    if (entry.isDirectory()) {
      await copyDirectoryFiltered(sourcePath, targetPath);
      continue;
    }
    const size = (await stat(sourcePath)).size;
    // Workers Static Assets rejects a single file above 25 MiB. Large source
    // videos remain available in the local build and can be moved to R2 or
    // Stream later, while posters and lightweight media stay deployable.
    if (size > 24 * 1024 * 1024) {
      console.warn(`Skipping oversized asset (${Math.round(size / 1024 / 1024)} MiB): ${sourcePath}`);
      continue;
    }
    await cp(sourcePath, targetPath);
  }
}

for (const directory of directories) await copyDirectoryFiltered(path.join(root, directory), path.join(publicDir, directory));

// Keep only browser-readable seed data. Session cookies, browser profiles,
// device identifiers and interaction logs stay out of the static bundle.
const publicData = path.join(publicDir, 'data');
await mkdir(publicData, { recursive: true });
for (const file of ['content.json', 'content.js', 'workbench.js', 'project-inspiration.js']) {
  await cp(path.join(root, 'data', file), path.join(publicData, file));
}

// The local server uses these files for mutable sessions and logs. They are
// intentionally excluded from the Cloudflare bundle because Worker state is
// stored in KV and credentials must never be uploaded as static assets.
await writeFile(path.join(publicDir, '.cloudflare-build'), new Date().toISOString(), 'utf8');
console.log(`Cloudflare assets prepared at ${publicDir}`);
