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

Create a project with the [npm initializer](https://www.npmjs.com/package/create-chidelu-frontend):

```sh
npm create chidelu-frontend@latest my-project
```

See [scaffolding](docs/scaffolding.md) for branding, template versions and deployment setup. For a source checkout, follow the quick start below.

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

### Getting started

- [Project scaffolding](docs/scaffolding.md)
- [Installation, environment setup and Docker](docs/getting-started.md)
- [Repository and workspace structure](docs/workspace.md)

### Architecture and development

- [Monorepo foundation](docs/architecture/01-monorepo-foundation.md)
- [Application architecture](docs/architecture/02-application-architecture.md)
- [Shared dashboard architecture](docs/architecture/03-shared-dashboard-architecture.md)
- [Public Portal architecture](docs/architecture/04-public-portal-architecture.md)
- [Development and extension guide](docs/architecture/05-development-and-extension-guide.md)
- [Shared configuration](docs/architecture/06-shared-configuration.md)

### API integration and authentication

- [Handwritten API client and BFF](docs/architecture/07-api-client.md)
- [Query and form infrastructure](docs/architecture/08-query-and-form-infrastructure.md)
- [Authentication and session management](docs/architecture/09-authentication-and-session-management.md)

### Billing and customer features

- [Subscriptions and billing](docs/architecture/11-subscriptions-and-billing.md)
- [Customer KYC integration](docs/architecture/customer-kyc-integration.md)

### Admin Portal features

- [User management](docs/architecture/admin-user-management.md)
- [KYC monitoring](docs/architecture/admin-kyc-monitoring.md)
- [Payment transaction management](docs/architecture/admin-payment-transactions.md)
- [Active user analytics](docs/architecture/admin-active-user-analytics.md)
- [Registration analytics](docs/architecture/admin-registration-analytics.md)
- [Subscription analytics](docs/architecture/admin-subscription-analytics.md)
- [Audit history](docs/architecture/admin-audit-history.md)

### Design system and UI development

- [Design system overview](docs/design-system/README.md)
- [Design foundations](docs/design-system/foundations.md)
- [Shared components](docs/design-system/shared-components.md)
- [Component inventory](docs/design-system/component-inventory.md)
- [Token mapping](docs/design-system/token-mapping.md)
- [Design integration strategy](docs/design-system/integration-strategy.md)
- [Target UI architecture](docs/design-system/target-ui-architecture.md)
- [Admin UI patterns](docs/design-system/admin-patterns.md)
- [Email template catalog](docs/design-system/email-template-catalog.md)
- [Email notification handoff](docs/design-system/email-notification-handoff.md)

### Testing and quality assurance

- [Testing and Storybook](docs/testing.md)
- [Verification strategy](docs/design-system/verification-strategy.md)
- [Visual QA results](docs/design-system/final-visual-qa.md)
- [Discrepancy register](docs/design-system/discrepancy-register.md)

### Infrastructure and deployment

- [CI/CD and deployment](docs/architecture/10-ci-cd-and-deployment.md)

### Contributing and project maintenance

- [Git workflow and contribution guide](docs/contributing.md)

### Complete documentation references

- [Documentation index](docs/README.md)
- [Architecture documentation index](docs/architecture/README.md)
- [Design system documentation index](docs/design-system/README.md)

## License and attribution

The original CLI, template, documentation and project assets are available
under the [MIT License](LICENSE). Third-party material retains its own terms.

The Solid and TailAdmin MIT notices accompany the relevant [portal and UI packages](docs/workspace.md). See the [source repository](https://github.com/chukwuemekanweke/nextjs-project-template) for project history.
