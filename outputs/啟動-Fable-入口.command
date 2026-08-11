#!/bin/zsh

set -u
setopt NO_BG_NICE

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
PORT="${FABLE_PORT:-7111}"
PORTAL_URL="http://localhost:$PORT"
MODEL="fable-fusion-27b:Q4_K_M"
RUNTIME_DIR="$PROJECT_DIR/work/fable-portal-runtime"
PORTAL_LOG="$RUNTIME_DIR/portal.log"
OLLAMA_LOG="$RUNTIME_DIR/ollama.log"
PORTAL_PID_FILE="$RUNTIME_DIR/portal.pid"
OLLAMA_PID_FILE="$RUNTIME_DIR/ollama.pid"
CODEX_RUNTIME_DEPS="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies"
BUNDLED_NODE_DIR="$CODEX_RUNTIME_DEPS/node/bin"
VINEXT_BIN="$PROJECT_DIR/node_modules/.bin/vinext"

mkdir -p "$RUNTIME_DIR"

show_error() {
  print
  print -r -- "錯誤：$1"
  /usr/bin/osascript -e "display alert \"Fable Local 無法啟動\" message \"$1\" as critical" >/dev/null 2>&1 || true
  print
  print -r -- "按 Enter 關閉視窗。"
  read -r
  exit 1
}

if command -v ollama >/dev/null 2>&1; then
  OLLAMA_BIN="$(command -v ollama)"
elif [[ -x "/usr/local/bin/ollama" ]]; then
  OLLAMA_BIN="/usr/local/bin/ollama"
elif [[ -x "/opt/homebrew/bin/ollama" ]]; then
  OLLAMA_BIN="/opt/homebrew/bin/ollama"
else
  show_error "找不到 Ollama，請先安裝或修復 Ollama。"
fi

if [[ -x "$BUNDLED_NODE_DIR/node" ]]; then
  NODE_DIR="$BUNDLED_NODE_DIR"
elif command -v node >/dev/null 2>&1; then
  NODE_DIR="$(dirname "$(command -v node)")"
else
  show_error "找不到 Node.js，請先安裝 Node.js 22.13 或更新版本。"
fi

[[ -x "$VINEXT_BIN" ]] || show_error "網站套件尚未安裝，請先在專案資料夾執行 npm install。"

print -r -- "Fable Local｜一鍵啟用"
print -r -- "────────────────────────"

if ! /usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1; then
  print -r -- "啟動 Ollama 服務…"
  nohup "$OLLAMA_BIN" serve >"$OLLAMA_LOG" 2>&1 &
  print -r -- "$!" >"$OLLAMA_PID_FILE"
  for _ in {1..30}; do
    /usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1 && break
    sleep 1
  done
fi

/usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1 || show_error "Ollama 服務未能啟動。請查看 $OLLAMA_LOG"
"$OLLAMA_BIN" show "$MODEL" >/dev/null 2>&1 || show_error "找不到本機模型 $MODEL。"

if ! /usr/bin/curl -fsS --max-time 2 "$PORTAL_URL/api/ollama/status" >/dev/null 2>&1; then
  print -r -- "啟動入口網站…"
  cd "$PROJECT_DIR" || show_error "找不到入口網站專案。"
  nohup env PATH="$NODE_DIR:/usr/bin:/bin:/usr/sbin:/sbin" \
    "$VINEXT_BIN" dev --host localhost --port "$PORT" \
    >"$PORTAL_LOG" 2>&1 &

  for _ in {1..45}; do
    /usr/bin/curl -fsS --max-time 2 "$PORTAL_URL/api/ollama/status" >/dev/null 2>&1 && break
    sleep 1
  done
fi

/usr/bin/curl -fsS --max-time 2 "$PORTAL_URL/api/ollama/status" >/dev/null 2>&1 || show_error "入口網站未能啟動。請查看 $PORTAL_LOG"

PORTAL_PID="$(/usr/sbin/lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | /usr/bin/head -n 1)"
if [[ -n "$PORTAL_PID" ]]; then
  PORTAL_CWD="$(/usr/sbin/lsof -a -p "$PORTAL_PID" -d cwd -Fn 2>/dev/null | /usr/bin/sed -n 's/^n//p' | /usr/bin/head -n 1)"
  if [[ "$PORTAL_CWD" == "$PROJECT_DIR" ]]; then
    print -r -- "$PORTAL_PID" >"$PORTAL_PID_FILE"
  fi
fi

print -r -- "載入 Fable Fusion 27B…"
/usr/bin/curl -fsS --max-time 120 "http://127.0.0.1:11434/api/generate" \
  -H "Content-Type: application/json" \
  -d '{"model":"fable-fusion-27b:Q4_K_M","prompt":"","stream":false,"keep_alive":"10m"}' \
  >/dev/null 2>&1 || show_error "模型載入失敗。"

print -r -- "完成，正在開啟 $PORTAL_URL"
if ! /usr/bin/open "$PORTAL_URL" >/dev/null 2>&1; then
  print -r -- "瀏覽器未自動開啟，請手動前往：$PORTAL_URL"
fi
sleep 2
