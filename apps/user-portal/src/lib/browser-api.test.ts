import { TENANT_ID_HEADER } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import { createUserPortalBrowserApi } from "./browser-api";

const TENANT_ID = "1203d9d1-2a6b-48ef-9cc1-e561a23aff72";

describe("User Portal browser API", () => {
  it("sends the tenant header for every registration-flow request", async () => {
    const requests: Array<{ input: string; init: RequestInit }> = [];
    const fetchImplementation = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({ input: input.toString(), init: init ?? {} });
      const path = input.toString().startsWith("/")
        ? input.toString()
        : new URL(input.toString()).pathname;
      if (path.endsWith("/countries")) {
        return Response.json([]);
      }
      if (path.endsWith("/email-existence-checks")) {
        return Response.json({ exists: false });
      }
      if (path.endsWith("/registrations")) {
        return Response.json(
          {
            email: "user@example.com",
            message: "Confirmation sent",
            retryAtUtc: "2026-08-22T10:05:00Z",
          },
          { status: 202 },
        );
      }
      if (path.endsWith("/confirmation-code")) {
        return Response.json({
          message: "Confirmation code requested",
          retryAtUtc: "2026-08-22T10:10:00Z",
        });
      }
      return Response.json({ message: "Email confirmed" });
    });
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.referenceData.getCountries();
    await client.authentication.checkEmailExistence({
      email: "user@example.com",
    });
    await client.authentication.signUp({
      confirmPassword: "Password1!",
      countryId: "country-id",
      email: "user@example.com",
      firstName: "Ada",
      lastName: "Lovelace",
      password: "Password1!",
    });
    await client.authentication.requestEmailConfirmationCode({
      email: "user@example.com",
    });

    expect(requests).toHaveLength(4);
    for (const request of requests) {
      expect(new Headers(request.init.headers).get(TENANT_ID_HEADER)).toBe(
        TENANT_ID,
      );
    }
    expect(requests[2]).toMatchObject({
      input: "/api/auth/registrations",
      init: {
        body: JSON.stringify({
          confirmPassword: "Password1!",
          countryId: "country-id",
          email: "user@example.com",
          firstName: "Ada",
          lastName: "Lovelace",
          password: "Password1!",
        }),
        credentials: "same-origin",
        method: "POST",
      },
    });
  });

  it("routes only ordinary registration through its same-origin BFF", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({}, { status: 202 }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.signUpWithGoogle({
      countryId: "country-id",
      firstName: "Ada",
      flowToken: "flow-token",
      lastName: "Lovelace",
    });
    await client.authentication.createPasskeyRegistrationOptions({
      name: "Laptop",
    });

    expect(fetchImplementation.mock.calls[0]?.[0].toString()).toBe(
      "http://api.test/api/v1/authentication/registrations/google",
    );
    expect(fetchImplementation.mock.calls[1]?.[0].toString()).toBe(
      "/api/security/passkeys/registration-options",
    );
  });

  it("routes authenticated profile updates through the same-origin BFF", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.profiles.updateProfile({
      firstName: "Ada",
      lastName: "Byron",
    });

    expect(fetchImplementation).toHaveBeenCalledOnce();
    const [input, init] = fetchImplementation.mock.calls[0]!;
    expect(input.toString()).toBe("/api/profile");
    expect(init).toMatchObject({
      credentials: "same-origin",
      method: "PUT",
    });
    expect(init?.body).toBe(
      JSON.stringify({ firstName: "Ada", lastName: "Byron" }),
    );
  });

  it("reads the current profile through the same-origin BFF", async () => {
    const fetchImplementation = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        avatarUrl: null,
        emailAddress: "ada@example.com",
        firstName: "Ada",
        isVerified: true,
        lastName: "Byron",
      }),
    );
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.profiles.getProfile();

    expect(fetchImplementation).toHaveBeenCalledOnce();
    const [input, init] = fetchImplementation.mock.calls[0]!;
    expect(input.toString()).toBe("/api/profile");
    expect(init).toMatchObject({ credentials: "same-origin", method: "GET" });
  });

  it("routes password-reset request and completion through the same-origin BFF", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        Response.json({ message: "ok" }, { status: 202 }),
      );
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });
    const completion = {
      confirmPassword: "Synthetic#Pass1",
      email: "reset@example.test",
      otp: "012345",
      password: "Synthetic#Pass1",
    };

    await client.authentication.requestPasswordReset({
      email: "reset@example.test",
    });
    await client.authentication.completePasswordReset(completion);

    expect(fetchImplementation).toHaveBeenCalledTimes(2);
    const [requestInput, requestInit] = fetchImplementation.mock.calls[0]!;
    expect(requestInput.toString()).toBe("/api/auth/password-resets");
    expect(requestInit).toMatchObject({
      credentials: "same-origin",
      method: "POST",
    });
    expect(requestInit?.body).toBe(
      JSON.stringify({ email: "reset@example.test" }),
    );
    const [completionInput, completionInit] =
      fetchImplementation.mock.calls[1]!;
    expect(completionInput.toString()).toBe(
      "/api/auth/password-resets/completions",
    );
    expect(completionInit).toMatchObject({
      credentials: "same-origin",
      method: "POST",
    });
    expect(completionInit?.body).toBe(JSON.stringify(completion));
    // Nothing sensitive is ever placed in a URL.
    for (const [input] of fetchImplementation.mock.calls) {
      expect(input.toString()).not.toMatch(/012345|Synthetic|reset%40/);
    }
  });

  it("routes password changes through the authenticated same-origin BFF", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });
    const request = {
      confirmNewPassword: "NewPassword2!",
      currentPassword: "CurrentPassword1!",
      newPassword: "NewPassword2!",
    };

    await client.authentication.changePassword(request);

    expect(fetchImplementation).toHaveBeenCalledOnce();
    const [input, init] = fetchImplementation.mock.calls[0]!;
    expect(input.toString()).toBe("/api/security/password");
    expect(init).toMatchObject({
      credentials: "same-origin",
      method: "PUT",
    });
    expect(init?.body).toBe(JSON.stringify(request));
  });

  it("routes MFA management through authenticated same-origin BFF routes", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ enabled: false, recoveryCodesRemaining: 0 }),
      )
      .mockResolvedValueOnce(
        Response.json({
          authenticatorUri: "otpauth://totp/Portal:user",
          sharedKey: "SECRET",
        }),
      )
      .mockResolvedValueOnce(Response.json({ recoveryCodes: ["code-one"] }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.getTwoFactorStatus();
    await client.authentication.setupTwoFactor();
    await client.authentication.verifyTwoFactorEnrollment({ code: "123456" });

    expect(fetchImplementation).toHaveBeenNthCalledWith(
      1,
      "/api/security/two-factor",
      expect.objectContaining({ credentials: "same-origin", method: "GET" }),
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(
      2,
      "/api/security/two-factor/setup",
      expect.objectContaining({ credentials: "same-origin", method: "POST" }),
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(
      3,
      "/api/security/two-factor/verify",
      expect.objectContaining({
        body: JSON.stringify({ code: "123456" }),
        credentials: "same-origin",
        method: "POST",
      }),
    );
  });

  it("routes avatar upload session calls through authenticated BFF routes", async () => {
    const uploadId = "1d130feb-40d9-4ec9-9957-3827dfe02dc5";
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          uploadId,
          uploadUrl: "https://signed-storage.test/avatar",
          method: "PUT",
          headers: { "Content-Type": "image/png" },
          expiresAtUtc: "2026-09-24T10:05:00Z",
        }),
      )
      .mockResolvedValueOnce(
        Response.json({ avatarUrl: "https://cdn.test/avatar.png" }),
      );
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });
    const createRequest = {
      fileName: "portrait.png",
      contentType: "image/png",
      contentLength: 128,
    };

    await client.profiles.createAvatarUpload(createRequest);
    await client.profiles.completeAvatarUpload({ uploadId });

    expect(fetchImplementation).toHaveBeenNthCalledWith(
      1,
      "/api/profile/avatar/uploads",
      expect.objectContaining({
        body: JSON.stringify(createRequest),
        credentials: "same-origin",
        method: "POST",
      }),
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(
      2,
      `/api/profile/avatar/uploads/${uploadId}/complete`,
      expect.objectContaining({
        credentials: "same-origin",
        method: "POST",
      }),
    );
  });

  it("routes active session management through authenticated same-origin BFF routes", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.listActiveSessions();
    await client.authentication.revokeSession({ sessionId: "session-1" });
    await client.authentication.revokeOtherSessions();

    expect(fetchImplementation).toHaveBeenNthCalledWith(
      1,
      "/api/security/sessions",
      expect.objectContaining({ credentials: "same-origin", method: "GET" }),
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(
      2,
      "/api/security/sessions/session-1",
      expect.objectContaining({
        credentials: "same-origin",
        method: "DELETE",
      }),
    );
    expect(fetchImplementation).toHaveBeenNthCalledWith(
      3,
      "/api/security/sessions/others",
      expect.objectContaining({
        credentials: "same-origin",
        method: "DELETE",
      }),
    );
  });

  it("routes security activity through the authenticated same-origin BFF while preserving cursor pagination", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ activities: [], nextCursor: null }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.getSecurityActivity({
      Cursor: "cursor-1",
      Limit: 10,
    });

    expect(fetchImplementation).toHaveBeenCalledOnce();
    const [input, init] = fetchImplementation.mock.calls[0]!;
    expect(input.toString()).toBe(
      "/api/security/security-activity?Cursor=cursor-1&Limit=10",
    );
    expect(init).toMatchObject({ credentials: "same-origin", method: "GET" });
  });

  it("routes passkey management through authenticated same-origin BFF routes", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json({ flowToken: "flow" }))
      .mockResolvedValueOnce(Response.json({ id: "AQ" }, { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.listPasskeys();
    await client.authentication.createPasskeyRegistrationOptions({
      name: "Laptop",
    });
    await client.authentication.completePasskeyRegistration({
      credential: {
        clientExtensionResults: {},
        id: "AQ",
        rawId: "AQ",
        response: { attestationObject: "AA", clientDataJSON: "AA" },
        type: "public-key",
      },
      flowToken: "flow",
    });
    await client.authentication.renamePasskey(
      { credentialId: "a_b-c" },
      { name: "Phone" },
    );
    await client.authentication.removePasskey({ credentialId: "a_b-c" });

    expect(
      fetchImplementation.mock.calls.map(([input, init]) => [
        input.toString(),
        init?.method,
        init?.credentials,
      ]),
    ).toEqual([
      ["/api/security/passkeys", "GET", "same-origin"],
      ["/api/security/passkeys/registration-options", "POST", "same-origin"],
      ["/api/security/passkeys/registrations", "POST", "same-origin"],
      ["/api/security/passkeys/a_b-c", "PATCH", "same-origin"],
      ["/api/security/passkeys/a_b-c", "DELETE", "same-origin"],
    ]);
  });

  it("does not treat reserved passkey flow paths as credential ids", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ flowToken: "flow" }));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.authentication.createPasskeyAuthenticationOptions();

    expect(fetchImplementation.mock.calls[0]?.[0].toString()).toBe(
      "http://api.test/api/v1/authentication/passkeys/authentication-options",
    );
  });

  it("leaves unrelated API calls on the configured backend URL", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json([]));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.referenceData.getCountries();

    expect(fetchImplementation.mock.calls[0]?.[0].toString()).toBe(
      "http://api.test/api/v1/reference-data/countries",
    );
  });

  it("routes authenticated subscription operations through same-origin BFF routes", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({}));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });
    const owner = { BillingAccountOwnerType: "Stakeholder" } as const;
    const key = "4d3c3a2e-6f9b-4f43-9a55-0c5b3f6f1a10";

    await client.subscriptions.listEligiblePaymentProviders(
      { planId: "plan-1" },
      owner,
    );
    await client.subscriptions.purchaseSubscription(
      {
        autoRenew: true,
        billingAccountOwnerType: "Stakeholder",
        billingInterval: "Monthly",
        paymentProviderId: "provider-1",
        planId: "plan-1",
      },
      key,
    );
    await client.subscriptions.getSubscriptionPurchaseStatus(
      { purchaseId: "purchase-1" },
      owner,
    );
    await client.subscriptions.getCurrentSubscription(owner);
    await client.subscriptions.getBillingHistory({
      ...owner,
      Cursor: "opaque-2",
      Limit: 20,
    });
    await client.subscriptions.cancelSubscriptionAtPeriodEnd({
      billingAccountOwnerType: "Stakeholder",
    });

    expect(
      fetchImplementation.mock.calls.map(([input, init]) => [
        input.toString(),
        init?.method,
        init?.credentials,
      ]),
    ).toEqual([
      [
        "/api/billing/subscription-plans/plan-1/payment-providers?BillingAccountOwnerType=Stakeholder",
        "GET",
        "same-origin",
      ],
      ["/api/billing/subscriptions/purchases", "POST", "same-origin"],
      [
        "/api/billing/subscriptions/purchases/purchase-1?BillingAccountOwnerType=Stakeholder",
        "GET",
        "same-origin",
      ],
      [
        "/api/billing/subscriptions/current?BillingAccountOwnerType=Stakeholder",
        "GET",
        "same-origin",
      ],
      [
        "/api/billing/subscriptions/billing-history?BillingAccountOwnerType=Stakeholder&Cursor=opaque-2&Limit=20",
        "GET",
        "same-origin",
      ],
      [
        "/api/billing/subscriptions/current/cancellation-at-period-end",
        "POST",
        "same-origin",
      ],
    ]);
    const purchaseHeaders = new Headers(
      fetchImplementation.mock.calls[1]?.[1]?.headers,
    );
    expect(purchaseHeaders.get("Idempotency-Key")).toBe(key);
    expect(purchaseHeaders.get("Authorization")).toBeNull();
  });

  it("loads public subscription plans directly from the API", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json([]));
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.subscriptions.listSubscriptionPlans();

    expect(fetchImplementation.mock.calls[0]?.[0].toString()).toBe(
      "http://api.test/api/v1/subscription-plans",
    );
  });

  it("routes customer financial documents through authenticated same-origin BFF routes", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        Response.json({ items: [], nextCursor: null }),
      );
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.financialDocuments.listInvoices({
      billingAccountOwnerType: "Stakeholder",
      cursor: "opaque-2",
      limit: 20,
      status: "Paid",
    });
    await client.financialDocuments.invoiceDetail({ invoiceId: "invoice-1" });
    await client.financialDocuments.listReceipts({
      billingAccountOwnerType: "Stakeholder",
      source: "SubscriptionPurchase",
    });
    await client.financialDocuments.receiptDetail({ receiptId: "receipt-1" });

    expect(
      fetchImplementation.mock.calls.map(([input]) => input.toString()),
    ).toEqual([
      "/api/billing/invoices?BillingAccountOwnerType=Stakeholder&Status=Paid&Cursor=opaque-2&Limit=20",
      "/api/billing/invoices/invoice-1",
      "/api/billing/receipts?BillingAccountOwnerType=Stakeholder&Source=SubscriptionPurchase",
      "/api/billing/receipts/receipt-1",
    ]);
    for (const [, init] of fetchImplementation.mock.calls) {
      expect(init?.credentials).toBe("same-origin");
      expect(new Headers(init?.headers).get("Authorization")).toBeNull();
    }
  });

  it("routes KYC reads and starts through the authenticated same-origin BFF", async () => {
    const fetchImplementation = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ isVerified: false, status: "NotStarted" }),
      )
      .mockResolvedValueOnce(
        Response.json({
          provider: "kycaid",
          status: "Pending",
          verificationId: "verification-1",
          verificationUrl: "https://forms.kycaid.com/form/1",
        }),
      );
    const client = createUserPortalBrowserApi({
      apiBaseUrl: "http://api.test",
      fetch: fetchImplementation,
      tenantId: TENANT_ID,
    });

    await client.kyc.getCurrentKycVerification();
    await client.kyc.startKycVerification();

    expect(
      fetchImplementation.mock.calls.map(([input, init]) => [
        input.toString(),
        init?.method,
        init?.credentials,
        new Headers(init?.headers).get("Authorization"),
      ]),
    ).toEqual([
      ["/api/kyc", "GET", "same-origin", null],
      ["/api/kyc/start", "POST", "same-origin", null],
    ]);
  });
});
