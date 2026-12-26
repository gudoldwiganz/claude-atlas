// "Theo việc": chia một danh sách món theo VIỆC nó làm (rig/chuyển động · xuất · tối ưu · dựng hình…),
// đúng cách một người đọc mô tả rồi tự gom. Không gọi AI: đếm từ khoá trên TÊN (nặng ×3) + MÔ TẢ.
// Tên nặng hơn vì mô tả hay nhắc lan man (bl-cartoon-style "for games and animation" vẫn là phong cách, không phải animation).
// 26/12: sinh ra vì gõ "blender-" chỉ thấy 3 món trong 144 — người đọc cần thấy CẢ danh sách, gom theo việc.

export interface Task { id: string; label: string; emoji: string; re: RegExp }

export const TASKS: Task[] = [
  { id: 'motion', emoji: '🏃', label: 'Rig & chuyển động', re: /animat|\brig\b|rigs\b|rigging|rigged|rigify|armature|skeleton|mocap|motion capture|retarget|\bbvh\b|mixamo|shape ?keys?|blendshape|viseme|lip.?sync|weight paint|skin(ning)? weights?|walk cycle|root motion|inverse kinematic|\bik\b|\bik\/fk\b|keyframe|\bnla\b|f-curve|pose/g },
  { id: 'sim', emoji: '🌊', label: 'Mô phỏng · vải · tóc', re: /cloth|simulat|physics|fluid|smoke|rigid body|soft body|destruction|fracture|\bhair\b|\bfur\b|groom|garment|clothing/g },
  { id: 'export', emoji: '📤', label: 'Xuất sang game / engine / web', re: /export|\bfbx\b|gltf|\bglb\b|\busd\b|alembic|\bunity\b|unreal|\bgodot\b|roblox|three\.?js|webgl|web 3d|pipeline/g },
  { id: 'optimize', emoji: '🧹', label: 'Tối ưu & kiểm tra', re: /\blod\b|optimi|polycount|triangle count|draw calls?|collision|collider|\bqa\b|validat|inspect|audit|budget|z-fighting/g },
  { id: 'camera', emoji: '🎬', label: 'Camera · phim · video', re: /camera|cinemat|\bfilm\b|video|turntable|\bshots?\b|zoom|dolly|crane|storyboard|\bvse\b/g },
  { id: 'env', emoji: '🌲', label: 'Môi trường & cảnh', re: /environment|terrain|vegetation|foliage|forest|biome|scene assembly|set dressing|\bworlds?\b|modular kit|heightmap|scatter/g },
  { id: 'look', emoji: '💡', label: 'Chất liệu · ánh sáng · render', re: /material|texture|\bpbr\b|product.?shot|studio|showcase|polish|\bbak(e|ing)\b|lighting|\bhdri\b|render|composit|lookdev|shader|polyhaven|weather|sky|\bfog\b/g },
  { id: 'model', emoji: '🧱', label: 'Dựng hình', re: /model(l)?ing|modeler|sculpt|retopo|\buvs?\b|unwrap|hard.?surface|procedural|geometry nodes|kitbash|\bprops?\b|vehicle|image.to.3d|text.to.3d|\bmesh(es)?\b|splat|anatomy|creature/g },
  { id: 'style', emoji: '🖌️', label: 'Phong cách & art direction', re: /art direction|aesthetic|\bstyle\b|\bmood\b|genre|horror|anime|cartoon|toon|\bcel\b|pixel|voxel|low.?poly|retro|noir|painterly|stylized/g },
  { id: 'core', emoji: '⚙️', label: 'Nền tảng & tự động hoá', re: /\bbpy\b|headless|batch|automat|add-?on|extension|\bmcp\b|scene setup|naming|collections|director|coordinat/g },
];
export const OTHER: Omit<Task, 're'> = { id: 'other', emoji: '📦', label: 'Khác' };
export const TASK_ORDER = [...TASKS.map((t) => t.id), OTHER.id];

const count = (re: RegExp, s: string) => (s.match(re) ?? []).length;

/** Món này làm việc gì? Tên đếm ×3, mô tả ×1; hoà thì theo thứ tự TASKS. */
export function taskOf(name: string, description = ''): string {
  const n = name.toLowerCase().replace(/[-_:/]/g, ' '), d = description.toLowerCase();
  let best = OTHER.id, bs = 0;
  for (const t of TASKS) { const s = count(t.re, n) * 3 + count(t.re, d); if (s > bs) { bs = s; best = t.id; } }
  return best;
}

export function taskInfo(id: string): Omit<Task, 're'> {
  const t = TASKS.find((x) => x.id === id);
  return t ? { id: t.id, label: t.label, emoji: t.emoji } : OTHER;
}
