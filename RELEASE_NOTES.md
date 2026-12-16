### Improved
- **The coordinator pastes instruction changes itself.** The project instructions' core block used to say "then I paste them in", so coordinators waited for the owner. It now says that once a change to `docs/project-instructions.md` merges, the coordinator pastes the new text into Project settings itself and never asks the owner to. `init` and `remember` say the same.

### Upgrading
- `init --upgrade` (or the kit-upgrade PR) rewrites the core blocks. The project instructions' core block changed: bump the project's instructions Version line; once the PR merges, the coordinator pastes the new text into Project settings itself.
