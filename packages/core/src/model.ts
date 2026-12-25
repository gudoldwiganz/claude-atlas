// Mô hình dữ liệu của Atlas — xem docs/PLAN.md §3.
// Bốn thực thể: Source · Occurrence · Resource (gom theo key) · Relationship. Mỗi trạng thái kèm Evidence.

export type Kind =
  | 'skill' | 'command' | 'agent' | 'hook' | 'mcp' | 'plugin' | 'marketplace'
  | 'output_style' | 'lsp' | 'instruction' | 'rule' | 'setting' | 'reference' | 'other';

/** Nơi một bản thể nằm. `plugin` kèm pluginId; `project`/`local` kèm projectRoot. */
export type ScopeType = 'user' | 'project' | 'local' | 'managed' | 'plugin' | 'claude_ai';

export type Tri = 'yes' | 'no' | 'unknown';

export type EvidenceSource = 'file' | 'cli' | 'transcript' | 'settings' | 'ai' | 'manual' | 'estimate';

export interface Evidence {
  source: EvidenceSource;
  /** đường dẫn file / lệnh / transcript làm căn cứ */
  ref?: string;
  confidence: 'high' | 'medium' | 'low';
}

/** Danh sách skill Claude thật sự nhận: có mô tả / chỉ tên / bị ẩn. */
/** full = đủ mô tả · truncated = mô tả bị cắt cụt (Claude Code từ 12/2026 cắt còn vài chữ kèm '…') · name-only · hidden */
export type Listing = 'full' | 'truncated' | 'name-only' | 'hidden' | 'unknown';

export interface Status {
  installed: Tri;
  /** cấu hình cho phép dùng (plugin bật, không bị skillOverrides off/deny…) */
  enabled: Tri;
  listing: Listing;
  /** bản này có phải bản đang có hiệu lực không (false = bị bản khác che) */
  effective: Tri;
  evidence: Record<string, Evidence>;
}

export interface Usage {
  /** số lần anh gõ /lệnh */
  typed: number;
  /** số lần Claude tự gọi (Skill tool / Agent / MCP tool / hook chạy) */
  auto: number;
  /** bộ đếm trọn đời của Claude Code (~/.claude.json skillUsage) nếu có */
  lifetime?: number;
  lastUsed?: string;
  firstUsed?: string;
  /** đếm theo tuần ISO, 12 tuần gần nhất (cũ → mới) */
  weekly?: number[];
  verdict?: 'keep' | 'review' | 'drop' | 'new' | 'unknown';
}

export interface Occurrence {
  /** sha1(kind + realpath [+ khoá con]) — không bao giờ gộp */
  id: string;
  kind: Kind;
  /** tên ngắn (tên thư mục skill, tên file agent, tên server MCP…) */
  name: string;
  /** khoá tài nguyên: kind + tên gọi; cùng key = cùng tài nguyên */
  key: string;
  /** cách gọi: "/superpowers:brainstorming", "@code-reviewer", "mcp__notion__*", "SessionStart" */
  invocation?: string;
  description?: string;
  whenToUse?: string;
  scope: ScopeType;
  projectRoot?: string;
  pluginId?: string;
  /** đường dẫn khai báo (có thể là symlink) và đường dẫn thật */
  path: string;
  realPath?: string;
  /** file cấu hình khai báo món này (settings.json, .mcp.json…) */
  configFile?: string;
  /** nguồn gốc: remote git, marketplace… */
  origin?: string;
  version?: string;
  contentHash?: string;
  /** frontmatter / cấu hình đã che bí mật, giữ cả trường lạ */
  meta: Record<string, unknown>;
  tokens?: { alwaysOn?: number; onInvoke?: number; source: EvidenceSource };
  files?: string[];
  status: Status;
  usage?: Usage;
  warnings: string[];
}

export type RelationType =
  | 'contains' | 'shadows' | 'duplicate_of' | 'similar_to'
  | 'invokes' | 'delegates' | 'references' | 'requires';

export interface Relationship {
  from: string;
  to: string;
  type: RelationType;
  evidence: Evidence;
  note?: string;
}

export interface Catalog {
  scannedAt: string;
  claudeVersion?: string;
  configDir: string;
  occurrences: Occurrence[];
  relationships: Relationship[];
  /** cảnh báo cấp toàn bộ lần quét (file hỏng, thiếu quyền…) */
  warnings: string[];
  listing?: { at?: string; total: number; withDescription: number; truncated: number; nameOnly: number; chars: number; source: string };
}
