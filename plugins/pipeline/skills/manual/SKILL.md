---
name: manual
description: Walk a `human`-labeled issue's setup checklist one step at a time (dashboards, servers, signups, secrets), doing what the CLIs can and handing off only what the owner must.
---

This command doesn't touch the codebase — it drives console/CLI setup and ticks the issue's checklist. If a step turns out to need a repo change, stop and make a feature branch per AGENTS.md.

1. **Pick the issue.** If `$ARGUMENTS` is a number, use it. Otherwise grab the oldest open issue labeled `human` that has a `- [ ]` checklist (skip ones that are just a question: those are for talking through in chat).
   If there are none, say so and stop.

2. **Read it.** Read the issue's title, body and comments.. The checklist is the `- [ ]` items in the body plus any in a plan comment (the plan comment wins on conflict). Items already `- [x]` are done — you're resuming, skip them. If there's no checkbox list, derive the ordered steps yourself from the issue's "Do" / "Remaining work" description.

3. **Confirm the plan with the user.** List the remaining steps in order, one line each, flagging for each whether **you** can do it (`gh`, `curl`, `ssh` where the environment allows it, any CLI the cloud setup installs) or a browser where the owner is signed in: dashboards, DNS, settings pages) or **they** must (passwords, codes, payments, typing secrets, anything needing a login you don't have). Wait for their go-ahead.

4. **Work the checklist one item at a time**, in order:
   - **If a CLI can do it:** run it, show the output, and verify (read the setting back, hit the endpoint, check the app's `deploy.health_path`). Prefer a CLI or API over a dashboard step. Never print a secret.
   - **Dashboard steps** (GitHub settings, Coolify app, database, env vars, previews, backups, DNS): with a browser tool where the owner is signed in, do it yourself following the kit's `docs/new-project.md` (Coolify is at `deploy.dashboard_url` in `.pipeline.yml`; don't ask for it), then reload and read it back. The owner still types secrets and passwords. Without a browser tool, give the page and the exact field values.
   - **If only the user can do it:** give one instruction — the exact page/URL and what to click or enter — then stop and wait. When they confirm, verify it landed if you can (re-pull env, hit an endpoint).
   - **One step, then wait for their response, then the next.** Never batch steps.
   - Tick the item in the issue body as it completes.

5. **Handle blockers.** If a step can't be done yet (missing credential, upstream not ready), leave it unchecked, note why in an issue comment, and move on to any item not gated on it.

6. **Finish.**
   - **All items checked:** post a comment summarizing what was done, then, with the owner's word that it's done, remove the `human` label and close the issue. If it was the last blocker of a `blocked` issue, remove `blocked` from that issue (AGENTS.md § Labels).
   - **Some items still open:** post a comment listing what's left and why; leave the issue open and labeled `human`.
