<div align="center">

# 🧭 Claude Atlas

**Tủ đồ + người dẫn đường cho toàn bộ Claude Code đã cài trên máy anh.**
*Your installed Claude Code toolkit — seen, understood, searchable, and tidy.*

Notion để hiểu · Raycast để tìm · Resource Manager để dọn — chạy 100% trên máy, không cần API key.

![Tổng quan](docs/screenshots/overview.png)

</div>

---

## Vì sao có Atlas

Cài càng nhiều skill, agent, plugin, MCP cho Claude Code thì càng khó trả lời ba câu:

1. **Mình đang có gì?** Một plugin cài về có thể đẻ ra cả chục skill, agent, hook.
2. **Mỗi món làm gì, dùng khi nào, gọi sao?**
3. **Nên giữ gì, dọn gì?**

Còn một bệnh không ai thấy. Claude Code chỉ dành **1% cửa sổ ngữ cảnh** cho danh sách skill. Tràn ngân sách thì nó **bỏ mô tả của những skill ít dùng nhất**, chỉ giữ lại tên. Trên máy đã đo: **310 skill trong danh sách, chỉ 59 còn mô tả, tức 81% vô hình**. Món càng ít được gọi thì càng bị giấu kỹ.

Atlas đọc mọi thứ đã cài, cho anh **nhìn thấy, hiểu, tìm theo nhu cầu**, và giúp **chính Claude** tìm ra đúng món kể cả khi nó đang vô hình.

> Atlas **không cài thêm gì**. Nó quản lý những gì **đã có**.

## ✨ Tính năng

| | |
|---|---|
| 🗂️ **Kiểm kê đủ 6 loại + hơn thế** | Skill · command · agent · hook · MCP · plugin, cộng output style, LSP, CLAUDE.md, rules. Đọc được cả đồ nằm **bên trong plugin**, plugin dạng skills-dir, plugin dựng sẵn `@builtin`, và connector claude.ai |
| 👻 **Claude thật sự thấy gì** | Đọc **danh sách skill thật** Claude nhận được (từ transcript): món nào đủ mô tả, món nào chỉ còn tên, món nào không có |
| 🔎 **Tìm theo nhu cầu, tiếng Việt** | `atlas find "làm slide thuyết trình"`. Tìm theo **nghĩa** bằng EmbeddingGemma chạy trên máy, kèm "vì sao". Nói thật "không có" khi không có |
| 🤖 **Claude tự tra được** | Skill `/atlas` (và server MCP khi chính sách cho phép): Claude tự tìm đúng skill/agent trong tủ của anh trước khi làm việc |
| ✦ **Hiểu từng món** | AI (`claude -p` + haiku, **dùng gói Claude của anh**) viết tiếng Việt: làm gì · khi nào dùng · khi nào **không** · cách gọi · giới hạn. Quan hệ chỉ được chọn trong danh sách trích sẵn, **không bịa được** |
| 📊 **Mức dùng thật** | Tách **anh gõ** và **Claude tự gọi**, cộng bộ đếm trọn đời của Claude Code; biểu đồ 12 tuần; phán *giữ / xem lại / bỏ / mới* |
| 🛡️ **Soi lỗi và rủi ro** | Symlink hỏng, YAML hỏng, script hook không tồn tại, plugin bị chính sách chặn, bản bị che, trùng nội dung, quét an ninh 13 luật |
| 🖥️ **Giao diện dashboard sáng** | Thẻ bo tròn, biểu đồ donut · cột · đường, font Be Vietnam Pro: ⌘K chia nhóm · lối tắt theo việc (Thiết kế UI, Làm slide, Sửa lỗi…) · Thư viện · trang chi tiết kiểu Notion · Dọn tủ · ghim ⭐ món ruột |
| 🔒 **An toàn mặc định** | Chỉ đọc. Không chạy script, không bật MCP, không chạy hook, **không lưu giá trị bí mật**. Server chỉ mở trên `127.0.0.1`, có token và CSP |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/palette.png" alt="⌘K tìm theo nhu cầu"><br><sub><b>⌘K</b>: "thiết kế giao diện web đẹp" → frontend-design · impeccable · taste-skill</sub></td>
<td width="50%"><img src="docs/screenshots/detail.png" alt="Trang chi tiết"><br><sub><b>Chi tiết</b>: cách gọi, trạng thái, mức dùng, nguồn gốc, an ninh, nội dung gốc</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/library.png" alt="Thư viện"><br><sub><b>Thư viện</b>: lọc theo loại, nơi cài, mức dùng</sub></td>
<td><img src="docs/screenshots/cleanup.png" alt="Dọn tủ"><br><sub><b>Dọn tủ</b>: món dùng mà vô hình, món chưa dùng chiếm chỗ, trùng, bị che, hỏng</sub></td>
</tr>
</table>

