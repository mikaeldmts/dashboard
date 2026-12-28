import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, GitBranch, RotateCcw, Sparkles, X } from "lucide-react";
import { SPOKEN_LANGUAGES } from "../lib/constants.js";
import { logLeakQuestion } from "../lib/firebase.js";
import { useI18n } from "../lib/i18n.jsx";
import { setAgentTyping } from "../lib/mascot.js";
import { AgentLine } from "./AgentLine.jsx";
import { useTypewriter } from "./TerminalStream.jsx";

// ------------------------------------------------------------------ constants
const MYAGENT_LEAK_URL = "https://myagent-mikael.vercel.app/";

const QUICK_PROMPT_IDS_GITHUB = [1, 2, 3, 4, 5].map((n) => `leak.quickGithub.${n}`);
const QUICK_PROMPT_IDS_WORLD = [1, 2, 3, 4, 5].map((n) => `leak.quickWorld.${n}`);
const COMMAND_MESSAGES = new Set(["@muza", "@leak", "@mikael", "@encerrar"]);

// Polling leve da thread enquanto a Muza real está à frente: 5s → 8s → 10s → 15s,
// parando quando a aba está oculta (retoma ao voltar) e quando a Muza devolve.
const MUZA_POLL_DELAYS_MS = [5000, 8000, 10000, 15000];
const MUZA_SLOW_NOTICE_MS = 30 * 60 * 1000;

function threadStorageKey(mode) {
  return `leak_thread_id_${mode === "world" ? "world" : "github"}`;
}

function readStoredThreadId(mode) {
  try {
    return window.sessionStorage.getItem(threadStorageKey(mode)) || null;
  } catch {
    return null;
  }
}

function storeThreadId(mode, threadId) {
  try {
    if (threadId) window.sessionStorage.setItem(threadStorageKey(mode), threadId);
    else window.sessionStorage.removeItem(threadStorageKey(mode));
  } catch {
    // sessionStorage indisponível: segue só em memória.
  }
}

function normalizeAgent(value) {
  return value === "muza" ? "muza" : "leak";
}

// ------------------------------------------------------------------ agent line (Leak esmeralda / Muza âmbar)
export function AgentMascot({ agent = "leak", state = "idle", size = 34, syncTyping = false }) {
  const key = normalizeAgent(agent);
  const active = state !== "idle";
  return (
    <span
      className={`leak-mascot leak-mascot-${key}${active ? " is-active" : ""}`}
      data-agent={key}
      data-state={state}
    >
      <AgentLine agent={key} state={state} size={size} syncTyping={syncTyping} />
    </span>
  );
}

// ------------------------------------------------------------------ markdown renderer
function renderInlineSegments(text, keyPrefix) {
  const pattern = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (!part) return null;
    const key = `${keyPrefix}-${idx}`;
    const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (linkMatch) {
      return (
        <a key={key} href={linkMatch[2]} target="_blank" rel="noreferrer" className="overthinker-md-link">
          {linkMatch[1]}
        </a>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={key} className="overthinker-md-code">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

function FormattedMessage({ content }) {
  const lines = String(content || "").split("\n");
  const blocks = [];
  let currentList = [];

  const flushList = (idx) => {
    if (currentList.length > 0) {
      blocks.push(
        <ul key={`list-${idx}`} className="overthinker-md-list">
          {currentList.map((item, itemIdx) => (
            <li key={`li-${idx}-${itemIdx}`}>{renderInlineSegments(item, `li-${idx}-${itemIdx}`)}</li>
          ))}
        </ul>
      );
      currentList = [];
    }
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) { flushList(idx); return; }
    const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) { currentList.push(bulletMatch[1]); return; }
    flushList(idx);
    blocks.push(
      <p key={`p-${idx}`} className="overthinker-md-p">
        {renderInlineSegments(trimmed, `p-${idx}`)}
      </p>
    );
  });

  flushList(lines.length);
  return <div className="overthinker-md">{blocks}</div>;
}

// ------------------------------------------------------------------ command line (@muza / @leak / @mikael)
function CommandMessage({ msg }) {
  const agentKey = normalizeAgent(msg.agent);
  return (
    <div className={`leak-command-line leak-command-${agentKey}`}>
      <span className="leak-command-prompt">
        <b>{agentKey}</b>@nb:~$
      </span>
      <span className="leak-command-text">{msg.content}</span>
    </div>
  );
}

