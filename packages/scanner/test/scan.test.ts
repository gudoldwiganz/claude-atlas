import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog, Occurrence } from '@atlas/core';
import { scan } from '../src/index.ts';
import { buildFixture } from './fixture.ts';

let fx: ReturnType<typeof buildFixture>;
let cat: Catalog;
const find = (inv: string, scope?: string) => cat.occurrences.filter((o) => o.invocation === inv && (!scope || o.scope === scope));
const one = (inv: string, scope?: string): Occurrence => {
  const r = find(inv, scope);
  expect(r, `${inv} ${scope ?? ''}`).toHaveLength(1);
  return r[0];
};

beforeAll(() => {
  fx = buildFixture();
  cat = scan({ configDir: fx.cfg, claudeJsonPath: fx.claudeJson, projects: [fx.proj], now: Date.parse('2026-12-17T00:00:00Z') });
});

describe('10 ca kiểm thử máy quét (GPT DoD)', () => {
  it('1 · skill lẻ', () => {
    const s = one('/solo', 'user');
    expect(s.kind).toBe('skill');
    expect(s.description).toMatch(/Django/);
  });
  it('2 · plugin nhiều skill → liệt kê từng skill con, có namespace', () => {
    expect(one('/multi:alpha').pluginId).toBe('multi@mkt');
    expect(one('/multi:beta').pluginId).toBe('multi@mkt');
  });
  it('3 · plugin có agent → agent + plugin cha', () => {
    const a = one('@multi:sec');
    const parent = cat.occurrences.find((o) => o.kind === 'plugin' && o.pluginId === 'multi@mkt')!;
    expect(cat.relationships.some((r) => r.type === 'contains' && r.from === parent.id && r.to === a.id)).toBe(true);
  });
  it('4 · plugin đường dẫn tuỳ chỉnh', () => {
    expect(one('/custom:gamma').kind).toBe('skill');
    expect(one('@custom:helper').kind).toBe('agent');
  });
  it('5 · MCP trong .mcp.json', () => {
    const m = cat.occurrences.find((o) => o.kind === 'mcp' && o.name === 'projdb')!;
    expect(m.scope).toBe('project');
    expect(m.status.enabled).toBe('yes');
    expect(cat.occurrences.find((o) => o.name === 'pending')!.status.enabled).toBe('unknown');
  });
  it('6 · MCP trong plugin được phân biệt', () => {
    const m = cat.occurrences.find((o) => o.kind === 'mcp' && o.name === 'pdb')!;
    expect(m.scope).toBe('plugin');
    expect(m.pluginId).toBe('custom@mkt');
  });
  it('7 · hook trong settings: event, matcher, kiểu', () => {
    const hooks = cat.occurrences.filter((o) => o.kind === 'hook');
    expect(hooks.find((h) => h.meta.event === 'Stop')!.meta.type).toBe('prompt');
    expect(hooks.find((h) => h.meta.event === 'PostToolUse')!.meta.matcher).toBe('Write');
  });
  it('8 · cùng tài nguyên nhiều scope → giữ riêng, user che project', () => {
    const both = find('/shared');
    expect(both).toHaveLength(2);
    expect(both.find((o) => o.scope === 'user')!.status.effective).toBe('yes');
    expect(both.find((o) => o.scope === 'project')!.status.effective).toBe('no');
    expect(cat.relationships.some((r) => r.type === 'shadows')).toBe(true);
  });
  it('9 · plugin bị tắt không coi là đang bật', () => {
    expect(one('/off:delta').status.enabled).toBe('no');
  });
  it('10 · không xác minh được → unknown, không đoán', () => {
    expect(one('/ghost:epsilon').status.enabled).toBe('unknown');
  });
});

describe('ca hiểm', () => {
  it('YAML hỏng vẫn nạp, có cảnh báo; symlink hỏng được báo', () => {
    expect(one('/broken-yaml').warnings.join()).toMatch(/YAML/);
    expect(cat.warnings.join()).toMatch(/symlink hỏng/);
  });
  it('đường dẫn manifest thoát khỏi plugin bị chặn; trường lạ được giữ', () => {
    expect(cat.warnings.join()).toMatch(/thoát ra ngoài/);
    expect(cat.occurrences.find((o) => o.kind === 'plugin' && o.name === 'custom')!.meta.weirdField).toBe(42);
  });
  it('không lưu giá trị bí mật nào', () => {
    const dump = JSON.stringify(cat);
    for (const s of ['hunter2-secret', 'secret_abc', 'abcdefghijklmnop', 'SECRET CHAT TEXT']) expect(dump).not.toContain(s);
    expect(cat.occurrences.find((o) => o.name === 'notion' && o.scope === 'user')!.meta.envKeys).toEqual(['NOTION_TOKEN']);
  });
  it('hook trỏ script không tồn tại → cảnh báo', () => {
    expect(cat.occurrences.find((o) => o.meta.event === 'SessionStart')!.warnings.join()).toMatch(/không tồn tại/);
  });
  it('công tắc: skillOverrides name-only, deny Agent', () => {
    expect(one('/quiet').status.listing).toBe('name-only');
    expect(one('@blocked').status.enabled).toBe('no');
  });
  it('command cũ cũng là tên gọi /…', () => {
    expect(one('/deploy').kind).toBe('command');
  });
  it('@import thiếu được báo', () => {
    const md = cat.occurrences.find((o) => o.kind === 'instruction' && o.projectRoot === fx.proj)!;
    expect(md.warnings.join()).toMatch(/missing\.md/);
  });
});

