import { GROUPS, criteriaInGroup } from './criteria.ts';
import type { Entry } from './data.ts';

export function earnsGold({ score, criteria }: Pick<Entry, 'score' | 'criteria'>): boolean {
  if (score.percent === null) return false;
  return score.failed === 0 || (score.failed === 1 && criteria['password-off']?.value === 'no');
}

export const DIRECTORY_GROUPS = GROUPS.map((group) => ({
  ...group,
  columns: criteriaInGroup(group.id),
}));
