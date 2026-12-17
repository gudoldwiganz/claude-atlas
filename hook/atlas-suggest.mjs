#!/usr/bin/env node
// Hook UserPromptSubmit của Atlas: mỗi câu người dùng gõ → hỏi server Atlas (đang chạy trên máy) skill nào hợp →
// tiêm tối đa 3 gợi ý vào ngữ cảnh của Claude. FAIL-OPEN: server tắt, chậm, lỗi ⇒ in rỗng, prompt đi qua nguyên vẹn.
// Không ghi log nội dung câu gõ.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const DEADLINE_MS = 1500;
const done = () => process.exit(0);
setTimeout(done, DEADLINE_MS + 300).unref();

let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', async () => {
  try {
    const prompt = String(JSON.parse(raw || '{}').prompt ?? '').trim();
    // Câu quá ngắn, lệnh /…, hoặc chỉ là lời đáp ⇒ không gợi ý.
    if (prompt.length < 12 || prompt.startsWith('/')) return done();
    const home = process.env.ATLAS_HOME || join(homedir(), '.claude-atlas');
    const token = readFileSync(join(home, 'token'), 'utf8').trim();
    const port = process.env.ATLAS_PORT || '4747';
    const r = await fetch(`http://127.0.0.1:${port}/api/suggest?q=${encodeURIComponent(prompt.slice(0, 500))}`, {
      headers: { 'x-atlas-token': token }, signal: AbortSignal.timeout(DEADLINE_MS),
    });
    if (!r.ok) return done();
    const hits = await r.json();
    if (!Array.isArray(hits) || !hits.length) return done();
    const lines = hits.map((h) => `- ${h.invocation} (${h.kind}): ${String(h.summary || h.description || '').slice(0, 220)}`);
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'UserPromptSubmit',
        additionalContext: `Atlas — các món ĐÃ CÀI có thể hợp với yêu cầu này (mô tả đầy đủ; danh sách skill của bạn có thể đang cắt cụt chúng). Chỉ dùng nếu thật sự hợp:\n${lines.join('\n')}`,
      },
    }));
  } catch { /* fail-open */ }
  done();
});
