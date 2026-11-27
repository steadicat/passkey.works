/**
 * Fetch each reviewed service's own favicon into public/icons/<slug>.<ext>.
 * Tries the site's HTML <link rel="icon"> / apple-touch-icon, then /favicon.ico.
 * Everything else falls back to a monogram tile.
 *
 *   npm run fetch-icons [-- --force]
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Service } from '../src/lib/schema.ts';
import { ROOT, readServiceFiles } from './lib/fs.ts';

const dir = join(ROOT, 'public/icons');
mkdirSync(dir, { recursive: true });
const force = process.argv.includes('--force');
const have = new Set(readdirSync(dir).map((f) => f.replace(/\.[^.]+$/, '')));
const UA = { 'user-agent': 'Mozilla/5.0 (passkey.works icon fetch)' };
const TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
};

async function candidates(site: string): Promise<string[]> {
  const out: string[] = [];
  try {
    const res = await fetch(site, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(10000) });
    const html = (await res.text()).slice(0, 200_000);
    const base = res.url;
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
    const pick = (re: RegExp) =>
      links
        .filter((l) => re.test(l))
        .map((l) => /href=["']([^"']+)["']/i.exec(l)?.[1])
        .filter((h): h is string => !!h)
        .map((h) => new URL(h, base).toString());
    out.push(...pick(/rel=["'][^"']*apple-touch-icon/i), ...pick(/rel=["'](?:shortcut )?icon["']/i));
    out.push(new URL('/favicon.ico', base).toString());
  } catch {
    out.push(new URL('/favicon.ico', site).toString());
  }
  return [...new Set(out)];
}

for (const { json } of readServiceFiles()) {
  const r = Service.safeParse(json);
  if (!r.success || !r.data.reviewed) continue;
  const s = r.data;
  if (have.has(s.slug) && !force) continue;
  let saved = false;
  for (const url of await candidates(s.url)) {
    try {
      const res = await fetch(url, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(10000) });
      const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
      const ext = TYPES[type];
      if (!res.ok || !ext) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100 || buf.length > 300_000) continue;
      // SVGs can carry scripts; only accept ones without script or event handlers.
      if (ext === 'svg' && /<script|\son\w+=/i.test(buf.toString('utf8'))) continue;
      const file = join(dir, `${s.slug}.${ext}`);
      if (existsSync(file) && !force) break;
      writeFileSync(file, buf);
      console.log(`${s.slug}: ${url}`);
      saved = true;
      break;
    } catch {
      /* try the next candidate */
    }
  }
  if (!saved) console.log(`${s.slug}: no icon (monogram)`);
}
