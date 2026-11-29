import { SITE } from '../../src/lib/site';
import { submissionLimits } from '../../src/lib/submissions';

interface Context {
  request: Request;
  env: { GITHUB_ISSUES_TOKEN?: string };
}

// Bound the encoded request as it arrives, including requests without a Content-Length.
async function readForm(request: Request): Promise<URLSearchParams | null> {
  const maxBytes = 192 * 1024;
  if (Number(request.headers.get('Content-Length')) > maxBytes) return null;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  if (reader) {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        void reader.cancel().catch(() => {});
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  }
  return new URLSearchParams(body + decoder.decode());
}

export async function onRequest({ request, env }: Context): Promise<Response> {
  const json = request.headers.get('Accept')?.includes('application/json');
  const headers = { 'Cache-Control': 'no-store' };
  function error(status: number, message: string) {
    return json ? Response.json({ error: message }, { status, headers })
      : new Response(`${message}\n\nGo back to the form to review your submission.`, { status, headers });
  }

  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return error(403, 'Please submit through the form on passkey.works.');
  }
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    return error(415, 'Please send a form submission.');
  }
  const form = await readForm(request);
  if (!form) return error(413, 'This submission is too long. Please shorten it and try again.');
  if (form.get('contact')) return error(400, 'We couldn’t accept this submission.');

  const field = (key: string) => form.get(key)?.trim().replace(/\r\n?/g, '\n') ?? '';
  const service = field('service').replace(/\s+/g, ' ');
  const slug = field('slug');
  const details = field('details');
  const sources = field('sources');
  const setup = field('setup');
  if (!service) return error(400, 'Enter a site name or web address.');
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return error(400, 'Choose a site from the directory.');
  if (Object.entries(submissionLimits).some(([key, limit]) => field(key).length > limit) || slug.length > 200) {
    return error(400, 'One of the fields is too long. Please shorten it and try again.');
  }
  if (slug && !details && !sources && !setup) return error(400, 'Add a suggested change, source link, or test detail.');
  if (!env.GITHUB_ISSUES_TOKEN) return error(503, 'Submissions are temporarily unavailable. Please try again later.');

  const sections = [
    ['Site', service],
    [slug ? 'Suggested change' : 'Passkey support', details],
    ['Source links', sources],
    ['Test details', setup],
  ];
  const body = ['Submitted anonymously via passkey.works.'];
  if (slug) body.push(`[View scorecard](https://passkey.works/services/${slug})`);
  for (const [label, value] of sections) {
    if (value) body.push(`### ${label}\n\n${value.replace(/^/gm, '> ')}`);
  }

  try {
    const github = await fetch(`https://api.github.com/repos${new URL(SITE.repo).pathname}/issues`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${env.GITHUB_ISSUES_TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'passkey.works',
      },
      body: JSON.stringify({ title: `${slug ? 'Update' : 'Add site'}: ${service}`, body: body.join('\n\n'), labels: ['data'] }),
    });
    if (github.status !== 201) {
      console.error('GitHub issue creation failed', github.status, github.headers.get('x-github-request-id'));
      return error(503, 'We couldn’t open the issue on GitHub. Please try again later.');
    }
    const issue: { number: number } = await github.json();
    if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Missing issue number');
    const url = `${SITE.repo}/issues/${issue.number}`;
    return json ? Response.json({ number: issue.number, url }, { status: 201, headers })
      : new Response(null, { status: 303, headers: { ...headers, Location: url } });
  } catch {
    return error(502, 'We couldn’t confirm whether GitHub received your submission.');
  }
}
