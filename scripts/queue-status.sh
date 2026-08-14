#!/usr/bin/env bash
set -euo pipefail
url=${CANTCHA_URL:-https://cantcha-production.up.railway.app}
: "${CANTCHA_ADMIN_TOKEN:?Set CANTCHA_ADMIN_TOKEN}"
curl --fail-with-body --silent --show-error \
  --header "Authorization: Bearer $CANTCHA_ADMIN_TOKEN" \
  "$url/api/admin/queue"
printf '\n'
