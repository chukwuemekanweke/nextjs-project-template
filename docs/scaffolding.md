## Scaffolding

The initializer is pending its first public npm release. Once published, the
interactive command creates all three portals and the shared packages:

```sh
npm create chidelu-frontend@latest my-project
```

For automation, provide the branding inputs and defer installation:

```sh
npm create chidelu-frontend@latest my-project -- --template-version 1.0.0 --yes --skip-install
```

Use Node 22.13 or newer and pnpm 11.20.0. The CLI version selects the
initializer; the template version selects immutable bundled project content.
Omit `--template-version` to use the bundled stable release. Use `--skip-git`
when Git initialization is not wanted and `--skip-install` when dependencies
will be installed later.

The destination must not already exist. Check generated
`template-release.json` for the template source commit, SHA-256 and tool
versions. Configure the three portal environments, then run
`pnpm install --frozen-lockfile`, followed by the checks documented in
[testing](testing.md). Generated registry and deployment identities are
placeholders, and image publishing and deployment remain explicitly disabled
until configured.

Build each portal image from the generated repository root:

```powershell
docker build --file apps/user-portal/Dockerfile --tag my-project/user-portal:local .
docker build --file apps/admin-portal/Dockerfile --tag my-project/admin-portal:local .
docker build --file apps/public-portal/Dockerfile --tag my-project/public-portal:local .
```

The same commands work in Bash. They build local images only; they do not push
or deploy anything.

CLI maintainers prepare releases from reviewed `main` with the CLI-local npm
lockfile. `cli-v{version}` tags must match the package version. Publication is
gated by the `NPM_PUBLISH_ENABLED` repository variable, the protected
`npm-release` environment, the three-platform verification matrix and npm OIDC
trusted publishing. Older template archives and manifests remain byte-for-byte
unchanged.

Before the first public release, the repository owner must confirm the intended
repository-wide licensing policy. The CLI manifest deliberately does not claim
a license that the repository has not declared. The bundled template retains
the existing Solid and TailAdmin MIT notices in their owning portal and UI
packages.

For troubleshooting, rerun an interrupted dependency installation inside the
generated project. A rejected destination is not overwritten; choose a new
path. See the initializer's [release and usage guide](../tooling/create-chidelu-frontend/README.md)
for the owner checklist and PowerShell/Bash release commands.

[Documentation index](README.md)
