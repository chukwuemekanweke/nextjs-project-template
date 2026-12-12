import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import {
  compactMoneyMetric,
  countMetric,
  formatCompactMoney,
  moneyMetric,
} from "./admin-metric";
import {
  CHART_HEIGHT,
  CHART_WIDTH,
  areaPath,
  categoryBand,
  chartScaleMax,
  groupedBars,
  linePath,
  niceTicks,
  xLabelIndexes,
  yPercent,
} from "./chart-geometry";
import { chartSummary, formatAxisNumber } from "./chart-section";
import { donutArcs } from "./donut-chart";
import { adminReadFailure } from "./admin-read-state";
import { copyForbiddenDetails } from "./forbidden";
import {
  forbiddenDetailsFromError,
  forbiddenRequestDetails,
  formatForbiddenDetails,
  readErrorMessage,
  safePermissionName,
  sanitizeForbiddenDetails,
} from "./forbidden-details";
import { decideStepUpSubmit, validateStepUp } from "./step-up-form";
import {
  formatUtcRange,
  isValidUtcDateRange,
  parseAdminRangePreset,
  resolveUtcRange,
} from "./utc-range";

describe("admin metrics", () => {
  it("formats a real zero but treats a missing count as unavailable", () => {
    expect(countMetric(0)).toEqual({ state: "ready", value: "0" });
    expect(countMetric(12480)).toEqual({ state: "ready", value: "12,480" });
    expect(countMetric(null).state).toBe("unavailable");
    expect(countMetric(undefined).state).toBe("unavailable");
    expect(countMetric(-1).state).toBe("unavailable");
    expect(countMetric(1.5).state).toBe("unavailable");
  });

  it("never formats money without a currency", () => {
    expect(moneyMetric(1500, null)).toEqual({
      reason: "Currency not reported.",
      state: "unavailable",
    });
    expect(moneyMetric(null, "NGN").state).toBe("unavailable");
    const ready = moneyMetric(1500, "ngn");
    expect(ready.state).toBe("ready");
    expect(ready.state === "ready" && ready.value).toMatch(/^NGN\s1,500\.00$/);
    // Actual amounts are never rescaled: NGN 1,500.50 stays 1500.50.
    const decimal = moneyMetric("1500.50", "NGN");
    expect(decimal.state === "ready" && decimal.value).toMatch(
      /^NGN\s1,500\.50$/,
    );
    const xof = moneyMetric(1500, "XOF", 0);
    expect(xof.state === "ready" && xof.value).toMatch(/^F\s?CFA\s1,500$/);
  });
});

describe("chart geometry", () => {
  it("rounds the scale up and never divides by zero", () => {
    expect(chartScaleMax([[0, 0]])).toBe(1);
    expect(chartScaleMax([[null]])).toBe(1);
    expect(chartScaleMax([[3, 7], [12]])).toBe(20);
    expect(chartScaleMax([[4210]])).toBe(5000);
  });

  it("leaves gaps for missing points instead of drawing zero", () => {
    const path = linePath([10, null, 10], 10);
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path).not.toContain(`${CHART_HEIGHT}`);
  });

  it("draws one bar per reported value", () => {
    const bars = groupedBars(
      [
        [1, 2],
        [null, 1],
      ],
      2,
      2,
    );
    expect(bars).toHaveLength(3);
    expect(bars.every((bar) => bar.height >= 0 && bar.width > 0)).toBe(true);
    expect(groupedBars([], 3, 1)).toEqual([]);
  });

  it("summarises every chart state in text", () => {
    expect(
      chartSummary("Payments", { reason: "No API.", state: "unavailable" }),
    ).toBe("Payments: not available. No API.");
    expect(chartSummary("Payments", { state: "loading" })).toContain("loading");
    expect(
      chartSummary("Payments", { message: "boom", state: "error" }),
    ).not.toContain("boom");
  });
});

