#!/usr/bin/env bash
set -euo pipefail

site_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
(
  cd "$site_dir/.."
  node --test tests/*.test.cjs
)
(
  cd "$site_dir"
  node --test tests/*.test.cjs
)
