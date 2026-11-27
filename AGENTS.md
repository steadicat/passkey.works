# Working on passkey.works

This Astro site ranks support for passkeys stored on physical security keys. The homepage directory and service modals use the same service records and scoring rules.

- Edit service records in `data/services/`. Follow the evidence guidelines in [CONTRIBUTING.md](CONTRIBUTING.md).
- Edit criterion names, definitions, and grouping in `src/lib/criteria.ts`. The directory, column chooser, filters, scorecards, and scoring guide read from that registry. Keep existing criterion IDs stable so historical data and permalinks continue to work.
- Score calculation and inference live in `src/lib/score.ts`, Gold eligibility in `src/lib/directory.ts`, and recovery scenarios in `src/lib/scenarios.ts`.
- The data model lives in `src/lib/schema.ts`. When it or the criterion IDs change, run `npm run schema` and include the updated editor schema.
- Use `npm ci` to install dependencies and `npm run dev` to start the site. Run `npm run validate`, `npm test`, and `npm run build` before publishing.
