"use client";

import {
  CSSProperties,
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const MODEL_NAME = "fable-fusion-27b:Q4_K_M";

type Role = "user" | "assistant";

type ChatMessage = {
  id: string;
  role: Role;
  content: string;
  thinking?: string;
  pending?: boolean;
  error?: boolean;
  speed?: number;
};

type ModelStatus = {
  online: boolean;
  installed: boolean;
  running: boolean;
  model?: {
    name: string;
    size: number;
    sizeVram?: number;
    parameters?: string;
    quantization?: string;
    expiresAt?: string;
  };
  error?: string;
};

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "晚安，我是 Fable Local。這個對話只在你的 Mac 與本機模型之間流動。今天想一起推敲什麼？",
};

const QUICK_PROMPTS = [
  {
    eyebrow: "分析",
    title: "拆解一個複雜問題",
    prompt: "請幫我把這個複雜問題拆成可執行步驟：",
  },
  {
    eyebrow: "程式",
    title: "檢查程式設計思路",
    prompt: "請扮演資深工程師，檢查以下程式設計思路並指出風險：",
  },
  {
    eyebrow: "寫作",
    title: "發展一個故事概念",
    prompt: "請把這個概念發展成有張力的故事大綱：",
  },
  {
    eyebrow: "整理",
    title: "提煉內容與行動項",
    prompt: "請將以下內容整理成重點、風險與下一步行動：",
  },
] as const;

function createId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatBytes(value?: number) {
  if (!value) return "18 GB";
  return `${(value / 1_000_000_000).toFixed(value > 10_000_000_000 ? 1 : 2)} GB`;
}

