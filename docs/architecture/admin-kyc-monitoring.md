# Admin KYC monitoring

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-009 publishes `/kyc` and `/kyc/[verificationId]` as read-only Admin
Portal monitoring routes. Browser requests use narrow same-origin BFF handlers,
which reuse the existing cookie session, tenant context, refresh coordination,
forwarded headers, normalized errors, and `no-store` server client.

The backend exposes `GET /api/v1/admin/kyc`, `/summary`, and
`/{verificationId}` under `kyc.read`. The list uses opaque cursors and supports
status, provider, provider status/reference, search, started timestamp range,
tenant and stakeholder filters. Production exposes search, status, UTC period
and cursor navigation; provider selection stays disabled because no
authoritative provider option catalogue is returned.

Summary semantics are attempts, not stakeholders: Pending and InProgress are
current counts, while Rejected is a rolling seven-day UTC count. The API does
not return Verified or Failed totals, so those figures are unavailable rather
than calculated from the current page.

Detail shows internal status, provider status and references, stakeholder
identity, timestamps and safely correlated callback history. The backend does
not return stakeholder email, previous attempts, manual decisions, or a
provider-refresh operation. Those fields and controls remain unavailable.
Unknown future internal statuses map to `unknown`.
