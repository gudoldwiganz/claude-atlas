import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plan, apply, undo, journal } from '../src/index.ts';

let cfg: string, file: string;
const ORIGINAL = '{\n    "theme": "dark",\n    "skillOverrides": {\n        "keep": "off"\n    },\n    "weirdUnknownKey": { "nested": [1, 2] }\n}\n';

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'atlas-act-'));
  cfg = join(root, '.claude');
  process.env.CLAUDE_CONFIG_DIR = cfg;
  process.env.ATLAS_HOME = join(root, '.claude-atlas');
  file = join(cfg, 'settings.json');
  mkdirSync(cfg, { recursive: true });
  writeFileSync(file, ORIGINAL);
  chmodSync(file, 0o640);
});

describe('đường ống ghi an toàn', () => {
  it('kế hoạch không ghi gì, có diff', () => {
    const p = plan([{ type: 'skill_override', name: 'quiet', value: 'name-only' }]);
    expect(readFileSync(file, 'utf8')).toBe(ORIGINAL);
    expect(p.files[0].diff).toEqual(['+ skillOverrides.quiet = "name-only"']);
  });

  it('áp dụng: giữ khoá lạ, giữ thụt lề, giữ quyền file, có backup + nhật ký đủ đầu/đuôi', () => {
    const r = apply(plan([{ type: 'skill_override', name: 'quiet', value: 'name-only' }, { type: 'agent_deny', name: 'blocked', deny: true }]));
    const now = JSON.parse(readFileSync(file, 'utf8'));
    expect(now.skillOverrides).toEqual({ keep: 'off', quiet: 'name-only' });
    expect(now.permissions.deny).toEqual(['Agent(blocked)']);
    expect(now.weirdUnknownKey).toEqual({ nested: [1, 2] });
    expect(readFileSync(file, 'utf8')).toMatch(/\n {4}"theme"/);
    expect(statSync(file).mode & 0o777).toBe(0o640);
    const j = journal().find((x) => x.id === r.journalId)!;
    expect(j.complete).toBe(true);
  });

  it('hoàn tác khi không ai đụng file ⇒ giống TỪNG BYTE bản gốc', () => {
    const r = apply(plan([{ type: 'skill_override', name: 'quiet', value: 'off' }]));
    const u = undo(r.journalId);
    expect(u.mode[file]).toBe('byte-identical');
    expect(readFileSync(file, 'utf8')).toBe(ORIGINAL);
    expect(() => undo(r.journalId)).toThrow(/đã được hoàn tác/);
  });

  it('hoàn tác khi Claude Code đã ghi thêm ⇒ chỉ đảo phần của Atlas, giữ thay đổi kia', () => {
    const r = apply(plan([{ type: 'skill_override', name: 'quiet', value: 'name-only' }]));
    const d = JSON.parse(readFileSync(file, 'utf8')); d.model = 'opus'; writeFileSync(file, JSON.stringify(d, null, 2));
    const u = undo(r.journalId);
    expect(u.mode[file]).toBe('inverse');
    const now = JSON.parse(readFileSync(file, 'utf8'));
    expect(now.model).toBe('opus');
    expect(now.skillOverrides).toEqual({ keep: 'off' });
  });

  it('file đổi giữa lúc xem trước và lúc áp dụng ⇒ từ chối, không ghi gì', () => {
    const p = plan([{ type: 'skill_override', name: 'quiet', value: 'off' }]);
    writeFileSync(file, ORIGINAL.replace('dark', 'light'));
    expect(() => apply(p)).toThrow(/đã thay đổi/);
    expect(readFileSync(file, 'utf8')).toContain('light');
  });

  it('bật lại (on) xoá khoá về mặc định; JSON hỏng ⇒ dừng', () => {
    apply(plan([{ type: 'skill_override', name: 'keep', value: 'on' }]));
    expect(JSON.parse(readFileSync(file, 'utf8')).skillOverrides).toBeUndefined();
    writeFileSync(file, '{ hỏng');
    expect(() => plan([{ type: 'skill_override', name: 'x', value: 'off' }])).toThrow(/không phải JSON/);
  });

  it('plugin đi qua CLI chính thức; hoàn tác chạy lệnh ngược', () => {
    const calls: string[] = [];
    const r = apply(plan([{ type: 'plugin_toggle', key: 'demo@mkt', enabled: false, scope: 'user' }]), { runCli: (c) => { calls.push(c.join(' ')); return 'ok'; } });
    expect(r.cli[0].ok).toBe(true);
    undo(r.journalId, { runCli: (c) => { calls.push(c.join(' ')); return 'ok'; } });
    expect(calls).toEqual(['claude plugin disable demo@mkt -s user', 'claude plugin enable demo@mkt -s user']);
    expect(existsSync(file)).toBe(true);
  });

  it('nhóm theo project: ghi vào settings.local.json của project; hook Atlas bật rồi hoàn tác', () => {
    const proj = join(cfg, '..', 'proj', '.claude', 'settings.local.json');
    const r = apply(plan([{ type: 'skill_override', name: 'heavy', value: 'name-only', file: proj }, { type: 'atlas_hook', enabled: true, command: 'node /x/atlas-suggest.mjs' }]));
    expect(JSON.parse(readFileSync(proj, 'utf8')).skillOverrides).toEqual({ heavy: 'name-only' });
    expect(JSON.parse(readFileSync(file, 'utf8')).hooks.UserPromptSubmit[0].hooks[0].command).toContain('atlas-suggest');
    undo(r.journalId);
    expect(readFileSync(file, 'utf8')).toBe(ORIGINAL);
    expect(existsSync(proj)).toBe(false);
  });
});
