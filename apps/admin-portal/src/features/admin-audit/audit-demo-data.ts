import type { AdminOption } from "@/components/admin-patterns";
import { demoRange, demoTimestamp } from "../admin-demo-shared/demo-calendar";
import { matchesDemoQuery } from "../admin-demo-shared/demo-list";
import { demoUsers } from "../admin-demo-shared/demo-seed";
import type { AuditEvent, AuditFilters, AuditOutcome } from "./audit-model";

/*
 * SYNTHETIC AUDIT EVENTS for the published audit demo (`/audit`) until
 * CAF-FE-022 integrates the admin audit read. They describe fictional
 * administrators acting on sample records and are not a record of any real
 * administrator activity. Timestamps sit inside the fixed demo window.
 */

export const DEFAULT_AUDIT_DEMO_FILTERS: AuditFilters = {
  action: "",
  actor: "",
  query: "",
  range: "30d",
};

const actors = demoUsers.slice(0, 5);

const templates: readonly Readonly<{
  action: string;
  resource: string;
  resourceId: (index: number) => string;
  outcome: AuditOutcome;
  reason: string | null;
}>[] = [
  {
    action: "User locked",
    outcome: "success",
    reason: "Repeated failed sign-ins reported by support",
    resource: "User",
    resourceId: (index) => demoUsers[index % demoUsers.length]!.id,
  },
  {
    action: "Subscription allocated",
    outcome: "success",
    reason: "Complimentary access for a partner pilot",
    resource: "Subscription",
    resourceId: (index) =>
      `demo-subscription-${String((index % 24) + 1).padStart(3, "0")}`,
  },
  {
    action: "Plan updated",
    outcome: "success",
    reason: "Annual price review",
    resource: "Plan",
    resourceId: () => "demo-plan-standard",
  },
  {
    action: "Provider activation requested",
    outcome: "denied",
    reason: "Step-up verification not completed",
    resource: "Provider",
    resourceId: () => "demo-provider-sample-gateway",
  },
  {
    action: "Role assignment changed",
    outcome: "success",
    reason: "Joined the compliance team",
    resource: "Role",
    resourceId: () => "demo-role-compliance",
  },
  {
    action: "Session revoked",
    outcome: "success",
    reason: "Lost device reported",
    resource: "Session",
    resourceId: (index) => `demo-session-${String(index + 1).padStart(3, "0")}`,
  },
  {
    action: "Subscription cancelled",
    outcome: "failed",
    reason: "Provider did not confirm the cancellation",
    resource: "Subscription",
    resourceId: (index) =>
      `demo-subscription-${String(((index * 3) % 24) + 1).padStart(3, "0")}`,
  },
  {
    action: "KYC verification refreshed",
    outcome: "success",
    reason: null,
    resource: "KYC verification",
    resourceId: (index) =>
      `demo-verification-${String(index + 1).padStart(3, "0")}`,
  },
];

const EVENT_COUNT = 48;

/** Every synthetic event, newest first. */
export const auditDemoEvents: readonly AuditEvent[] = Array.from(
  { length: EVENT_COUNT },
  (_, index) => {
    const template = templates[(index * 5) % templates.length]!;
    const actor = actors[index % actors.length]!;
    const hour = String(8 + ((index * 7) % 10)).padStart(2, "0");
    const minute = String((index * 13) % 60).padStart(2, "0");
    return {
      action: template.action,
      actorId: actor.id,
      actorName: actor.displayName,
      atUtc: demoTimestamp(Math.floor(index * 1.8), `${hour}:${minute}`),
      detailAction: { state: "available" },
      id: `demo-audit-${String(index + 1).padStart(3, "0")}`,
      outcome: template.outcome,
      reason: template.reason,
      resource: template.resource,
      resourceId: template.resourceId(index),
    } satisfies AuditEvent;
  },
);

export const auditDemoActionOptions: readonly AdminOption[] = [
  ...new Set(templates.map((template) => template.action)),
].map((action) => ({ label: action, value: action }));

export const auditDemoActorOptions: readonly AdminOption[] = actors.map(
  (actor) => ({ label: actor.displayName, value: actor.id }),
);

/** Events in the range matching the search, action and actor filters. */
export function filterDemoAuditEvents(filters: AuditFilters): AuditEvent[] {
  const range = demoRange(filters.range);
  return auditDemoEvents.filter((event) => {
    const day = event.atUtc.slice(0, 10);
    return (
      day >= range.start &&
      day <= range.end &&
      (!filters.action || event.action === filters.action) &&
      (!filters.actor || event.actorId === filters.actor) &&
      matchesDemoQuery(
        filters.query,
        event.actorName,
        event.action,
        event.resource,
        event.resourceId,
        event.reason,
      )
    );
  });
}
