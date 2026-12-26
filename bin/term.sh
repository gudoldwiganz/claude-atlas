#!/bin/bash
# Lớp terminal chung (chép từ Mochi HQ, đổi nhãn sang Claude Atlas): một chỗ duy nhất biết nói chuyện với herdr (trong Ghostty) hoặc
# herdr-core (`hc`, của app Herdr). mochi-hq.sh / ensure-session.sh `source` file này; server/index.ts
# gọi thẳng: `bash term.sh keys mochi esc`.
#
# Chọn backend (term_backend):
#   1. ATLAS_BACKEND=herdr|hc  → ép
#   2. gọi từ trong app Herdr      → hc (HC_TERMINAL_ID có giá trị, hc đang chạy)
#   3. bên nào đang chạy sẵn       → herdr trước (cách cũ), rồi hc
#   4. chưa bên nào chạy           → bên nào đã cài: herdr (+ Ghostty) trước, rồi app Herdr / hc
#
# Mọi hàm in lỗi ra stderr và trả mã ≠ 0; không hàm nào đóng pane / terminal có sẵn.

HERDR="$(command -v herdr || echo "$HOME/.local/bin/herdr")"
HC="$(command -v hc || command -v herdr-core || echo "$HOME/.local/bin/hc")"
HERDR_APP="${ATLAS_HERDR_APP:-/Applications/Herdr.app}"
TERM_WS_LABEL="Claude Atlas"

_tlog() { echo "[term] $*" >&2; }
# Hỏi lại tối đa 3 lần: 26/12 herdr đang bận trả lời hụt MỘT lần ⇒ script nhảy sang app Herdr, mở server + phiên atlas nhầm bên.
_herdr_running() { local i; for i in 1 2 3; do "$HERDR" status server 2>/dev/null | grep -q "status: running" && return 0; sleep 0.7; done; return 1; }
_hc_running() { "$HC" server status >/dev/null 2>&1; }
_has_ghostty() { [ -d /Applications/Ghostty.app ] || [ -d "$HOME/Applications/Ghostty.app" ]; }

term_backend() {
  if [ -n "${TERM_BACKEND:-}" ]; then echo "$TERM_BACKEND"; return 0; fi
  local b="${ATLAS_BACKEND:-}"
  if [ -z "$b" ]; then
    # Đang gọi từ trong app Herdr (hc đặt HC_TERMINAL_ID) → dùng hc, kể cả khi herdr/Ghostty cũng đang chạy.
    if [ -n "${HC_TERMINAL_ID:-}" ] && [ -x "$HC" ] && _hc_running; then b=hc
    elif [ -x "$HERDR" ] && _herdr_running; then b=herdr
    elif [ -x "$HC" ] && _hc_running; then b=hc
    elif [ -x "$HERDR" ] && _has_ghostty; then b=herdr
    elif [ -x "$HC" ] || [ -d "$HERDR_APP" ]; then b=hc
    else
      _tlog "không có herdr (Ghostty) lẫn app Herdr (hc)"
      return 1
    fi
  fi
  case "$b" in herdr|hc) ;; *) _tlog "ATLAS_BACKEND='$b' không hợp lệ (herdr|hc)"; return 1 ;; esac
  # export: term_run/term_wait_output gọi term_backend trong $(...) (subshell) — không export thì mỗi lần
  # chọn lại từ đầu, và hai lần chọn có thể lệch nhau (2026-12-18: chọn hc, server lại chạy bên herdr).
  export TERM_BACKEND="$b"
  echo "$b"
}

# Bảo đảm backend sẵn sàng. herdr: mở Ghostty + herdr nếu chưa. hc: mở app Herdr nếu chưa,
# không có app thì `hc server start`. Chỉ tin kết quả vòng lặp, không hỏi lại lần hai
# (2026-12-18: lần hỏi lại trả lệch → báo "không lên" sau 0.5s dù herdr vẫn chạy).
term_up() {
  local b out rc ok=false
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    # pgrep không thấy Ghostty người dùng tự mở (khác phiên), ps thì thấy. Lấy ra biến rồi mới grep:
    # `ps | grep -q` dưới pipefail ra 141 (SIGPIPE) khi grep thoát sớm.
    local procs; procs=$(ps -axo comm=)
    if ! grep -q "Ghostty.app/Contents/MacOS/ghostty$" <<<"$procs"; then
      _tlog "mở Ghostty + herdr"
      open -na Ghostty --args -e "$HERDR"
    fi
    for _ in $(seq 1 30); do
      out=$("$HERDR" status server 2>&1); rc=$?
      if grep -q "status: running" <<<"$out"; then ok=true; break; fi
      sleep 1
    done
    $ok || { _tlog "herdr server không trả 'status: running' sau 30 lần hỏi (rc=$rc): $out"; return 1; }
  else
    local procs; procs=$(ps -axo comm=)
    if ! grep -q "Herdr.app/Contents/MacOS/Herdr$" <<<"$procs" && [ -d "$HERDR_APP" ]; then
      _tlog "mở app Herdr"
      open -a "$HERDR_APP"
    fi
    for i in $(seq 1 30); do
      out=$("$HC" server status 2>&1); rc=$?
      if [ $rc -eq 0 ]; then ok=true; break; fi
      # Không có app (hoặc app chưa kéo core lên sau 10s) → tự start core.
      [ "$i" = 10 ] && "$HC" server start >/dev/null 2>&1
      sleep 1
    done
    $ok || { _tlog "hc server không lên sau 30 lần hỏi (rc=$rc): $out"; return 1; }
  fi
}

