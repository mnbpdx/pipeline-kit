### Improved
- **One-line adoption.** The README's Start section is the entry point: tell a project's thread "Adopt mnbpdx/pipeline-kit: read its README and follow Start." A thread that doesn't have the plugin yet clones the kit and follows `init` from the clone.
- `init` handles existing repos and apps: it verifies each step and skips what's done, keeps a working Dockerfile and migrations over `modules/coolify/`, and fixes kit problems in the kit. Its smoke test ends with one real issue end to end and one release.
- Scheduled runs are set up in one place (`init` step 10), not two.

### Upgrading
- Only the core block labels changed: `init --upgrade` relabels them, and re-pasting the project instructions is optional (same text).
