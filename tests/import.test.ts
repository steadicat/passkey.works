import { describe, expect, it } from 'vitest';
import {
  indexExisting,
  planWrites,
  serialize,
  serviceFromPasskeyIndex,
  servicesFromTwoFa,
  slugify,
  type TwoFaEntry,
} from '../scripts/lib/import.ts';
import { validateFiles } from '../scripts/lib/validate.ts';
import { Service, type ServiceInput } from '../src/lib/schema.ts';

const AT = '2026-11-26';
const e = (domain: string, name: string, data: TwoFaEntry['data']): TwoFaEntry => ({ domain, name, data });

describe('2FA Directory import', () => {
  it('skips entries without passkey support', () => {
    const out = servicesFromTwoFa(
      [
        e('nopasskeys.com', 'No Passkeys', { contact: { email: 'x@example.com' } } as never),
        e('yes.com', 'Yes', { passwordless: 'allowed' }),
      ],
      AT,
    );
    expect(out.map((s) => s.slug)).toEqual(['yes']);
  });

  it('maps passkey flags to a mode and leaves criteria empty', () => {
    const [a, b, c] = servicesFromTwoFa(
      [
        e('a.com', 'A', { passwordless: 'allowed' }),
        e('b.com', 'B', { mfa: 'allowed' }),
        e('c.com', 'C', { passwordless: 'allowed', mfa: 'required' }),
      ],
      AT,
    );
    expect([a!.passkeyMode, b!.passkeyMode, c!.passkeyMode]).toEqual(['passwordless', 'mfa', 'both']);
    expect(a!.criteria).toEqual({});
    expect(a!.reviewed).toBe(false);
  });

  it('merges products of one account that share docs', () => {
    const doc = 'https://safety.google/authentication/passkey/';
    const out = servicesFromTwoFa(
      [
        e('drive.google.com', 'Google Drive', { passwordless: 'allowed', documentation: doc, categories: 'backup' }),
        e('mail.google.com', 'Gmail', { passwordless: 'allowed', documentation: doc, categories: 'email' }),
        e('cloud.google.com', 'Google Cloud', { mfa: 'allowed', documentation: 'https://cloud.google.com/x' }),
      ],
      AT,
    );
    const google = out.find((s) => s.slug === 'google')!;
    expect(google.domains.sort()).toEqual(['drive.google.com', 'mail.google.com']);
    expect(google.categories).toEqual(expect.arrayContaining(['backup', 'email']));
    expect(google.imported).toHaveLength(2);
    expect(out).toHaveLength(2);
  });

  it('merges entries that share a domain', () => {
    const out = servicesFromTwoFa(
      [
        e('nordpass.com', 'NordPass', { passwordless: 'allowed', 'additional-domains': ['nordaccount.com'] }),
        e('nordvpn.com', 'NordVPN', { passwordless: 'allowed', 'additional-domains': ['nordaccount.com'] }),
      ],
      AT,
    );
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe('Nord Account');
  });

  it('produces valid services', () => {
    const out = servicesFromTwoFa([e('x.com', 'X', { passwordless: 'allowed', regions: ['us'] })], AT);
    expect(Service.safeParse(out[0]).success).toBe(true);
  });
});

describe('passkeyindex import', () => {
  it('takes facts only and skips sites with no flags', () => {
    const s = serviceFromPasskeyIndex(
      { site_company_name: 'Acme', site_url: 'https://help.acme.com/passkeys', logo: 'x.svg', features: { login: true } },
      AT,
    )!;
    expect(s.domains).toEqual(['acme.com']);
    expect(s.docs).toEqual({ passkeys: 'https://help.acme.com/passkeys' });
    expect(s.imported?.[0]?.raw).not.toHaveProperty('logo');
    expect(
      serviceFromPasskeyIndex({ site_company_name: 'None', site_url: 'https://none.com', features: {} }, AT),
    ).toBeNull();
  });
});

