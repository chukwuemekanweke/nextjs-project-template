## Git workflow automation

[Documentation index](README.md) · [Project overview](../README.md)

The Windows PowerShell workflow command automates branch creation, validation,
AI-assisted commit and pull-request drafting, publishing, and returning to an
updated `main` after merge. It requires Git, GitHub CLI (`gh`), and an installed
and authenticated Codex CLI. On Windows, the workflow selects a Codex executable
that has its matching sandbox helper, including the version bundled with the
Codex VS Code extension.

This repository publishes through the `chukwuemekanweke` GitHub account without
switching the globally active `gh` login. Git pushes use the
`github-chukwuemekanweke` SSH host alias. Pull-request commands read the
account-specific token from an encrypted local credential and verify the account
before doing any remote work.

Configure the SSH alias in `%USERPROFILE%\.ssh\config`:

```sshconfig
Host github-chukwuemekanweke
    HostName github.com
    User git
    IdentityFile ~/.ssh/id_ed25519_chukwuemekanweke
    IdentitiesOnly yes
```

Save the PAT once after cloning the repository:

```powershell
.\scripts\git-workflow.ps1 setup-auth
```

The command validates the account before saving the credential under
`%LOCALAPPDATA%\FrontendProjectTemplate`. Windows encrypts the token for the
current user on the current computer, so it is loaded automatically on later
workflow runs. `CHUKWUEMEKANWEKE_GITHUB_TOKEN` remains available as a temporary
override for the current shell. Do not add the private key, token, or encrypted
credential file to this repository.

Start a feature branch from the latest `origin/main`. The feature branch is
created without an upstream so a later plain `git push` cannot target `main`:

```powershell
.\scripts\git-workflow.ps1 start -Epic 12 -Feature 34 -Label "user-profile"
```

You can also supply an existing naming convention directly, either by name or
as the second positional argument:

```powershell
.\scripts\git-workflow.ps1 start -Branch "feature/user-profile"
.\scripts\git-workflow.ps1 start "feature/user-profile"
```

After making changes, stage only the intended files and publish them:

```powershell
git add apps/user-portal packages/api-react
git diff --cached
.\scripts\git-workflow.ps1 publish
```

`publish` runs lint, type checking, and tests. Codex then inspects a disposable
Git worktree containing the branch history and staged diff, and drafts a
Conventional Commit message, PR title, and completed
`.github/pull_request_template.md`. The temporary worktree is removed before the
command pauses for approval of the commit message and again for editing or
approval of the PR. PRs are drafts by default; pass `-Ready` to create a
ready-for-review PR, or `-SkipChecks` only when the checks have already been run
separately.
If a push or PR creation is interrupted, run `publish` again; with no staged
changes, it resumes PR creation from the commits already on the feature branch.
If those commits are already present on `origin/main`, `publish` lists the
commits and changed files, then exits successfully because there is no remaining
branch difference from which GitHub can create a PR.

Once GitHub reports the current branch's PR as merged, update `main` with:

```powershell
.\scripts\git-workflow.ps1 finish
```

The local feature branch is deliberately preserved. Use `status` for Git and PR
status, or `check` to run the repository validation suite without publishing.

## Documentation and Mermaid diagrams

- Use fenced `mermaid` code blocks and syntax supported by GitHub's Markdown renderer. Keep participant and node identifiers simple, put human-readable text in labels, and escape reserved characters when needed (for example, `#59;` for a literal semicolon in sequence-diagram text).
- Prefer Mermaid's standard styling so diagrams remain legible in GitHub's light and dark themes. Avoid hard-coded theme colours and renderer-specific directives.
- Preserve the architecture represented by a diagram: request order, endpoints, trust boundaries, token and cookie ownership, and success or failure branches must match current source.
- Before publishing, validate every added or changed diagram with a GitHub-compatible Mermaid parser, render it locally, and inspect it in light and dark themes. Check the rendered GitHub page when access permits.
- Check relative documentation links, image paths, meaningful image alternative text, and table-of-contents anchors. When adding a significant page, update the relevant index; when extending the numbered architecture series, maintain its previous and next links.

For syntax and renderer constraints, see the [Mermaid documentation](https://mermaid.js.org/intro/) and [GitHub diagram documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams).

For Mermaid documentation changes, complete this lightweight validation workflow:

1. Validate Markdown formatting.
2. Parse every added or modified Mermaid block.
3. Render and visually inspect the affected diagrams.
4. Check documentation links and heading anchors.
5. Confirm the rendered GitHub page where possible.

[Documentation index](README.md)
