import { describe, expect, it } from 'vitest';
import { CRITERIA, GROUPS, SCORED_CRITERIA, type CriterionId } from '../src/lib/criteria.ts';
import { DIRECTORY_GROUPS, earnsGold } from '../src/lib/directory.ts';
import { band, resolveCriteria, score, scoreCriteria } from '../src/lib/score.ts';
import type { CriterionValueData, MatrixCellData, ServiceData } from '../src/lib/schema.ts';

type Criteria = ServiceData['criteria'];
const v = (value: 'yes' | 'partial' | 'no' | 'unknown' | 'na') => ({ value, sources: [] });

function all(value: Parameters<typeof v>[0]): Criteria {
  return Object.fromEntries(SCORED_CRITERIA.map((c) => [c.id, v(value)])) as Criteria;
}

describe('new-device sign-in', () => {
  const familiar: CriterionValueData = {
    value: 'no', evidence: 'tested', sources: ['https://example.org/sign-in'], checked: '2026-11',
  };
  const criteria: Criteria = { 'no-password-familiar': familiar };

  it('infers a failure for an absent or unknown result and keeps the original observation', () => {
    for (const input of [criteria, { ...criteria, 'no-password-new-device': v('unknown') }]) {
      const result = resolveCriteria({ criteria: input })['no-password-new-device'];
      expect(result).toMatchObject({ value: 'no', evidence: 'inferred', sources: familiar.sources, checked: '2026-11' });
      expect(input['no-password-new-device']?.value).not.toBe('no');
      expect(score({ criteria: input, reviewed: true })).toMatchObject({ points: 1, checked: 3 });
    }
  });

  it('keeps specific new-device findings and only infers from a definite failure', () => {
    for (const value of ['yes', 'partial', 'no', 'na'] as const) {
      const input = { ...criteria, 'no-password-new-device': v(value) };
      expect(resolveCriteria({ criteria: input })).toBe(input);
    }
    for (const value of ['yes', 'partial', 'unknown', 'na'] as const) {
      const input = { 'no-password-familiar': v(value) };
      expect(resolveCriteria({ criteria: input })).toBe(input);
    }
  });

  it('uses fresh-browser hardware observations before applying the fallback', () => {
    const hardware: MatrixCellData = {
      outcome: 'works', evidence: 'tested', sources: [], note: 'The key alone worked in a fresh browser.',
    };
    const signIn = { 'desktop-fresh': { hardware } };
    expect(resolveCriteria({ criteria, signIn })['no-password-new-device']).toMatchObject({
      value: 'yes', evidence: 'tested', note: hardware.note,
    });
    const mixed = resolveCriteria({
      criteria,
      signIn: { ...signIn, 'mobile-web-fresh': { hardware: { ...hardware, outcome: 'password' } } },
    });
    expect(mixed['no-password-new-device']?.value).toBe('partial');
    const syncedOnly = resolveCriteria({ criteria, signIn: { 'desktop-fresh': { synced: hardware } } });
    expect(syncedOnly['no-password-new-device']?.evidence).toBe('inferred');
  });
});

