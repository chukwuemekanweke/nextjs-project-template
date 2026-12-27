# Application architecture

[Architecture index](README.md) · [Documentation index](../README.md)

The `apps/` directory holds three App Router applications. A route's `page.tsx` supplies page content; its root `layout.tsx` supplies document metadata, global CSS, and the app-specific composition shell. The shared packages do not decide which routes, navigation items, labels, or profile actions an application has.

| Application   | Package / port                   | Current responsibility                                            | Shared UI                                     |
| ------------- | -------------------------------- | ----------------------------------------------------------------- | --------------------------------------------- |
| User Portal   | `@template/user-portal` / 9000   | Authenticated account dashboard and self-service extension points | `@template/dashboard-ui`, `@template/ui-core` |
| Admin Portal  | `@template/admin-portal` / 9001  | Privileged operational placeholders                               | `@template/dashboard-ui`, `@template/ui-core` |
| Public Portal | `@template/public-portal` / 9002 | Marketing routes and configurable public content                  | `@template/public-ui`                         |

## Contents

- [Routing, layouts, and request flow](#routing-layouts-and-request-flow)
- [Client and Server boundaries](#client-and-server-boundaries)
- [Local configuration, branding, and aliases](#local-configuration-branding-and-aliases)
- [Source package consumption and styling](#source-package-consumption-and-styling)
- [Build and deployment boundary](#build-and-deployment-boundary)

## Routing, layouts, and request flow

The User Portal uses `/dashboard` as its authenticated landing route and keeps `/` as a compatibility redirect. The dashboard reads the current stakeholder profile through the server-only API client, displays identity and verification status, and leaves explicit empty metric slots for later user-portal features. `/profile` uses the same request-scoped client to present only the user-facing name, email, avatar, and verification fields; the backend stakeholder identifier stays out of its display model. Its client-side edit form receives prepopulated names from the Server Component, validates them against backend constraints, submits through `@template/api-react`, maps backend validation to fields, and refreshes the route after the mutation invalidates current-profile query data. An in-flight ref prevents duplicate submissions, while form state disables the submit control and exposes success or failure feedback. Both profile and dashboard own `loading.tsx` and `error.tsx` files for pending and failure presentation. The User Portal exposes `/register` and `/confirm-email` alongside `/sign-in`; all three render without the authenticated dashboard frame. Registration owns its multi-step form state and public API mutations in the application. The Admin portal implements `src/app/page.tsx`, the operations overview, whose panels stay "Not available" until admin read APIs exist; both dashboard applications have separate `/sign-in` routes. Both portals' navigation lists only implemented routes (Admin: Dashboard). The Public Portal implements `/`, `/features`, `/pricing`, `/about`, `/contact`, `/blog`, `/privacy`, and `/terms`, plus `not-found.tsx`, `robots.ts`, and `sitemap.ts`.

```mermaid
sequenceDiagram
  participant Browser
  participant Next as User Portal Next.js
  participant Layout as src/app/layout.tsx
  participant Shell as UserLayoutShell
  participant Shared as DashboardShell + shared primitives
  participant Page as dashboard or profile page
  participant API as .NET Web API
  Browser->>Next: GET /dashboard or /profile
  Next->>Layout: apply metadata, globals.css, RootLayout
  Layout->>Shell: render children inside app-specific shell
  Shell->>Shared: provide navigation, breadcrumbs, profile slots
  Next->>Page: render route content
  Page->>API: GET /api/v1/stakeholders/me/profile with bearer token
  API-->>Page: current stakeholder profile
  Shared-->>Browser: dashboard frame around page content
```

`apps/user-portal/src/app/layout.tsx` and `apps/admin-portal/src/app/layout.tsx` export title templates and descriptions, import their global stylesheets, and render `UserLayoutShell` or `AdminLayoutShell`. The Public Portal root layout sets `metadataBase` from `site.url`, canonical metadata, favicon metadata, `suppressHydrationWarning` (all three root layouts set it on `<html>` for the theme class), `AppProviders`, and the shared public `Header` and `Footer`.

## Client and Server boundaries

Route pages and root layouts have no `"use client"` directive, so they can remain Server Components. The dashboard app-specific shells are Client Components because they use `usePathname` to choose active navigation and breadcrumbs. The interactive shared dashboard shell, sidebar context/sidebar, mobile navigation, and modal are also Client Components because they use React state, context, browser APIs, effects, or click handlers. The shared `ThemeProvider`, `ThemeSwitch` and `ThemeSelect` (`@template/ui-core`) and the public header are Client Components: `next-themes`, `usePathname`, state, and scroll listeners require browser execution. A component being reusable does not by itself make it client-side.

The dashboard portals also own same-origin Route Handlers under `src/app/api`. Their sign-in forms post credentials to `/api/auth/session`; the handlers translate those requests into handwritten `@template/api-client` operations and store access and refresh tokens in app-specific HttpOnly cookies. The User Portal profile client routes `PUT /api/v1/stakeholders/me/profile` to its local `/api/profile` handler, which reads the access-token cookie server-side and forwards the update to the backend. The Admin sign-in handler additionally requires the configured role claim before it writes cookies. Logout controls call the session endpoint with `DELETE`; each handler attempts backend termination and expires both portal cookies even when that backend session has already ended. Each dashboard's `src/proxy.ts` protects page routes before rendering, rotates a refresh-only session through the backend, and preserves the local destination when redirecting to that portal's public sign-in page. `src/lib/server-api.ts` creates a request-scoped server client, forwards only selected tracing metadata and the browser's IP address (`X-Forwarded-For`, via `createForwardedRequestHeaders`), reads the access token server-side, and defaults authenticated requests to `cache: "no-store"`. Browser components never import the server entry point or receive backend tokens. Public, CORS-approved calls continue directly through the browser-safe `src/lib/api.ts` adapter; authenticated mutations are routed to explicit same-origin handlers.

## Local configuration, branding, and aliases

Each `tsconfig.json` maps `@/*` to that application's `src/*`; `@/config/site` in Public Portal and `@/config/navigation` in a dashboard app are local imports. `@template/*` imports name workspace-package public APIs. Every app's `src/config/env.ts` extends the shared `@template/config` browser schema with local values. `src/instrumentation.ts` validates the shared server schema at Next.js startup. See [shared configuration](./06-shared-configuration.md) for the exact variables and boundary rules.

Environment deployments remain application-owned—not a repository-wide runtime configuration system. Each `.env.example` documents the required server and browser values. `NEXT_PUBLIC_` values are intentionally public to browser bundles and must not hold secrets. Branding is supplied to layouts and reusable UI through each app's validated `branding` value, so a product rename, logo, colour, favicon, support email, copyright, or portal label does not require edits to shared components.

## Source package consumption and styling

All applications use `output: "standalone"` and retain TypeScript build errors. The dashboard apps configure `transpilePackages: ["@template/dashboard-ui", "@template/ui-core"]`; Public Portal configures `transpilePackages: ["@template/public-ui"]`. This tells Next.js to compile the local TypeScript source it receives through workspace exports.

Tailwind v4 is configured with PostCSS in each application. Every app's `globals.css` imports `@template/ui-core/theme.css`. Dashboard `globals.css` then imports the temporary `@template/dashboard-ui/tailadmin-theme.css` compatibility layer and declares `@source` paths for dashboard-ui, forms and ui-core. Public Portal `globals.css` declares `@source` for public-ui and ui-core and has no token layer of its own. These source declarations ensure Tailwind sees shared-package classes and the application has the tokens that those classes use.

## Build and deployment boundary

Each application Dockerfile builds from the repository root, runs a filtered production build, then copies only its standalone output, static assets, and `public/` directory into a Node 22.23 Alpine runtime. The runtime uses the non-root `node` user and starts the corresponding `apps/<name>/server.js` on 9000, 9001, or 9002. Independent manifests, output folders, ports, and images keep each portal separately buildable, versioned by digest, and inspectable. The production pipeline currently deploys the three images together as one health-gated stack; [CI/CD and deployment](./10-ci-cd-and-deployment.md) explains why and what independent rollback would require.

---

[Previous: Monorepo foundation](01-monorepo-foundation.md) · [Architecture index](README.md) · [Next: Shared dashboard architecture](03-shared-dashboard-architecture.md)
