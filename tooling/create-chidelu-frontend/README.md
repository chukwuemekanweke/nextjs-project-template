# Frontend initializer

The package is pending publication. After release, run

```sh
npm create chidelu-frontend@latest my-project -- --template-version 1.0.0 --product-name "My Platform" --organization-name "My Organization" --yes --skip-install
```

Use Node 22.13 or newer. The initializer prompts for missing names in a terminal. Use `--yes` for defaults or `--skip-git` to omit Git initialization. The destination must be new and its parent must exist. Installation uses the template's pinned pnpm. To recover from an interrupted install, run `pnpm install --frozen-lockfile` in the generated directory.

The npm package ships a manifest and an uncompressed tar archive for each supported template version. The stable entry is the default. The generated `template-release.json` records the source commit, version, SHA-256 and tool requirements. CLI releases can add versions independently. Preserve older archives byte for byte and never reuse a version for changed content.

Copy each portal's .env.example to .env.local. Set your backend URLs, tenant and Google client ID. Review public production values before building images. Replace registry, repository and host placeholders in .github and deploy. Configure the toolkit credentials and environment before setting IMAGE_PUBLISH_ENABLED to true. Each target also requires its own deployment switch.

## Preparing a release

From this directory run `npm ci`, `npm run prepareTemplate -- 1.0.0`, `npm test` and `node tests/pack.mjs` on the reviewed commit. Verify redistribution rights for source, design assets, documentation and third-party notices before distribution. Inspect the archive and compare the manifest to the approved release. Restore prior verified archives and their manifest before adding another version.

Confirm ownership of create-chidelu-frontend on npm. For initial registration use an authorized maintainer account with two-factor authentication and an approved first release. Under package Settings → Trusted Publisher choose GitHub Actions, owner chukwuemekanweke, repository nextjs-project-template, workflow frontend-cli.yml and environment npm-release. Protect cli-v* tags and require reviewers for npm-release. Set NPM_PUBLISH_ENABLED to true only after approval. Push the matching cli-v version tag from reviewed main. The publishing job uses Node 24 and OIDC. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).
