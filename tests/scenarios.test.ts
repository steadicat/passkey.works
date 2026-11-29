import { describe, expect, it } from 'vitest';
import { CRITERIA_BY_ID } from '../src/lib/criteria.ts';
import { SCENARIOS, deriveAll, deriveScenario, describeRule, ruleCriteria } from '../src/lib/scenarios.ts';
import type { ServiceData } from '../src/lib/schema.ts';

type Criteria = ServiceData['criteria'];
type V = 'yes' | 'partial' | 'no' | 'unknown' | 'na';
const crit = (o: Record<string, V>): Criteria =>
  Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value, sources: [] }])) as Criteria;
const byId = Object.fromEntries(SCENARIOS.map((s) => [s.id, s]));
const run = (id: string, o: Record<string, V>) => deriveScenario(byId[id]!, crit(o)).outcome;

describe('scenarios', () => {
  it('only reference real criteria', () => {
    for (const s of SCENARIOS) for (const id of ruleCriteria(s.rule)) expect(CRITERIA_BY_ID[id]).toBeDefined();
  });

  it('are all unknown with no data', () => {
    for (const r of Object.values(deriveAll({}))) expect(r.outcome).toBe('unknown');
  });

  it('password manager stolen', () => {
    const good = {
      'require-physical-key': 'yes',
      'totp-no-fallback': 'no',
      'totp-can-turn-off': 'yes',
      'email-not-shortcut': 'yes',
      'recovery-no-instant-bypass': 'yes',
    } as const;
    expect(run('password-manager-stolen', good)).toBe('pass');
    expect(run('password-manager-stolen', { ...good, 'require-physical-key': 'no' })).toBe('fail');
    expect(run('password-manager-stolen', { ...good, 'totp-can-turn-off': 'no' })).toBe('fail');
    expect(run('password-manager-stolen', { ...good, 'totp-can-turn-off': 'unknown' })).toBe('unknown');
    // Email and SMS paths depend on other accounts, not the password manager.
    expect(run('password-manager-stolen', { ...good, 'email-not-shortcut': 'partial', 'recovery-no-instant-bypass': 'no' })).toBe('pass');
  });

  it('new phone needs a phone path that works', () => {
    const base = { 'no-password-new-device': 'yes', 'no-extra-step': 'yes' } as const;
    expect(run('new-phone', { ...base, 'mobile-web': 'yes' })).toBe('pass');
    expect(run('new-phone', { ...base, 'mobile-web': 'no', 'ios-app': 'yes', 'android-app': 'no' })).toBe('pass');
    expect(run('new-phone', { ...base, 'mobile-web': 'no', 'ios-app': 'na', 'android-app': 'na' })).toBe('fail');
    expect(run('new-phone', { ...base, 'mobile-web': 'no', 'ios-app': 'unknown', 'android-app': 'no' })).toBe(
      'unknown',
    );
  });

  it('new computer', () => {
    expect(run('new-computer', { 'no-password-new-device': 'yes', 'no-extra-step': 'yes', web: 'yes' })).toBe('pass');
    expect(run('new-computer', { 'no-password-new-device': 'yes', 'no-extra-step': 'no', web: 'yes' })).toBe('fail');
    expect(run('new-computer', { 'no-password-new-device': 'yes', 'no-extra-step': 'yes', web: 'na' })).toBe('fail');
  });

  it('primary key lost needs a spare, individual removal, and a working sign-in path', () => {
    const spare = { 'three-plus-keys': 'partial', 'remove-one-key': 'yes' } as const;
    expect(run('primary-key-lost', spare)).toBe('unknown');
    expect(run('primary-key-lost', { ...spare, web: 'yes' })).toBe('pass');
    expect(run('primary-key-lost', { ...spare, 'ios-app': 'partial' })).toBe('pass');
    expect(run('primary-key-lost', { ...spare, 'three-plus-keys': 'no', web: 'yes' })).toBe('fail');
    expect(run('primary-key-lost', { ...spare, web: 'no', 'mobile-web': 'no', 'ios-app': 'no', 'android-app': 'no' })).toBe('fail');
  });

  it('all keys destroyed needs recovery that is both possible and safe', () => {
    expect(run('all-keys-destroyed', { 'recovery-all-keys-lost': 'yes', 'recovery-no-instant-bypass': 'yes' })).toBe(
      'pass',
    );
    expect(run('all-keys-destroyed', { 'recovery-all-keys-lost': 'yes', 'recovery-no-instant-bypass': 'no' })).toBe(
      'fail',
    );
  });

  it('phone number hijacked', () => {
    expect(run('phone-number-hijacked', { 'sms-no-fallback': 'no', 'sms-can-turn-off': 'yes', 'sms-recovery-off': 'yes' })).toBe(
      'pass',
    );
    expect(run('phone-number-hijacked', { 'sms-no-fallback': 'yes', 'sms-recovery-off': 'no' })).toBe('fail');
    expect(run('phone-number-hijacked', { 'sms-no-fallback': 'no', 'sms-can-turn-off': 'no', 'sms-recovery-off': 'yes' })).toBe(
      'fail',
    );
  });

  it('session cookie stolen', () => {
    expect(run('session-cookie-stolen', { 'no-password-security-changes': 'yes' })).toBe('pass');
    expect(run('session-cookie-stolen', { 'no-password-security-changes': 'no' })).toBe('fail');
  });

  it('records a reason for every leaf', () => {
    const r = deriveScenario(byId['all-keys-destroyed']!, crit({ 'recovery-all-keys-lost': 'yes' }));
    expect(r.reasons.map((x) => [x.criterion, x.outcome])).toEqual([
      ['recovery-all-keys-lost', 'pass'],
      ['recovery-no-instant-bypass', 'unknown'],
    ]);
  });

  it('describes rules readably', () => {
    expect(describeRule(byId['phone-number-hijacked']!.rule)).toBe(
      '(No text-code fallback or Text codes can be turned off) and Text messages can’t recover the account',
    );
  });
});
