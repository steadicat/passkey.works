export const SITE = {
  name: 'passkey.works',
  tagline: 'Passwords are dead – does the passkey work?',
  description:
    'A directory of sites scored on whether a passkey on a physical security key can replace your password, whether weaker ways in can be shut off, and whether recovery is both possible and safe.',
  /** Where the data lives. "Suggest an update" and "Edit on GitHub" link here. */
  repo: 'https://github.com/steadicat/passkey.works',
  branch: 'main',
};

export const editUrl = (slug: string) => `${SITE.repo}/edit/${SITE.branch}/data/services/${slug}.json`;
export const contributingUrl = `${SITE.repo}/blob/${SITE.branch}/CONTRIBUTING.md`;

export function suggestUrl(slug: string, name: string): string {
  const params = new URLSearchParams({
    template: 'update.yml',
    title: `Update: ${name}`,
    service: slug,
  });
  return `${SITE.repo}/issues/new?${params}`;
}

export const TWOFA = {
  name: '2FA Directory',
  url: 'https://passkeys.2fa.directory/',
  repo: 'https://github.com/2factorauth/passkeys',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
};

export const PASSKEYINDEX = {
  name: 'passkeyindex.io',
  url: 'https://passkeyindex.io/',
};
