---
type: domain
title: Admin KYC Monitoring
description: Read-only administrative KYC summary, cursor list, detail and callback history
resource: okf://knowledge/domains/admin-kyc
tags: [constraint, domain, kyc, admin, monitoring]
governance: constraint
code_refs:
  - packages/api-client/src/admin-kyc/**
  - packages/api-react/src/admin-kyc/**
  - apps/admin-portal/src/app/api/v1/admin/kyc/**
  - apps/admin-portal/src/app/kyc/**
  - apps/admin-portal/src/features/admin-kyc/**
sources:
  - kind: file
    path: docs/architecture/admin-kyc-monitoring.md
generated: { at: "2026-12-01T00:00:00Z", by: agent }
status: stable
---

Admin KYC monitoring is read-only and backend-authoritative. Authenticated
browser reads use narrow same-origin BFF routes and the `admin-kyc` API/query
domains; tokens and provider credentials remain server-side. Backend
`kyc.read` authorization is authoritative after portal admission.

The list uses opaque cursors, newest-first backend ordering and only supported
filters. Never derive global summary counts from a page. The summary reports
Pending, InProgress and rejected attempts in its rolling seven-day UTC window;
Verified and Failed totals are unavailable. Detail callback history is already
newest-first. Previous attempts, stakeholder email and provider refresh are not
published by the backend and must remain unavailable rather than fabricated.

Explicitly map backend status strings into the stable admin UI vocabulary;
future values are `unknown`. Internal verification status and provider status
remain distinct. There are no approve, reject, override or provider-refresh
operations.
