"use client";

import { isApiError } from "@template/api-client";
import { useAdminSubscriptionPlans } from "@template/api-react/admin-subscription-plans";
import { useAllocateAdminSubscription } from "@template/api-react/admin-subscriptions";
import { useAdminTenants } from "@template/api-react/admin-tenants";
import { useAdminUsers } from "@template/api-react/admin-users";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AllocateScreen, type AllocationLookup } from "./allocate-screen";
import { toAllocationPlans, toAllocationUsers } from "./allocation-mappers";
import {
  ALLOCATION_LOOKUP_PAGE_SIZE,
  nextAllocationAttempt,
  type AllocationAttempt,
  type AllocationIntent,
  type AllocationPlan,
  type AllocationTenant,
  type AllocationUser,
} from "./allocation-model";

/*
 * Live allocation (CAF-FE-016). Tenants come from the admin tenant
 * directory (subscriptions.allocate), users from the admin user directory
 * filtered by the chosen tenant (users.read), and plans from the admin
 * plans read (subscriptions.read), active only. Each read fails on its own:
 * a 403 on users still allows tenant allocations; a 403 on the tenant
 * directory means the role cannot allocate at all. No sample data is ever
 * substituted.
 *
 * Each confirmed request keeps one idempotency key until it changes, so an
 * explicit retry (after a network or verification failure) replays instead
 * of allocating twice. Success navigates to the backend's subscription.
 */

const SEARCH_DELAY_MS = 300;

function useDebounced<T>(value: T): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebounced(value),
      SEARCH_DELAY_MS,
    );
    return () => window.clearTimeout(timeout);
  }, [value]);
  return debounced;
}

function failedLookup<T>(
  error: unknown,
  message: string,
  onRetry: () => void,
): AllocationLookup<T> {
  return isApiError(error) && error.kind === "forbidden"
    ? { state: "forbidden" }
    : { message, onRetry, state: "error" };
}

export function AllocateLive() {
  const router = useRouter();
  const [tenantQuery, setTenantQuery] = useState("");
  const [userSearch, setUserSearch] = useState<
    Readonly<{ tenantId: string | null; query: string }>
  >({ query: "", tenantId: null });
  const tenantSearch = useDebounced(tenantQuery);
  const debouncedUserSearch = useDebounced(userSearch);
  const attempt = useRef<AllocationAttempt | null>(null);

  const tenantsQuery = useAdminTenants({
    limit: ALLOCATION_LOOKUP_PAGE_SIZE,
    search: tenantSearch,
  });
  const usersQuery = useAdminUsers(
    {
      page: 1,
      pageSize: ALLOCATION_LOOKUP_PAGE_SIZE,
      search: debouncedUserSearch.query || undefined,
      tenantId: debouncedUserSearch.tenantId ?? undefined,
    },
    { enabled: Boolean(debouncedUserSearch.tenantId) },
  );
  const plansQuery = useAdminSubscriptionPlans({ isActive: true });
  const allocate = useAllocateAdminSubscription();

  function tenantLookup(): AllocationLookup<AllocationTenant> {
    if (tenantsQuery.isPending) return { state: "loading" };
    if (!tenantsQuery.data) {
      return failedLookup(
        tenantsQuery.error,
        "Tenants could not be loaded.",
        () => void tenantsQuery.refetch(),
      );
    }
    const byId = new Map(
      tenantsQuery.data.pages
        .flatMap((page) => page.items)
        .map((tenant) => [tenant.id, tenant] as const),
    );
    return {
      items: [...byId.values()],
      loadingMore: tenantsQuery.isFetchingNextPage,
      onLoadMore: tenantsQuery.hasNextPage
        ? () => void tenantsQuery.fetchNextPage()
        : undefined,
      state: "ready",
    };
  }

  function userLookup(): AllocationLookup<AllocationUser> | undefined {
    const tenantId = userSearch.tenantId;
    if (!tenantId) return undefined;
    // Results for an earlier tenant (or before the debounce settles on a
    // new one) are never offered for the current tenant.
    if (debouncedUserSearch.tenantId !== tenantId || usersQuery.isPending) {
      return { state: "loading" };
    }
    if (!usersQuery.data) {
      return failedLookup(
        usersQuery.error,
        "Users could not be loaded.",
        () => void usersQuery.refetch(),
      );
    }
    return {
      items: toAllocationUsers(usersQuery.data.items, tenantId),
      state: "ready",
      truncated: usersQuery.data.totalCount > usersQuery.data.items.length,
    };
  }

  function planLookup(): AllocationLookup<AllocationPlan> {
    if (plansQuery.isPending) return { state: "loading" };
    if (!plansQuery.data) {
      return failedLookup(
        plansQuery.error,
        "Plans could not be loaded.",
        () => void plansQuery.refetch(),
      );
    }
    return { items: toAllocationPlans(plansQuery.data), state: "ready" };
  }

  async function submit(intent: AllocationIntent, stepUpCode: string) {
    const current = nextAllocationAttempt(attempt.current, intent.request, () =>
      crypto.randomUUID(),
    );
    attempt.current = current;
    const result = await allocate.mutateAsync({
      request: { ...intent.request, idempotencyKey: current.idempotencyKey },
      stepUpCode,
    });
    attempt.current = null;
    const outcome = result.replayed ? "replayed" : "created";
    router.push(
      `/subscriptions/${encodeURIComponent(result.allocation.subscriptionId)}?allocation=${outcome}`,
    );
  }

  return (
    <AllocateScreen
      backHref="/subscriptions"
      onAllocate={submit}
      onReloadChoices={() => void plansQuery.refetch()}
      onTenantSearch={setTenantQuery}
      onUserSearch={(tenantId, query) => setUserSearch({ query, tenantId })}
      plans={planLookup()}
      tenants={tenantLookup()}
      users={userLookup()}
    />
  );
}
