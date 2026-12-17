# Scanner Spec

Chỉ đọc. Không chạy script, không bật MCP, không chạy hook, không lưu giá trị bí mật. Mã: `packages/scanner/src/`.

## Gốc
`$CLAUDE_CONFIG_DIR` › `~/.claude` · `~/.claude.json` · project = khoá `projects` còn tồn tại (bỏ project có `.claude` trùng thư mục config) · managed `/Library/Application Support/ClaudeCode/managed-settings.json`.

## Nguồn → món
| Nguồn | Món |
|---|---|
| `<cfg>/skills/<dir>/SKILL.md`, `<proj>/.claude/skills/…` | skill (theo symlink, ghi remote git của nguồn thật) |
| `<cfg>/commands/**.md`, `<proj>/.claude/commands/**.md` | command |
| `<cfg>/agents/*.md`, `<proj>/.claude/agents/*.md` | agent |
| settings user / project / local / managed → `hooks` | hook (mọi kiểu: command · http · prompt · agent · mcp; kiểm script tồn tại) |
| `~/.claude.json` `mcpServers` (user) · `projects[p].mcpServers` (local) · `<proj>/.mcp.json` (project, kèm duyệt) | MCP (che env/headers) |
| `plugins/installed_plugins.json` (gộp cùng thư mục cài nhiều scope) + `<cfg>/skills/<x>/.claude-plugin` (skills-dir) | plugin → manifest (giữ trường lạ, chặn đường dẫn thoát) → layout mặc định: `skills/` `.claude/skills/` `commands/` `agents/` `output-styles/` `hooks/hooks.json` `.mcp.json` `.lsp.json` |
| `claude plugin list --json` (khi có CLI) | trạng thái bật/tắt chính thức, lỗi plugin, plugin `@builtin` |
| `claude plugin details <id>` (khi có CLI) | token always-on / on-invoke từng món |
| CLAUDE.md · CLAUDE.local.md · AGENTS.md · rules | instruction / rule (+ cây `@import`) |
| `<cfg>/projects/**/*.jsonl` | mức dùng: `<command-name>` = gõ · `Skill` = Claude gọi · `subagent_type` · `mcp__…` · `hook_success` · danh sách thật `skill_listing` · connector claude.ai từ `deferred_tools_delta` |

## Hiệu năng
Transcript: kiểm chuỗi trước khi parse JSON; cache theo (size, mtime) ở `~/.claude-atlas/usage-cache.json`. Quét toàn máy (~510 món, 414 MB transcript): ~7 giây (có CLI ~9 giây).

## Kiểm thử
`packages/scanner/test/`: dựng cây `~/.claude` giả — đủ 10 ca DoD (skill lẻ · plugin nhiều skill · plugin có agent · đường dẫn tuỳ chỉnh · MCP `.mcp.json` · MCP trong plugin · hook settings · cùng món nhiều scope · plugin tắt · trạng thái không xác minh) + YAML hỏng · symlink hỏng · đường dẫn thoát · không lộ bí mật · quét không sửa file · quét lại không trùng · home là project.
