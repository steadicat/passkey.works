/**
 * The criteria registry. Every criterion a service can be checked against lives here.
 *
 * - Every criterion counts toward the score. `scored` stays on the type so a criterion can be
 *   parked (set to false) without deleting its data.
 * - Labels state the passing condition, so "yes" always means "good".
 * - `graded` marks the TOTP / SMS ladders, rendered together as a grid.
 */

export const GROUPS = [
  { id: 'sign-in', label: 'Passwordless', scored: true },
  { id: 'platforms', label: 'Where it works', scored: true },
  { id: 'keys', label: 'Key management', scored: true },
  { id: 'convenience', label: 'Convenience', scored: true },
  { id: 'security', label: 'Security', scored: true },
  { id: 'recovery', label: 'Recovery', scored: true },
] as const;

export type GroupId = (typeof GROUPS)[number]['id'];

export type GradedMethod = 'totp' | 'sms';
export type GradedLevel = 'never-required' | 'no-fallback' | 'can-turn-off';

export interface Criterion {
  id: string;
  group: GroupId;
  label: string;
  definition: string;
  scored: boolean;
  /** Short hint about what goes in `detail`, when the criterion records one. */
  detailHint?: string;
  graded?: { method: GradedMethod; level: GradedLevel };
}

const c = <const T extends Criterion>(x: T) => x;

