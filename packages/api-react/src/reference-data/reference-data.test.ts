import { ApiError } from "@template/api-client";
import type { ReferenceDataClient } from "@template/api-client/reference-data";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { referenceDataKeys } from "./reference-data.keys";
import { languagesQueryOptions } from "./reference-data.queries";

const languageClient = (getLanguages: ReferenceDataClient["getLanguages"]) =>
  ({ getLanguages }) as ReferenceDataClient;

describe("reference data queries", () => {
  it("uses the stable language key and catalogue freshness", () => {
    const options = languagesQueryOptions(languageClient(vi.fn()));

    expect(referenceDataKeys.languages()).toEqual([
      "reference-data",
      "languages",
    ]);
    expect(options).toMatchObject({
      queryKey: referenceDataKeys.languages(),
      staleTime: 24 * 60 * 60 * 1_000,
    });
  });

  it("loads languages and forwards TanStack Query cancellation", async () => {
    const languages = [{ code: "fr", name: "French", nativeName: "Français" }];
    const getLanguages = vi.fn().mockResolvedValue(languages);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    await expect(
      queryClient.fetchQuery(
        languagesQueryOptions(languageClient(getLanguages)),
      ),
    ).resolves.toEqual(languages);
    expect(getLanguages).toHaveBeenCalledWith({
      signal: expect.any(AbortSignal),
    });
  });

  it("preserves a failed language read as an error", async () => {
    const error = new ApiError({
      kind: "server",
      safeMessage: "Unavailable",
      status: 503,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    await expect(
      queryClient.fetchQuery(
        languagesQueryOptions(languageClient(vi.fn().mockRejectedValue(error))),
      ),
    ).rejects.toBe(error);
  });
});
