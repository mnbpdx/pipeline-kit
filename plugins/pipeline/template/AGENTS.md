<!-- pipeline-kit:core begin 0.8.2 -->
<!-- Managed by pipeline-kit: `init --upgrade` rewrites only this block. Put project rules below the end marker. -->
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
- Preview ping: if `bin/notify-preview` exists, after opening or updating a PR with a UI change the owner should see, run `bin/notify-preview <N> "<short feature name>"` (skips itself when unconfigured). Hold such a PR as a draft when the owner wants to try it first.
- Update the repo's docs (README, architecture and user help, whatever the project section names) in the same PR as the change. Changed a skill under `plugins/`: bump that plugin's `version`.
- UI works in Chrome, Safari, Firefox and mobile browsers. Flag an API only one engine has, and give a fallback.
- Cloud sessions may block GitHub GraphQL: use `gh api` REST or the GitHub MCP tools.
- Write PR and issue refs as markdown links, e.g. `[#12](https://github.com/OWNER/REPO/issues/12)`.

## Working with the owner

- **Avoid manual steps.** Make it automatic or verify it yourself. Ask the owner only for what only they can do, as one clear step with direct links to every page it mentions, never buried in a paragraph.
- **Drive dashboards yourself.** A settings or dashboard step (GitHub, Coolify, DNS, a provider console) is yours: do it in a browser where the owner is signed in (the Claude app's built-in browser, or Claude in Chrome), then reload and read the setting back. The owner keeps passwords, one-time codes, CAPTCHAs, payments, approval prompts and typing secrets. Ask first still holds: anything that costs money, signs up, deletes, touches secrets or prod needs their OK (their asking for that step is the OK). No browser tool: one clear step with links, as above.
- **Approval is explicit.** Only the owner's explicit "merge" (or picking a card option that includes it) counts; a vague "yeah" or an agent's relay does not.
- **Memory holds facts, never rules.** Anything that changes behavior goes in this file or the project instructions, by PR.

## Labels

- **Skip** issues labeled `icebox`, `epic`, `human`, `in-progress` (and `planned` when planning).
- `human`: waiting on the owner. Question in the latest comment, to-dos as a checklist in the body. Only the owner's explicit word removes it.
- **Bugs need a repro or a certain cause.** Otherwise label `icebox` and say what was tried.
- `feedback`: filed from the app's feedback form. Download each screenshot link in the body (`curl -sSL -o /tmp/shot-1.jpg '<url>'`) and look at it before planning or fixing.

## Risk and merging

- `risk.yml` labels every PR `risk:low` or `risk:high` from `.pipeline.yml`. It only escalates; CI, agent config, this file and `.pipeline.yml` are always high.
- `soak-merge.yml` merges a PR on its own only if it is `risk:low`, not a draft, not `mobile`, `human` or `review-before-merge`, all checks are green, and it has soaked `soak_hours`. A push or undraft restarts the clock; draft = hold, close = cancel.
- `risk:high` waits for the owner. Agents never merge it.
- If GitHub can't require status checks here (private repo, free plan), never merge, or ask the owner to merge, with red or missing checks.
- Tuning: "should have checked with me" adds a glob to `risk.high`; "didn't need to ask" adds a `risk.low` carve-out. Both edit `.pipeline.yml`.
- **Kill switch:** any open issue or PR labeled `autonomy-paused` stops every autonomous action (scheduled runs, soak merges, autopilot picks). What an owner asks for directly still runs, including a manual workflow dispatch they asked for. `bin/autonomy-paused` prints `running` or `paused`; anything but `running` means paused. First step of any scheduled run. Keep issue `kill_switch_issue` open and never put `Closes` for it in a PR.
- Workflows, `.pipeline.yml` and this file change only with the owner's explicit OK.

## Deploys and databases

Kit default is Coolify (`deploy` in `.pipeline.yml`): `__RELEASE_BRANCH__` deploys to `deploy.prod_url`, `__DEFAULT_BRANCH__` to `deploy.dev_url`, each PR to `deploy.preview_url`, on every push. Test on the PR's preview, or the dev deploy after merge (`/pipeline:preview`, `/pipeline:test`).
- Prod has its own database; dev and every preview share the dev database. Agents never hold prod credentials or touch prod data.
- Migrations are numbered SQL files and **expand-only**: add tables, nullable columns, indexes. The old release must keep working on the new schema. To drop, rename or add `NOT NULL` without a default: stop using it, release, then drop it in a later migration with a `-- contract-approved: #PR` line naming the merged `risk:high` PR that approved it. Roll forward; no down-migrations.
- With `deploy.migrations: on-start` the container migrates before it serves, so a PR's migration reaches the dev database when its preview starts: say so in the PR.
- Server address, credentials and secrets live in the host and in secrets, never in the repo or in chat.

## Releases

Only when the owner asks, or on the auto-release schedule once `RELEASE_ENABLED=true` (never set it yourself).
- **Auto-release module installed:** it does everything (migrations, version bump, `__DEFAULT_BRANCH__` -> `__RELEASE_BRANCH__`, smoke test, tag, announcement). A manual release is a dispatch of Auto-release with "release" ticked, after the owner's go. Never hand-merge `__DEFAULT_BRANCH__` into `__RELEASE_BRANCH__`: it skips the migration guard.
- **No module:** bump `release.version_file`, write plain-English notes (New / Improved / Fixed) to `release.notes_file`, merge that PR, then open `__DEFAULT_BRANCH__` -> `__RELEASE_BRANCH__` and merge it when CI is green. `release.yml` creates the tag and GitHub release.
<!-- pipeline-kit:core end -->

# Project rules

Rules specific to this repo go here; `init --upgrade` never touches them. Keep them short.