function statusLabel(status: ModelStatus | null, loading: boolean) {
  if (loading) return "正在喚醒";
  if (!status?.online) return "服務離線";
  if (!status.installed) return "模型未安裝";
  return status.running ? "模型就緒" : "待機中";
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [sending, setSending] = useState(false);
  const [controlling, setControlling] = useState(false);
  const [thinking, setThinking] = useState(true);
  const [temperature, setTemperature] = useState(0.7);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [preferencesReady, setPreferencesReady] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const userMessageCount = useMemo(
    () => messages.filter((message) => message.role === "user").length,
    [messages],
  );

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/ollama/status", { cache: "no-store" });
      const nextStatus = (await response.json()) as ModelStatus;
      setStatus(nextStatus);
    } catch {
      setStatus({
        online: false,
        installed: false,
        running: false,
        error: "無法連線到本機入口服務",
      });
    }
  }, []);

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refreshStatus(), 0);
    const timer = window.setInterval(refreshStatus, 15_000);
    return () => {
      window.clearTimeout(initialRefresh);
      window.clearInterval(timer);
    };
  }, [refreshStatus]);

  useEffect(() => {
    const restoreTimer = window.setTimeout(() => {
      try {
        const savedMessages = window.localStorage.getItem("fable-local-messages");
        const savedSettings = window.localStorage.getItem("fable-local-settings");
        if (savedMessages) {
          const parsed = JSON.parse(savedMessages) as ChatMessage[];
          if (Array.isArray(parsed) && parsed.length) setMessages(parsed);
        }
        if (savedSettings) {
          const parsed = JSON.parse(savedSettings) as {
            thinking?: boolean;
            temperature?: number;
            systemPrompt?: string;
          };
          if (typeof parsed.thinking === "boolean") setThinking(parsed.thinking);
          if (typeof parsed.temperature === "number")
            setTemperature(parsed.temperature);
          if (typeof parsed.systemPrompt === "string")
            setSystemPrompt(parsed.systemPrompt);
        }
      } catch {
        // Ignore malformed local preferences and keep safe defaults.
      } finally {
        setPreferencesReady(true);
      }
    }, 0);

    return () => window.clearTimeout(restoreTimer);
  }, []);

  useEffect(() => {
    if (!preferencesReady) return;
    if (messages.some((message) => message.pending)) return;
    window.localStorage.setItem(
      "fable-local-messages",
      JSON.stringify(messages.slice(-40)),
    );
  }, [messages, preferencesReady]);

  useEffect(() => {
    if (!preferencesReady) return;
    window.localStorage.setItem(
      "fable-local-settings",
      JSON.stringify({ thinking, temperature, systemPrompt }),
    );
  }, [thinking, temperature, systemPrompt, preferencesReady]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [input]);

  const patchMessage = useCallback(
    (id: string, patch: Partial<ChatMessage>) => {
      setMessages((current) =>
        current.map((message) =>
          message.id === id ? { ...message, ...patch } : message,
        ),
      );
    },
    [],
  );

  async function controlModel(action: "load" | "unload") {
    setControlling(true);
    setNotice(action === "load" ? "正在載入模型…" : "正在釋放記憶體…");
    try {
      const response = await fetch("/api/ollama/control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "操作失敗");
      setNotice(action === "load" ? "模型已準備完成" : "模型已卸載");
      await refreshStatus();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "操作失敗");
    } finally {
      setControlling(false);
      window.setTimeout(() => setNotice(""), 2800);
    }
  }

  function newConversation() {
    abortRef.current?.abort();
    setMessages([WELCOME_MESSAGE]);
    setInput("");
    window.localStorage.removeItem("fable-local-messages");
    setNotice("已開啟新對話");
    window.setTimeout(() => setNotice(""), 1800);
    textareaRef.current?.focus();
  }

  function stopGeneration() {
    abortRef.current?.abort();
    abortRef.current = null;
    setSending(false);
    setMessages((current) =>
      current.map((message) =>
        message.pending ? { ...message, pending: false } : message,
      ),
    );
  }

  async function submitMessage(event?: FormEvent) {
    event?.preventDefault();
    const prompt = input.trim();
    if (!prompt || sending) return;

    const userMessage: ChatMessage = {
      id: createId(),
      role: "user",
      content: prompt,
    };
    const assistantId = createId();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      thinking: "",
      pending: true,
    };
    const conversation = [...messages, userMessage].filter(
      (message) => message.id !== "welcome",
    );

    setMessages((current) => [...current, userMessage, assistantMessage]);
    setInput("");
    setSending(true);
    setNotice("");

    const controller = new AbortController();
    abortRef.current = controller;
    let content = "";
    let thought = "";

    try {
      const response = await fetch("/api/ollama/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.map(({ role, content: text }) => ({
            role,
            content: text,
          })),
          think: thinking,
          temperature,
          systemPrompt,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(payload.error || "模型沒有回應");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const applyChunk = (line: string) => {
        if (!line.trim()) return;
        const chunk = JSON.parse(line) as {
          error?: string;
          done?: boolean;
          message?: { content?: string; thinking?: string };
          eval_count?: number;
          eval_duration?: number;
        };
        if (chunk.error) throw new Error(chunk.error);
        content += chunk.message?.content ?? "";
        thought += chunk.message?.thinking ?? "";
        patchMessage(assistantId, {
          content,
          thinking: thought,
          pending: !chunk.done,
          speed:
            chunk.done && chunk.eval_count && chunk.eval_duration
              ? chunk.eval_count / (chunk.eval_duration / 1_000_000_000)
              : undefined,
        });
      };

      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          applyChunk(line);
        }

        if (done) {
          applyChunk(buffer);
          break;
        }
      }

      patchMessage(assistantId, {
        content: content || "模型已完成處理，但沒有產生文字。",
        thinking: thought,
        pending: false,
      });
      await refreshStatus();
    } catch (error) {
      if (controller.signal.aborted) {
        patchMessage(assistantId, {
          content: content || "已停止生成。",
          thinking: thought,
          pending: false,
        });
      } else {
        patchMessage(assistantId, {
          content: error instanceof Error ? error.message : "模型連線失敗",
          thinking: thought,
          pending: false,
          error: true,
        });
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitMessage();
    }
  }

  const currentStatusLabel = statusLabel(status, controlling);
  const statusTone = !status?.online
    ? "offline"
    : status.running
      ? "running"
      : "idle";

  return (
    <main className="portal-shell">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark" aria-hidden="true">
            F
          </div>
          <div>
            <div className="brand-name">Fable Local</div>
            <div className="brand-subtitle">PRIVATE INTELLIGENCE CONSOLE</div>
          </div>
        </div>

        <div className={`status-pill ${statusTone}`} aria-live="polite">
          <span className="status-dot" />
          {currentStatusLabel}
        </div>

        <div className="topbar-actions">
          <button className="quiet-button" type="button" onClick={newConversation}>
            <span aria-hidden="true">＋</span>
            新的對話
          </button>
          <button
            className="settings-button"
            type="button"
            aria-label="開啟設定"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <span aria-hidden="true">調</span>
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="model-rail" aria-label="模型資訊">
          <div className="rail-kicker">LOCAL MODEL</div>
          <h1>Fable Fusion</h1>
          <p className="model-version">Qwen3.6 · 27B</p>

          <div className="model-orbit" aria-hidden="true">
            <div className="orbit-ring orbit-ring-one" />
            <div className="orbit-ring orbit-ring-two" />
            <div className="orbit-core">27B</div>
          </div>

          <div className="metric-grid">
            <div className="metric-card">
              <span>量化</span>
              <strong>{status?.model?.quantization || "Q4_K_M"}</strong>
            </div>
            <div className="metric-card">
              <span>Context</span>
              <strong>16K</strong>
            </div>
            <div className="metric-card">
              <span>權重</span>
              <strong>{formatBytes(status?.model?.size)}</strong>
            </div>
            <div className="metric-card">
              <span>運算</span>
              <strong>{status?.running ? "Metal" : "待機"}</strong>
            </div>
          </div>

          <button
            className={`model-control ${status?.running ? "loaded" : ""}`}
            type="button"
            disabled={controlling || !status?.online || !status?.installed}
            onClick={() => void controlModel(status?.running ? "unload" : "load")}
          >
            <span className="control-icon" aria-hidden="true">
              {status?.running ? "Ⅱ" : "▶"}
            </span>
            <span>
              <small>{status?.running ? "釋放統一記憶體" : "載入至 GPU"}</small>
              {controlling
                ? "處理中…"
                : status?.running
                  ? "卸載模型"
                  : "喚醒模型"}
            </span>
          </button>

          <div className="privacy-note">
            <span className="privacy-icon" aria-hidden="true">
              ◉
            </span>
            <div>
              <strong>本機封閉迴路</strong>
              <p>對話不會離開這台 Mac。</p>
            </div>
          </div>
        </aside>

        <section className="chat-stage" aria-label="Fable 對話">
          <div className="chat-heading">
            <div>
              <span className="chat-overline">CURRENT SESSION</span>
              <h2>與 Fable 對話</h2>
            </div>
            <span className="session-count">
              {userMessageCount ? `${userMessageCount} 則提問` : "新對話"}
            </span>
          </div>

          <div className="messages" role="log" aria-live="polite">
            {messages.map((message) => (
              <article
                className={`message ${message.role} ${message.error ? "error" : ""}`}
                key={message.id}
              >
                <div className="message-avatar" aria-hidden="true">
                  {message.role === "assistant" ? "F" : "你"}
                </div>
                <div className="message-body">
                  <div className="message-meta">
                    <strong>{message.role === "assistant" ? "Fable" : "你"}</strong>
                    {message.speed ? (
                      <span>{message.speed.toFixed(1)} tok/s</span>
                    ) : null}
                  </div>
                  {message.thinking ? (
                    <details className="thinking-block">
                      <summary>查看思考過程</summary>
                      <div>{message.thinking}</div>
                    </details>
                  ) : null}
                  <div className="message-content">
                    {message.content}
                    {message.pending ? <span className="typing-caret" /> : null}
                  </div>
                </div>
              </article>
            ))}

            {userMessageCount === 0 ? (
              <div className="quick-prompts" aria-label="快速開始">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    type="button"
                    key={item.title}
                    onClick={() => {
                      setInput(item.prompt);
                      textareaRef.current?.focus();
                    }}
                  >
                    <span>{item.eyebrow}</span>
                    <strong>{item.title}</strong>
                    <i aria-hidden="true">↗</i>
                  </button>
                ))}
              </div>
            ) : null}
            <div ref={messagesEndRef} />
          </div>

          <form className="composer" onSubmit={submitMessage}>
            <textarea
              ref={textareaRef}
              value={input}
              rows={1}
              aria-label="輸入訊息"
              placeholder="輸入訊息，Enter 傳送，Shift + Enter 換行…"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
            />
            <div className="composer-footer">
              <div className="composer-badges">
                <button
                  type="button"
                  className={thinking ? "active" : ""}
                  aria-pressed={thinking}
                  onClick={() => setThinking((value) => !value)}
                >
                  <span aria-hidden="true">◇</span>
                  {thinking ? "深度思考" : "快速回答"}
                </button>
                <span>本機 · 私密</span>
              </div>
              {sending ? (
                <button
                  className="send-button stop"
                  type="button"
                  aria-label="停止生成"
                  onClick={stopGeneration}
                >
                  <span aria-hidden="true">■</span>
                </button>
              ) : (
                <button
                  className="send-button"
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="傳送訊息"
                >
                  <span aria-hidden="true">↑</span>
                </button>
              )}
            </div>
          </form>
          <p className="model-disclaimer">
            本機模型仍可能產生錯誤資訊；重要決策請交叉驗證。
          </p>
        </section>

        <aside
          className={`settings-rail ${settingsOpen ? "open" : ""}`}
          aria-label="生成設定"
        >
          <div className="settings-header">
            <div>
              <span>GENERATION</span>
              <h2>生成設定</h2>
            </div>
            <button
              type="button"
              aria-label="關閉設定"
              onClick={() => setSettingsOpen(false)}
            >
              ×
            </button>
          </div>

          <label
            className="toggle-row"
            htmlFor="thinking-toggle"
            aria-label="思考模式"
          >
            <span>
              <strong>思考模式</strong>
              <small>更深入，但需要較長時間</small>
            </span>
            <input
              id="thinking-toggle"
              type="checkbox"
              checked={thinking}
              onChange={(event) => setThinking(event.target.checked)}
            />
            <i aria-hidden="true" />
          </label>

          <div className="setting-group">
            <div className="setting-label">
              <label htmlFor="temperature">創意程度</label>
              <output htmlFor="temperature">{temperature.toFixed(1)}</output>
            </div>
            <input
              id="temperature"
              type="range"
              min="0"
              max="1.5"
              step="0.1"
              value={temperature}
              style={{ "--range-value": `${(temperature / 1.5) * 100}%` } as CSSProperties}
              onChange={(event) => setTemperature(Number(event.target.value))}
            />
            <div className="range-labels">
              <span>精準</span>
              <span>發散</span>
            </div>
          </div>

          <div className="setting-group system-group">
            <label htmlFor="system-prompt">系統提示</label>
            <textarea
              id="system-prompt"
              value={systemPrompt}
              rows={5}
              placeholder="例如：請以繁體中文、條理清楚地回答…"
              onChange={(event) => setSystemPrompt(event.target.value)}
            />
            <small>{systemPrompt.length}/1200</small>
          </div>

          <div className="runtime-card">
            <div className="runtime-heading">
              <span className={`runtime-light ${statusTone}`} />
              <strong>Runtime</strong>
              <em>{status?.running ? "ACTIVE" : "STANDBY"}</em>
            </div>
            <dl>
              <div>
                <dt>模型</dt>
                <dd>{MODEL_NAME}</dd>
              </div>
              <div>
                <dt>加速</dt>
                <dd>{status?.running ? "Metal · 100% GPU" : "尚未載入"}</dd>
              </div>
              <div>
                <dt>API</dt>
                <dd>{status?.online ? "127.0.0.1 · 已連線" : "離線"}</dd>
              </div>
            </dl>
          </div>

          <button className="clear-button" type="button" onClick={newConversation}>
            清除本機對話紀錄
          </button>
        </aside>
      </div>

      {settingsOpen ? (
        <button
          className="settings-backdrop"
          aria-label="關閉設定"
          onClick={() => setSettingsOpen(false)}
        />
      ) : null}

      {notice ? <div className="toast">{notice}</div> : null}
    </main>
  );
}
