---
type: architecture
title: UI Composition and Package Ownership
description:
  Responsibilities of ui-core, dashboard-ui, public-ui, and application
  composition
resource: okf://knowledge/architecture/ui-composition
tags: [constraint, architecture, ui, composition]
governance: constraint
code_refs:
  [
    apps/*/src/app/layout.tsx,
    packages/ui-core/**,
    packages/dashboard-ui/**,
    apps/*/src/app/globals.css,
    apps/*/src/components/*-layout-shell.tsx,
    packages/public-ui/**,
    packages/dashboard-ui/src/charts/**,
    apps/*/src/app/**,
    apps/*/src/components/**,
    apps/*/src/features/**,
  ]
sources:
  - kind: file
    path: packages/dashboard-ui/src/components/dashboard-shell.tsx
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

- `@template/ui-core` exposes the design-system component foundation (see
  `ui-components` and `docs/design-system/shared-components.md`): `cn`,
  curated Lucide icons, actions, indicators, surfaces, native-first form
  controls (`FormField` takes an optional `labelAction`, for example a
  "Forgot password?" link), `Steps` (phones show only the current label),
  Radix `Dialog`/`ConfirmDialog`/`Tabs`/`Switch`/
  `SegmentedControl`, `DataTable`, `Pager`, `Alert`, skeletons and
  empty/error states; deprecated compatibility APIs (`buttonClassName`,
  `Modal`, `Pagination`, `StatusBadge`, `IconContainer`, `StatCard`,
  `SectionHeader`, `SettingsRow`); the presentation-only `formatMoney`
  formatter for actual decimal amounts (also used by the Public Portal; see
  `monetary-amounts`); and the shared theme
  (`theme.css`, `ThemeProvider`, `ThemeSwitch`, `ThemeSelect`).
- `@template/dashboard-ui` (depends on `ui-core`) exposes reusable dashboard
  layout mechanics (FE-UI-004): `DashboardShell` (sidebar from `lg`, sticky
  `DashboardTopbar`, 1280px content, optional phone `MobileTabBar`),
  `DashboardSidebar`/`DashboardSidebarNav` (labelled groups; 260px or a 72px
  rail with tooltips, widths from the `w-sidebar*` tokens), `MobileNavDrawer`
  (below `lg`, on `ui-core` `Drawer`), `DashboardBrand` (portal `badge`),
  `Breadcrumbs`, `ProfileMenu`/`AccountSummary` (Radix dropdown),
  `ThemeToggle` (= `ThemeSwitch`), the page header `DashboardHeader`, and pure
  `isNavItemActive`/`resolveActiveNavHref` (one current item: the most
  specific matching href). It owns no routes, session, permissions or API
  calls: apps supply navigation data and icons, breadcrumb trails, identity,
  account actions (each spreads the props a menu item passes), sign-out and
  feature availability. `AuthLayout` (Trello FE-UI-006) is the split
  authentication frame: brand + `ThemeSwitch` header, content at the
  `auth-form` width, footer, and a brand panel (`AuthPanel`, `auth-panel`
  tokens) from `lg`; `AuthHeading` renders each screen's single `h1`. Apps
  supply brand, copy and panel; the User Portal wraps it once as
  `UserAuthLayout`, the Admin Portal composes it in its sign-in page. `@template/dashboard-ui/charts` holds chart
  foundations (`ChartFrame`, `ChartLegend`, series colour helpers); Recharts
  is deferred (TD-10). `@template/dashboard-ui/documents` holds
  `BillingDocument`, a printable sheet rendered from caller-formatted text in
  the `theme-light` scope (Trello FE-UI-018). It marks itself
  `data-print-paper`; only pages containing it make `DashboardShell` hide its
  chrome and padding in print (`group-has` variants), so other pages print
  unchanged. Pages mark their own controls `print:hidden`; print overrides
  that compete with responsive utilities use the `!` suffix.
- App navigation (`apps/*/src/config/navigation.ts`) lists only implemented
  routes (tests check a `page.tsx` exists for each); the complete reference
  navigation is a workbench fixture. User identity comes from
  `useCurrentProfile` via the profile BFF; the admin portal has no identity
  read and shows the role names `me/permissions` reports ("Admin account"
  until known). Admin items may name a backend `permission`;
  `visibleAdminNavigation` hides them only when that read succeeded.
- Reference sample data (names, balances, scores, sessions, payments) never
  renders as account data. Feature data without a backend source shows an
  honest unavailable state or is omitted; typed preview fixtures live beside
  the feature (for example `app/dashboard/dashboard-preview.fixtures.ts`), are
  imported only by tests, and are never a fallback for a failed request or
  behind a production toggle. A class-D screen without a backend (identity
  verification, Trello FE-UI-009) is built as a feature-local composition in
  `apps/user-portal/src/features/verification` with no route, navigation item
  or production import; actions are intents passed through an `onAction`
  callback and render disabled without one. Its app tests are the preview
  harness (not the workbench) and fail if production code imports the
  fixtures or adds the route early. The wallet and top-up dialog (Trello
  FE-UI-011, `apps/user-portal/src/features/wallet`) follow the same pattern:
  unsupported figures and columns are unavailable or omitted, never zero or
  guessed. The User Portal dashboard composes existing
  api-react hooks (plan, two-factor, passkeys, sessions, billing history) and
  adds no API operations; `/preferences` uses `ThemeSelect` and marks language
  and notification settings as preview-only (DR-087–DR-090).
- Admin feature patterns (Trello FE-UI-012) live in
  `apps/admin-portal/src/components/admin-patterns` (`AdminKpiCard`,
  `AdminChartSection` on `ChartFrame`, `AdminSummaryCard`, `AdminRangeFilter`,
  `AdminListCard`/`AdminDetailHeader`, `AdminForbidden`, the compact
  section-level `AdminSectionForbidden`, `AdminStepUpDialog`) plus the shared admin presentation used by FE-UI-013/
  014: list/detail/section/option read states, `AdminListTable` +
  `AdminListPager` (the `AdminListCard` footer, with recovery from a page past
  the results), `AdminDetailFallback`, `AdminSectionBody`, UTC
  `formatAdminDateTime`/`formatAdminDate` (zone-less timestamps rejected,
  calendar dates not converted), `AdminNotAvailable`, `AdminUnavailableHint`,
  own-key `lookupAdminBadge` and `describeAdminActionFailure`; usage in
  `docs/design-system/admin-patterns.md`. Features keep their status maps,
  models and workflows and do not import each other. Each
  panel takes a typed state (`ready`/`loading`/`unavailable`/`error`/`empty`,
  and `forbidden` for an `AdminSection` whose own read was denied; map
  failures with `adminReadFailure`, where only 403 is `forbidden`);
  the admin overview (`app/_dashboard`) composes the registration, active-user,
  payment, subscription, KYC-summary and payment-provider reads. Each panel
  owns its loading/error/forbidden state; counts may aggregate, but monetary
  values from different currencies are never combined.
  Admin users, roles and KYC compositions (Trello FE-UI-013) follow the
  class-D pattern in `apps/admin-portal/src/features/admin-{users,roles,kyc}`
  with no route, navigation item or production import.
  The User Portal invoice/receipt screens (Trello FE-UI-018,
  `features/billing-documents`) follow the same pattern (DR-160); admin
  invoices are live (`admin-financial-documents`).
  Registration, active-user, payment and subscription analytics plus providers,
  reference data, audit and system health (Trello FE-UI-015) follow the same
  class-D pattern in `apps/admin-portal/src/features/admin-*`. The four
  analytics screens share only the application-local, domain-neutral
  `admin-analytics-shared/` (layout, screen-state boundary, option select,
  reporting-period fields, reported-currency notice, display-only rounding of
  fractional actual amounts in `analytics-money.ts`); metrics and business
  models remain feature-local. All eight use typed test-only preview fixtures
  and expose controlled filter/action intents, while routes and navigation
  wait for authoritative admin reads (DR-134). Chart drill-down is
  `AdminChartSection` `selection` (intent only; the page loads records).
  Financial figures are formatted in the model's reported currency, never a
  pending filter value. Per-record `AdminActionAvailability` gates each
  operation; a handler alone never enables one. Feature tests are colocated;
  `features/admin-preview-boundaries.test.ts` guards fixture imports and
  the route inventory across features. Every admin destination is now
  published: routes without an API render `*-demo.tsx` compositions on sample
  data with an integration-status indicator (see `admin-demo-data`); the
  "no route" wording above is historical for the Admin Portal.
  Fidelity conventions (Trello FE-UI-021,
  `docs/design-system/admin-portal-fidelity-correction.md`): list toolbars
  use an untitled `AdminListCard` (`hideTitle`), the hidden-label
  `AdminListSearch` and `AdminChipSelect` chips; long ids use
  `AdminReference`; table dates use `AdminDateTime short`; action columns use
  `hideHeader`; status histories use `AdminTimeline`; KPI amounts use
  `compactMoneyMetric` (exact amount stays announced) with
  `withMetricContext`. `AdminDetailHeader` is a plain page header unless a
  `leading` avatar makes it a profile card. Charts are dependency-free SVG
  with axes, a roving-tabindex selection and a hidden data table.
- Dashboard pages start with `DashboardHeader` on the page background, then
  cards. New work uses `Card` + `CardHeader` + `ListRow`/`KeyValueList`;
  existing pages still use `SectionHeader` + `SettingsRow`. Feature
  compositions (for example the Security cards) stay in the app.
- Visual foundations (semantic colour tokens, type scale, sizes, radius,
  elevation, layers, theme provider and controls) come from
  `@template/ui-core`; see `design-tokens-theming`. New or modified
  components use semantic utilities (`bg-surface`, `text-fg-muted`,
  `bg-brand`, `bg-success-bg text-success`) without `dark:` colour pairs or
  hex values; shared packages already do. Un-migrated app screens still use
  the legacy `brand-*`/slate `gray-*` + `dark:` pairs from the temporary
  `@template/dashboard-ui/tailadmin-theme.css` until their migration ticket.
- App `globals.css` resets must stay inside `@layer base`; unlayered rules
  override Tailwind utilities (an unlayered `a { color: inherit }` broke link
  colours).
- `@template/public-ui` (Trello FE-UI-005) exposes token-based marketing
  sections composed from `ui-core`: `MarketingHeader` (full navigation from
  `lg`) with `MarketingMobileMenu` (full-screen ui-core `Drawer`),
  `MarketingFooter`, `MarketingContainer`/`MarketingSection`, `Hero`,
  `SectionHeading`, `FeatureGrid`, `NumberedFeatureList`, decorative
  `ProductShot` (no figures), `CtaBanner`, `PlanCard`/`PlanGrid`/
  `PlanGridSkeleton`, `PricingIntervals`, `FaqGrid`, `BlogCard`/`BlogGrid`,
  `ContactLayout`, `LegalDocument`, and typed content inputs. It never reads
  the router: apps pass `activeHref` and a brand node. The Public Portal owns
  concrete copy, navigation (`config/site.tsx`), URLs, metadata, page
  assembly, `SiteHeader` (pathname) and `SiteBrand` (configured logo).
- Fonts are loaded only in app root layouts with `next/font/google`
  (self-hosted at build): every app sets `--font-outfit-loaded` (Outfit) and
  `--font-jetbrains-mono-loaded` (JetBrains Mono), which `theme.css` maps to
  `--font-sans` / `--font-mono`. Do not add font CDN links or `@font-face`
  rules.
- Application layouts and components decide which primitives to compose. Do not
  move navigation, business state, routes, toasts, or product workflows into
  shared UI packages.

This describes the current implementation. A design-first redesign is planned
(`design-system-integration`); its tickets update this concept as they land.

Keep existing package-level TailAdmin/Solid notices when adapting or
distributing derived UI. Do not add repetitive source banners when the package
notice satisfies the license.
