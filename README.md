> **🤖 Copy this to your agent** (Claude Code, Codex…) — nó tự cài, tự build, tự kiểm, anh không phải gõ gì:
>
> ```text
> Install Claude Atlas for me: https://github.com/gudoldwiganz/claude-atlas
> 1. Make sure Node >= 24 is available (`node -v`); if not, install Node 24+ first.
> 2. git clone https://github.com/gudoldwiganz/claude-atlas.git ~/claude-atlas
>    (if that folder already exists: cd into it and `git pull`).
> 3. cd ~/claude-atlas && bash scripts/setup.sh   — installs deps, builds the web UI,
>    runs the first read-only scan, links the /atlas skill.
> 4. Verify: `npm test` passes, then start `npm run serve` in the background and confirm
>    the URL it prints responds (curl it). Tell me that URL and any step that failed, with its output.
> Do not edit anything in ~/.claude except the ~/.claude/skills/atlas symlink the setup script creates.
> ```

<div align="center">

# 🧭 Claude Atlas

**Tủ đồ + người dẫn đường cho mọi thứ anh đã cài vào Claude Code.**
*Your installed Claude Code toolkit — seen, understood, searchable, and tidy.*

Notion để **hiểu** · Raycast để **tìm** · Resource Manager để **dọn**
Chạy 100% trên máy · không cần API key · không cài thêm gì

![Tổng quan](docs/screenshots/1-tong-quan.png)

</div>

---

## 📑 Mục lục

