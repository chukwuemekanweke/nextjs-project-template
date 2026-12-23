import { ApiError } from "@template/api-client";
import { describe, expect, it } from "vitest";
import { mapPaymentProvider, providerListState } from "./providers-live";

const provider = {
  id: "provider-id",
  isActive: true,
  providerKey: "fixture",
  providerName: "Fixture payment provider",
};

describe("the live payment provider directory", () => {
  it("hides previously fetched providers and actions after a denied refetch", () => {
    const cached = { data: [provider], error: null, isPending: false };
    const filters = { query: "" };
    expect(providerListState(cached, filters).state).toBe("ready");
    expect(
      providerListState(
        {
          ...cached,
          error: new ApiError({
            kind: "forbidden",
            safeMessage: "Forbidden",
            status: 403,
          }),
        },
        filters,
      ),
    ).toMatchObject({ permission: "payments.read", state: "forbidden" });
  });

  it("presents enablement separately from action permissions", () => {
    const readOnly = mapPaymentProvider(provider, false, false);
    expect(readOnly.status).toBe("active");
    expect(readOnly.actions.deactivate.state).toBe("unavailable");

    const inactive = mapPaymentProvider({ ...provider, isActive: false });
    expect(inactive.status).toBe("inactive");
    expect(inactive.actions.makeActive.state).toBe("available");
  });
});
