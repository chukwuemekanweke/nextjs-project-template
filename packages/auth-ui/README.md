# `@template/auth-ui`

Presentational authentication UI shared by the User Portal and Admin Portal.

- `TwoFactorSetupDialog`: three-step authenticator setup (explain, scan the QR code or enter the key and verify a six-digit code, save the one-time recovery codes). The caller passes the intro copy, an optional title and the `onVerify` handler, which resolves to a safe error message or `undefined`.
- `RecoveryCodesPanel`: one-time recovery codes with copy, download and an "I have saved my recovery codes" confirmation.
- `setupDialogReducer` and helpers: the step state, the six-digit `enrollmentSchema`, setup-key grouping and the download contents.

The setup key and recovery codes live only in React state: never in a URL, storage, logs or the query cache. Backend calls, error copy, navigation and what happens after setup stay in each application.
