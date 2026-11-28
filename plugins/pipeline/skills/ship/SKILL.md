---
name: ship
description: One pass over open PRs - merge green risk:low PRs after the soak, post decision cards for risk:high. Loopable.
---

Rules are in AGENTS.md § Risk tiers and auto-merge. Config: `soak_hours`, `default_branch` in `.pipeline.yml`. **Cloud sessions can block GraphQL, so `gh pr` / `gh issue` may fail.** Use REST: `gh api "repos/{owner}/{repo}/pulls?base=<default_branch>&state=open"`, `.../pulls/<n>` (`mergeable`, `head.sha`), `.../commits/<sha>/check-runs` (every `conclusion` must be `success`), `.../issues/<n>/timeline`, `-X PUT .../pulls/<n>/merge -f merge_method=merge`, `.../issues/<n>/comments -f body=...`.

1. **Kill switch.** Run `bin/autonomy-paused`. Unless it prints exactly `running`, stop and report "paused".

2. **Merge.** A PR merges only if all hold:
   - labeled `risk:low`; not a draft; not labeled `mobile`, `human` or `review-before-merge`
   - soaked `soak_hours`: the latest of `created_at`, the head commit's date and the last `ready_for_review` event is at least that old. A push or undraft restarts the clock. Younger: skip.
   - at least one check run on the head commit, and all `success` (`risk` included). Pending or red: skip.
   - `mergeable` is true. Conflicting: skip and say so.

   Read the diff first and check it does what the title says. Anything off: convert to draft (a hold), comment why (`<!-- ship-hold -->` on the first line), label `human`, report it. Otherwise merge with a merge commit, as the signed-in user so `unblock-issues.yml` fires.

3. **Ask.** Each open, non-draft `risk:high` PR with no comment starting `<!-- decision-card -->` gets one:
   ```
   <!-- decision-card -->
   **<question, verb first>**
   <one line: what the PR does, risk label, checks green/red>

   1. **<option>**: <what happens>
   2. **<option>**: <what happens>
   3. **<option>**: <what happens> (optional)

   Recommend **<n>**: <why, one line>.
   ```
   Usual options: merge (after `/pipeline:test`) / change it / close it. In a Claude Project also put it in front of the owner as a decision card.

4. **Stale claims.** An open `in-progress` issue with no open PR whose body says `Closes #N`, and no update for 24h, has a dead claim. Remove `in-progress` and comment "Claim released by /ship: no open PR."

5. **Report**, three parts: **shipped**, **needs you**, **decided** (holds, released claims). Nothing changed: one line.
