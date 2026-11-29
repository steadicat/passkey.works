# Contributing to passkey.works

Use [Submit site](https://passkey.works/submit) to suggest a new entry or choose **Submit an edit** on a service’s scorecard. Share whatever details you have. The site opens a public GitHub issue for you, and you can submit without an account. You can also [open an issue directly](https://github.com/steadicat/passkey.works/issues/new?template=update.yml) or choose **Edit on GitHub** to change the record yourself.

## Reporting a finding

Name the service, account setup, and criterion. Describe what happened, when you checked, and whether you used a physical security key or a synced passkey. For a firsthand test, include the key model, device, operating system, and browser or app version where known. For a sign-in test, say whether the device had signed in before and whether the site asked for a password or another factor.

## Updating a scorecard

Each service has a record in `data/services/`. Use the criterion definitions on [How we score](https://passkey.works/criteria) and select the evidence that supports your change.

- **Tested** records a firsthand observation. Describe the setup and outcome in the note.
- **Documented** cites the provider’s instructions for that behavior.
- **Reported** cites a published account of someone else’s test.
- **Inferred** cites the facts behind a conclusion and explains the reasoning.

Use **Unknown** when the available evidence doesn’t settle a criterion. Add source URLs to the findings they support and update `lastChecked` when you review an entry. The site calculates percentages and Gold eligibility from the recorded results.

Check each observation against the related criteria. For example, if a returning user can enroll a physical key but cannot select it at login, record both the enrollment result and the failed passwordless sign-in. Label conclusions about untested devices or dependent criteria as **Inferred** and explain which observation supports them.

## Running the site locally

Use Node.js 22.12 or later. Run `npm ci`, then `npm run dev`. Check your changes with these commands before opening a pull request.

```sh
npm run validate
npm test
npm run build
```
