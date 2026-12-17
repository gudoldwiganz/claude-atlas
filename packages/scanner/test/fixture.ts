// Dựng một cây ~/.claude giả trong thư mục tạm (đường dẫn tuyệt đối, giống máy thật).
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';

export function buildFixture() {
  const root = mkdtempSync(join(tmpdir(), 'atlas-fx-'));
  const cfg = join(root, 'home/.claude');
  const proj = join(root, 'work/app');
  const w = (p: string, s: string | object) => {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, typeof s === 'string' ? s : JSON.stringify(s, null, 2));
  };
  const skill = (dir: string, name: string, desc: string, extra = '') =>
    w(join(dir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: ${desc}\n${extra}---\n# ${name}\nBody of ${name}.\n`);

  // Ca 1 · skill lẻ của user (+ một skill trùng tên với project → ca 8)
  skill(join(cfg, 'skills'), 'solo', 'Review Django code for bugs and security');
  skill(join(cfg, 'skills'), 'shared', 'User version of shared');
  skill(join(cfg, 'skills'), 'quiet', 'Rarely used helper');
  w(join(cfg, 'skills/broken-yaml/SKILL.md'), '---\nname: [oops\ndescription: x\n---\nbody');
  symlinkSync(join(root, 'nowhere'), join(cfg, 'skills/dangling'));
  w(join(cfg, 'agents/reviewer.md'), '---\nname: reviewer\ndescription: Code reviewer agent\ntools: Read, Grep\n---\nYou review.');
  w(join(cfg, 'agents/blocked.md'), '---\nname: blocked\ndescription: Denied agent\n---\nx');
  w(join(cfg, 'commands/deploy.md'), '---\ndescription: Deploy the app\n---\nDeploy it.');

  // Plugins
  const cache = join(cfg, 'plugins/cache/mkt');
  // Ca 2 + 3 · plugin nhiều skill + agent
  skill(join(cache, 'multi/1.0.0/skills'), 'alpha', 'Alpha skill in plugin');
  skill(join(cache, 'multi/1.0.0/skills'), 'beta', 'Beta skill in plugin');
  w(join(cache, 'multi/1.0.0/agents/sec.md'), '---\nname: sec\ndescription: Security auditor\n---\nAudit.');
  w(join(cache, 'multi/1.0.0/hooks/hooks.json'), { hooks: { PostToolUse: [{ matcher: 'Write', hooks: [{ type: 'command', command: '${CLAUDE_PLUGIN_ROOT}/hooks/fmt.sh' }] }] } });
  // Ca 4 + 6 · plugin đường dẫn tuỳ chỉnh + MCP trong plugin + đường dẫn thoát ra ngoài + trường lạ
  w(join(cache, 'custom/2.0.0/.claude-plugin/plugin.json'), { name: 'custom', version: '2.0.0', skills: ['./my-skills'], agents: './bots/helper.md', commands: ['../../escape'], weirdField: 42 });
  skill(join(cache, 'custom/2.0.0/my-skills'), 'gamma', 'Gamma skill at custom path');
  w(join(cache, 'custom/2.0.0/bots/helper.md'), '---\nname: helper\ndescription: Helper bot\n---\nHelp.');
  w(join(cache, 'custom/2.0.0/.mcp.json'), { mcpServers: { pdb: { command: 'npx', args: ['pdb-mcp'], env: { DB_PASSWORD: 'hunter2-secret' } } } });
  // Ca 9 · plugin bị tắt
  skill(join(cache, 'off/1.0.0/skills'), 'delta', 'Skill inside disabled plugin');
  // Plugin chưa khai báo trong settings → enabled unknown (ca 10)
  skill(join(cache, 'ghost/1.0.0/skills'), 'epsilon', 'Plugin with no enabledPlugins entry');
  const inst = (k: string, p: string) => [{ scope: 'user', installPath: p, version: p.split('/').pop() }];
  w(join(cfg, 'plugins/installed_plugins.json'), { version: 2, plugins: {
    'multi@mkt': inst('multi', join(cache, 'multi/1.0.0')),
    'custom@mkt': inst('custom', join(cache, 'custom/2.0.0')),
    'off@mkt': inst('off', join(cache, 'off/1.0.0')),
    'ghost@mkt': inst('ghost', join(cache, 'ghost/1.0.0')),
  } });

  // Ca 7 · hook trong settings · công tắc
  w(join(cfg, 'settings.json'), {
    enabledPlugins: { 'multi@mkt': true, 'custom@mkt': true, 'off@mkt': false },
    skillOverrides: { quiet: 'name-only' },
    permissions: { deny: ['Agent(blocked)'] },
    hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'python3 /definitely/missing/start.py' }] }], Stop: [{ hooks: [{ type: 'prompt', prompt: 'check' }] }] },
  });

  // Ca 5 · MCP trong .mcp.json · ca 8 · cùng tên ở project
  w(join(proj, '.mcp.json'), { mcpServers: { projdb: { command: 'node', args: ['db.js'] }, pending: { url: 'https://x.example/mcp', headers: { Authorization: 'Bearer abcdefghijklmnop' } } } });
  skill(join(proj, '.claude/skills'), 'shared', 'Project version of shared');
  w(join(proj, 'CLAUDE.md'), '# App\n@docs/arch.md\n@docs/missing.md\n');
  w(join(proj, 'docs/arch.md'), 'arch');

  w(join(root, 'home/.claude.json'), {
    mcpServers: { notion: { command: 'npx', args: ['notion-mcp'], env: { NOTION_TOKEN: 'secret_abc' } } },
    projects: { [proj]: { mcpServers: { localtool: { command: 'lt' } }, enabledMcpjsonServers: ['projdb'], disabledMcpServers: ['notion'] } },
    skillUsage: { solo: { usageCount: 25, lastUsedAt: Date.parse('2026-12-10T00:00:00Z') } },
  });

  // Transcript: anh gõ /solo, Claude gọi alpha, agent sec, MCP notion, hook SessionStart, danh sách skill thật
  const t = [
    { type: 'user', timestamp: '2026-12-15T01:00:00Z', message: { content: '<command-name>/solo</command-name>' } },
    { type: 'assistant', timestamp: '2026-12-15T01:01:00Z', message: { content: [{ type: 'tool_use', id: 't1', name: 'Skill', input: { skill: 'multi:alpha' } }] } },
    { type: 'assistant', timestamp: '2026-12-15T01:02:00Z', message: { content: [{ type: 'tool_use', id: 't2', name: 'Agent', input: { subagent_type: 'multi:sec', prompt: 'SECRET CHAT TEXT' } }] } },
    { type: 'assistant', timestamp: '2026-12-15T01:03:00Z', message: { content: [{ type: 'tool_use', id: 't3', name: 'mcp__notion__search', input: {} }] } },
    { type: 'attachment', timestamp: '2026-12-15T01:00:00Z', attachment: { type: 'hook_success', hookName: 'SessionStart:startup', hookEvent: 'SessionStart' } },
    { type: 'attachment', timestamp: '2026-12-15T00:59:00Z', cwd: proj, attachment: { type: 'skill_listing', content: '- solo: Review Django code\n- multi:alpha: Alpha that is cut…\n- quiet\n- multi:beta', skillCount: 4, isInitial: true } },
    { type: 'attachment', timestamp: '2026-12-15T02:00:00Z', attachment: { type: 'skill_listing', content: '- solo: delta only', skillCount: 1, isInitial: false } },
    { type: 'attachment', timestamp: '2026-12-15T00:59:00Z', attachment: { type: 'deferred_tools_delta', addedNames: ['mcp__claude_ai_Gmail__search_threads', 'mcp__claude_ai_Slack__authenticate'] } },
  ];
  w(join(cfg, 'projects/-work-app/s1.jsonl'), t.map((x) => JSON.stringify(x)).join('\n'));

  return { root, cfg, proj, claudeJson: join(root, 'home/.claude.json') };
}
