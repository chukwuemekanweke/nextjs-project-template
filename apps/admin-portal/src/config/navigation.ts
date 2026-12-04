import {
  resolveActiveNavHref,
  type BreadcrumbItem,
} from "@template/dashboard-ui";

/**
 * Admin portal navigation: the 16 destinations of the reference sidebar, in
 * reference order and groups (Analytics, Operations, Platform). Every item
 * is a published page; page publication no longer waits for API
 * integration, so pages whose API is pending render sample data with an
 * integration indicator (docs/design-system/admin-demo-data-policy.md).
 * Tests check that each item has a `page.tsx`.
 */
export const adminNavigation: readonly {
  label?: string;
  items: readonly { label: string; href: string }[];
}[] = [
  { items: [{ label: "Dashboard", href: "/" }] },
  {
    label: "Analytics",
    items: [
      { label: "Registrations", href: "/analytics/registrations" },
      { label: "Active users", href: "/analytics/active-users" },
      { label: "Payment analytics", href: "/analytics/payments" },
      { label: "Subscription analytics", href: "/analytics/subscriptions" },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Users", href: "/users" },
      { label: "Roles & permissions", href: "/roles" },
      { label: "KYC monitoring", href: "/kyc" },
      { label: "Payments", href: "/payments" },
      { label: "Invoices", href: "/invoices" },
      { label: "Subscriptions", href: "/subscriptions" },
      { label: "Plans", href: "/plans" },
    ],
  },
  {
    label: "Platform",
    items: [
      { label: "Providers", href: "/providers" },
      { label: "Reference data", href: "/reference-data" },
      { label: "Audit history", href: "/audit" },
      { label: "System health", href: "/system-health" },
    ],
  },
];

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
