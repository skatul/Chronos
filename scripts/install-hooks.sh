#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0
set -euo pipefail

chmod +x .githooks/pre-commit .githooks/pre-push
git config core.hooksPath .githooks
echo "Configured Git hooks in .githooks/ for Chronos Ledger."
