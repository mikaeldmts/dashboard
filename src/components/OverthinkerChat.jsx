import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, Check, GitBranch, Globe2, RotateCcw, Sparkles, X } from "lucide-react";
import { SPOKEN_LANGUAGES } from "../lib/constants.js";
import { logOverthinkerQuestion } from "../lib/firebase.js";
import { useI18n } from "../lib/i18n.jsx";
import { useTypewriter } from "./TerminalStream.jsx";

// ------------------------------------------------------------------ constants
const MYAGENT_OVERHINKER_URL = "https://myagent-mikael.vercel.app/";

const QUICK_PROMPT_IDS_GITHUB = [1, 2, 3, 4, 5].map((n) => `overthinker.quickGithub.${n}`);
const QUICK_PROMPT_IDS_WORLD = [1, 2, 3, 4, 5].map((n) => `overthinker.quickWorld.${n}`);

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

// ------------------------------------------------------------------ terminal message
function TerminalMessage({ msg, mode, onProgress }) {
  const { t } = useI18n();
  const isAssistant = msg.role === "assistant";
  const { text, done } = useTypewriter(msg.content, {
    charsPerSecond: isAssistant ? 205 : 640,
    startDelayMs: isAssistant ? 120 : 0,
    minDurationMs: isAssistant ? 440 : 170,
    maxDurationMs: isAssistant ? 4800 : 640
  });

  useEffect(() => {
    if (done) return;
    onProgress?.();
  }, [text, done, onProgress]);

  return (
    <motion.div
      className={`overthinker-msg ${msg.role}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <span className="ot-msg-prompt" aria-hidden="true">
        <b>{isAssistant ? "overthinker" : "visitor"}</b>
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
          {t("overthinker.toolGithubBadge")}
        </span>
      )}

      {msg.usedMyagentTool && (
        <span className="overthinker-tool-badge">
          <Check size={11} aria-hidden="true" />
          {t("overthinker.toolMyagentBadge")}
        </span>
      )}
    </motion.div>
  );
}

// ------------------------------------------------------------------ orb icon (shared)
export function OverthinkerOrbIcon({ size = 34, isThinking = false }) {
  const uid = Math.random().toString(36).slice(2, 8); // deterministic per mount
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={`overthinker-orb-svg${isThinking ? " thinking" : ""}`}
    >
      <defs>
        <radialGradient id={`ot-core-${uid}`} cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#f0f0f0" />
          <stop offset="45%" stopColor="#d4d4d4" />
          <stop offset="100%" stopColor="#10b981" />
        </radialGradient>
        <linearGradient id={`ot-ring-a-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d4d4d4" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#f0f0f0" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#34d399" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id={`ot-ring-b-${uid}`} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.9" />
          <stop offset="55%" stopColor="#d4d4d4" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#b0b0b0" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="20" stroke="rgba(240, 240, 240, 0.28)" strokeWidth="1" strokeDasharray="3 4" className="ot-halo-ring" />
      <g transform="rotate(-32 24 24)">
        <g className="ot-orbit-cw">
          <ellipse cx="24" cy="24" rx="17.5" ry="7.5" stroke={`url(#ot-ring-a-${uid})`} strokeWidth="1.5" />
          <circle cx="41.5" cy="24" r="2.3" fill="#cfcfcf" />
        </g>
      </g>
      <g transform="rotate(34 24 24)">
        <g className="ot-orbit-ccw">
          <ellipse cx="24" cy="24" rx="17.5" ry="7.5" stroke={`url(#ot-ring-b-${uid})`} strokeWidth="1.5" />
          <circle cx="6.5" cy="24" r="2.1" fill="#34d399" />
        </g>
      </g>
      <circle cx="24" cy="24" r="8.2" fill="rgba(240, 240, 240, 0.18)" className="ot-core-pulse" />
      <circle cx="24" cy="24" r="5.6" fill={`url(#ot-core-${uid})`} />
      <circle cx="22.2" cy="22" r="1.5" fill="#ffffff" fillOpacity="0.85" />
    </svg>
  );
}

// ------------------------------------------------------------------ shared chat body
function OverthinkerChatBody({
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
  const resolvedPlaceholder = inputPlaceholder ?? t("overthinker.inputDefault");
  const [messages, setMessages] = useState([initialMessage]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [errorText, setErrorText] = useState("");

  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const listRef = useRef(null);

  const hasUserMessages = messages.some((m) => m.role === "user");

  // Mantém o cursor final visível enquanto o terminal "digita" a resposta,
  // sem sequestrar a rolagem de quem está lendo mais acima.
  const handleTypingProgress = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
    if (nearBottom) el.scrollTop = el.scrollHeight;
  }, []);

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === "function") {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, isThinking]);

  async function sendQuestion(questionText) {
    const trimmed = String(questionText || "").trim();
    if (!trimmed || isThinking) return;

    const userMsg = { id: `user-${Date.now()}`, role: "user", content: trimmed };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setErrorText("");
    setIsThinking(true);

    // Fire-and-forget: registra a pergunta para as métricas do painel admin.
    logOverthinkerQuestion({ mode, question: trimmed });

    try {
      const apiHistory = nextMessages
        .filter((m) => m.id !== "overthinker-welcome")
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch("/api/overthinker", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiHistory, dashboardContext, language: lang })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || `Erro ${response.status}`);

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: payload.reply || t("overthinker.noReply"),
          usedGithubTool: Boolean(payload.usedGithubTool),
          usedMyagentTool: Boolean(payload.usedMyagentTool)
        }
      ]);
    } catch (err) {
      setErrorText(err?.message || t("overthinker.connectError"));
    } finally {
      setIsThinking(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendQuestion(input);
    }
  }

  function handleReset() {
    if (isThinking) return;
    setMessages([initialMessage]);
    setErrorText("");
    const isCoarsePointer =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches;
    if (!isCoarsePointer) inputRef.current?.focus({ preventScroll: true });
  }

  return (
    <div className="ot-body ot-terminal">
      <div className="ot-term-bar" aria-hidden="true">
        <span className="ot-term-lights">
          <i />
          <i />
          <i />
        </span>
        <span className="ot-term-path">
          {`${mode === "github" ? "github" : "world"}-intel:~$`} overthinker --live
        </span>
        <span className="ot-term-tty">TTY·01</span>
      </div>

      <header className="overthinker-header">
        <div className="overthinker-brand">
          <div className="overthinker-header-orb">
            <OverthinkerOrbIcon size={26} isThinking={isThinking} />
          </div>
          <div className="overthinker-title-wrap">
            <div className="overthinker-title-row">
              <h3>Overthinker</h3>
              <span className="overthinker-chip">
                <Sparkles size={10} aria-hidden="true" />
                {mode === "github" ? "AI · GitHub Live" : "AI · World Intel"}
              </span>
            </div>
            <p>{statusSubtitle}</p>
          </div>
        </div>
        <div className="overthinker-header-actions">
          {hasUserMessages && (
            <button type="button" className="overthinker-icon-btn" onClick={handleReset} title={t("overthinker.reset")} aria-label={t("overthinker.reset")}>
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
          {showCloseButton && onClose && (
            <button type="button" className="overthinker-icon-btn" onClick={onClose} title={t("overthinker.close")} aria-label={t("overthinker.close")}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <div className="ot-ecosystem-note">
        <Sparkles size={10} aria-hidden="true" />
        <span>
          {t("overthinker.ecosystemNote1")}{" "}
          <a href={MYAGENT_OVERHINKER_URL} target="_blank" rel="noreferrer">
            {t("overthinker.ecosystemLink")}
          </a>
          {t("overthinker.ecosystemNote2")}
        </span>
      </div>

      <div className={`overthinker-messages${isPage ? " is-page" : ""}`} ref={listRef} aria-live="polite">
        {isPage && !hasUserMessages && !isThinking ? (
          <div className="overthinker-hero">
            <div className="overthinker-hero-orb">
              <OverthinkerOrbIcon size={54} />
            </div>
            <span className="ot-hero-path" aria-hidden="true">
              {`overthinker@${mode === "github" ? "github" : "world"}:~$`} session --start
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
            {messages.map((msg) => (
              <TerminalMessage
                key={msg.id}
                msg={msg}
                mode={mode}
                onProgress={handleTypingProgress}
              />
            ))}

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

        {isThinking && (
          <motion.div className="overthinker-thinking" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
            <span className="ot-msg-prompt" aria-hidden="true">
              <b>overthinker</b>
              {`@${mode === "github" ? "github" : "world"}:~$`}
            </span>
            <span className="overthinker-thinking-line">
              <span className="overthinker-thinking-dots" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span>
                {mode === "github" ? t("overthinker.thinkingGithub") : t("overthinker.thinkingWorld")}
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
          aria-label={t("overthinker.inputAria")}
        />
        <button type="submit" className="overthinker-send-btn" disabled={isThinking || !input.trim()} aria-label={t("overthinker.sendAria")}>
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ GitHub inline panel (embedded in GitHub Dashboard)
export function OverthinkerGitHubPanel({ profile, skills, languages, totalLanguagesCount, syncedAt, statusText }) {
  const { t, lang } = useI18n();
  const initialMessage = useMemo(
    () => ({
      id: "overthinker-welcome",
      role: "assistant",
      content: t("overthinker.welcomeGithub"),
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
      <OverthinkerChatBody
        key={lang}
        mode="github"
        variant="page"
        initialMessage={initialMessage}
        quickPrompts={quickPrompts}
        dashboardContext={dashboardContext}
        inputPlaceholder={t("overthinker.github.placeholder")}
        statusSubtitle={t("overthinker.github.statusSubtitle")}
        heroTitle={t("overthinker.github.heroTitle")}
        heroSubtitle={t("overthinker.github.heroSubtitle")}
      />
    </div>
  );
}

// ------------------------------------------------------------------ World floating widget (bottom-left, unchanged UX)
export function OverthinkerChat({ activeView = "world", worldSnapshot = null, statusText = "Online" }) {
  const { t, lang } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const initialMessage = useMemo(
    () => ({
      id: "overthinker-welcome",
      role: "assistant",
      content: t("overthinker.welcomeWorld"),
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

  // only render floating widget in world view
  if (activeView !== "world") return null;

  return (
    <div id="overthinker-container" className={isOpen ? "is-open" : ""} ref={containerRef}>
      <motion.button
        id="overthinker-toggle"
        type="button"
        className={`overthinker-trigger${isOpen ? " active" : ""}`}
        aria-label={isOpen ? t("overthinker.triggerClose") : t("overthinker.triggerOpen")}
        aria-expanded={isOpen}
        aria-controls="overthinker-panel"
        onClick={() => setIsOpen((prev) => !prev)}
        whileHover={{ scale: 1.08, y: -3 }}
        whileTap={{ scale: 0.94 }}
      >
        <span className="overthinker-aura" aria-hidden="true" />
        <span className="overthinker-conic-ring" aria-hidden="true" />
        <span className="overthinker-trigger-surface">
          <OverthinkerOrbIcon size={36} />
        </span>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.section
            id="overthinker-panel"
            className="overthinker-panel"
            role="dialog"
            aria-label={t("overthinker.panelAria")}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <OverthinkerChatBody
              key={lang}
              mode="world"
              initialMessage={initialMessage}
              quickPrompts={quickPrompts}
              dashboardContext={dashboardContext}
              inputPlaceholder={t("overthinker.world.placeholder")}
              statusSubtitle={t("overthinker.world.statusSubtitle")}
              showCloseButton
              onClose={() => setIsOpen(false)}
            />
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

export default OverthinkerChat;