export const CRITERIA = [
  // ── Passwordless ─────────────────────────────────────────────────────
  c({
    id: 'no-password-familiar',
    group: 'sign-in',
    scored: true,
    label: 'Passwordless sign-in',
    definition:
      'On a device and browser you have signed in from before, a passkey stored on a physical key signs you in without the account password.',
  }),
  c({
    id: 'no-password-new-device',
    group: 'sign-in',
    scored: true,
    label: 'No password on a new device',
    definition:
      'On a device or fresh browser profile that has never signed in, the physical key signs you in without the account password, a code, an old phone, or a synced vault.',
  }),
  c({
    id: 'no-extra-step',
    group: 'sign-in',
    scored: true,
    label: 'No extra step after the key',
    definition:
      'A passwordless key sign-in finishes without a separate code, email, push approval, or other check, including when the service flags the sign-in as unusual.',
  }),

  // ── Where it works ───────────────────────────────────────────────────
  c({
    id: 'web',
    group: 'platforms',
    scored: true,
    label: 'Web',
    definition:
      'At least one desktop or mobile browser accepts a passkey stored on a physical key. The site may also require a password.',
    detailHint: 'Which connections worked, e.g. "USB-C and NFC".',
  }),
  c({
    id: 'mobile-web',
    group: 'platforms',
    scored: true,
    label: 'Mobile web',
    definition:
      'A mobile browser on iOS or Android accepts the physical key over NFC or USB. The site may also require a password.',
    detailHint: 'Which connections worked, e.g. "USB-C and NFC".',
  }),
  c({
    id: 'ios-app',
    group: 'platforms',
    scored: true,
    label: 'iOS app',
    definition:
      'Starting from the iOS app, a passkey stored on a physical key signs you in to the app. A password may also be required.',
    detailHint: 'Which connections worked, e.g. "USB-C and NFC".',
  }),
  c({
    id: 'android-app',
    group: 'platforms',
    scored: true,
    label: 'Android app',
    definition:
      'Starting from the Android app, a passkey stored on a physical key signs you in to the app. A password may also be required.',
    detailHint: 'Which connections worked, e.g. "USB-C and NFC".',
  }),

  // ── Key management ───────────────────────────────────────────────────
  c({
    id: 'labels-sign-in-vs-2fa',
    group: 'keys',
    scored: true,
    label: 'Clear enrollment options',
    definition:
      'Enrollment states, for each credential type, whether it signs you in or only verifies a second step, and sign-in behaves as stated.',
  }),
  c({
    id: 'three-plus-keys',
    group: 'keys',
    scored: true,
    label: 'Spare hardware key',
    definition:
      'At least three distinct physical keys can be enrolled on the same account at the same time. Two keys earn partial credit.',
    detailHint: 'The maximum number of keys, e.g. "Up to 5 keys".',
  }),
  c({
    id: 'name-each-key',
    group: 'keys',
    scored: true,
    label: 'Name each passkey',
    definition: 'You can give each passkey a name of your choice.',
  }),
  c({
    id: 'automatic-key-name',
    group: 'keys',
    scored: true,
    label: 'Automatic key name',
    definition:
      'The service labels a new passkey with the name or model of the device or physical key that stores it. A generic label such as “Passkey 1” earns no point.',
  }),
  c({
    id: 'remove-one-key',
    group: 'keys',
    scored: true,
    label: 'Remove one key',
    definition: 'You can remove one registered key without removing the others.',
  }),

  // ── Convenience ──────────────────────────────────────────────────────
  c({
    id: 'key-option-easy',
    group: 'convenience',
    scored: true,
    label: 'Key option is easy to pick',
    definition:
      'When several sign-in methods are offered, the site clearly labels the physical key or passkey option. Choosing it opens the key prompt directly. If autofill is the only way to start passkey sign-in, the site earns No.',
  }),
  c({
    id: 'key-option-always-shown',
    group: 'convenience',
    scored: true,
    label: 'Key option always shown',
    definition:
      'Once a key is enrolled, sign-in offers it every time. It is not hidden behind “Other ways to sign in” and does not disappear on some devices.',
  }),
  c({
    id: 'usernameless',
    group: 'convenience',
    scored: true,
    label: 'Usernameless sign-in',
    definition:
      'Sign-in can start from the key without typing a username first (discoverable credentials).',
  }),
  c({
    id: 'username-first',
    group: 'convenience',
    scored: true,
    label: 'Username-first key sign-in',
    definition:
      'Keys that do not store the credential (non-discoverable credentials) work after you enter your username.',
  }),

  // ── Security ─────────────────────────────────────────────────────────
  c({
    id: 'require-physical-key',
    group: 'security',
    scored: true,
    label: 'Require a physical key',
    definition:
      'You can configure new-device sign-in to require a physical key, including as a second step. You may need to remove passkeys stored on a device or in a synced vault first.',
  }),
  c({
    id: 'user-verification',
    group: 'security',
    scored: true,
    label: 'PIN or biometric for passwordless sign-in',
    definition:
      'When a passkey on a physical key replaces the account password, the key must verify its user with a PIN or biometric. A touch alone on that flow earns No. If there is no such sign-in, mark this Not applicable, including when the key is only a second factor.',
    detailHint: 'Whether user verification is required, preferred, or discouraged.',
  }),
  c({
    id: 'password-off',
    group: 'security',
    scored: true,
    label: 'Password sign-in off',
    definition: 'You can turn off signing in with the account password.',
  }),
  c({
    id: 'totp-never-required',
    group: 'security',
    scored: true,
    label: 'Authenticator code never required',
    definition:
      'The key completes sign-in. You are never forced to enter an authenticator-app code.',
    graded: { method: 'totp', level: 'never-required' },
  }),
  c({
    id: 'totp-no-fallback',
    group: 'security',
    scored: true,
    label: 'No authenticator-code fallback',
    definition:
      'With a key enrolled and no settings changed, sign-in does not offer an authenticator-app code as another way in. Passes if the site never offered authenticator codes.',
    graded: { method: 'totp', level: 'no-fallback' },
  }),
  c({
    id: 'totp-can-turn-off',
    group: 'security',
    scored: true,
    label: 'Authenticator codes can be turned off',
    definition:
      'A setting removes authenticator-app codes as a way to sign in. Passes if the site never offered them.',
    graded: { method: 'totp', level: 'can-turn-off' },
  }),
  c({
    id: 'sms-never-required',
    group: 'security',
    scored: true,
    label: 'Text code never required',
    definition: 'The key completes sign-in. You are never forced to enter a text-message code.',
    graded: { method: 'sms', level: 'never-required' },
  }),
  c({
    id: 'sms-no-fallback',
    group: 'security',
    scored: true,
    label: 'No text-code fallback',
    definition:
      'With a key enrolled and no settings changed, sign-in does not offer a text-message code as another way in. Passes if the site never offered text codes.',
    graded: { method: 'sms', level: 'no-fallback' },
  }),
  c({
    id: 'sms-can-turn-off',
    group: 'security',
    scored: true,
    label: 'Text codes can be turned off',
    definition:
      'A setting removes text-message codes as a way to sign in. Passes if the site never offered them.',
    graded: { method: 'sms', level: 'can-turn-off' },
  }),
  c({
    id: 'sms-recovery-off',
    group: 'security',
    scored: true,
    label: 'Text messages can’t recover the account',
    definition:
      'You can prevent text messages from restoring access to the account, for example by removing the recovery phone, or they never could.',
  }),
  c({
    id: 'email-not-shortcut',
    group: 'security',
    scored: true,
    label: 'Email code isn’t a sign-in shortcut',
    definition:
      'Emailed codes or links cannot sign you in in place of the key, or you can turn them off. Email-based recovery does not count against this; it is judged under Recovery.',
  }),
  c({
    id: 'push-can-turn-off',
    group: 'security',
    scored: true,
    label: 'Push approvals can be turned off',
    definition:
      'App-based push approvals can be removed as a way to sign in, or the site never offered them.',
  }),
  c({
    id: 'federated-can-disconnect',
    group: 'security',
    scored: true,
    label: 'Federated login can be disconnected',
    definition:
      '“Sign in with Google / Apple / Facebook” links can be removed, or the site never offered them.',
  }),
  c({
    id: 'no-password-security-changes',
    group: 'security',
    scored: true,
    label: 'No password for security changes',
    definition:
      'You can use the physical key to authorize adding or removing keys and changing email, phone, or recovery settings without an account password or another sign-in factor. A site can still verify a new email address or phone number.',
  }),
  c({
    id: 'session-review',
    group: 'security',
    scored: true,
    label: 'Sessions can be reviewed and ended',
    definition: 'You can see signed-in sessions and sign out individual ones.',
  }),

  // ── Recovery ─────────────────────────────────────────────────────────
  c({
    id: 'recovery-all-keys-lost',
    group: 'recovery',
    scored: true,
    label: 'Recovery after losing every key',
    definition:
      'With every enrolled key lost, some path still restores access: recovery codes, a recovery contact, verified support, or email with a waiting period.',
  }),
  c({
    id: 'offline-recovery-codes',
    group: 'recovery',
    scored: true,
    label: 'Offline recovery codes',
    definition:
      'The service issues a recovery key or backup codes in advance that can be printed or saved offline, and they can restore access or replace a missing second factor.',
  }),
  c({
    id: 'trusted-contacts',
    group: 'recovery',
    scored: true,
    label: 'Trusted recovery contacts',
    definition: 'You can nominate people who can help you regain access.',
  }),
  c({
    id: 'human-recovery',
    group: 'recovery',
    scored: true,
    label: 'Human-assisted recovery',
    definition: 'A person at the service can review a recovery request and restore access.',
  }),
  c({
    id: 'no-security-questions',
    group: 'recovery',
    scored: true,
    label: 'No required security questions',
    definition:
      'Account setup, sign-in, and recovery work without creating or remembering reusable secret answers. Optional questions, or questions left on older accounts, do not fail this.',
  }),
  c({
    id: 'recovery-no-instant-bypass',
    group: 'recovery',
    scored: true,
    label: 'Recovery can’t instantly skip the key',
    definition:
      'Every recovery path that works without a key either uses something set up in advance (recovery codes, a recovery contact) or waits and notifies you before granting access. Immediate access through email or SMS alone fails.',
  }),
  c({
    id: 'safe-migration',
    group: 'recovery',
    scored: true,
    label: 'Keep access when changing sign-in methods',
    definition:
      'When you replace keys or recovery methods, the service tells you about any waiting period before you give up your old methods. You keep a working way to sign in or prove ownership throughout the change. Reviewed sites receive an inferred Yes by default. A service-specific finding takes precedence.',
    detailHint: 'Any waiting period before new keys or recovery methods are trusted, e.g. "Up to 7 days".',
  }),
] as const satisfies readonly Criterion[];

