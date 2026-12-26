---
name: atlas
description: Tìm đúng skill/agent/MCP/plugin ĐÃ CÀI cho một việc (tiếng Việt hoặc Anh), kể cả những skill chỉ hiện tên trong danh sách của bạn, và LIỆT KÊ ĐỦ mọi món của một chủ đề/bộ (vd "toàn bộ skill Blender", "có gì cho Godot"). Dùng khi không chắc món nào đã cài hợp với việc người dùng cần, hoặc người dùng hỏi "mình có skill/agent nào để…", "dùng gì để…", "liệt kê/toàn bộ … skill", "tủ đồ claude", "atlas". Find or fully list installed capabilities by meaning or by name.
---

# Atlas — tra tủ đồ Claude Code đã cài

Hơn 80% skill trên máy này chỉ hiện TÊN trong danh sách skill của bạn (mất mô tả vì ngân sách 1%). Atlas giữ mô tả đầy đủ, tìm theo nghĩa và theo tên, chạy hoàn toàn trên máy. CLI không cần server.

```bash
A="node /Users/TruongDinhDucTri/Personal/claude-atlas/apps/cli/src/main.ts"
```

## Chọn lệnh theo câu hỏi

| Câu hỏi | Lệnh | Vì sao |
|---|---|---|
| "dùng gì để X" / một việc cụ thể | `$A find "<nguyên chữ người dùng>" --k 10 --json` | xếp theo NGHĨA, món hợp nhất lên đầu |
| "toàn bộ / mọi / liệt kê / có những gì" về một chủ đề, bộ, tiền tố | `$A list "<chữ chính>" --json` | lấy HẾT món có chữ đó (tên, bộ cài, mô tả), đã gom theo việc, không cắt top-k, tức thì |
| câu "toàn bộ" kèm trọng tâm (vd "toàn bộ skill blender, đặc biệt game motion") | `list "blender"` **và** `find "animation nhân vật game, rig, mocap" --k all --json` | list cho độ phủ, find để chọn phần trọng tâm |
| chi tiết một món | `$A show <tên> --json` | mô tả đầy đủ, nơi cài |
| nguồn ngoài máy (engine, addon, asset free, món trả phí) | `cat ~/.claude-atlas/references.json` hoặc server: `python3 …/bin/atlas-ask.py refs` | Kho tham khảo — chưa cài, chỉ để biết |

- `--kind agent|skill|mcp|plugin` để lọc một loại. `find` nhận `--k all`.
- `find --json` có trường `task` (việc: motion · sim · export · optimize · camera · env · look · model · style · core · other) — dùng nó để gom nhóm.
- Khi server đang chạy (`curl -s 127.0.0.1:4747` trả lời), `bin/atlas-ask.py find|list` thấy thêm: Kho tham khảo, bộ cài, bước làm, 💰 phần trả phí, tóm tắt tiếng Việt.

## Trả lời "toàn bộ" cho đủ

1. Lấy hết ứng viên (list + find nhiều góc), **đọc mô tả từng món**, gom theo việc người dùng hỏi — không theo điểm số.
2. Trọng tâm lên đầu, chi tiết; phần còn lại vẫn liệt kê ngắn theo nhóm, không bỏ.
3. Gắn 💰 cho món có phần trả phí (người dùng chỉ đi đường miễn phí).
4. Cuối câu nói đã xem bao nhiêu món.

## Gọi món tìm được

Skill/command → Skill tool, tên bỏ dấu `/`. Agent → Agent tool, `subagent_type` bỏ dấu `@`. MCP → tool `mcp__<server>__*`. Hook tự chạy.
Mảng rỗng = không có món nào đã cài phù hợp → nói thật, đừng ép. Atlas chỉ đọc: không dùng nó để cài thêm hay sửa cấu hình.
