---
name: backlog
description: Turn a GitHub issue into a well-defined, planned backlog item and label it planned.
---

Read `.pipeline.yml` and `AGENTS.md` (labels, skip labels) first.

Pick one issue: `$ARGUMENTS` if it names one, otherwise the clearest open issue not labeled `planned` and without a skip label. Outside `discuss` mode skip `human` issues too (they're waiting on the owner). **Prefer well-defined issues**: exhaust them before asking anyone anything.

If the body links a screenshot, download it with `curl -sSL -o /tmp/shot.png '<url>'` and view it with the Read tool before judging clarity.

**Default mode** (unattended-friendly):
- **Well-defined and small:** label it `planned`, no plan comment.
- **Well-defined:** write a plan as an issue comment (scope, files, tests, docs to update), then label it `planned`. Create the label if missing.
- **Small judgment call:** decide, put "Decided: X" at the top of the plan, label `planned`.
- **Unclear:** comment 1-3 questions (or 2-3 options with a recommendation) and label `human`. After 2 question rounds leave it for `discuss`.

**Bugs:** plan a fix only if it has a repro or the cause is certain from the code (say which). Otherwise comment what was tried and label `icebox`.

**`discuss` mode** (`$ARGUMENTS` contains `discuss`, owner is present): skip well-defined issues; take vague ones first, including `human` issues whose latest comment is an agent question. Lead with 2-3 directions and tradeoffs. Once the owner says it's settled, remove `human` and add `planned` if a plan was agreed.

Check the idea fits the existing product and conventions; question assumptions that don't. One issue per run.
