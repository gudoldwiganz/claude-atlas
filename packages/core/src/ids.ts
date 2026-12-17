import { createHash } from 'node:crypto';
import type { Kind } from './model.ts';

const sha1 = (s: string) => createHash('sha1').update(s).digest('hex');

/** Một bản thể vật lý: kind + đường dẫn thật (+ khoá con cho món nằm trong file cấu hình, vd hook thứ n). */
export function occurrenceId(kind: Kind, realPath: string, subKey = ''): string {
  return sha1(`${kind}\u0000${realPath}\u0000${subKey}`).slice(0, 16);
}

/**
 * Khoá tài nguyên = kind + tên gọi. Hai bản cùng khoá là CÙNG một tài nguyên (bản này che bản kia).
 * Skill và command dùng chung không gian tên gọi "/…" vì Claude Code đã gộp command vào skill.
 */
export function resourceKey(kind: Kind, invocationName: string): string {
  const k = kind === 'command' ? 'skill' : kind;
  return `${k}:${invocationName.trim().toLowerCase()}`;
}

/** Hash nội dung, bỏ khác biệt khoảng trắng cuối dòng và xuống dòng Windows. */
export function contentHash(text: string): string {
  const norm = text.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
  return sha1(norm).slice(0, 16);
}
