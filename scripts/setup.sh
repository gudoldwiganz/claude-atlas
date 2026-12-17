#!/usr/bin/env bash
# Cài Claude Atlas trên một máy mới: cài gói · build giao diện · quét lần đầu · cắm skill /atlas · dựng app mở một cú bấm.
# Chạy từ thư mục repo:  bash scripts/setup.sh
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"

say() { printf '\n\033[1;33m▸ %s\033[0m\n' "$1"; }

say "Kiểm Node (cần ≥ 24 vì Atlas chạy thẳng TypeScript)"
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$NODE_MAJOR" -lt 24 ]; then echo "✗ Node $NODE_MAJOR quá cũ — cài Node 24+ (brew install node) rồi chạy lại."; exit 1; fi
echo "✓ Node $(node -v)"

say "Cài gói (npm install)"
npm install --no-audit --no-fund

say "Build giao diện web"
npm run build:web

say "Ghi đường dẫn repo này vào skill /atlas và app launcher"
OLD='/Users/TruongDinhDucTri/Personal/claude-atlas'
if [ "$REPO" != "$OLD" ]; then
  sed -i.bak "s#$OLD#$REPO#g" skill/atlas/SKILL.md launcher/atlas.applescript && rm -f skill/atlas/SKILL.md.bak launcher/atlas.applescript.bak
fi
echo "✓ $REPO"

say "Quét tủ đồ lần đầu (chỉ đọc, ~7 giây)"
npm run atlas -- scan

say "Cắm skill /atlas cho Claude Code"
mkdir -p "$HOME/.claude/skills"
if [ -e "$HOME/.claude/skills/atlas" ] && [ ! -L "$HOME/.claude/skills/atlas" ]; then
  echo "! ~/.claude/skills/atlas đã có và không phải symlink — để nguyên, không ghi đè."
else
  ln -sfn "$REPO/skill/atlas" "$HOME/.claude/skills/atlas" && echo "✓ ~/.claude/skills/atlas → $REPO/skill/atlas"
fi

if [ "$(uname)" = "Darwin" ]; then
  say "Dựng app 'Claude Atlas.app' (mở bằng một cú bấm)"
  osacompile -o "launcher/Claude Atlas.app" launcher/atlas.applescript && echo "✓ launcher/Claude Atlas.app — kéo vào Dock hoặc /Applications"
fi

if ! command -v llama-embedding >/dev/null 2>&1 || [ ! -f "$HOME/.cache/llama-embed/gemma-embed.gguf" ]; then
  say "Tuỳ chọn: tìm theo NGHĨA"
  echo "Chưa có llama.cpp hoặc model EmbeddingGemma → Atlas vẫn chạy, nhưng chỉ tìm theo CHỮ."
  echo "Muốn tìm theo nghĩa (khuyên dùng):  brew install llama.cpp"
  echo "  rồi tải EmbeddingGemma-300M (GGUF) về  ~/.cache/llama-embed/gemma-embed.gguf"
fi

say "Xong 🎉  Mở giao diện:  npm run serve   (hoặc bấm launcher/Claude Atlas.app)"
