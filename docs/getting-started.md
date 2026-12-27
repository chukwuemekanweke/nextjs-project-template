## Prerequisites

- Node.js 22.13.0 or later
- Corepack (included with supported Node.js distributions)
- pnpm 11.20.0, pinned through the root `packageManager` field

Enable the pinned package manager and install dependencies:

```bash
corepack enable
pnpm install --frozen-lockfile
```

The install uses strict peer-dependency validation and does not require `--legacy-peer-deps`.

## Development

Start every application through Turborepo:

```bash
pnpm dev
```

Start one application independently:

```bash
pnpm --filter @template/user-portal dev
pnpm --filter @template/admin-portal dev
pnpm --filter @template/public-portal dev
```

Replace `dev` with `build`, `lint`, `typecheck`, or `test` to run that check for only the selected application.

## Environment Configuration

Each application owns its environment configuration. Copy the relevant example before starting local development:

```bash
cp apps/user-portal/.env.example apps/user-portal/.env.local
cp apps/admin-portal/.env.example apps/admin-portal/.env.local
cp apps/public-portal/.env.example apps/public-portal/.env.local
```

Every application configures the private server-side `API_BASE_URL` and the intentionally public `NEXT_PUBLIC_API_BASE_URL`. Authenticated server calls and session BFF handlers use the private value. `TENANT_ID` and `NEXT_PUBLIC_TENANT_ID` select the backend tenant for server and browser requests; both default to the template tenant shown in the example files. Keep the two tenant values aligned unless a deployment deliberately routes them differently. The Public Portal additionally configures its canonical URL, product branding, contact details, and `NEXT_PUBLIC_USER_PORTAL_URL`, which is used for registration and sign-in calls to action. Example values are safe local defaults; secrets must never use the `NEXT_PUBLIC_` prefix.

### PowerShell

```powershell
foreach ($portal in 'user','admin','public') {
  Copy-Item "apps/$portal-portal/.env.example" "apps/$portal-portal/.env.local" -NoClobber
}
```

For missing configuration, check the local files and restart the dev server. For a package manager mismatch, verify `pnpm --version` before installing. For sign-in failures, check the backend origin, matching tenant IDs and HTTPS outside localhost.

## Independent Containers

Build each image from the repository root so its Dockerfile can access the workspace lockfile and shared packages:

```bash
docker build -f apps/user-portal/Dockerfile -t user-portal .
docker build -f apps/admin-portal/Dockerfile -t admin-portal .
docker build -f apps/public-portal/Dockerfile -t public-portal .
```

The images run their standalone Next.js servers on ports 9000, 9001, and 9002 respectively, use a non-root runtime user, and contain only the selected application's production output. Browser-visible `NEXT_PUBLIC_*` values are compiled in from each app's reviewed `.env.production`; server-only values are supplied to the container at runtime, and each portal exposes an unauthenticated `GET /api/health`.

[Documentation index](README.md)
