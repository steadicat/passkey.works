import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../functions/api/submissions';
import { SITE } from '../src/lib/site';

const origin = 'https://passkey.works';
const token = 'test-only';
function submit(fields: Record<string, string>, options: RequestInit = {}, secret = token) {
  const request = new Request(`${origin}/api/submissions`, {
    method: 'POST',
    body: new URLSearchParams(fields),
    headers: { Origin: origin, Accept: 'application/json' },
    ...options,
  });
  return onRequest({ request, env: { GITHUB_ISSUES_TOKEN: secret } });
}

afterEach(() => vi.unstubAllGlobals());

describe('anonymous submissions', () => {
  it('creates an issue for just a site name and returns its public link', async () => {
    const github = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ number: 42 }, { status: 201 }));
    vi.stubGlobal('fetch', github);
    const response = await submit({ service: 'Example & Co.' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ number: 42, url: `${SITE.repo}/issues/42` });
    expect(github).toHaveBeenCalledTimes(1);
    const [url, init] = github.mock.calls[0]!;
    expect(url).toBe('https://api.github.com/repos/steadicat/passkey.works/issues');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${token}`);
    const issue = JSON.parse(String(init?.body));
    expect(issue.title).toBe('Add site: Example & Co.');
    expect(issue.body).toContain('Example & Co.');
    expect(issue.body).not.toContain('Source links');
  });

  it('includes the scorecard and supplied evidence and redirects native form submissions', async () => {
    const github = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ number: 43 }, { status: 201 }));
    vi.stubGlobal('fetch', github);
    const response = await submit({
      slug: 'example', service: 'Example', details: 'Added a key.\r\nSigned in.',
      sources: 'https://example.com/help?a=1&b=2', setup: 'Firefox, USB key, November 2026',
    }, { headers: { Origin: origin } });
    expect(response.status).toBe(303);
    expect(response.headers.get('Location')).toBe(`${SITE.repo}/issues/43`);
    const issue = JSON.parse(String(github.mock.calls[0]![1]?.body));
    expect(issue.title).toBe('Update: Example');
    for (const detail of ['https://passkey.works/services/example', '> Added a key.\n> Signed in.',
      'https://example.com/help?a=1&b=2', 'Firefox, USB key, November 2026']) {
      expect(issue.body).toContain(detail);
    }
  });

  it('accepts an edit with only a source link', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ number: 44 }, { status: 201 })));
    expect((await submit({ slug: 'example', service: 'Example', sources: 'https://example.com/help' })).status).toBe(201);
  });

  it('rejects invalid, oversized, and cross-origin requests before contacting GitHub', async () => {
    const github = vi.fn();
    vi.stubGlobal('fetch', github);
    const fields = { service: 'Example' };
    expect((await submit({ service: '  ' })).status).toBe(400);
    expect((await submit({ ...fields, slug: 'example' })).status).toBe(400);
    expect((await submit({ ...fields, contact: 'filled' })).status).toBe(400);
    expect((await submit({ ...fields, details: 'x'.repeat(200000) })).status).toBe(413);
    expect((await submit(fields, { headers: { Origin: 'https://elsewhere.example' } })).status).toBe(403);
    expect((await submit(fields, {}, '')).status).toBe(503);
    expect(github).not.toHaveBeenCalled();
  });

  it('reports an upstream failure without publishing its response or retrying', async () => {
    const github = vi.fn().mockResolvedValue(new Response('private upstream error', { status: 403 }));
    vi.stubGlobal('fetch', github);
    const response = await submit({ service: 'Example' });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private upstream error');
    expect(github).toHaveBeenCalledTimes(1);
  });
});
