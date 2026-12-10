### Improved
- **Agents drive dashboards themselves.** New `AGENTS.md` rule, "Drive dashboards yourself": a settings or dashboard step (GitHub, Coolify, DNS, a provider console) is done by the agent in a browser where the owner is signed in (the Claude app's built-in browser, or Claude in Chrome), then read back. The owner keeps passwords, codes, payments, approval prompts and typing secrets, and the "ask me first" limits still apply. `init` and `manual` follow it; without a browser tool they fall back to one step with links.

### Upgrading
- `init --upgrade` (or the kit-upgrade PR) rewrites the core blocks. The project instructions changed (Version 3): re-paste them into the Claude Project settings after merging.
