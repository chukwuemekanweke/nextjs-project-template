# Next.js Project Template

A pnpm and Turborepo monorepo for three independently deployable Next.js applications that can share frontend infrastructure while integrating with the same .NET Web API.

## Applications

| Application   | Workspace package         | Development URL       |
| ------------- | ------------------------- | --------------------- |
| User Portal   | `@template/user-portal`   | http://localhost:9000 |
| Admin Portal  | `@template/admin-portal`  | http://localhost:9001 |
| Public Portal | `@template/public-portal` | http://localhost:9002 |

Each application owns its package manifest, build output, runtime command, and deployment lifecycle. A change to one application does not require deploying the others.

## Prerequisites

Use Node.js 22.13.0 or later and pnpm 11.20.0. The root package manifest pins pnpm.

## Creating a project

The npm initializer is pending publication. For now, start from a checkout and follow the setup below. See [scaffolding](docs/scaffolding.md) for the planned command.

## Quick start

From the repository root, run these commands in a fresh checkout.

```sh
pnpm install --frozen-lockfile
cp apps/user-portal/.env.example apps/user-portal/.env.local
cp apps/admin-portal/.env.example apps/admin-portal/.env.local
cp apps/public-portal/.env.example apps/public-portal/.env.local
pnpm dev
```

Set the API URLs and tenant to match your backend. See [environment setup](docs/getting-started.md) for Windows commands and individual portal startup.

## Architecture

Applications own product workflows and routes. Shared packages supply UI, configuration, forms and a handwritten API client. The authenticated portals use same-origin server routes for cookie-backed sessions. The backend authorizes requests.

## Documentation

Start with the [documentation index](docs/README.md) or jump to [development](docs/architecture/05-development-and-extension-guide.md), [authentication](docs/architecture/09-authentication-and-session-management.md), [testing](docs/testing.md) or [deployment](docs/architecture/10-ci-cd-and-deployment.md).

## License and attribution

The Solid and TailAdmin MIT notices accompany the relevant [portal and UI packages](docs/workspace.md). See the [source repository](https://github.com/chukwuemekanweke/nextjs-project-template) for project history.
