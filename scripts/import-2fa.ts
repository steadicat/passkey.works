/**
 * Import passkey-supporting sites from 2FA Directory (github.com/2factorauth/passkeys, CC BY 4.0).
 *
 *   npm run import:2fa            # clone or update the repo in .cache/, then import
 *   npm run import:2fa -- --dry   # show what would change
 *
 * Only sets fields the importer owns. Never touches a file with `reviewed: true`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE_DIR, applyPlan, readServices, today } from './lib/fs.ts';
import { indexExisting, planWrites, servicesFromTwoFa, type TwoFaEntry } from './lib/import.ts';

const REPO = 'https://github.com/2factorauth/passkeys.git';
const dir = join(CACHE_DIR, '2fa-passkeys');
const dry = process.argv.includes('--dry');

if (!existsSync(dir)) {
  execFileSync('git', ['clone', '--quiet', '--depth', '1', REPO, dir], { stdio: 'inherit' });
} else if (!process.argv.includes('--offline')) {
  execFileSync('git', ['-C', dir, 'pull', '--quiet', '--ff-only'], { stdio: 'inherit' });
}
const commit = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();

const entries: TwoFaEntry[] = [];
const entriesDir = join(dir, 'entries');
for (const letter of readdirSync(entriesDir)) {
  for (const f of readdirSync(join(entriesDir, letter))) {
    if (!f.endsWith('.json')) continue;
    const json = JSON.parse(readFileSync(join(entriesDir, letter, f), 'utf8')) as Record<string, TwoFaEntry['data']>;
    for (const [name, data] of Object.entries(json)) {
      entries.push({ domain: f.replace(/\.json$/, ''), name, data });
    }
  }
}

const incoming = servicesFromTwoFa(entries, today());
const plan = planWrites(incoming, indexExisting(readServices()), '2fa-directory');

console.log(
  `2FA Directory @ ${commit}: ${entries.length} entries, ${incoming.length} services with passkey support`,
);
if (dry) {
  for (const p of plan) console.log(p.action, p.action === 'skip' ? `${p.slug} (${p.reason})` : p.service.slug);
} else {
  console.log(applyPlan(plan));
}
