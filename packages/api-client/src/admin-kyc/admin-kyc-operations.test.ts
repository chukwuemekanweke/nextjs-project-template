import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApiClient } from "../api-client";
import {
  getAdminKycDetail,
  getAdminKycSummary,
  listAdminKyc,
} from "./operations";
const server = setupServer();
const client = () => createApiClient({ baseUrl: "http://api.test" });
beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
describe("admin KYC operations", () => {
  it("serializes cursor filters without fabricating page numbers", async () => {
    server.use(
      http.get("http://api.test/api/v1/admin/kyc", ({ request }) => {
        expect(new URL(request.url).searchParams.toString()).toBe(
          "Cursor=opaque%2Bcursor&Limit=20&ProviderKey=kycaid&Search=ada&Status=Pending",
        );
        return HttpResponse.json({ items: [], nextCursor: null });
      }),
    );
    await listAdminKyc(client(), {
      cursor: "opaque+cursor",
      limit: 20,
      providerKey: "kycaid",
      search: "ada",
      status: "Pending",
    });
  });
  it("keeps summary and detail as independent reads", async () => {
    server.use(
      http.get("http://api.test/api/v1/admin/kyc/summary", () =>
        HttpResponse.json({ pendingCount: 1 }),
      ),
      http.get("http://api.test/api/v1/admin/kyc/:id", ({ params }) =>
        HttpResponse.json({ verification: { verificationId: params.id } }),
      ),
    );
    await expect(getAdminKycSummary(client())).resolves.toMatchObject({
      pendingCount: 1,
    });
    await expect(
      getAdminKycDetail(client(), {
        verificationId: "11111111-1111-1111-1111-111111111111",
      }),
    ).resolves.toMatchObject({
      verification: { verificationId: "11111111-1111-1111-1111-111111111111" },
    });
  });
});
