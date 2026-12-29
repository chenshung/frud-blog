import { cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const cloudflareDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(cloudflareDir, '..');
const publicDir = path.join(cloudflareDir, 'public');

// Refresh assets in place instead of deleting the whole ~580 MB tree on each
// build (trash-based removal on Windows can time out on large directories).
await mkdir(publicDir, { recursive: true });

const files = [
  'index.html', 'post.html', 'admin.html', 'qr-login.html', 'favicon.ico', 'app.js', 'admin.js', 'config.js',
  'docs.js', 'home.css', 'intro.css', 'styles.css', 'workbench.css',
  'admin.css', 'inspiration.css', 'glass.css', 'calm-dark.css',
];
const directories = ['assets', 'js', 'marathon', 'data/docs'];
const videoPartSize = 20 * 1024 * 1024;
const videoManifest = {};

// Overwrite in place with writeFile: cp() unlinks the destination first and
// trips the Windows bulk safe-delete guard when refreshing hundreds of assets.
async function copyIfChanged(sourcePath, targetPath) {
  try {
    const [src, dst] = await Promise.all([stat(sourcePath), stat(targetPath)]);
    if (src.size === dst.size && dst.mtimeMs >= src.mtimeMs) return;
  } catch { /* target missing */ }
  await writeFile(targetPath, await readFile(sourcePath));
}

for (const file of files) await copyIfChanged(path.join(root, file), path.join(publicDir, file));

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
    // Workers Static Assets rejects a single file above 25 MiB. Preserve large
    // MP4s byte-for-byte in 20 MiB pieces. The Worker serves the original URL
    // and streams the pieces back with HTTP Range support for video seeking.
    if (size > 24 * 1024 * 1024) {
      if (path.extname(sourcePath).toLowerCase() !== '.mp4') {
        console.warn(`Skipping unsupported oversized asset (${Math.round(size / 1024 / 1024)} MiB): ${sourcePath}`);
        continue;
      }
      const bytes = await readFile(sourcePath);
      const parts = [];
      for (let offset = 0, index = 0; offset < bytes.length; offset += videoPartSize, index++) {
        const partName = `${path.basename(sourcePath)}.part-${String(index).padStart(3, '0')}`;
        const partPath = path.join(target, partName);
        const part = bytes.subarray(offset, Math.min(offset + videoPartSize, bytes.length));
        await writeFile(partPath, part);
        parts.push({ path: `/${path.relative(publicDir, partPath).split(path.sep).join('/')}`, offset, size: part.length });
      }
      videoManifest[`/${path.relative(publicDir, targetPath).split(path.sep).join('/')}`] = { size: bytes.length, parts };
      console.log(`Preserved large video in ${parts.length} deployable pieces: ${sourcePath}`);
      continue;
    }
    await copyIfChanged(sourcePath, targetPath);
  }
}

for (const directory of directories) await copyDirectoryFiltered(path.join(root, directory), path.join(publicDir, directory));
if (Object.keys(videoManifest).length) {
  await writeFile(path.join(publicDir, 'video-parts.json'), JSON.stringify(videoManifest), 'utf8');
}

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
