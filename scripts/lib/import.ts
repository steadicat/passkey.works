/**
 * Pure helpers shared by the importers. No I/O here, so it can be unit-tested.
 */
import { getDomain, getHostname } from 'tldts';
import { CATEGORY_IDS, type CategoryId } from '../../src/lib/categories.ts';
import type { PasskeyMode, ServiceInput } from '../../src/lib/schema.ts';

export const SCHEMA_REF = '../schema.json';

/** A 2FA Directory entry file: `entries/<x>/<domain>.json` → `{ [name]: data }`. */
export interface TwoFaEntry {
  domain: string;
  name: string;
  data: {
    url?: string;
    'additional-domains'?: string[];
    passwordless?: 'allowed' | 'required';
    mfa?: 'allowed' | 'required';
    documentation?: string;
    recovery?: string;
    notes?: string;
    categories?: string | string[];
    regions?: string[];
    [k: string]: unknown;
  };
}

/** Names to use when several 2FA entries collapse into one account. */
const CANONICAL_NAMES: Record<string, string> = {
  'google.com': 'Google',
  'nordaccount.com': 'Nord Account',
};

export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function registrable(domainOrUrl: string): string {
  const host = getHostname(domainOrUrl.includes('://') ? domainOrUrl : `https://${domainOrUrl}`) ?? domainOrUrl;
  return (getDomain(host) ?? host).toLowerCase();
}

export function passkeyMode(passwordless: boolean, mfa: boolean): PasskeyMode | null {
  if (passwordless && mfa) return 'both';
  if (passwordless) return 'passwordless';
  if (mfa) return 'mfa';
  return null;
}

function toArray<T>(x: T | T[] | undefined): T[] {
  return x === undefined ? [] : Array.isArray(x) ? x : [x];
}

function commonWordPrefix(names: string[]): string {
  const split = names.map((n) => n.split(/\s+/));
  const out: string[] = [];
  for (let i = 0; ; i++) {
    const w = split[0]?.[i];
    if (!w || !split.every((s) => s[i] === w)) break;
    out.push(w);
  }
  return out.join(' ');
}

function uniq<T>(xs: T[]): T[] {
  return [...new Set(xs)];
}

/**
 * Turn 2FA Directory entries into services.
 * - Entries without a passkey flag are dropped: only passkey-supporting sites are listed.
 * - Entries on the same registrable domain that share a documentation URL are one account
 *   (Google Drive, Google Chat… → Google) and merge into a single service.
 * - Criteria stay empty: a "passwordless" listing doesn't show whether a physical key works.
 */
