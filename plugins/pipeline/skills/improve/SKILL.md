---
name: improve
description: Find one small improvement of a given kind (contradiction, tech-debt or ui-polish) and ship it as a PR. One fix per run; loopable.
---

`$ARGUMENTS` is the kind: `contradiction`, `tech-debt`, or `ui-polish`. No argument: pick the kind with the most obvious open finding. One thing per run; scheduling re-runs is separate.

| Kind | Looks for | Branch prefix | Commit / title prefix |
|------|-----------|---------------|-----------------------|
| `contradiction` | Anything that says one thing while another does another | `fix-contradiction-` | `Fix contradiction:` |
| `tech-debt` | Cleanup that changes no behavior | `tech-debt-` | `Refactor:` |
| `ui-polish` | UI that breaks the app's dominant visual or interaction pattern | `ui-polish-` | `Polish:` |

## What to look for

**contradiction** (non-exhaustive)
- Code that does something different from its comment, doc, or issue
- Agent skill files that no longer match reality; README, AGENTS.md or other docs out of date with the code
- An API endpoint that behaves differently from how the UI or another endpoint documents it
- A GitHub issue that conflicts with another, or should be consolidated
- UI copy that says one thing while the behavior does another
- Similar features that behave differently (rows deleted one way on one list page and another way on the next)

*Intentional, do NOT "fix":* anything `AGENTS.md`'s project section lists as a deliberate difference.

**tech-debt** (non-exhaustive; behavior must not change)
- Dead code (unused variables, functions, imports, exports); resolvable TODO/FIXME comments
- Confusing or misleading names; an overly complex implementation of something simple
- A one-off abstraction, hook or utility that duplicates a shared one; types re-declared instead of imported
- A pattern that differs from how every other similar thing is done; inconsistent error handling (`{ error }` vs throw vs 200 with a message)

**ui-polish** (match the dominant pattern exactly, no new patterns)
- Different padding, radius, color, spacing, font size/weight or icon size than equivalent elements
- A loading or empty state, modal/sheet animation, or tap/hover/focus interaction that differs from equivalent ones
- A delete/edit action triggered differently than on another page (swipe vs long-press vs button)

## Steps

1. **Check for existing open PRs** with the kind's branch prefix: list the open PRs into `default_branch` (number, title, head branch).

2. **Find one clear-cut finding** that fits a small diff. For contradiction look broadly (agent files, docs, `AGENTS.md`, route handlers vs callers, UI copy vs behavior); for tech-debt read the app's source and API routes; for ui-polish open each screen on the dev deploy (`deploy.dev_url`) or a preview and compare similar elements.

3. **Branch:** a feature branch off the latest `default_branch` (a cloud session keeps its `claude/*` branch).

4. **Fix it.** Minimal change: correct the inconsistency, clean it up, or match the pattern, nothing else.

5. **Bundle more of the same kind.** Search for other instances of the same mismatch and fix them. One pass only, same kind only. Two or three fixes of one type in one PR is fine; a sprawling PR is not.

6. **Open the PR** per `AGENTS.md` (verify commands, `/code-review`, the PR template, screenshots for any UI change: a `ui-polish` PR always has them), titled `<title prefix> <description>`, into `default_branch`, assigned to the author.
   - If an open PR from step 1 changes a similar part of the code, add your change to it instead: mark it draft (so `soak-merge.yml` skips it mid-change), check out its branch, `git merge origin/<default_branch>`, commit, push (never force-push), then mark it ready.
