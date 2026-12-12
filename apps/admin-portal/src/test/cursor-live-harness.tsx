import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { useSyncExternalStore, type ReactNode } from "react";
import { vi } from "vitest";
import { render } from "vitest-browser-react";

/*
 * Browser-test support for live cursor-paginated admin lists. Only
 * same-origin `fetch` is stubbed, so tests see the exact BFF requests; the
 * URL is an in-memory history with push, replace, back and forward, so
 * browser navigation can be exercised without a Next.js router.
 */

export type Reply = Readonly<{ status: number; body?: unknown }>;

export function createUrlHistory() {
  let entries = [""];
  let index = 0;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  const searchOf = (href: string) =>
    href.includes("?") ? href.slice(href.indexOf("?") + 1) : "";
  return {
    back: () => {
      index = Math.max(0, index - 1);
      notify();
    },
    forward: () => {
      index = Math.min(entries.length - 1, index + 1);
      notify();
    },
    get: () => entries[index]!,
    /** Opens a URL directly, as a fresh tab would. */
    open: (search: string) => {
      entries = [search];
      index = 0;
    },
    push: (href: string) => {
      entries = [...entries.slice(0, index + 1), searchOf(href)];
      index = entries.length - 1;
      notify();
    },
    replace: (href: string) => {
      entries[index] = searchOf(href);
      notify();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type UrlHistory = ReturnType<typeof createUrlHistory>;

/** The history `navigationModule` uses unless a test passes its own. */
export const liveUrl = createUrlHistory();

/**
 * The `next/navigation` module, backed by an in-memory URL history:
 * `vi.mock("next/navigation", async () =>
 *   (await import("@/test/cursor-live-harness")).navigationModule("/users"))`.
 */
export function navigationModule(pathname: string, url: UrlHistory = liveUrl) {
  return {
    usePathname: () => pathname,
    useRouter: () => ({ push: url.push, replace: url.replace }),
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(url.subscribe, url.get, url.get),
      ),
  };
}

export const cursorPage = (
  items: unknown[],
  nextCursor: string | null = null,
): Reply => ({ body: { items, nextCursor }, status: 200 });

export function stubFetch(reply: (url: URL) => Reply) {
  const calls: URL[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = new URL(new Request(input, init).url);
    calls.push(requestUrl);
    const { body, status } = reply(requestUrl);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      headers: {
        "content-type":
          status >= 400 ? "application/problem+json" : "application/json",
      },
      status,
    });
  });
  return {
    calls,
    fetch,
    /** Requests to one BFF path, in order. */
    to: (pathname: string) => calls.filter((c) => c.pathname === pathname),
  };
}

export function renderWithApi(
  fetch: typeof globalThis.fetch,
  children: ReactNode,
) {
  const apiClient = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  const queryClient = createApiQueryClient();
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
  return render(
    <ApiProvider apiClient={apiClient} queryClient={queryClient}>
      {children}
    </ApiProvider>,
  );
}

export const queryOf = (call: URL | undefined) =>
  Object.fromEntries(call?.searchParams ?? []);