describe("chart axes", () => {
  it("chooses even, readable ticks that cover the data", () => {
    expect(niceTicks([[711, 842]], { integer: true })).toEqual([
      0, 250, 500, 750, 1000,
    ]);
    expect(niceTicks([[3, 5]], { integer: true })).toEqual([0, 2, 4, 6]);
    expect(niceTicks([[0, null]], { integer: true })).toEqual([0, 1, 2, 3, 4]);
    for (const ticks of [niceTicks([[0.3]]), niceTicks([[123_456]])]) {
      const steps = ticks.slice(1).map((tick, index) => tick - ticks[index]!);
      expect(new Set(steps.map((step) => step.toFixed(6))).size).toBe(1);
    }
    expect(niceTicks([[123_456]]).at(-1)).toBeGreaterThanOrEqual(123_456);
  });

  it("places ticks from the baseline up, leaving headroom at the top", () => {
    expect(yPercent(0, 100)).toBe(100);
    expect(yPercent(100, 100)).toBeGreaterThan(0);
    expect(yPercent(100, 100)).toBeLessThan(5);
  });

  it("thins dense category labels and halves them again on phones", () => {
    const { all, phone } = xLabelIndexes(30, 8);
    expect(all.length).toBeLessThanOrEqual(8);
    expect(all[0]).toBe(0);
    expect([...phone].length).toBe(Math.ceil(all.length / 2));
    expect(xLabelIndexes(0, 8)).toEqual({ all: [], phone: new Set() });
    expect(xLabelIndexes(3, 8).all).toEqual([0, 1, 2]);
  });

  it("formats compact axis numbers without losing small values", () => {
    expect(formatAxisNumber(842)).toBe("842");
    expect(formatAxisNumber(2_500_000)).toBe("2.5M");
    expect(formatCompactMoney(6_200_000, "NGN")).toBe("₦6.2M");
    expect(formatCompactMoney(790_000, "NGN")).toBe("₦790K");
    expect(compactMoneyMetric(6_200_000, "NGN")).toMatchObject({
      exactValue: expect.stringMatching(/^NGN\s6,200,000\.00$/),
      state: "ready",
      value: "₦6.2M",
    });
    expect(compactMoneyMetric(2_612.5, "NGN")).toMatchObject({
      value: "₦2,612.50",
    });
    expect(compactMoneyMetric("15000.00", "NGN")).toMatchObject({
      value: "₦15,000",
    });
    // Unknown precision keeps the exact amount rather than guessing digits.
    expect(compactMoneyMetric("2612.5", "NGN", null)).toMatchObject({
      value: expect.stringMatching(/^NGN\s2,612\.5$/),
    });
    expect(compactMoneyMetric(null, "NGN")).toMatchObject({
      state: "unavailable",
    });
  });

  it("closes each continuous area run at the baseline and skips gaps", () => {
    const path = areaPath([1, 2, null, 3, 4], 4);
    expect(path.match(/M/g)).toHaveLength(2);
    expect(path.match(/Z/g)).toHaveLength(2);
    expect(path).toContain(`${CHART_HEIGHT}`);
    expect(areaPath([1, null, 2], 2)).toBe("");
  });
});

describe("donut arcs", () => {
  it("splits the ring by share and skips zero segments", () => {
    const arcs = donutArcs([
      { label: "Successful", series: 1, value: 3 },
      { label: "Failed", series: 3, value: 0 },
      { label: "Processing", series: 4, value: 1 },
    ]);
    expect(arcs.map((arc) => arc.label)).toEqual(["Successful", "Processing"]);
    expect(arcs[0]!.share).toBe(0.75);
    expect(arcs[1]!.offset).toBeCloseTo(arcs[0]!.dash);
    expect(donutArcs([{ label: "None", series: 1, value: 0 }])).toEqual([]);
  });
});

describe("chart category bands", () => {
  it("covers a bar group and clips a line band to the plot", () => {
    expect(categoryBand(1, 4, "bars")).toEqual({
      width: CHART_WIDTH / 4,
      x: CHART_WIDTH / 4,
    });
    expect(categoryBand(0, 4, "line")).toEqual({
      width: CHART_WIDTH / 8,
      x: 0,
    });
    const last = categoryBand(3, 4, "line");
    expect(last.x + last.width).toBe(CHART_WIDTH);
  });
});

