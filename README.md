# Next.js Project Template

A pnpm and Turborepo monorepo for three independently buildable Next.js applications that share frontend infrastructure while integrating with the same .NET Web API.

## Applications

| Application   | Workspace package         | Development URL       |
| ------------- | ------------------------- | --------------------- |
| User Portal   | `@template/user-portal`   | http://localhost:9000 |
| Admin Portal  | `@template/admin-portal`  | http://localhost:9001 |
| Public Portal | `@template/public-portal` | http://localhost:9002 |

Each application owns its package manifest, build output, runtime command, runtime configuration, and Docker image. Applications can be developed and built independently. The current CI/CD workflow publishes the three portal images through a shared release process and deploys all three portals as a single stack per enabled environment. See [CI/CD and deployment](docs/architecture/10-ci-cd-and-deployment.md) for deployment gates, health checks, and stack-level restoration.

## Prerequisites

Use Node.js 22.13.0 or later (the repository currently pins 22.23.4) and pnpm 11.20.0.

## Creating a project

The npm initializer is pending publication. For now, start from a checkout and follow the setup below. See [scaffolding](docs/scaffolding.md) for the planned command.

## Quick start

From the repository root, enable the pinned package manager, verify the tool versions, and install the workspace dependencies:

```bash
corepack enable
node --version
pnpm --version
pnpm install --frozen-lockfile
```

Create any missing local environment files without replacing existing configuration:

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

Configure the API URLs, tenant IDs, and other required values before running `pnpm dev`. The command starts all three portals and the private UI workbench. See [getting started](docs/getting-started.md) for Corepack installation help, PowerShell setup, environment details, and individual portal commands.

## Architecture

Applications own product workflows and routes. Shared packages supply UI, configuration, forms and a handwritten API client. The authenticated portals use same-origin server routes for cookie-backed sessions. The backend authorizes requests.

## Documentation

Start with the [documentation index](docs/README.md) or jump to [development](docs/architecture/05-development-and-extension-guide.md), [authentication](docs/architecture/09-authentication-and-session-management.md), [testing](docs/testing.md) or [deployment](docs/architecture/10-ci-cd-and-deployment.md).

## License and attribution

The Solid and TailAdmin MIT notices accompany the relevant [portal and UI packages](docs/workspace.md). See the [source repository](https://github.com/chukwuemekanweke/nextjs-project-template) for project history.
