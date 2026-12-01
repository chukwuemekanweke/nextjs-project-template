import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import {
  assignAdminUserRole,
  getAdminUser,
  listAdminUsers,
  revokeAdminUserSession,
  verifyAdminStepUp,
} from "./operations";

const base = "http://api.test/api/v1";
const userId = "11111111-1111-1111-1111-111111111111";
const server = setupServer();
const client = () => createApiClient({ baseUrl: "http://api.test" });

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("admin user operations", () => {
  it("serializes only supported list filters and pagination", async () => {
    server.use(
      http.get(`${base}/admin/users`, ({ request }) => {
        expect(new URL(request.url).searchParams.toString()).toBe(
          "IsLocked=true&Page=2&PageSize=25&Role=Administrator&Search=ada&TenantId=tenant-1",
        );
        return HttpResponse.json({
          items: [],
          page: 2,
          pageSize: 25,
          totalCount: 0,
          totalPages: 0,
        });
      }),
    );

    await listAdminUsers(client(), {
      isLocked: true,
      page: 2,
      pageSize: 25,
      role: "Administrator",
      search: "ada",
      tenantId: "tenant-1",
    });
  });

  it("gets detail with the backend user identifier", async () => {
    server.use(
      http.get(`${base}/admin/users/:userId`, ({ params }) => {
        expect(params.userId).toBe(userId);
        return HttpResponse.json({ userId });
      }),
    );
    await expect(getAdminUser(client(), { userId })).resolves.toMatchObject({
      userId,
    });
  });

  it("encodes role names and forwards the step-up authorization header", async () => {
    server.use(
      http.put(
        `${base}/admin/users/:userId/roles/:roleName`,
        async ({ params, request }) => {
          expect(params.roleName).toBe("Support Manager");
          expect(request.headers.get("X-Step-Up-Authorization")).toBe("proof");
          expect(await request.json()).toEqual({ reason: "Approved request" });
          return HttpResponse.json({
            action: "assign-role",
            changed: true,
            userId,
          });
        },
      ),
    );
    await assignAdminUserRole(
      client(),
      { roleName: "Support Manager", userId },
      { reason: "Approved request" },
      { headers: { "X-Step-Up-Authorization": "proof" } },
    );
  });

  it("uses DELETE with a JSON reason for individual session revocation", async () => {
    server.use(
      http.delete(
        `${base}/admin/users/:userId/sessions/:sessionId`,
        async ({ request }) => {
          expect(await request.json()).toEqual({
            reason: "Compromised device",
          });
          return HttpResponse.json({
            action: "revoke-session",
            changed: true,
            userId,
          });
        },
      ),
    );
    await revokeAdminUserSession(
      client(),
      { sessionId: "22222222-2222-2222-2222-222222222222", userId },
      { reason: "Compromised device" },
    );
  });

  it("binds step-up verification to the exact intended request", async () => {
    const intendedRequest = {
      body: { reason: "Security review" },
      method: "POST",
      path: `/api/v1/admin/users/${userId}/lock`,
      query: null,
    };
    server.use(
      http.post(
        `${base}/authentication/security/step-up/verifications`,
        async ({ request }) => {
          expect(await request.json()).toEqual({
            code: "123456",
            intendedRequest,
            operation: "admin.users.lock",
            verificationMethod: "authenticator",
          });
          return HttpResponse.json({
            authorizationToken: "proof",
            expiresAtUtc: "2026-12-01T10:00:00Z",
          });
        },
      ),
    );
    await expect(
      verifyAdminStepUp(client(), {
        code: "123456",
        intendedRequest,
        operation: "admin.users.lock",
        verificationMethod: "authenticator",
      }),
    ).resolves.toMatchObject({ authorizationToken: "proof" });
  });
});