describe("UTC reporting periods", () => {
  it("accepts only real, ordered custom ranges", () => {
    expect(
      isValidUtcDateRange({ end: "2026-11-25", start: "2026-11-01" }),
    ).toBe(true);
    expect(
      isValidUtcDateRange({ end: "2026-11-25", start: "2026-11-25" }),
    ).toBe(true);
    expect(
      isValidUtcDateRange({ end: "2026-11-01", start: "2026-11-25" }),
    ).toBe(false);
    expect(
      isValidUtcDateRange({ end: "2026-02-30", start: "2026-02-01" }),
    ).toBe(false);
    expect(isValidUtcDateRange({ end: "", start: "2026-02-01" })).toBe(false);
  });

  it("resolves inclusive UTC days regardless of local time", () => {
    expect(
      resolveUtcRange("30d", new Date("2026-11-25T23:30:00-05:00")),
    ).toEqual({ end: "2026-11-26", start: "2026-10-28" });
    expect(resolveUtcRange("7d", new Date("2026-11-25T08:00:00Z"))).toEqual({
      end: "2026-11-25",
      start: "2026-11-19",
    });
  });

  it("labels ranges as UTC", () => {
    expect(formatUtcRange({ end: "2026-11-25", start: "2026-10-27" })).toBe(
      "27 Oct – 25 Nov 2026 (UTC)",
    );
    expect(formatUtcRange({ end: "2027-01-05", start: "2026-12-07" })).toBe(
      "7 Dec 2026 – 5 Jan 2027 (UTC)",
    );
  });

  it("accepts only known presets as filter intent", () => {
    expect(parseAdminRangePreset("90d")).toBe("90d");
    expect(parseAdminRangePreset("365d")).toBeNull();
    expect(parseAdminRangePreset(undefined)).toBeNull();
  });
});

describe("forbidden details", () => {
  it("copies only allow-listed, non-secret fields", () => {
    const text = formatForbiddenDetails({
      occurredAt: "2026-11-25T10:00:00Z",
      path: "/analytics/payments?email=ada@example.com#top",
      requestId: "00-abc123-01",
    });
    expect(text).toBe(
      [
        "Status: 403 Forbidden",
        "Path: /analytics/payments",
        "Request ID: 00-abc123-01",
        "Time (UTC): 2026-11-25T10:00:00.000Z",
      ].join("\n"),
    );
    expect(text).not.toContain("ada@example.com");
  });

  it("drops unsafe ids, external paths and invalid dates", () => {
    expect(
      sanitizeForbiddenDetails({
        occurredAt: "not a date",
        path: "//evil.example/x",
        requestId: "Bearer eyJ.token value",
      }),
    ).toEqual({});
  });

  it("shows a permission name only when it is a plain identifier", () => {
    expect(safePermissionName("payments.analytics.read")).toBe(
      "payments.analytics.read",
    );
    expect(safePermissionName("<script>")).toBeUndefined();
    expect(safePermissionName(undefined)).toBeUndefined();
  });

  it("reads only the correlation id from a 403 ApiError", () => {
    const error = new ApiError({
      correlationId: "corr-42",
      detail: "Internal policy PaymentsReaders failed for user 17",
      kind: "forbidden",
      safeMessage: "Forbidden",
      status: 403,
    });
    expect(
      forbiddenDetailsFromError(error, { path: "/users/17?tab=roles" }),
    ).toEqual({ path: "/users/17", requestId: "corr-42" });
    expect(
      forbiddenDetailsFromError(
        new ApiError({ kind: "server", safeMessage: "x", status: 500 }),
      ),
    ).toBeNull();
    expect(forbiddenDetailsFromError(new Error("403"))).toBeNull();
  });

  it("shows the request and trace ids of a problem, and only safe ones", () => {
    const traceId = "4bf92f3577b34da6a3ce929d0e0e4736";
    const error = new ApiError({
      correlationId: "0HN8KQ3M2J1VB:00000001",
      kind: "forbidden",
      safeMessage: "You do not have permission to perform this action.",
      status: 403,
      traceId,
    });
    expect(forbiddenRequestDetails(error)).toEqual({
      requestId: "0HN8KQ3M2J1VB:00000001",
      traceId,
    });
    expect(
      formatForbiddenDetails(forbiddenRequestDetails(error) ?? {}),
    ).toContain(`Trace ID: ${traceId}`);
    expect(
      forbiddenRequestDetails(
        new ApiError({ kind: "forbidden", safeMessage: "x", status: 403 }),
      ),
    ).toBeUndefined();
    expect(readErrorMessage(error, "fallback")).toBe(
      `You do not have permission to perform this action. Request ID: 0HN8KQ3M2J1VB:00000001. Trace ID: ${traceId}.`,
    );
    expect(
      readErrorMessage(
        new ApiError({
          correlationId: "<img>",
          kind: "server",
          safeMessage: "The service is temporarily unavailable.",
          status: 503,
          traceId: "00-abc-def-01",
        }),
        "fallback",
      ),
    ).toBe("The service is temporarily unavailable.");
    expect(readErrorMessage(new Error("boom"), "fallback")).toBe("fallback");
  });

  it("reports copy success and failure without throwing", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await expect(copyForbiddenDetails("x", { writeText })).resolves.toBe(
      "copied",
    );
    expect(writeText).toHaveBeenCalledWith("x");
    await expect(
      copyForbiddenDetails("x", {
        writeText: vi.fn().mockRejectedValue(new Error("denied")),
      }),
    ).resolves.toBe("failed");
    await expect(copyForbiddenDetails("x", undefined)).resolves.toBe("failed");
  });
});

