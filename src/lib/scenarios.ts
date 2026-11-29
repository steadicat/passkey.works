import { CRITERIA_BY_ID, type CriterionId, type ValueId } from './criteria.ts';
import type { ServiceData } from './schema.ts';

/**
 * End-to-end "what if" scenarios, derived from criteria values.
 * Each rule is a small tree of requirements. A requirement passes when the
 * criterion's value is in `accept` (default: yes, plus `na`), fails when it's
 * a known value outside `accept`, and is unknown otherwise.
 */

export type Outcome = 'pass' | 'fail' | 'unknown';

type Rule =
  | { criterion: CriterionId; accept?: readonly ValueId[] }
  | { all: readonly Rule[] }
  | { any: readonly Rule[] };

export interface Scenario {
  id: string;
  /** What happens to you. */
  title: string;
  /** What should happen to the account. */
  desired: string;
  rule: Rule;
}

export const SCENARIOS = [
  {
    id: 'password-manager-stolen',
    title: 'Your entire password manager is stolen, decrypted',
    desired: 'The account stays secure',
    rule: {
      // Only what a password manager holds: the password, synced passkeys and authenticator seeds.
      // Email and SMS paths depend on other accounts, and have their own criteria and scenarios.
      all: [
        { criterion: 'require-physical-key' },
        { any: [{ criterion: 'totp-no-fallback' }, { criterion: 'totp-can-turn-off' }] },
      ],
    },
  },
  {
    id: 'new-phone',
    title: 'You get a brand-new phone',
    desired: 'The key alone gets you in',
    rule: {
      all: [
        { criterion: 'no-password-new-device' },
        { criterion: 'no-extra-step' },
        {
          any: [
            { criterion: 'mobile-web', accept: ['yes'] },
            { criterion: 'ios-app', accept: ['yes'] },
            { criterion: 'android-app', accept: ['yes'] },
          ],
        },
      ],
    },
  },
  {
    id: 'new-computer',
    title: 'You get a brand-new computer',
    desired: 'The key alone gets you in',
    rule: {
      all: [{ criterion: 'no-password-new-device' }, { criterion: 'no-extra-step' }, { criterion: 'web', accept: ['yes'] }],
    },
  },
  {
    id: 'primary-key-lost',
    title: 'You lose your main key',
    desired: 'Your backup key works, and you can revoke the lost one',
    rule: {
      all: [
        { criterion: 'three-plus-keys', accept: ['yes', 'partial'] },
        { criterion: 'remove-one-key' },
        { any: [
          { criterion: 'web', accept: ['yes', 'partial'] },
          { criterion: 'mobile-web', accept: ['yes', 'partial'] },
          { criterion: 'ios-app', accept: ['yes', 'partial'] },
          { criterion: 'android-app', accept: ['yes', 'partial'] },
        ] },
      ],
    },
  },
  {
    id: 'all-keys-destroyed',
    title: 'All your keys are destroyed',
    desired: 'You can still get back in, safely',
    rule: {
      all: [{ criterion: 'recovery-all-keys-lost' }, { criterion: 'recovery-no-instant-bypass' }],
    },
  },
  {
    id: 'phone-number-hijacked',
    title: 'Your phone number is hijacked',
    desired: 'The account stays secure',
    rule: {
      all: [
        { any: [{ criterion: 'sms-no-fallback' }, { criterion: 'sms-can-turn-off' }] },
        { criterion: 'sms-recovery-off' },
      ],
    },
  },
  {
    id: 'session-cookie-stolen',
    title: 'Your session cookie is stolen',
    desired: 'Security changes still need the key',
    rule: { criterion: 'no-password-security-changes' },
  },
] as const satisfies readonly Scenario[];

export type ScenarioId = (typeof SCENARIOS)[number]['id'];

export interface Reason {
  criterion: CriterionId;
  label: string;
  value: ValueId;
  outcome: Outcome;
}

export interface ScenarioResult {
  outcome: Outcome;
  /** Every leaf requirement and how it came out, in rule order. */
  reasons: Reason[];
}

type CriteriaMap = ServiceData['criteria'];

function evaluate(rule: Rule, criteria: CriteriaMap, reasons: Reason[]): Outcome {
  if ('criterion' in rule) {
    const value: ValueId = criteria[rule.criterion]?.value ?? 'unknown';
    const accept: readonly ValueId[] = rule.accept ?? ['yes', 'na'];
    const outcome: Outcome = value === 'unknown' ? 'unknown' : accept.includes(value) ? 'pass' : 'fail';
    reasons.push({ criterion: rule.criterion, label: CRITERIA_BY_ID[rule.criterion].label, value, outcome });
    return outcome;
  }
  const outcomes = ('all' in rule ? rule.all : rule.any).map((r) => evaluate(r, criteria, reasons));
  if ('all' in rule) {
    if (outcomes.includes('fail')) return 'fail';
    if (outcomes.includes('unknown')) return 'unknown';
    return 'pass';
  }
  if (outcomes.includes('pass')) return 'pass';
  if (outcomes.includes('unknown')) return 'unknown';
  return 'fail';
}

export function deriveScenario(scenario: Scenario, criteria: CriteriaMap): ScenarioResult {
  const reasons: Reason[] = [];
  const outcome = evaluate(scenario.rule, criteria, reasons);
  return { outcome, reasons };
}

export function deriveAll(criteria: CriteriaMap): Record<ScenarioId, ScenarioResult> {
  return Object.fromEntries(SCENARIOS.map((s) => [s.id, deriveScenario(s, criteria)])) as Record<
    ScenarioId,
    ScenarioResult
  >;
}

/** The criteria a rule depends on, for documentation. */
export function ruleCriteria(rule: Rule): CriterionId[] {
  if ('criterion' in rule) return [rule.criterion];
  return ('all' in rule ? rule.all : rule.any).flatMap(ruleCriteria);
}

/** A readable description of a rule, e.g. "A and (B or C)". */
export function describeRule(rule: Rule, top = true): string {
  if ('criterion' in rule) {
    const label = CRITERIA_BY_ID[rule.criterion].label;
    return rule.accept?.includes('partial') ? `${label} (at least partly)` : label;
  }
  const parts = ('all' in rule ? rule.all : rule.any).map((r) => describeRule(r, false));
  const joined = parts.join('all' in rule ? ' and ' : ' or ');
  return top || parts.length === 1 ? joined : `(${joined})`;
}
