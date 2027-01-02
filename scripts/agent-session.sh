#!/usr/bin/env bash
set -euo pipefail
# Public correlation identifier, not a credential. Always create a new ID per invocation.
printf '%s-%s\n' "$(date -u +%Y%m%dT%H%M%SZ)" "$(od -An -N6 -tx1 /dev/urandom | tr -d ' \n')"
