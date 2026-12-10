---
name: preview
description: Drive a PR's preview (or the dev deploy) in a real browser with Playwright to check a change works, and bring back screenshots.
---

Exercise what we just changed in a real browser against the deployed preview, not a local dev server. Makes no code changes unless asked.

1. **URL:** `deploy.preview_url` from `.pipeline.yml` with `{n}` = the PR number; no PR yet: `deploy.dev_url`. Wait until `deploy.health_path` answers 200 (a preview builds for a few minutes after each push). `$ARGUMENTS` is the path or feature hint.
2. **Browser:** use the preinstalled Playwright (`require('playwright')`); don't install another or use a Playwright MCP. Check in Firefox (`firefox.launch()`) and WebKit as well as Chromium when the change is layout or input heavy. The cloud environment must allow the app's domain (`external.cloud_network`); a blocked host is an environment fix for the owner, not a retry.
3. **Log in** with the test account named in `AGENTS.md`'s project section, if any. Dismiss first-run modals.
4. **Drive it like a user:** the happy path, then one obvious edge case. Screenshot the key result at `deviceScaleFactor: 2`; in a Project thread save under `/mnt/project-files/<topic>/` and attach it.
5. **Report** what worked and what broke, with the screenshots. For a PR, post them as `[label](url)` links in a PR comment if `AGENTS.md` asks for screenshots.
