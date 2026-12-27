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

Install Chromium with `pnpm --filter @template/ui-core exec playwright install chromium`. Use `pnpm test:component` for browser tests, `pnpm workbench` for Storybook and `pnpm workbench:build` for the static build. Run targeted visual tests with `pnpm test:visual` and a story filter. Review differences before updating snapshots. The legacy Admin QA capture suite needs access to its external output directory. See [visual verification](design-system/verification-strategy.md).

[Documentation index](README.md)
