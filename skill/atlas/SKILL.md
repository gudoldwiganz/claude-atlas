---
name: atlas
description: Tìm đúng skill/agent/MCP/plugin ĐÃ CÀI cho một việc (tiếng Việt hoặc Anh), kể cả những skill chỉ hiện tên trong danh sách của bạn. Dùng khi không chắc món nào đã cài hợp với việc người dùng cần, hoặc người dùng hỏi "mình có skill/agent nào để…", "dùng gì để…", "tủ đồ claude", "atlas". Find the right installed capability by meaning.
---

# Atlas — tra tủ đồ Claude Code đã cài

Hơn 80% skill trên máy này chỉ hiện TÊN trong danh sách skill của bạn (mất mô tả vì ngân sách 1%). Atlas tìm trên mô tả đầy đủ, theo nghĩa, chạy hoàn toàn trên máy.

## Cách dùng

```bash
node /Users/TruongDinhDucTri/Personal/claude-atlas/apps/cli/src/main.ts find "<việc người dùng muốn làm, nguyên chữ của họ>" --k 5 --json
```

- Thêm `--kind agent` (hoặc `skill`, `mcp`, `plugin`) nếu chỉ cần một loại.
- Kết quả có `invocation` + `why`. Skill/command → gọi bằng Skill tool với tên bỏ dấu `/`. Agent → Agent tool với `subagent_type` bỏ dấu `@`. MCP → dùng các tool `mcp__<server>__*`. Hook tự chạy, không gọi tay.
- Mảng rỗng = không có món nào đã cài phù hợp → nói thật vậy, đừng ép.
- Chi tiết một món: `… main.ts show <tên> --json`. Tổng quan: `… main.ts stats`.
- Atlas chỉ đọc. Không dùng nó để cài thêm hay sửa cấu hình.
