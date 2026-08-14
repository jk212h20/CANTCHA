#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat >&2 <<'EOF'
Usage: scripts/publish-challenge.sh [--now] VIDEO.mp4 ANSWER [NOTE]

Enqueues a challenge by default. --now immediately replaces the current round
and clears the queue. ANSWER is the intended word that is absent
from the typo scene. The answer is sent in a protected request header and is
never committed to GitHub or returned to players.

Environment:
  CANTCHA_URL          Site URL (default: production)
  CANTCHA_ADMIN_TOKEN  Required publishing secret
EOF
  exit 2
}

mode=enqueue
if [[ ${1:-} == "--now" ]]; then mode=publish; shift; fi
[[ $# -ge 2 && $# -le 3 ]] || usage
video=$1
answer=$2
note=${3:-}
url=${CANTCHA_URL:-https://cantcha-production.up.railway.app}
: "${CANTCHA_ADMIN_TOKEN:?Set CANTCHA_ADMIN_TOKEN before publishing}"
[[ -f "$video" ]] || { echo "Video not found: $video" >&2; exit 2; }

content_type=$(file -b --mime-type "$video")
[[ "$content_type" == "video/mp4" ]] || { echo "Expected an MP4, got $content_type" >&2; exit 2; }

duration=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$video" 2>/dev/null || true)
[[ -n "$duration" ]] || { echo "ffprobe could not read the video" >&2; exit 2; }

response=$(curl --fail-with-body --silent --show-error \
  --request PUT \
  --header "Authorization: Bearer $CANTCHA_ADMIN_TOKEN" \
  --header "Content-Type: video/mp4" \
  --header "X-Cantcha-Answer: $answer" \
  --header "X-Cantcha-Note: $note" \
  --header "X-Cantcha-Mode: $mode" \
  --data-binary "@$video" \
  "$url/api/admin/challenge")

printf '%s\n' "$response"
printf '%s %s-second challenge at %s\n' "$mode" "$duration" "$url" >&2
