import type { AuditEvent, AuditModel } from "./audit-model";

export const auditFixtureEvent: AuditEvent = {
  action: "users.locked",
  actorName: "Ada Fixture",
  actorStakeholderId: "0f0e0d0c-0000-4000-8000-000000000003",
  actorTenantId: "0f0e0d0c-0000-4000-8000-000000000005",
  actorUserId: "0f0e0d0c-0000-4000-8000-000000000002",
  changes: [
    { current: true, field: "isAdministrativelyLocked", previous: false },
    { current: "true", field: "note", previous: null },
  ],
  correlationId: "fixture-correlation-1",
  flowId: null,
  id: "0f0e0d0c-0000-4000-8000-000000000001",
  occurredAtUtc: "2026-11-25T10:30:00Z",
  reason: "Approved test change",
  targetId: "0f0e0d0c-0000-4000-8000-000000000004",
  targetName: "Grace Fixture",
  targetTenantId: null,
  targetType: "User",
};

export const auditPreview: AuditModel = {
  page: 1,
  pageSize: 20,
  rows: [
    auditFixtureEvent,
    {
      ...auditFixtureEvent,
      action: "users.archived",
      changes: null,
      id: "0f0e0d0c-0000-4000-8000-000000000011",
      occurredAtUtc: "invalid",
      reason: null,
      targetId: "0f0e0d0c-0000-4000-8000-000000000014",
      targetName: null,
      targetTenantId: "0f0e0d0c-0000-4000-8000-000000000015",
      targetType: "Workspace",
    },
  ],
  state: "ready",
  totalItems: 2,
  totalPages: 1,
};
