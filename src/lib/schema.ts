import { z } from 'zod';
import {
  CRITERION_IDS,
  ENVIRONMENT_IDS,
  EVIDENCE_IDS,
  OUTCOME_IDS,
  VALUE_IDS,
} from './criteria.ts';
import { CATEGORY_IDS } from './categories.ts';

const isoDate = z.iso.date();
/** A full date, or a month when only that is known ("2026-11"). */
const checkedDate = z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, 'Use YYYY-MM or YYYY-MM-DD');
const httpUrl = z.url({ protocol: /^https?$/ });

export const Evidence = z.enum(EVIDENCE_IDS);
export const Value = z.enum(VALUE_IDS);
export const Outcome = z.enum(OUTCOME_IDS);

/**
 * Shared rules for anything that carries a claim:
 * - a known value needs an evidence level;
 * - anything but `tested` must cite at least one source;
 * - `tested` must say how (device, browser or app, key) in the note.
 */
function claimRules(
  known: boolean,
  x: { evidence?: string | undefined; sources: string[]; note?: string | undefined },
  ctx: z.RefinementCtx,
) {
  if (!known) return;
  if (!x.evidence) {
    ctx.addIssue({ code: 'custom', message: 'A known value needs an evidence level', path: ['evidence'] });
    return;
  }
  if (x.evidence !== 'tested' && x.sources.length === 0) {
    ctx.addIssue({
      code: 'custom',
      message: `Evidence "${x.evidence}" needs at least one source URL`,
      path: ['sources'],
    });
  }
  if ((x.evidence === 'tested' || x.evidence === 'inferred') && !x.note?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message:
        x.evidence === 'tested'
          ? 'Tested values need a note naming the device, browser or app, and key'
          : 'Inferred values need a note explaining the reasoning',
      path: ['note'],
    });
  }
}

export const CriterionValue = z
  .object({
    value: Value,
    evidence: Evidence.optional(),
    detail: z.string().optional(),
    note: z.string().optional(),
    sources: z.array(httpUrl).default([]),
    checked: checkedDate.optional(),
  })
  .strict()
  .superRefine((x, ctx) => claimRules(x.value !== 'unknown', x, ctx));

export const MatrixCell = z
  .object({
    outcome: Outcome,
    evidence: Evidence.optional(),
    note: z.string().optional(),
    sources: z.array(httpUrl).default([]),
    checked: checkedDate.optional(),
  })
  .strict()
  .superRefine((x, ctx) => claimRules(x.outcome !== 'untested', x, ctx));

/**
 * A warning, not a criterion: evidence that the service's own pages contradict each other,
 * or contradict what a test showed. Shown on the site's page; never scored.
 */
export const DocsConflict = z
  .object({
    note: z.string().min(1),
    evidence: Evidence,
    sources: z.array(httpUrl).default([]),
    checked: checkedDate.optional(),
  })
  .strict()
  .superRefine((x, ctx) => claimRules(true, x, ctx));

export const MatrixRow = z
  .object({ hardware: MatrixCell.optional(), synced: MatrixCell.optional() })
  .strict();

export const ImportRecord = z
  .object({
    from: z.enum(['2fa-directory', 'passkeyindex']),
    at: isoDate,
    /** The source's own record, verbatim, for provenance. */
    raw: z.record(z.string(), z.unknown()),
  })
  .strict();

export const PASSKEY_MODES = ['passwordless', 'mfa', 'both', 'step-up'] as const;

/** The object shape without cross-field rules (Astro's content layer needs an un-refined object). */
export const ServiceBase = z
  .object({
    $schema: z.string().optional(),
    name: z.string().min(1),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, digits and dashes'),
    url: httpUrl,
    domains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i)).min(1),
    categories: z.array(z.enum(CATEGORY_IDS)).default([]),
    /** ISO 3166-1 alpha-2; a leading "-" means "everywhere except". */
    regions: z.array(z.string().regex(/^-?[a-z]{2}$/)).default([]),
    summary: z.string().optional(),
    /** Required, with no "none": a site without passkey support can't be listed. */
    passkeyMode: z.enum(PASSKEY_MODES),
    /** false = imported only; shows no score until someone reviews it. */
    reviewed: z.boolean(),
    lastChecked: isoDate.optional(),
    docs: z
      .object({
        passkeys: httpUrl.optional(),
        recovery: httpUrl.optional(),
      })
      .strict()
      .default({}),
    criteria: z.partialRecord(z.enum(CRITERION_IDS), CriterionValue).default({}),
    signIn: z.partialRecord(z.enum(ENVIRONMENT_IDS), MatrixRow).default({}),
    docsConflict: DocsConflict.optional(),
    /** Markdown: the safe order of steps, waiting periods, limits, lockout risks. */
    migration: z.string().optional(),
    notes: z.string().optional(),
    imported: z.array(ImportRecord).default([]),
  })
  .strict();

/** The full schema, with cross-field rules. Used by the validator and the importers. */
export const Service = ServiceBase.superRefine((s, ctx) => {
    if (s.reviewed && !s.lastChecked) {
      ctx.addIssue({ code: 'custom', message: 'Reviewed services need lastChecked', path: ['lastChecked'] });
    }
  });

export type ServiceInput = z.input<typeof Service>;
export type ServiceData = z.output<typeof Service>;
export type CriterionValueData = z.output<typeof CriterionValue>;
export type MatrixCellData = z.output<typeof MatrixCell>;
export type PasskeyMode = (typeof PASSKEY_MODES)[number];
