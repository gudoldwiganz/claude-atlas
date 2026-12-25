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
  // 25/12 — thuật ngữ game/3D CHUNG (không viết theo từng câu đề): mô tả skill Blender/three.js toàn tiếng Anh.
  [/\b(nen|giam dung luong|tai nhanh|nhe hon)\b/, 'compress optimize reduce file size'],
  [/\b(glb|gltf|fbx|obj|usd)\b/, 'glTF GLB FBX 3D model file format'],
  [/\b(polygon|da giac|tam giac|luoi|mesh|topo)\b/, 'mesh polygon triangle count topology'],
  [/\b(xuat|export)\b/, 'export pipeline'],
  [/\b(nhay|platformer|mario|di canh)\b/, '2D platformer jump'],
  [/\b(rig|xuong|khung xuong)\b/, 'rigging armature skeleton weights'],
  [/\b(hoat anh|animate|chuyen dong nhan vat)\b/, 'character animation keyframes'],
  [/\b(vat ly|va cham)\b/, 'physics collision rigid body'],
  [/\b(anh sang|chieu sang)\b/, 'lighting'],
  [/\b(chat lieu|vat lieu)\b/, 'materials shading'],
  [/\b(texture|be mat)\b/, 'textures texturing'],
  [/\b(render|dung hinh|xuat anh)\b/, 'rendering'],
  [/\b(nhieu nguoi choi|multiplayer|online)\b/, 'multiplayer networking'],
  [/\b(dieu khien|tu dong hoa)\b/, 'control automate via MCP'],
  [/\b(cay co|thuc vat|cay coi)\b/, 'vegetation foliage trees plants'],
  [/\b(dien thoai|mobile)\b/, 'mobile performance budget'],
  [/\b(phat hanh|dang game|xuat ban)\b/, 'publish release store'],
  [/\b(nhan vat)\b/, 'character'],
  [/\b(canh|moi truong)\b/, 'scene environment'],
  [/\b(phim|cinematic|quay)\b/, 'cinematic film camera shot'],
];

export function expandQuery(q: string): string {
  const f = fold(q);
  const add = GLOSS.filter(([re]) => re.test(f)).map(([, en]) => en);
  return add.length ? `${q} (${add.join('; ')})` : q;
}
