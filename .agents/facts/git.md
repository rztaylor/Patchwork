# Git

- Remote: `origin` at https://github.com/rztaylor/Patchwork (public). Default branch `main`.
- Change work on a feature branch named for the ticket, for example `PAT-12-focus-drag`; open a pull request. Start the PR title with the ticket id.
- Commits are focused on one coherent change. Stage docs, facts and changelog updates with the change they explain.
- `main` is protected by a ruleset: pull request required, no force pushes or deletions, conversations resolved, branch deleted on merge. Required status check: `test` (the CI job). No required approvals while the repository has a single contributor.
- Never commit: `main.js`, `node_modules`, `test-vault/debug-*`, `data.json`, vault `workspace*.json`.