describe('planWrites', () => {
  const reviewed: ServiceInput = {
    name: 'Acme',
    slug: 'acme',
    url: 'https://acme.com',
    domains: ['acme.com'],
    passkeyMode: 'both',
    reviewed: true,
    lastChecked: AT,
    criteria: { web: { value: 'yes', evidence: 'tested', note: 'Mac, Safari, YubiKey 5C' } },
  };

  it('never touches a reviewed file', () => {
    const incoming = servicesFromTwoFa([e('acme.com', 'Acme Corp', { mfa: 'allowed' })], AT);
    const plan = planWrites(incoming, indexExisting([reviewed]), '2fa-directory');
    expect(plan).toEqual([{ action: 'skip', slug: 'acme', reason: 'reviewed' }]);
  });

  it('updates only importer-owned fields on unreviewed files', () => {
    const existing: ServiceInput = { ...reviewed, reviewed: false, summary: 'Hand-written', passkeyMode: 'mfa' };
    const incoming = servicesFromTwoFa([e('acme.com', 'Acme', { passwordless: 'allowed' })], AT);
    const [item] = planWrites(incoming, indexExisting([existing]), '2fa-directory');
    expect(item!.action).toBe('update');
    if (item!.action !== 'update') return;
    expect(item!.service.passkeyMode).toBe('passwordless');
    expect(item!.service.summary).toBe('Hand-written');
    expect(item!.service.criteria).toEqual(existing.criteria);
  });

  it('does not let the secondary source duplicate a domain', () => {
    const existing = servicesFromTwoFa([e('acme.com', 'Acme', { passwordless: 'allowed' })], AT);
    const incoming = [
      serviceFromPasskeyIndex(
        { site_company_name: 'ACME Inc', site_url: 'https://www.acme.com', features: { login: true } },
        AT,
      )!,
    ];
    const plan = planWrites(incoming, indexExisting(existing), 'passkeyindex');
    expect(plan[0]!.action).toBe('skip');
  });

  it('renames on slug collisions instead of overwriting', () => {
    const existing = servicesFromTwoFa([e('acme.com', 'Acme', { passwordless: 'allowed' })], AT);
    const incoming = servicesFromTwoFa([e('acme.de', 'Acme', { passwordless: 'allowed' })], AT);
    const plan = planWrites(incoming, indexExisting(existing), '2fa-directory');
    expect(plan[0]).toMatchObject({ action: 'create', service: { slug: 'acme-acme-de' } });
  });
});

describe('validation', () => {
  const file = (slug: string, json: unknown) => ({ file: `data/services/${slug}.json`, json });
  const base = { name: 'A', slug: 'a', url: 'https://a.com', domains: ['a.com'], passkeyMode: 'mfa', reviewed: false };

  it('rejects a site without a passkey mode', () => {
    const { passkeyMode: _, ...noMode } = base;
    expect(validateFiles([file('a', noMode)]).some((f) => f.level === 'error')).toBe(true);
    expect(validateFiles([file('a', { ...base, passkeyMode: 'none' })]).some((f) => f.level === 'error')).toBe(true);
  });

  it('requires sources for documented claims and notes for tested ones', () => {
    const documented = { ...base, criteria: { web: { value: 'yes', evidence: 'documented' } } };
    const tested = { ...base, criteria: { web: { value: 'yes', evidence: 'tested' } } };
    expect(validateFiles([file('a', documented)])[0]!.message).toMatch(/source/);
    expect(validateFiles([file('a', tested)])[0]!.message).toMatch(/device/);
  });

  it('rejects slug/filename mismatches and duplicate domains', () => {
    expect(validateFiles([file('b', base)])[0]!.message).toMatch(/filename/);
    const dup = validateFiles([file('a', base), file('c', { ...base, slug: 'c' })]);
    expect(dup.some((f) => /already claimed/.test(f.message))).toBe(true);
  });

  it('warns when criteria contradict the matrix', () => {
    const json = {
      ...base,
      criteria: { 'ios-app': { value: 'yes', evidence: 'tested', note: 'iPhone 16, app 5.2, YubiKey 5C NFC' } },
      signIn: { 'ios-app': { hardware: { outcome: 'not-offered', evidence: 'tested', note: 'same' } } },
    };
    const f = validateFiles([file('a', json)]);
    expect(f).toEqual([expect.objectContaining({ level: 'warning' })]);
  });

  it('accepts "no password on a new device: no" next to a key that also needed the password', () => {
    const json = {
      ...base,
      criteria: { 'no-password-new-device': { value: 'no', evidence: 'documented', sources: ['https://a.com/help'] } },
      signIn: { 'desktop-fresh': { hardware: { outcome: 'password', evidence: 'documented', sources: ['https://a.com/help'] } } },
    };
    expect(validateFiles([file('a', json)])).toEqual([]);
  });

  it('accepts conflicting sources in a criterion and rejects the old service-wide field', () => {
    const finding = {
      value: 'no', evidence: 'tested', note: 'Desktop login required a password. The FAQ describes passwordless sign-in.',
      sources: ['https://a.com/faq', 'https://a.com/guide'],
    };
    expect(validateFiles([file('a', { ...base, criteria: { 'no-password-familiar': finding } })])).toEqual([]);
    expect(validateFiles([file('a', { ...base, docsConflict: finding })])[0]!.message).toMatch(/docsConflict/);
  });

  it('serializes stably', () => {
    const s = servicesFromTwoFa([e('x.com', 'X', { passwordless: 'allowed' })], AT)[0]!;
    expect(serialize(s)).toBe(serialize(JSON.parse(serialize(s))));
    expect(slugify('Café & Co.')).toBe('cafe-and-co');
  });
});
