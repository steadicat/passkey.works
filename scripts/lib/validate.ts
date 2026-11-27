/**
 * Validation beyond the Zod schema.
 * Errors: schema violations, slug ≠ filename, a domain claimed twice.
 * Warnings: a criterion contradicting the sign-in matrix; a file not in canonical format.
 */
import { basename } from 'node:path';
import { Service, type ServiceData } from '../../src/lib/schema.ts';
import { serialize } from './import.ts';

export interface Finding {
  file: string;
  level: 'error' | 'warning';
  message: string;
}

/** Which matrix cells back which platform criteria. */
const MATRIX_BACKING = {
  'no-password-new-device': ['desktop-fresh', 'mobile-web-fresh'],
  'mobile-web': ['mobile-web-known', 'mobile-web-fresh'],
  'ios-app': ['ios-app'],
  'android-app': ['android-app'],
  web: ['desktop-known', 'desktop-fresh', 'mobile-web-known', 'mobile-web-fresh'],
} as const;

export function consistencyWarnings(s: ServiceData): string[] {
  const out: string[] = [];
  for (const [criterion, envs] of Object.entries(MATRIX_BACKING)) {
    const v = s.criteria[criterion as keyof typeof MATRIX_BACKING]?.value;
    const cells = envs.map((e) => s.signIn[e]?.hardware?.outcome).filter((o) => o && o !== 'untested');
    if (!v || v === 'unknown' || cells.length === 0) continue;
    // For the no-password criterion, "password" and "extra-step" mean the key did NOT stand alone.
    const working =
      criterion === 'no-password-new-device' ? ['works'] : ['works', 'password', 'extra-step'];
    const anyWorks = cells.some((o) => working.includes(o!));
    const allBlocked = cells.every((o) => o === 'not-offered' || o === 'fails');
    if (v === 'yes' && allBlocked) out.push(`${criterion} is "yes" but the matrix shows the key not working (${envs.join(', ')})`);
    if (v === 'no' && anyWorks) out.push(`${criterion} is "no" but the matrix shows the key working (${envs.join(', ')})`);
  }
  const fresh = s.signIn['desktop-fresh']?.hardware?.outcome;
  const np = s.criteria['no-password-new-device']?.value;
  if (np === 'yes' && (fresh === 'password' || fresh === 'extra-step'))
    out.push(`no-password-new-device is "yes" but desktop-fresh shows "${fresh}"`);
  return out;
}

export function validateFiles(files: Array<{ file: string; json: unknown; raw?: string }>): Finding[] {
  const findings: Finding[] = [];
  const domains = new Map<string, string>();
  for (const { file, json, raw } of files) {
    const name = basename(file);
    const r = Service.safeParse(json);
    if (!r.success) {
      for (const issue of r.error.issues) {
        findings.push({ file: name, level: 'error', message: `${issue.path.join('.') || '(root)'}: ${issue.message}` });
      }
      continue;
    }
    const s = r.data;
    if (`${s.slug}.json` !== name) findings.push({ file: name, level: 'error', message: `slug "${s.slug}" must match the filename` });
    for (const d of s.domains) {
      const prev = domains.get(d);
      if (prev) findings.push({ file: name, level: 'error', message: `domain ${d} is already claimed by ${prev}` });
      else domains.set(d, name);
    }
    for (const w of consistencyWarnings(s)) findings.push({ file: name, level: 'warning', message: w });
    if (raw !== undefined && raw !== serialize(json as never)) {
      findings.push({ file: name, level: 'warning', message: 'not in canonical format (run `npm run format:data`)' });
    }
  }
  return findings;
}
