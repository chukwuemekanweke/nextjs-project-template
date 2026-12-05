import { describe, expect, it } from "vitest";
import { ApiError } from "./api-error";
import {
  createApiProblem,
  createValidationProblem,
  genericProblemCode,
  problemFromError,
} from "./problem";

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";

describe("problemFromError", () => {
  it("passes the status, stable code and support ids through", () => {
    const problem = problemFromError(
      new ApiError({
        code: "subscription_not_found",
        correlationId: "0HN8KQ3M2J1VB:00000001",
        detail: "Internal detail that must not reach the browser.",
        flowId: "checkout:step_2",
        kind: "not-found",
        problemType: "https://tools.ietf.org/html/rfc9110#section-15.5.5",
        retryAfter: "30",
        safeMessage: "The requested resource was not found.",
        status: 404,
        title: "Subscription not found",
        traceId: TRACE_ID,
      }),
    );

    expect(problem.status).toBe(404);
    expect(problem.body).toEqual({
      code: "subscription_not_found",
      correlationId: "0HN8KQ3M2J1VB:00000001",
      detail: "The requested resource was not found.",
      flowId: "checkout:step_2",
      status: 404,
      title: "Subscription not found",
      traceId: TRACE_ID,
      type: "https://tools.ietf.org/html/rfc9110#section-15.5.5",
    });
    expect(problem.headers).toEqual({
      "content-type": "application/problem+json",
      "retry-after": "30",
      "x-flow-id": "checkout:step_2",
    });
  });

  it("keeps validation errors and drops unsafe ids", () => {
    const problem = problemFromError(
      new ApiError({
        code: "validation_failed",
        correlationId: "<script>",
        flowId: "not valid/flow",
        kind: "validation",
        safeMessage: "Some submitted values are invalid.",
        status: 400,
        traceId: "00-trace-span-01",
        validationErrors: { PlanId: ["PlanId must not be an empty GUID."] },
      }),
    );
    expect(problem.body).toMatchObject({
      code: "validation_failed",
      errors: { PlanId: ["PlanId must not be an empty GUID."] },
    });
    expect(problem.body).not.toHaveProperty("correlationId");
    expect(problem.body).not.toHaveProperty("flowId");
    expect(problem.body).not.toHaveProperty("traceId");
    expect(problem.headers).not.toHaveProperty("x-flow-id");
  });

  it("fills the generic code when the backend sent none", () => {
    expect(
      problemFromError(
        new ApiError({ kind: "conflict", safeMessage: "x", status: 409 }),
      ).body.code,
    ).toBe("conflict");
    expect(
      problemFromError(new ApiError({ kind: "network", safeMessage: "x" })),
    ).toMatchObject({
      body: { code: "service_unavailable", status: 503 },
      status: 503,
    });
  });

  it("never echoes an unexpected exception", () => {
    const problem = problemFromError(new Error("connection string leaked"));
    expect(problem).toMatchObject({
      body: { code: "internal_error", status: 500 },
      status: 500,
    });
    expect(JSON.stringify(problem)).not.toContain("connection string");
  });
});

describe("BFF-produced problems", () => {
  it("builds validation and coded problems in the backend's shape", () => {
    expect(createValidationProblem("Invalid Cursor.").body).toEqual({
      code: "validation_failed",
      status: 400,
      title: "Invalid Cursor.",
    });
    expect(
      createValidationProblem("Invalid.", { From: ["Required."] }).body,
    ).toMatchObject({ errors: { From: ["Required."] } });
    expect(
      createApiProblem(401, "Authentication required", {
        code: "authentication_required",
      }).body,
    ).toEqual({
      code: "authentication_required",
      status: 401,
      title: "Authentication required",
    });
  });

  it("uses the backend's generic code catalog", () => {
    expect(genericProblemCode(404)).toBe("not_found");
    expect(genericProblemCode(418)).toBe("client_error");
    expect(genericProblemCode(502)).toBe("server_error");
  });
});
