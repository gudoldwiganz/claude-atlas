# Resource Schema

Nguồn sự thật: `packages/core/src/model.ts`.

## Bốn thực thể
| Thực thể | Là gì | Khoá |
|---|---|---|
| **Source** | nơi chứa: `user` · `project` · `local` · `managed` · `plugin` · `claude_ai` | `scope` (+ `projectRoot` / `pluginId`) |
| **Occurrence** | một bản thể vật lý — **không bao giờ gộp** | `id = sha1(kind + đường dẫn khai báo [+ khoá con])` |
| **Resource** | một tài nguyên chuẩn hoá = nhóm occurrence cùng **khoá** | `key = kind + tên gọi` (command dùng chung không gian `skill:` vì Claude Code đã gộp) |
| **Relationship** | `contains` · `shadows` · `duplicate_of` · `similar_to` · `invokes` · `delegates` · `references` · `requires` | `from → to` + `evidence` |

## Tên gọi
- Skill: **tên thư mục** (Claude Code gọi theo thư mục; `name` frontmatter chỉ là tên hiển thị → `meta.displayName`). Plugin: `/<plugin>:<skill>`.
- Agent: `@<name>` / `@<plugin>:<name>`. MCP: `mcp__<server>__*`. Hook: tên sự kiện.

## Trạng thái (mỗi chiều kèm `evidence: { source, ref, confidence }`)
| Chiều | Giá trị | Nguồn |
|---|---|---|
| installed | yes/no/unknown | file |
| enabled | yes/no/unknown | `claude plugin list --json` › `enabledPlugins` › `skillOverrides` › `permissions.deny` |
| listing | full / name-only / hidden / unknown | attachment `skill_listing` mới nhất (project-scope chỉ kết luận khi cùng project) |
| effective | yes/no | resolver theo loại |
| usage | typed · auto · lifetime · lastUsed · weekly · verdict | transcript + `~/.claude.json skillUsage` |

## Luật ưu tiên (resolver)
- Skill: managed > user > project/local > plugin; cùng tên thì skill thắng command.
- Agent: managed > project > user > plugin. MCP: local > project > user > plugin.
- Hook, CLAUDE.md, rule: **cộng dồn**. Mỗi project là một "thế giới" riêng.

## Phán mức dùng
`keep` dùng ≤ 30 ngày (hoặc ≥ 20 lần và ≤ 90 ngày) · `review` 30–90 ngày · `drop` > 90 ngày hoặc chưa từng (quá 14 ngày ân hạn) · `new` < 14 ngày chưa dùng. Ngày cài ước tính từ lúc tạo thư mục/symlink.
