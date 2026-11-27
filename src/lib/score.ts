import { SCORED_CRITERIA, type CriterionId } from './criteria.ts';
import type { MatrixCellData, ServiceData } from './schema.ts';

type CriteriaMap = ServiceData['criteria'];

export interface ScoreResult {
  /** 0–100, rounded. null when the service hasn't been reviewed. */
  percent: number | null;
  points: number;
  /** Scored criteria that apply (everything except `na`). */
  possible: number;
  /** Scored criteria with a known value (not unknown). */
  checked: number;
  /** Scored criteria marked no, regardless of evidence type. */
  failed: number;
  /** All scored criteria. */
  total: number;
}

const POINTS = { yes: 1, partial: 0.5, no: 0, unknown: 0 } as const;

type Observations = Pick<ServiceData, 'criteria'> & Partial<Pick<ServiceData, 'signIn'>>;

/** Apply the directory's inference before computing scores, scenarios, filters, and evidence. */
export function resolveCriteria({ criteria, signIn }: Observations): CriteriaMap {
  const familiar = criteria['no-password-familiar'];
  const fresh = criteria['no-password-new-device'];
  if (familiar?.value !== 'no' || (fresh && fresh.value !== 'unknown')) return criteria;
  const freshResults = [signIn?.['desktop-fresh']?.hardware, signIn?.['mobile-web-fresh']?.hardware]
    .filter((cell): cell is MatrixCellData => !!cell && cell.outcome !== 'untested');
  const [first] = freshResults;
  if (first) {
    const works = first.outcome === 'works';
    const mixed = freshResults.some((cell) => (cell.outcome === 'works') !== works);
    return {
      ...criteria,
      'no-password-new-device': {
        value: mixed ? 'partial' : works ? 'yes' : 'no',
        evidence: mixed ? 'inferred' : first.evidence,
        note: mixed ? 'The physical key alone worked in one fresh browser and failed in the other.' : first.note,
        sources: [...new Set(freshResults.flatMap((cell) => cell.sources))],
        checked: first.checked,
      },
    };
  }
  return {
    ...criteria,
    'no-password-new-device': {
      value: 'no',
      evidence: 'inferred',
      note: 'The physical key alone could not sign in on a familiar device. We expect the same on a new device.',
      sources: [...new Set([...familiar.sources, ...(fresh?.sources ?? [])])],
      checked: familiar.checked,
    },
  };
}

export function score(service: Observations & Pick<ServiceData, 'reviewed'>): ScoreResult {
  return scoreCriteria(resolveCriteria(service), service.reviewed);
}

export function scoreCriteria(criteria: CriteriaMap, reviewed = true, rubric = SCORED_CRITERIA): ScoreResult {
  let points = 0;
  let possible = 0;
  let checked = 0;
  let failed = 0;
  for (const c of rubric) {
    const v = criteria[c.id as CriterionId]?.value ?? 'unknown';
    if (v === 'na') {
      checked++;
      continue;
    }
    possible++;
    if (v !== 'unknown') checked++;
    if (v === 'no') failed++;
    points += POINTS[v];
  }
  const percent = reviewed && possible > 0 ? Math.round((points / possible) * 100) : null;
  return { percent, points, possible, checked, failed, total: rubric.length };
}

/** A coarse band for colouring and sorting. */
export function band(percent: number | null): 'none' | 'low' | 'mid' | 'high' {
  if (percent === null) return 'none';
  if (percent >= 75) return 'high';
  if (percent >= 45) return 'mid';
  return 'low';
}
