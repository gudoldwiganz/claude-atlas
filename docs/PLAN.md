# 🧭 CLAUDE ATLAS — Kế hoạch tối thượng

## Context

**Vì sao làm.** Anh cài rất nhiều thứ cho Claude Code nhưng không làm chủ được nó. Ba nỗi đau anh nêu: *không nhớ mình có gì · không biết bên trong mỗi gói có gì · không có chỗ sắp xếp, tìm theo nhu cầu, dọn đồ trùng/vô dụng*. Anh muốn **Notion + Raycast + Resource Manager** cho đồ **đã cài**, không phải đi cài thêm.

**Số đo trên máy (17/12/2026, đo bằng lệnh):**

| Đo | Số |
|---|---|
| Skill của anh · skill trong plugin | 217 · 105 (17 plugin, 13 bật) |
| Agent của anh · agent trong plugin · MCP user | 49 · 9 · 5 (+ connector claude.ai) |
| Skill từng được gọi (`skillUsage`) | **11 / 217** |
| Danh sách skill Claude THẬT SỰ nhận (attachment `skill_listing` trong transcript) | **311 skill, chỉ 59 có mô tả (19%), 252 chỉ còn tên (81%)**, 29.997 ký tự = trần 1% ngữ cảnh |
| Mô tả skill có tiếng Việt | **0 / 217** (anh gõ tiếng Việt) |

**Bệnh thật:** không phải tốn token. Là **vô hình**: 81% skill mất mô tả nên Claude không biết khi nào gọi; ít gọi thì càng bị giấu.

**Kết quả mong muốn:** anh nhìn, hiểu, tìm và dọn được mọi thứ; **chính Claude cũng dùng Atlas để tự tìm đúng món**.

**Đầu vào của kế hoạch:**
- kế hoạch GPT 67 trang, chấm lại: đúng khoảng 80%, giữ khung tư duy, đảo hai chỗ;
- 34 nguồn: 17 repo đọc source, 7 repo xem ảnh giao diện, cộng tài liệu chính thức;
- ghi chú nghiên cứu: `~/Personal/claude-atlas/docs/RESEARCH-NOTES.md`.

**Quyết định đã chốt với anh:** TypeScript · em viết hết · nhanh nhất có thể · repo `~/Personal/claude-atlas` (đã có `git init`, chỉ có `docs/`).

---

## 1. Bảy nguyên tắc

1. **Quét trước, AI sau.** Catalog là nguồn sự thật; AI chỉ diễn giải, không ghi đè dữ liệu quét. *(GPT)*
2. **Không đoán.** Mỗi trạng thái kèm **nguồn bằng chứng**; không có thì `unknown`. *(GPT)*
3. **Mặc định chỉ đọc.** Mọi thay đổi: xem trước → backup → nhật ký → hoàn tác. *(GPT · ccaudit · ccmcp)*
4. **Không chạy code của ai.** Không chạy script, không bật MCP, không chạy hook, không lưu giá trị bí mật. *(GPT)*
5. **Dùng đồ chính thức trước khi tự chế:** `claude plugin details|list|enable|disable`, `claude mcp`, `skillOverrides`, transcript. *(GPT, đã kiểm có thật)*
6. **Mốc nào xong cũng dùng được liền.** Không có phase móng vô hình. *(sửa GPT)*
7. **Phục vụ cả anh lẫn Claude:** web cho anh, CLI + MCP cho Claude. *(sửa GPT)*

---

## 2. Phạm vi dữ liệu — 5 nhóm của GPT, quét chỉ-đọc ngay mốc 1

| Nhóm | Thành phần | Mức trong v1 |
|---|---|---|
| Capabilities | Skill · command cũ (hiểu là skill) · agent · output style · workflow | đầy đủ |
| Integrations | MCP (user · local · project · plugin · claude.ai) · hook (mọi kiểu) · LSP | MCP + hook đầy đủ; LSP chỉ siêu dữ liệu |
| Packages | Plugin (cài thường · skills-dir `<tên>@skills-dir` · synced) · marketplace | đầy đủ |
| Instructions | CLAUDE.md · CLAUDE.local.md · AGENTS.md · rules · auto memory | kiểm kê + kích thước + thứ tự đọc |
| Configuration | settings (user/project/local/managed) · keybindings · theme · monitor | siêu dữ liệu |

---

## 3. Mô hình dữ liệu (4 thực thể của GPT + vá lỗ "khi nào là cùng một món")

