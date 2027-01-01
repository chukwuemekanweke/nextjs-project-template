"use client";

import { activeUserAnalyticsKeys } from "@template/api-react/admin-active-user-analytics";
import { adminAuditLogKeys } from "@template/api-react/admin-audit-logs";
import { adminKycKeys } from "@template/api-react/admin-kyc";
import { paymentAnalyticsKeys } from "@template/api-react/admin-payment-analytics";
import { adminPaymentsKeys } from "@template/api-react/admin-payments";
import { registrationAnalyticsKeys } from "@template/api-react/admin-registration-analytics";
import { subscriptionAnalyticsKeys } from "@template/api-react/admin-subscription-analytics";
import { exportKeys } from "@template/api-react/exports";

import {
  invalidateCurrentPermissions,
  useCurrentPermissions,
} from "@template/api-react/authentication";
import { useApiQueryClient } from "@template/api-react/query-client";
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
  Alert,
  Button,
  buttonVariants,
  cn,
  DarkModeSwitch,
  ShieldIcon,
  Spinner,
} from "@template/ui-core";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  adminAccountNavigation,
  adminBreadcrumbs,
  type AdminNavigationGroup,
} from "@/config/navigation";
import { adminNavigationIcons } from "@/config/navigation-icons";
import { branding } from "@/config/env";
import {
  isPortalSessionTerminating,
  registerPrivateData,
  subscribePortalSessionTermination,
} from "@/lib/logout";
import {
  onSessionRefreshed,
  terminatePortalSession,
} from "@/lib/session-fetch";
import {
  adminAccessNavigation,
  adminAccessState,
  type AdminAccessState,
} from "./admin-access-state";
import { supportReference } from "./admin-patterns/forbidden-details";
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
 * for the shell (not per section; features reuse the same cached query) and
 * decide the navigation through `adminAccessState`. An account the backend
 * reports as no longer eligible is signed out; a failed read never is.
 * Once the session terminates (any trigger), nothing privileged renders and
 * the permissions read stops polling, so cleared data cannot come back.
 */