## 🚀 Bắt đầu

**Cần:** Node ≥ 24 (chạy thẳng TypeScript, không cần build) · Claude Code.
**Tuỳ chọn:** `llama-embedding` + model EmbeddingGemma (`~/.cache/llama-embed/gemma-embed.gguf`) để tìm theo nghĩa. Thiếu thì Atlas tự lùi về tìm theo chữ.

```bash
git clone <repo> claude-atlas && cd claude-atlas
npm install
npm run build:web          # build giao diện một lần

npm run atlas -- scan      # quét (chỉ đọc, ~7 giây)
npm run atlas -- stats     # tổng quan
npm run serve              # mở giao diện ở http://127.0.0.1:4747
```

### Lệnh

```text
atlas scan [--no-cli] [--no-usage]   quét lại, lưu vào ~/.claude-atlas
atlas stats                          có gì · Claude thấy gì · dùng gì
atlas ls [--kind skill|agent|hook|mcp|plugin] [--scope user|project|plugin|claude_ai]
         [--plugin <tên>] [--invisible] [--unused] [--used] [--warnings] [--sort used] [--long]
atlas show <tên | /lệnh | @agent>    chi tiết một món
atlas find "<anh muốn làm gì>" [--k 10] [--kind agent] [--mode embed|bm25|hybrid]
atlas enrich [--limit 20] [--used]   AI tóm tắt từng món (tiếng Việt)
atlas eval [--all]                   chấm chất lượng tìm kiếm trên bộ đề
atlas serve [--no-open]              giao diện web
atlas export [--json] [--out file]   xuất cả tủ đồ ra Markdown / JSON
```

Thêm `--json` vào mọi lệnh để lấy dữ liệu máy đọc. Ví dụ:

```console
$ atlas find "xem video youtube rồi trả lời câu hỏi về nó" --k 2
 1. ● /watch:watch  skill · plugin watch@claude-video
      Watch a video (URL or local path). Downloads with yt-dlp, extracts frames…
      vì sao: gần nghĩa 45% · đã dùng 13 lần
```

### Mở bằng một cú bấm (macOS)

```bash
osacompile -o "launcher/Claude Atlas.app" launcher/atlas.applescript   # rồi kéo app vào Dock
```

### Gợi ý skill theo từng câu anh gõ

Bật trong **Dọn tủ → Gợi ý skill theo từng câu** (đi qua hộp xem trước, hoàn tác được). Hook `hook/atlas-suggest.mjs` hỏi server Atlas, tiêm tối đa 3 món thật sự hợp; Atlas tắt hay chậm thì im lặng.

### Cho Claude tự dùng Atlas

```bash
ln -s "$PWD/skill/atlas" ~/.claude/skills/atlas      # skill /atlas
# hoặc, nếu tổ chức cho phép thêm MCP:
claude mcp add atlas -s user -- node "$PWD/apps/mcp/src/server.ts"
```

## 📏 Chất lượng: đo bằng số

Bộ đề `eval/gold.jsonl` gồm câu tiếng Việt; mô tả skill thì 100% tiếng Anh.

| Cách tìm | top-1 | **top-3** | top-10 | "không có" đúng |
|---|---|---|---|---|
| Chỉ chữ (BM25) | 8% | 12% | 40% | — |
| **Chỉ nghĩa (EmbeddingGemma)** — mặc định | **60%** | **84%** | 84% | **2/2** |
| Lai (RRF) | 24% | 48% | 84% | — |

Kiểu lai thua vì khớp chữ tiếng Việt bắt nhầm các command viết tiếng Việt. Nên Atlas chỉ trộn chữ khi câu trông như một **tên** (có `/`, `:`, `@` hoặc chỉ một từ). Chạy `atlas eval --all` để tự đo lại.

> ⚠️ Bộ đề hiện do người viết code soạn. Câu thật của người dùng là phép thử thật; thêm dòng `{"q": "...", "expect": ["/skill"], "src": "anh"}` vào file.

## 🏗️ Kiến trúc

```
claude-atlas/
  packages/core      mô hình dữ liệu: Occurrence · Resource key · Relationship · Evidence
  packages/scanner   quét chỉ-đọc: plugin · skill · agent · hook · MCP · instructions · mức dùng · danh sách thật
  packages/store     node:sqlite (FTS5): catalog · lịch sử quét · mức dùng · nhật ký
  packages/search    EmbeddingGemma (llama.cpp) · BM25 · RRF · bộ chấm
  packages/intel     tóm tắt AI (claude -p) · quan hệ có ràng buộc · quét an ninh · chẩn đoán mô tả
  packages/actions   xem trước · áp dụng an toàn (băm · backup · atomic · nhật ký) · hoàn tác
  apps/cli           atlas …
  apps/server        API Hono (127.0.0.1 + token + CSP) + giao diện
  apps/web           React + Vite + Tailwind
  apps/mcp           atlas_find · atlas_show · atlas_stats (stdio)
  skill/atlas        skill để Claude tự tra
```