- **Source**: user / project:\<path\> / local / managed / plugin:\<id\> / claude.ai.
- **Occurrence**: một bản thể vật lý, `id = sha1(kind + realpath)`. Không bao giờ gộp.
- **Resource**: `key = kind + tên gọi` (vd `skill:/superpowers:brainstorming`, `agent:@code-reviewer`, `mcp:notion`). Các occurrence cùng `key` là cùng resource. **Resolver theo từng loại** chọn bản có hiệu lực; bản còn lại gắn `shadowed`. Luật ưu tiên lấy từ tài liệu: skill enterprise > personal > project; skill thắng command trùng tên; plugin skill có namespace; agent project > user; MCP local > project > user; hook và CLAUDE.md thì cộng dồn. Mốc 1 kiểm lại từng luật trên fixture.
- **Relationship**: `contains` · `shadows` · `duplicate_of` (cùng hash nội dung) · `similar_to` (gần nghĩa) · `invokes / delegates / references` (AI chỉ được chọn trong danh sách ứng viên trích sẵn) · `requires` (MCP, tool, binary).
- **Evidence**: mỗi trạng thái và mỗi nhận định AI đều ghi `source` (file · cli · transcript · ai · manual) + `confidence`.

**Trạng thái 7 chiều:**
- 6 chiều của GPT: discovery · installation · configuration · availability · runtime · usage.
- ➕ **listing**: `full` / `name-only` / `hidden`. Lấy **từ `skill_listing` thật** trong transcript mới nhất; không có transcript thì ước tính theo ngân sách 1% và gắn nhãn *ước tính*.

**Lưu trữ:** `~/.claude-atlas/atlas.db` (SQLite có sẵn trong Node 24 qua `node:sqlite`, không ORM). Các bảng:

| Bảng | Giữ gì |
|---|---|
| `sources` · `occurrences` · `resources` · `relationships` | bản đồ tài nguyên |
| `contents` | hash nội dung + đoạn trích |
| `knowledge` | tóm tắt AI |
| `evidence` | nguồn bằng chứng của mỗi trạng thái |
| `scan_runs` | lịch sử quét + so khác giữa hai lần |
| `usage_events` | mức dùng |
| `action_log` | nhật ký thay đổi |

Vector lưu file nhị phân riêng.

---

## 4. Máy quét (packages/scanner)

1. **Gốc**: `CLAUDE_CONFIG_DIR` → `~/.claude` · `~/.claude.json` · project = các key `projects` còn tồn tại + thư mục đang mở · managed (chỉ đọc).
2. **Plugin**: `installed_plugins.json` + `known_marketplaces.json` + `enabledPlugins` (mọi scope) → `.claude-plugin/plugin.json` nếu có (đường dẫn tuỳ chỉnh, inline, **giữ trường lạ**) → layout mặc định (`skills/`, `.claude/skills/`, `agents/`, `commands/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json`) → **adapter `claude plugin details <id>`** lấy số món + token always-on / on-invoke (cache theo version). **Không đọc ra ngoài thư mục plugin.**
3. **Skill/agent/command**: frontmatter (`name` · `description` · `when_to_use` · `argument-hint` · `allowed-tools` · `disable-model-invocation` · `user-invocable` · `paths` · `model` · `tools`). Theo symlink tới nguồn thật; nguồn là repo git thì ghi remote của nó.
4. **MCP**: đủ scope + `disabledMcpServers` / `enabledMcpjsonServers`. Tên tool và connector claude.ai (đã đăng nhập chưa) lấy từ `deferred_tools_delta`. **Che giá trị env/headers, chỉ giữ tên khoá.** Không gọi `claude mcp list` khi quét: lệnh này có thể kết nối thật tới server, mốc 1 kiểm lại.
5. **Hook**: settings mọi scope + plugin `hooks.json`; ghi event · matcher · kiểu (`command`/`http`/`prompt`/`agent`/`mcp`) · script có tồn tại không.
6. **Instructions**: CLAUDE.md theo thứ tự đọc + cây `@import`, rules, kích thước, token ước tính khi mở phiên.
7. **Mức dùng** (chỉ thông tin phụ, không lưu nội dung chat):
   - `skillUsage`
   - transcript: kiểm chuỗi trước rồi mới parse, cache theo mtime
     - `<command-name>` = **anh gõ**
     - `Skill` tool = **Claude gọi**
     - `subagent_type` = agent
     - `mcp__<server>__<tool>` = MCP
     - `hook_success.hookName` = hook
     - `skill_listing` = trạng thái listing
   - phán giữ / xem lại / bỏ / mới (30 · 90 ngày, ân hạn 14 ngày, món ruột ≥ 20 lần).
