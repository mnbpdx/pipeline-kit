### Added
- `AGENTS.md` and `docs/project-instructions.md` templates are split into a kit-managed core block (between `<!-- pipeline-kit:core begin X -->` / `end` markers) and a project section the repo owns.
- `init --upgrade` rewrites only the core blocks (via `plugins/pipeline/scripts/core-block.cjs apply`), never the project section; `init --check` reports core drift (`check`: current, outdated, edited, no-markers) without changing anything.
- New core rules: avoid manual steps (one clear step with links, never buried), only an explicit "merge" is approval, memory holds facts and never rules, PR/issue refs as markdown links, notifications reach the owner, resolve finished threads.

### Upgrading
- Wrap the kit-owned text in your `AGENTS.md` and `docs/project-instructions.md` in the core markers (keep your own rules below the end marker), then run `init --upgrade`. Anything you edited inside the core moves to the project section.
