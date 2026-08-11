#!/bin/zsh

set -u
setopt NO_BG_NICE

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
PORT="${FABLE_PORT:-7111}"
MODEL="fable-fusion-27b:Q4_K_M"
RUNTIME_DIR="$PROJECT_DIR/work/fable-portal-runtime"
PORTAL_PID_FILE="$RUNTIME_DIR/portal.pid"
OLLAMA_PID_FILE="$RUNTIME_DIR/ollama.pid"
HAD_ERROR=0

print -r -- "Fable Local｜一鍵停止"
print -r -- "────────────────────────"

LISTENER_PID="$(/usr/sbin/lsof -tiTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | /usr/bin/head -n 1)"

if [[ -z "$LISTENER_PID" ]]; then
  print -r -- "入口網站已經停止。"
elif [[ "$LISTENER_PID" == <-> ]]; then
  LISTENER_CWD="$(/usr/sbin/lsof -a -p "$LISTENER_PID" -d cwd -Fn 2>/dev/null | /usr/bin/sed -n 's/^n//p' | /usr/bin/head -n 1)"

  if [[ "$LISTENER_CWD" != "$PROJECT_DIR" ]]; then
    print -r -- "埠號 $PORT 正由其他程式使用；為避免誤關，已略過。"
    HAD_ERROR=1
  else
    print -r -- "關閉入口網站…"
    /bin/kill -TERM "$LISTENER_PID" 2>/dev/null || HAD_ERROR=1

    for _ in {1..20}; do
      /usr/sbin/lsof -a -p "$LISTENER_PID" -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 || break
      /bin/sleep 0.25
    done

    if /usr/sbin/lsof -a -p "$LISTENER_PID" -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
      CURRENT_CWD="$(/usr/sbin/lsof -a -p "$LISTENER_PID" -d cwd -Fn 2>/dev/null | /usr/bin/sed -n 's/^n//p' | /usr/bin/head -n 1)"
      if [[ "$CURRENT_CWD" == "$PROJECT_DIR" ]]; then
        /bin/kill -KILL "$LISTENER_PID" 2>/dev/null || HAD_ERROR=1
      fi
    fi

    if /usr/sbin/lsof -tiTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
      print -r -- "入口網站仍在執行。"
      HAD_ERROR=1
    else
      print -r -- "入口網站已關閉。"
    fi
  fi
else
  print -r -- "無法辨識入口網站程序；已略過。"
  HAD_ERROR=1
fi

/bin/rm -f "$PORTAL_PID_FILE"

if /usr/bin/curl -fsS --max-time 2 "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1; then
  print -r -- "釋放模型記憶體…"
  if /usr/bin/curl -fsS --max-time 30 "http://127.0.0.1:11434/api/generate" \
    -H "Content-Type: application/json" \
    -d '{"model":"fable-fusion-27b:Q4_K_M","prompt":"","stream":false,"keep_alive":0}' \
    >/dev/null 2>&1; then
    print -r -- "模型記憶體已釋放。"
  else
    print -r -- "模型記憶體未能釋放。"
    HAD_ERROR=1
  fi
else
  print -r -- "本機模型服務已經停止。"
fi

if [[ -f "$OLLAMA_PID_FILE" ]]; then
  OWNED_OLLAMA_PID="$(<"$OLLAMA_PID_FILE")"
  OLLAMA_LISTENER_PID="$(/usr/sbin/lsof -tiTCP:11434 -sTCP:LISTEN 2>/dev/null | /usr/bin/head -n 1)"

  if [[ "$OWNED_OLLAMA_PID" == <-> && "$OWNED_OLLAMA_PID" == "$OLLAMA_LISTENER_PID" ]]; then
    print -r -- "關閉由入口啟動的模型服務…"
    /bin/kill -TERM "$OWNED_OLLAMA_PID" 2>/dev/null || HAD_ERROR=1
    for _ in {1..20}; do
      /usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:11434/api/tags" >/dev/null 2>&1 || break
      /bin/sleep 0.25
    done
  fi

  /bin/rm -f "$OLLAMA_PID_FILE"
else
  print -r -- "共用模型服務保持待機，不占用模型記憶體。"
fi

if (( HAD_ERROR )); then
  print
  print -r -- "部分項目未能停止，請查看上方訊息。"
  /usr/bin/osascript -e 'display alert "Fable Local 部分停止" message "部分項目未能停止，請查看終端機中的說明。" as warning' >/dev/null 2>&1 || true
  /bin/sleep 4
  exit 1
fi

print
print -r -- "停止完成。"
/bin/sleep 3
