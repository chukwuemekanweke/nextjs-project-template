# Email notification handoff

[Design system index](README.md) · [Documentation index](../README.md)

Trello FE-UI-019. Implementation handoff for the 22 transactional email designs
at design revision `ad9386e`. The inventory and per-template content contracts
are in [`email-template-catalog.md`](./email-template-catalog.md) and
[`email-template-catalog.json`](./email-template-catalog.json). This document
covers ownership, the verified backend architecture, remaining gaps, security,
email-client compatibility, the password-reset OTP rules, preview policy and the
remaining backend work, tracked as
[BE-DS-008](https://trello.com/c/RTpBnO3B).

Evidence levels used below: **verified** = read in backend or design source
(paths given); **approved** = explicit product decision (which may or may not
have shipped; the current disposition is stated explicitly) (listed in the catalog's
[Decisions](./email-template-catalog.md#decisions)); **proposed** =
recommendation from this handoff, pending backend review; **unverified** = not
established from source; needs confirmation. Backend source
was re-read at `dotnet-core-project-template` `886954c8`. Historical findings
from the earlier `1fcad50` review are retained only where labelled historical.
No backend code was changed, no email was sent and no deployed environment
configuration was inspected for this reconciliation.

## Contents

- [1. Ownership](#1-ownership)
- [2. Verified backend architecture](#2-verified-backend-architecture)
- [3. Implemented reconciliation and remaining differences](#3-implemented-reconciliation-and-remaining-differences)
- [4. Historical findings and current disposition](#4-historical-findings-and-current-disposition)
- [5. Rendering, personalization and security requirements](#5-rendering-personalization-and-security-requirements)
- [6. Password-reset OTP](#6-password-reset-otp-correction-and-fe-ui-020-contract)
- [7. Email client compatibility](#7-email-client-compatibility)
- [8. Preview policy](#8-preview-policy)
- [9. Backend work-package disposition (BE-DS-008)](#9-backend-work-package-disposition-be-ds-008)
- [10. FE-UI-016 QA handoff](#10-fe-ui-016-qa-handoff)
- [11. FE-UI-017 API and integration gaps](#11-fe-ui-017-api-and-integration-gaps)
- [12. Decisions and open questions](#12-decisions-and-open-questions)

## 1. Ownership

The backend owns transactional email end to end: event triggering, notification
creation, content resolution, template storage and rendering, provider
credentials, delivery, retries and the delivery audit trail. The Next.js
applications own none of these. They:

- never render, send or preview production email, and never hold
  email-provider credentials;
- own only the screens a CTA lands on (for example `/security`, `/billing`,
  `/confirm-email`, the FE-UI-020 password-reset route) and keep those routes
  stable;
- treat this catalog as documentation. There is no frontend package for
  notification contracts, and none should be added: the backend
  `NotificationType` enum and producer payloads are authoritative.

## 2. Verified backend architecture

| Concern                       | Verified implementation                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Notification types            | `src/BackendProjectTemplate.Contracts/Commands/Notifications/NotificationType.cs`: 21 members, values 1–21. Values are persisted as integers and RabbitMQ serializes enum names, so they must not be renumbered or renamed.                                                                                                                                                |
| Notification creation         | Producers build `SendNotificationCommand(... EmailNotificationContent(To, Dictionary<string,string>, ...))` with `Language` and `StakeholderId`. Twenty types have verified producers; legacy `SubscriptionInvoice` (10) is the only registered type without one. Typed producer payload records map into the dictionary wire contract.                                    |
| Dispatch                      | `ICommandSender` (`Infrastructure/Messaging/CommandSender.cs`) writes to the outbox (`OutboxWriter`), supporting scheduled delivery; `RabbitMqOutboxMessageDispatcher` publishes to RabbitMQ.                                                                                                                                                                              |
| Consumption                   | `Consumer/Notifications/SendNotificationHandler.cs` (inbox de-duplication via `BaseMessageHandler` and `MessageInbox`) calls `IEmailNotificationService`. Non-email media throw.                                                                                                                                                                                           |
| Template lookup               | `Infrastructure/Notifications/EmailNotificationDispatcher.cs`: registry row `notifications.EmailNotificationTemplates` by type + language (subject + file name), seeded by `DatabaseMigrator/Scripts/PostDeploy/0001.template-seeder.postdeploy.sql`; HTML files under `Consumer/EmailTemplates/TemplateSets/{brandKey}/{language}/`, falling back to the `default` brand. |
| Rendering and personalization | `EmailTemplateRenderer` HTML-encodes text, permits backend-owned URL tokens only, rejects missing/malformed placeholders and CR/LF in subject/preheader, and localizes absolute dates/money. Tenant template files fall back file-by-file to the fixed `default` set.                                                                                                      |
| Branding and portal links     | `Notifications:Email:Brand` owns application-wide brand text. `UserPortalBaseUrl` and `AdminPortalBaseUrl` are validated HTTPS base URLs; `EmailPortalLinkResolver` builds a fixed allowlist of backend-owned action links. Development may explicitly allow HTTP only for loopback hosts; startup rejects that option elsewhere.                                          |
| Provider                      | Active `Provider` of type Email + `IEmailTransportProvider` by provider key; only `MailtrapEmailTransportProvider` is registered. HTML body only (`EmailDeliveryMessage.HtmlBody`).                                                                                                                                                                                        |
| Retries                       | Transient failures rethrow to the RabbitMQ consumer (`MaxRetryCount = 10` in `Consumer/ServiceCollectionExtensions.cs`). `NotificationConfigurationException` becomes `CannotProcessMessageNonTransientException` (no retry).                                                                                                                                              |
| Idempotency                   | `EmailNotificationLog` keyed by command `MessageId`; an already-sent log skips sending.                                                                                                                                                                                                                                                                                    |
| Delivery audit                | `Domain/Notifications/Entities/EmailNotificationLog.cs` (enqueued, sent, delivered, bounced/rejected, failure reasons, provider message id); Mailtrap webhooks → `EmailDeliveryWebhookReceived` → `EmailDeliveryWebhookReceivedHandler` update delivery status.                                                                                                            |
| Sensitive data                | Notification logs hash/obfuscate recipients and mask every payload value; telemetry uses bounded identifiers/types only. OTP commands also carry `DeliverBeforeUtc`, checked before dispatch and transport retries. OTP plaintext still crosses the outbox/broker/DLQ path and remains an operational retention concern.                                                   |

Target flow, matching the existing shape: domain event or application operation
→ producer handler builds `SendNotificationCommand` (outbox) → consumer
`SendNotificationHandler` → content resolution (shared branding + typed
payload) → template rendering (design layout) → `IEmailTransportProvider` →
retry on transient failure → `EmailNotificationLog` + delivery webhooks. The
proposals below extend this pipeline; none introduce a second one.

## 3. Implemented reconciliation and remaining differences

- **Implemented:** typed producer payloads map into the existing dictionary wire
  contract; shared formatters own localized absolute dates and currency values.
- **Implemented:** `Notifications:Email:Brand` and the trusted portal-link
  resolver centrally own brand text and action URLs. Payloads cannot override a
  trusted URL.
- **Implemented:** all 21 enum types have English and French seed rows and
  template files. French requests fall back to English if a tenant override is
  incomplete.
- **Implemented:** contextual encoding, fail-fast placeholder validation,
  bounded telemetry, delivery-time preferences, OTP deadlines and the current
  design-derived table layout.
- **Remaining:** legacy `SubscriptionInvoice` is registered but has no producer;
  the two design-only invoice notification proposals have no enum members. The
  approved three-minute password-reset OTP lifetime is still two minutes in
  source. Template version/hash logging and a plain-text MIME part remain
  unimplemented.

## 4. Historical findings and current disposition

The earlier `1fcad50` findings are resolved at backend `886954c8` unless an
outstanding item is named below:

1. **Resolved in source:** payload text and trusted URL placeholders are encoded;
   malformed or missing values fail closed.
2. **Resolved in source:** `SubscriptionRenewalReminder` and every other enum
   type have English and French registry rows and files.
3. **Resolved in source except type 10:** the former missing producers now exist.
   `SubscriptionInvoice` remains registered without a producer.
4. **Resolved in source for types 12–20:** the enum, templates and producers now
   exist. `InvoiceIssued` and `InvoiceOverdue` remain design-only proposals.
5. **Resolved in source:** backend templates use the hardened layout and trusted
   link resolver; empty payload-controlled links are not accepted.
6. **Resolved in source:** producers use typed, localized payloads and masked or
   parsed security context. Unsupported provider/rejection details are omitted.
7. **Resolved in source:** email dates are absolute and localized without a
   send-time relative suffix.
8. **Outstanding:** email remains HTML-only. PDFs are delivered through the
   private asynchronous export lifecycle and authenticated application links,
   not email attachments or presigned storage URLs.
9. **Outstanding operational risk:** OTP plaintext still crosses the outbox,
   broker, possible DLQ and backups. Expiry is enforced at authentication and
   immediately before delivery/retry, but retention policy is deployment-owned.

## 5. Rendering, personalization and security requirements

For the owning backend implementation (proposed requirements):

Portal URL support is implemented in source. `Notifications:Email:UserPortalBaseUrl`
and `Notifications:Email:AdminPortalBaseUrl` must be absolute HTTPS base URLs
without credentials, query or fragment. Development alone may set
`AllowLoopbackHttpPortalUrls` to permit loopback HTTP. `EmailPortalLinkResolver`
constructs only its fixed route allowlist and always overrides payload values.
This source capability is not evidence that any deployed environment supplies
the intended production origins; no deployed configuration was inspected.

- **Escaping:** HTML-encode every text value; attribute-encode URLs; never
  accept HTML from payloads. Subjects are plain text (strip CR/LF).
- **URLs:** build every CTA from configured portal base URLs plus a fixed path
  allowlist; https only; never from request headers or user input. No OTPs,
  tokens, session ids, emails or other personal data in query strings. Footer
  links (privacy, preferences) come from brand configuration and are omitted
  when not configured.
- **Missing data:** required variables keep today's fail-fast behaviour (throw,
  record on the log, alert); optional variables follow each catalog variable's
  `missing` field (omit the row/sentence/action). Never render empty
  `href`s or "undefined".
- **Dates and money:** absolute dates in UTC (or the recipient's zone, once
  stored), localized by `Language`; money formatted from decimal + ISO currency
  by one backend formatter; one currency convention per tenant (the design
  mixes `NGN 15,000.00` and `₦15,000.00`).
- **Sensitive data:** OTPs appear only in the body (not the subject, not a
  URL); keep the content obfuscator in step with new key names; no raw IPs,
  full user agents, document data or provider payloads in emails or logs;
  telemetry carries ids and types, never content.
- **Logs and observability:** keep `EmailNotificationLog` masked; add template
  version and failure category; alert on non-transient configuration failures
  (missing template/registry row), which today only mark the log as failed.
- **Retries:** transient provider errors retry (existing); configuration
  errors do not. Producers must be idempotent per business event (the renewal
  reminder already uses `MarkReminderSent`).
- **Opt-out (current backend policy):** only
  `SubscriptionRenewalReminder` and `UpcomingRenewal` are optional and consult
  `billingReminderEmails` at delivery time. Every other notification is
  mandatory. Only optional notices receive the backend-owned
  `EmailPreferencesUrl`; mandatory messages never imply they can be disabled.
  This is intentionally narrower than the original OD-20 product proposal
  pending product/legal approval for broader billing suppression.

## 6. Password-reset OTP (correction and FE-UI-020 contract)

The design `ResetPassword` email (`6-emails/EmailResetPassword*`,
`email-pages/live/ResetPassword.html`) is already OTP-based: heading "Reset your
password", the code in a monospace block, an expiry sentence and "Didn't ask
for this? Ignore this email. Your password won't change unless someone enters
this code." It has **no CTA**. Keep it that way: no "Reset password" link
button, and never place the code in a URL.

### Current backend behaviour (verified)

| Fact                    | Current behaviour                                                                                                                                                                                                       | Evidence                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Notification type       | `ResetPasswordOtp` = 3, template `ResetPassword.html`, en + fr registered                                                                                                                                               | `NotificationType.cs`; `0001.template-seeder.postdeploy.sql`                                                                                 |
| Trigger                 | Request handler sends `ResetPasswordCommand` only when the email belongs to a user; the consumer generates the code and sends the email                                                                                 | `Application/Authentication/Features/RequestPasswordReset/RequestPasswordResetHandler.cs`; `Consumer/Authentication/ResetPasswordHandler.cs` |
| Code                    | 6 characters, numeric (`characterLength: 6, isAlphaNumeric: false`), cryptographic RNG                                                                                                                                  | `ResetPasswordHandler.cs`; `Infrastructure/Authentication/TwoFactorOtpService.cs`                                                            |
| Expiry                  | 2 minutes from issue (`OtpIntent.PasswordReset => TimeSpan.FromMinutes(2)`); the cache entry expires with it                                                                                                            | `TwoFactorOtpService.ResolveLifetime`                                                                                                        |
| Re-request while active | No new code and no email while an unexpired reset code exists                                                                                                                                                           | `ResetPasswordHandler` (`OtpExistsAsync` early return)                                                                                       |
| Attempts                | 5 failed validations remove the code; a correct code is single-use (removed on success)                                                                                                                                 | `TwoFactorOtpService.ValidateOtpAsync`, `ResolveMaxFailedAttempts`                                                                           |
| Validation input        | `Trim().ToUpperInvariant()`; inner spaces are **not** removed                                                                                                                                                           | `ValidateOtpAsync`                                                                                                                           |
| Completion outcomes     | `UserNotFound`; `InvalidOtp` (one outcome for wrong, expired, used or exhausted codes); `ValidationFailed` (password policy, checked after the code is consumed); `Success` revokes **all** sessions (`RevokeAllAsync`) | `Application/Authentication/Features/CompletePasswordReset/CompletePasswordResetHandler.cs`                                                  |
| Success notification    | Sent after successful reset completion and all-session revocation through `UserPasswordResetCompletedHandler`                                                                                                           | `UserPasswordResetCompletedHandler.cs`; `PasswordResetSuccessfulPayload.cs`                                                                  |
| Payload                 | `FirstName`, `OtpCode`, `OtpExpiresAtUtc` (localized absolute UTC time; no relative suffix)                                                                                                                             | `ResetPasswordHandler.cs`; `ResetPasswordOtpPayload.cs`; `EmailValueFormatter.cs`                                                            |
| Logging                 | `OtpCode` is masked in `EmailNotificationLog` (key contains `otp`); telemetry event `PasswordResetOtpSent` carries no code                                                                                              | `NotificationContentObfuscator.cs`; `ResetPasswordHandler.cs`                                                                                |

### Changes for BE-DS-008

- **Approved ([OD-19](./discrepancy-register.md#open-decisions)):** the
  reset-code lifetime becomes 3 minutes. Until that ships, 2 minutes is the
  real lifetime.
- **Approved ([OD-18](./discrepancy-register.md#open-decisions)):**
  `PasswordResetSuccessful` is only for a completed reset; an in-session
  password change sends `SecuritySettingChanged`. `ChangePasswordHandler`
  already publishes `UserSecurityActivityOccurred` (`password_changed`) and
  reset completion publishes no security activity, so the two cannot
  double-send.
- **Implemented:** `PasswordResetSuccessful` is produced after reset completion;
  its design copy about session revocation matches `RevokeAllAsync`.
- **Proposed template contract (`ResetPasswordOtp`):** `OtpCode` (required,
  secret, 6 digits, displayed grouped `629 044`); `OtpExpiresAtUtc` (required,
  absolute time only, no relative phrase); `FirstName` (optional; greeting
  without a name when absent); drop `LastName`. The subject stays code-free
  ("Your Template password reset code"). Render the backend's
  `OtpExpiresAtUtc`, never a hardcoded duration; the design's `11:30 UTC` is
  sample data.

### Frontend implications (FE-UI-020)

- Strip whitespace inside the entered code before submitting; the email shows
  it grouped and the backend does not remove inner spaces.
- While a code is active, "resend" sends nothing; the UI must not promise a new
  email, and expiry copy must not state a duration the backend does not return.
- After 5 wrong codes the code is gone; the user must request a new one.
- Never log or persist the entered code; use synthetic codes in fixtures.

## 7. Email client compatibility

Reviewed by **source inspection** of `email-pages/live/*.html`. No client
rendering (Litmus/Email on Acid or real inboxes) was performed; actual
compatibility is **unverified** and belongs to the owning backend
implementation (BE-NOTIF-01) and FE-UI-016 visual QA of the design source only.

| Check           | Finding in `live/` (source inspection)                                                                             | Requirement for production                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Layout          | Nested `role="presentation"` tables, 600px max-width card, inline styles, `bgcolor` fallbacks                      | Keep; verify Outlook desktop (Word engine) honours `max-width` (needs a fixed-width MSO wrapper)                   |
| Responsive      | One `@media (max-width:480px)` block reducing padding, heading and code size                                       | Gmail apps without media-query support must still read well at 600px scaled                                        |
| Dark mode       | `color-scheme` meta, `@media (prefers-color-scheme: dark)` and `[data-ogsc]` overrides                             | Test Apple Mail, iOS, Outlook.com and Gmail forced inversion; check OTP and pill contrast after inversion          |
| Fonts           | Google Fonts `<link>` (Outfit, JetBrains Mono) with Helvetica/Arial and Menlo/Consolas fallbacks                   | Many clients ignore web fonts; fallbacks must be acceptable; consider dropping the remote font request             |
| Logo / images   | No images: text "T" mark in a coloured cell                                                                        | Survives image blocking; if a real logo image is added, give it `alt`, width/height and keep a text fallback       |
| Buttons         | `<a>` with padding inside a coloured `td`, `border-radius`                                                         | No VML/MSO fallback: Outlook desktop shows square corners and a reduced hit area; add a bulletproof button pattern |
| OTP readability | Monospace 34px (28px mobile), letter-spacing, grouped `3+3`                                                        | Plain-text part must show the code; ensure copy/paste yields digits only or the frontend strips spaces             |
| Long text       | No explicit `word-break` for long names, references or emails                                                      | Add wrapping for user-supplied values                                                                              |
| Contrast        | Light/dark token pairs from the design system                                                                      | Re-check after client dark-mode transforms                                                                         |
| Accessibility   | `lang="en"`, `<h1>`, presentation tables, descriptive link text ("Review active sessions"); hidden preheader `div` | Set `lang` per `Language`; keep link text meaningful; title = subject                                              |
| Plain text      | None in the design; none in the backend (`HtmlBody` only)                                                          | Generate a plain-text alternative for every type                                                                   |
| Footer          | Sample `[Organization name]`, `support@example.com`, "Email preferences" and "Privacy" links (`href="#"`)          | Brand configuration; preferences link only on billing emails once BE-NOTIF-08 exists; never on security mail       |

## 8. Preview policy

No new preview tooling is needed. The design repository's
`email-pages/index.html` gallery (live HTML plus four locked views per template)
is the preview for design and QA. If a developer preview is ever justified, keep
it isolated and developer-only: synthetic fixtures, no sending path, no
production data or secrets, and no public production route. Production
rendering stays in the backend, and email templates are not duplicated into
Storybook.

## 9. Backend work-package disposition (BE-DS-008)

The packages below were the proposed scopes for
[BE-DS-008](https://trello.com/c/RTpBnO3B), grouped by backend ownership. They
are retained to preserve the original design intent; they are not separate
tickets and are not a current missing-work list.

At `886954c8`, BE-NOTIF-01, 02, 03, 04, 05, 06 and the server-side policy
portion of 08 are implemented. The detailed scopes below are retained as
historical design intent; they are not current missing-work lists. Remaining
work is limited to the explicit exceptions above: legacy/invoice notification
decisions (07), the approved-but-unimplemented three-minute reset lifetime,
broader product/legal preference policy, frontend preference controls, template
version logging, plain-text MIME output and real-client QA.

### BE-NOTIF-01 — Notification rendering hardening and design layout

- **Objective:** make the existing pipeline safe and design-aligned before
  adding types.
- **Context:** `EmailNotificationDispatcher`, `BaseTemplate.html`,
  `0001.template-seeder.postdeploy.sql`, `DateTimeFormatter`.
- **Types:** all; fixes `SubscriptionRenewalReminder` registration.
- **Scope:** HTML/attribute escaping of values; design base layout (header,
  card, footer, dark-mode rules, bulletproof button, plain-text part); branding
  variables from tenant configuration; remove imgur logo and empty
  "Unsubscribe"; seed type 11 (en, fr); absolute-only date formatting; money
  formatter; template version on the log; language fallback policy; alert on
  non-transient failures.
- **Security:** escaping, URL allowlist, obfuscator coverage for new keys.
- **Acceptance:** a value containing `<script>` renders as text; type 11 sends
  in en and fr; every template renders with the shared layout and a plain-text
  part; log rows carry the template version.
- **Testing:** dispatcher unit tests (escaping, missing key, malformed token,
  fallback), integration test per registered type with synthetic data, client
  rendering check (Outlook desktop, Gmail web/app, Apple Mail, Outlook.com).
- **Dependencies:** none.

### BE-NOTIF-02 — Authentication and security notifications

- **Objective:** complete and align account, authentication and security email.
- **Context:** `Consumer/Authentication/*`, `CompletePasswordResetHandler`,
  `ChangePasswordHandler`, `UserSecurityActivityOccurredHandler`,
  `SecurityActivity`.
- **Types:** `AccountCreated`, `EmailConfirmationOtp`,
  `EmailConfirmationFollowUp`, `ResetPasswordOtp`, `PasswordResetSuccessful`,
  `SignInSuccessful`, `AccountLocked`, new `SecuritySettingChanged` (12,
  proposed value; append, never renumber).
- **Triggers:** `UserEmailConfirmed` → `AccountCreated` (approved; produce it
  from the existing `UserEmailConfirmedHandler` consumer); scheduled follow-up
  while unconfirmed; successful reset completion → `PasswordResetSuccessful`;
  `UserSecurityActivityOccurred` → `SecuritySettingChanged`, including
  in-session `password_changed` (OD-18).
- **Reset-code lifetime:** change `OtpIntent.PasswordReset` in
  `TwoFactorOtpService.ResolveLifetime` from 2 to 3 minutes (approved, OD-19),
  with its unit test.
- **Payloads:** per the catalog: drop `LastName` and `VerifyUrl`; masked IP,
  device, location, method and time for security emails; absolute expiry; CTA
  URLs from configuration.
- **Security:** no OTP in subject or URL; `ConfirmEmail` subject made code-free
  ("Your Template confirmation code", approved, DR-142); no recovery codes or
  secrets.
- **Acceptance:** each trigger produces exactly one email per event; reset
  success email only after completion; design copy and variables match the
  catalog.
- **Testing:** consumer integration tests per trigger (existing
  `WhenHandling*` pattern), idempotency on redelivery.
- **Dependencies:** BE-NOTIF-01.

### BE-NOTIF-03 — Subscription lifecycle notifications

- **Types:** `SubscriptionActivated`, `SubscriptionAllocated`,
  `SubscriptionCancelled`, `TrialExpired`, `UpcomingRenewal` (new types for the
  proposed ones), payload enrichment of `SubscriptionRenewalReminder`.
- **Triggers:** `ActivateSubscriptionHandler`; `SubscriptionAllocated` when the
  allocation becomes active (approved): in `AllocateSubscriptionHandler` for an
  immediate start, in `ActivateAllocatedSubscriptionHandler` for a future-dated
  one, never at scheduling time; the three cancellation features,
  `ExpireSubscriptionHandler` (Trial source), a new scheduled pre-renewal
  command.
- **Payloads:** plan name and interval, period dates, auto-renew state, amounts
  with currency, customer-safe reference (not the subscription GUID).
- **Acceptance / testing:** one email per lifecycle transition; scheduled
  commands cancelled or ignored when the state changes (pattern of
  `SendSubscriptionRenewalReminderHandler` guards).
- **Dependencies:** BE-NOTIF-01; product decisions on renewal lead time and
  trial data retention.

### BE-NOTIF-04 — Payment and wallet notifications

- **Types:** `WalletTopUpSucceeded`, `PaymentFailed` (new).
- **Triggers:** `CreditWalletHandler` after commit; `UnsuccessfulPaymentConcluded`
  for user-initiated payments.
- **Payloads:** amount + currency, merchant reference, provider display name,
  time; new balance only once the wallet read model exists; customer-safe
  failure reason; copy varies by `PaymentStatus` (an uncredited underpayment is
  not "not charged").
- **Dependencies:** BE-NOTIF-01; wallet read model (BE-DS-005) for balance;
  receipts (BE-NOTIF-07) for the receipt link.

### BE-NOTIF-05 — KYC notifications

- **Types:** `KycVerified`, `KycRejected` (new).
- **Triggers:** consume `StakeholderKycVerified`; publish a new
  `StakeholderKycRejected` on the Rejected transition (`KycVerification`).
- **Security:** customer-safe reason mapping only; no document or provider data.
- **Dependencies:** BE-NOTIF-01; retry policy decision.

### BE-NOTIF-06 — Administrator access notification

- **Type:** `AdminRoleChanged` (new).
- **Trigger:** committed role assignment/removal (`AdminUserRoleAdministration`,
  audited by `AdminUserMutationExecutor`); publish an event rather than sending
  from the persistence layer.
- **Payload:** role name, change kind, optional actor display name, permission
  summary, admin portal URL from configuration.
- **Dependencies:** BE-NOTIF-01; OD-14 (admin MFA wording).

### BE-NOTIF-07 — Invoice and receipt notifications

- **Types:** `SubscriptionInvoice` (receipt design), `InvoiceIssued`,
  `InvoiceOverdue`. Proposed, pending backend review: rename
  `SubscriptionInvoice` to `SubscriptionReceipt` (value 10 unchanged, with
  `Invoice.html` and its seed rows renamed), since the design is a receipt and
  real invoices get their own types.
- **Context:** invoice and receipt reads and backend asynchronous PDFs now exist,
  but this legacy notification has no producer. Financial-document PDF
  completion uses `ExportReady`; its frontend request flow is separately pending.
  Numbering and tax come only from the authoritative document model.
- **Scope:** decide whether the legacy receipt email is still needed; any future
  invoice-issued or overdue email needs an explicit notification type, producer,
  authenticated document link and transport decision.
- **Dependencies:** product notification decision and BE-NOTIF-01; frontend PDF
  integration remains https://trello.com/c/zDdrGsHW.

### BE-NOTIF-08 — Billing email preferences

- **Objective:** implement the approved opt-out rule (OD-20): billing emails
  optional, everything else mandatory.
- **Context:** no email-preference storage or API exists
  ([DR-051](./discrepancy-register.md#dr-051)); the user portal Preferences
  screen has non-working notification controls (DR-090).
- **Types:** opt-out allowed for categories `subscriptions`, `invoices`,
  `payments`, `wallet`; never for `security`, `authentication`, `account` or
  `kyc`.
- **Scope:** per-user preference storage and owner-scoped read/update API; a
  preference check in the dispatch path before rendering (skipped emails logged
  as suppressed, not failed); `EmailPreferencesUrl` in the footer and a
  one-click `List-Unsubscribe` / `List-Unsubscribe-Post` header on optional
  emails only.
- **Security:** the category-to-optional mapping is server-owned, so a client
  cannot opt out of a security email; unsubscribe links use signed, expiring,
  single-purpose tokens that grant no other access.
- **Acceptance:** an opted-out user receives no billing email of that category
  and still receives every security email; mandatory emails have no
  unsubscribe header or link.
- **Testing:** dispatcher tests for suppressed vs mandatory types; API tests
  for owner scoping; token tamper and expiry tests.
- **Dependencies:** BE-NOTIF-01; a frontend follow-up to wire the user portal
  Preferences notification controls (DR-090).

## 10. FE-UI-016 QA handoff

- Visual QA covers the design source only: compare `6-emails/` and
  `email-pages/screens/` (identical apart from preview background) for the 22
  templates; do not add them to the portal visual suites or count them as
  screens.
- Check the design issues already registered: OTP in the `ConfirmEmail`
  subject (DR-142), sample/claim copy (DR-143), mixed currency notation, footer
  placeholders.
- Client rendering QA belongs to the backend implementation (BE-NOTIF-01) with
  real email clients; no frontend evidence exists.

## 11. FE-UI-017 API and integration gaps

No frontend API change is needed for email. Integration points the frontend
must keep stable because emails link to them:

| Email CTA destination   | Route                                     | Status                                                                                    |
| ----------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- |
| Dashboard               | user portal `/dashboard`                  | exists                                                                                    |
| Billing / plans         | user portal `/billing`                    | exists                                                                                    |
| Security / sessions     | user portal `/security`                   | exists                                                                                    |
| Email confirmation      | user portal `/confirm-email`              | exists; needs its session cookie                                                          |
| Password reset entry    | user portal `/forgot-password`            | FE-UI-020                                                                                 |
| Receipt / invoice views | user `/billing/{invoices\|receipts}/[id]` | live owner-scoped reads; browser print is live; PDF request/redemption UI remains pending |
| Identity verification   | user `/verification`                      | live                                                                                      |
| Wallet                  | none                                      | no published route; trusted resolver currently falls back to `/dashboard`                 |
| Admin portal            | admin portal `/`                          | exists                                                                                    |

The backend supports and validates `Notifications:Email:UserPortalBaseUrl` and
`AdminPortalBaseUrl` in source. That does not prove a deployed environment has
the intended values. The stakeholder preferences API exposes the single
`billingReminderEmails` setting; the frontend notification-controls follow-up
remains separate.

## 12. Decisions and open questions

Approved and proposed decisions are listed once, in the catalog's
[Decisions](./email-template-catalog.md#decisions) table (structured in the
JSON `decisions` list). Remaining questions are each template's
`openQuestions` in the JSON; they are deferred to the BE-DS-008 API
integration.