describe('score', () => {
  it('defaults safe migration to an inferred pass for reviewed services except Google', () => {
    const service = { slug: 'example', reviewed: true, criteria: {} };
    for (const criteria of [{}, { 'safe-migration': v('unknown') }]) {
      expect(resolveCriteria({ ...service, criteria })['safe-migration']).toMatchObject({ value: 'yes', evidence: 'inferred' });
      expect(score({ ...service, criteria }).points).toBe(1);
    }
    expect(resolveCriteria({ ...service, reviewed: false })).toEqual({});
    expect(resolveCriteria({ ...service, slug: 'google' })).toEqual({});
    for (const value of ['yes', 'no', 'partial', 'na'] as const) {
      const criteria = { 'safe-migration': v(value) };
      expect(resolveCriteria({ ...service, criteria })).toBe(criteria);
    }
  });

  it('counts safe migration toward the recovery score', () => {
    expect(SCORED_CRITERIA).toHaveLength(38);
    expect(SCORED_CRITERIA).toContainEqual(expect.objectContaining({ id: 'safe-migration', group: 'recovery' }));
  });

  it('scores 100 when every scored criterion is yes', () => {
    expect(scoreCriteria(all('yes'))).toMatchObject({ percent: 100, checked: 38, possible: 38, total: 38 });
  });

  it('counts unknown as zero but not as checked', () => {
    const r = scoreCriteria({});
    expect(r).toMatchObject({ percent: 0, checked: 0, possible: 38 });
  });

  it('counts partial as half', () => {
    const r = scoreCriteria(all('partial'));
    expect(r.points).toBe(19);
    expect(r.percent).toBe(50);
    expect(r.failed).toBe(0);
  });

  it('drops na from the denominator but counts it as checked', () => {
    const criteria = { ...all('yes'), 'ios-app': v('na'), 'android-app': v('na') } as Criteria;
    expect(scoreCriteria(criteria)).toMatchObject({ percent: 100, possible: 36, checked: 38 });
  });

  it('counts every criterion, including the ones that used to be tracked', () => {
    expect(CRITERIA.every((c) => c.scored)).toBe(true);
    const criteria = { 'human-recovery': v('yes'), 'session-review': v('yes') } as Criteria;
    expect(scoreCriteria(criteria).points).toBe(2);
  });

  it('accounts for every point exactly once in the homepage breakdown', () => {
    const criteria = { ...all('yes'), 'ios-app': v('na'), 'remove-one-key': v('partial') };
    const parts = DIRECTORY_GROUPS.filter((g) => g.scored).map((g) => ({
      label: g.label,
      ...scoreCriteria(criteria, true, g.columns),
    }));
    const overall = scoreCriteria(criteria);
    expect(parts.reduce((sum, part) => sum + part.points, 0)).toBe(overall.points);
    expect(parts.reduce((sum, part) => sum + part.possible, 0)).toBe(overall.possible);
    expect(parts.map((part) => part.label)).toEqual(GROUPS.filter((g) => g.scored).map((g) => g.label));
  });

  it('returns no percent for unreviewed services', () => {
    expect(scoreCriteria(all('yes'), false).percent).toBeNull();
  });

  it('bands scores', () => {
    expect(band(null)).toBe('none');
    expect(band(20)).toBe('low');
    expect(band(60)).toBe('mid');
    expect(band(90)).toBe('high');
  });

  it('uses unique criterion ids', () => {
    const ids = SCORED_CRITERIA.map((c) => c.id as CriterionId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Gold', () => {
  const criteria: Criteria = { 'no-password-familiar': { ...v('yes'), evidence: 'documented' } };
  const qualifies = (criteria: Criteria, reviewed = true) => earnsGold({ criteria, score: score({ criteria, reviewed }) });

  it('accepts a reviewed service with partial and unknown results', () => {
    expect(qualifies({
      ...criteria, 'three-plus-keys': v('partial'), 'no-password-new-device': v('unknown'),
    })).toBe(true);
  });

  it.each(['tested', 'documented', 'reported', 'inferred'] as const)('exempts only password-off from %s failures', (evidence) => {
    for (const criterion of SCORED_CRITERIA) {
      const results = { ...criteria, [criterion.id]: { ...v('no'), evidence } };
      expect(qualifies(results)).toBe(criterion.id === 'password-off');
      expect(qualifies({ ...results, 'password-off': v('no') })).toBe(criterion.id === 'password-off');
    }
  });

  it('still deducts the password-off point when awarding Gold', () => {
    const results = { ...all('yes'), 'password-off': v('no') };
    expect(scoreCriteria(results)).toMatchObject({ points: 37, possible: 38, failed: 1 });
    expect(qualifies(results)).toBe(true);
    expect(qualifies(results, false)).toBe(false);
  });

  it('excludes unreviewed sites even when they have no recorded failures', () => {
    expect(qualifies(criteria, false)).toBe(false);
    expect(qualifies({}, false)).toBe(false);
  });

  it('counts the former tracked criteria toward the award', () => {
    const results: Criteria = { ...criteria, 'human-recovery': { ...v('no'), evidence: 'tested' } };
    expect(qualifies(results)).toBe(false);
  });
});