describe("adminReadFailure", () => {
  const problem = (
    kind: ConstructorParameters<typeof ApiError>[0]["kind"],
    status: number,
  ) =>
    new ApiError({
      correlationId: "0HN8:00000003",
      kind,
      safeMessage: `${kind} message`,
      status,
    });

  it("classifies only a 403 as forbidden, with the endpoint permission and support details", () => {
    expect(
      adminReadFailure(problem("forbidden", 403), {
        fallback: "x",
        permission: "kyc.read",
      }),
    ).toEqual({
      permission: "kyc.read",
      requestDetails: { requestId: "0HN8:00000003" },
      state: "forbidden",
    });
  });

  it("omits a permission the caller does not know", () => {
    expect(
      adminReadFailure(
        new ApiError({ kind: "forbidden", safeMessage: "x", status: 403 }),
        { fallback: "x" },
      ),
    ).toEqual({ state: "forbidden" });
  });

  it.each([
    ["unauthorized", 401],
    ["not-found", 404],
    ["server", 500],
    ["network", 0],
  ] as const)(
    "keeps a %s failure as an error, not a denial",
    (kind, status) => {
      const failure = adminReadFailure(problem(kind, status), {
        fallback: "Section could not be loaded.",
        permission: "kyc.read",
      });
      expect(failure.state).toBe("error");
      expect(failure).toMatchObject({
        message: `${kind} message Request ID: 0HN8:00000003.`,
      });
    },
  );

  it("uses the fallback for a non-API failure", () => {
    expect(
      adminReadFailure(new TypeError("boom"), { fallback: "Not loaded." }),
    ).toEqual({ message: "Not loaded.", state: "error" });
  });
});

describe("step-up submission", () => {
  const withReason = {
    codeLength: 6,
    reason: { label: "Reason", required: true, maxLength: 20 },
  };

  it("requires a complete numeric code and a required reason", () => {
    expect(validateStepUp({ code: "123", reason: " " }, withReason)).toEqual({
      code: "Enter the 6-digit code from your authenticator app.",
      reason: "Enter a reason for this action.",
    });
    expect(
      validateStepUp({ code: "123456", reason: "x".repeat(21) }, withReason)
        .reason,
    ).toBe("Keep the reason under 21 characters.");
  });

  it("submits the normalised code and trimmed reason", () => {
    expect(
      decideStepUpSubmit(
        { code: "123 456", reason: "  Reported takeover " },
        withReason,
        false,
      ),
    ).toEqual({
      kind: "submit",
      submission: { code: "123456", reason: "Reported takeover" },
    });
  });

  it("omits the reason when the contract has none", () => {
    expect(
      decideStepUpSubmit(
        { code: "123456", reason: "ignored" },
        { codeLength: 6 },
        false,
      ),
    ).toEqual({ kind: "submit", submission: { code: "123456" } });
  });

  it("blocks duplicate submission while pending", () => {
    expect(
      decideStepUpSubmit({ code: "123456", reason: "ok" }, withReason, true),
    ).toEqual({ kind: "blocked" });
  });
});
