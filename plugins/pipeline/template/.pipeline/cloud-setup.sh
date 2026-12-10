#!/usr/bin/env bash
# Setup for this repo's Claude cloud environment. The environment's setup script is one line:
#   bash /home/user/<repo>/.pipeline/cloud-setup.sh
# so changes here ship by PR (this file is risk:high). It can't read the environment's secrets.
# Don't `npm ci` here: threads install project deps themselves.
set -uo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"

# The kit's skills (/pipeline:test, /pipeline:improve, ...). Pin a tag with mnbpdx/pipeline-kit#vX.Y.Z if you like.
claude plugin marketplace add mnbpdx/pipeline-kit || true
claude plugin install pipeline@pipeline-kit || true

# The repo's own plugin, if it has one (.claude-plugin/marketplace.json at the root).
if [ -f "$repo/.claude-plugin/marketplace.json" ]; then
  name="$(node -e 'const m=require(process.argv[1]);console.log(m.plugins[0].name+"@"+m.name)' "$repo/.claude-plugin/marketplace.json")"
  claude plugin marketplace add "$repo" || true
  claude plugin install "$name" || true
fi

# Project tooling (CLIs the threads need) goes below.