function AdminShellFrame({
  children,
  pathname,
}: Readonly<{ children: ReactNode; pathname: string }>) {
  const queryClient = useApiQueryClient();
  const terminating = useSyncExternalStore(
    subscribePortalSessionTermination,
    isPortalSessionTerminating,
    // Termination only ever starts in the browser; on the server it is false.
    isPortalSessionTerminating,
  );
  const permissions = useCurrentPermissions({ enabled: !terminating });
  const access = adminAccessState(permissions);
  const previousGrants = useRef<readonly string[] | undefined>(undefined);
  const currentGrants =
    access.status === "ready" ? access.snapshot.permissions : undefined;
  useEffect(() => {
    if (!currentGrants) return;
    const previous = previousGrants.current;
    previousGrants.current = currentGrants;
    if (!previous) return;
    const affected = [
      ["users.analytics.read", registrationAnalyticsKeys.all],
      ["users.analytics.read", activeUserAnalyticsKeys.all],
      ["payments.analytics.read", paymentAnalyticsKeys.all],
      ["subscriptions.analytics.read", subscriptionAnalyticsKeys.all],
      ["kyc.read", adminKycKeys.all],
      ["payments.read", adminPaymentsKeys.providers()],
      ["audit.read", adminAuditLogKeys.all],
      ["audit.export", exportKeys.all],
      ["financial-documents.read", exportKeys.all],
    ] as const;
    for (const [permission, queryKey] of affected) {
      if (
        previous.includes(permission) !== currentGrants.includes(permission)
      ) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }
  }, [currentGrants, queryClient]);

  // Terminations that start outside React (`session_inactive`, a failed
  // refresh) cancel and clear this query client too.
  useEffect(
    () =>
      registerPrivateData({
        cancelPrivateRequests: () => queryClient.cancelQueries(),
        clearPrivateData: () => queryClient.clear(),
      }),
    [queryClient],
  );

  // A browser session refresh may follow a role change: revalidate.
  useEffect(
    () =>
      onSessionRefreshed(() => {
        void invalidateCurrentPermissions(queryClient);
      }),
    [queryClient],
  );

  // Once revoked, stay revoked: logout clears the query cache before it
  // redirects, which must not bring the privileged chrome back meanwhile.
  const [revoked, setRevoked] = useState(false);
  if (access.status === "revoked" && !revoked) {
    setRevoked(true);
  }
  if (revoked || access.status === "revoked") {
    return <AdminAccessRevoked />;
  }
  if (terminating) {
    return <AdminSessionEnding />;
  }

  const snapshot =
    access.status === "ready" || access.status === "stale"
      ? access.snapshot
      : undefined;
  const navigationGroups = withIcons(adminAccessNavigation(access));

  const trail = adminBreadcrumbs(pathname);
  const parentTrail = trail
    .slice(0, -1)
    .map((item) => item.label)
    .join(" / ");
  const brand = (
    <DashboardBrand badge={PORTAL_BADGE} href="/" name={branding.productName} />
  );
  const navigation = (
    <>
      <DashboardSidebarNav
        activeHref={pathname}
        ariaLabel={NAVIGATION_LABEL}
        groups={navigationGroups}
      />
      {access.status === "loading" ? (
        <Spinner
          className="text-fg-muted mx-auto"
          label="Loading your navigation"
          size="sm"
        />
      ) : null}
    </>
  );
  const account = (
    <AccountSummary
      className="px-2 py-1"
      detail={ADMIN_ACCOUNT_DETAIL}
      name={
        snapshot ? describeAdminRoles(snapshot.roles) : ADMIN_ACCOUNT_FALLBACK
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
      <AdminAccessNotice
        access={access}
        isRetrying={permissions.isFetching}
        onRetry={() => void permissions.refetch()}
      />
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

/**
 * A subtle, non-blocking note when the caller's permissions could not be
 * read, with a retry. The page and the backend's own authorization are
 * unaffected; only the navigation may be out of date or unfiltered.
 */
function AdminAccessNotice({
  access,
  isRetrying,
  onRetry,
}: Readonly<{
  access: AdminAccessState;
  isRetrying: boolean;
  onRetry: () => void;
}>) {
  if (access.status !== "stale" && access.status !== "unavailable") {
    return null;
  }
  const message =
    access.status === "stale"
      ? "Your access couldn't be rechecked, so the menu shows what it last confirmed."
      : "Your access couldn't be checked, so the menu may list pages you can't open.";
  return (
    <Alert
      action={
        <Button
          loading={isRetrying}
          onClick={onRetry}
          size="sm"
          variant="secondary"
        >
          Retry
        </Button>
      }
      className="mb-4"
      data-admin-access-notice={access.status}
      title="Navigation may be out of date"
      variant="warning"
    >
      {`${message}${supportReference(access.error)}`}
    </Alert>
  );
}

/**
 * The backend reported the account is no longer eligible for the Admin
 * Portal. Nothing privileged is rendered; the session is ended once through
 * the shared termination workflow (BFF logout clears the session cookies,
 * the query cache is cleared) and sign-in explains why. A failed permissions read never gets
 * here, and the sign-in page is outside the shell, so there is no loop.
 */
function AdminAccessRevoked() {
  const queryClient = useApiQueryClient();
  const terminating = useRef(false);

  useEffect(() => {
    if (terminating.current) return;
    terminating.current = true;
    void terminatePortalSession({
      cancelPrivateRequests: () => queryClient.cancelQueries(),
      clearPrivateData: () => queryClient.clear(),
      reason: "admin_access_revoked",
    });
  }, [queryClient]);

  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center"
      data-admin-access-revoked=""
    >
      <Spinner decorative size="lg" />
      <h1 className="text-heading-sm font-semibold">Admin access removed</h1>
      <p className="text-fg-muted max-w-md" role="status">
        Your account no longer has administrative access. Signing you out…
      </p>
    </main>
  );
}

/** Any other termination (sign-out, ended session): nothing privileged. */
function AdminSessionEnding() {
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center"
      data-admin-session-ending=""
    >
      <Spinner decorative size="lg" />
      <p className="text-fg-muted" role="status">
        Signing you out…
      </p>
    </main>
  );
}