export type CriterionId = (typeof CRITERIA)[number]['id'];

export const CRITERION_IDS = CRITERIA.map((x) => x.id) as [CriterionId, ...CriterionId[]];

export const CRITERIA_BY_ID: Record<CriterionId, Criterion> = Object.fromEntries(
  CRITERIA.map((x) => [x.id, x]),
) as Record<CriterionId, Criterion>;

export const SCORED_CRITERIA: readonly Criterion[] = CRITERIA.filter((x) => x.scored);

export function criteriaInGroup(group: GroupId): (Criterion & { id: CriterionId })[] {
  return CRITERIA.filter((x) => x.group === group);
}

/** The sign-in matrix: environments × authenticator types. */
export const ENVIRONMENTS = [
  { id: 'desktop-known', label: 'Desktop, browser used before' },
  { id: 'desktop-fresh', label: 'Desktop, fresh browser profile' },
  { id: 'mobile-web-known', label: 'Mobile browser, used before' },
  { id: 'mobile-web-fresh', label: 'Mobile browser, fresh' },
  { id: 'ios-app', label: 'iOS app' },
  { id: 'android-app', label: 'Android app' },
] as const;
export type EnvironmentId = (typeof ENVIRONMENTS)[number]['id'];
export const ENVIRONMENT_IDS = ENVIRONMENTS.map((x) => x.id) as [EnvironmentId, ...EnvironmentId[]];

