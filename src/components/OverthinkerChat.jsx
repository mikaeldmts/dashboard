import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, GitBranch, Globe2, RotateCcw, Sparkles, X } from "lucide-react";
import { SPOKEN_LANGUAGES } from "../lib/constants.js";
import { logOverthinkerQuestion } from "../lib/firebase.js";
import { useTypewriter } from "./TerminalStream.jsx";

// ------------------------------------------------------------------ constants
const INITIAL_GITHUB_MSG = {
  id: "overthinker-welcome",
  role: "assistant",
  content:
    "Olá! Eu sou o **Overthinker**, analista neural do portfólio de **Mikael F. de Matos**.\n\nAqui você pode me perguntar qualquer coisa sobre a trajetória profissional do Mikael — projetos, skills, linguagens, idiomas, experiência ou o que quiser saber. Pode perguntar também por que ele faria uma boa adição ao seu time!",
  usedGithubTool: false
};

const INITIAL_WORLD_MSG = {
  id: "overthinker-welcome",
  role: "assistant",
  content:
    "Olá! Eu sou o **Overthinker** — analista desta suite de inteligência global.\n\nEstou monitorando o pulso planetário em tempo real: geopolítica, economia, tecnologia, sismos e muito mais. Pergunte-me sobre qualquer acontecimento ou análise desta página.",
  usedGithubTool: false
};

const INITIAL_FLIGHTS_MSG = {
  id: "overthinker-welcome",
  role: "assistant",
  content:
    "Olá! Eu sou o **Overthinker**, analista de espaço aéreo desta suite.\n\nEstou lendo o retrato real do **OpenSky Network** e as restrições publicadas pelo **Aviation Weather Center** e pela **FAA**. Posso explicar o que os SIGMETs significam, por que um aeroporto está com ground stop e como ler a ausência de aeronaves em uma região — sem transformar hipótese em fato.",
  usedGithubTool: false
};

const MODE_META = {
  github: { host: "github", chip: "AI · GitHub Live", thinking: "processando portfólio & github" },
  world: { host: "world", chip: "AI · World Intel", thinking: "processando inteligência global" },
  flights: { host: "flightradar", chip: "AI · Airspace Intel", thinking: "cruzando tráfego aéreo & restrições" }
};

const QUICK_PROMPTS_FLIGHTS = [
  "Quantas aeronaves estão sendo monitoradas agora?",
  "O que significa um SIGMET de cinzas vulcânicas?",
  "Por que um aeroporto entra em ground stop?",
  "Ausência de aeronaves prova fechamento do espaço aéreo?"
];

const QUICK_PROMPTS_GITHUB = [
  "Quais são os principais projetos do Mikael no GitHub?",
  "Quais tecnologias ele domina mais?",
  "Quais idiomas o Mikael fala?",
  "Por que contratar o Mikael?"
];