Nguyên tắc:
- **Quét trước, AI sau.** Catalog là nguồn sự thật; AI chỉ diễn giải.
- **Không đoán.** Mọi trạng thái kèm nguồn bằng chứng; không chắc thì ghi `unknown`.
- **Dùng đồ chính thức trước khi tự chế:** `claude plugin list --json` cho trạng thái và lỗi plugin, `claude plugin details` cho số token, attachment `skill_listing` trong transcript cho danh sách thật.

Chi tiết:
- [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md)
- [`docs/RESOURCE_SCHEMA.md`](docs/RESOURCE_SCHEMA.md)
- [`docs/SCANNER_SPEC.md`](docs/SCANNER_SPEC.md)
- kế hoạch đầy đủ: [`docs/PLAN.md`](docs/PLAN.md)
- nghiên cứu 34 nguồn: [`docs/RESEARCH-NOTES.md`](docs/RESEARCH-NOTES.md)

## 🔒 Riêng tư và an toàn

- **Chỉ đọc theo mặc định.** Atlas chỉ ghi vào `~/.claude/settings.json` (hoặc gọi `claude plugin`) khi anh **bấm Áp dụng** trong hộp xem trước; mọi lần đều có backup ở `~/.claude-atlas/backups/`, nhật ký ở `~/.claude-atlas/journal/`, và nút Hoàn tác. Dữ liệu riêng của Atlas nằm ở `~/.claude-atlas/` (đổi bằng `ATLAS_HOME`).
- **Không chạy code của ai.** Không chạy script plugin, không bật MCP server, không chạy hook.
- **Không lưu bí mật.** Biến môi trường và header của MCP chỉ giữ **tên khoá**; chuỗi trông như token bị che.
- **Transcript:** chỉ lấy thông tin phụ (tên tool, giờ, loại gọi). **Không lưu nội dung hội thoại.**
- **AI tóm tắt** chỉ chạy khi anh bấm hoặc gọi `atlas enrich`. Nội dung skill được gửi tới Claude qua chính `claude -p` của anh.

## 🗺️ Lộ trình

- [x] **Mốc 0–1 · Biết mình có gì**: máy quét, mức dùng, danh sách thật, CLI
- [x] **Mốc 2 · Tìm theo nhu cầu**: tìm theo nghĩa tiếng Việt, bộ đề có số, MCP và skill cho Claude
- [x] **Mốc 3 · Hiểu từng món**: giao diện web, tóm tắt AI, quét an ninh, chẩn đoán mô tả
- [x] **Mốc 4 · Dọn tủ có nút bấm**: `skillOverrides` (`name-only` trước), bật/tắt plugin (qua `claude plugin`), chặn agent. Xem trước (diff theo từng khoá) → khớp mã băm → backup → ghi atomic → nhật ký JSONL → **hoàn tác** (giống từng byte nếu file chưa bị ai đụng; nếu Claude Code đã ghi xen thì chỉ đảo phần của Atlas)
- [x] **Mốc 5**: hook gợi ý skill theo từng câu gõ (fail-open, 0,15 s) · bộ đồ cho từng project (`settings.local.json`) · đồ thị quan hệ · so sánh hai món · AI ghép quy trình (chỉ từ món đã cài) · `atlas export` · app mở một cú bấm (`launcher/`)
- [x] **Lấp v1**: model nhúng ấm (tìm 15–36 ms) · xem theo mục đích · Hiện trong Finder · quét Configuration · quẹt thẻ · copy prompt cho Claude tự sửa · trạng thái "bị cắt cụt"

## 🙏 Đứng trên vai người khác

Atlas lấy điểm mạnh từ việc đọc source của nhiều dự án mở:
- skill-issue: benchmark cách tìm
- meta-router: EmbeddingGemma, fail-open
- skills-viewer: tách anh gõ / Claude gọi, tóm tắt AI có ràng buộc
- agent-hud: `skillOverrides`, `settings.local.json`
- claude-usage: `deferred_tools_delta`, cách phán giữ/bỏ
- ccmcp: ghi file an toàn
- ccaudit: nhật ký có thể hoàn tác
- skills-janitor: luật an ninh
- claude-dashboard: bảo mật server

Danh sách đầy đủ trong [`docs/RESEARCH-NOTES.md`](docs/RESEARCH-NOTES.md).

## Giấy phép

MIT