export const AUTHENTICATORS = [
  { id: 'hardware', label: 'Physical key' },
  { id: 'synced', label: 'Synced / platform passkey' },
] as const;
export type AuthenticatorId = (typeof AUTHENTICATORS)[number]['id'];

export const OUTCOMES = [
  { id: 'works', label: 'Works with the key alone', icon: 'check' },
  { id: 'password', label: 'Also needs the password', icon: 'eclipse' },
  { id: 'extra-step', label: 'Needs an extra code or check', icon: 'eclipse' },
  { id: 'not-offered', label: 'Key not offered', icon: 'xmark' },
  { id: 'fails', label: 'Offered but fails', icon: 'xmark' },
  { id: 'untested', label: 'Not tested yet', icon: 'circle-question' },
] as const;
export type OutcomeId = (typeof OUTCOMES)[number]['id'];
export const OUTCOME_IDS = OUTCOMES.map((x) => x.id) as [OutcomeId, ...OutcomeId[]];

export const EVIDENCE = [
  { id: 'tested', label: 'Tested', description: 'Observed firsthand on the service.' },
  { id: 'reported', label: 'Reported', description: 'Reported by a user and not yet re-tested.' },
  { id: 'documented', label: 'Documented', description: 'Stated in the service’s official documentation.' },
  { id: 'inferred', label: 'Inferred', description: 'Reasoned from other evidence; the note explains how.' },
] as const;
export type EvidenceId = (typeof EVIDENCE)[number]['id'];
export const EVIDENCE_IDS = EVIDENCE.map((x) => x.id) as [EvidenceId, ...EvidenceId[]];

export const VALUES = [
  { id: 'yes', label: 'Yes', icon: 'check' },
  { id: 'partial', label: 'Partly', icon: 'eclipse' },
  { id: 'no', label: 'No', icon: 'xmark' },
  { id: 'unknown', label: 'Unknown', icon: 'circle-question' },
  { id: 'na', label: 'Not applicable', icon: 'minus' },
] as const;
export type ValueId = (typeof VALUES)[number]['id'];
export const VALUE_IDS = VALUES.map((x) => x.id) as [ValueId, ...ValueId[]];
