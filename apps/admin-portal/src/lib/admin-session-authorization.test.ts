import type { ApiTransport } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { rejectUnauthorizedAdminSession } from "./admin-session-authorization";

function token(payload: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

function session(accessToken: string) {
  return {
    accessToken,
    expiresAtUtc: "2099-09-25T11:00:00Z",
    refreshToken: "refresh-secret",
    refreshTokenExpiresAtUtc: "2099-10-25T11:00:00Z",
    tokenType: "Bearer",
  };
}

function transport(request = vi.fn().mockResolvedValue(undefined)) {
  return { client: { request } as unknown as ApiTransport, request };
}

describe("rejectUnauthorizedAdminSession", () => {
  it.each([
    "Administrator",
    "ComplianceOfficer",
    "FinanceOfficer",
    "SupportAgent",
  ])("lets a %s session be stored without a logout call", async (role) => {
    const { client, request } = transport();
    await expect(
      rejectUnauthorizedAdminSession(client, session(token({ role }))),
    ).resolves.toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });

  it("rejects a customer session: 403, cookies cleared, backend session ended", async () => {
    const accessToken = token({ role: "Customer" });
    const { client, request } = transport();
    const response = await rejectUnauthorizedAdminSession(
      client,
      session(accessToken),
    );

    expect(response?.status).toBe(403);
    expect(await response?.json()).toMatchObject({ code: "forbidden" });
    const cookies = response?.headers.getSetCookie().join("\n") ?? "";
    expect(cookies).toContain("__Host-admin-session=;");
    expect(cookies).toContain("__Host-admin-refresh-session=;");
    expect(cookies).not.toContain(accessToken);
    expect(cookies).not.toContain("refresh-secret");
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { authorization: `Bearer ${accessToken}` },
        method: "POST",
        path: "/api/v1/authentication/sessions/logout",
      }),
    );
  });

  it("still rejects when the best-effort logout fails", async () => {
    const { client } = transport(
      vi.fn().mockRejectedValue(new Error("offline")),
    );
    const response = await rejectUnauthorizedAdminSession(
      client,
      session(token({ email: "nobody@example.com" })),
    );
    expect(response?.status).toBe(403);
  });
});
