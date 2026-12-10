### New
- **Feedback module** (`modules/feedback/`, optional). An in-app "Send feedback" form files a GitHub issue: the text, up to three screenshots, the screen and device, and labels from what the reporter picked (`feedback`, plus `bug` / `enhancement` / `confusing`, `human` for "talk this through first", `review-before-merge` for "let me check the preview"). The kit owns the plumbing in one dependency-free file, `lib/feedback.mjs`, plus a Postgres migration: submissions are stored before the GitHub call, screenshots live in Postgres behind signed URLs (no storage service), each user is rate-limited. The app builds the form in its own style; the module's README lists what has worked.
- `init` recommends it for web apps with testers (new step 11), and the new-project checklist lists it.

### Improved
- New `AGENTS.md` rule: agents download and look at a `feedback` issue's screenshots before planning or fixing it.

### Upgrading
- `init --upgrade` (or the kit-upgrade PR) rewrites the `AGENTS.md` core block. The project instructions' core block only changes its version label: no re-paste needed.
- To add feedback to an existing app, follow `plugins/pipeline/modules/feedback/README.md` § Add it to an app.
