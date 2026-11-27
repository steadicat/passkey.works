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

Each service has a record in [data/services](data/services). If you find a missing or outdated result, use **Suggest an update** on its scorecard. Include the security key you used, the device or browser, and what happened. [Contributor guide](CONTRIBUTING.md)

## License and credits

The project’s original software and documentation are available under the [MIT License](LICENSE). Some directory listings are adapted from [2FA Directory](https://github.com/2factorauth/passkeys) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and from [passkeyindex.io](https://passkeyindex.io/). Individual records identify their sources.

Geomanist is distributed under its [webfont license](src/assets/fonts/Geomanist-Webfont-License.pdf). Meteor Icons carry their own [MIT notice](src/assets/meteor-icons-license.txt). Service logos and product photographs belong to their respective owners.
