---
name: atlas-up
description: Mở / khởi động lại Claude Atlas bằng MỘT lệnh ("mở Atlas", "bật Atlas", "start Atlas", "khởi động lại Atlas", "restart Atlas"), hoặc khi web Atlas báo server chưa chạy / chat không nối. Bật terminal (herdr trong Ghostty hoặc app Herdr) nếu chưa mở, chạy server Atlas trong một tab nhìn thấy được, mở phiên Claude "atlas" có mod cầu nối (chỉ phiên đó nạp mod), đợi nó nối rồi mở trình duyệt ở http://127.0.0.1:4747. Chạy lại bao nhiêu lần cũng được. KHÔNG dùng skill này để TÌM skill/agent — việc đó là /atlas.
argument-hint: "[--restart] [--no-browser]"
---

# /atlas-up — mở Claude Atlas (khuôn /buyee-connect:hq)

Người dùng không phải nhớ lệnh nào. Được nhờ mở Atlas thì chạy đúng một lệnh dưới đây rồi báo kết quả.

| Người dùng nói | Thêm |
|---|---|
| "mở / bật Atlas" | (không có) |
| "restart / khởi động lại Atlas" | `--restart` |
| "đừng mở trình duyệt" | `--no-browser` |

## Bước 1 — Chạy

```bash
bash ~/Personal/claude-atlas/bin/atlas-up.sh $ARGUMENTS
```

Script làm lần lượt, cái gì đang chạy thì để yên:
1. Terminal: herdr (mở Ghostty nếu chưa) hoặc app Herdr (`hc`).
2. Server chưa trả lời ở :4747 → tab **atlas-server**, chạy `node apps/server/src/server.ts --no-open`.
   Cổng 4747 bị chương trình khác giữ (thường là Mochi HQ) → dừng, báo rõ, KHÔNG tắt Mochi hộ.
3. Phiên **atlas** chưa có → `bin/atlas-chat-session.sh` mở nó với `--plugin-dir mod` (chỉ phiên này nạp mod cầu nối).
   Đợi tối đa 120 s cho tới khi phiên điểm danh với server.
4. Mở trình duyệt.

Dòng cuối là JSON: `{"ok":true,"backend":…,"url":…,"started_server":…,"atlas_connected":…,"session_step":"started|exists","pane":…}`.

## Bước 2 — Báo (một hai câu)

- `ok:true, atlas_connected:true` → Atlas đã mở ở http://127.0.0.1:4747, phiên atlas đã nối.
- `atlas_connected:false` → đọc màn hình phiên: `source ~/Personal/claude-atlas/bin/term.sh && term_read atlas 40`,
  báo đúng chỗ kẹt (hộp thoại trust folder, đăng nhập…). Không tự bấm thay người dùng.
  Nếu `session_step:"exists"` mà không nối: phiên atlas cũ được mở khi chưa có mod → bảo người dùng đóng tab atlas rồi chạy lại.
- `ok:false` → báo `step` + `error` nguyên văn.
- Vừa `--restart` → nhắc tải lại trang (Cmd+R), vì server đổi token mỗi lần chạy.

## Không làm

- Không đóng / kill pane, tab, workspace có sẵn. Không tắt Mochi HQ.
- Không chạy server bằng Bash nền ẩn — luôn trong tab herdr / app Herdr để người dùng nhìn thấy.
- Không bật plugin `atlas-chat` cho mọi phiên (`claude plugin enable`) — mod chỉ nạp vào phiên atlas.
