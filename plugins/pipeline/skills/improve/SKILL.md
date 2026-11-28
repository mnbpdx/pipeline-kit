---
name: improve
description: Optional extra. Find one small improvement of a kind (contradiction, tech-debt, ui-polish) and ship it as a PR.
---

Opt-in; the autopilot doesn't run it. `$ARGUMENTS` is `contradiction`, `tech-debt` or `ui-polish` (none: pick the kind with the most obvious open finding). One fix per run. Read `.pipeline.yml` and `AGENTS.md`.

| Kind | Looks for | Branch prefix | Title prefix |
|---|---|---|---|
| `contradiction` | Anything that says one thing while another does another: code vs comment or docs, docs vs reality, UI copy vs behavior, similar features behaving differently | `fix-contradiction-` | `Fix contradiction:` |
| `tech-debt` | Behavior-neutral cleanup: dead code, misleading names, duplicated helpers, inconsistent error handling | `tech-debt-` | `Refactor:` |
| `ui-polish` | UI that breaks the dominant pattern: padding, radius, color, empty/loading states, interaction | `ui-polish-` | `Polish:` |

1. List open PRs with the kind's branch prefix. If one covers the same area, add to it (draft while pushing, then ready) instead of opening another.
2. Find one clear-cut finding that fits a small diff. Don't "fix" something that is deliberate: check the code comment, docs and issue history first.
3. Fix it minimally, then bundle other instances of the same mismatch (one pass, same kind only). A sprawling PR is not the goal.
4. Open a PR per `/pipeline:implement` step 5-6 (verify, `/code-review`, risk tier, template, screenshots for UI).
