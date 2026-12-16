---
name: remember
description: Record a new convention or decision as one concise line in AGENTS.md (project section), by PR.
---

1. **What to record:** the argument, else the latest convention or decision from this session. Unsure: ask.
2. **Where:** `AGENTS.md`, below the `pipeline-kit:core end` marker (the project section; the core block belongs to the kit and is overwritten on upgrade). Find the best-fitting heading, or add one.
3. **Write one terse line or bullet** in the file's style. No preamble.
4. Show the owner the changed lines, then open a small PR into `default_branch` (an uncommitted edit dies with the container). `AGENTS.md` is `risk:high`, so the owner merges.

Rules every agent must follow go in `AGENTS.md`; a rule for the Project's coordinator goes in `docs/project-instructions.md` (the coordinator re-pastes it into Project settings once merged). Facts and preferences that aren't rules go in project memory, never `AGENTS.md`. A rule every project should have belongs in the kit's core block: say so instead.