describe('mức dùng + danh sách thật', () => {
  it('tách anh gõ / Claude gọi; cộng bộ đếm trọn đời', () => {
    const s = one('/solo', 'user');
    expect(s.usage!.typed).toBe(1);
    expect(s.usage!.lifetime).toBe(25);
    expect(s.usage!.verdict).toBe('keep');
    expect(one('/multi:alpha').usage!.auto).toBe(1);
    expect(one('@multi:sec').usage!.auto).toBe(1);
  });
  it('listing thật: full / name-only / hidden', () => {
    expect(one('/solo', 'user').status.listing).toBe('full');
    expect(one('/multi:beta').status.listing).toBe('name-only');
    expect(one('/custom:gamma').status.listing).toBe('hidden');
    expect(one('/multi:alpha').status.listing).toBe('truncated');
    expect(cat.listing).toMatchObject({ total: 4, withDescription: 1, truncated: 1, nameOnly: 2 });
  });
  it('connector claude.ai thấy từ transcript, biết chưa đăng nhập', () => {
    const slack = cat.occurrences.find((o) => o.scope === 'claude_ai' && /Slack/.test(o.name))!;
    expect(slack.status.enabled).toBe('no');
    expect(cat.occurrences.find((o) => o.scope === 'claude_ai' && /Gmail/.test(o.name))!.status.enabled).toBe('yes');
  });
  it('MCP user có lần gọi; hook có lần chạy', () => {
    expect(cat.occurrences.find((o) => o.name === 'notion' && o.scope === 'user')!.usage!.auto).toBe(1);
    expect(cat.occurrences.find((o) => o.meta.event === 'SessionStart')!.usage!.auto).toBe(1);
  });
});

describe('chỉ đọc', () => {
  it('quét không sửa file nào trong cây config', () => {
    const snap = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => {
      const p = join(d, e.name);
      return e.isDirectory() ? snap(p) : e.isFile() ? [`${p}:${statSync(p).mtimeMs}:${readFileSync(p, 'utf8').length}`] : [];
    });
    const before = snap(fx.root);
    scan({ configDir: fx.cfg, claudeJsonPath: fx.claudeJson, projects: [fx.proj] });
    expect(snap(fx.root)).toEqual(before);
  });
  it('quét lại không đẻ bản trùng (id ổn định)', () => {
    const again = scan({ configDir: fx.cfg, claudeJsonPath: fx.claudeJson, projects: [fx.proj] });
    expect(new Set(again.occurrences.map((o) => o.id)).size).toBe(again.occurrences.length);
    expect(again.occurrences.map((o) => o.id).sort()).toEqual(cat.occurrences.map((o) => o.id).sort());
  });
});

describe('home là một project', () => {
  it('không quét ~/.claude hai lần khi project = home', () => {
    const fx2 = buildFixture();
    const home = fx2.cfg.replace(/\/\.claude$/, '');
    const c = scan({ configDir: fx2.cfg, claudeJsonPath: fx2.claudeJson, projects: [fx2.proj, home], usage: false });
    expect(c.occurrences.filter((o) => o.invocation === '/solo')).toHaveLength(1);
  });
});

describe('tên gọi skill = tên thư mục', () => {
  it('frontmatter name khác thư mục → gọi theo thư mục, giữ displayName; listing "x (y)" khớp', async () => {
    const { scanTranscript } = await import('../src/index.ts');
    const r = scanTranscript(JSON.stringify({ type: 'attachment', timestamp: '2026-12-15T00:00:00Z', attachment: { type: 'skill_listing', content: '- gd-platformer (platformer)\n- gd-x (x): Desc here' } }));
    expect(r.listing!.names).toEqual(['gd-platformer', 'gd-x']);
    expect(r.listing!.withDesc).toEqual(['gd-x']);
  });
});