8. **Quét lại** chỉ đổi phần khác; mỗi lần quét ghi một dòng `scan_runs` để hiện feed **"Thay đổi từ lần trước"**.

---

## 5. Tìm theo nhu cầu (packages/search) — làm ngay mốc 2

- **Embedding đa ngôn ngữ**: dùng EmbeddingGemma có sẵn (`~/.cache/llama-embed/gemma-embed.gguf`). Tái dùng đúng cách gọi của `Second Brain Testing/bin/brain-embed.py`:
  - cờ: `--pooling mean --embd-normalize 2 --embd-output-format array`
  - tiền tố truy vấn `task: search result | query: ` và tài liệu `title: … | text: …`
  - dọn ký tự điều khiển; chia lô 400; tự chia đôi khi số vector lệch.
- Khi dùng tương tác thì giữ **`llama-server` ấm** để tìm nhanh.
- **Văn bản đem nhúng**: tên + mô tả + when_to_use + tiêu đề trong thân + tóm tắt AI (khi đã có). Thân skill quan trọng (skill-issue).
- **BM25** (SQLite FTS5 nếu bản dựng sẵn có; không thì tự viết BM25 trong TS, ~400 món) cho tên, viết tắt, số hiệu.
- **Ba cách xếp hạng chấm trên cùng bộ đề**: embed-only · BM25 · lai RRF. Chọn theo số (meta-router đo embed-only thắng; skill-issue đo lai thắng). Có ngưỡng: "không có gì phù hợp" là kết quả hợp lệ.
- **Ý định nhẹ**: nhận diện loại trong câu (skill / agent / MCP / hook) để lọc; không gọi AI mỗi lần tìm.
- **Kết quả kèm "vì sao"**: chữ trùng · độ gần nghĩa · nguồn · đã dùng mấy lần · đang vô hình hay không.
- **Hành động** (GPT §7): xem chi tiết · copy `/skill` hoặc `@agent` · so sánh · xem phụ thuộc · mở plugin cha · ghim · mở file. **Không có nút Run.**
- **Bộ đề** `eval/gold.jsonl`: 15 câu anh viết + ~25 câu em sinh từ mô tả (cất riêng, không dùng để chỉnh) + 9 cặp từ transcript. Chấm recall@1/3/10 + MRR + độ đúng khi trả "không có".

---

## 6. Hiểu từng món (packages/intel)

- **Tóm tắt AI**: worker `claude -p --model haiku --tools ''` (gói Claude của anh, không API key), song song 2–3, cache theo hash nội dung. Ra khung 12 câu của GPT; mỗi trường gắn nhãn **đọc từ file / AI suy ra / chưa kiểm**, kèm đường dẫn và đoạn làm căn cứ.
- **Quan hệ**: trích ứng viên bằng regex (`/tên`, `plugin:tên`, `@agent`, `mcp__…`), AI chỉ được chọn trong đó.
- **Khối "chạm vào gì"**: giao việc cho · tools được phép · có ghi file · gọi ra ngoài (binary nào, có trên máy không).
- **Chẩn đoán mô tả**: dài/ngắn · từ kích hoạt · trần 1.536 ký tự · token.
- **Quét an ninh 13 luật** (skills-janitor) → PASS / XEM LẠI / RỦI RO.

---

## 7. Dọn tủ (packages/actions) — 3 cấp của GPT

- **Cấp 1, chỉ đọc**: quét · xem · tìm · so sánh · giải thích · gợi ý.
- **Cấp 2, cấu hình an toàn**:
  - `skillOverrides`: **`name-only` là vũ khí chính** (giữ tên, trả lại ngân sách mô tả) · `off` · `user-invocable-only`
  - bật/tắt plugin qua `claude plugin enable|disable -s <scope>`
  - chặn agent `permissions.deny: Agent(tên)`
  - MCP qua `claude mcp …` / `disabledMcpServers`
- **Cấp 3, phá huỷ**: gỡ plugin (hiện hậu quả trước) · xoá MCP · cất skill vào kho lưu · gỡ hook. Phải xác nhận rõ ràng.
- **Đường ống ghi**:
  1. kế hoạch thay đổi + diff + **hash trạng thái**
  2. áp dụng chỉ khi hash còn khớp
  3. ghi atomic: file tạm cùng thư mục → fsync → rename, giữ quyền file, **giữ khoá lạ**
  4. backup trước khi ghi
  5. nhật ký JSONL: đầu · từng thao tác · đuôi chỉ khi xong
  6. **hoàn tác bằng thao tác nghịch đảo**, không chép đè backup (tránh xoá mất thay đổi Claude Code vừa ghi)
