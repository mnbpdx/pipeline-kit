> Rules only; keep additions short. Settings live in `.pipeline.yml`. Label meanings live in `.github/labels.yml`.

## Flow

issue -> `planned` -> PR into `__DEFAULT_BRANCH__` -> soak -> merge -> release PR into `__RELEASE_BRANCH__`.
Asked "what's next" or "plan #N": pick the clearest open issue and write a plan comment (scope, files, tests, docs), then label it `planned`. Unclear: ask 1-3 questions and label it `human`. Asked "build what's ready" or "do #N": build one `planned` issue.

## Branches and PRs

- Never push to `__DEFAULT_BRANCH__` or `__RELEASE_BRANCH__`. Work on a feature branch (cloud sessions: their `claude/*` branch, in place). PRs use base `__DEFAULT_BRANCH__`.
- Bring the base in with `git merge origin/__DEFAULT_BRANCH__`. Never rebase or force-push.
- Claim an issue by labeling it `in-progress` first. A claim with no open PR and no activity for 24h is dead; remove it.
- Issue labeled `review-before-merge`: give its PR `review-before-merge` and `human` too, and say the owner wants a look at the preview first.
- Before opening a PR: run the `verify` commands, run `/code-review` (say "skipped, tiny diff" if under ~15 lines), fill `.github/pull_request_template.md` (including `Closes #N`).
- UI changes: attach screenshots of the preview as `[label](url)` links in a PR comment, then re-read the comment to check no link is wrapped in backticks.
- Then let the PR keep itself green: subscribe to its activity (cloud auto-fix) and fix failing checks and review comments.
- Cloud sessions may block GitHub GraphQL: use `gh api` REST or the GitHub MCP tools.

## Labels

- **Skip** issues labeled `icebox`, `epic`, `human`, `in-progress` (and `planned` when planning).
- `human`: waiting on the owner. Question in the latest comment, to-dos as a checklist in the body. Only the owner's explicit word removes it.
- **Bugs need a repro or a certain cause.** Otherwise label `icebox` and say what was tried.

## Risk and merging

- `risk.yml` labels every PR `risk:low` or `risk:high` from `.pipeline.yml`. It only escalates; CI, agent config, this file and `.pipeline.yml` are always high.
- `soak-merge.yml` merges a PR on its own only if it is `risk:low`, not a draft, not `mobile`, `human` or `review-before-merge`, all checks are green, and it has soaked `soak_hours`. A push or undraft restarts the clock; draft = hold, close = cancel.
- `risk:high` waits for the owner. Agents never merge it.
- If GitHub can't require status checks here (private repo, free plan), never merge, or ask the owner to merge, with red or missing checks.
- Tuning: "should have checked with me" adds a glob to `risk.high`; "didn't need to ask" adds a `risk.low` carve-out. Both edit `.pipeline.yml`.
- **Kill switch:** any open issue or PR labeled `autonomy-paused` stops every autonomous action. `bin/autonomy-paused` prints `running` or `paused`; anything but `running` means paused. First step of any scheduled run. Keep issue `kill_switch_issue` open and never put `Closes` for it in a PR.
- Workflows, `.pipeline.yml` and this file change only with the owner's explicit OK.

## Releases

Only when the owner asks. Bump `release.version_file`, write plain-English notes (New / Improved / Fixed) to `release.notes_file`, merge that PR, then open `__DEFAULT_BRANCH__` -> `__RELEASE_BRANCH__` and merge it when CI is green. `release.yml` creates the tag and GitHub release. If the auto-release module is installed it stays a dry run until the owner sets `RELEASE_ENABLED=true`; never set it yourself.
