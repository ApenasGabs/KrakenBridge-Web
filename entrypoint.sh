#!/bin/bash
set -e

# Garantir safe.directory para evitar erros com volumes montados pelo ZimaOS
git config --global --add safe.directory "*" || true

# Configurar diretório de trabalho padrão caso não exista
mkdir -p "$WORKSPACE_DIR"

# Vincular diretórios de configuração persistente e binários do Cloudflare Wrangler, Vercel e GitHub CLI
mkdir -p /root/.config/com.vercel.cli /root/.config/.wrangler /root/.wrangler /root/.local/share /app/bin
ln -sf /root/.config/com.vercel.cli /root/.local/share/com.vercel.cli 2>/dev/null || true
ln -sf /app/bin/vercel /usr/local/bin/vercel 2>/dev/null || true
ln -sf /app/bin/vc /usr/local/bin/vc 2>/dev/null || true

# Garantir que o binário wrangler esteja acessível no PATH
if [ -f /app/node_modules/.bin/wrangler ]; then
  ln -sf /app/node_modules/.bin/wrangler /usr/local/bin/wrangler 2>/dev/null || true
elif [ -f /usr/local/bin/wrangler ]; then
  ln -sf /usr/local/bin/wrangler /app/bin/wrangler 2>/dev/null || true
fi

# Garantir que o binário gh esteja acessível tanto em /usr/local/bin quanto em /app/bin
if [ -x /usr/bin/gh ]; then
  ln -sf /usr/bin/gh /app/bin/gh 2>/dev/null || true
  ln -sf /usr/bin/gh /usr/local/bin/gh 2>/dev/null || true
elif [ -x /app/bin/gh ]; then
  ln -sf /app/bin/gh /usr/local/bin/gh 2>/dev/null || true
fi

ln -sf /app/bin/agy /usr/local/bin/agy 2>/dev/null || true
ln -sf /app/bin/ai-memory /usr/local/bin/ai-memory 2>/dev/null || true

# Garantir instalação persistente e versão fixada do MCP code-review-graph (2.4.0) no volume /workspace
CRG_VERSION="${CODE_REVIEW_GRAPH_VERSION:-2.4.0}"
CRG_PYTHON_BIN="$WORKSPACE_DIR/.local/share/uv/tools/code-review-graph/bin/python"
mkdir -p "$WORKSPACE_DIR/.code-review-graph" "$WORKSPACE_DIR/.local/bin"
if [ ! -x "$CRG_PYTHON_BIN" ]; then
  UV_BIN="$(command -v uv || echo "$WORKSPACE_DIR/.local/bin/uv")"
  if [ -x "$UV_BIN" ]; then
    echo "📦 Provisionando MCP code-review-graph==$CRG_VERSION em $WORKSPACE_DIR/.local/share/uv/tools..."
    UV_TOOL_DIR="$WORKSPACE_DIR/.local/share/uv/tools" \
    UV_TOOL_BIN_DIR="$WORKSPACE_DIR/.local/bin" \
    UV_PYTHON_INSTALL_DIR="$WORKSPACE_DIR/.local/share/uv/python" \
    UV_CACHE_DIR="$WORKSPACE_DIR/.local/share/uv/cache" \
    "$UV_BIN" tool install --python 3.12 "code-review-graph==$CRG_VERSION" || true
  fi
fi
ln -sf "$WORKSPACE_DIR/.local/share/uv/tools/code-review-graph/bin/code-review-graph" /usr/local/bin/code-review-graph 2>/dev/null || true
ln -sf "$WORKSPACE_DIR/.local/share/uv/tools/code-review-graph/bin/crg-daemon" /usr/local/bin/crg-daemon 2>/dev/null || true

echo "=========================================="
echo "🦑 Iniciando KrakenBridge Web (ZimaOS)"
echo "📂 Workspace: $WORKSPACE_DIR"
echo "🌐 Porta Web: $PORT"
RELEASE_TAG=$(git -C /app describe --tags --exact-match 2>/dev/null || git -C /app rev-parse --short HEAD 2>/dev/null || echo "prod")
echo "🏷️ Release Oficial em Execução (/app): $RELEASE_TAG"
echo "=========================================="

exec "$@"
