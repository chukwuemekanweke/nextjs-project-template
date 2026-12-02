import {
  resolveActiveNavHref,
  type BreadcrumbItem,
} from "@template/dashboard-ui";

/**
 * Admin portal navigation, grouped as in the reference sidebar (Analytics,
 * Operations, Platform). Only implemented routes are listed: each
 * operational screen adds its item, under its reference group, in the
 * ticket that builds the route and its backend integration (DR-070, DR-071).
 * The full reference navigation is previewed in the UI workbench only.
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
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Users", href: "/users" },
      { label: "KYC monitoring", href: "/kyc" },
      { label: "Payments", href: "/payments" },
    ],
  },
];

/** Top-bar breadcrumb trails by route: reference group, then page. */
const adminBreadcrumbTrails: Readonly<
  Record<string, readonly BreadcrumbItem[]>
> = {
  "/": [{ label: "Dashboard" }],
  "/analytics/registrations": [
    { label: "Analytics" },
    { label: "Registrations" },
  ],
  "/analytics/active-users": [
    { label: "Analytics" },
    { label: "Active users" },
  ],
  "/kyc": [{ label: "Operations" }, { label: "KYC monitoring" }],
  "/payments": [{ label: "Operations" }, { label: "Payments" }],
  "/users": [{ label: "Operations" }, { label: "Users" }],
};

export function adminBreadcrumbs(pathname: string): readonly BreadcrumbItem[] {
  if (pathname.startsWith("/payments/")) {
    return [
      { label: "Operations" },
      { href: "/payments", label: "Payments" },
      { label: "Payment details" },
    ];
  }
  if (pathname.startsWith("/users/")) {
    return [
      { label: "Operations" },
      { href: "/users", label: "Users" },
      { label: "User details" },
    ];
  }
  if (pathname.startsWith("/kyc/")) {
    return [
      { label: "Operations" },
      { href: "/kyc", label: "KYC monitoring" },
      { label: "Verification details" },
    ];
  }
  const route = resolveActiveNavHref(
    Object.keys(adminBreadcrumbTrails),
    pathname,
  );
  return route ? (adminBreadcrumbTrails[route] ?? []) : [];
}