// ------------------------------------------------------------------ terminal message
function TerminalMessage({ msg, mode, onProgress, onTypingChange }) {
  const { t } = useI18n();
  const agentKey = normalizeAgent(msg.agent);
  const isAssistant = msg.role === "assistant";
  const isMuza = isAssistant && agentKey === "muza";
  const { text, done } = useTypewriter(msg.content, {
    // Muza só cuida de assuntos complexos e responde mais devagar, como no myagent.
    charsPerSecond: isMuza ? 135 : isAssistant ? 205 : 640,
    startDelayMs: isAssistant ? 120 : 0,
    minDurationMs: isAssistant ? 440 : 170,
    maxDurationMs: isMuza ? 6500 : isAssistant ? 4800 : 640
  });

  useEffect(() => {
    if (done) return;
    onProgress?.();
  }, [text, done, onProgress]);

  // O texto digitado alimenta a fala da linha (sílabas, micro-pausas).
  useEffect(() => {
    if (!isAssistant) return undefined;
    setAgentTyping(agentKey, done ? "" : text);
    return () => setAgentTyping(agentKey, "");
  }, [agentKey, isAssistant, text, done]);

  // Só avisa o cabeçalho quando começa e quando termina de digitar.
  useEffect(() => {
    if (!isAssistant) return undefined;
    onTypingChange?.(agentKey, !done);
    return () => onTypingChange?.(agentKey, false);
  }, [agentKey, isAssistant, done, onTypingChange]);

  return (
    <motion.div
      className={`overthinker-msg ${msg.role} ${agentKey}${isMuza ? " is-muza" : ""}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <span className="ot-msg-prompt ot-msg-prompt-agent" aria-hidden="true">
        {isAssistant && (
          <AgentMascot
            agent={agentKey}
            state={done ? "idle" : "speaking"}
            size={24}
            syncTyping={!done}
          />
        )}
        <b>{isAssistant ? agentKey : "visitor"}</b>
        {`@${mode === "github" ? "github" : "world"}:~$`}
      </span>

      <div className="ot-msg-body">
        {isAssistant && done ? (
          <FormattedMessage content={msg.content} />
        ) : (
          <p className="overthinker-md-p ot-type-line">
            {text}
            {!done && <span className="ot-type-caret" aria-hidden="true" />}
          </p>
        )}
        {done && <span className="ot-msg-idle-caret" aria-hidden="true" />}
      </div>

      {msg.usedGithubTool && (
        <span className="overthinker-tool-badge">
          <GitBranch size={11} aria-hidden="true" />
          {t("leak.toolGithubBadge")}
        </span>
      )}

      {msg.usedMyagentTool && (
        <span className="overthinker-tool-badge">
          <Check size={11} aria-hidden="true" />
          {msg.scheduled ? t("leak.toolScheduledBadge") : t("leak.toolMyagentBadge")}
        </span>
      )}

      {isMuza && (
        <span className="overthinker-tool-badge leak-badge-muza">
          <Sparkles size={11} aria-hidden="true" />
          Muza
        </span>
      )}

      {msg.command === "@muza" && (
        <span className="overthinker-tool-badge leak-badge-muza">
          <Sparkles size={11} aria-hidden="true" />
          {t("leak.muzaCalledBadge")}
        </span>
      )}

      {msg.needsMikael && (
        <span className="overthinker-tool-badge leak-badge-muza">
          <Sparkles size={11} aria-hidden="true" />
          {t("leak.mikaelCalledBadge")}
        </span>
      )}
    </motion.div>
  );
}

function toApiHistory(list) {
  return list
    .filter((m) => !m.welcome && m.id !== "leak-welcome")
    .map((m) => {
      if (m.kind === "command") {
        return { role: "assistant", content: m.content, agent: normalizeAgent(m.agent) };
      }
      if (m.role === "assistant") {
        return { role: "assistant", content: m.content, agent: normalizeAgent(m.agent) };
      }
      return { role: "user", content: m.content };
    });
}

// ------------------------------------------------------------------ shared chat body
function LeakChatBody({
  mode = "github", // "github" | "world"
  variant = "widget", // "widget" | "page"
  initialMessage,
  quickPrompts,
  dashboardContext,
  inputPlaceholder,
  statusSubtitle = "",
  heroTitle = "",
  heroSubtitle = "",
  showCloseButton = false,
  onClose
}) {
  const { t, lang } = useI18n();
  const isPage = variant === "page";
  const resolvedPlaceholder = inputPlaceholder ?? t("leak.inputDefault");
  const [messages, setMessages] = useState([initialMessage]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [busyPhase, setBusyPhase] = useState("thinking");
  const [typingAgent, setTypingAgent] = useState(null);
  const [errorText, setErrorText] = useState("");
  const [activeAgent, setActiveAgent] = useState("leak");
  const [needsMikael, setNeedsMikael] = useState(false);
  const [threadId, setThreadId] = useState(() => readStoredThreadId(mode));
  const [waitingForMuza, setWaitingForMuza] = useState(false);
  const [resumePending, setResumePending] = useState(false);
  const [muzaSlowNotice, setMuzaSlowNotice] = useState(false);

  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const listRef = useRef(null);
  const messagesRef = useRef(messages);
  const seenServerIdsRef = useRef(new Set());
  const muzaSinceRef = useRef(null);
  const resumedRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const hasUserMessages = messages.some((m) => m.role === "user");
  const currentAgent = normalizeAgent(activeAgent);

  // Mantém o cursor final visível enquanto o terminal "digita" a resposta,
  // sem sequestrar a rolagem de quem está lendo mais acima.
  const handleTypingProgress = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, []);

  const handleTypingChange = useCallback((agentKey, active) => {
    setTypingAgent((prev) => {
      if (active) return agentKey;
      return prev === agentKey ? null : prev;
    });
  }, []);

  // Processar vira executar quando a espera fica longa (mais de 6,5 s),
  // como no myagent: a linha abre em trilhas e recebe pacotes de luz.
  useEffect(() => {
    if (!isThinking) {
      setBusyPhase("thinking");
      return undefined;
    }
    setBusyPhase("thinking");
    const timer = window.setTimeout(() => setBusyPhase("executing"), 6500);
    return () => window.clearTimeout(timer);
  }, [isThinking]);

  useEffect(() => {
    // Não rola no estado inicial: o herói do Leak (mascote + título) precisa
    // aparecer inteiro. Só rola quando já existe conversa ou processamento.
    if (!hasUserMessages && !isThinking) return;
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, isThinking, hasUserMessages]);

  async function sendQuestion(questionText, options = {}) {
    const resume = Boolean(options?.resume);
    const trimmed = String(questionText || "").trim();
    if (isThinking) return;
    if (!resume && !trimmed) return;

    let nextMessages = messagesRef.current;
    if (!resume) {
      const userMsg = { id: `user-${Date.now()}`, role: "user", content: trimmed };
      nextMessages = [...messagesRef.current, userMsg];
      messagesRef.current = nextMessages;
      setMessages(nextMessages);
      setInput("");
      // Fire-and-forget: registra a pergunta para as métricas do painel admin.
      logLeakQuestion({ mode, question: trimmed });
    }
    setErrorText("");
    setIsThinking(true);

    try {
      const response = await fetch("/api/leak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: toApiHistory(nextMessages),
          dashboardContext,
          language: lang,
          thread_id: threadId || undefined,
          resume_from_muza: resume || undefined
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || `Erro ${response.status}`);

      if (payload.threadId) {
        setThreadId(payload.threadId);
        storeThreadId(mode, payload.threadId);
      }

      const baseTs = Date.now();
      const agentKey = normalizeAgent(payload.agent);
      const additions = [];

      if (payload.reply || payload.command) {
        additions.push({
          id: `assistant-${baseTs}`,
          role: "assistant",
          agent: agentKey,
          content: payload.reply || t("leak.noReply"),
          usedGithubTool: Boolean(payload.usedGithubTool),
          usedMyagentTool: Boolean(payload.usedMyagentTool),
          scheduled: Boolean(payload.scheduled),
          command: payload.command === "@muza" ? "@muza" : undefined,
          needsMikael: Boolean(payload.muzaCommand === "@mikael")
        });

        if (payload.command && payload.command !== "@encerrar") {
          additions.push({
            id: `cmd-${baseTs}`,
            kind: "command",
            role: "assistant",
            agent: agentKey,
            content: payload.command
          });
        }
      }

      if (additions.length) {
        const next = [...messagesRef.current, ...additions];
        messagesRef.current = next;
        setMessages(next);
      }

      const nextAgent = normalizeAgent(payload.activeAgent);
      const stillWaiting =
        Boolean(payload.waitingForMuza) || (!payload.closed && nextAgent === "muza");
      setActiveAgent(nextAgent);
      setNeedsMikael(Boolean(payload.needsMikael));
      setWaitingForMuza(stillWaiting);

      if (payload.command === "@muza") {
        // Muza real chamada: marca o início da espera e liga o polling da thread.
        muzaSinceRef.current = Date.now();
        resumedRef.current = false;
      }
      if (payload.closed) setActiveAgent("leak");
    } catch (err) {
      setErrorText(err?.message || t("leak.connectError"));
    } finally {
      setIsThinking(false);
    }
  }

  // Polling leve da thread enquanto a Muza real está à frente. A resposta dela
  // chega pela API autenticada e aparece aqui sem recarregar a página.
  useEffect(() => {
    if (!waitingForMuza || !threadId) return undefined;

    let cancelled = false;
    let timer = null;
    let attempt = 0;

    const schedule = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) return;
      const delay = MUZA_POLL_DELAYS_MS[Math.min(attempt, MUZA_POLL_DELAYS_MS.length - 1)];
      attempt += 1;
      timer = window.setTimeout(poll, delay);
    };

    const poll = async () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const response = await fetch(
          `/api/leak?action=thread&thread_id=${encodeURIComponent(threadId)}`,
          { headers: { Accept: "application/json" }, cache: "no-store" }
        );
        if (!response.ok) throw new Error(`Erro ${response.status}`);
        const data = await response.json().catch(() => ({}));
        if (cancelled) return;

        const serverMessages = Array.isArray(data?.messages) ? data.messages : [];
        const additions = [];
        let returnedToLeak = false;
        let calledMikael = false;

        for (const item of serverMessages) {
          if (!item?.id || seenServerIdsRef.current.has(item.id)) continue;
          seenServerIdsRef.current.add(item.id);
          if (item.role !== "muza" && item.role !== "mikael") continue;
          const content = String(item.content || "").trim();
          if (!content) continue;
          if (COMMAND_MESSAGES.has(content)) {
            if (content === "@leak") returnedToLeak = true;
            if (content === "@mikael") calledMikael = true;
            additions.push({
              id: `srv-${item.id}`,
              kind: "command",
              role: "assistant",
              agent: "muza",
              content
            });
          } else {
            additions.push({
              id: `srv-${item.id}`,
              role: "assistant",
              agent: "muza",
              content,
              needsMikael: item.role === "mikael"
            });
          }
        }

        if (additions.length) {
          const next = [...messagesRef.current, ...additions];
          messagesRef.current = next;
          setMessages(next);
        }

        const threadState = data?.thread || {};
        if (threadState.needs_mikael || calledMikael) setNeedsMikael(true);

        const backToLeak =
          returnedToLeak ||
          threadState.status === "open" ||
          threadState.status === "closed" ||
          threadState.active_agent === "leak";

        if (backToLeak) {
          setWaitingForMuza(false);
          setActiveAgent("leak");
          if (!resumedRef.current) {
            resumedRef.current = true;
            // Leak retoma o contexto com o que a Muza respondeu.
            setResumePending(true);
          }
          return;
        }
        schedule();
      } catch {
        schedule();
      }
    };

    const onVisibility = () => {
      if (typeof document === "undefined" || document.hidden) return;
      if (timer) {
        window.clearTimeout(timer);
        timer = null;
      }
      poll();
    };

    document.addEventListener("visibilitychange", onVisibility);
    schedule();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingForMuza, threadId, mode, lang]);

  // Quando a Muza devolve a thread com @leak, o Leak retoma assim que a
  // requisição atual terminar (sem atropelar uma resposta em andamento).
  useEffect(() => {
    if (!resumePending || isThinking || waitingForMuza) return;
    setResumePending(false);
    sendQuestion("", { resume: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumePending, isThinking, waitingForMuza]);

  // Passados 30 min de espera, avisa que o recado ficou registrado (a thread
  // continua pendente para a Muza; nada some).
  useEffect(() => {
    if (!waitingForMuza) {
      setMuzaSlowNotice(false);
      return undefined;
    }
    if (!muzaSinceRef.current) muzaSinceRef.current = Date.now();
    const tick = () => {
      setMuzaSlowNotice(Date.now() - (muzaSinceRef.current || Date.now()) > MUZA_SLOW_NOTICE_MS);
    };
    tick();
    const intervalId = window.setInterval(tick, 30_000);
    return () => window.clearInterval(intervalId);
  }, [waitingForMuza]);

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(input);
    }
  }

  function handleReset() {
    if (isThinking) return;
    messagesRef.current = [initialMessage];
    setMessages([initialMessage]);
    setErrorText("");
    setActiveAgent("leak");
    setNeedsMikael(false);
    setWaitingForMuza(false);
    setResumePending(false);
    setThreadId(null);
    storeThreadId(mode, null);
    seenServerIdsRef.current = new Set();
    muzaSinceRef.current = null;
    resumedRef.current = false;
    const isCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    if (!isCoarsePointer) inputRef.current?.focus({ preventScroll: true });
  }

  const agentLabel = currentAgent === "muza" ? "Muza" : "Leak";
  const headerState = isThinking
    ? busyPhase
    : waitingForMuza
      ? "waiting"
      : typingAgent === currentAgent
        ? "speaking"
        : "idle";
  const headerSubtitle =
    currentAgent === "muza"
      ? t("leak.agent.muzaSub")
      : needsMikael
        ? t("leak.agent.muzaSub")
        : statusSubtitle || t("leak.agent.leakSub");

  return (
    <div className={`ot-body ot-terminal leak-agent-${currentAgent}`} data-agent={currentAgent}>
      <div className="ot-term-bar" aria-hidden="true">
        <span className="ot-term-lights">
          <i />
          <i />
          <i />
        </span>
        <span className="ot-term-path">
          {`${mode === "github" ? "github" : "world"}-intel:~$`} {currentAgent} --live
        </span>
        <span className="ot-term-tty">TTY·01</span>
      </div>

      <header className="overthinker-header">
        <div className="overthinker-brand">
          <div className={`overthinker-header-orb leak-header-mascot leak-header-mascot-${currentAgent}`}>
            <AgentMascot
              agent={currentAgent}
              state={headerState}
              size={32}
              syncTyping={headerState === "speaking"}
            />
          </div>
          <div className="overthinker-title-wrap">
            <div className="overthinker-title-row">
              <h3>{agentLabel}</h3>
              <span className={`overthinker-chip${currentAgent === "muza" ? " is-muza" : ""}`}>
                <Sparkles size={10} aria-hidden="true" />
                {mode === "github" ? "AI · GitHub Live" : "AI · World Intel"}
              </span>
            </div>
            <p>{headerSubtitle}</p>
          </div>
        </div>
        <div className="overthinker-header-actions">
          {hasUserMessages && (
            <button type="button" className="overthinker-icon-btn" onClick={handleReset} title={t("leak.reset")} aria-label={t("leak.reset")}>
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
          {showCloseButton && onClose && (
            <button type="button" className="overthinker-icon-btn" onClick={onClose} title={t("leak.close")} aria-label={t("leak.close")}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <div className="ot-ecosystem-note">
        <Sparkles size={10} aria-hidden="true" />
        <span>
          {t("leak.ecosystemNote1")}{" "}
          <a href={MYAGENT_LEAK_URL} target="_blank" rel="noreferrer">
            {t("leak.ecosystemLink")}
          </a>
          {t("leak.ecosystemNote2")}
        </span>
      </div>

      <div className={`overthinker-messages${isPage ? " is-page" : ""}`} ref={listRef} aria-live="polite">
        {isPage && !hasUserMessages && !isThinking ? (
          <div className="overthinker-hero">
            <div className="overthinker-hero-orb leak-hero-mascot">
              <AgentMascot agent="leak" state="idle" size={64} />
            </div>
            <span className="ot-hero-path" aria-hidden="true">
              {`leak@${mode === "github" ? "github" : "world"}:~$`} session --start
            </span>
            {heroTitle && <h2>{heroTitle}</h2>}
            {heroSubtitle && <p className="overthinker-hero-sub">{heroSubtitle}</p>}
            <div className="overthinker-suggestions">
              {quickPrompts.map((prompt, index) => (
                <button key={prompt} type="button" className="overthinker-suggestion-chip" onClick={() => sendQuestion(prompt)}>
                  <span className="ot-chip-key">{String(index + 1).padStart(2, "0")}</span>
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg) =>
              msg.kind === "command" ? (
                <CommandMessage key={msg.id} msg={msg} />
              ) : (
                <TerminalMessage
                  key={msg.id}
                  msg={msg}
                  mode={mode}
                  onProgress={handleTypingProgress}
                  onTypingChange={handleTypingChange}
                />
              )
            )}

            {!hasUserMessages && !isThinking && (
              <div className="overthinker-suggestions">
                {quickPrompts.map((prompt, index) => (
                  <button key={prompt} type="button" className="overthinker-suggestion-chip" onClick={() => sendQuestion(prompt)}>
                    <span className="ot-chip-key">{String(index + 1).padStart(2, "0")}</span>
                    {prompt}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {waitingForMuza && !isThinking && (
          <motion.div
            className={`overthinker-thinking leak-thinking-muza leak-awaiting-muza${muzaSlowNotice ? " is-long" : ""}`}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            role="status"
          >
            <span className="ot-msg-prompt" aria-hidden="true">
              <b>muza</b>
              {`@${mode === "github" ? "github" : "world"}:~$`}
            </span>
            <span className="overthinker-thinking-line">
              <AgentMascot agent="muza" state="waiting" size={44} />
              <span className="overthinker-thinking-dots" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span>{needsMikael ? t("leak.mikaelCalledWaiting") : t("leak.awaitingMuza")}</span>
              <span className="ot-type-caret" aria-hidden="true" />
            </span>
            {muzaSlowNotice && <span className="leak-slow-notice">{t("leak.muzaSlowNotice")}</span>}
          </motion.div>
        )}

        {isThinking && (
          <motion.div className={`overthinker-thinking leak-thinking-${currentAgent}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
            <span className="ot-msg-prompt" aria-hidden="true">
              <b>{currentAgent}</b>
              {`@${mode === "github" ? "github" : "world"}:~$`}
            </span>
            <span className="overthinker-thinking-line">
              <AgentMascot agent={currentAgent} state={busyPhase} size={44} />
              <span className="overthinker-thinking-dots" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span>
                {currentAgent === "muza"
                  ? t("leak.thinkingMuza")
                  : mode === "github"
                    ? t("leak.thinkingGithub")
                    : t("leak.thinkingWorld")}
              </span>
              <span className="ot-type-caret" aria-hidden="true" />
            </span>
          </motion.div>
        )}

        {errorText && <div className="overthinker-error" role="alert">{errorText}</div>}
        <div ref={messagesEndRef} />
      </div>

      <form className="overthinker-input-bar" onSubmit={(e) => { e.preventDefault(); sendQuestion(input); }}>
        <span className="ot-input-prompt" aria-hidden="true">
          <b>visitor</b>
          {`@${mode === "github" ? "github" : "world"}:~$`}
        </span>
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          maxLength={800}
          disabled={isThinking}
          aria-label={t("leak.inputAria")}
        />
        <button type="submit" className="overthinker-send-btn" disabled={isThinking || !input.trim()} aria-label={t("leak.sendAria")}>
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ GitHub inline panel (embedded in GitHub Dashboard)
export function LeakPanel({ profile, skills, languages, totalLanguagesCount, syncedAt, statusText }) {
  const { t, lang } = useI18n();
  const initialMessage = useMemo(
    () => ({
      id: "leak-welcome",
      welcome: true,
      role: "assistant",
      agent: "leak",
      content: t("leak.welcomeGithub"),
      usedGithubTool: false,
      usedMyagentTool: false
    }),
    [t]
  );
  const quickPrompts = useMemo(() => QUICK_PROMPT_IDS_GITHUB.map((key) => t(key)), [t]);
  const dashboardContext = useMemo(
    () => ({
      activeView: "github",
      worldAnalysisSnapshot: null,
      statusText: statusText || "Online",
      syncedAt: syncedAt || null,
      profile: profile
        ? {
            login: profile.login,
            name: profile.name,
            bio: profile.bio,
            public_repos: profile.public_repos,
            updated_at: profile.updated_at,
            html_url: profile.html_url
          }
        : null,
      topSkillsDisplayed: Array.isArray(skills)
        ? skills.map((s) => ({ name: s.name, percentage: s.percentage, stars: s.stars, type: s.type }))
        : [],
      languageDonutBreakdown: {
        totalLanguagesCount: totalLanguagesCount ?? 0,
        slices: Array.isArray(languages) ? languages.map((l) => ({ name: l.name, percent: l.percent })) : []
      },
      spokenLanguages: SPOKEN_LANGUAGES
    }),
    [profile, skills, languages, totalLanguagesCount, syncedAt, statusText]
  );

  return (
    <div className="github-ot-panel is-page">
      <LeakChatBody
        key={lang}
        mode="github"
        variant="page"
        initialMessage={initialMessage}
        quickPrompts={quickPrompts}
        dashboardContext={dashboardContext}
        inputPlaceholder={t("leak.github.placeholder")}
        statusSubtitle={t("leak.github.statusSubtitle")}
        heroTitle={t("leak.github.heroTitle")}
        heroSubtitle={t("leak.github.heroSubtitle")}
      />
    </div>
  );
}

// ------------------------------------------------------------------ World floating widget (bottom-left)
function listChatFocusable(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.getAttribute("aria-hidden") !== "true");
}

