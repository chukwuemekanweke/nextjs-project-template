"use client";

import { useCurrentPermissions } from "@template/api-react/authentication";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AccountSummary,
  Breadcrumbs,
  DashboardBrand,
  DashboardShell,
  DashboardSidebar,
  DashboardSidebarNav,
  DashboardTopbar,
  MobileNavDrawer,
  type DashboardNavGroup,
} from "@template/dashboard-ui";
import {
  buttonVariants,
  cn,
  DarkModeSwitch,
  ShieldIcon,
} from "@template/ui-core";
import type { ReactNode } from "react";
import {
  adminAccountNavigation,
  adminBreadcrumbs,
  visibleAdminNavigation,
  type AdminNavigationGroup,
} from "@/config/navigation";
import { adminNavigationIcons } from "@/config/navigation-icons";
import { branding } from "@/config/env";
import { LogoutButton } from "./logout-button";

function withIcons(
  groups: readonly AdminNavigationGroup[],
): readonly DashboardNavGroup[] {
  return groups.map((group) => ({
    label: group.label,
    items: group.items.map((item) => ({
      href: item.href,
      icon: adminNavigationIcons[item.href],
      label: item.label,
    })),
  }));
}

const NAVIGATION_LABEL = "Admin navigation";
const PORTAL_BADGE = "Admin";
const sidebarActionClassName = cn(
  buttonVariants({ fullWidth: true, variant: "ghost" }),
  "justify-start",
);

/**
 * The admin BFF exposes no profile or identity read yet, so the shell shows
 * the administrative role(s) the backend reports for the caller rather than
 * a placeholder person (DR-027), and a neutral label until they are known.
 */
const ADMIN_ACCOUNT_FALLBACK = "Admin account";
const ADMIN_ACCOUNT_DETAIL = "Privileged session";

/** "ComplianceOfficer" → "Compliance officer" (backend role names). */
export function describeAdminRoles(roles: readonly string[]): string {
  const names = roles.map((role) =>
    role
      .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/^./, (first) => first.toUpperCase()),
  );
  return names.length > 0 ? names.join(", ") : ADMIN_ACCOUNT_FALLBACK;
}

/**
 * Admin chrome (reference `.side`, `.top`, `.m-top`, mobile menu): the
 * account identity and sign-out sit in the sidebar foot (and the drawer
 * foot on phones); the top bar holds the breadcrumb trail and the theme
 * button. The reference global search is omitted: no admin search exists
 * (FE-UI-021 deviation). Phones, which hide the top-bar trail, show the
 * parent trail above the page heading as the reference does.
 */
export function AdminLayoutShell({
  children,
}: Readonly<{ children: ReactNode }>) {
  const pathname = usePathname();

  if (pathname === "/sign-in") {
    return children;
  }

  return <AdminShellFrame pathname={pathname}>{children}</AdminShellFrame>;
}

/**
 * The signed-in chrome. The caller's effective permissions are read once
 * for the shell (not per section) and only narrow the navigation when the
 * read succeeded; see `visibleAdminNavigation`.
 */
function AdminShellFrame({
  children,
  pathname,
}: Readonly<{ children: ReactNode; pathname: string }>) {
  const permissions = useCurrentPermissions();
  const authorization = permissions.isSuccess ? permissions.data : undefined;
  const navigationGroups = withIcons(
    visibleAdminNavigation(authorization?.permissions),
  );

  const trail = adminBreadcrumbs(pathname);
  const parentTrail = trail
    .slice(0, -1)
    .map((item) => item.label)
    .join(" / ");
  const brand = (
    <DashboardBrand badge={PORTAL_BADGE} href="/" name={branding.productName} />
  );
  const navigation = (
    <DashboardSidebarNav
      activeHref={pathname}
      ariaLabel={NAVIGATION_LABEL}
      groups={navigationGroups}
    />
  );
  const account = (
    <AccountSummary
      className="px-2 py-1"
      detail={ADMIN_ACCOUNT_DETAIL}
      name={
        authorization
          ? describeAdminRoles(authorization.roles)
          : ADMIN_ACCOUNT_FALLBACK
      }
    />
  );
  const accountLinks = adminAccountNavigation.map((item) => (
    <Link
      aria-current={pathname === item.href ? "page" : undefined}
      className={cn(sidebarActionClassName, "gap-2")}
      href={item.href}
      key={item.href}
    >
      <ShieldIcon size="sm" />
      {item.label}
    </Link>
  ));

  return (
    <DashboardShell
      mobileNav={
        <MobileNavDrawer
          brand={brand}
          footer={
            <>
              {account}
              {accountLinks}
              <DarkModeSwitch className="px-2" />
              <LogoutButton className={sidebarActionClassName} />
            </>
          }
          title="Admin menu"
        >
          {navigation}
        </MobileNavDrawer>
      }
      sidebar={
        <DashboardSidebar
          brand={brand}
          brandMark={
            <DashboardBrand compact href="/" name={branding.productName} />
          }
          footer={
            <>
              {account}
              {accountLinks}
              <LogoutButton className={sidebarActionClassName} />
            </>
          }
        >
          {navigation}
        </DashboardSidebar>
      }
      topbar={
        <DashboardTopbar
          brand={
            <DashboardBrand
              badge={PORTAL_BADGE}
              href="/"
              name={branding.productName}
              size="sm"
            />
          }
          breadcrumbs={<Breadcrumbs items={trail} />}
        />
      }
    >
      {parentTrail ? (
        <p
          className="text-small text-fg-muted mb-2.5 md:hidden"
          data-mobile-trail=""
        >
          {parentTrail}
        </p>
      ) : null}
      {children}
    </DashboardShell>
  );
}
