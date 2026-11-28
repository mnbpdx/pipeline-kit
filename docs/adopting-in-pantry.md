# How Pantry would adopt the kit

Follow-up only; nothing in Pantry changes until Mark says so. Order matters: prove the config on Pantry's real PRs before swapping the plugin.

1. **Cleanup PR first** (per `pipeline/reusable-template-proposal.md`): stale labels, root PNGs, worktree/buckets/personal-branch text, `auto-release`. `risk:high`, Mark merges.
2. **Add `.pipeline.yml`** with today's `risk-tier.cjs` lists moved over: `risk.high` = migrations, `lib/prompts/**`, auth paths, `proxy.ts`, `package*.json`, `next.config.ts`, `vercel.json`, `public/sw.js`, `scripts/check-*`; `risk.server` = `app/api/**`, `lib/**`, `scripts/**`, `bin/**`, `evals/**`, `supabase/**`; `ui_globs` = `app/**` (minus `app/api/**`), `components/**`, `**/*.css`; `verify` = lint + build; `preview: vercel`; `modules.discord_preview/discord_release/db_migrations: true`. Replace `risk-tier.cjs` with the kit copy and keep Pantry's current test cases as a config-driven test; every case must still classify the same.
3. **Release gap:** Pantry's `release.yml` reads `public/release.json` (grouped notes), the kit's reads a markdown `notes_file`. Either keep Pantry's `release.yml` as a local override, or have `/release` also write markdown notes. Pantry's What's New modal and changelog JSON stay a Pantry layer in AGENTS.md.
4. **Swap the plugin:** point Pantry's `.claude-plugin/marketplace.json` / cloud environment at `mnbpdx/pipeline-kit` pinned to a tag (`v0.1.0`), and drop the ~13 unused skills. Pantry-only skills (`eval-session`, `bugbash` if kept) go into a thin `plugins/pantry` that stays local. Update `/pantry:` references in `docs/autopilot-prompt.md` and `docs/project-instructions.md` to `/pipeline:` (version bumps), then Mark re-pastes the project instructions. The scheduled task needs no edit; it reads the prompt file.
5. **Pantry layer in AGENTS.md** (the generic skills read it): Supabase and migration rules, `migrate-dev.yml`, seed/test login, preview bypass header, `pr-evidence.mjs`, UI conventions, sous-chef prompt/eval rules, browser-compat rule.
6. **Ongoing:** bump a kit tag, then a small Pantry PR changes the pin and runs `/pipeline:init --upgrade` for workflow diffs. Kit first, Pantry second; never edit the copied scripts in Pantry.

Risk: steps 2-4 touch `.github/**`, `plugins/**` and `AGENTS.md`, all `risk:high`. Do them as separate PRs so each can be reverted alone.
