# Workspace

## Repository Structure

```text
apps/
  admin-portal/
  public-portal/
  user-portal/

packages/
  api-client/
  api-react/
  auth-ui/
  config/
  dashboard-ui/
  eslint-config/
  forms/
  public-ui/
  typescript-config/
  ui-core/

tooling/
  ui-workbench/
```

The three applications own product workflows and route composition. The Admin and User Portals compose app-specific dashboard layouts; the Public Portal composes the marketing site. All applications use the `@/*` alias for their local `src/*` directory.

The reusable workspaces have focused responsibilities:

- `@template/api-client`: handwritten wire contracts, domain clients, HTTP transport, and normalized errors.
- `@template/api-react`: reusable TanStack Query keys, options, hooks, and policy without owning URLs or transport.
- `@template/auth-ui`: shared authentication UI composed with application-owned copy and backend calls.
- `@template/config`: shared configuration schemas, defaults, and validation utilities exported from its package root.
- `@template/dashboard-ui`: shared TailAdmin-derived dashboard shells, navigation, breadcrumbs, and profile UI.
- `@template/eslint-config`: shared Next.js ESLint flat configuration.
- `@template/forms`: reusable React Hook Form, Zod, accessible-field, pending-state, and backend-error composition.
- `@template/public-ui`: typed marketing sections built on the shared design system.
- `@template/typescript-config`: shared strict TypeScript configuration.
- `@template/ui-core`: shared TailAdmin-derived primitives, tokens, forms, tables, modals, and loading states.

The checked-in OpenAPI JSON is a reference for maintaining supported operations; the API client remains handwritten. Application-specific workflows stay in `apps/*`, while reusable infrastructure and UI stay in `packages/*`.

## Developer Tooling

`@template/ui-workbench` is a private workspace under `tooling/ui-workbench`. It contains the Storybook workbench, representative stories for shared components, and the selective visual regression infrastructure described in [testing](testing.md) and the [design-system verification strategy](design-system/verification-strategy.md). It is developer tooling, not a fourth production portal, and it is not part of the three-portal deployment stack.

## Public Portal

The public portal follows the Project Template design system's marketing
references, built from `@template/public-ui` sections and the shared
`@template/ui-core` tokens and primitives. MIT notices from the original Solid
template remain in [Solid portal notice](../apps/public-portal/LICENSE.solid) and
[Solid UI notice](../packages/public-ui/LICENSE.solid). Marketing presentation stays in
`@template/public-ui`, keeping authenticated dashboard bundles independent.

Typed configuration in `apps/public-portal/src/config/site.ts` supplies the
placeholder content used across home, features, pricing, about, contact, blog,
privacy, and terms pages. The portal also provides canonical metadata, a
sitemap, robots metadata, and a responsive 404 page.

## Shared Dashboard UI

Two workspace packages provide the shared TailAdmin-derived dashboard system:

- `@template/ui-core` for cards, forms, modals, tables, pagination, and loading states
- `@template/dashboard-ui` for dashboard shells, sidebars, mobile navigation, breadcrumbs, and profile menus

Both packages expose stable root exports, retain TailAdmin MIT attribution in `LICENSE.tailadmin`, and avoid fake ecommerce data, shared navigation state, or template branding. The User Portal and Admin Portal compose those primitives locally so each application can change its navigation independently.

## Foundation Versions

- Next.js 16.4.5
- React 19.2.7
- TypeScript 5.9.3
- Tailwind CSS 4.3.2
- ESLint 9.39.5 with `eslint-config-next` 16.4.5

Dependency versions are centralized in the pnpm workspace catalog to prevent application drift.

[TailAdmin core](../packages/ui-core/LICENSE.tailadmin) · [TailAdmin dashboard](../packages/dashboard-ui/LICENSE.tailadmin)

[Documentation index](README.md)