# herdr: id workspace "Mochi HQ" (rỗng nếu chưa có).
_herdr_ws() {
  "$HERDR" workspace list 2>/dev/null | python3 -c '
import json,sys
for w in json.load(sys.stdin).get("result",{}).get("workspaces",[]):
    if w.get("label")==sys.argv[1]: print(w["workspace_id"]); break
' "$TERM_WS_LABEL"
}

# herdr: tab mới tên $1 ở cwd $2 trong workspace "Mochi HQ" (tạo workspace nếu chưa có) → in pane id.
_herdr_new_pane() {
  local name="$1" cwd="$2" ws created pane tab
  ws=$(_herdr_ws)
  if [ -n "$ws" ]; then
    created=$("$HERDR" tab create --workspace "$ws" --cwd "$cwd" --label "$name" --no-focus)
  else
    _tlog "tạo workspace $TERM_WS_LABEL"
    created=$("$HERDR" workspace create --cwd "$cwd" --label "$TERM_WS_LABEL" --no-focus)
  fi
  pane=$(echo "$created" | python3 -c 'import json,sys;print(json.load(sys.stdin)["result"]["root_pane"]["pane_id"])' 2>/dev/null) \
    || { _tlog "tạo pane lỗi: $created"; return 1; }
  tab=$(echo "$created" | python3 -c 'import json,sys;print(json.load(sys.stdin)["result"]["tab"]["tab_id"])' 2>/dev/null)
  [ -n "$tab" ] && "$HERDR" tab rename "$tab" "$name" >/dev/null 2>&1
  echo "$pane"
}

# hc: app Herdr chỉ hiện terminal có label herdr.space + herdr.tab (id lạ → app tự tạo space/tab mới).
# Thiếu label thì terminal chạy ngầm, không thấy trong app (2026-12-18). Space "Mochi HQ", mỗi terminal một tab.
_hc_place() { echo --label herdr.space=claude-atlas --label "herdr.tab=claude-atlas-$1"; }
_hc_name_in_app() {
  command -v herdr-app >/dev/null 2>&1 || return 0
  # App tạo tab sau `hc run --bg` một nhịp; trước đó tab.rename trả {"error":"no tab …"} (rc vẫn 0) → thử lại ≤5s.
  local i
  for i in $(seq 1 20); do
    herdr-app do tab.rename "{\"id\":\"claude-atlas-$1\",\"name\":\"$1\"}" 2>&1 | grep -q '"error"' || break
    sleep 0.25
  done
  herdr-app do space.rename '{"id":"claude-atlas","name":"Claude Atlas"}' >/dev/null 2>&1
  return 0
}

# Chạy một chương trình thường (server) trong terminal nhìn thấy được, tên $1, cwd $2, lệnh $3 → in ref.
term_run() {
  local name="$1" cwd="$2" cmd="$3" b pane out
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    # TERM_REUSE_PANE: pane cũ của chính chương trình này (vừa được tắt để chạy lại), khỏi đẻ thêm tab.
    # Pane cũ đang đứng ở thư mục của bản cũ (vd bản plugin trong ~/.claude/plugins): phải cd, không thì chạy lại đúng bản cũ.
    pane="${TERM_REUSE_PANE:-}"
    [ -z "$pane" ] || cmd="cd $(printf '%q' "$cwd") && $cmd"
    [ -n "$pane" ] || pane=$(_herdr_new_pane "$name" "$cwd") || return 1
    "$HERDR" pane run "$pane" "$cmd" >/dev/null || { _tlog "không chạy được lệnh trong pane $pane"; return 1; }
    echo "$pane"
  else
    # --no-parent --outlive-parent: không thì hc coi nó là con của shell gọi lệnh — shell đó thoát là nó chết theo.
    # env PATH="$PATH": terminal hc do daemon app Herdr tạo, PATH tối giản của launchd (không có ~/.bun/bin
    # vì bun nằm trong .zshrc, zsh -lc không đọc) → 2026-12-18 "command not found: bun", báo sai "không lên sau 30s".
    out=$("$HC" run --bg --json --name "$name" --cwd "$cwd" --no-parent --outlive-parent --label app=claude-atlas $(_hc_place "$name") -- /usr/bin/env PATH="$PATH" /bin/zsh -lc "$cmd" 2>&1) \
      || { _tlog "hc run lỗi: $out"; return 1; }
    _hc_name_in_app "$name"
    echo "$name"
  fi
}

