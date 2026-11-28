# Pipeline kit: overview

A small, repeatable way to get a repo from "idea" to "released" with Claude doing most of the typing and a person deciding what matters. This page is the map; the README is the quick start.

## The flow

1. **Idea** becomes a GitHub issue.
2. **Plan**: `backlog` makes it well-defined and labels it `planned` (or asks the owner a question and labels it `human`).
3. **Build**: `implement` claims it (`in-progress`), writes the change, runs lint/build/tests and a review, opens a PR.
4. **Tier**: CI labels the PR `risk:low` or `risk:high` from its changed files.
5. **Merge**: `risk:low` merges itself after a soak (default 48h) if everything is green. `risk:high` waits for `test` and the owner.
6. **Release**: `release` bumps the version, opens the release PR, and a workflow cuts the tag and GitHub release.

## Who does what

- **Owner (you):** decides on `risk:high` PRs, anything labeled `human`, releases, and anything that costs money or leaves GitHub. Can pause everything with one label.
- **Coordinator (the Project chat):** starts one thread per issue, reports, keeps the rules in the project instructions.
- **Threads:** one issue each; run `backlog`, `implement`, `test`.
- **Autopilot (scheduled run):** each run does at most one job: kill-switch check, `ship`, one autofix, then pick one issue to triage, build or plan. Optional.

## The pieces

| Piece | What it is | What it does |
|---|---|---|
| Plugin `pipeline` | 7 skills | `init` (set up a repo, check it, upgrade it), `backlog`, `implement`, `ship`, `test`, `release`, `improve` (optional) |
| `.pipeline.yml` | the one config | branches, soak hours, lint/build/test commands, preview kind, UI and risk globs, release files, optional modules |
| Workflow `ci` | GitHub Action | runs the kit's tests plus the config's lint/build/test |
| Workflow `risk` | GitHub Action | labels each PR low/high; reads rules from the base branch so a PR can't loosen them |
| Workflow `unblock-issues` | GitHub Action | drops `blocked` when every `Blocked by #N` issue is closed |
| Workflow `release` | GitHub Action | creates the tag and GitHub release when the release PR lands (cloud sessions can't) |
| `bin/autonomy-paused` | script | kill switch: `running` or `paused` |
| Issue forms, PR template, `labels.yml` | GitHub files | consistent inputs and labels |
| `AGENTS.md`, autopilot prompt, project instructions | short docs | the rules agents and the coordinator follow |

## Guardrails

- **Risk tier decides who merges.** Only escalates; a lowered label fails CI. CI config, agent config and `.pipeline.yml` are always high.
- **Soak window.** Green low-risk PRs wait before merging; draft = hold, close = cancel.
- **Kill switch.** Label any open issue or PR `autonomy-paused` and all autonomous runs and merges stop.
- **Skip labels** keep agents off `human`, `blocked`, `epic`, `icebox`, `in-progress` items.
- **Bugs need a repro** (or a certain cause) before a fix is attempted.
- **No rebases or force-pushes**; branches take the base by merge.
- **Workflows and config are high-trust:** they change only with the owner's explicit OK.
- **Pinned versions.** Projects pin a kit tag; workflows are copied and diffed on upgrade.

## Web or not

Default is a web app with a preview URL. Non-web projects set `preview: none`: `test` runs the verify commands plus a smoke command, and the screenshot rule never applies. Database migration rules and Discord pings are off unless turned on.

## Deliberately left out

Worktrees, personal QA branches, terminal dashboards, lanes, auto-release, local-machine `test`, and app-specific things (evals, prompt rules, storage buckets, in-app feedback).

## Tested so far

Install and tag pinning, the template on a scratch Node repo, CI and risk on real PRs (including the first-PR bootstrap), labels, kill switch, the ship gates. Not yet: Vercel previews, the Discord and database modules, the scheduled autopilot, the 48h merge itself, and `init` as a live conversation.
