#!/bin/bash
# Mở (nếu chưa có) phiên Claude Code tên "atlas" trong herdr / app Herdr, nạp mod cầu nối chat. In JSON một dòng.
# Mod cầu nối nạp bằng --plugin-dir CHỈ cho phiên này (khuôn Mochi HQ) — plugin atlas-chat cài cho mọi phiên để TẮT.
# Quyền: bypass permissions (anh yêu cầu 26/12) — vai trò chỉ-đọc vẫn do mod/atlas-guide.md dặn.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AGENT="${ATLAS_AGENT:-atlas}"
# Anh dùng herdr TUI (trong Ghostty), KHÔNG dùng app Herdr ⇒ mặc định herdr; muốn app thì gọi với ATLAS_BACKEND=hc.
export ATLAS_BACKEND="${ATLAS_BACKEND:-herdr}"
source "$ROOT/bin/term.sh"
json_err() { python3 -c 'import json,sys;print(json.dumps({"ok":False,"step":sys.argv[1],"error":sys.argv[2]}))' "$1" "$2"; exit 1; }
backend=$(term_backend) || json_err backend "không có herdr (Ghostty) lẫn app Herdr (hc)"
err=$(term_up 2>&1 >/dev/null) || json_err "$backend" "$err"
existing=$(term_agent_exists "$AGENT")
[ -n "$existing" ] && { echo "{\"ok\":true,\"step\":\"exists\",\"backend\":\"$backend\",\"ref\":\"$existing\"}"; exit 0; }
# Như plannotator: phiên mở với --session-id do mình chọn, tin nhắn KHÔNG BAO GIỜ nằm trên dòng lệnh (đi qua poll của mod).
SID=$(uuidgen | tr 'A-Z' 'a-z')
python3 -c 'import json,os,sys,time;p=os.path.expanduser("~/.claude-atlas/chat-session.json");json.dump({"session":sys.argv[1],"at":time.time()},open(p,"w"))' "$SID"
ref=$(term_start_agent "$AGENT" "$ROOT" --session-id "$SID" --plugin-dir "$ROOT/mod" --append-system-prompt-file "$ROOT/mod/atlas-guide.md" --dangerously-skip-permissions 2>/tmp/atlas-session.$$) \
  || json_err start "$(cat /tmp/atlas-session.$$)"
rm -f /tmp/atlas-session.$$
echo "{\"ok\":true,\"step\":\"started\",\"backend\":\"$backend\",\"ref\":\"$ref\",\"session\":\"$SID\"}"
