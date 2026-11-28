---
name: test
description: QA a PR - verify what you can yourself, walk the owner through the rest one step at a time, then merge once validated.
---

Read `.pipeline.yml` (`preview`, `verify`, `smoke_command`) and `AGENTS.md`. Cloud: use the session checkout; `git merge origin/<default_branch>`, never rebase or force-push.

1. **Pick the PR.** `$ARGUMENTS` number, or the oldest non-draft open PR (prefer `mobile` ones for real-device checks). Read its title, body, labels and diff.
2. **No auto-merge here.** Green `risk:low` PRs go through `/pipeline:ship`; `/test` is the hands-on pass, used for `risk:high` and when the owner wants to check one sooner.
3. **Docs-only diff** (only `.md` and comments): verify each factual claim by reading or grepping the code, report each as OK / WRONG / UNSURE. All OK and under 6 changed lines: merge (step 6). Otherwise summarize and wait for the owner.
4. **Set up by `preview`:**
   - `vercel`: the PR's own branch preview. Find the URL on the PR (deployment status or bot comment). If the preview is behind protection, send the bypass header from env, never print the secret. Give full URLs, never bare paths. Show the short commit hash so the owner can confirm the right deploy.
   - `command`: run `preview_command`.
   - `none`: run the `verify` commands and `smoke_command`, report the output; there is nothing to click through.
5. **Test one step at a time.** Follow any project-specific QA notes in AGENTS.md (test accounts, seed data, migration checks). Run everything you can yourself (scripts, `curl`, queries, reversible actions) and report results. Give the owner only what needs a human (judging how it looks, a real device), one sentence per step, wait for confirmation before the next. Happy path first, then one edge case. Flag a user-facing change that touches no docs.
   When QA finds a problem, fix it on the feature branch, push, and resume. Only a huge refactor becomes a PR comment and a hold.
6. **Merge when validated.** CI must be green first (no checks found is a failure). If still running, subscribe to the PR's activity and end the turn. Then merge with a merge commit and confirm. Closing issues happens via `Closes #N`; `unblock-issues.yml` handles dependents.
