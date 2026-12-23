import {
  resolveActiveNavHref,
  type BreadcrumbItem,
} from "@template/dashboard-ui";

export type AdminNavigationItem = Readonly<{
  label: string;
  href: string;
  /**
   * The backend permission that authorizes the page's primary read, taken
   * from the backend's endpoint policy (only for pages with a live read).
   * It only hides the link when the caller's effective permissions are
   * known; the backend still authorizes every request, so a direct URL is
   * answered with its 403.
   */
  permission?: string;
  /** Hide this destination until a permissions snapshot grants access. */
  requiresKnownPermission?: boolean;
}>;

export type AdminNavigationGroup = Readonly<{
  label?: string;
  items: readonly AdminNavigationItem[];
}>;

/**
 * Admin portal navigation: the 16 destinations of the reference sidebar, in
 * reference order and groups (Analytics, Operations, Platform). Every item
 * is a published page; page publication no longer waits for API
 * integration, so pages whose API is pending render sample data with an
 * integration indicator (docs/design-system/admin-demo-data-policy.md).
 * Tests check that each item has a `page.tsx`.
 */
export const adminNavigation: readonly AdminNavigationGroup[] = [
  { items: [{ label: "Dashboard", href: "/" }] },
  {
    label: "Analytics",
    items: [
      {
        label: "Registrations",
        href: "/analytics/registrations",
        permission: "users.analytics.read",
      },
      {
        label: "Active users",
        href: "/analytics/active-users",
        permission: "users.analytics.read",
      },
      {
        label: "Payment analytics",
        href: "/analytics/payments",
        permission: "payments.analytics.read",
      },
      {
        label: "Subscription analytics",
        href: "/analytics/subscriptions",
        permission: "subscriptions.analytics.read",
      },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Users", href: "/users", permission: "users.read" },
      { label: "Roles & permissions", href: "/roles" },
      { label: "KYC monitoring", href: "/kyc", permission: "kyc.read" },
      { label: "Payments", href: "/payments", permission: "payments.read" },
      {
        label: "Invoices",
        href: "/invoices",
        permission: "financial-documents.read",
      },
      {
        label: "Subscriptions",
        href: "/subscriptions",
        permission: "subscriptions.read",
      },
      { label: "Plans", href: "/plans", permission: "subscriptions.read" },
    ],
  },
  {
    label: "Platform",
    items: [
      {
        label: "Providers",
        href: "/providers",
        permission: "payments.read",
        requiresKnownPermission: true,
      },
      { label: "Reference data", href: "/reference-data" },
      { label: "Audit history", href: "/audit", permission: "audit.read" },
      { label: "System health", href: "/system-health" },
    ],
  },
];

/**
 * The navigation an administrator is shown. With the caller's effective
 * permissions (a successful `GET /authentication/me/permissions`), items
 * whose permission is missing are hidden and emptied groups dropped. Without
 * them, items requiring a known grant stay hidden. Other destinations
 * continue to rely on backend authorization.
 */
export function visibleAdminNavigation(
  permissions: readonly string[] | undefined,
  groups: readonly AdminNavigationGroup[] = adminNavigation,
): readonly AdminNavigationGroup[] {
  const granted = permissions ? new Set(permissions) : undefined;
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !item.permission ||
          (granted
            ? granted.has(item.permission)
            : !item.requiresKnownPermission),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

/** Top-bar breadcrumb trail for each navigation item: group, then page. */
const adminBreadcrumbTrails: Readonly<
  Record<string, readonly BreadcrumbItem[]>
> = Object.fromEntries(
  adminNavigation.flatMap((group) =>
    group.items.map((item) => [
      item.href,
      group.label
        ? [{ label: group.label }, { label: item.label }]
        : [{ label: item.label }],
    ]),
  ),
);

/**
 * Child routes: the last trail item names the child page; the parent list
 * is linked. Checked in order, so more specific prefixes come first.
 */
const childTrails: readonly Readonly<{
  matches: (pathname: string) => boolean;
  parent: string;
  label: string;
}>[] = [
  {
    label: "Receipt",
    matches: (path) => /^\/invoices\/[^/]+\/receipt\/?$/.test(path),
    parent: "/invoices",
  },
  {
    label: "Allocate subscription",
    matches: (path) => /^\/subscriptions\/allocate\/?$/.test(path),
    parent: "/subscriptions",
  },
  {
    label: "New role",
    matches: (path) => /^\/roles\/new\/?$/.test(path),
    parent: "/roles",
  },
  {
    label: "Payment details",
    matches: child("/payments"),
    parent: "/payments",
  },
  { label: "User details", matches: child("/users"), parent: "/users" },
  {
    label: "Verification details",
    matches: child("/kyc"),
    parent: "/kyc",
  },
  { label: "Role details", matches: child("/roles"), parent: "/roles" },
  {
    label: "Invoice details",
    matches: child("/invoices"),
    parent: "/invoices",
  },
  {
    label: "Subscription details",
    matches: child("/subscriptions"),
    parent: "/subscriptions",
  },
];

function child(parent: string) {
  return (pathname: string) => pathname.startsWith(`${parent}/`);
}

/**
 * Account pages reached from the sidebar foot, not the navigation groups:
 * the administrator's own settings (CAF-FE-019 authenticator enrollment).
 */
export const adminAccountNavigation = [
  { href: "/security", label: "Account security" },
] as const;

export function adminBreadcrumbs(pathname: string): readonly BreadcrumbItem[] {
  const accountPage = adminAccountNavigation.find(
    (item) => pathname === item.href || pathname === `${item.href}/`,
  );
  if (accountPage) return [{ label: accountPage.label }];
  const childTrail = childTrails.find((trail) => trail.matches(pathname));
  if (childTrail) {
    const parentTrail = adminBreadcrumbTrails[childTrail.parent] ?? [];
    const parentPage = parentTrail.at(-1);
    return [
      ...parentTrail.slice(0, -1),
      ...(parentPage ? [{ ...parentPage, href: childTrail.parent }] : []),
      { label: childTrail.label },
    ];
  }
  const route = resolveActiveNavHref(
    Object.keys(adminBreadcrumbTrails),
    pathname,
  );
  return route ? (adminBreadcrumbTrails[route] ?? []) : [];
}
