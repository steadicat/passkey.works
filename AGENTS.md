# Working on passkey.works

This Astro site ranks support for passkeys stored on physical security keys. The homepage directory and service modals use the same service records and scoring rules.

- Edit service records in `data/services/`. Follow the evidence guidelines in [CONTRIBUTING.md](CONTRIBUTING.md).
- Write scorecards as concise facts. State the platform, key type, and observed result. Omit narratives about contributors, players, or testing steps.
- Fill as much of the scorecard as the evidence allows in one pass. Check each finding against all related criteria, including existing **Unknown** entries. Combine findings and follow their implications. When the facts settle a criterion, score it without waiting for a separate test.
- Use **Yes** when the criterion is met, **No** when it fails, and **Partial** for mixed or partially met criteria. Label deductions **Inferred**, cite the supporting evidence, and briefly explain why the result follows for that setup. Reserve **Unknown** for cases where multiple outcomes still fit the evidence.
- For example, if passkey enrollment offers only software storage, that setup cannot enroll a passkey on a YubiKey. Score passwordless YubiKey sign-in **No** with **Inferred** evidence. Evaluate use of the key as a second factor separately.
- Edit criterion names, definitions, and grouping in `src/lib/criteria.ts`. The directory, column chooser, filters, scorecards, and scoring guide read from that registry. Keep existing criterion IDs stable so historical data and permalinks continue to work.
- Score calculation and inference live in `src/lib/score.ts`, Gold eligibility in `src/lib/directory.ts`, and recovery scenarios in `src/lib/scenarios.ts`.
- The data model lives in `src/lib/schema.ts`. When it or the criterion IDs change, run `npm run schema` and include the updated editor schema.
- Use `npm ci` to install dependencies and `npm run dev` to start the site. Run `npm run validate`, `npm test`, and `npm run build` before publishing.

## Production deployment

[passkey.works](https://passkey.works/) is hosted on Cloudflare Pages. The project is `passkey-works`, the production branch is `main`, and the upload directory is `dist/`. Pushing to GitHub runs CI. Publishing requires a separate Wrangler Pages upload.

After pushing the release commit to `origin/main`, run this from the repository. It builds the pushed commit in a temporary directory so unrelated local edits stay out of production. If Wrangler needs authentication, run `npx wrangler@4.168.0 login` first.

```sh
(
  set -eu
  release_commit=$(git rev-parse origin/main)
  release_dir=$(mktemp -d)
  git archive "$release_commit" | tar -x -C "$release_dir"
  cd "$release_dir"
  npm ci
  npm run validate
  npm test
  npm run build
  npx wrangler@4.168.0 pages deploy dist \
    --project-name passkey-works --branch main --commit-hash "$release_commit"
)
```

After Wrangler reports success, open the changed page on [passkey.works](https://passkey.works/) and verify the published content.
