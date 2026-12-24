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

  it("retains cached providers but disables changes while the directory is stale", () => {
    const model = providerListState(
      {
        data: [provider],
        error: new Error("Refresh failed"),
        isPending: false,
      },
      { query: "" },
      undefined,
      true,
      true,
    );
    expect(model.state).toBe("ready");
    if (model.state !== "ready") return;
    expect(model.rows[0]?.name).toBe("Fixture payment provider");
    expect(model.rows[0]?.actions.deactivate).toEqual({
      reason: "Refresh the stale provider information before making changes.",
      state: "unavailable",
      visibleWhenUnavailable: true,
    });
  });
});
