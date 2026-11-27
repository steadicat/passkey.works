import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ServiceInput } from '../../src/lib/schema.ts';
import { serialize, type PlanItem } from './import.ts';

export const ROOT = resolve(import.meta.dirname, '../..');
export const SERVICES_DIR = join(ROOT, 'data/services');
export const CACHE_DIR = join(ROOT, '.cache');

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function readServiceFiles(): Array<{ file: string; raw: string; json: unknown }> {
  if (!existsSync(SERVICES_DIR)) return [];
  return readdirSync(SERVICES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const file = join(SERVICES_DIR, f);
      const raw = readFileSync(file, 'utf8');
      return { file, raw, json: JSON.parse(raw) as unknown };
    });
}

export function readServices(): ServiceInput[] {
  return readServiceFiles().map((f) => f.json as ServiceInput);
}

export function applyPlan(plan: PlanItem[]): { created: number; updated: number; unchanged: number; skipped: number } {
  mkdirSync(SERVICES_DIR, { recursive: true });
  let created = 0,
    updated = 0,
    unchanged = 0,
    skipped = 0;
  for (const item of plan) {
    if (item.action === 'skip') {
      skipped++;
      continue;
    }
    const file = join(SERVICES_DIR, `${item.service.slug}.json`);
    const text = serialize(item.service);
    if (existsSync(file) && readFileSync(file, 'utf8') === text) {
      unchanged++;
      continue;
    }
    writeFileSync(file, text);
    if (item.action === 'create') created++;
    else updated++;
  }
  return { created, updated, unchanged, skipped };
}
