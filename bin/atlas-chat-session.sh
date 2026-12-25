#!/bin/bash
# Mở (nếu chưa có) phiên Claude Code tên "atlas" trong herdr / app Herdr, nạp mod cầu nối chat. In JSON một dòng.
# Quyền: chỉ cho chạy bin/atlas-ask.py + đọc file — KHÔNG --dangerously-skip-permissions.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AGENT="${ATLAS_AGENT:-atlas}"
source "$ROOT/bin/term.sh"
json_err() { python3 -c 'import json,sys;print(json.dumps({"ok":False,"step":sys.argv[1],"error":sys.argv[2]}))' "$1" "$2"; exit 1; }
backend=$(term_backend) || json_err backend "không có herdr (Ghostty) lẫn app Herdr (hc)"
err=$(term_up 2>&1 >/dev/null) || json_err "$backend" "$err"
existing=$(term_agent_exists "$AGENT")
[ -n "$existing" ] && { echo "{\"ok\":true,\"step\":\"exists\",\"backend\":\"$backend\",\"ref\":\"$existing\"}"; exit 0; }
ref=$(term_start_agent "$AGENT" "$ROOT" --plugin-dir "$ROOT/mod" --append-system-prompt-file "$ROOT/mod/atlas-guide.md" --allowedTools "Bash(bin/atlas-ask.py *),Read,Grep,Glob" 2>/tmp/atlas-session.$$) \
  || json_err start "$(cat /tmp/atlas-session.$$)"
rm -f /tmp/atlas-session.$$
echo "{\"ok\":true,\"step\":\"started\",\"backend\":\"$backend\",\"ref\":\"$ref\"}"