# Đợi terminal $1 in ra chữ $2, tối đa $3 giây.
term_wait_output() {
  local ref="$1" match="$2" secs="${3:-30}" b
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    "$HERDR" pane wait-output "$ref" --match "$match" --timeout "$((secs * 1000))" >/dev/null
  else
    # Đọc màn hình thay vì `hc wait --output`: cái đó chỉ thấy chữ in SAU khi bắt đầu đợi → lỡ mất nếu
    # chương trình in nhanh hơn.
    for _ in $(seq 1 "$secs"); do
      "$HC" read "$ref" 2>/dev/null | grep -qF "$match" && return 0
      sleep 1
    done
    return 1
  fi
}

# Có agent / terminal sống tên $1 không. In ref nếu có.
term_agent_exists() {
  local name="$1" b
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    local p
    p=$("$HERDR" agent list 2>/dev/null | python3 -c '
import json,sys
for a in json.load(sys.stdin).get("result",{}).get("agents",[]):
    if a.get("name")==sys.argv[1]: print(a["pane_id"]); break
' "$name")
    [ -n "$p" ] && echo "$p"
  else
    # Không có thì hc in lỗi ra stderr, stdout rỗng → coi như không có.
    "$HC" get "$name" --json 2>/dev/null | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(1)
sys.exit(0 if d.get("state")=="live" else 1)
' && echo "$name"
  fi
}

# Mở Claude Code tên $1 ở cwd $2 với các đối số còn lại (vd --plugin-dir <mod>) → in ref.
term_start_agent() {
  local name="$1" cwd="$2" b pane out
  shift 2
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    pane=$(_herdr_new_pane "$name" "$cwd") || return 1
    [ -z "${TERM_PANE_ENV:-}" ] || "$HERDR" pane run "$pane" "export $TERM_PANE_ENV" >/dev/null 2>&1
    # Tab mới: shell còn đang nạp (direnv, nvm…) thì herdr báo agent_pane_busy. Đợi rồi thử lại, tối đa ~20 s.
    local i
    for i in 1 2 3 4 5 6 7 8 9 10; do
      out=$("$HERDR" agent start "$name" --kind claude --pane "$pane" --timeout 120000 -- "$@" 2>&1)
      grep -q 'agent_pane_busy' <<<"$out" || break
      sleep 2
    done
    if grep -q '"error"' <<<"$out"; then _tlog "agent start lỗi (pane $pane): $out"; return 1; fi
    echo "$pane"
  else
    out=$("$HC" run --bg --json --name "$name" --cwd "$cwd" --no-parent --outlive-parent --label app=claude-atlas $(_hc_place "$name") -- /usr/bin/env PATH="$PATH" claude "$@" 2>&1) \
      || { _tlog "hc run claude lỗi: $out"; return 1; }
    _hc_name_in_app "$name"
    echo "$name"
  fi
}

# Nhấn phím vào agent $1 (vd esc).
term_keys() {
  local name="$1" b out
  shift
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    out=$("$HERDR" agent send-keys "$name" "$@" 2>&1)
    ! grep -q '"error"' <<<"$out"
  else
    "$HC" keys "$name" "$@" >/dev/null 2>&1
  fi
}

# In màn hình gần nhất của agent $1 ($2 dòng).
term_read() {
  local name="$1" lines="${2:-40}" b
  b=$(term_backend) || return 1
  if [ "$b" = herdr ]; then
    "$HERDR" agent read "$name" --source recent-unwrapped --lines "$lines"
  else
    "$HC" read "$name" | tail -n "$lines"
  fi
}

# Chạy thẳng: bash term.sh <backend|up|exists|keys|read> …
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  set -uo pipefail
  sub="${1:-}"; shift || true
  case "$sub" in
    backend) term_backend ;;
    up) term_up ;;
    exists) term_agent_exists "$@" ;;
    keys) term_keys "$@" ;;
    read) term_read "$@" ;;
    *) echo "dùng: term.sh backend|up|exists <tên>|keys <tên> <phím…>|read <tên> [dòng]" >&2; exit 2 ;;
  esac
fi
