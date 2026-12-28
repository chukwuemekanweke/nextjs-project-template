# Frontend initializer

`create-chidelu-frontend` creates a pnpm/Turborepo workspace containing the
User Portal, Admin Portal, Public Portal and their shared packages. The package
is pending its first public npm release. After publication, start the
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
npm run prepareTemplate -- 1.0.0
npm test
node tests/pack.mjs
```

The packed-artifact test performs an npm publication dry run and generates a
project by installing the tarball. Verify redistribution rights for source,
design assets, documentation and third-party notices before distribution.
Inspect the archive and compare the manifest to the approved release. Restore
prior verified archives and their manifest before adding another version.

Confirm ownership of `create-chidelu-frontend` on npm. For initial registration,
use an authorized maintainer account with two-factor authentication and an
approved first release. From a clean checkout of reviewed main, prepare and
verify the tarball above. After explicit approval of its checksum, run
`npm login`, verify the account with `npm whoami`, then run
`npm publish ./create-chidelu-frontend-0.1.0.tgz --access public`.
This manual release has no GitHub Actions provenance. Verify the version with
`npm view create-chidelu-frontend version` before configuring automation.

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

For a subsequent approved release, replace the example version with the new
CLI version. Use the same commands in PowerShell or Bash.

```powershell
git tag -a cli-v0.1.1 -m "Frontend CLI v0.1.1"
git push origin cli-v0.1.1
```

Never reuse a published CLI version or template version for different content.
If an install is interrupted, keep the generated directory and rerun
`pnpm install --frozen-lockfile`. If the CLI rejects a destination, choose a new
empty path; it intentionally does not overwrite existing files.
