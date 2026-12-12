"use client";

import { isApiError } from "@template/api-client";
import {
  useAdminUser,
  useAdminUserRoles,
  useAdminUsers,
} from "@template/api-react/admin-users";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { useCursorNavigation } from "@template/ui-core";
import { browserApi } from "@/lib/api";
import {
  mapAdminUserDetail,
  mapAdminUserListItem,
} from "./admin-users-mappers";
import { AdminUserDetailScreen } from "./user-detail";
import { AdminUsersScreen } from "./users-list";
import {
  DEFAULT_ADMIN_USER_FILTERS,
  type AdminUserActionRequest,
  type AdminUserFilters,
} from "./users-model";
import {
  readErrorMessage,
  forbiddenRequestDetails,
} from "@/components/admin-patterns";

function filtersFromSearch(search: URLSearchParams): AdminUserFilters {
  const status = search.get("status");
  return {
    ...DEFAULT_ADMIN_USER_FILTERS,
    query: search.get("q") ?? "",
    status: status === "active" || status === "locked" ? status : "any",
  };
}

function queryErrorState(error: unknown) {
  if (isApiError(error) && error.kind === "forbidden") {
    return {
      permission: "users.read",
      requestDetails: forbiddenRequestDetails(error),
      state: "forbidden" as const,
    };
  }
  return {
    message: readErrorMessage(error, "Users could not be loaded."),
    state: "error" as const,
  };
}

export function AdminUsersLive() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = filtersFromSearch(searchParams);
  const cursor = searchParams.get("cursor") || undefined;
  const query = useAdminUsers({
    cursor,
    isLocked:
      filters.status === "any" ? undefined : filters.status === "locked",
    limit: 25,
    search: filters.query.trim() || undefined,
  });
  const model = query.isPending
    ? ({ state: "loading" } as const)
    : query.isError
      ? queryErrorState(query.error)
      : {
          hasNextPage: query.data.nextCursor !== null,
          hasPreviousPage: Boolean(cursor),
          pagination: "cursor" as const,
          rows: query.data.items.map(mapAdminUserListItem),
          state: "ready" as const,
        };

  const navigate = useCallback(
    function navigate(nextFilters: AdminUserFilters, nextCursor?: string) {
      const params = new URLSearchParams();
      if (nextFilters.query.trim()) params.set("q", nextFilters.query.trim());
      if (nextFilters.status !== "any")
        params.set("status", nextFilters.status);
      if (nextCursor) params.set("cursor", nextCursor);
      router.push(`${pathname}${params.size ? `?${params}` : ""}`, {
        scroll: false,
      });
    },
    [pathname, router],
  );
  const cursorNavigation = useCursorNavigation({
    cursor,
    onCursorChange: (nextCursor) => navigate(filters, nextCursor),
    resetKey: JSON.stringify(filters),
  });

  return (
    <AdminUsersScreen
      filters={filters}
      getUserHref={(userId) => `/users/${encodeURIComponent(userId)}`}
      model={model}
      onFiltersChange={(next) => navigate(next)}
      onFirstPage={cursor ? () => navigate(filters) : undefined}
      onNext={() => cursorNavigation.next(query.data?.nextCursor)}
      onPrevious={cursorNavigation.previous}
      onReload={() => void query.refetch()}
      supportsKyc={false}
      supportsSort={false}
    />
  );
}

function actionRequest(request: AdminUserActionRequest) {
  const { intent, stepUp } = request;
  if (!stepUp?.reason)
    throw new Error("A reason and authenticator code are required.");
  const user = encodeURIComponent(intent.userId);
  switch (intent.type) {
    case "lock":
    case "unlock":
      return {
        method: "POST",
        path: `/api/v1/admin/users/${user}/${intent.type}`,
      };
    case "signOutAll":
      return { method: "DELETE", path: `/api/v1/admin/users/${user}/sessions` };
    case "revokeSession":
      return {
        method: "DELETE",
        path: `/api/v1/admin/users/${user}/sessions/${encodeURIComponent(intent.sessionId)}`,
      };
    case "assignRole":
    case "removeRole":
      return {
        method: intent.type === "assignRole" ? "PUT" : "DELETE",
        path: `/api/v1/admin/users/${user}/roles/${encodeURIComponent(intent.roleId)}`,
      };
  }
}

export function AdminUserDetailLive({ userId }: Readonly<{ userId: string }>) {
  const detail = useAdminUser(userId);
  const roles = useAdminUserRoles(userId);
  const model = detail.isPending
    ? ({ state: "loading" } as const)
    : detail.isError
      ? isApiError(detail.error) && detail.error.kind === "not-found"
        ? ({ state: "notFound" } as const)
        : queryErrorState(detail.error)
      : {
          record: mapAdminUserDetail(
            detail.data,
            roles.data?.roles ?? detail.data.roles,
          ),
          state: "ready" as const,
        };

  async function onAction(request: AdminUserActionRequest) {
    const target = actionRequest(request);
    // Normalized `ApiError` failures keep the backend's step-up MFA code
    // for `describeAdminActionFailure`; nothing is retried automatically.
    await browserApi.request({
      body: {
        code: request.stepUp?.code,
        reason: request.stepUp?.reason,
      },
      method: target.method,
      path: target.path,
    });
    await Promise.all([detail.refetch(), roles.refetch()]);
  }

  return (
    <AdminUserDetailScreen
      listHref="/users"
      model={model}
      onAction={onAction}
      onReload={() => void detail.refetch()}
    />
  );
}
