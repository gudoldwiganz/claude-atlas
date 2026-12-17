// Mở rộng câu hỏi hai thứ tiếng: người dùng gõ tiếng Việt ngắn ("làm UI"), mô tả skill 100% tiếng Anh.
// Chỉ THÊM gợi ý tiếng Anh vào câu đem nhúng — không thay câu gốc. Đo hiệu quả bằng `atlas eval`.
import { fold } from './bm25.ts';

const GLOSS: Array<[RegExp, string]> = [
  [/\b(ui|giao dien|frontend|front-end)\b/, 'UI user interface frontend design'],
  [/\b(dep|xin|sang|tham my|thiet ke)\b/, 'beautiful polished visual design taste'],
  [/\b(web|website|trang web|landing)\b/, 'website web page landing page'],
  [/\b(hieu ung|chuyen dong|animation|motion)\b/, 'animation motion transitions'],
  [/\b(slide|thuyet trinh|trinh chieu)\b/, 'presentation slides deck'],
  [/\b(sua loi|bug|loi|debug)\b/, 'debug bug fix error'],
  [/\b(review|soat|kiem tra code|ra soat)\b/, 'code review audit'],
  [/\b(test|kiem thu)\b/, 'testing tests'],
  [/\b(ke hoach|plan|lap ke hoach)\b/, 'implementation plan planning'],
  [/\b(nghien cuu|research|tim hieu)\b/, 'research investigate'],
  [/\b(game)\b/, 'game development'],
  [/\b(tai lieu|van ban|word|docx)\b/, 'document docx'],
  [/\b(bang tinh|excel|xlsx)\b/, 'spreadsheet excel xlsx'],
  [/\b(bieu do|do thi|chart)\b/, 'chart data visualization graph'],
  [/\b(bao mat|an ninh|security)\b/, 'security audit vulnerabilities'],
  [/\b(video|youtube)\b/, 'video watch transcript'],
  [/\b(nho|tri nho|phien truoc|lich su)\b/, 'memory past sessions history recall'],
  [/\b(skill)\b/, 'agent skill SKILL.md'],
  [/\b(xau|slop|nham chan|generic)\b/, 'anti-slop generic AI look avoid'],
];

export function expandQuery(q: string): string {
  const f = fold(q);
  const add = GLOSS.filter(([re]) => re.test(f)).map(([, en]) => en);
  return add.length ? `${q} (${add.join('; ')})` : q;
}
