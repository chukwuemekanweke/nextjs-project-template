# Testing and Storybook

## Workspace Commands

| Command             | Purpose                                       |
| ------------------- | --------------------------------------------- |
| `pnpm dev`          | Run all application development servers       |
| `pnpm build`        | Create production builds for all applications |
| `pnpm lint`         | Run the shared ESLint rules                   |
| `pnpm typecheck`    | Run strict TypeScript checks                  |
| `pnpm test`         | Run each application's test suite             |
| `pnpm sync:openapi` | Refresh the OpenAPI reference document        |
| `pnpm format`       | Format supported files with Prettier          |
| `pnpm format:check` | Verify formatting without changing files      |

Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` in order. Set up the [local environment](getting-started.md) before building.

## Testing Layers

| Testing layer              | Purpose                                                                |
| -------------------------- | ---------------------------------------------------------------------- |
| Unit and application tests | Validate business logic, view behavior, and application functionality. |
| Component tests            | Validate component interaction, accessibility, and browser behavior.   |
| Visual regression tests    | Detect unintended changes to shared UI rendering.                      |
| Storybook                  | Develop, inspect, and demonstrate reusable UI components.              |

Use these commands from the repository root:

```bash
pnpm test
pnpm test:component
pnpm test:visual
pnpm workbench
pnpm workbench:build
```

Component and visual tests use Playwright Chromium. Install the browser before running them:

```bash
pnpm --filter @template/ui-core exec playwright install chromium
```

Platform dependencies may also be required, especially on Linux. Follow the supported Playwright installation guidance for the host platform and the repository's [visual verification strategy](design-system/verification-strategy.md).

## Visual Regression Tests

The committed screenshot baselines are Windows/Chromium-specific and their filenames end in `-chromium-win32.png`. Linux and macOS runs can report missing platform-specific baselines or genuine rendering differences; Linux/Docker baselines are not currently established. Investigate missing baselines and mismatches instead of accepting them automatically. Do not replace the Windows baselines merely to make another operating system pass. The [visual verification strategy](design-system/verification-strategy.md) is the authoritative reference for the current matrix and limitations.

Run a concrete subset by passing the existing file and test-name filter through the root script:

```bash
pnpm test:visual dashboard-shell.visual.test.tsx -t "account menu open"
```

Update snapshots only for an intentional, reviewed UI change:

```bash
pnpm test:visual -u
pnpm test:visual dashboard-shell.visual.test.tsx -t "account menu open" -u
```

Review every screenshot difference before committing an updated baseline. A failed visual test alone is not a reason to update snapshots.

## CI Coverage

The current CI verification runs the Node-based `pnpm test` suites with lint, type checking, and builds. Component browser tests, visual regression tests, and the Storybook build are local checks and are not mandatory CI gates yet. Automated browser journey coverage is also not implemented. Do not treat the legacy Admin QA capture evidence as an automated end-to-end suite; see the verification strategy for its scope.

[Documentation index](README.md)
