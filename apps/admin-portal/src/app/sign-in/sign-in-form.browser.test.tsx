import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render as renderInBrowser } from "vitest-browser-react";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("@/lib/admin-sign-in-navigation", () => ({
  replaceAfterAdminSignIn: navigation.replace,
}));

import { isPortalSessionTerminating, logoutPortalSession } from "@/lib/logout";
import { signInNotice } from "@/lib/sign-in-feedback";
import { SignInForm } from "./sign-in-form";

const apiClient = createBrowserApiClient({ baseUrl: "http://portal.test" });

function render(ui: ReactNode, queryClient = createApiQueryClient()) {
  return renderInBrowser(
    <ApiProvider apiClient={apiClient} queryClient={queryClient}>
      {ui}
    </ApiProvider>,
  );
}

/*
 * Two-step administrator sign-in: an MFA-enrolled account is asked for its
 * authenticator code instead of failing, and only a verified second factor
 * enters the portal. Network calls are stubbed; no challenge reaches the page.
 */

type Reply = Readonly<{ status: number; body?: unknown }>;

function stubFetch(replies: Record<string, Reply[]>) {
  const calls: { body?: string; method: string; url: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ body: init?.body as string | undefined, method, url });
      const reply = replies[`${method} ${url}`]?.shift() ?? { status: 204 };
      return Promise.resolve(
        new Response(
          reply.body === undefined ? null : JSON.stringify(reply.body),
          { status: reply.status },
        ),
      );
    }),
  );
  return calls;
}

const CHALLENGE = {
  body: { expiresAtUtc: "2099-01-01T00:00:00Z", status: "two_factor_required" },
  status: 200,
};

async function signInWithPassword() {
  await page.getByRole("textbox", { name: /Work email/ }).fill("a@example.com");
  await page.getByLabelText(/^Password/).fill("secret");
  await page.getByRole("button", { name: "Continue" }).click();
}

async function typeCode(code: string) {
  await expect
    .element(page.getByRole("heading", { name: "Two-factor verification" }))
    .toBeVisible();
  const first = document.getElementById(
    document.querySelector<HTMLLabelElement>("label[for$='-0']")?.htmlFor ?? "",
  );
  if (!first) throw new Error("Code input not found");
  await userEvent.click(first);
  await userEvent.keyboard(code);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("admin two-step sign-in", () => {
  it("asks for the authenticator code, then enters the portal once verified", async () => {
    const calls = stubFetch({
      "POST /api/auth/session": [CHALLENGE],
      "POST /api/auth/session/two-factor": [
        { body: { status: "authenticated" }, status: 200 },
      ],
    });
    render(<SignInForm destination="/plans" />);
    await signInWithPassword();

    await expect
      .element(page.getByRole("heading", { name: "Two-factor verification" }))
      .toBeVisible();
    expect(navigation.replace).not.toHaveBeenCalled();

    await typeCode("123456");
    await page.getByRole("button", { name: "Verify and sign in" }).click();
    await vi.waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/plans"),
    );

    const verify = calls.filter(
      (call) => call.url === "/api/auth/session/two-factor",
    );
    expect(verify).toHaveLength(1);
    expect(JSON.parse(verify[0]!.body!)).toEqual({
      code: "123456",
      verificationMethod: "authenticator",
    });
  });

  it("keeps the admin on the code step after a wrong code", async () => {
    stubFetch({
      "POST /api/auth/session": [CHALLENGE],
      "POST /api/auth/session/two-factor": [
        { body: { code: "invalid_two_factor_code" }, status: 400 },
      ],
    });
    render(<SignInForm destination="/" />);
    await signInWithPassword();
    await typeCode("000000");
    await page.getByRole("button", { name: "Verify and sign in" }).click();

    await expect.element(page.getByText("Incorrect code")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Verify and sign in" }))
      .toBeVisible();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("sends the admin back to the password step when the challenge ends", async () => {
    const calls = stubFetch({
      "POST /api/auth/session": [CHALLENGE],
      "POST /api/auth/session/two-factor": [
        { body: { code: "two_factor_challenge_expired" }, status: 400 },
      ],
    });
    render(<SignInForm destination="/" />);
    await signInWithPassword();
    await typeCode("123456");
    await page.getByRole("button", { name: "Verify and sign in" }).click();

    await expect.element(page.getByText("Verification expired")).toBeVisible();
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await expect
      .element(page.getByRole("heading", { name: "Administrator sign in" }))
      .toBeVisible();
    expect(
      calls.some(
        (call) =>
          call.method === "DELETE" &&
          call.url === "/api/auth/session/two-factor",
      ),
    ).toBe(true);
  });

  it("signs a non-MFA admin straight in", async () => {
    stubFetch({
      "POST /api/auth/session": [
        { body: { status: "authenticated" }, status: 200 },
      ],
    });
    render(<SignInForm destination="/" />);
    await signInWithPassword();
    await vi.waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/"),
    );
  });

  it("drops the previous session's cached data before entering the portal", async () => {
    stubFetch({
      "POST /api/auth/session": [
        { body: { status: "authenticated" }, status: 200 },
      ],
    });
    const queryClient = createApiQueryClient();
    queryClient.setQueryData(["authentication", "current-permissions"], {
      isAdminPortalEligible: true,
      permissions: ["audit.read"],
      roles: ["Administrator"],
    });
    render(<SignInForm destination="/" />, queryClient);
    await signInWithPassword();

    await vi.waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/"),
    );
    expect(
      queryClient.getQueryData(["authentication", "current-permissions"]),
    ).toBeUndefined();
  });

  it("starts the new session free of the previous session's termination", async () => {
    // A page kept in memory after its session ended (no reload).
    await logoutPortalSession({
      fetch: async () => new Response(null, { status: 204 }),
      redirect: vi.fn(),
    });
    expect(isPortalSessionTerminating()).toBe(true);
    stubFetch({
      "POST /api/auth/session": [
        { body: { status: "authenticated" }, status: 200 },
      ],
    });
    render(<SignInForm destination="/" />);
    await signInWithPassword();

    await vi.waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith("/"),
    );
    expect(isPortalSessionTerminating()).toBe(false);
  });

  it("explains a revoked admin access until the next attempt", async () => {
    stubFetch({ "POST /api/auth/session": [{ status: 403 }] });
    render(
      <SignInForm
        destination="/"
        notice={signInNotice("admin_access_revoked")}
      />,
    );

    await expect.element(page.getByText("Admin access removed")).toBeVisible();
    await signInWithPassword();
    await expect.element(page.getByText("Access denied")).toBeVisible();
    await expect
      .element(page.getByText("Admin access removed"))
      .not.toBeInTheDocument();
  });
});
