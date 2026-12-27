# Getting Started

## Prerequisites

- Node.js 22.13.0 or later; `.node-version` currently pins 22.23.4
- Corepack
- pnpm 11.20.0, pinned through the root `packageManager` field

Install the supported Node.js version first. Corepack is included with the official supported Node.js distribution, but some third-party distributions omit it. If `corepack --version` is unavailable, install Corepack with `npm install --global corepack@latest` (see the [Corepack documentation](https://github.com/nodejs/corepack#readme)); `corepack enable` activates Corepack but does not install it.

Enable the pinned package manager, verify both versions, and install dependencies from the lockfile:

```bash
corepack enable
node --version
pnpm --version
pnpm install --frozen-lockfile
```

The install uses strict peer-dependency validation and does not require `--legacy-peer-deps`.

## Environment Configuration

Each application owns its local environment configuration. The following Bash command creates only missing files, preserves regular files, empty files and symbolic links, and is safe to run repeatedly:

```bash
for portal in user admin public; do
  source="apps/${portal}-portal/.env.example"
  target="apps/${portal}-portal/.env.local"

  if [ ! -e "$target" ] && [ ! -L "$target" ]; then
    cp "$source" "$target"
  else
    printf 'Keeping existing %s\n' "$target"
  fi
done
```

### PowerShell

```powershell
foreach ($portal in 'user', 'admin', 'public') {
    $source = "apps/$portal-portal/.env.example"
    $target = "apps/$portal-portal/.env.local"
    $existingTarget = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue

    if ($null -eq $existingTarget) {
        Copy-Item -LiteralPath $source -Destination $target
    } else {
        Write-Host "Keeping existing $target"
    }
}
```

After creating the files, configure them before starting development:

- Set the private, server-only `API_BASE_URL` and the intentionally browser-visible `NEXT_PUBLIC_API_BASE_URL` to reach your backend.
- Keep `TENANT_ID` and `NEXT_PUBLIC_TENANT_ID` aligned unless the deployment deliberately routes server and browser requests to different tenants.
- Configure the Public Portal canonical URL, product branding, contact details, and `NEXT_PUBLIC_USER_PORTAL_URL` for its registration and sign-in calls to action.
- Confirm the backend is reachable from the relevant server or browser context. HTTPS is required outside localhost where the backend expects secure cookies.

Example values are safe local defaults. Never place secrets in a `NEXT_PUBLIC_*` variable because those values are included in browser-visible output. Authenticated server calls and session BFF handlers use the private server-side configuration.

## Development

After the environment is configured, start the Turborepo development tasks:

```bash
pnpm dev
```

This starts the three portal development servers and the private Storybook UI workbench because each has a workspace `dev` script.

To start one portal independently, use its workspace package name:

```bash
pnpm --filter @template/user-portal dev
pnpm --filter @template/admin-portal dev
pnpm --filter @template/public-portal dev
```

| Portal        | Development URL       |
| ------------- | --------------------- |
| User Portal   | http://localhost:9000 |
| Admin Portal  | http://localhost:9001 |
| Public Portal | http://localhost:9002 |

Replace `dev` with `build`, `lint`, `typecheck`, or `test` to run that check for only the selected application. For missing configuration, check the local files and restart the dev server. For a package manager mismatch, verify `node --version` and `pnpm --version`. For sign-in failures, check the backend origin, matching tenant IDs, and HTTPS requirements.

## Independent Containers

Build each image from the repository root so its Dockerfile can access the workspace lockfile and shared packages:

```bash
docker build -f apps/user-portal/Dockerfile -t user-portal .
docker build -f apps/admin-portal/Dockerfile -t admin-portal .
docker build -f apps/public-portal/Dockerfile -t public-portal .
```

The images run their standalone Next.js servers on ports 9000, 9001, and 9002 respectively, use a non-root runtime user, and contain only the selected application's production output. Browser-visible `NEXT_PUBLIC_*` values are compiled in from each app's reviewed `.env.production`; server-only values are supplied to the container at runtime, and each portal exposes an unauthenticated `GET /api/health`.

[Documentation index](README.md)
