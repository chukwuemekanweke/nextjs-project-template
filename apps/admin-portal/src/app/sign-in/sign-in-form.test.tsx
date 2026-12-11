import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));

import { signInNotice } from "@/lib/sign-in-feedback";
import { SignInForm } from "./sign-in-form";

describe("admin SignInForm", () => {
  const render = (props: Parameters<typeof SignInForm>[0]) =>
    renderToStaticMarkup(
      <ApiProvider
        apiClient={createBrowserApiClient({ baseUrl: "http://portal.test" })}
        queryClient={createApiQueryClient()}
      >
        <SignInForm {...props} />
      </ApiProvider>,
    );
  const markup = render({ destination: "/" });

  it("renders the administrator sign-in with the portal chip", () => {
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain("Administrator sign in");
    expect(markup).toContain("Admin portal");
    expect(markup).toContain("Work email");
    expect(markup).toContain('autoComplete="current-password"');
    expect(markup).toContain(">Continue<");
  });

  it("starts with the password step and offers no passkey sign-in", () => {
    expect(markup).not.toMatch(/passkey/i);
    expect(markup).not.toMatch(/authenticator/i);
  });

  it("shows the notice for a session the portal ended", () => {
    const revoked = render({
      destination: "/",
      notice: signInNotice("admin_access_revoked"),
    });

    expect(revoked).toContain("Admin access removed");
    expect(revoked).toContain("no longer has administrative access");
    expect(markup).not.toContain("Admin access removed");
  });
});