1. [Atlas là gì — giải thích trong 1 phút](#-atlas-là-gì--giải-thích-trong-1-phút)
2. [Vì sao cần — cái bệnh không ai thấy](#-vì-sao-cần--cái-bệnh-không-ai-thấy)
3. [Trong repo có gì](#-trong-repo-có-gì)
4. [Atlas làm được gì (kèm ảnh)](#-atlas-làm-được-gì)
5. [Cài đặt & build](#-cài-đặt--build)
6. [Mở app](#-mở-app)
7. [Dùng hằng ngày](#-dùng-hằng-ngày)
8. [Cho Claude tự dùng Atlas: skill `/atlas` và MCP](#-cho-claude-tự-dùng-atlas-skill-atlas-và-mcp)
9. [Gợi ý skill theo từng câu gõ (hook)](#-gợi-ý-skill-theo-từng-câu-gõ-hook)
10. [Dọn tủ an toàn: xem trước → áp dụng → hoàn tác](#-dọn-tủ-an-toàn)
11. [Toàn bộ lệnh CLI](#-toàn-bộ-lệnh-cli)
12. [Chất lượng tìm kiếm: đo bằng số](#-chất-lượng-tìm-kiếm-đo-bằng-số)
13. [Kiến trúc](#-kiến-trúc)
14. [Riêng tư & an toàn](#-riêng-tư--an-toàn)
15. [Sửa lỗi thường gặp](#-sửa-lỗi-thường-gặp)
16. [Lộ trình & bước tiếp theo](#-lộ-trình--bước-tiếp-theo)

---

## 🧩 Atlas là gì — giải thích trong 1 phút

Claude Code có thể được "gắn thêm đồ". Có 6 loại đồ chính:

| Loại | Là gì | Ví dụ | Gọi thế nào |
|---|---|---|---|
| ✨ **Skill** | Một file hướng dẫn (`SKILL.md`) dạy Claude làm một việc cụ thể | `/impeccable` (thiết kế UI), `/pdf` | anh gõ `/tên`, hoặc Claude **tự gọi** khi thấy hợp |
| ⌨️ **Command** | Kiểu skill cũ, một lệnh gõ tay | `/review` | anh gõ `/tên` |
| 🤖 **Agent** (subagent) | Một "nhân viên" Claude riêng, có vai trò và bộ công cụ riêng | `@code-reviewer` | Claude giao việc cho nó |
| 🔌 **MCP server** | Một cầu nối để Claude dùng **công cụ bên ngoài** (Notion, Google Drive, trình duyệt…) | `notion`, `notebooklm` | Claude gọi tool `mcp__<server>__…` |
| 🪝 **Hook** | Một đoạn lệnh **tự chạy** khi có sự kiện (trước khi gõ, sau khi sửa file…) | nhắc nhở, kiểm tra | tự chạy, không gọi tay |
| 📦 **Plugin** | Một **gói** chứa nhiều thứ ở trên cùng lúc | `superpowers` (16 skill), `claude-mem` (42 món) | cài/bật/tắt cả gói |

Cài càng nhiều thì càng **không nhớ mình có gì**. Atlas là một app chạy trên máy anh. Nó **đọc hết mọi thứ đã cài**, rồi cho anh:

```mermaid
flowchart LR
    A["~/.claude<br/>plugin · skill · agent<br/>MCP · hook · settings<br/>transcript"] -->|quét CHỈ ĐỌC| B[(Atlas<br/>catalog)]
    B --> C["🗂️ NHÌN THẤY<br/>có gì, ở đâu"]
    B --> D["🔎 TÌM<br/>theo nhu cầu, tiếng Việt"]
    B --> E["✦ HIỂU<br/>làm gì, khi nào, gọi sao"]
    B --> F["🧹 DỌN<br/>trùng · không dùng · vô hình"]
    B --> G["🤖 CLAUDE TỰ TRA<br/>skill /atlas · MCP · hook"]
```

> **Atlas không cài thêm gì.** Nó quản lý những gì **đã có**.

---

## 👻 Vì sao cần — cái bệnh không ai thấy

Mỗi khi mở phiên, Claude Code gửi cho Claude **danh sách skill** đang có. Danh sách này chỉ được dùng **1% cửa sổ ngữ cảnh**. Tràn thì nó **cắt cụt mô tả** (bản mới) hoặc **bỏ hẳn mô tả, chỉ giữ tên** (bản cũ).

Đo thật trên máy (17/12/2026, đọc từ transcript):

| | Số |
|---|---|
| Món đã cài | **511** (344 skill/lệnh · 72 agent · 34 MCP · 34 hook · 17 plugin) |
| Skill trong danh sách Claude nhận | **234** |
| …còn **đủ mô tả** | **39 (17%)** |
| …bị **cắt cụt** còn vài chữ | **195 (83%)** |

**Hệ quả:** Claude **không biết khi nào nên gọi** 83% số skill, vì nó chỉ thấy cái tên. Món càng ít được gọi càng bị đẩy xuống, càng ít được gọi hơn nữa. Đó là vòng lặp **"vô hình"**.

Atlas chữa ở hai đầu:
1. **Cho anh thấy** món nào đang vô hình. **Dọn** món không dùng sang chế độ `name-only` để trả lại chỗ mô tả cho món anh cần.
2. **Cho Claude một đường tra riêng**: skill `/atlas`, MCP hoặc hook. Chúng tìm trên **mô tả đầy đủ** chứ không phụ thuộc danh sách bị cắt.

---

## 📦 Trong repo có gì

```
claude-atlas/
├── packages/            ← "bộ não", dùng chung cho mọi app
│   ├── core/            mô hình dữ liệu: món · nơi cài · quan hệ · bằng chứng
│   ├── scanner/         máy quét CHỈ ĐỌC: plugin, skill, agent, hook, MCP, CLAUDE.md, mức dùng, danh sách thật
│   ├── store/           lưu vào SQLite (node:sqlite, có FTS5) + lịch sử quét + "thay đổi từ lần trước"
│   ├── search/          tìm theo NGHĨA (EmbeddingGemma qua llama.cpp) + theo CHỮ (BM25) + bộ chấm điểm
│   ├── intel/           tóm tắt AI tiếng Việt · quan hệ có ràng buộc · quét an ninh 13 luật · chẩn đoán mô tả
│   └── actions/         sửa cấu hình AN TOÀN: xem trước · mã băm · backup · ghi atomic · nhật ký · hoàn tác
├── apps/                ← 4 cách dùng
│   ├── cli/             lệnh `atlas …` trong terminal
│   ├── server/          API Hono (chỉ 127.0.0.1 + token + CSP) + phục vụ giao diện
│   ├── web/             giao diện React + Vite + Tailwind (tông ấm, tiếng Việt)
│   └── mcp/             server MCP: atlas_find · atlas_show · atlas_stats
├── skill/atlas/         skill `/atlas` — Claude tự gọi để tra tủ đồ
├── hook/                hook gợi ý skill theo từng câu anh gõ (fail-open)
├── scripts/setup.sh     cài một lệnh trên máy mới
├── eval/gold.jsonl      bộ đề chấm chất lượng tìm kiếm
├── docs/                spec · kế hoạch · ghi chú nghiên cứu 34 repo · ảnh chụp
└── fixtures/ + test/    cây ~/.claude giả + 33 bài test
```

---

## ✨ Atlas làm được gì

### 1. 🏠 Tổng quan: một cái nhìn là biết tủ đồ đang ra sao

![Tổng quan](docs/screenshots/1-tong-quan.png)

- **Con số to giữa hero** là % skill Claude **đọc được đủ mô tả**. Đây là chỉ số sức khoẻ quan trọng nhất.
- **Thẻ kính "Trong tủ"**: tỉ lệ từng loại. Bấm vào một loại để mở Thư viện đã lọc sẵn.
- **Thẻ vàng**: món anh dùng mà đang bị giấu. Nếu không có món nào thì thẻ hiện số món chưa dùng đang chiếm chỗ mô tả. Bấm vào để mở Dọn tủ.
- **Lối tắt theo việc** (*Thiết kế UI đẹp*, *Làm slide*, *Sửa lỗi*…): bấm là mở ⌘K với câu hỏi sẵn.
- 4 thẻ theo loại kèm **% đã từng dùng**, donut **"Claude thấy gì"**, top 6 món **dùng nhiều nhất**, biểu đồ **hoạt động 6 tuần**.

### 2. 🔎 ⌘K: tìm theo nhu cầu, gõ tiếng Việt

![Tìm bằng ⌘K](docs/screenshots/4-tim-cmdk.png)

Bấm **⌘K** (hoặc ô "Anh muốn làm gì?") rồi gõ **việc anh muốn làm**, không cần biết tên skill:
- *"thiết kế giao diện web đẹp"* → `frontend-design`, `impeccable`, `ui-ux-pro-max`, `taste-skill`…
- *"làm slide thuyết trình"*, *"có bug lạ không biết nguyên nhân"*, *"xem video youtube rồi trả lời"*…

Mỗi kết quả kèm **vì sao**: gần nghĩa bao nhiêu %, trùng chữ nào, đã dùng mấy lần, Claude có đang thấy nó không. Không có món nào hợp thì Atlas **nói thật "không có"**, không ép.

Nút **"Gợi ý quy trình cho việc này"** nhờ AI ghép **các món đã cài** thành một quy trình theo thứ tự.

### 3. 📚 Thư viện: mọi thứ đã cài, dạng thẻ

![Thư viện](docs/screenshots/2-thu-vien.png)

- **Lưới thẻ** (mặc định) hoặc **danh sách** (nút góc phải).
- Nhóm **theo mục đích** (Code & sửa lỗi, Thiết kế, Tài liệu…), **theo nguồn** (của anh / từng plugin / từng project) hoặc **phẳng**.
- Lọc theo loại và nơi cài; xếp **A–Z** hoặc **dùng nhiều**.
- Mỗi thẻ: tên gọi · loại · nơi cài · mô tả 2 dòng · **Claude thấy rõ / bị cắt / chỉ tên** · sparkline 8 tuần · số lần dùng.

### 4. 📄 Chi tiết: hiểu từng món kiểu Notion

![Chi tiết](docs/screenshots/3-chi-tiet.png)

- **Cách gọi** + nút **Copy**.
- Trạng thái: đang bật? có hiệu lực hay **bị bản khác che**? Claude thấy thế nào?
- **Mức dùng tách bạch**: *anh gõ* bao nhiêu lần, *Claude tự gọi* bao nhiêu lần, cộng bộ đếm trọn đời. Kèm biểu đồ 12 tuần và lời phán *giữ / xem lại / cân nhắc bỏ / mới cài*.
- **Tốn ngữ cảnh**: số token luôn nạp và số token khi gọi (lấy từ `claude plugin details`).
- **Nguồn gốc**: repo GitHub mà món đó đến từ.
- **✦ Hiểu nhanh**: AI đọc toàn bộ nội dung rồi viết lại bằng tiếng Việt *làm gì · khi nào dùng · khi nào KHÔNG · cách gọi · giới hạn*. AI dùng **gói Claude của anh** qua `claude -p`, không cần API key.
- **Sức khoẻ**: quét an ninh 13 luật, cảnh báo, chẩn đoán mô tả (quá dài, quá ngắn, thiếu từ kích hoạt…).
- **Liên kết**: thuộc plugin nào, che hay bị che bởi món nào, trùng nội dung với món nào.
- **Kỹ thuật**: file thật, nút **Hiện trong Finder**, nội dung gốc.
- **Nút hành động**: *Chỉ hiện tên* · *Tắt hẳn* · *Bật lại* · *Chặn agent* · *Tắt plugin*. Mọi nút đều mở hộp xem trước, chưa ghi gì.

### 5. 🧹 Dọn tủ: đề xuất, xem trước, hoàn tác được

![Dọn tủ](docs/screenshots/5-don-tu.png)

Atlas chia đồ cần để ý thành từng nhóm:

| Nhóm | Ý nghĩa | Gợi ý xử lý |
|---|---|---|
| Anh có dùng mà Claude không đọc được đủ mô tả | ưu tiên số 1 | dọn món khác để trả chỗ |
| Chưa từng dùng mà đang chiếm chỗ mô tả | ứng viên `name-only` | **Chuyển N món sang chỉ hiện tên** (vẫn gọi được bằng `/tên`) |
| Bị bản khác che | cùng tên ở chỗ khác, bản này không bao giờ chạy | xoá hoặc đổi tên |
| Lâu không dùng | > 90 ngày, hoặc chưa dùng sau 14 ngày ân hạn | anh quyết; không dùng ≠ vô dụng |
| Trùng nội dung, khác tên | cùng một file cài ở hai chỗ | **So sánh** hai bản rồi giữ một |
| Hỏng | symlink chết, YAML hỏng, script hook không tồn tại | sửa tay |

Ngoài ra trong Dọn tủ còn có:
- **Quẹt thẻ**: dọn từng món như Tinder.
- **Bộ đồ cho từng project**: trong project được chọn, chỉ món anh **ghim ⭐** giữ đủ mô tả. Atlas ghi vào `.claude/settings.local.json` của riêng project đó.
- **Lịch sử thay đổi** kèm nút **Hoàn tác**.
- **Copy prompt cho Claude**: nếu không muốn Atlas tự ghi, anh nhờ Claude làm thay.

### 6. 🌳 Quan hệ: bên trong mỗi plugin

![Quan hệ](docs/screenshots/6-quan-he.png)

Mỗi plugin vẽ thành **cây toả tròn**: tâm là plugin, vòng trong là từng loại (Skill 30, Hook 11…), vòng ngoài là từng món. Rê chuột vào một món hay một loại để **soi riêng nhánh đó**; bấm để mở chi tiết. Đường đứt màu đỏ là hai món **trùng nội dung** hoặc **che nhau**.

---

## 🚀 Cài đặt & build

### Cần có

| | Bắt buộc? | Ghi chú |
|---|---|---|
| **macOS** (hoặc Linux) | ✅ | chạy trên cả hai |
| **Node.js ≥ 24** | ✅ | Node 24 chạy thẳng TypeScript, không cần bước biên dịch. `brew install node` |
| **Claude Code** đã cài và đã dùng | ✅ | Atlas đọc `~/.claude` và transcript |
| `llama.cpp` + model **EmbeddingGemma-300M** | khuyên dùng | để tìm theo **nghĩa**; thiếu thì Atlas tự lùi về tìm theo chữ |

### Cách 1: một lệnh (khuyên dùng)

```bash
git clone git@github.com:gudoldwiganz/claude-atlas.git ~/Personal/claude-atlas
cd ~/Personal/claude-atlas
bash scripts/setup.sh
```

`setup.sh` làm 7 việc:
1. kiểm Node
2. `npm install`
3. build giao diện
4. ghi đường dẫn repo vào skill
5. quét lần đầu
6. cắm skill `/atlas` vào `~/.claude/skills/`
7. dựng `Claude Atlas.app`

### Cách 2: từng bước

```bash
npm install                 # cài gói (một lần)
npm run build:web           # build giao diện vào apps/web/dist (lại mỗi khi sửa UI)
npm run atlas -- scan       # quét tủ đồ, chỉ đọc, ~7 giây
npm test                    # 33 bài test
npm run typecheck           # kiểm kiểu TypeScript
```

### Bật tìm theo nghĩa (tuỳ chọn, nên làm)

```bash
brew install llama.cpp
mkdir -p ~/.cache/llama-embed
# tải EmbeddingGemma-300M dạng GGUF (ví dụ từ Hugging Face) rồi đặt tên:
#   ~/.cache/llama-embed/gemma-embed.gguf
npm run atlas -- scan       # quét lại để nhúng vector
```

Khi `npm run serve`, server tự bật một `llama-server` **ấm** ở cổng 4748, nên mỗi lần tìm chỉ mất **15–36 ms**.

---

## 🖥️ Mở app

| Cách | Lệnh | Khi nào dùng |
|---|---|---|
| ⌨️ **Terminal** | `npm run serve` | khi đang dev; tự mở `http://127.0.0.1:4747` |
| 🔇 **Chạy nền** | `npm run serve -- --no-open` | không tự mở trình duyệt |

Rồi vào **http://127.0.0.1:4747**. Đổi cổng bằng `ATLAS_PORT=5000 npm run serve`.

Mở thẳng một màn bằng link:

```
http://127.0.0.1:4747/#view=library&kind=skill     ← Thư viện, chỉ skill
http://127.0.0.1:4747/#view=cleanup                ← Dọn tủ
http://127.0.0.1:4747/#view=graph                  ← Quan hệ
http://127.0.0.1:4747/#q=làm slide                 ← mở ⌘K với câu hỏi sẵn
```

Tắt server: `lsof -t -iTCP:4747 -sTCP:LISTEN | xargs kill`.

---

## 🗓️ Dùng hằng ngày

1. **Muốn làm một việc mà không nhớ skill nào hợp** → ⌘K, gõ tiếng Việt.
2. **Vừa cài plugin mới** → bấm **Quét lại tủ đồ** (góc trái dưới). Tổng quan sẽ hiện thay đổi.
3. **Mỗi tuần một lần** → mở **Dọn tủ** và chuyển đồ không dùng sang `name-only`. Con số % trên Tổng quan sẽ tăng.
4. **Gặp skill lạ** → mở chi tiết → **Tóm tắt bằng AI** để biết nó làm gì, khi nào dùng.
5. **Món ruột** → bấm **⭐ Ghim**. Nó lên thanh bên và được ưu tiên khi tìm.

---

## 🤖 Cho Claude tự dùng Atlas: skill `/atlas` và MCP

Đây là phần dễ rối nhất, nên em giải thích từ đầu.

### MCP là gì?

**MCP (Model Context Protocol)** là chuẩn để "cắm" một chương trình bên ngoài vào Claude Code, giống cắm USB. Sau khi cắm, Claude thấy thêm vài **tool** mới và tự gọi được. Atlas có sẵn một server MCP (`apps/mcp/`) với 3 tool:

| Tool | Làm gì |
|---|---|
| `atlas_find` | tìm món đã cài theo nhu cầu (tiếng Việt/Anh), trả về tên gọi + vì sao |
| `atlas_show` | xem chi tiết một món: mô tả, khi nào dùng, cách gọi, trạng thái |
| `atlas_stats` | tổng quan tủ đồ |

### Có 2 đường. Đường nào cũng cho kết quả giống nhau.

```mermaid
flowchart TB
    U["Anh: 'làm cho anh cái slide'"] --> C{Claude}
    C -->|"đường A: skill /atlas<br/>(chạy được mọi nơi)"| S["chạy lệnh<br/>atlas find '…' --json"]
    C -->|"đường B: MCP<br/>(cần quyền thêm MCP)"| M["gọi tool<br/>atlas_find"]
    S --> R["/frontend-slides · /pptx …"]
    M --> R
    R --> C2["Claude gọi đúng skill"]
```

#### Đường A: skill `/atlas` ✅ (đang bật trên máy này)

```bash
ln -sfn "$PWD/skill/atlas" ~/.claude/skills/atlas     # setup.sh đã làm việc này
```

Mở phiên Claude Code mới. Từ giờ, khi không chắc món nào hợp, Claude tự gọi `/atlas`. Anh cũng gõ `/atlas làm slide` được. Skill chỉ chạy lệnh `atlas find` của CLI, **không cần quyền gì đặc biệt**.

#### Đường B: MCP server

```bash
claude mcp add atlas -s user -- node "$HOME/Personal/claude-atlas/apps/mcp/src/server.ts"
claude mcp list            # thấy "atlas: ✓ Connected" là được
```

Rồi mở phiên mới. Claude sẽ thấy các tool `mcp__atlas__atlas_find`, `mcp__atlas__atlas_show`, `mcp__atlas__atlas_stats`.

> ⚠️ **Vì sao trên máy công ty lệnh này bị từ chối?**
> Máy đang đăng nhập tài khoản tổ chức (Claude for Work / Enterprise). Admin tổ chức đã bật **chính sách quản lý (managed policy)** chặn người dùng tự thêm MCP server. Đây là **chặn hành chính, không phải lỗi**: thử lại hay sửa code đều không qua được.
>
> Cách xử lý:
> - **Dùng đường A** (skill `/atlas`). Kết quả y hệt, không cần quyền MCP.
> - **Trên máy hoặc tài khoản cá nhân** (Claude Pro/Max): chạy lệnh `claude mcp add` ở trên là xong.
> - **Muốn dùng MCP trên máy công ty**: nhờ admin thêm `atlas` vào danh sách MCP được phép.

Kiểm tra sau khi thêm: `claude mcp list` phải ghi `atlas … ✓ Connected`. Trong phiên Claude Code, gõ `/mcp` để xem 3 tool của nó.

---

## 🪝 Gợi ý skill theo từng câu gõ (hook)

Đây là cách thứ ba để chữa "vô hình", và mạnh nhất. Mỗi lần anh gõ một câu, hook `hook/atlas-suggest.mjs` hỏi server Atlas rồi **chèn tối đa 3 món đã cài thật sự hợp** vào ngữ cảnh của Claude. Ví dụ, câu *"làm game platformer"* sẽ gợi ý `/gd-platformer` và `/gd-godot-2d-movement`, mất 0,15 giây.

- **Bật**: Dọn tủ → *Gợi ý skill theo từng câu anh gõ* → **Bật gợi ý**. Atlas mở hộp xem trước trước khi ghi vào `settings.json`, và có hoàn tác.
- **Fail-open**: Atlas tắt, chậm quá 1,5 giây hoặc lỗi → hook **im lặng**, không bao giờ chặn câu của anh.
- Câu quá ngắn (*"ok"*, *"tiếp"*) → không gợi ý.
- Cần server Atlas đang chạy (mở app là đủ).

---

## 🧹 Dọn tủ an toàn

Atlas **mặc định chỉ đọc**. Nó chỉ ghi khi anh bấm **Áp dụng** trong hộp xem trước:

```mermaid
sequenceDiagram
    participant A as Anh
    participant UI as Atlas
    participant F as ~/.claude/settings.json
    A->>UI: bấm "Chỉ hiện tên"
    UI->>UI: lập kế hoạch + diff từng khoá + mã băm file
    UI-->>A: hộp xem trước (thêm gì / đổi gì)
    A->>UI: Áp dụng
    UI->>F: mã băm còn khớp? → backup → ghi atomic (giữ quyền file, giữ khoá lạ)
    UI->>UI: ghi nhật ký JSONL
    A->>UI: (sau đó) Hoàn tác
    UI->>F: file chưa ai đụng → trả về giống TỪNG BYTE<br/>đã bị sửa xen → chỉ đảo phần của Atlas
```

Những gì Atlas **có thể** đổi, và đổi bằng cách nào:

| Thao tác | Cơ chế chính thức |
|---|---|
| Skill **chỉ hiện tên** / **tắt hẳn** / **bật lại** | `skillOverrides` trong `settings.json` (`name-only` · `off` · `on`) |
| Bộ đồ theo project | `skillOverrides` trong `<project>/.claude/settings.local.json` |
| Chặn / bỏ chặn agent | `permissions.deny: ["Agent(tên)"]` |
| Bật / tắt plugin | lệnh chính thức `claude plugin enable|disable` |
| Bật / tắt hook gợi ý | khối hook `UserPromptSubmit` của Atlas |

Atlas **không bao giờ**: xoá file, đụng managed settings, chạy script của plugin, bật MCP server. Backup ở `~/.claude-atlas/backups/`, nhật ký ở `~/.claude-atlas/journal/`.

> 💡 `skillOverrides` không áp cho skill **bên trong plugin marketplace**; đó là giới hạn của Claude Code. Muốn ẩn những skill đó thì tắt cả plugin.

---

## ⌨️ Toàn bộ lệnh CLI

Chạy bằng `npm run atlas -- <lệnh>` hoặc `node apps/cli/src/main.ts <lệnh>`. Thêm `--json` để lấy dữ liệu máy đọc.

```text
atlas scan [--no-cli] [--no-usage]    quét lại, lưu vào ~/.claude-atlas
atlas stats                           có gì · Claude thấy gì · dùng gì
atlas ls [--kind skill|agent|hook|mcp|plugin] [--scope user|project|plugin|claude_ai]
         [--plugin <tên>] [--invisible] [--unused] [--used] [--warnings] [--sort used] [--long]
atlas show <tên | /lệnh | @agent>     chi tiết một món
atlas find "<anh muốn làm gì>" [--k 10] [--kind agent] [--mode embed|bm25|hybrid]
atlas enrich [--limit 20] [--used] [--names a,b]   AI tóm tắt tiếng Việt (gói Claude của anh)
atlas eval [--all]                    chấm chất lượng tìm kiếm trên bộ đề
atlas serve [--no-open]               giao diện web
atlas export [--json] [--out file]    xuất cả tủ đồ ra Markdown / JSON
```

Ví dụ:

```console
$ npm run atlas -- find "xem video youtube rồi trả lời câu hỏi về nó" --k 2
 1. ● /watch:watch  skill · plugin watch@claude-video
      Watch a video (URL or local path). Downloads with yt-dlp, extracts frames…
      vì sao: gần nghĩa 45% · đã dùng 13 lần
```

---

## 📏 Chất lượng tìm kiếm: đo bằng số

Bộ đề `eval/gold.jsonl`: câu hỏi tiếng Việt, trong khi mô tả skill gần như 100% là tiếng Anh.

| Cách tìm | top-1 | **top-3** | top-10 | MRR | "không có" đúng |
|---|---|---|---|---|---|
| Chỉ chữ (BM25) | — | 12% | — | — | — |
| Lai chữ + nghĩa (RRF) | — | 48% | — | — | — |
| **Theo nghĩa (EmbeddingGemma, 2 vector/món + mở rộng câu hỏi song ngữ)**, mặc định | **88%** | **92%** | 92% | **0.90** | **2/2** |

Mỗi món có **hai vector**: một cho mô tả gốc, một cho bản tóm tắt tiếng Việt do AI viết. Câu hỏi được mở rộng song ngữ. Atlas chỉ trộn thêm tìm theo chữ khi câu trông như một **tên** (có `/`, `:`, `@`, hoặc chỉ một từ). Tự đo lại bằng `npm run atlas -- eval --all`.

> ⚠️ Bộ đề hiện do người viết code soạn. Câu thật của người dùng mới là phép thử thật. Muốn thêm câu, thêm một dòng `{"q": "...", "expect": ["/skill"], "src": "anh"}` vào file.

---

## 🏗️ Kiến trúc

```mermaid
flowchart LR
    subgraph Nguồn["Nguồn (chỉ đọc)"]
      CC["~/.claude · ~/.claude.json<br/>plugins · settings · skills · agents"]
      TR["transcript *.jsonl<br/>(chỉ thông tin phụ)"]
      CLI["claude plugin list --json<br/>claude plugin details"]
    end
    subgraph Lõi["packages/"]
      SC[scanner] --> ST[(store<br/>SQLite + catalog.json)]
      ST --> SE[search<br/>EmbeddingGemma · BM25]
      ST --> IN[intel<br/>claude -p haiku]
      ST --> AC[actions<br/>plan · apply · undo]
    end
    CC --> SC
    TR --> SC
    CLI --> SC
    SE --> APPS
    IN --> APPS
    AC --> APPS
    subgraph APPS["apps/"]
      W[web UI] --- S[server :4747]
      C2[cli]
      M[mcp]
    end
    S -.-> H[hook gợi ý]
    C2 -.-> K[skill /atlas]
```

Bảy nguyên tắc:
1. **Quét trước, AI sau.** Catalog là nguồn sự thật; AI chỉ diễn giải.
2. **Không đoán.** Mỗi trạng thái kèm nguồn bằng chứng; không chắc thì ghi `unknown`.
3. **Mặc định chỉ đọc.** Mọi thay đổi đều đi qua: xem trước → backup → nhật ký → hoàn tác.
4. **Không chạy code của ai.**
5. **Dùng đồ chính thức trước khi tự chế** (`claude plugin`, `skillOverrides`, transcript).
6. **Mốc nào xong cũng dùng được liền.**
7. **Phục vụ cả anh lẫn Claude**: web cho anh, CLI + skill + MCP + hook cho Claude.

Dữ liệu của Atlas nằm ở `~/.claude-atlas/` (đổi bằng `ATLAS_HOME`):

| File | Giữ gì |
|---|---|
| `catalog.json` · `atlas.db` | bản đồ tủ đồ + lịch sử quét |
| `vectors.json` | vector nghĩa (cache theo mã băm nội dung) |
| `knowledge.json` | tóm tắt AI |
| `pins.json` | món đã ghim |
| `journal/` · `backups/` | nhật ký thay đổi + bản sao trước khi ghi |
| `token` | token cục bộ cho server (quyền 0600) |

Tài liệu sâu hơn: [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md) · [`docs/RESOURCE_SCHEMA.md`](docs/RESOURCE_SCHEMA.md) · [`docs/SCANNER_SPEC.md`](docs/SCANNER_SPEC.md) · [`docs/PLAN.md`](docs/PLAN.md) · [`docs/RESEARCH-NOTES.md`](docs/RESEARCH-NOTES.md) (34 nguồn).

---

## 🔒 Riêng tư & an toàn

- **Không gì rời máy**, trừ lúc anh bấm *Tóm tắt bằng AI*: khi đó nội dung skill được gửi tới Claude qua chính `claude -p` của anh.
- **Không lưu bí mật.** Biến môi trường và header của MCP chỉ giữ **tên khoá**; chuỗi trông như token bị che.
- **Transcript**: chỉ lấy tên tool, giờ, loại gọi. **Không lưu nội dung hội thoại.**
- **Server** chỉ nghe `127.0.0.1`, mọi API cần token, CSP chặt, mọi đường dẫn đều được kiểm.

---

## 🩺 Sửa lỗi thường gặp

| Triệu chứng | Nguyên nhân | Sửa |
|---|---|---|
| `SyntaxError` / `Unknown file extension .ts` | Node < 24 | `node -v`, nâng lên 24+ |
| Trang trắng ở :4747 | chưa build giao diện | `npm run build:web` |
| Tìm ra kết quả kém, "vì sao" chỉ có trùng chữ | thiếu llama.cpp hoặc model | xem [Bật tìm theo nghĩa](#bật-tìm-theo-nghĩa-tuỳ-chọn-nên-làm) |
| `EADDRINUSE :4747` | server đã chạy | mở thẳng http://127.0.0.1:4747, hoặc `ATLAS_PORT=…` |
| "Claude thấy gì" ghi *chưa đọc được* | chưa có transcript mới | mở một phiên Claude Code, rồi Quét lại |
| `claude mcp add` bị từ chối | managed policy của tổ chức | dùng skill `/atlas` (xem [phần MCP](#-cho-claude-tự-dùng-atlas-skill-atlas-và-mcp)) |
| *Tóm tắt bằng AI* báo lỗi | `claude` không có trong PATH hoặc hết hạn mức | thử `claude -p "hi"` trong terminal |
| Launcher không mở gì | đường dẫn repo trong `atlas.applescript` sai | chạy lại `bash scripts/setup.sh` |

---

## 🗺️ Lộ trình & bước tiếp theo

**Đã xong (v1):**
- [x] **Mốc 0–1 · Biết mình có gì**: máy quét, mức dùng, danh sách thật, CLI
- [x] **Mốc 2 · Tìm theo nhu cầu**: tìm theo nghĩa tiếng Việt, bộ đề có số, skill và MCP cho Claude
- [x] **Mốc 3 · Hiểu từng món**: giao diện web, tóm tắt AI, quét an ninh, chẩn đoán mô tả
- [x] **Mốc 4 · Dọn tủ có nút bấm**: `skillOverrides`, plugin, agent; xem trước → băm → backup → atomic → nhật ký → hoàn tác
- [x] **Mốc 5**: hook gợi ý, bộ đồ theo project, đồ thị quan hệ, so sánh, AI ghép quy trình, export
- [x] **Giao diện tông ấm** đồng bộ mọi màn (Tổng quan kiểu hero, Thư viện thẻ, cây quan hệ)

**Tiếp theo:**
- [ ] **15 câu hỏi thật** của chủ nhân vào bộ đề, đo lại top-3
- [ ] Dọn thật trên máy, rồi đo **% "Claude thấy đủ mô tả"** trước/sau; mục tiêu: 100% món dùng trong 90 ngày được thấy rõ
- [ ] Bật hook gợi ý trên máy thật, theo dõi **số skill khác nhau được gọi** sau 2 tuần
- [ ] Tách biểu đồ tuần theo *anh gõ* và *Claude gọi*
- [ ] Thao tác MCP (bật/tắt) khi chính sách cho phép

---

## 🙏 Đứng trên vai người khác

Danh sách đầy đủ ở [`docs/RESEARCH-NOTES.md`](docs/RESEARCH-NOTES.md).

## Giấy phép

MIT

## 💬 Chat với Atlas (thêm 25/12/2026)

Trang **Chat với Atlas** nói chuyện với một phiên Claude Code tên `atlas` chạy trong herdr / app Herdr — cùng khuôn Mochi HQ: mod trong phiên (`mod/`) tự long-poll `/bridge/poll` lấy tin anh gõ, báo câu trả lời cuối lượt về `/bridge/event`. Server không bao giờ gọi vào CLI. Không gọi API riêng: dùng chính gói Claude đang có.

- Bấm **Mở phiên Atlas** (hoặc `bash bin/atlas-chat-session.sh`) để mở phiên; mã khoá cầu nối nằm ở `~/.claude-atlas/bridge-token`.
- Phiên chỉ được chạy `bin/atlas-ask.py` (tra qua server, thấy cả Kho tham khảo) và đọc file — không `--dangerously-skip-permissions`. Vai trò ở `mod/atlas-guide.md`.
- Tên món trong câu trả lời tự thành thẻ bấm được.

## 📚 Kho tham khảo

`~/.claude-atlas/references.json`: engine, thư viện, addon Blender, món trả phí/không cài — những thứ không phải đồ của Claude nhưng cần biết là có. Ghép vào catalog trong bộ nhớ, tìm và gom nhóm như mọi món. `paidParts` gắn 💰 cho skill đã cài có phần gọi dịch vụ trả phí.
