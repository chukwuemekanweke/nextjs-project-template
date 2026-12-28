# Integration handoff (FE-UI-017)

[Design system index](README.md) · [Documentation index](../README.md)

This handoff turns the [contract matrix](./api-contract-matrix.md) into an integration backlog. It lists each gap with evidence, owner, prerequisite, acceptance criteria and tests, then gives proposed ticket refinement text. Gap records are generated from [`api-contract-matrix.json`](./api-contract-matrix.json) (`gaps[]`) and should be kept in sync with it.

Trello was reconciled on 2026-11-28. FE-UI-016 and FE-UI-017 are in **DOING**; BE-DS-001 is in **DEV TESTING**. Existing owners were refined with the verified findings and missing owners were created. Every gap below now has a verified card URL or an explicit no-card disposition; no implementation card is claimed complete.

Baselines: frontend `79642f8`, backend `1fcad50`, design `ad9386e`.

## Contents

- [Summary](#summary)
- [Recommended sequencing](#recommended-sequencing)
- [Trello reconciliation](#trello-reconciliation)
- [Gaps](#gaps)

## Summary

| Severity | Gaps                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blocker  | [002](#gap-017-002) admin step-up MFA, [003](#gap-017-003) admin MFA sign-in                                                                                                                                                                                                                                                                                                                                                 |
| High     | [001](#gap-017-001) stale OpenAPI, [004](#gap-017-004) admin admission and permissions, [005](#gap-017-005) admin dashboard, [006](#gap-017-006) admin users                                                                                                                                                                                                                                                                 |
| Medium   | [007](#gap-017-007) admin KYC, [008](#gap-017-008) admin payments, [009](#gap-017-009) admin subscriptions, plans and allocation, [010](#gap-017-010) analytics, [011](#gap-017-011) audit export, [012](#gap-017-012) providers, [016](#gap-017-016) invoices and receipts, [018](#gap-017-018) preferences, [019](#gap-017-019) wallet, [020](#gap-017-020) password reset, [027](#gap-017-027) reset BFF body enumeration |
| Low      | [013](#gap-017-013), [014](#gap-017-014), [015](#gap-017-015), [021](#gap-017-021), [022](#gap-017-022), [023](#gap-017-023), [024](#gap-017-024), [025](#gap-017-025), [026](#gap-017-026)                                                                                                                                                                                                                                  |

**Blockers versus enhancements.** GAP-017-002 and GAP-017-003 historically blocked privileged admin mutations and are now resolved by the shared step-up flow. Invoice and receipt reads are live; GAP-017-016 now tracks only the separate frontend PDF-export integration after backend PR #121. GAP-017-019 remains the wallet-domain blocker. Customer KYC was completed by CAF-FE-006; genuinely unsupported controls remain explicit rather than inferred from backend-adjacent capabilities.

**QA capture portability reassessment (2026-12-28).** Current `main` contains no tracked `qa-capture.browser.test.tsx`, `qa-capture-helpers.tsx` or `qa-captures` reference (`git ls-files` and repository search). The reported files in this working copy are local, ignored by `.git/info/exclude`, and therefore are not part of a fresh clone or CI. The tracked Vitest browser suites use the repository-local ignored `.vitest-attachments/` convention, while reviewed visual baselines remain under `tooling/ui-workbench/visual/__screenshots__`. No obsolete capture test, new screenshot framework, skip or exclusion is added by this reconciliation. A local excluded capture helper with an absolute output path may still fail on its originating workstation; that local artifact should be removed or maintained outside this repository change.

**Demo publication (supersedes "stays preview-only / unpublished").** The route coverage work item published every admin destination. Any gap above whose acceptance criteria say that a screen "stays preview-only" or that its "routes and nav stay unpublished" now means this: the route is published on deliberate sample data, it shows the `demo` integration indicator, and it never falls back from a failed API to sample data. Each integration ticket (CAF-FE-013 to 017, 021 to 023, BE-DS-007) closes its gap by:

1. adding a `*-live.tsx` composition;
2. switching the route import to it;
3. deleting that route's `*-demo` modules;
4. updating the inventory in [admin-demo-data-policy.md](./admin-demo-data-policy.md) and in `features/admin-preview-boundaries.test.ts`.

## Recommended sequencing

1. **GAP-017-001: refresh the OpenAPI reference** (separately authorized `pnpm sync:openapi` against backend `1fcad50` or later). This makes the later contract diffs reviewable.
2. **Admin reads, no step-up needed:** GAP-017-005 (dashboard) → GAP-017-006 (users and roles, reads only), GAP-017-007, GAP-017-008, GAP-017-010 and GAP-017-011. Decide GAP-017-004 (admission and per-section 403) first, or alongside.
3. **Customer:** GAP-017-027 (fixed reset BFF body; small, ship first). GAP-017-018 (preferences) follows its product decision. GAP-017-017 was completed by CAF-FE-006.
4. **Admin security foundation:** GAP-017-003 (MFA sign-in), then GAP-017-002 (step-up), together with GAP-017-012 (provider operation drift).
5. **Admin mutations:** users, roles and sessions (GAP-017-006), then subscriptions, plans and allocation (GAP-017-009) and providers (GAP-017-012).
6. **Backend-led:** BE-DS-005 (wallet), BE-DS-006 (password reset), BE-DS-007 (invoices and receipts), BE-DS-008 (notifications), admin health and reference-data management.

Before each integration, replace the screen's preview-only boundary deliberately. That means updating `admin-preview-boundaries.test.ts` and the route/navigation docs as part of the same change. Never publish mock routes.

## Trello reconciliation

The former proposal section has been applied to the actual boards. Live Trello numbering differs from roadmap/code-reference numbering; the links below are authoritative.

| Gap         | Verified owner                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GAP-017-001 | [CAF-FE-018 — Refresh checked-in OpenAPI reference](https://trello.com/c/9IvwOi5J/39-caf-fe-018-refresh-checked-in-openapi-reference)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| GAP-017-002 | [CAF-FE-019 — Implement admin MFA sign-in and step-up](https://trello.com/c/zH2S4loY/40-caf-fe-019-implement-admin-mfa-sign-in-and-step-up)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GAP-017-003 | [CAF-FE-019 — Implement admin MFA sign-in and step-up](https://trello.com/c/zH2S4loY/40-caf-fe-019-implement-admin-mfa-sign-in-and-step-up)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GAP-017-004 | [CAF-FE-020 — Decide and implement Admin Portal admission policy](https://trello.com/c/a5anog5t/41-caf-fe-020-decide-and-implement-admin-portal-admission-policy)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| GAP-017-005 | [CAF-FE-021 — Integrate live Admin Portal dashboard](https://trello.com/c/tBtw7iJ2/42-caf-fe-021-integrate-live-admin-portal-dashboard)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| GAP-017-006 | [CAF-FE-008 — Implement admin user management screens](https://trello.com/c/WevOm7bI/9-caf-fe-008-implement-admin-user-management-screens)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| GAP-017-007 | [CAF-FE-009 — Implement admin KYC monitoring screens](https://trello.com/c/idWAB1hT/10-caf-fe-009-implement-admin-kyc-monitoring-screens)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GAP-017-008 | [CAF-FE-012 — Build admin payment transactions and detail pages](https://trello.com/c/pcUv381R/14-caf-fe-012-build-admin-payment-transactions-and-detail-pages)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| GAP-017-009 | [CAF-FE-014 — Build admin subscription plan management screens](https://trello.com/c/m0jIHnTa/18-caf-fe-014-build-admin-subscription-plan-management-screens)<br>[CAF-FE-015 — Build admin subscription management screens](https://trello.com/c/WMnvzksg/16-caf-fe-015-build-admin-subscription-management-screens)<br>[CAF-FE-016 — Build admin subscription allocation workflow](https://trello.com/c/UkhYZPbR/17-caf-fe-016-build-admin-subscription-allocation-workflow)<br>[BE-DS-009 — Define tenant directory contract for admin allocation](https://trello.com/c/acUGqwsT/46-be-ds-009-define-tenant-directory-contract-for-admin-allocation) |
| GAP-017-010 | [CAF-FE-010 — Build admin registration analytics page](https://trello.com/c/e40wpLWG/11-caf-fe-010-build-admin-registration-analytics-page)<br>[CAF-FE-011 — Build admin active-user analytics page](https://trello.com/c/T8f6yIXa/12-caf-fe-011-build-admin-active-user-analytics-page)<br>[CAF-FE-013 — Build admin payment analytics overview](https://trello.com/c/GXMwEsOL/13-caf-fe-013-build-admin-payment-analytics-overview)<br>[CAF-FE-017 — Build admin subscription analytics overview](https://trello.com/c/SXT5WigJ/15-caf-fe-017-build-admin-subscription-analytics-overview)                                                           |
| GAP-017-011 | [CAF-FE-022 — Integrate live admin audit history](https://trello.com/c/WOcgyG3l) (done)<br>[BE-EXPORT-01](https://trello.com/c/qz49op6g), [FE-EXPORT-01](https://trello.com/c/rNEibr53) (asynchronous export)                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GAP-017-012 | [CAF-FE-023 — Integrate admin payment providers](https://trello.com/c/QRIuHX4b/44-caf-fe-023-integrate-admin-payment-providers)<br>[BE-DS-004 — Review operational provider and system-health API requirements](https://trello.com/c/MHDBW420/41-be-ds-004-review-operational-provider-and-system-health-api-requirements)                                                                                                                                                                                                                                                                                                                             |
| GAP-017-013 | [BE-DS-010 — Decide admin reference-data management scope](https://trello.com/c/TUdcT0bq/47-be-ds-010-decide-admin-reference-data-management-scope)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GAP-017-014 | [CAF-FE-008 — Implement admin user management screens](https://trello.com/c/WevOm7bI/9-caf-fe-008-implement-admin-user-management-screens)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| GAP-017-015 | [BE-DS-004 — Review operational provider and system-health API requirements](https://trello.com/c/MHDBW420/41-be-ds-004-review-operational-provider-and-system-health-api-requirements)                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| GAP-017-016 | [BE-DS-007 — Define invoice and receipt domain and API requirements](https://trello.com/c/8JZSDXfH/44-be-ds-007-define-invoice-and-receipt-domain-and-api-requirements)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| GAP-017-017 | [CAF-FE-006 — Implement KYCAid KYC user flow](https://trello.com/c/EWDTKQ3u/7-caf-fe-006-implement-kycaid-kyc-user-flow)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| GAP-017-018 | [CAF-FE-024 — Decide and integrate account preferences](https://trello.com/c/Zmy4ZP7l/45-caf-fe-024-decide-and-integrate-account-preferences)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GAP-017-019 | [BE-DS-005 — Decide wallet and top-up domain scope for the project template](https://trello.com/c/773lH2Sg/42-be-ds-005-decide-wallet-and-top-up-domain-scope-for-the-project-template)                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| GAP-017-020 | [BE-DS-006 — Review and harden password-reset API contracts and security](https://trello.com/c/s9tsnAcK/43-be-ds-006-review-and-harden-password-reset-api-contracts-and-security)                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| GAP-017-021 | No card: deliberate safe omission until authoritative backend values exist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| GAP-017-022 | [CAF-FE-025 — Remove or adopt unused authentication BFF routes](https://trello.com/c/Hnl91kV3/46-caf-fe-025-remove-or-adopt-unused-authentication-bff-routes)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| GAP-017-023 | This PR (inventory/OKF/docs reconciliation after PR #56).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GAP-017-024 | [BE-DS-008 — Review transactional email catalog and notification infrastructure gaps](https://trello.com/c/RTpBnO3B/45-be-ds-008-review-transactional-email-catalog-and-notification-infrastructure-gaps)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| GAP-017-025 | [CAF-FE-007 — Implement subscription and billing user experience](https://trello.com/c/SnrHMj1K/8-caf-fe-007-implement-subscription-and-billing-user-experience)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| GAP-017-026 | [CAF-FE-027 — Decide public contact form behavior](https://trello.com/c/NlDpmC2a/48-caf-fe-027-decide-public-contact-form-behavior)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| GAP-017-027 | [CAF-FE-026 — Make password-reset accepted responses non-enumerating](https://trello.com/c/F9dWgYAW/47-caf-fe-026-make-password-reset-accepted-responses-non-enumerating)<br>[BE-DS-006 — Review and harden password-reset API contracts and security](https://trello.com/c/s9tsnAcK/43-be-ds-006-review-and-harden-password-reset-api-contracts-and-security)                                                                                                                                                                                                                                                                                         |

Existing cards refined: CAF-FE-006…017 where applicable and BE-DS-004…008. New cards created: CAF-FE-018…027 and BE-DS-009…010. FE-UI-016 received the dependency/safety reconciliation in its card discussion.

## Gaps

### <a id="gap-017-001"></a>GAP-017-001: Checked-in OpenAPI reference is far behind the backend

- **Severity:** high (not a blocker). **Kind:** drift. **Owner:** frontend.
- **Status (2026-12-28, backend `886954c8`):** Reopened after later backend additions. The checked-in reference contains 113 method/path operations. The current backend has 120 controller actions (115 non-webhook plus 5 webhook actions): compared with the reference's backend baseline `0050486`, audit export changed from GET to POST and seven actions were added (export status/download, admin invoice summary and four financial-document PDF requests). The handwritten client declares 96 operations across its domain contract metadata (95 distinct normalized method/path signatures); 94 declarations are represented in the reference and only `POST /api/v1/admin/audit-logs/export` plus `GET /api/v1/exports/{exportId}` are absent. This documentation-only reconciliation does not run `pnpm sync:openapi`; CAF-FE-018 remains the separately authorized refresh follow-up.
- **Historical observation (frontend `3f7815a`, backend `1fcad50`):** the reference then listed 21 operations against 100 controller endpoints, and 31 of 48 handwritten frontend operations were absent. Retained only to explain why this gap was opened; the current figures are in the status above.
- **Desired:** Refresh the reference with pnpm sync:openapi against the recorded backend revision in a separately authorized change; review the diff; no code generation.
- **Evidence:** `backendprojecttemplatewebapi.json`, `packages/api-client/scripts/sync-openapi.mjs`, `src/BackendProjectTemplate.WebAPI/EndpointUrl.cs@1fcad50`.
- **Prerequisite:** Running backend at the recorded commit.
- **Acceptance criteria:** Spec operation set equals backend controller set (webhooks may be included). No TypeScript generated; handwritten contracts unchanged unless a real drift is found.
- **Tests:** Manual diff review; existing api-client HTTP-boundary tests stay green.
- **Sequencing:** First; makes later admin/KYC contract work reviewable.
- **Existing tickets:** [CAF-FE-018 — Refresh checked-in OpenAPI reference](https://trello.com/c/9IvwOi5J/39-caf-fe-018-refresh-checked-in-openapi-reference)
- **Affected actions:** `ADM-PROVIDERS.toggle-payment-provider`, `USR-PROFILE.upload-avatar`.

### <a id="gap-017-002"></a>GAP-017-002: Admin step-up MFA is enforced by the backend but absent in the frontend

- **Severity:** blocker (blocks the dependent capability). **Kind:** missing-integration. **Owner:** frontend.
- **Status (2026-12-04, backend `a4d3274`):** Resolved for every live admin mutation (CAF-FE-019). `apps/admin-portal/src/lib/admin-step-up.ts` (`withAdminStepUp`) verifies a fresh authenticator code for the backend operation and the exact intended method, path, query and body, then attaches the single-use proof to one backend call; the proof never reaches the browser. It serves user actions (CAF-FE-008), plan writes (CAF-FE-014) and subscription actions (CAF-FE-015). The admin session fetch refreshes only on uncoded 401s and never resends a privileged write after a refresh; `account_locked` from verification is shown as the administrator's lockout. Allocation (CAF-FE-016) uses it too. Provider writes (CAF-FE-023) are still demo pages and adopt the same helper when they go live; `setPaymentProviderActivation`/`setActiveProvider` still cannot send the header. Integration pattern: OKF `domains/authentication`.
- **Observed:** Every admin mutation (lock/unlock, role assign/remove, session revoke(s), plan create/update/activation, subscription allocate/cancel/retry, payment-provider activation, active provider) carries [RequireStepUpMfa] and needs X-Step-Up-Authorization from POST /api/v1/authentication/security/step-up/verifications. AdminStepUpDialog is presentation-only; no api-client operation; setPaymentProviderActivation/setActiveProvider cannot send the header; OKF authentication domain states 'no step-up endpoint or admin MFA exists' (stale).
- **Desired:** api-client operation for step-up verification; per-operation optional step-up header parameter; admin BFF routes that obtain and attach the proof server-side; dialog wired to verify with authenticator codes only.
- **Evidence:** `apps/admin-portal/src/components/admin-patterns/step-up-dialog.tsx`, `docs/architecture/authorization.md@1fcad50 (backend)`, `.okf/knowledge/domains/authentication.md`.
- **Prerequisite:** GAP-017-003 (admins must be able to sign in with MFA).
- **Acceptance criteria:** Proof requested with the exact method/path/query/body of the intended mutation. Proof/token never stored, logged or exposed to browser JS beyond the BFF. Stable mfa_* errors mapped; consumed proofs never retried.
- **Tests:** HTTP-boundary tests for the new operation and header. BFF route tests for proof attach and error mapping. Dialog browser test (code entry, error, cancel).
- **Sequencing:** After GAP-017-003; before any admin mutation adapter.
- **Existing tickets:** [CAF-FE-019 — Implement admin MFA sign-in and step-up](https://trello.com/c/zH2S4loY/40-caf-fe-019-implement-admin-mfa-sign-in-and-step-up)
- **Affected actions:** `SHARED.admin-verify-step-up`, `ADM-ALLOCATE.submit-allocation`, `ADM-PLANS.create-plan`, `ADM-PLANS.update-plan`, `ADM-PLANS.toggle-plan-activation`, `ADM-PROVIDERS.toggle-payment-provider`, `ADM-PROVIDERS.make-provider-active`, `ADM-STEP-UP.verify-step-up` and 9 more.

### <a id="gap-017-003"></a>GAP-017-003: Admin Portal cannot complete MFA sign-in

- **Status (2026-12-04):** Resolved (CAF-FE-019). Password and Google sign-in keep a `two_factor_required` challenge in the HttpOnly `__Host-admin-two-factor-challenge` cookie; `/sign-in` shows an inline authenticator or recovery-code step; `app/api/auth/session/two-factor/route.ts` completes the challenge and applies admin role admission before setting session cookies. Enrollment decision: admins enroll their own authenticator on the Admin Portal `/security` page (sidebar foot, "Account security"), which needs only an admitted session, so there is no MFA-before-enrollment loop. It reuses the backend two-factor status, setup and verify endpoints and the existing api-react hooks; disabling MFA and regenerating recovery codes are not offered to admins. The step-up dialog links there on `mfa_enrollment_required`.
- **Severity:** blocker (blocks the dependent capability). **Kind:** security. **Owner:** frontend+product.
- **Observed:** apps/admin-portal/src/app/api/auth/session/route.ts returns 409 two_factor_required ('not available in the admin portal yet'). Step-up requires an enrolled authenticator (mfa_enrollment_required), so an admin able to perform privileged mutations cannot sign in, and there is no admin enrollment surface.
- **Desired:** Admin two-factor challenge continuation (reuse the User Portal challenge-cookie pattern) and a decided enrollment path for admins.
- **Evidence:** `apps/admin-portal/src/app/api/auth/session/route.ts`, `docs/architecture/authorization.md@1fcad50 (backend)`.
- **Prerequisite:** Product decision on where admins enroll MFA.
- **Acceptance criteria:** MFA-enrolled admin can sign in; challenge stored only in HttpOnly cookie; role admission applied after challenge success.
- **Tests:** BFF tests for challenge set/verify/clear; browser test for the two-factor step.
- **Sequencing:** First admin security task.
- **Existing tickets:** [CAF-FE-019 — Implement admin MFA sign-in and step-up](https://trello.com/c/zH2S4loY/40-caf-fe-019-implement-admin-mfa-sign-in-and-step-up)
- **Affected actions:** `SHARED.admin-verify-step-up`, `ADM-ALLOCATE.submit-allocation`, `ADM-PLANS.create-plan`, `ADM-PLANS.update-plan`, `ADM-PLANS.toggle-plan-activation`, `ADM-SIGN-IN.handle-two-factor-required`, `ADM-STEP-UP.verify-step-up`, `ADM-SUBSCRIPTION-DETAIL.cancel-at-period-end` and 8 more.

### <a id="gap-017-004"></a>GAP-017-004: Admin admission and per-permission UX do not reflect backend roles

- **Severity:** high (not a blocker). **Kind:** security. **Owner:** frontend+product.
- **Status (2026-12-06, backend `7977d3c`):** Resolved (CAF-FE-020). Admission admits any of the four seeded roles through one policy, `apps/admin-portal/src/lib/admin-admission.ts`, on password/Google/two-factor sign-in, BFF refresh, the proxy's token check and every proxy refresh; `ADMIN_REQUIRED_ROLE` is removed. Backend BE-AUTH-02 added `GET /api/v1/authentication/me/permissions`; the shell reads it once through a `no-store` BFF route and hides navigation items whose primary read the caller lacks, and shows every item when that read fails. A backend 403 never refreshes or signs out; a denied section renders `AdminSectionForbidden` (`AdminSection` state `forbidden`) while independent sections render. Integration pattern: OKF `infrastructure/authentication-sessions`.
- **Status (2026-12-11, review follow-up):** The shell now consumes `isAdminPortalEligible` (a `false` answer ends the session once and explains why at sign-in), keeps the session's last permission snapshot when a recheck fails, shows only unrestricted destinations while the first read loads, and revalidates permissions on focus, reconnect, browser session refresh and role changes. `403 session_inactive` now ends the session. The permissions body is validated at runtime (`502 invalid_response` when malformed). See `docs/architecture/09-authentication-and-session-management.md`.
- **Observed:** Admission checks one JWT role claim (ADMIN_REQUIRED_ROLE). Backend has four seeded roles (Administrator, ComplianceOfficer, FinanceOfficer, SupportAgent) and evaluates permissions per request from current Identity membership, ignoring JWT role claims. No endpoint returns the caller's effective permissions, so UI must treat a 403 per section as hide/disable (BE-DS-002 rule).
- **Desired:** Decide admission (any admin role vs one); per-section 403 handling via AdminForbidden/section states; optional backend 'my permissions' read to avoid probing.
- **Evidence:** `apps/admin-portal/src/lib/admin-admission.ts`, `apps/admin-portal/src/lib/admin-session-authorization.ts`, `apps/admin-portal/src/proxy.ts`, `apps/admin-portal/src/config/navigation.ts`, `apps/admin-portal/src/components/admin-patterns/forbidden.tsx`, `docs/architecture/authorization.md@7977d3c (backend)`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** Non-Administrator roles can be admitted when intended. A 403 on one section never fails the whole page.
- **Tests:** proxy/admission unit tests per role claim; section-level 403 tests.
- **Sequencing:** With GAP-017-005.
- **Existing tickets:** [CAF-FE-020 — Decide and implement Admin Portal admission policy](https://trello.com/c/a5anog5t/41-caf-fe-020-decide-and-implement-admin-portal-admission-policy)
- **Affected actions:** `SHARED.admin-refresh-session`, `ADM-FORBIDDEN.render-forbidden`, `ADM-SIGN-IN.admission-check`.

### <a id="gap-017-005"></a>GAP-017-005: Admin dashboard read integration

- **Severity:** high (not a blocker). **Kind:** resolved-integration. **Owner:** frontend.
- **Status:** resolved by CAF-FE-021.
- **Observed:** The live dashboard composes registration, active-user, payment, subscription, KYC-summary and payment-provider reads. Each panel owns loading/error/forbidden state; the reporting period maps to UTC `from`/`to`, counts may aggregate, and monetary values from different currencies are never combined.
- **Desired:** Complete for the BE-DS-002 read surface.
- **Evidence:** `apps/admin-portal/src/app/_dashboard/admin-dashboard-live.tsx`, `docs/architecture/admin-dashboard-data-requirements.md@78210937 (backend)`.
- **Prerequisite:** BE-DS-002 (delivered).
- **Acceptance criteria:** Each panel reads its own endpoint under its own permission. No sample or computed figures; currency per backend.
- **Tests:** HTTP-boundary tests per operation; dashboard composition tests for ready/forbidden/error per panel.
- **Sequencing:** Implemented after the underlying analytics and directory operations.
- **Existing tickets:** [CAF-FE-021 — Integrate live Admin Portal dashboard](https://trello.com/c/tBtw7iJ2/42-caf-fe-021-integrate-live-admin-portal-dashboard)
- **Affected actions:** `ADM-DASHBOARD.read-registration-kpis`, `ADM-DASHBOARD.read-active-user-kpis`, `ADM-DASHBOARD.read-payment-kpis`, `ADM-DASHBOARD.read-subscription-kpis`, `ADM-DASHBOARD.read-kyc-queue`, `ADM-DASHBOARD.read-payment-providers`, `ADM-DASHBOARD.change-period`.

### <a id="gap-017-006"></a>GAP-017-006: Admin users: backend list/detail/lock/roles/sessions exist; frontend preview-only

- **Severity:** high (not a blocker). **Kind:** missing-integration. **Owner:** frontend.
- **Observed:** Endpoints under /api/v1/admin/users (users.read / users.manage + step-up). Compositions describe 'no admin user API (DR-071, DR-072)'. Preview revokes a single session with ConfirmDialog, but the backend requires step-up for it. Users list has no KYC filter parameter.
- **Desired:** Read adapters first (list/detail/roles); mutations after GAP-017-002/003.
- **Evidence:** `apps/admin-portal/src/features/admin-users/users-model.ts`, `src/BackendProjectTemplate.WebAPI/Features/Authentication/AdminUsers/AdminUsersController.cs@1fcad50`.
- **Prerequisite:** GAP-017-002, GAP-017-003 for mutations.
- **Acceptance criteria:** Routes /users and /users/[userId] published only with live reads. Reason captured for every mutation; step-up for every mutation including single-session revoke.
- **Tests:** Operation tests; route tests; admin-preview-boundaries updated deliberately.
- **Sequencing:** After dashboard reads.
- **Existing tickets:** [CAF-FE-008 — Implement admin user management screens](https://trello.com/c/WevOm7bI/9-caf-fe-008-implement-admin-user-management-screens)
- **Affected actions:** `ADM-ALLOCATE.search-user`, `ADM-USER-DETAIL.read-user`, `ADM-USER-DETAIL.read-user-roles`, `ADM-USER-DETAIL.lock-user`, `ADM-USER-DETAIL.unlock-user`, `ADM-USER-DETAIL.assign-role`, `ADM-USER-DETAIL.remove-role`, `ADM-USER-DETAIL.revoke-user-session` and 4 more.

### <a id="gap-017-007"></a>GAP-017-007: Admin KYC monitoring reads exist; no admin refresh action

- **Severity:** medium (not a blocker). **Kind:** missing-integration. **Owner:** frontend (reads) / backend (refresh).
- **Observed:** GET /admin/kyc, /admin/kyc/summary, /admin/kyc/{id} exist (kyc.read). kyc.manage permission exists but no endpoint uses it; preview 'request latest status' has no endpoint.
- **Desired:** Wire reads; keep refresh disabled until a backend operation exists.
- **Evidence:** `apps/admin-portal/src/features/admin-kyc/kyc-model.ts`, `docs/kycaid-kyc.md@1fcad50 (backend)`.
- **Prerequisite:** None for reads.
- **Acceptance criteria:** Cursor pagination via getInfiniteQueryOptions; unknown statuses render Unknown.
- **Tests:** Operation + composition tests.
- **Sequencing:** Parallel with GAP-017-006 reads.
- **Existing tickets:** [CAF-FE-009 — Implement admin KYC monitoring screens](https://trello.com/c/idWAB1hT/10-caf-fe-009-implement-admin-kyc-monitoring-screens)
- **Affected actions:** `ADM-KYC.read-kyc-summary`, `ADM-KYC.read-kyc-verifications`, `ADM-KYC.filter-kyc-verifications`, `ADM-KYC.paginate-kyc-verifications`, `ADM-KYC-DETAIL.read-kyc-verification`, `ADM-KYC-DETAIL.refresh-kyc-status`.

### <a id="gap-017-008"></a>GAP-017-008: Resolved — admin payment transactions are live

- **Resolution:** CAF-FE-012 added the handwritten list/detail/provider client, opaque-cursor React Query integration, authenticated BFF routes, and live `/payments` list/detail routes.
- **Contract:** Server-side search and filters use backend IDs and exact wire enums. Inclusive UTC URL days become the backend half-open timestamp predicate; no totals or numeric cursors are invented.
- **Safety:** Null fields remain unavailable, actual decimal amounts are preserved unscaled, fulfillment stays independent from payment status, and detail renders no raw provider payloads.
- **Evidence:** `docs/architecture/admin-payment-transactions.md`, `packages/api-client/src/admin-payments/`, `packages/api-react/src/admin-payments/`, `apps/admin-portal/src/features/admin-payments/admin-payments-live.tsx`.
- **Tests:** Operation serialization, infinite cursor/cancellation, URL/UTC helpers, mapper/redaction, screen states, navigation and production-boundary tests.
- **Existing tickets:** [CAF-FE-012 — Build admin payment transactions and detail pages](https://trello.com/c/pcUv381R/14-caf-fe-012-build-admin-payment-transactions-and-detail-pages)
- **Affected actions:** `ADM-PAYMENT-DETAIL.read-payment`, `ADM-PAYMENTS.read-payments`, `ADM-PAYMENTS.filter-payments`, `ADM-PAYMENTS.paginate-payments`.

### <a id="gap-017-009"></a>GAP-017-009: Admin plans, subscriptions and allocation are integrated; directory and search gaps remain

- **Severity:** medium (not a blocker). **Kind:** missing-integration. **Owner:** backend (directories, search) / product.
- **Observed:** CAF-FE-014 (plan list, create, update, activation) and CAF-FE-015 (subscription list, detail, immediate cancellation, cancellation at period end, fulfillment retry) are live against backend `a4d3274` with shared step-up; writes need an MFA-enrolled admin. Allocation (CAF-FE-016) is live against backend `2b917ff` using the tenant directory `GET /api/v1/admin/tenants` (`subscriptions.allocate`). Allocation failures carry no stable error codes, so the UI maps them by status and field; tokens carry no permission claims, so the Allocate entry point appears only after the tenant directory answers; admin user search is page-based, so a tenant shows its first 20 matches. The backend has no currency directory (plan currencies come only from existing plans), subscriber counts, subscription search or reactivation endpoint.
- **Desired:** Stable allocation error codes; a backend currency directory and subscription search, or product decisions to work without them.
- **Evidence:** `apps/admin-portal/src/features/admin-subscriptions/allocate-live.tsx`, `apps/admin-portal/src/features/admin-plans/plans-live.tsx`, `src/BackendProjectTemplate.WebAPI/Features/Subscriptions/AdminSubscriptions/AdminSubscriptionsController.cs@2b917ff`, `src/BackendProjectTemplate.WebAPI/Features/Stakeholders/AdminTenants/AdminTenantsController.cs@2b917ff`.
- **Prerequisite:** GAP-017-002/003 for mutations.
- **Acceptance criteria:** Allocation sends idempotencyKey in body and treats 200 as replay. Plan prices converted exactly between editor and wire units.
- **Tests:** Operation tests incl. idempotency and 201/200; BFF boundary tests; allocation browser tests; editor conversion tests.
- **Sequencing:** After users.
- **Existing tickets:** [CAF-FE-014 — Build admin subscription plan management screens](https://trello.com/c/m0jIHnTa/18-caf-fe-014-build-admin-subscription-plan-management-screens); [CAF-FE-015 — Build admin subscription management screens](https://trello.com/c/WMnvzksg/16-caf-fe-015-build-admin-subscription-management-screens); [CAF-FE-016 — Build admin subscription allocation workflow](https://trello.com/c/UkhYZPbR/17-caf-fe-016-build-admin-subscription-allocation-workflow); [BE-DS-009 — Define tenant directory contract for admin allocation](https://trello.com/c/acUGqwsT/46-be-ds-009-define-tenant-directory-contract-for-admin-allocation)
- **Affected actions:** `ADM-ALLOCATE.search-tenant`, `ADM-ALLOCATE.search-user`, `ADM-ALLOCATE.submit-allocation`, `ADM-PLANS.read-plans`, `ADM-SUBSCRIPTION-DETAIL.read-subscription`, `ADM-SUBSCRIPTIONS.read-subscriptions`, `ADM-SUBSCRIPTIONS.filter-subscriptions`, `ADM-SUBSCRIPTIONS.paginate-subscriptions`.

### <a id="gap-017-010"></a>GAP-017-010: Resolved — admin analytics screens are live

- **Resolution:** Registration and active-user analytics (CAF-FE-010/011, + selected-day user list), payment analytics (CAF-FE-013, backend `a4d3274`) and subscription analytics (CAF-FE-017, backend `2b917ff`) are integrated through handwritten clients, React Query hooks and allowlisted same-origin BFF routes.
- **Contract:** Requests use inclusive UTC `DateOnly` from/to (subscription and payment analytics: at most 366 days); active-user analytics deliberately sends no interval. Subscription analytics sends `PlanId`, `OwnerType`, `CurrencyId` (a backend id, never an ISO code) and the timeline `Interval` exactly; the BFF also validates `TenantId`.
- **Safety:** Amounts are never combined across currencies: subscription MRR/ARR are actual decimal amounts shown for the selected (or only) currency, or listed per currency when several are reported. Rates, plan percentages and ARR come from the backend; a rate without data reads "not available", never 0%. A failed read shows its error state; there is no sample-data fallback.
- **Subscription drill-downs:** The statuses report renders as "Subscription status distribution". KPIs, timeline points and bars, legends, and plan and status segments open one records dialog backed by the backend drill-down endpoints (`GET …/analytics/subscriptions` and `…/renewal-records`, `subscriptions.analytics.read` plus `subscriptions.read`), whose totals equal the figures. The frontend requires that backend change to be deployed first.
- **Limitations:** `/subscriptions` filters current status only and has no date, tenant or currency filter, so no "view all matching subscriptions" link is offered; rows link to subscription details.
- **Evidence:** `docs/architecture/admin-subscription-analytics.md`, `packages/api-client/src/admin-subscription-analytics/`, `packages/api-react/src/admin-subscription-analytics/`, `apps/admin-portal/src/features/admin-subscription-analytics/subscription-analytics-live.tsx`.
- **Tests:** Operation serialization, query keys and cancellation, BFF validation and status propagation, URL round trips, mapper currency separation and error classes, composition tests.
- **Existing tickets:** [CAF-FE-010 — Build admin registration analytics page](https://trello.com/c/e40wpLWG/11-caf-fe-010-build-admin-registration-analytics-page); [CAF-FE-011 — Build admin active-user analytics page](https://trello.com/c/T8f6yIXa/12-caf-fe-011-build-admin-active-user-analytics-page); [CAF-FE-013 — Build admin payment analytics overview](https://trello.com/c/GXMwEsOL/13-caf-fe-013-build-admin-payment-analytics-overview); [CAF-FE-017 — Build admin subscription analytics overview](https://trello.com/c/SXT5WigJ/15-caf-fe-017-build-admin-subscription-analytics-overview)
- **Affected actions:** `ADM-ACTIVE-USERS.read-active-user-metrics`, `ADM-ACTIVE-USERS.read-active-user-list`, `ADM-ACTIVE-USERS.filter-range`, `ADM-PAYMENT-ANALYTICS.read-payment-summary`, `ADM-PAYMENT-ANALYTICS.read-payment-timeline`, `ADM-PAYMENT-ANALYTICS.read-payment-statuses`, `ADM-PAYMENT-ANALYTICS.read-payment-providers`, `ADM-PAYMENT-ANALYTICS.read-payment-intents` and 10 more.

### <a id="gap-017-011"></a>GAP-017-011: Admin audit history integrated; asynchronous export tracked separately

- **Severity:** medium (not a blocker). **Kind:** missing-integration. **Owner:** frontend.
- **Status:** resolved by CAF-FE-022 and FE-EXPORT-01 after BE-EXPORT-01.
- **Observed:** `GET /admin/audit-logs` (`audit.read`, cursor/limit) and `POST /admin/audit-logs/export` (`audit.export`, JSON filters without pagination, UUID `Idempotency-Key`) are integrated through handwritten clients and allowlisted `no-store, private` BFF routes. The page confirms a queued request and prevents duplicate submission. The generic `ExportReady` email links to `/exports/{exportId}`, which reads owner-visible status and redeems through an authenticated BFF redirect without buffering the private file or exposing bearer tokens.
- **Desired:** Complete. Consumer owns generation and email delivery; the portal owns request UX, authenticated status, failure/expiry states and safe redemption.
- **Evidence:** `docs/architecture/administrative-audit.md@13ccbcd (backend)`; `apps/admin-portal/src/app/api/v1/admin/audit-logs/route.ts`.
- **Prerequisite:** None.
- **Acceptance criteria:** Backend filtering and cursor paging; exact export-filter parity; 202 queued feedback; no browser bearer token, synchronous CSV generation or Next.js file buffering; authenticated owner-only redemption and explicit pending/failed/expired states.
- **Tests:** Operation, query/mutation, BFF boundary, request UX, status and redemption tests.
- **Sequencing:** Implemented after BE-EXPORT-01.
- **Existing tickets:** [CAF-FE-022 — Integrate live admin audit history](https://trello.com/c/WOcgyG3l); [BE-EXPORT-01](https://trello.com/c/qz49op6g); [FE-EXPORT-01](https://trello.com/c/rNEibr53)
- **Affected actions:** `ADM-AUDIT.read-audit-log`, `ADM-AUDIT.filter-audit-log`, `ADM-AUDIT.paginate-audit-log`, `ADM-AUDIT.export-audit-log` (live).

### <a id="gap-017-012"></a>GAP-017-012: Admin payment-provider integration

- **Severity:** medium (not a blocker). **Kind:** resolved-integration. **Owner:** frontend.
- **Status:** resolved by CAF-FE-023 for the available backend surface.
- **Observed:** The live directory reads `GET /payment-providers`; activate/deactivate sends `{isActive, reason?}` through step-up bound to the exact intended request. Configure/test and non-payment-provider listing remain disabled because no backend contract exists.
- **Desired:** Complete for payment-provider listing and activation.
- **Evidence:** `packages/api-client/src/admin-payments/`, `apps/admin-portal/src/features/admin-providers/providers-live.tsx`, `src/BackendProjectTemplate.WebAPI/Features/Payments/Providers/PaymentProvidersController.cs@78210937`.
- **Prerequisite:** GAP-017-002 (delivered).
- **Acceptance criteria:** Directory and activation are live; proof/token stay server-side; unsupported actions remain explicit and disabled.
- **Tests:** api-client operation, BFF boundary and live composition tests.
- **Sequencing:** Implemented after GAP-017-002.
- **Existing tickets:** [CAF-FE-023 — Integrate admin payment providers](https://trello.com/c/QRIuHX4b/44-caf-fe-023-integrate-admin-payment-providers); [BE-DS-004 — Review operational provider and system-health API requirements](https://trello.com/c/MHDBW420/41-be-ds-004-review-operational-provider-and-system-health-api-requirements)
- **Affected actions:** `ADM-PROVIDERS.read-payment-providers`, `ADM-PROVIDERS.toggle-payment-provider`, `ADM-PROVIDERS.make-provider-active`, `ADM-PROVIDERS.configure-provider`, `ADM-PROVIDERS.test-provider`.

### <a id="gap-017-013"></a>GAP-017-013: Reference-data management mutations remain out of scope

- **Severity:** low (not a blocker). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** GET countries, languages and currencies are integrated read-only by CAF-FE-030. Countries includes enabled entries only; currencies includes active and inactive entries with nullable authoritative `decimalPlaces`. No management mutations exist.
- **Desired:** Product decision and backend endpoints only if administrative management is required.
- **Evidence:** `src/BackendProjectTemplate.WebAPI/Features/ReferenceData@1fcad50`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** The live read-only tabs do not imply management support; no edit, creation, deletion or activation actions are exposed.
- **Tests:** CAF-FE-030 API client, query, BFF, mapper and live composition coverage.
- **Sequencing:** Low.
- **Existing tickets:** [BE-DS-010 — Decide admin reference-data management scope](https://trello.com/c/TUdcT0bq/47-be-ds-010-decide-admin-reference-data-management-scope)
- **Affected actions:** `ADM-REFERENCE-DATA.read-countries`, `ADM-REFERENCE-DATA.read-languages`, `ADM-REFERENCE-DATA.read-currencies`, `ADM-REFERENCE-DATA.edit-reference-data`.

### <a id="gap-017-014"></a>GAP-017-014: Roles screens have no read source by backend design

- **Severity:** low (not a blocker). **Kind:** product. **Owner:** product.
- **Observed:** Backend authorization.md: no role/permission/mapping CRUD APIs; mappings are source-controlled. Per-user role assignment exists.
- **Desired:** Either a read-only static roles page documented from backend mappings, or a backend read endpoint; editor remains out of scope (CAF-FE-008).
- **Evidence:** `docs/architecture/authorization.md@1fcad50 (backend)`, `apps/admin-portal/src/features/admin-roles/roles-model.ts`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** No production role editor.
- **Tests:** n/a
- **Sequencing:** Low.
- **Existing tickets:** [CAF-FE-008 — Implement admin user management screens](https://trello.com/c/WevOm7bI/9-caf-fe-008-implement-admin-user-management-screens)
- **Affected actions:** `ADM-ROLE-EDIT.read-role`, `ADM-ROLE-EDIT.edit-role`, `ADM-ROLES.read-roles`, `ADM-USER-DETAIL.assign-role`.

### <a id="gap-017-015"></a>GAP-017-015: No admin system-health API

- **Severity:** low (not a blocker). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** Only anonymous aggregate /health.
- **Desired:** Authorized per-dependency health read, or drop the screen.
- **Evidence:** `src/BackendProjectTemplate.WebAPI/Program.cs:92@1fcad50`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** Screen stays preview-only until then.
- **Tests:** n/a
- **Sequencing:** Low.
- **Existing tickets:** [BE-DS-004 — Review operational provider and system-health API requirements](https://trello.com/c/MHDBW420/41-be-ds-004-review-operational-provider-and-system-health-api-requirements)
- **Affected actions:** `ADM-SYSTEM-HEALTH.read-system-health`, `ADM-SYSTEM-HEALTH.refresh-system-health`.

### <a id="gap-017-016"></a>GAP-017-016: Invoice and receipt reads integrated; asynchronous frontend PDF export pending

- **Status:** read integration resolved; PDF frontend follow-up remains. **Kind:** resolved-integration. **Owner:** frontend.
- **Observed:** Customer and administrative invoice/receipt list and detail reads are live with owner scoping or `financial-documents.read`, opaque cursor paging, authoritative document identifiers and browser printing. The filtered invoice-list Export CSV control is disabled because no CSV endpoint exists. Backend PR #121 added four separate `POST .../{documentId}/export` PDF requests (customer/admin invoice/receipt), but no frontend PDF request action or customer redemption integration exists.
- **Desired:** Preserve live reads and browser printing; add PDF request/redemption only in the separate ticket.
- **Evidence:** `packages/api-client/src/{customer,admin}-financial-documents/`, `.okf/knowledge/domains/{customer,admin}-financial-documents.md`.
- **Acceptance criteria:** Customer reads remain owner-scoped; admin reads require `financial-documents.read`; invoice and receipt ids are never interchanged; PDF actions remain unavailable until integrated.
- **Tests:** Existing operation, mapping, route and browser/print tests.
- **Sequencing:** Reads complete; [asynchronous invoice/receipt PDF frontend integration](https://trello.com/c/zDdrGsHW) pending.
- **Affected actions:** live reads and browser Print remain unchanged; customer/admin PDF request actions are pending and out of scope here.

### <a id="gap-017-017"></a>GAP-017-017: Resolved — customer KYC is live

- **Resolution:** CAF-FE-006 added the handwritten KYC client, authenticated `GET /api/kyc` and `POST /api/kyc/start` BFF routes, bounded React Query polling, the authenticated `/verification` route, navigation and the dashboard callout.
- **Lifecycle:** `Pending` resumes or retries provider provisioning, `InProgress` waits for a provider decision, and only `Rejected`, `Failed` or `Expired` can restart. `isVerified` is the authoritative success flag; unknown statuses expose no action.
- **Provider return:** The browser navigates only to a backend-returned HTTPS URL. Returning to `/verification` triggers the normal authoritative query; navigation and query parameters are never proof of success.
- **Configuration remaining:** Every backend environment must set `Kyc:Kycaid:RedirectUrl` to its authenticated `/verification` URL and configure valid KYCAid credentials, form ID and trusted form hosts.
- **Evidence:** `docs/architecture/customer-kyc-integration.md`, `packages/api-client/src/kyc/`, `packages/api-react/src/kyc/`, `apps/user-portal/src/app/api/kyc/`, `apps/user-portal/src/app/verification/page.tsx`.
- **Tests:** Operation, BFF, query-policy, adapter, duplicate-submission/navigation and live-composition tests.
- **Existing tickets:** [CAF-FE-006 — Implement KYCAid KYC user flow](https://trello.com/c/EWDTKQ3u/7-caf-fe-006-implement-kycaid-kyc-user-flow)
- **Affected actions:** `USR-VERIFICATION.read-kyc-status`, `USR-VERIFICATION.start-verification`, `USR-VERIFICATION.retry-verification`, `USR-VERIFICATION.return-from-provider`.

### <a id="gap-017-018"></a>GAP-017-018: Account preferences API exists; preferences page is device-local

- **Severity:** medium (not a blocker). **Kind:** missing-integration. **Owner:** frontend+product.
- **Observed:** GET/PUT /stakeholders/me/preferences {theme: system|light|dark, language} and GET /reference-data/languages exist since af5d74e. Page and DR-051 state no API; email-notification preferences genuinely have no API.
- **Desired:** Decide account-level theme sync vs device-only; language persistence only with an i18n plan.
- **Evidence:** `apps/user-portal/src/app/preferences/page.tsx`, `src/BackendProjectTemplate.WebAPI/Features/Stakeholders/Preferences/PreferencesController.cs@1fcad50`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** No copy claims persistence that does not occur.
- **Tests:** BFF + page tests if adopted.
- **Sequencing:** Low/medium.
- **Existing tickets:** [CAF-FE-024 — Decide and integrate account preferences](https://trello.com/c/Zmy4ZP7l/45-caf-fe-024-decide-and-integrate-account-preferences)
- **Affected actions:** `USR-PREFERENCES.change-theme`, `USR-PREFERENCES.read-preferences`, `USR-PREFERENCES.change-language`, `USR-PREFERENCES.change-email-notifications`.

### <a id="gap-017-019"></a>GAP-017-019: Wallet lacks balance read model and customer provider list

- **Severity:** medium (blocks the dependent capability). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** Transactions, top-up lookup and initiate exist; no balance; no customer wallet provider list; initiate amount is decimal and has no idempotency key.
- **Desired:** BE-DS-005 read model; documented amount units; idempotent initiation.
- **Evidence:** `apps/user-portal/src/features/wallet/wallet-model.ts`, `packages/api-client/src/payments/contracts.ts`.
- **Prerequisite:** BE-DS-005.
- **Acceptance criteria:** Balances only from backend; units documented.
- **Tests:** n/a until available.
- **Sequencing:** Optional (wallet).
- **Existing tickets:** [BE-DS-005 — Decide wallet and top-up domain scope for the project template](https://trello.com/c/773lH2Sg/42-be-ds-005-decide-wallet-and-top-up-domain-scope-for-the-project-template)
- **Affected actions:** `USR-DASHBOARD.read-wallet-summary`, `USR-WALLET.read-balance`, `USR-WALLET.read-transactions`, `USR-WALLET.paginate-transactions`, `USR-WALLET.read-top-up-detail`, `USR-WALLET-TOP-UP.select-provider`, `USR-WALLET-TOP-UP.initiate-top-up`.

### <a id="gap-017-020"></a>GAP-017-020: Password reset contract gaps (already tracked)

- **Severity:** medium (not a blocker). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** Unknown email returns 404 (enumerating; BFF folds it); invalid/expired/used OTP is one 400 problem without a stable code; no cooldown/expiry data; Retry-After not forwarded.
- **Desired:** As listed for BE-DS-006.
- **Evidence:** `docs/architecture/09-authentication-and-session-management.md`, `src/BackendProjectTemplate.WebAPI/Features/Authentication/PasswordResets/PasswordResetsController.cs@1fcad50`.
- **Prerequisite:** BE-DS-006.
- **Acceptance criteria:** Remove the BFF 404 folding once the backend is non-enumerating.
- **Tests:** Existing password-reset BFF tests.
- **Sequencing:** Backend-led.
- **Existing tickets:** [BE-DS-006 — Review and harden password-reset API contracts and security](https://trello.com/c/s9tsnAcK/43-be-ds-006-review-and-harden-password-reset-api-contracts-and-security)
- **Affected actions:** `AUTH-FORGOT-PASSWORD.request-reset-code`, `AUTH-RESET-PASSWORD.complete-password-reset`.

### <a id="gap-017-021"></a>GAP-017-021: Auth feedback: no attempt counts or lockout durations

- **Severity:** low (not a blocker). **Kind:** backend-missing. **Owner:** backend/product.
- **Observed:** 423 and 401 carry no counts/durations (DR-016).
- **Desired:** Keep omitted unless backend adds them.
- **Evidence:** `apps/user-portal/src/lib/auth-feedback.ts`.
- **Prerequisite:** None.
- **Acceptance criteria:** UI never invents numbers.
- **Tests:** Existing feedback tests.
- **Sequencing:** Low.
- **Existing tickets:** No card: deliberate safe omission until authoritative backend values exist.
- **Affected actions:** `AUTH-MESSAGES.show-remaining-attempts`, `AUTH-MESSAGES.show-lockout-duration`.

### <a id="gap-017-022"></a>GAP-017-022: Authentication BFF route ownership

- **Severity:** low (not a blocker). **Kind:** resolved-integration. **Owner:** frontend.
- **Status:** resolved by CAF-FE-025.
- **Observed:** User Portal email/password registration now routes the exact shared `signUp` operation through `POST /api/auth/registrations`; Google and passkey registration keep their dedicated routes. The unused Admin Portal Google BFF was removed because that portal has no Google sign-in UI; backend and User Portal Google capabilities remain.
- **Desired:** Complete: each retained authentication BFF has an intentional portal caller.
- **Evidence:** `apps/user-portal/src/lib/browser-api.ts`, `apps/user-portal/src/app/api/auth/registrations/route.ts`, `docs/architecture/09-authentication-and-session-management.md`.
- **Prerequisite:** None.
- **Acceptance criteria:** Met: ordinary registration has one exact BFF mapping and the unsupported Admin Portal route is removed without changing shared/User Portal Google authentication.
- **Tests:** Browser routing and registration BFF route tests; Admin Portal session/MFA regression tests.
- **Sequencing:** Low.
- **Existing tickets:** [CAF-FE-025 — Remove or adopt unused authentication BFF routes](https://trello.com/c/Hnl91kV3/46-caf-fe-025-remove-or-adopt-unused-authentication-bff-routes)
- **Affected actions:** `ADM-SIGN-IN.sign-in-with-google`, `AUTH-REGISTER.submit-registration`.

### <a id="gap-017-023"></a>GAP-017-023: Screen inventory backend/implementation fields and ticket numbering are stale

- **Severity:** low (not a blocker). **Kind:** docs. **Owner:** lead (shared docs).
- **Observed:** Admin screens marked backend 'Missing' though endpoints exist; compositions marked 'Missing' though implemented; USR-VERIFICATION/USR-PREFERENCES backend support stale; MKT-HOME lists a plan operation it no longer calls; roadmapTicket uses roadmap numbering (FE-UI-017 = Security) that collides with Trello numbering (FE-UI-017 = this mapping).
- **Desired:** Apply the patch proposal in api-contract-matrix.md.
- **Evidence:** `docs/design-system/screen-inventory.json`.
- **Prerequisite:** Reconcile with FE-UI-016 inventory edits.
- **Acceptance criteria:** Inventory backend fields agree with this matrix.
- **Tests:** JSON validation.
- **Sequencing:** Lead, after FE-UI-016 merges.
- **Existing tickets:** This PR (inventory/OKF/docs reconciliation after PR #56).
- **Affected actions:** none (cross-cutting).

### <a id="gap-017-024"></a>GAP-017-024: Email notifications: link existing catalog; no new deltas

- **Severity:** low (not a blocker). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** Backend `NotificationType` has 21 stable values. English and French registry rows/files exist for all 21; 20 have verified producers, with only legacy `SubscriptionInvoice` lacking one. `InvoiceIssued` and `InvoiceOverdue` remain design-only proposals. `Notifications:Email:UserPortalBaseUrl` and `AdminPortalBaseUrl` plus trusted link resolution are implemented in source, including development-only loopback HTTP; deployed values were not inspected. `ExportReady` covers audit CSV and customer/admin invoice/receipt PDFs without placing a presigned storage URL in the payload.
- **Desired:** Preserve the implemented BE-NOTIF work. Remaining BE-DS-008 decisions are the legacy/invoice notification contract, approved three-minute reset-code lifetime, broader product/legal opt-out policy, frontend preference controls, plain-text MIME output, template-version logging and real-client QA.
- **Evidence:** `docs/design-system/email-template-catalog.json`, `docs/design-system/email-notification-handoff.md`.
- **Prerequisite:** BE-DS-008.
- **Acceptance criteria:** No Next.js email transport.
- **Tests:** n/a
- **Sequencing:** Backend-led.
- **Existing tickets:** [BE-DS-008 — Review transactional email catalog and notification infrastructure gaps](https://trello.com/c/RTpBnO3B/45-be-ds-008-review-transactional-email-catalog-and-notification-infrastructure-gaps)
- **Affected actions:** `ADM-INVOICE-DETAIL.resend-invoice`, `USR-PREFERENCES.change-email-notifications`.

### <a id="gap-017-025"></a>GAP-017-025: Customer billing limitations (already documented)

- **Severity:** low (not a blocker). **Kind:** backend-missing. **Owner:** backend.
- **Observed:** The Bachs return-correlation subset is resolved: subscription-specific return URLs now carry `purchaseId`, and the frontend validates it for owner-scoped status recovery. Remaining limitations are no history filters/export, no purchaseId on history rows, and no upgrade/downgrade/proration/refund/resume/immediate cancel for customers.
- **Desired:** Keep unsupported product actions absent; configure public Bachs subscription success/cancel destinations per environment.
- **Evidence:** `docs/architecture/11-subscriptions-and-billing.md`.
- **Prerequisite:** Backend.
- **Acceptance criteria:** UI keeps unsupported actions absent; provider returns recover the same purchase without requiring browser storage and never infer payment state from the route.
- **Tests:** Billing unit/rendering tests and payment-return browser navigation tests.
- **Sequencing:** Backend-led.
- **Existing tickets:** [CAF-FE-007 — Implement subscription and billing user experience](https://trello.com/c/SnrHMj1K/8-caf-fe-007-implement-subscription-and-billing-user-experience)
- **Affected actions:** `USR-BILLING.cancel-at-period-end`, `USR-BILLING-HISTORY.filter-billing-history`, `USR-BILLING-HISTORY.export-billing-history`, `USR-BILLING-HISTORY.open-row-detail`.

### <a id="gap-017-027"></a>GAP-017-027: Password-reset request BFF body reveals whether the email exists

- **Severity:** medium (not a blocker). **Kind:** security. **Owner:** frontend (BFF).
- **Observed:** On a known email the BFF passes through the backend 202 body {message: 'If the account is eligible, a password reset OTP will be sent shortly.'} (PasswordResetsController.cs:49); on an unknown email it converts the backend 404 into 202 with its own fixed PASSWORD_RESET_ACCEPTED_MESSAGE 'If the account is eligible, a password reset code will be sent shortly.' (password-reset-bff.ts:20-21). Status codes match and on-screen copy is identical, but the HTTP bodies differ ('OTP' vs 'code'), so the response still enumerates accounts to anyone reading the network response. Raised as an open item by FE-UI-016.
- **Desired:** The request BFF always returns the fixed accepted message (never the backend body) for both outcomes; the completion BFF likewise returns fixed bodies.
- **Evidence:** `apps/user-portal/src/app/api/auth/password-resets/route.ts`, `apps/user-portal/src/lib/password-reset-bff.ts:20-21`, `src/BackendProjectTemplate.WebAPI/Features/Authentication/PasswordResets/PasswordResetsController.cs:49@1fcad50`.
- **Prerequisite:** None (independent of BE-DS-006, which removes the backend 404).
- **Acceptance criteria:** Known and unknown emails produce byte-identical 202 response bodies and the same headers from the BFF.
- **Tests:** BFF route test asserting identical bodies for backend 202 and backend 404.
- **Sequencing:** Small frontend fix; can ship before BE-DS-006.
- **Existing tickets:** [CAF-FE-026 — Make password-reset accepted responses non-enumerating](https://trello.com/c/F9dWgYAW/47-caf-fe-026-make-password-reset-accepted-responses-non-enumerating); [BE-DS-006 — Review and harden password-reset API contracts and security](https://trello.com/c/s9tsnAcK/43-be-ds-006-review-and-harden-password-reset-api-contracts-and-security)
- **Affected actions:** `AUTH-FORGOT-PASSWORD.request-reset-code`.

### <a id="gap-017-026"></a>GAP-017-026: Public contact form has no backend

- **Severity:** low (not a blocker). **Kind:** product. **Owner:** product.
- **Observed:** mailto only (DR-033).
- **Desired:** Keep mailto or add a backend contact endpoint with abuse controls.
- **Evidence:** `apps/public-portal/src/components/contact-form.tsx`.
- **Prerequisite:** Product decision.
- **Acceptance criteria:** Never claim a message was sent.
- **Tests:** n/a
- **Sequencing:** Low.
- **Existing tickets:** [CAF-FE-027 — Decide public contact form behavior](https://trello.com/c/NlDpmC2a/48-caf-fe-027-decide-public-contact-form-behavior)
- **Affected actions:** `MKT-CONTACT.submit-contact`.
