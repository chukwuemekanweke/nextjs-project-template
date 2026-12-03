import { demoTimestamp } from "../admin-demo-shared/demo-calendar";
import type { SystemHealthModel } from "./system-health-model";

/*
 * SAMPLE OPERATIONAL STATUS for the published system-health demo
 * (`/system-health`). These are representative values, not measurements:
 * no health check runs and no monitoring source is read. Service names use
 * the shared fictional providers.
 */

const checkedAt = demoTimestamp(0, "10:35");
const ready = (value: string) => ({ state: "ready", value }) as const;

export const systemHealthDemoModel: SystemHealthModel = {
  overall: "degraded",
  services: {
    data: [
      {
        checkedAtUtc: checkedAt,
        description: "Public and admin API (sample)",
        id: "demo-service-api",
        latency: ready("184 ms"),
        name: "Application API",
        status: "operational",
        uptime: ready("99.95%"),
      },
      {
        checkedAtUtc: checkedAt,
        description: "Sign-in, sessions and tokens (sample)",
        id: "demo-service-identity",
        latency: ready("96 ms"),
        name: "Identity service",
        status: "operational",
        uptime: ready("99.99%"),
      },
      {
        checkedAtUtc: checkedAt,
        description: "Primary relational database (sample)",
        id: "demo-service-database",
        latency: ready("12 ms"),
        name: "Database",
        status: "operational",
        uptime: ready("100%"),
      },
      {
        checkedAtUtc: checkedAt,
        description: "DemoPay checkout and webhooks (sample)",
        details: [
          "Webhook delivery delayed by about 4 minutes (sample).",
          "Checkout sessions are being created normally (sample).",
        ],
        id: "demo-service-payments",
        latency: ready("642 ms"),
        name: "Payments gateway",
        status: "degraded",
        uptime: ready("99.41%"),
      },
      {
        checkedAtUtc: checkedAt,
        description: "Demo Mail transactional email (sample)",
        id: "demo-service-email",
        latency: ready("310 ms"),
        name: "Email delivery",
        status: "operational",
        uptime: ready("99.90%"),
      },
      {
        checkedAtUtc: null,
        description: "Queued work and retries (sample)",
        id: "demo-service-jobs",
        latency: { reason: "Not reported.", state: "unavailable" },
        name: "Background jobs",
        status: "unknown",
        uptime: { reason: "Not reported.", state: "unavailable" },
      },
    ],
    state: "ready",
  },
};
