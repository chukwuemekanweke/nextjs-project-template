import { ApiError } from "@template/api-client";
import type {
  AdminAuditLogPage,
  AdminAuditLogsClient,
} from "@template/api-client/admin-audit-logs";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { shouldRetryQuery } from "../query-client/create-query-client";
import { adminAuditLogKeys } from "./admin-audit-logs.keys";
import { adminAuditLogsQueryOptions } from "./admin-audit-logs.queries";

const emptyPage = (nextCursor: string | null = null): AdminAuditLogPage => ({
  items: [],
  nextCursor,
});

function client(list = vi.fn().mockResolvedValue(emptyPage())) {
  return {
    list,
    requestExport: vi.fn().mockResolvedValue({
      exportId: "01900000-0000-7000-8000-000000000001",
      status: "Pending",
    }),
  } satisfies AdminAuditLogsClient;
}

const queryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: shouldRetryQuery, retryDelay: 0 } },
  });

describe("admin audit log queries", () => {
  it("keys every filter and cursor separately", () => {
    const base = { limit: 20 };
    expect(adminAuditLogKeys.list(base)).not.toEqual(
      adminAuditLogKeys.list({ ...base, cursor: "opaque-2" }),
    );
    expect(adminAuditLogKeys.list(base)).not.toEqual(
      adminAuditLogKeys.list({ ...base, action: "users.locked" }),
    );
    expect(adminAuditLogKeys.list({ ...base, tenantId: "a" })).not.toEqual(
      adminAuditLogKeys.list({ ...base, tenantId: "b" }),
    );
    expect(adminAuditLogKeys.list(base).slice(0, 2)).toEqual(
      adminAuditLogKeys.lists(),
    );
  });

  it("forwards the query and React Query's abort signal", async () => {
    const api = client();
    const query = { cursor: "opaque-3", limit: 20, search: "lock" };

    await queryClient().fetchQuery(adminAuditLogsQueryOptions(api, query));

    expect(api.list).toHaveBeenCalledWith(query, {
      signal: expect.any(AbortSignal),
    });
  });

  it("requests nothing while disabled", async () => {
    const api = client();
    const observer = new QueryObserver(
      queryClient(),
      adminAuditLogsQueryOptions(api, { limit: 20 }, { enabled: false }),
    );
    const unsubscribe = observer.subscribe(() => undefined);
    await Promise.resolve();
    unsubscribe();

    expect(api.list).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403])("does not retry HTTP %s", async (status) => {
    const api = client(
      vi.fn().mockRejectedValue(
        new ApiError({
          kind: status === 403 ? "forbidden" : "validation",
          safeMessage: "Denied",
          status,
        }),
      ),
    );

    await expect(
      queryClient().fetchQuery(adminAuditLogsQueryOptions(api, { limit: 20 })),
    ).rejects.toBeInstanceOf(ApiError);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it("retries a server error before failing", async () => {
    const api = client(
      vi
        .fn()
        .mockRejectedValue(
          new ApiError({ kind: "server", safeMessage: "Down", status: 503 }),
        ),
    );

    await expect(
      queryClient().fetchQuery(adminAuditLogsQueryOptions(api, { limit: 20 })),
    ).rejects.toBeInstanceOf(ApiError);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it("keeps the previous page as placeholder data while the next loads", async () => {
    let resolveNext: (page: AdminAuditLogPage) => void = () => undefined;
    const api = client(
      vi
        .fn()
        .mockResolvedValueOnce(emptyPage("opaque-2"))
        .mockImplementationOnce(
          () => new Promise((resolve) => (resolveNext = resolve)),
        ),
    );
    const qc = queryClient();
    const observer = new QueryObserver(
      qc,
      adminAuditLogsQueryOptions(api, { limit: 20 }),
    );
    const unsubscribe = observer.subscribe(() => undefined);
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data).toBeDefined(),
    );

    observer.setOptions(
      adminAuditLogsQueryOptions(api, { cursor: "opaque-2", limit: 20 }),
    );
    const pending = observer.getCurrentResult();
    expect(pending.isPlaceholderData).toBe(true);
    expect(pending.data?.nextCursor).toBe("opaque-2");

    resolveNext(emptyPage(null));
    await vi.waitFor(() =>
      expect(observer.getCurrentResult().data?.nextCursor).toBeNull(),
    );
    unsubscribe();
  });
});
