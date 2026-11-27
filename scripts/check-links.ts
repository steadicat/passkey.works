/**
 * Check that every source URL cited by reviewed services still responds.
 *
 *   npm run check-links [-- --all]   # --all also checks docs links on unreviewed sites
 */
import { Service } from '../src/lib/schema.ts';
import { readServiceFiles } from './lib/fs.ts';

const all = process.argv.includes('--all');
const urls = new Map<string, Set<string>>();
for (const { json } of readServiceFiles()) {
  const r = Service.safeParse(json);
  if (!r.success) continue;
  const s = r.data;
  if (!s.reviewed && !all) continue;
  const add = (u: string | undefined) => u && (urls.get(u) ?? urls.set(u, new Set()).get(u)!).add(s.slug);
  for (const c of Object.values(s.criteria)) c?.sources.forEach(add);
  for (const row of Object.values(s.signIn)) [row?.hardware, row?.synced].forEach((c) => c?.sources.forEach(add));
  add(s.docs.passkeys);
  add(s.docs.recovery);
}

async function check(url: string): Promise<number | string> {
  const opts = { redirect: 'follow' as const, signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (link check)' } };
  try {
    let res = await fetch(url, { ...opts, method: 'HEAD' });
    if (res.status === 405 || res.status === 403 || res.status === 404) res = await fetch(url, { ...opts, method: 'GET' });
    return res.status;
  } catch (e) {
    return (e as Error).name;
  }
}

const list = [...urls.keys()];
const bad: Array<[string, number | string]> = [];
const CONCURRENCY = 8;
for (let i = 0; i < list.length; i += CONCURRENCY) {
  const batch = list.slice(i, i + CONCURRENCY);
  const results = await Promise.all(batch.map(check));
  batch.forEach((u, j) => {
    const st = results[j]!;
    if (typeof st !== 'number' || st >= 400) bad.push([u, st]);
  });
}
for (const [u, st] of bad) console.log(`${st}\t${u}\t(${[...urls.get(u)!].join(', ')})`);
console.log(`${list.length} URLs checked, ${bad.length} failed`);
// Many help centers block bots (403); report but don't fail the run on those.
process.exit(bad.some(([, st]) => st === 404 || st === 410) ? 1 : 0);
