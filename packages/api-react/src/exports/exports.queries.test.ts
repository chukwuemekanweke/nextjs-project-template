import { ApiError } from "@template/api-client";
import type { ExportsClient } from "@template/api-client/exports";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { exportQueryOptions } from "./exports.queries";

const exportId = "019abc00-0000-7000-8000-000000000099";

describe("export status polling", () => {
  it.each(["Pending", "Processing"])(
    "polls every five seconds at %s",
    async (status) => {
      const api = {
        get: vi.fn().mockResolvedValue({ status }),
      } as unknown as ExportsClient;
      const options = exportQueryOptions(api, exportId);
      const client = new QueryClient();
      const observer = new QueryObserver(client, options);
      await observer.refetch();
      const interval = options.refetchInterval;
      if (typeof interval !== "function")
        throw new Error("Expected a status-based polling interval");
      expect(interval(observer.getCurrentQuery())).toBe(5000);
    },
  );

  it.each(["Completed", "Failed", "Expired"])("stops at %s", async (status) => {
    const api = {
      get: vi.fn().mockResolvedValue({ status }),
    } as unknown as ExportsClient;
    const options = exportQueryOptions(api, exportId);
    const client = new QueryClient();
    const observer = new QueryObserver(client, options);
    await observer.refetch();
    const interval = options.refetchInterval;
    if (typeof interval !== "function")
      throw new Error("Expected a status-based polling interval");
    expect(interval(observer.getCurrentQuery())).toBe(false);
  });

  it("stops after a forbidden refetch even with pending data retained", async () => {
    const api = {
      get: vi
        .fn()
        .mockResolvedValueOnce({ status: "Pending" })
        .mockRejectedValueOnce(
          new ApiError({
            kind: "forbidden",
            safeMessage: "Forbidden",
            status: 403,
          }),
        ),
    } as unknown as ExportsClient;
    const options = exportQueryOptions(api, exportId);
    const client = new QueryClient();
    const observer = new QueryObserver(client, options);
    await observer.refetch();
    const query = observer.getCurrentQuery();
    const interval = options.refetchInterval;
    if (typeof interval !== "function")
      throw new Error("Expected a status-based polling interval");
    expect(interval(query)).toBe(5000);
    await observer.refetch();
    expect(query.state.data?.status).toBe("Pending");
    expect(interval(query)).toBe(false);
  });

  it("resumes polling after a successful recovery that remains processing", async () => {
    const api = {
      get: vi
        .fn()
        .mockRejectedValueOnce(new TypeError("Network failure"))
        .mockResolvedValueOnce({ status: "Processing" }),
    } as unknown as ExportsClient;
    const options = exportQueryOptions(api, exportId);
    const client = new QueryClient();
    const observer = new QueryObserver(client, options);
    const interval = options.refetchInterval;
    if (typeof interval !== "function")
      throw new Error("Expected a status-based polling interval");
    await observer.refetch();
    expect(interval(observer.getCurrentQuery())).toBe(false);
    await observer.refetch();
    expect(interval(observer.getCurrentQuery())).toBe(5000);
  });
});