export function LeakChat({ activeView = "world", worldSnapshot = null, statusText = "Online" }) {
  const { t, lang } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const wasOpenRef = useRef(false);
  const initialMessage = useMemo(
    () => ({
      id: "leak-welcome",
      welcome: true,
      role: "assistant",
      agent: "leak",
      content: t("leak.welcomeWorld"),
      usedGithubTool: false,
      usedMyagentTool: false
    }),
    [t]
  );
  const quickPrompts = useMemo(() => QUICK_PROMPT_IDS_WORLD.map((key) => t(key)), [t]);

  const dashboardContext = useMemo(
    () => ({
      activeView: "world",
      worldAnalysisSnapshot: worldSnapshot,
      statusText,
      profile: null,
      topSkillsDisplayed: [],
      languageDonutBreakdown: { totalLanguagesCount: 0, slices: [] },
      spokenLanguages: SPOKEN_LANGUAGES
    }),
    [worldSnapshot, statusText]
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen]);

  // Foco inicial no chat ao abrir, Tab preso dentro do painel e foco de volta ao botão ao fechar.
  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const trigger = triggerRef.current;
        if (trigger && typeof trigger.focus === "function") trigger.focus({ preventScroll: true });
      }
      return undefined;
    }

    wasOpenRef.current = true;
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const target = panel.querySelector("textarea, input") || listChatFocusable(panel)[0] || panel;
      if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    }, 40);

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = listChatFocusable(panel);
      if (!focusables.length) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === first || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  // only render floating widget in world view
  if (activeView !== "world") return null;

  return (
    <div id="overthinker-container" className={isOpen ? "is-open" : ""} ref={containerRef}>
      <motion.button
        id="overthinker-toggle"
        ref={triggerRef}
        type="button"
        className={`overthinker-trigger${isOpen ? " active" : ""}`}
        aria-label={isOpen ? t("leak.triggerClose") : t("leak.triggerOpen")}
        aria-expanded={isOpen}
        aria-controls="overthinker-panel"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={{ scale: 1.08, y: -3 }}
        whileTap={{ scale: 0.94 }}
      >
        <span className="overthinker-aura" aria-hidden="true" />
        <span className="overthinker-conic-ring" aria-hidden="true" />
        <span className="overthinker-trigger-surface leak-trigger-mascot">
          <AgentMascot agent="leak" state="idle" size={42} />
        </span>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.section
            id="overthinker-panel"
            ref={panelRef}
            tabIndex={-1}
            className="overthinker-panel"
            role="dialog"
            aria-label={t("leak.panelAria")}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <LeakChatBody
              key={lang}
              mode="world"
              initialMessage={initialMessage}
              quickPrompts={quickPrompts}
              dashboardContext={dashboardContext}
              inputPlaceholder={t("leak.world.placeholder")}
              statusSubtitle={t("leak.world.statusSubtitle")}
              showCloseButton
              onClose={() => setIsOpen(false)}
            />
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

export default LeakChat;
