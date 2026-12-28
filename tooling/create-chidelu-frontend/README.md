# Frontend initializer

`create-chidelu-frontend` creates a pnpm/Turborepo workspace containing the
User Portal, Admin Portal, Public Portal and their shared packages. Start the
interactive initializer with:

```sh
npm create chidelu-frontend@latest my-project
```

For repeatable, non-interactive generation, run:

```sh
npm create chidelu-frontend@latest my-project -- --template-version 1.0.0 --product-name "My Platform" --organization-name "My Organization" --yes --skip-install
```

Use Node 22.13 or newer and pnpm 11.20.0. The initializer prompts for missing
names in a terminal. Use `--yes` for defaults, `--skip-install` to defer the
frozen dependency install, or `--skip-git` to omit Git initialization. The
destination must be new and its parent must exist. To recover from an
interrupted install, run `pnpm install --frozen-lockfile` in the generated
directory.

The CLI version and template version are independent. The npm version selects
the initializer implementation; `--template-version` selects immutable bundled
project content. Omit it to use the bundled stable template.

The npm package ships a manifest and an uncompressed tar archive for each supported template version. The stable entry is the default. The generated `template-release.json` records the source commit, version, SHA-256 and tool requirements. CLI releases can add versions independently. Preserve older archives byte for byte and never reuse a version for changed content.

The initializer creates `.env.local` from safe examples and applies the product
and organization names. Set backend URLs, tenant settings and the Google client
ID before development. Review browser-visible production values before building
images. Replace registry, repository and host placeholders in `.github` and
`deploy`. Image publishing is disabled until `IMAGE_PUBLISH_ENABLED=true`; each
deployment target also requires its own enable switch.

## Preparing a release

From this directory run:

```sh
npm ci --ignore-scripts
node restore-templates.mjs
npm test
node tests/pack.mjs
```

The packed-artifact test generates a project by installing the tarball.
For a new version, run `npm publish ./create-chidelu-frontend-<version>.tgz --dry-run --access public`
with the actual version in the filename. Release tags run this check on Linux.
Verify redistribution rights for source,
design assets, documentation and third-party notices before distribution.
Restore the published archives and manifest in a clean checkout. For a new
approved template version, add its source pin and run
`npm run prepareTemplate -- VERSION` after restoration. Inspect the archive
and compare the manifest to the approved release.

The initial manual release, CLI `0.1.0` with template `1.0.0`, has no GitHub
Actions provenance. Verify the published version with
`npm view create-chidelu-frontend version`. Use trusted publishing for future
approved versions.

Under package **Settings → Trusted Publisher**, choose
GitHub Actions and configure:

- organization or user: `chukwuemekanweke`
- repository: `nextjs-project-template`
- workflow: `frontend-cli.yml`
- environment: `npm-release`
- allowed action: direct `npm publish`

Protect `cli-v*` tags and require approval for `npm-release`. Set
`NPM_PUBLISH_ENABLED=true` only after the trusted publisher is configured. From
reviewed `main`, push the tag matching the package version. The workflow uses a
GitHub-hosted Node 24 runner and short-lived OIDC credentials; no npm publishing
token is stored. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

### Create a release tag in GitHub Actions

After merging a reviewed version bump, open **Actions → Create frontend CLI
release tag → Run workflow**. Select `main` and enter the new CLI version
without the `cli-v` prefix. Approve the `cli-tag` job. The app creates the tag
and starts the initializer workflow. Review the verified package before
approving `npm-release`.

One-time owner setup:

1. Register a private GitHub App with repository **Contents: Read and write**,
   disable webhooks and install it only on this repository.
2. Create the `cli-tag` environment. Restrict it to the `main` branch, require
   owner review and allow self-review for a sole reviewer. Add the client ID as
   `CLI_TAG_APP_CLIENT_ID` and the generated private key as the environment
   secret `CLI_TAG_APP_PRIVATE_KEY`.
3. Keep the active `cli-v*` ruleset protecting updates and deletion. First
   create a separate active `cli-v*` tag ruleset restricting creation with
   administrator and dedicated app bypass. Then remove only the creation
   restriction from the original ruleset. This limits the app bypass to
   creating tags. Keep the `npm-release` environment restricted to release tags.

The app token triggers the existing push workflow. GitHub's built-in workflow
token suppresses that event. See [GitHub workflow triggers](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).

Never reuse a published CLI version or template version for different content.
If an install is interrupted, keep the generated directory and rerun
`pnpm install --frozen-lockfile`. If the CLI rejects a destination, choose a new
empty path; it intentionally does not overwrite existing files.
