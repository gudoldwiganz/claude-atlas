# Claude Atlas — Product Spec

## Một câu
Atlas biến đống tài nguyên Claude Code đã cài thành một hệ thống **nhìn thấy được · hiểu được · tìm được theo nhu cầu · dọn được** — và giúp chính Claude tìm đúng món.

## Người dùng
Một người dùng Claude Code cài nhiều skill/agent/plugin/MCP từ nhiều nguồn (marketplace, GitHub, tự viết), trên một máy.

## Ba câu hỏi Atlas phải trả lời
1. **Tôi có gì?** — kiểm kê đủ, kể cả đồ trong plugin; biết nguồn gốc, nơi cài, bật/tắt, bản nào có hiệu lực.
2. **Nó làm gì, khi nào dùng, gọi sao?** — mô tả gốc + tóm tắt AI có dẫn nguồn.
3. **Nên giữ gì, dọn gì?** — mức dùng thật, món vô hình, trùng, bị che, hỏng, rủi ro.

## Sự thật nền (đo trên máy, 17/12/2026)
- Danh sách skill bị trần **1% cửa sổ ngữ cảnh**; tràn ⇒ bỏ mô tả skill ít gọi nhất. Đo thật: 310 skill, 59 có mô tả (19%).
- 0/217 skill của người dùng có mô tả tiếng Việt, trong khi người dùng gõ tiếng Việt ⇒ tìm theo nghĩa đa ngôn ngữ là bắt buộc.

## Phạm vi v1
| Trong | Ngoài |
|---|---|
| kiểm kê chỉ-đọc 5 nhóm (capabilities · integrations · packages · instructions · configuration) | marketplace, cài thêm skill/plugin |
| mức dùng từ transcript (chỉ thông tin phụ) + `skillUsage` | đọc/lưu nội dung hội thoại |
| tìm theo nghĩa tiếng Việt/Anh, CLI + web + skill/MCP cho Claude | chạy thử tài nguyên |
| tóm tắt AI qua `claude -p` của người dùng | đồng bộ cloud, đa người dùng |
| đề xuất dọn tủ (mốc 3); áp dụng + hoàn tác (mốc 4) | tự dọn không hỏi |

## Thước đo thành công
1. Tìm: top-3 ≥ 80% trên bộ đề (hiện 84%), trả "không có" đúng.
2. Hết vô hình: 100% skill dùng trong 90 ngày có mô tả trong danh sách thật (đo từ `skill_listing`).
3. Được dùng: số skill khác nhau được gọi tăng sau 2 tuần.
4. An toàn: 0 lần hỏng cấu hình; 100% thay đổi hoàn tác được.
