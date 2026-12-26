#!/bin/bash
# Mở Claude Atlas từ con số 0 bằng MỘT lệnh — khuôn y hệt /buyee-connect:hq (mochi-hq.sh).
# Chạy lại bao nhiêu lần cũng được: cái gì đang chạy thì để yên.
#   1. Terminal: herdr trong Ghostty, hoặc app Herdr (hc) — bin/term.sh chọn, chưa mở thì mở
#   2. Server Atlas   (chưa trả lời ở :4747 thì mở terminal "atlas-server" và chạy, để anh NHÌN THẤY nó)
#   3. Phiên "atlas"  (bin/atlas-chat-session.sh — CHỈ phiên này nạp mod cầu nối bằng --plugin-dir,
#                      các phiên khác không đụng tới, giống Mochi) → đợi tới khi nó điểm danh với server
#   4. Mở trình duyệt vào http://127.0.0.1:4747
# Tuỳ chọn: --no-browser · --restart (tắt đúng server Atlas đang giữ cổng rồi chạy lại)
# Dòng cuối luôn là 1 dòng JSON. Không đóng pane / tab / workspace nào.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOME_A="$HOME/.claude-atlas"
PORT="${ATLAS_PORT:-4747}"
URL="http://127.0.0.1:$PORT"
NO_BROWSER=false RESTART=false
for a in "$@"; do case "$a" in --no-browser) NO_BROWSER=true ;; --restart) RESTART=true ;; esac; done

fail() { python3 -c 'import json,sys;print(json.dumps({"ok":False,"step":sys.argv[1],"error":sys.argv[2]},ensure_ascii=False))' "$1" "$2"; exit 1; }
log() { echo "[atlas-up] $*" >&2; }

# Ai đang giữ cổng? atlas = server Atlas trả lời · other = có tiến trình nghe nhưng không phải Atlas (vd Mochi HQ) · none
port_owner() {
  local b out
  b=$(cat "$HOME_A/bridge-token" 2>/dev/null || true)
  out=$(curl -s -m 2 -H "Authorization: Bearer $b" "$URL/bridge/health" 2>/dev/null || true)
  if grep -q '"app":"claude-atlas"' <<<"$out"; then echo atlas; return; fi
  if [ -n "$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null)" ]; then echo other; else echo none; fi
}

# Phiên atlas đã điểm danh với server chưa? (đọc token MỖI LẦN: server đổi token mỗi lần khởi động)
atlas_connected() {
  local t
  t=$(cat "$HOME_A/token" 2>/dev/null) || return 1
  curl -s -m 3 -H "x-atlas-token: $t" "$URL/api/chat/sessions" 2>/dev/null \
    | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(1)
sys.exit(0 if any(s.get("atlas") for s in d.get("sessions",[])) else 1)'
}

# 1. Terminal
# Anh dùng herdr TUI (trong Ghostty), KHÔNG dùng app Herdr ⇒ mặc định herdr; muốn app thì gọi với ATLAS_BACKEND=hc.
export ATLAS_BACKEND="${ATLAS_BACKEND:-herdr}"
source "$ROOT/bin/term.sh"
backend=$(term_backend) || fail backend "không có herdr (Ghostty) lẫn app Herdr (hc) — cài một trong hai"
export TERM_BACKEND="$backend"
err=$(term_up 2>&1 >/dev/null) || fail "$backend" "$err"

# 2. Server
owner=$(port_owner)
[ "$owner" = other ] && fail server "cổng $PORT đang bị chương trình khác giữ (thường là Mochi HQ). Atlas và Mochi dùng chung cổng này — tắt Mochi HQ trước, hoặc chạy với ATLAS_PORT=<cổng khác>."
if [ "$owner" = atlas ] && $RESTART; then
  pid=$(python3 -c 'import json,os;print(json.load(open(os.path.expanduser("~/.claude-atlas/server.json"))).get("pid",""))' 2>/dev/null || true)
  [ -n "$pid" ] || pid=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -1)
  log "tắt server Atlas cũ (pid $pid)"; kill "$pid" 2>/dev/null
  for _ in $(seq 1 20); do [ "$(port_owner)" = none ] && break; sleep 0.5; done
  owner=$(port_owner)
fi
started_server=false
if [ "$owner" != atlas ]; then
  [ -f "$ROOT/apps/web/dist/index.html" ] || log "⚠️ chưa build giao diện — chạy: npm run build:web"
  # Pane herdr chạy zsh của anh ⇒ nvm nạp sẵn, `node` đúng bản v24 (bài học app launcher cũ: node nằm ở nvm, không ở /opt/homebrew).
  # Dùng lại tab atlas-server cũ (nếu còn) thay vì đẻ thêm tab mỗi lần --restart (26/12: thừa một tab vỏ trống).
  reuse=""; old_pane=$(cat "$HOME_A/server-pane" 2>/dev/null || true)
  if [ "$backend" = herdr ] && [ -n "$old_pane" ] && "$HERDR" pane get "$old_pane" >/dev/null 2>&1; then reuse="$old_pane"; fi
  pane=$(TERM_REUSE_PANE="$reuse" term_run atlas-server "$ROOT" "ATLAS_PORT=$PORT node apps/server/src/server.ts --no-open") \
    || fail server "không mở được terminal cho server ($backend)"
  [ "$backend" = herdr ] && echo -n "$pane" > "$HOME_A/server-pane"
  for _ in $(seq 1 60); do [ "$(port_owner)" = atlas ] && break; sleep 0.5; done
  [ "$(port_owner)" = atlas ] || fail server "server không lên sau 30 s — xem tab atlas-server"
  started_server=true
fi

# 3. Phiên atlas
sess=$(bash "$ROOT/bin/atlas-chat-session.sh" | tail -1)
grep -q '"ok":true' <<<"$sess" || fail session "$sess"
connected=false
# Phiên mới cần ~vài chục giây để mở + nối; phiên CÓ SẴN mà 10 s không nối = nó được mở khi chưa có mod ⇒ báo luôn.
tries=60; grep -q '"step":"exists"' <<<"$sess" && tries=5
for _ in $(seq 1 $tries); do atlas_connected && { connected=true; break; }; sleep 2; done

# 4. Trình duyệt
$NO_BROWSER || open "$URL"

python3 -c 'import json,sys
s=json.loads(sys.argv[5])
print(json.dumps({"ok":True,"backend":sys.argv[1],"url":sys.argv[2],"started_server":sys.argv[3]=="true","atlas_connected":sys.argv[4]=="true","session_step":s.get("step"),"pane":s.get("ref")},ensure_ascii=False))' \
  "$backend" "$URL" "$started_server" "$connected" "$sess"