- **Chế độ "đưa prompt cho Claude tự làm"** thay vì Atlas tự ghi (agent-hud · skills-viewer).
- **Luật tuyệt đối** (GPT §10): không đụng managed settings · không xoá món đang có phụ thuộc · không xoá chỉ vì chưa thấy dùng · không làm phá huỷ khi chưa xác nhận · mọi thay đổi đều có nhật ký.

---

## 8. Giao diện (apps/web) — 4 màn v1 (GPT có 7, phần còn lại làm sau)

1. **⌘K Tìm**: palette kiểu Raycast, gõ tiếng Việt hay tiếng Anh đều được; kết quả có "vì sao" + hành động.
2. **Tổng quan**:
   - thẻ số: tổng · plugin · **👻 vô hình** · không dùng · trùng · rủi ro
   - "Nạp lúc mở phiên ≈ N token" (agent-hud)
   - top dùng nhiều kèm "x ngày trước" (config-manager)
   - feed **thay đổi từ lần trước anh xem** (skills-viewer)
3. **Thư viện + Chi tiết**:
   - bảng: loại · nguồn · ai gọi (anh/Claude) · lần dùng · token · listing
   - xem theo nguồn / theo mục đích / phẳng; lọc Tất cả / Project / Global / Plugin
   - trang chi tiết kiểu Notion: khung 12 câu · cách gọi · chạm vào gì · biểu đồ 30 ngày tách anh/Claude · bản ở scope khác · file · nội dung gốc
   - mở plugin xem từng món bên trong
4. **Dọn tủ**: trùng · không dùng · vô hình · rủi ro · tốn ngân sách → chọn hàng loạt → xem diff → áp dụng / hoàn tác; có **chế độ quẹt thẻ**.
- Giao diện tiếng Việt mặc định, có tiếng Anh; sáng/tối; mỗi loại một màu. Lấy độ rõ ràng của skills-viewer, chữ mono và màu nhấn của agent-hud.
- Server: Hono, **chỉ `127.0.0.1`** + token cục bộ + CSP chặt + kiểm mọi đường dẫn + danh sách lệnh được phép (claude-dashboard).

---

## 9. Kiến trúc & stack

Stack (giữ của GPT, bỏ Drizzle):
- ngôn ngữ, đóng gói: TypeScript strict · Node 24 · npm workspaces
- lưu trữ: `node:sqlite`
- web: Hono · React + Vite · Tailwind · shadcn/ui
- đọc dữ liệu: Zod · gray-matter + yaml · jsonc-parser
- tích hợp: `@modelcontextprotocol/sdk`
- kiểm thử: Vitest (Playwright để sau)

```
claude-atlas/
  packages/core      model · schema (zod) · id · resolver theo loại
  packages/scanner   roots · plugins · skills · agents · hooks · mcp · instructions · usage · listing
  packages/store     node:sqlite: catalog · scan_runs · usage_events · action_log
  packages/search    bm25 · embed (llama) · rrf · eval
  packages/intel     enrich (claude -p) · relations · security · health
  packages/actions   plan/diff · apply (atomic, backup, journal) · undo · CLI adapters
  apps/cli           atlas scan | ls | show | stats | find | health | apply | undo | eval
  apps/mcp           atlas_find · atlas_show · atlas_stats (stdio)
  apps/server        API Hono
  apps/web           React
  fixtures/          cây ~/.claude giả: 10 ca của GPT + ca lạ thật trên máy anh
  eval/              gold.jsonl + báo cáo
  docs/              PRODUCT_SPEC · RESOURCE_SCHEMA · SCANNER_SPEC (ngắn) · PLAN · RESEARCH-NOTES
```

Scanner không phụ thuộc UI hay AI (GPT §12).

---

## 10. Lộ trình — em làm, nhanh nhất có thể

