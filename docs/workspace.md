## Repository Structure

```text
apps/
  admin-portal/       Admin application with an app-specific dashboard layout
  public-portal/      Public marketing website and route composition
  user-portal/        User application with an app-specific dashboard layout
packages/
  dashboard-ui/       Shared TailAdmin-derived dashboard primitives
  api-client/         Handwritten contracts, domain clients, and API transport
  api-react/          Reusable TanStack Query options, keys, and hooks
  forms/              Reusable React Hook Form and Zod composition
  auth-ui/            Shared authenticator setup UI for the dashboard portals
  eslint-config/      Shared Next.js ESLint flat configuration
  public-ui/          Typed marketing sections on the shared design system
  ui-core/            Shared TailAdmin-derived UI primitives
  typescript-config/  Shared strict TypeScript configuration
```

All applications use the `@/*` alias for their local `src/*` directory. `packages/api-client` contains handwritten wire contracts, reusable domain clients, transport, and normalized errors. `packages/api-react` adds reusable TanStack Query policy without moving URLs or HTTP behaviour into React. `packages/forms` composes React Hook Form, Zod, accessible fields, pending submission handling, and explicit backend field-error mapping while leaving schemas and workflows in applications. `packages/auth-ui` holds the authenticator setup dialog both dashboard portals share; each portal supplies its own copy, error messages and backend calls. The checked-in OpenAPI JSON is a reference for maintaining supported operations; CI tests implemented application behavior rather than requiring coverage of the complete backend contract.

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

Epic 03 introduces two workspace packages for TailAdmin adoption:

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