export function servicesFromTwoFa(entries: TwoFaEntry[], at: string): ServiceInput[] {
  const supported = entries.filter((e) => passkeyMode(!!e.data.passwordless, !!e.data.mfa));
  const domainsOf = (e: TwoFaEntry) =>
    uniq([e.domain, ...toArray(e.data['additional-domains'])].map((d) => d.toLowerCase()));

  // Union-find: entries join when they share a (registrable domain, docs URL) pair or any domain.
  const parent = supported.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const union = (a: number, b: number) => (parent[find(a)] = find(b));
  const firstByKey = new Map<string, number>();
  supported.forEach((e, i) => {
    const keys = [`doc:${registrable(e.domain)}|${e.data.documentation ?? e.domain}`, ...domainsOf(e).map((d) => `dom:${d}`)];
    for (const k of keys) {
      const j = firstByKey.get(k);
      if (j === undefined) firstByKey.set(k, i);
      else union(i, j);
    }
  });
  const groups = new Map<number, TwoFaEntry[]>();
  supported.forEach((e, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), e]));

  const services: ServiceInput[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => a.domain.length - b.domain.length || a.domain.localeCompare(b.domain));
    const domains = uniq(group.flatMap(domainsOf));
    const reg = registrable(group[0]!.domain);
    // The umbrella entry: the one listing the most domains, else the one on the bare registrable domain.
    const widest = [...group].sort((a, b) => domainsOf(b).length - domainsOf(a).length)[0]!;
    const primary =
      group.length > 1 && domainsOf(widest).length > 1 ? widest : (group.find((e) => e.domain === reg) ?? group[0]!);
    const override = domains.map((d) => CANONICAL_NAMES[d] ?? CANONICAL_NAMES[registrable(d)]).find(Boolean);
    const name =
      group.length === 1
        ? primary.name
        : (override ??
          (group.some((e) => e.domain === reg) || domainsOf(primary).length > 1 ? primary.name : null) ??
          (commonWordPrefix(group.map((e) => e.name)) || primary.name));

    const categories = uniq(group.flatMap((e) => toArray(e.data.categories))).filter((c): c is CategoryId =>
      (CATEGORY_IDS as readonly string[]).includes(c),
    );
    const anyGlobal = group.some((e) => !e.data.regions?.length);
    const regions = anyGlobal ? [] : uniq(group.flatMap((e) => e.data.regions ?? []));
    const pw = group.some((e) => e.data.passwordless);
    const mfa = group.some((e) => e.data.mfa);
    const notes = uniq(group.map((e) => e.data.notes).filter((n): n is string => !!n));

    services.push({
      $schema: SCHEMA_REF,
      name,
      slug: slugify(name),
      url: primary.data.url ?? `https://${primary.domain}`,
      domains,
      categories,
      regions,
      passkeyMode: passkeyMode(pw, mfa)!,
      reviewed: false,
      docs: {
        ...(primary.data.documentation ? { passkeys: primary.data.documentation } : {}),
        ...(group.find((e) => e.data.recovery) ? { recovery: group.find((e) => e.data.recovery)!.data.recovery } : {}),
      },
      ...(notes.length ? { notes: notes.join(' ') } : {}),
      criteria: {},
      signIn: {},
      imported: group.map((e) => ({
        from: '2fa-directory' as const,
        at,
        raw: { file: `entries/${e.domain[0]}/${e.domain}.json`, name: e.name, ...e.data },
      })),
    });
  }
  return dedupeSlugs(services);
}

/** passkeyindex.io website rows. */
export interface PasskeyIndexSite {
  site_company_name: string;
  site_url: string;
  features: { login?: boolean; mfa?: boolean };
  [k: string]: unknown;
}

export function serviceFromPasskeyIndex(site: PasskeyIndexSite, at: string): ServiceInput | null {
  const mode = passkeyMode(!!site.features.login, !!site.features.mfa);
  if (!mode) return null;
  let u: URL;
  try {
    u = new URL(site.site_url);
  } catch {
    return null;
  }
  const reg = registrable(u.hostname);
  const name = site.site_company_name.trim();
  const isDocsLink = u.pathname.length > 1 || (u.hostname !== reg && !u.hostname.startsWith('www.'));
  const { logo: _logo, ...raw } = site;
  return {
    $schema: SCHEMA_REF,
    name,
    slug: slugify(name),
    url: `https://${u.hostname.startsWith('www.') || u.hostname === reg ? u.hostname : reg}`,
    domains: [reg],
    categories: [],
    regions: [],
    passkeyMode: mode,
    reviewed: false,
    docs: isDocsLink ? { passkeys: site.site_url } : {},
    criteria: {},
    signIn: {},
    imported: [{ from: 'passkeyindex', at, raw }],
  };
}

/** Make slugs unique by appending the registrable domain to later collisions. */
export function dedupeSlugs<T extends { slug: string; domains: string[] }>(services: T[]): T[] {
  const seen = new Set<string>();
  return services.map((s) => {
    let slug = s.slug || slugify(s.domains[0]!);
    if (seen.has(slug)) slug = `${slug}-${slugify(registrable(s.domains[0]!))}`;
    let n = 2;
    while (seen.has(slug)) slug = `${s.slug}-${n++}`;
    seen.add(slug);
    return { ...s, slug };
  });
}

/** Fields an importer owns. Everything else (criteria, matrix, summary, migration…) is preserved. */
export const IMPORT_OWNED = [
  'name',
  'url',
  'domains',
  'categories',
  'regions',
  'passkeyMode',
  'docs',
  'notes',
  'imported',
] as const;

export type ExistingIndex = {
  bySlug: Map<string, ServiceInput>;
  /** domain → slug, for every domain any existing file claims. */
  byDomain: Map<string, string>;
  /** registrable domain → slug (first claimant), for loose matching of secondary sources. */
  byRegistrable: Map<string, string>;
};

