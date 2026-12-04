import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { SecurityLive } from "./security-live";

/*
 * Administrator authenticator enrollment (CAF-FE-019) through the real
 * browser API client: only same-origin `fetch` is stubbed, so the test sees
 * the BFF paths and bodies the page sends.
 */

type Reply = Readonly<{ status: number; body?: unknown }>;
const BASE = "/api/v1/authentication/security/two-factor";

function stubFetch(replies: Record<string, Reply[]>) {
  const calls: { body?: unknown; method: string; path: string }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const text = await request.text();
    const path = new URL(request.url).pathname;
    calls.push({
      body: text ? (JSON.parse(text) as unknown) : undefined,
      method: request.method,
      path,
    });
    const reply = replies[`${request.method} ${path}`]?.shift() ?? {
      status: 500,
    };
    return new Response(
      reply.body === undefined ? null : JSON.stringify(reply.body),
      {
        headers: {
          "content-type":
            reply.status >= 400
              ? "application/problem+json"
              : "application/json",
        },
        status: reply.status,
      },
    );
  });
  return { calls, fetch };
}

function renderScreen(fetch: typeof globalThis.fetch) {
  const apiClient = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  return render(
    <ApiProvider apiClient={apiClient} queryClient={createApiQueryClient()}>
      <SecurityLive />
    </ApiProvider>,
  );
}

async function typeCode(code: string) {
  const first = page.getByLabelText("Character 1 of 6");
  await userEvent.click(first);
  await userEvent.keyboard(code);
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("admin account security", () => {
  it("enrolls an authenticator, shows recovery codes once and refreshes the status", async () => {
    const { calls, fetch } = stubFetch({
      [`GET ${BASE}`]: [
        { body: { enabled: false, recoveryCodesRemaining: 0 }, status: 200 },
        { body: { enabled: true, recoveryCodesRemaining: 10 }, status: 200 },
      ],
      [`POST ${BASE}/setup`]: [
        {
          body: {
            authenticatorUri: "otpauth://totp/Template:admin?secret=JBSWY3DP",
            sharedKey: "JBSWY3DPEHPK3PXP",
          },
          status: 200,
        },
      ],
      [`POST ${BASE}/verify`]: [
        {
          body: { code: "invalid_two_factor_code", status: 401, title: "x" },
          status: 401,
        },
        { body: { recoveryCodes: ["AAAA1BBBB2", "CCCC3DDDD4"] }, status: 200 },
      ],
    });
    await renderScreen(fetch);

    await expect.element(page.getByText("Not set up")).toBeVisible();
    await page.getByRole("button", { name: "Set up authenticator" }).click();
    await expect.element(page.getByText("Step 1 of 3")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .element(page.getByRole("img", { name: "Authenticator setup QR code" }))
      .toBeVisible();
    await expect.element(page.getByText("JBSW Y3DP EHPK 3PXP")).toBeVisible();

    // A rejected code keeps the dialog on the scan step with safe copy.
    await typeCode("000000");
    await expect
      .element(page.getByText(/That code wasn't accepted/))
      .toBeVisible();

    await typeCode("012345");
    await expect
      .element(page.getByRole("list", { name: "Recovery codes" }))
      .toBeVisible();
    expect(calls.filter((call) => call.path === `${BASE}/verify`)).toEqual([
      { body: { code: "000000" }, method: "POST", path: `${BASE}/verify` },
      { body: { code: "012345" }, method: "POST", path: `${BASE}/verify` },
    ]);

    const finish = page.getByRole("button", { name: "Finish" });
    await expect.element(finish).toBeDisabled();
    await page.getByLabelText("I have saved my recovery codes").click();
    await finish.click();

    await expect
      .element(page.getByText(/Your authenticator is set up/))
      .toBeVisible();
    await expect.element(page.getByText("Enabled")).toBeVisible();
    await expect
      .element(page.getByText(/10 unused recovery codes/))
      .toBeVisible();
    // The setup key and recovery codes are gone from the page.
    expect(document.body.textContent).not.toContain("JBSWY3DPEHPK3PXP");
    expect(document.body.textContent).not.toContain("AAAA1BBBB2");
  });

  it("shows an enrolled administrator's status without a setup action", async () => {
    const { fetch } = stubFetch({
      [`GET ${BASE}`]: [
        { body: { enabled: true, recoveryCodesRemaining: 1 }, status: 200 },
      ],
    });
    await renderScreen(fetch);

    await expect.element(page.getByText("Enabled")).toBeVisible();
    await expect
      .element(page.getByText(/1 unused recovery code /))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Set up authenticator" }))
      .not.toBeInTheDocument();
  });

  it("drops the setup key when the administrator cancels", async () => {
    const { fetch } = stubFetch({
      [`GET ${BASE}`]: [
        { body: { enabled: false, recoveryCodesRemaining: 0 }, status: 200 },
      ],
      [`POST ${BASE}/setup`]: [
        {
          body: {
            authenticatorUri: "otpauth://totp/Template:admin?secret=ZZZZ",
            sharedKey: "ZZZZYYYYXXXXWWWW",
          },
          status: 200,
        },
      ],
    });
    await renderScreen(fetch);

    await page.getByRole("button", { name: "Set up authenticator" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect.element(page.getByText("ZZZZ YYYY XXXX WWWW")).toBeVisible();
    await page.getByRole("button", { name: "Back" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("ZZZZYYYYXXXXWWWW");
  });
});
