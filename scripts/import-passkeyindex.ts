/**
 * Fill in sites from Bitwarden's passkeyindex.io that 2FA Directory doesn't list.
 * Facts only (name, domain, sign-in / MFA flags); logos are never copied. Run after import:2fa.
 *
 *   npm run import:passkeyindex [-- --dry]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE_DIR, applyPlan, readServices, today } from './lib/fs.ts';
import { indexExisting, planWrites, serviceFromPasskeyIndex, type PasskeyIndexSite } from './lib/import.ts';

const URL_ = 'https://passkeyindex.io/api/v1/data.json';
const cache = join(CACHE_DIR, 'passkeyindex.json');
const dry = process.argv.includes('--dry');

let text: string;
if (process.argv.includes('--offline') && existsSync(cache)) {
  text = readFileSync(cache, 'utf8');
} else {
  const res = await fetch(URL_, { headers: { 'user-agent': 'passkey.works importer' } });
  if (!res.ok) throw new Error(`${URL_}: HTTP ${res.status}`);
  text = await res.text();
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cache, text);
}

const data = JSON.parse(text) as { websites: PasskeyIndexSite[] };
const at = today();
const incoming = data.websites.map((s) => serviceFromPasskeyIndex(s, at)).filter((s) => s !== null);
const plan = planWrites(incoming, indexExisting(readServices()), 'passkeyindex');

console.log(`passkeyindex.io: ${data.websites.length} websites, ${incoming.length} with passkey support`);
if (dry) {
  for (const p of plan) console.log(p.action, p.action === 'skip' ? `${p.slug} (${p.reason})` : p.service.slug);
} else {
  console.log(applyPlan(plan));
}