| Mốc | Làm | Xong khi |
|---|---|---|
| **0 · Nền** | workspaces, TS, Vitest, `node:sqlite` (kiểm có FTS5 không), fixtures 10 ca, 3 doc ngắn | `npm test` xanh; build được từng gói |
| **1 · Biết mình có gì** | scanner đủ 5 nhóm + mức dùng + listing thật + `claude plugin details` + CLI `scan / ls / show / stats` | 10 ca fixture qua; số khớp đối chiếu độc lập trên máy (217 · 105 · 49 · 9 · 5 · listing 311/59/252); quét lại không đẻ bản trùng; không ghi gì vào `~/.claude` |
| **2 · Tìm theo nhu cầu** ⭐ | embed + BM25 + RRF + bộ đề + `atlas find` + **MCP cho Claude** + ⌘K bản tối giản | Top 3 trúng ≥ 80% trên bộ đề; trả "không có" đúng; mỗi lần tìm < 1 giây khi model ấm |
| **3 · Hiểu từng món** | web đủ 4 màn (trừ áp dụng) + tóm tắt AI + quan hệ + an ninh + chẩn đoán mô tả | Món nào cũng trả lời được: làm gì · khi nào · gọi sao · cần gì · chạm vào gì, có dẫn nguồn |
| **4 · Dọn tủ** | health + đường ống ghi + hoàn tác + chế độ quẹt + chế độ đưa prompt | Test trên `CLAUDE_CONFIG_DIR` giả: áp dụng rồi hoàn tác → file **giống từng byte**; chạy thật trên máy anh **chỉ khi anh duyệt từng đợt** |
| **5 · Sau** | hook gợi ý skill mỗi prompt (fail-open, timeout cứng, log chỉ hash) · nhóm theo project (`settings.local.json`) · đồ thị quan hệ · so sánh · gợi ý quy trình · export · desktop | — |

---

## 11. Thước đo thành công

1. **Tìm**: top 3 trúng ≥ 80% trên bộ đề (gồm 15 câu thật của anh).
2. **Hết vô hình**: sau mốc 4, **100% skill anh dùng trong 90 ngày có mô tả** trong danh sách thật (đo từ `skill_listing`); đồ không dùng chuyển sang `name-only`.
3. **Được dùng**: số skill khác nhau được gọi tăng so với mốc 11 sau 2 tuần.
4. **An toàn**: 0 lần hỏng cấu hình; 100% thay đổi hoàn tác được.

---

## 12. Không làm (GPT §15, giữ nguyên)

Marketplace · cài thêm skill/plugin · tự dọn không hỏi · đồng bộ cloud · chạy thử tài nguyên · đọc nội dung hội thoại (chỉ thông tin phụ) · đa nhà cung cấp AI.

---

## 13. Rủi ro

| Rủi ro | Chặn |
|---|---|
| Anthropic làm chồng (`/skill-doctor`, Customize) | Dùng đồ của họ làm nguồn; Atlas giữ phần riêng: tìm tiếng Việt theo nghĩa · hiểu · chữa vô hình · Claude tự tìm |
| Định dạng transcript/config đổi theo phiên bản | Parser chịu lỗi → `unknown`; ghi phiên bản Claude Code vào `scan_runs`; fixture theo phiên bản |
| Ghi cấu hình lúc Claude Code đang chạy | Ưu tiên CLI chính thức; hash phải khớp lúc áp dụng; hoàn tác bằng nghịch đảo |
| Model embedding chậm | `llama-server` giữ ấm, cache vector câu hỏi; thiếu model thì lùi về BM25 |
| Bộ đề quá nhỏ hoặc lệch | 15 câu thật của anh là phần bắt buộc; câu em sinh cất riêng |

---

## 14. Verification

- **Đơn vị**: Vitest cho từng parser trên fixtures, đủ 10 ca DoD của GPT: skill lẻ · plugin nhiều skill · plugin có agent · đường dẫn tuỳ chỉnh · MCP `.mcp.json` · MCP trong plugin · hook trong settings · cùng món nhiều scope · plugin tắt · trạng thái không xác minh được. Cộng thêm: symlink hỏng · JSON hỏng · bí mật không bị lưu · đường dẫn thoát khỏi plugin.
- **Đối chiếu thật**:
  - chạy `atlas stats` trên máy anh, so với lệnh đếm độc lập (`ls`/glob)
  - so với `claude plugin details <từng plugin>`
  - so với số đếm của `skill_listing`
- **Tìm**: `atlas eval` in bảng recall@k cho 3 cách xếp hạng.
- **Dọn**: test áp dụng rồi hoàn tác trên `HOME` / `CLAUDE_CONFIG_DIR` tạm, so byte; kiểm hash lệch thì phải từ chối.
- **Web**: chạy server, chụp màn hình 4 màn, thử ⌘K bằng câu tiếng Việt.
- **MCP**: gọi `atlas_find` từ một phiên Claude Code, đối chiếu kết quả với CLI.