export function indexExisting(existing: ServiceInput[]): ExistingIndex {
  const bySlug = new Map(existing.map((s) => [s.slug, s]));
  const byDomain = new Map<string, string>();
  const byRegistrable = new Map<string, string>();
  for (const s of existing)
    for (const d of s.domains) {
      byDomain.set(d.toLowerCase(), s.slug);
      const r = registrable(d);
      if (!byRegistrable.has(r)) byRegistrable.set(r, s.slug);
    }
  return { bySlug, byDomain, byRegistrable };
}

export type PlanItem =
  | { action: 'create'; service: ServiceInput }
  | { action: 'update'; service: ServiceInput }
  | { action: 'skip'; slug: string; reason: string };

/**
 * Decide what to write. Never touches a reviewed file; never adds a second
 * service for a domain another file already claims (unless it's the same import updating itself).
 */
export function planWrites(
  incoming: ServiceInput[],
  existing: ExistingIndex,
  source: '2fa-directory' | 'passkeyindex',
): PlanItem[] {
  const out: PlanItem[] = [];
  for (const s of incoming) {
    const owner =
      s.domains.map((d) => existing.byDomain.get(d)).find(Boolean) ??
      (source === 'passkeyindex' ? s.domains.map((d) => existing.byRegistrable.get(registrable(d))).find(Boolean) : undefined);
    const target = owner ? existing.bySlug.get(owner) : undefined;

    if (target?.reviewed) {
      out.push({ action: 'skip', slug: target.slug, reason: 'reviewed' });
      continue;
    }
    if (target) {
      const ownedByOtherSource = (target.imported ?? []).some((r) => r.from !== source);
      if (ownedByOtherSource && source === 'passkeyindex') {
        out.push({ action: 'skip', slug: target.slug, reason: 'already imported from another source' });
        continue;
      }
      const merged: ServiceInput = { ...target };
      for (const k of IMPORT_OWNED) {
        if (k === 'imported') {
          const prev = target.imported ?? [];
          const keepAt = (r: (typeof prev)[number]) =>
            prev.find((p) => p.from === r.from && JSON.stringify(p.raw) === JSON.stringify(r.raw))?.at ?? r.at;
          merged.imported = [
            ...prev.filter((r) => r.from !== source),
            ...(s.imported ?? []).map((r) => ({ ...r, at: keepAt(r) })),
          ];
        } else if (s[k] !== undefined) {
          (merged as Record<string, unknown>)[k] = s[k];
        }
      }
      if (s.notes === undefined) delete merged.notes;
      out.push({ action: 'update', service: { ...merged, slug: target.slug } });
      continue;
    }
    let slug = s.slug;
    if (existing.bySlug.has(slug)) slug = `${s.slug}-${slugify(registrable(s.domains[0]!))}`;
    for (let n = 2; existing.bySlug.has(slug); n++) slug = `${s.slug}-${n}`;
    const created = { ...s, slug };
    out.push({ action: 'create', service: created });
    // Later items in this run must see this one.
    existing.bySlug.set(slug, created);
    for (const d of created.domains) {
      existing.byDomain.set(d, slug);
      if (!existing.byRegistrable.has(registrable(d))) existing.byRegistrable.set(registrable(d), slug);
    }
  }
  return out;
}

const KEY_ORDER = [
  '$schema',
  'name',
  'slug',
  'url',
  'domains',
  'categories',
  'regions',
  'summary',
  'passkeyMode',
  'reviewed',
  'lastChecked',
  'docs',
  'criteria',
  'signIn',
  'docsConflict',
  'migration',
  'notes',
  'imported',
];

/** Stable JSON: known keys first in a fixed order, two-space indent, trailing newline. */
export function serialize(s: ServiceInput): string {
  const ordered: Record<string, unknown> = {};
  for (const k of KEY_ORDER) if ((s as Record<string, unknown>)[k] !== undefined) ordered[k] = (s as Record<string, unknown>)[k];
  for (const [k, v] of Object.entries(s)) if (!(k in ordered) && v !== undefined) ordered[k] = v;
  return `${JSON.stringify(ordered, null, 2)}\n`;
}