const QUICK_PROMPTS_WORLD = [
  "Qual o índice de tensão global agora?",
  "O que está acontecendo no Oriente Médio?",
  "Quais são as previsões estratégicas de curto prazo?",
  "Quais países estão em destaque hoje?"
];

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
        {`@${MODE_META[mode]?.host || mode}:~$`}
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
          Repositório consultado ao vivo na API do GitHub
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
  variant = "widget", // "widget" | "page" // mode: "github" | "world" | "flights"
  initialMessage,
  quickPrompts,
  dashboardContext,
  inputPlaceholder = "Pergunte algo...",
  statusSubtitle = "",
  heroTitle = "",
  heroSubtitle = "",
  showCloseButton = false,
  onClose
}) {
  const isPage = variant === "page";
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
        body: JSON.stringify({ messages: apiHistory, dashboardContext })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error || `Erro ${response.status}`);

      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: payload.reply || "Sem resposta disponível no momento.",
          usedGithubTool: Boolean(payload.usedGithubTool)
        }
      ]);
    } catch (err) {
      setErrorText(err?.message || "Não foi possível conectar ao Overthinker agora.");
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
          {`${MODE_META[mode]?.host || mode}-intel:~$`} overthinker --live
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
                {MODE_META[mode]?.chip || "AI · Intel"}
              </span>
            </div>
            <p>{statusSubtitle}</p>
          </div>
        </div>
        <div className="overthinker-header-actions">
          {hasUserMessages && (
            <button type="button" className="overthinker-icon-btn" onClick={handleReset} title="Reiniciar conversa" aria-label="Reiniciar conversa">
              <RotateCcw size={14} aria-hidden="true" />
            </button>
          )}
          {showCloseButton && onClose && (
            <button type="button" className="overthinker-icon-btn" onClick={onClose} title="Fechar" aria-label="Fechar">
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <div className={`overthinker-messages${isPage ? " is-page" : ""}`} ref={listRef} aria-live="polite">
        {isPage && !hasUserMessages && !isThinking ? (
          <div className="overthinker-hero">
            <div className="overthinker-hero-orb">
              <OverthinkerOrbIcon size={54} />
            </div>
            <span className="ot-hero-path" aria-hidden="true">
              {`overthinker@${MODE_META[mode]?.host || mode}:~$`} session --start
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
              {`@${MODE_META[mode]?.host || mode}:~$`}
            </span>
            <span className="overthinker-thinking-line">
              <span className="overthinker-thinking-dots" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span>
                {MODE_META[mode]?.thinking || "processando sinais"}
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
          {`@${MODE_META[mode]?.host || mode}:~$`}
        </span>
        <textarea
          ref={inputRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={inputPlaceholder}
          maxLength={800}
          disabled={isThinking}
          aria-label="Mensagem para o Overthinker"
        />
        <button type="submit" className="overthinker-send-btn" disabled={isThinking || !input.trim()} aria-label="Enviar pergunta">
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

// ------------------------------------------------------------------ GitHub inline panel (embedded in GitHub Dashboard)
export function OverthinkerGitHubPanel({ profile, skills, languages, totalLanguagesCount, syncedAt, statusText }) {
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
        mode="github"
        variant="page"
        initialMessage={INITIAL_GITHUB_MSG}
        quickPrompts={QUICK_PROMPTS_GITHUB}
        dashboardContext={dashboardContext}
        inputPlaceholder="Pergunte qualquer coisa sobre o dashboard..."
        statusSubtitle="Analista neural do portfólio & GitHub ao vivo"
        heroTitle="Como posso ajudar com o dashboard?"
        heroSubtitle="Pergunte sobre o portfólio, as skills, os projetos e os idiomas do Mikael — respondo com dados ao vivo da API do GitHub."
      />
    </div>
  );
}

// ------------------------------------------------------------------ Flight Radar panel (sempre aberto)
export function OverthinkerFlightsPanel({ snapshot = {}, statusText = "Online" }) {
  const {
    aircraft = [],
    restrictions = [],
    headlines = [],
    status = "loading",
    fetchedAt = null,
    totalTracked = 0
  } = snapshot;

  const dashboardContext = useMemo(
    () => ({
      activeView: "flights",
      statusText,
      flightSnapshot: {
        status,
        fetchedAt: fetchedAt ? new Date(fetchedAt).toISOString() : null,
        totalTracked,
        displayedAircraft: aircraft.length,
        topCountries: Object.entries(
          aircraft.reduce((acc, item) => {
            if (!item.country) return acc;
            acc[item.country] = (acc[item.country] || 0) + 1;
            return acc;
          }, {})
        )
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([country, count]) => ({ country, count })),
        sampleAircraft: aircraft.slice(0, 10).map((item) => ({
          callsign: item.callsign || null,
          icao24: item.icao24,
          country: item.country,
          altitudeMeters: item.altitude,
          speedKmh: item.velocity == null ? null : Math.round(item.velocity * 3.6),
          heading: item.heading,
          onGround: item.onGround
        })),
        restrictions: restrictions.slice(0, 8).map((item) => ({
          title: item.title,
          region: item.region,
          country: item.country,
          hazard: item.hazard,
          description: item.description,
          validTo: item.validTo ? new Date(item.validTo).toISOString() : null,
          source: item.source?.name || null
        })),
        headlines: headlines.slice(0, 8).map((item) => ({
          title: item.title,
          source: item.source
        }))
      }
    }),
    [statusText, aircraft, restrictions, headlines, status, fetchedAt, totalTracked]
  );

  return (
    <div className="github-ot-panel flight-ot-panel is-page">
      <OverthinkerChatBody
        mode="flights"
        variant="page"
        initialMessage={INITIAL_FLIGHTS_MSG}
        quickPrompts={QUICK_PROMPTS_FLIGHTS}
        dashboardContext={dashboardContext}
        inputPlaceholder="Pergunte sobre aeronaves, SIGMETs, restrições e tráfego aéreo..."
        statusSubtitle="Analista de espaço aéreo · OpenSky, SIGMET e FAA ao vivo"
        heroTitle="Como posso ajudar com o espaço aéreo?"
        heroSubtitle="Pergunte sobre as aeronaves monitoradas, as restrições ativas e o que os dados confirmam (ou não) sobre uma região."
      />
    </div>
  );
}

// ------------------------------------------------------------------ World floating widget (bottom-left, unchanged UX)
export function OverthinkerChat({ activeView = "world", worldSnapshot = null, statusText = "Online" }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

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
        aria-label={isOpen ? "Fechar assistente Overthinker" : "Abrir assistente IA Overthinker — World Intel"}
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
            aria-label="Overthinker — Analista de Inteligência Global"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <OverthinkerChatBody
              mode="world"
              initialMessage={INITIAL_WORLD_MSG}
              quickPrompts={QUICK_PROMPTS_WORLD}
              dashboardContext={dashboardContext}
              inputPlaceholder="Pergunte sobre geopolítica, economia, conflitos, previsões..."
              statusSubtitle="Analista de inteligência global ao vivo"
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
