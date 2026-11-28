---
name: implement
description: Implement the oldest planned issue and open a PR into the default branch.
---

Read `.pipeline.yml` and `AGENTS.md` first. Cloud sessions use their own checkout and `claude/*` branch in place: no worktrees. GitHub GraphQL may be blocked, so use `gh api` REST or the GitHub MCP tools.

1. **Pick.** `$ARGUMENTS` as an issue number (it must still be `planned` with no skip label, else say so and stop), or the oldest open `planned` issue with no skip label.
2. **Claim it first:** add `in-progress` before any other work.
3. **Sync:** `git fetch origin && git merge origin/<default_branch>` into your branch (never rebase or force-push).
4. **Build.** AGENTS.md may add project-specific steps (migrations, evidence, conventions): follow them. Follow the plan comment (it wins over the body); with no plan, the title and body are the spec. If a feedback screenshot is linked, download and view it first. Update docs in the same PR when behavior changes.
5. **Verify and review** per AGENTS.md § Before opening a PR: run the `verify` commands from `.pipeline.yml`, run `/code-review` in fresh context, run `node .github/scripts/risk-tier.cjs`.
6. **Open the PR** with the REST API or the MCP `create_pull_request`: base `<default_branch>` set explicitly, body built from `.github/pull_request_template.md` (`Closes #N`), assigned to the requester. Label `mobile` if it needs a real device.
   - **Diff matches `ui_globs` and `preview` is not `none`:** screenshots are required however small the change. Post them as a PR comment (intro sentence plus `- [label](url)` links), then re-read the raw comment and repair any link wrapped in backticks. If impossible, open a **draft**, say why under Testing, label `human`.
   - **Issue labeled `review-before-merge`:** label the PR `review-before-merge` and `human` so `/ship` never merges it; say in the body it's held for the owner's look.
   - **`modules.discord_preview` is true** and the PR has a preview URL: post `Preview ready for #N (short name): <url>` to `$DISCORD_PREVIEW_WEBHOOK_URL` with curl. Never print the URL; skip silently if unset.
7. **Stop** after the PR is open. One issue per run. Don't wait on CI; subscribe to PR activity if the session supports it.
