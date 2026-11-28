### Added
- `verify.env` in `.pipeline.yml`: placeholder env vars exported before the verify commands, for builds that need config to import the app.
- `release.notes_command`: optional command whose stdout is the release notes, for projects that keep notes as data (for example a JSON file) instead of Markdown.
