# Anthropic built-ins vs our pipeline kit (2026-11-28)

Research only. Nothing in [pipeline-kit](https://github.com/mnbpdx/pipeline-kit) or Pantry was changed. Sources are the official docs at code.claude.com (linked inline); things I could not confirm are marked.

## Bottom line

Anthropic's flow is: **one task per session, Claude opens the PR and reviews it, Claude watches it and fixes CI and review feedback, a human merges.** It ships no auto-merge, no risk tiers, no labels, no kill switch, and no repo setup beyond `CLAUDE.md` and the GitHub App. Those are exactly the parts our kit owns. The parts they do cover (review, CI fix loop, scheduling, plugin install) are where our kit should delete its own versions.

Recommendation: keep only what they don't cover, which is the rules (`AGENTS.md`), risk tiers, soak merge, kill switch, labels, templates and `init`. Delete our `implement`, `test`, `backlog` and `improve` skills, and replace the `ship` skill with a plain GitHub Action.

## What Anthropic ships

| Piece | What it does | Where it runs | Source |
|---|---|---|---|
| `/ship [level] [pr]` | Commits and pushes, opens a PR if none exists, runs `/code-review`, then **watches** the PR: fixes failing checks, answers review threads, merges the base branch in. **Never merges, approves or turns on auto-merge.** | **Local CLI only. "Cloud sessions don't have them."** Needs `gh` and git. Does not use the repo's PR template. | [ship-command](https://code.claude.com/docs/en/ship-command) |
| `/steward [pr]` | Same watch, without the open-PR and review steps. 7-day cap. | Local CLI only | [ship-command](https://code.claude.com/docs/en/ship-command) |
| `/code-review [level] [--fix] [--comment]` | Reviews a diff for correctness bugs. `/code-review ultra` runs in the cloud. | Local, any plan | [commands](https://code.claude.com/docs/en/commands) |
| `/autofix-pr`, web "auto-fix" | A cloud session subscribes to a PR and pushes fixes when checks fail or reviewers comment. | Cloud (this is the cloud equivalent of `/ship`'s watch) | [claude-code-on-the-web](https://code.claude.com/docs/en/claude-code-on-the-web) |
| `/schedule` (cloud scheduled tasks, formerly routines) | Cron, API or GitHub-event triggers. Runs in auto mode, pushes to `claude/*` branches. Has an on/off switch per task and an org-level off switch. | Cloud | [routines](https://code.claude.com/docs/en/routines.md) |
| `/loop` | Repeats a prompt while a session is open. | Local | [commands](https://code.claude.com/docs/en/commands) |
| `/batch` | Splits a big change into 5 to 30 units, one PR each, each in its own worktree. | Local | [commands](https://code.claude.com/docs/en/commands) |
| `/init`, `/doctor` | Writes a starter `CLAUDE.md`; `/doctor` suggests cuts. | Local | [best-practices](https://code.claude.com/docs/en/best-practices.md) |
| `/install-github-app`, `/web-setup` | Installs the GitHub App and optionally an Actions workflow; connects GitHub for cloud. | Local | [commands](https://code.claude.com/docs/en/commands) |
| `claude-code-action` | `@claude` mentions on issues and PRs implement and push. With a `prompt` it runs on any event, including cron. Ships a `code-review` plugin workflow. | GitHub Actions | [github-actions](https://code.claude.com/docs/en/github-actions) |
| Managed Code Review | Automatic PR review (inline comments, check run), tuned by `REVIEW.md` from the base branch. Read-only, never approves. | Team and Enterprise only | [code-review](https://code.claude.com/docs/en/code-review.md) |
| PR Steward | The `/steward` watch run by the GitHub App, labelled `claude-pr-steward-watching`. Designed not to approve or merge. | Team and Enterprise only | [pr-steward](https://code.claude.com/docs/en/pr-steward.md) |
| Claude Approvals | A required-check style gate from `.claude/approvals.yml`: path rules, classifiers, N human seats. Starts in observe mode. | Team and Enterprise only | [approvals](https://code.claude.com/docs/en/approvals.md) |
| Plugin marketplaces | `marketplace.json`; sources can be pinned to a `ref` or `sha`. Plugins only in user settings don't load in cloud sessions. | Both | [plugin-marketplaces](https://code.claude.com/docs/en/plugin-marketplaces.md) |

## What Anthropic recommends (flow)

From [best-practices](https://code.claude.com/docs/en/best-practices.md) and [common-workflows](https://code.claude.com/docs/en/common-workflows.md):

1. Scope one task per session. Use a worktree locally (`claude -w`) or just a cloud session.
2. Keep `CLAUDE.md` short, under about 200 lines. "Only write down what Claude can't find by reading the repo." Turn hard rules into hooks, deny rules or branch rules, not prose.
3. Put team **procedures** in skills, with `disable-model-invocation: true` for anything with side effects. Keep each `SKILL.md` under 500 lines. Every skill description is paid for on every turn.
4. Unattended runs need: a definition of done, a way to check the work, a limit on what it can touch, a cap on turns or spend, and **a person approving the merge**.
5. For scheduling, "protect `main` with a GitHub branch rule the task can't bypass" and watch the first few runs.
6. Claude opens the PR, `/code-review` reviews it, the watch or auto-fix keeps it green, a human merges.

## Overlap with our kit

| Our piece | Built-in equivalent | Verdict |
|---|---|---|
| `implement` step 5 (run `/code-review`) | `/code-review`, `/ship` review step | Already using it; drop the restated procedure |
| `implement` PR-opening and the screenshot/backtick repair text | `/ship` opens PRs locally. In cloud, sessions open PRs themselves | Keep one AGENTS line about the template and screenshots; drop the skill |
| Autofix of red CI / review comments | `/autofix-pr`, web auto-fix, `subscribe_pr_activity` | Use the built-in |
| Autopilot prompt and cron | `/schedule` | Drop our prompt file; one line in `init` says how to create the scheduled task |
| `init` step 9 (scheduled task), step 5 (plugin install), step 6 (GitHub App) | `/install-github-app`, `/schedule`, `/web-setup` | Call the built-ins from `init` instead of explaining them |
| `backlog`, `test`, `improve` | Nothing specific. Docs say "one task per session", which a plain prompt satisfies | Rules in AGENTS cover them; skills add nothing but cost |
| `ship` skill name | **Collides with the bundled `/ship`** (plugin form is `/pipeline:ship`, but the bare name is ambiguous) | Rename or replace |
| Kill-switch prose in four places | Scheduled tasks have a per-task off switch and an org switch | Ours is still useful (one label stops everything), keep one copy |

## What Anthropic does not cover (ours to keep)

- **Merging.** Everything they ship stops short of merge by design. The bundled `/ship` is blocked from merging, approving or enabling auto-merge. Our soak-and-merge for `risk:low` is genuinely ours.
- **Risk tiers.** Claude Approvals is the closest thing (path rules, classifiers) but is Team and Enterprise only, starts in observe mode, can't read CI results, and needs a required-check setup. Our `risk.yml` works on a private free-plan repo and reads rules from the base branch.
- **Labels, claims, skip rules, the `human` convention.** No equivalent anywhere.
- **Kill switch across all autonomous actions.** Theirs are per-task or org-wide off switches, not "one label pauses merges and runs."
- **Repo setup.** `/init` writes `CLAUDE.md` only. Labels, workflows, PR and issue templates, the kill-switch issue, branch defaults: ours (`init`).
- **Release workflow.** Cloud tokens can't tag or release, so `release.yml` stays.

## Fit and gaps

- **`/ship` is local-only; our flow is Project threads in the cloud.** So we can't mirror "run `/ship`" directly. The cloud analogue is: session opens the PR, then auto-fix (PR activity subscription) keeps it green. That already matches what `implement` ends with, so the skill adds little.
- **Cloud skill loading.** Plugins enabled only in user settings don't load in cloud sessions, and personal `~/.claude/skills` are not read. Fewer skills means fewer things that silently fail to load. `init` as the only plugin skill is the safest shape.
- **Not verified:** whether `plugin-marketplace#vX.Y.Z` tag pinning works as our README says (the docs point to `ref`/`sha` source pinning on a page I did not read); the exact `/ship` behavior with a repo PR template (docs say it doesn't use one).

## Recommended shape for lean v0.2

1. **`AGENTS.md`** (rules only, about a page): branches, labels and skip rules, risk and soak policy, kill switch, "run `/code-review`, attach screenshots for UI changes, `Closes #N`", release rules (bump, notes, PR, owner approves). Matches Anthropic's "short `CLAUDE.md`, procedures in skills."
2. **Workflows:** `ci`, `risk`, `release` (unchanged in purpose) plus a small **`soak-merge`** workflow that does what our `ship` skill does mechanically: kill-switch check, green and soaked `risk:low` PRs merge. Deterministic, no model call, no cloud session, no auto-mode merge block, and no name clash with the bundled `/ship`. Decision cards for `risk:high` become the coordinator's job, which it already does.
3. **Files:** labels, kill-switch issue, PR and issue templates, `.pipeline.yml` (trimmed).
4. **One skill: `init`.** It calls `/install-github-app`, `/web-setup` and `/schedule` rather than re-explaining them.
5. **Cut:** `backlog`, `implement`, `test`, `improve`, the autopilot prompt, `unblock-issues`, the Discord and migration modules (move to Pantry's layer), `docs/overview.md` (fold into README), `docs/adopting-in-pantry.md` (move out).

Decisions I'd want from Mark before building: (a) replace the `ship` skill with a `soak-merge` Action (my recommendation), or keep a skill under a non-colliding name; (b) fold `release` into AGENTS rules or keep it as a second skill.
