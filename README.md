# passkey.works

Can a passkey on a physical security key replace your password? The directory scores websites on what happens when you sign in on a new device, add a spare key, or need to recover your account. Open a service’s scorecard to see the evidence for each result.

[Browse the directory](https://passkey.works/) · [How we score](https://passkey.works/criteria)

## Run locally

Use Node.js 22.12 or later. Install the dependencies and start the Astro development server.

```sh
npm ci
npm run dev
```

These commands validate the service records, run the tests, and build the static site in `dist/`.

```sh
npm run validate
npm test
npm run build
```

## Contribute a finding

Each service has a record in [data/services](data/services). [Submit a site](https://passkey.works/submit) to suggest a new listing, or choose **Submit an edit** on a scorecard to correct it. The site posts your report as a public GitHub issue. Anyone can submit without signing in. [Contributor guide](CONTRIBUTING.md)

### Configure the submission forms

The Cloudflare Pages Function at `/api/submissions` uses a server-side `GITHUB_ISSUES_TOKEN`. Use a fine-grained token scoped to `steadicat/passkey.works` with **Issues** read and write access. Issues appear under the token owner’s account.

In the `passkey-works` Pages project, add `GITHUB_ISSUES_TOKEN` as an encrypted production secret before deploying. Wrangler includes the Function when uploading `dist/` from the repository root. A Cloudflare rate limiting rule for POST requests to `/api/submissions` can limit repeated anonymous submissions.

To run the forms locally, build the site and run `npx wrangler@4.168.0 pages dev dist` from the repository root. Wrangler reads local secrets from the gitignored `.dev.vars` file. A configured token creates real issues. Run `npm test` to exercise the handoff with a simulated GitHub response.

## License and credits

The project’s original software and documentation are available under the [MIT License](LICENSE). Some directory listings are adapted from [2FA Directory](https://github.com/2factorauth/passkeys) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and from [passkeyindex.io](https://passkeyindex.io/). Individual records identify their sources.

Geomanist is distributed under its [webfont license](src/assets/fonts/Geomanist-Webfont-License.pdf). Meteor Icons carry their own [MIT notice](src/assets/meteor-icons-license.txt). Service logos and product photographs belong to their respective owners.
