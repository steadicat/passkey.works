import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { getCollection } from 'astro:content';
import { CRITERIA, type CriterionId, type ValueId } from './criteria.ts';
import { deriveAll, type ScenarioId, type ScenarioResult } from './scenarios.ts';
import type { ServiceData } from './schema.ts';
import { resolveCriteria, scoreCriteria, type ScoreResult } from './score.ts';

export interface Entry extends ServiceData {
  score: ScoreResult;
  scenarios: Record<ScenarioId, ScenarioResult>;
  /** Filename in /icons, if a favicon was fetched for this service. */
  icon: string | null;
  hasTested: boolean;
}

let cache: Entry[] | null = null;

function iconFiles(): Map<string, string> {
  try {
    const dir = join(process.cwd(), 'public/icons');
    return new Map(
      readdirSync(dir)
        .filter((f) => /\.(png|svg|ico|webp|jpg)$/.test(f))
        .map((f) => [f.replace(/\.[^.]+$/, ''), f]),
    );
  } catch {
    return new Map();
  }
}

export async function getEntries(): Promise<Entry[]> {
  if (import.meta.env.PROD && cache) return cache;
  const icons = iconFiles();
  const services = await getCollection('services');
  cache = services
    .map(({ data }) => {
      const criteria = resolveCriteria(data);
      const hasTested =
        Object.values(data.criteria).some((c) => c?.evidence === 'tested') ||
        Object.values(data.signIn).some((r) => r?.hardware?.evidence === 'tested' || r?.synced?.evidence === 'tested');
      return {
        ...data,
        criteria,
        score: scoreCriteria(criteria, data.reviewed),
        scenarios: deriveAll(criteria),
        icon: icons.get(data.slug) ?? null,
        hasTested,
      };
    })
    .sort(byScoreThenName);
  return cache;
}

export function byScoreThenName(a: Entry, b: Entry): number {
  const sa = a.score.percent ?? -1;
  const sb = b.score.percent ?? -1;
  return sb - sa || b.score.checked - a.score.checked || a.name.localeCompare(b.name);
}

export function valueOf(e: Pick<ServiceData, 'criteria'>, id: CriterionId): ValueId {
  return e.criteria[id]?.value ?? 'unknown';
}

/** Numbered sources for a service: every URL cited anywhere, in criteria order. */
export function sourceIndex(e: ServiceData): Map<string, number> {
  const urls: string[] = [];
  const add = (u: string) => {
    if (!urls.includes(u)) urls.push(u);
  };
  for (const c of CRITERIA) for (const u of e.criteria[c.id]?.sources ?? []) add(u);
  for (const row of Object.values(e.signIn))
    for (const cell of [row?.hardware, row?.synced]) for (const u of cell?.sources ?? []) add(u);
  for (const u of e.docsConflict?.sources ?? []) add(u);
  return new Map(urls.map((u, i) => [u, i + 1]));
}

export const MODE_LABEL = {
  passwordless: 'Passkey sign-in',
  both: 'Passkey sign-in + 2FA',
  mfa: '2FA only',
  'step-up': 'Verification after sign-in',
} as const;

export function formatDate(iso: string | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    ...(d ? { day: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Minimal, safe Markdown: paragraphs, "- " bullets, **bold**, `code`, [links](https://…). */
export function miniMarkdown(md: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (s: string) =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>');
  const out: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (list) out.push(`<ul>${list.map((li) => `<li>${li}</li>`).join('')}</ul>`);
    list = null;
  };
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (/^[-*] /.test(line)) {
      (list ??= []).push(inline(line.slice(2)));
    } else if (/^\d+\. /.test(line)) {
      (list ??= []).push(inline(line.replace(/^\d+\. /, '')));
    } else if (line === '') {
      flush();
    } else {
      flush();
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  flush();
  return out.join('');
}

const HUES = [210, 25, 150, 280, 340, 45, 190, 0, 100, 250];
export function monogramColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `hsl(${HUES[h % HUES.length]} 45% 42%)`;
}

export function initials(name: string): string {
  const words = name.replace(/\(.*?\)|\[.*?\]/g, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (/^\d/.test(words[0]!)) return words[0]!.slice(0, 2);
  return (words.length > 1 ? words[0]![0]! + words[1]![0]! : words[0]!.slice(0, 2)).toUpperCase();
}
