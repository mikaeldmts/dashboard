import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDot,
  Copy,
  Hash,
  Layers,
  Link2,
  Loader2,
  Lock,
  Menu,
  Network,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  StickyNote,
  Tag,
  Trash2,
  X
} from "lucide-react";
import { apiRequest, currentToken } from "../lib/authClient.js";
import { fetchPlanConfig, formatPrice, startCheckout } from "../lib/billing.js";

/* ---------------------------------------------------------------------------
   Markdown mínimo e seguro (escapa HTML antes de qualquer formatação).
--------------------------------------------------------------------------- */
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function inlineFormat(text) {
  return text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    )
    .replace(/\[\[([^[\]\n]{1,120})\]\]/g, '<span class="ob-wiki">[[$1]]</span>');
}

export function renderObtrelloMarkdown(markdown) {
  const source = escapeHtml(markdown).replace(/\r\n/g, "\n");
  const lines = source.split("\n");
  const html = [];
  let inCode = false;
  let codeBuffer = [];
  let listType = null;

  const closeList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith("```")) {
      if (inCode) {
        html.push(`<pre><code>${codeBuffer.join("\n")}</code></pre>`);
        codeBuffer = [];
        inCode = false;
      } else {
        closeList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuffer.push(rawLine);
      continue;
    }

    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      closeList();
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = heading[1].length;
      html.push(`<h${level}>${inlineFormat(heading[2])}</h${level}>`);
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      closeList();
      html.push("<hr/>");
      continue;
    }

    if (/^>\s?/.test(trimmed)) {
      closeList();
      html.push(`<blockquote>${inlineFormat(trimmed.replace(/^>\s?/, ""))}</blockquote>`);
      continue;
    }

    const task = trimmed.match(/^[-*]\s+\[( |x|X)\]\s+(.*)$/);
    if (task) {
      if (listType !== "ul") {
        closeList();
        html.push('<ul class="ob-tasks">');
        listType = "ul";
      }
      const done = task[1].toLowerCase() === "x";
      html.push(
        `<li><span class="ob-task-mark${done ? " done" : ""}">${done ? "✓" : "○"}</span>${inlineFormat(task[2])}</li>`
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (listType !== "ul") {
        closeList();
        html.push("<ul>");
        listType = "ul";
      }
      html.push(`<li>${inlineFormat(trimmed.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (listType !== "ol") {
        closeList();
        html.push("<ol>");
        listType = "ol";
      }
      html.push(`<li>${inlineFormat(trimmed.replace(/^\d+\.\s+/, ""))}</li>`);
      continue;
    }

    closeList();
    html.push(`<p>${inlineFormat(trimmed)}</p>`);
  }

  closeList();
  if (inCode && codeBuffer.length) {
    html.push(`<pre><code>${codeBuffer.join("\n")}</code></pre>`);
  }
  return html.join("");
}

/* ---------------------------------------------------------------------------
   Helpers
--------------------------------------------------------------------------- */
function useObtrelloApi(token) {
  return useCallback(
    async (action, body) => {
      const query = token ? `&token=${encodeURIComponent(token)}` : "";
      const path = `/api/obtrello?action=${encodeURIComponent(action)}${query}`;
      const authToken = token ? null : await currentToken();
      return apiRequest(path, {
        method: body ? "POST" : "GET",
        body,
        token: token ? undefined : authToken
      });
    },
    [token]
  );
}

function formatDue(value) {
  if (!value) return null;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function columnTone(color) {
  const tones = {
    slate: "#8f8f8f",
    emerald: "#34d399",
    amber: "#fbbf24",
    sky: "#7dd3fc",
    rose: "#fb7185",
    violet: "#a78bfa"
  };
  return tones[color] || tones.slate;
}

/* ---------------------------------------------------------------------------
   Paywall / acesso
--------------------------------------------------------------------------- */
function ObtrelloGate({ authStatus, account, onNavigate, reason }) {
  const [plan, setPlan] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchPlanConfig().then((config) => {
      if (active) setPlan(config);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubscribe() {
    setBusy(true);
    setError("");
    try {
      await startCheckout();
    } catch (err) {
      setError(err?.message || "Não foi possível abrir o checkout.");
      setBusy(false);
    }
  }

  const signedOut = authStatus === "signedOut";

  return (
    <main className="obtrello-gate">
      <motion.section
        className="obtrello-gate-card"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <span className="obtrello-gate-icon" aria-hidden="true">
          <Lock size={20} />
        </span>
        <span className="account-kicker">OBTRELLO · EXCLUSIVO ASSINANTES</span>
        <h1>Seu segundo cérebro, com quadro kanban</h1>
        <p>
          Notas em Markdown conectadas por <code>[[links]]</code>, colunas de tarefas e busca
          instantânea — tudo no navegador, sem instalar nada. Inclui o link pessoal de acesso
          direto.
        </p>

        <ul className="obtrello-gate-list">
          <li>
            <StickyNote size={14} aria-hidden="true" /> Notas ricas com conexões estilo Obsidian
          </li>
          <li>
            <Layers size={14} aria-hidden="true" /> Quadros e colunas estilo Trello com arrastar
          </li>
          <li>
            <Link2 size={14} aria-hidden="true" /> Link secreto para abrir em 1 toque no celular
          </li>
        </ul>

        {reason && <div className="account-alert error"><Lock size={14} aria-hidden="true" /><span>{reason}</span></div>}
        {error && <div className="account-alert error"><X size={14} aria-hidden="true" /><span>{error}</span></div>}

        <div className="obtrello-gate-actions">
          {signedOut ? (
            <button type="button" className="account-primary-btn" onClick={() => onNavigate?.("account")}>
              <ArrowRight size={15} aria-hidden="true" />
              Entrar ou criar conta
            </button>
          ) : (
            <button type="button" className="account-primary-btn" onClick={handleSubscribe} disabled={busy}>
              {busy ? <Loader2 size={15} className="spin-icon" aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
              Assinar por {formatPrice(plan?.priceCents ?? 999, plan?.currency)}/mês
            </button>
          )}
          <button type="button" className="account-ghost-btn" onClick={() => onNavigate?.("welcome")}>
            <ArrowLeft size={14} aria-hidden="true" />
            Voltar ao início
          </button>
        </div>

        {plan?.trialEnabled && plan?.trialDays > 0 && signedOut && (
          <p className="obtrello-gate-trial">
            Novas contas ganham {plan.trialDays === 1 ? "1 dia grátis" : `${plan.trialDays} dias grátis`} para testar.
          </p>
        )}
      </motion.section>
    </main>
  );
}

/* ---------------------------------------------------------------------------
   Grafo de conexões (estilo Obsidian)
--------------------------------------------------------------------------- */
function buildGraphLayout(workspace) {
  const nodes = [];
  for (const board of workspace?.boards || []) {
    for (const column of board.columns) {
      for (const card of column.cards) {
        nodes.push({
          id: card.id,
          title: card.title,
          boardTitle: board.title,
          columnTitle: column.title,
          done: Boolean(card.done),
          degree: 0,
          x: 0,
          y: 0
        });
      }
    }
  }

  const byId = new Map(nodes.map((node, index) => [node.id, index]));
  const edges = [];
  for (const link of workspace?.links || []) {
    if (!byId.has(link.sourceId) || !byId.has(link.targetId)) continue;
    const source = byId.get(link.sourceId);
    const target = byId.get(link.targetId);
    edges.push({ source, target });
    nodes[source].degree += 1;
    nodes[target].degree += 1;
  }

  const width = 960;
  const height = 600;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.36;

  nodes.forEach((node, index) => {
    const angle = (index / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
    node.x = cx + Math.cos(angle) * radius;
    node.y = cy + Math.sin(angle) * radius;
  });

  // Simulação curta: nós ligados se aproximam, os demais se repelem.
  for (let iteration = 0; iteration < 110; iteration += 1) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const distance = Math.hypot(dx, dy) || 0.01;
        if (distance > 240) continue;
        const force = Math.min(6, 700 / (distance * distance));
        dx /= distance;
        dy /= distance;
        a.x -= dx * force;
        a.y -= dy * force;
        b.x += dx * force;
        b.y += dy * force;
      }
    }

    for (const edge of edges) {
      const a = nodes[edge.source];
      const b = nodes[edge.target];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      const distance = Math.hypot(dx, dy) || 0.01;
      const pull = (distance - 140) * 0.018;
      dx /= distance;
      dy /= distance;
      a.x += dx * pull;
      a.y += dy * pull;
      b.x -= dx * pull;
      b.y -= dy * pull;
    }

    for (const node of nodes) {
      node.x += (cx - node.x) * 0.005;
      node.y += (cy - node.y) * 0.005;
      node.x = Math.max(70, Math.min(width - 70, node.x));
      node.y = Math.max(34, Math.min(height - 46, node.y));
    }
  }

  return { nodes, edges, width, height };
}

function ConnectionGraph({ workspace, onOpenCard }) {
  const [activeId, setActiveId] = useState(null);
  const { nodes, edges, width, height } = useMemo(() => buildGraphLayout(workspace), [workspace]);

  const neighbors = useMemo(() => {
    const map = new Map();
    const add = (from, to) => {
      const set = map.get(from) || new Set([from]);
      set.add(to);
      map.set(from, set);
    };
    for (const edge of edges) {
      add(nodes[edge.source].id, nodes[edge.target].id);
      add(nodes[edge.target].id, nodes[edge.source].id);
    }
    return map;
  }, [edges, nodes]);

  if (!nodes.length) {
    return (
      <div className="obtrello-empty">
        <Network size={22} aria-hidden="true" />
        <h2>Nenhum nó ainda</h2>
        <p>Crie cartões e conecte-os com <code>[[Título do cartão]]</code> para ver o grafo crescer.</p>
      </div>
    );
  }

  const isolated = nodes.filter((node) => node.degree === 0).length;
  const activeNeighbors = activeId ? neighbors.get(activeId) : null;

  return (
    <div className="obtrello-graph">
      <header className="obtrello-graph-head">
        <span>
          <Network size={13} aria-hidden="true" />
          <strong>{nodes.length}</strong> cartões · <strong>{edges.length}</strong> conexões ·{" "}
          <strong>{isolated}</strong> isolados
        </span>
        <small>Passe o mouse para destacar vizinhos · clique para abrir a nota</small>
      </header>

      <div className="obtrello-graph-canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Grafo de conexões entre os cartões do Obtrello"
        >
          {edges.map((edge, index) => {
            const a = nodes[edge.source];
            const b = nodes[edge.target];
            const highlighted = activeId && (a.id === activeId || b.id === activeId);
            return (
              <line
                key={`${a.id}-${b.id}-${index}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={`ob-graph-edge${highlighted ? " active" : ""}${activeId && !highlighted ? " dim" : ""}`}
              />
            );
          })}

          {nodes.map((node) => {
            const dimmed = Boolean(activeId && activeNeighbors && !activeNeighbors.has(node.id));
            const size = 7 + Math.min(9, node.degree * 2);
            return (
              <g
                key={node.id}
                className={`ob-graph-node${node.done ? " done" : ""}${activeId === node.id ? " active" : ""}${dimmed ? " dim" : ""}`}
                transform={`translate(${node.x} ${node.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Abrir cartão ${node.title}`}
                onMouseEnter={() => setActiveId(node.id)}
                onMouseLeave={() => setActiveId(null)}
                onFocus={() => setActiveId(node.id)}
                onBlur={() => setActiveId(null)}
                onClick={() => onOpenCard(node.id, node.columnTitle)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onOpenCard(node.id, node.columnTitle);
                  }
                }}
              >
                <circle r={size} />
                {node.degree > 0 && <circle className="ob-graph-halo" r={size + 5} />}
                <text y={size + 15} textAnchor="middle">
                  {node.title.length > 24 ? `${node.title.slice(0, 24)}…` : node.title}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   IA do Obtrello (Overthinker)
--------------------------------------------------------------------------- */
const AI_INTRO = {
  id: "ai-welcome",
  role: "assistant",
  content:
    "Olá! Sou o **Overthinker do Obtrello**.\n\nEu leio o seu quadro e posso **criar cartões** e **conectar notas** por você. Experimente:\n- *Crie um cartão com as ideias principais do meu quadro.*\n- *Conecte os cartões que falam do mesmo tema.*\n- *Transforme esta conversa em um cartão de projeto.*"
};

function ObtrelloAiPanel({ messages, input, onInput, onSend, onClose, onReset, isThinking, error, notice }) {
  const endRef = useRef(null);

  useEffect(() => {
    if (endRef.current && typeof endRef.current.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages, isThinking]);

  return (
    <aside className="ob-ai-panel" role="dialog" aria-modal="false" aria-label="IA do Obtrello">
      <header className="ob-ai-head">
        <div>
          <span className="account-kicker">OVERTHINKER · OBTRELLO</span>
          <strong>Converse, crie cartões e conexões</strong>
        </div>
        <div className="ob-ai-head-actions">
          <button type="button" className="ob-icon-btn" onClick={onReset} aria-label="Reiniciar conversa" title="Reiniciar conversa">
            <RotateCcw size={14} aria-hidden="true" />
          </button>
          <button type="button" className="ob-icon-btn" onClick={onClose} aria-label="Fechar IA">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="ob-ai-messages" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className={`ob-ai-msg ${message.role}`}>
            <span className="ob-ai-who">{message.role === "assistant" ? "overthinker" : "você"}</span>
            {message.role === "assistant" ? (
              <div
                className="ob-markdown"
                dangerouslySetInnerHTML={{ __html: renderObtrelloMarkdown(message.content) }}
              />
            ) : (
              <p>{message.content}</p>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="ob-ai-thinking">
            <Loader2 size={13} className="spin-icon" aria-hidden="true" />
            pensando e lendo o seu quadro...
          </div>
        )}
        {notice && (
          <div className="ob-ai-notice">
            <Link2 size={12} aria-hidden="true" />
            {notice}
          </div>
        )}
        {error && (
          <div className="ob-ai-error" role="alert">
            <X size={12} aria-hidden="true" />
            {error}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="ob-ai-hints">
        <button type="button" onClick={() => onSend("Crie um cartão com as ideias principais do meu quadro.")}>
          Criar cartões
        </button>
        <button type="button" onClick={() => onSend("Conecte os cartões que falam do mesmo tema.")}>
          Conectar temas
        </button>
      </div>

      <form
        className="ob-ai-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSend(input);
        }}
      >
        <textarea
          value={input}
          onChange={(event) => onInput(event.target.value)}
          placeholder="Peça um cartão, uma conexão ou uma análise do quadro..."
          rows={2}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend(input);
            }
          }}
        />
        <button
          type="submit"
          className="account-primary-btn small"
          disabled={isThinking || !String(input || "").trim()}
        >
          <Send size={13} aria-hidden="true" />
          Enviar
        </button>
      </form>
    </aside>
  );
}

/* ---------------------------------------------------------------------------
   Editor de cartão (Obsidian-like)
--------------------------------------------------------------------------- */
function CardEditor({ editor, saveState, onPatch, onClose, onDelete, onSaveNow, onOpenCard }) {
  const [preview, setPreview] = useState(false);
  const card = editor.card;
  const labelsText = (card.labels || []).join(", ");

  return (
    <div className="ob-editor-root" role="dialog" aria-modal="true" aria-label="Editor de cartão">
      <button type="button" className="ob-editor-backdrop" aria-label="Fechar editor" onClick={onClose} />

      <motion.aside
        className="ob-editor"
        initial={{ x: "100%", opacity: 0.6 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      >
        <header className="ob-editor-head">
          <div className="ob-editor-breadcrumb">
            <CircleDot size={13} aria-hidden="true" />
            <span>{editor.columnTitle || "Cartão"}</span>
            <span className="ob-editor-save-state">
              {saveState === "saving" ? "salvando..." : saveState === "saved" ? "salvo" : saveState === "pending" ? "alterações pendentes" : ""}
            </span>
          </div>
          <button type="button" className="ob-icon-btn" onClick={onClose} aria-label="Fechar editor">
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <input
          className="ob-editor-title"
          value={card.title}
          onChange={(event) => onPatch({ title: event.target.value })}
          placeholder="Título do cartão"
          maxLength={160}
        />

        <div className="ob-editor-meta">
          <label className="ob-editor-done">
            <input
              type="checkbox"
              checked={Boolean(card.done)}
              onChange={(event) => onPatch({ done: event.target.checked })}
            />
            <span>Concluído</span>
          </label>

          <label className="ob-editor-date">
            <CalendarDays size={13} aria-hidden="true" />
            <input
              type="date"
              value={card.dueDate || ""}
              onChange={(event) => onPatch({ dueDate: event.target.value || null })}
            />
          </label>
        </div>

        <label className="ob-editor-labels">
          <Tag size={13} aria-hidden="true" />
          <input
            type="text"
            value={labelsText}
            onChange={(event) =>
              onPatch({
                labels: event.target.value
                  .split(",")
                  .map((label) => label.trim())
                  .filter(Boolean)
              })
            }
            placeholder="etiquetas separadas por vírgula"
          />
        </label>

        <div className="ob-editor-mode">
          <button
            type="button"
            className={`ob-editor-mode-btn${preview ? "" : " active"}`}
            onClick={() => setPreview(false)}
          >
            Escrever
          </button>
          <button
            type="button"
            className={`ob-editor-mode-btn${preview ? " active" : ""}`}
            onClick={() => setPreview(true)}
          >
            Visualizar
          </button>
          <span className="ob-editor-hint">[[outro cartão]] cria conexão</span>
        </div>

        {preview ? (
          <div
            className="ob-markdown ob-editor-preview"
            dangerouslySetInnerHTML={{ __html: renderObtrelloMarkdown(card.content) }}
          />
        ) : (
          <textarea
            className="ob-editor-textarea"
            value={card.content}
            onChange={(event) => onPatch({ content: event.target.value })}
            placeholder={"Escreva em Markdown...\n\n# Ideia\n- passo 1\n- passo 2\n\nConecte com [[Outro cartão]]"}
            spellCheck={false}
          />
        )}

        {(editor.links?.length > 0 || editor.backlinks?.length > 0) && (
          <section className="ob-connections">
            <h3>
              <Link2 size={13} aria-hidden="true" />
              Conexões
            </h3>
            <div className="ob-connection-group">
              {editor.links?.map((link) => (
                <button key={`out-${link.id}`} type="button" className="ob-connection" onClick={() => onOpenCard(link.id)}>
                  <ChevronRight size={12} aria-hidden="true" />
                  {link.title}
                </button>
              ))}
              {editor.backlinks?.map((link) => (
                <button key={`in-${link.id}`} type="button" className="ob-connection backlink" onClick={() => onOpenCard(link.id)}>
                  <ArrowLeft size={12} aria-hidden="true" />
                  {link.title}
                </button>
              ))}
            </div>
          </section>
        )}

        <footer className="ob-editor-foot">
          <button type="button" className="ob-danger-btn" onClick={onDelete}>
            <Trash2 size={14} aria-hidden="true" />
            Excluir
          </button>
          <div className="ob-editor-foot-right">
            <button type="button" className="account-ghost-btn" onClick={onSaveNow}>
              Salvar agora
            </button>
            <button type="button" className="account-primary-btn" onClick={onClose}>
              <Check size={14} aria-hidden="true" />
              Concluir
            </button>
          </div>
        </footer>
      </motion.aside>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Workspace
--------------------------------------------------------------------------- */
function ObtrelloWorkspace({
  token,
  mode,
  ownerName,
  onExitLink,
  onNavigate,
  onLinkError,
  trial = false,
  onUpgrade,
  upgradeBusy = false
}) {
  const api = useObtrelloApi(token);

  const [workspace, setWorkspace] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeBoardId, setActiveBoardId] = useState(null);
  const [editor, setEditor] = useState(null);
  const [saveState, setSaveState] = useState("idle");
  const [addingTo, setAddingTo] = useState(null);
  const [newCardTitle, setNewCardTitle] = useState("");
  const [newColumnTitle, setNewColumnTitle] = useState("");
  const [addingColumn, setAddingColumn] = useState(false);
  const [newBoardTitle, setNewBoardTitle] = useState("");
  const [addingBoard, setAddingBoard] = useState(false);
  const [editingColumn, setEditingColumn] = useState(null);
  const [editingBoard, setEditingBoard] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [draggingId, setDraggingId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [stage, setStage] = useState("board");
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMessages, setAiMessages] = useState([AI_INTRO]);
  const [aiInput, setAiInput] = useState("");
  const [aiThinking, setAiThinking] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiNotice, setAiNotice] = useState("");

  const editorRef = useRef(null);
  const saveTimer = useRef(null);
  const searchTimer = useRef(null);

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setIsLoading(true);
      try {
        const data = await api("workspace");
        setWorkspace(data);
        setError("");
        setActiveBoardId((previous) => {
          if (previous && data.boards.some((board) => board.id === previous)) return previous;
          return data.boards[0]?.id || null;
        });
      } catch (err) {
        if (onLinkError && (err?.code === "INVALID_OBTRELLO_TOKEN" || err?.code === "SUBSCRIPTION_REQUIRED")) {
          onLinkError(err.message);
          return;
        }
        setError(err?.message || "Não foi possível carregar o Obtrello.");
      } finally {
        setIsLoading(false);
      }
    },
    [api, onLinkError]
  );

  useEffect(() => {
    load();
  }, [load]);

  const activeBoard = useMemo(
    () => workspace?.boards.find((board) => board.id === activeBoardId) || workspace?.boards[0] || null,
    [workspace, activeBoardId]
  );

  const stats = useMemo(() => {
    if (!workspace) return { cards: 0, done: 0 };
    return workspace.stats;
  }, [workspace]);

  const linkIndex = useMemo(() => {
    const map = new Map();
    for (const link of workspace?.links || []) {
      map.set(link.sourceId, (map.get(link.sourceId) || 0) + 1);
      map.set(link.targetId, (map.get(link.targetId) || 0) + 1);
    }
    return map;
  }, [workspace]);

  useEffect(() => {
    if (!sidebarOpen && !aiOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      setSidebarOpen(false);
      setAiOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen, aiOpen]);

  /* ----------------------------- Card saving ----------------------------- */
  const saveEditor = useCallback(async () => {
    const current = editorRef.current;
    if (!current) return;
    setSaveState("saving");
    try {
      const data = await api("card.update", {
        id: current.card.id,
        title: current.card.title,
        content: current.card.content,
        labels: current.card.labels,
        dueDate: current.card.dueDate,
        done: current.card.done
      });
      setEditor((prev) =>
        prev && prev.card.id === data.card.id
          ? { ...prev, card: data.card, links: data.links, backlinks: data.backlinks }
          : prev
      );
      setWorkspace((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          boards: prev.boards.map((board) => ({
            ...board,
            columns: board.columns.map((column) => ({
              ...column,
              cards: column.cards.map((card) => (card.id === data.card.id ? data.card : card))
            }))
          }))
        };
      });
      setSaveState("saved");
    } catch (err) {
      setSaveState("error");
      setError(err?.message || "Não foi possível salvar o cartão.");
    }
  }, [api]);

  const scheduleSave = useCallback(() => {
    setSaveState("pending");
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveEditor();
    }, 1200);
  }, [saveEditor]);

  function patchCard(patch) {
    setEditor((prev) => (prev ? { ...prev, card: { ...prev.card, ...patch } } : prev));
    scheduleSave();
  }

  async function closeEditor() {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    if (saveState === "pending") await saveEditor();
    setEditor(null);
    setSaveState("idle");
  }

  /* ------------------------------- Cards -------------------------------- */
  async function openCard(cardId, columnTitle) {
    try {
      const data = await api("card.get", { id: cardId });
      setEditor({
        card: data.card,
        links: data.links,
        backlinks: data.backlinks,
        columnTitle: columnTitle || ""
      });
      setSaveState("idle");
    } catch (err) {
      setError(err?.message || "Não foi possível abrir o cartão.");
    }
  }

  async function createCard(columnId) {
    const title = newCardTitle.trim();
    if (!title) {
      setAddingTo(null);
      return;
    }
    try {
      await api("card.create", { columnId, title });
      setNewCardTitle("");
      setAddingTo(null);
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível criar o cartão.");
    }
  }

  async function deleteCard() {
    if (!editor || !window.confirm(`Excluir "${editor.card.title}"?`)) return;
    try {
      await api("card.delete", { id: editor.card.id });
      setEditor(null);
      setSaveState("idle");
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível excluir o cartão.");
    }
  }

  async function moveCard(cardId, columnId) {
    setWorkspace((prev) => {
      if (!prev) return prev;
      let moved = null;
      const boards = prev.boards.map((board) => ({
        ...board,
        columns: board.columns.map((column) => {
          const found = column.cards.find((card) => card.id === cardId);
          if (found) moved = found;
          return { ...column, cards: column.cards.filter((card) => card.id !== cardId) };
        })
      }));
      if (!moved) return prev;
      return {
        ...prev,
        boards: boards.map((board) => ({
          ...board,
          columns: board.columns.map((column) =>
            column.id === columnId
              ? { ...column, cards: [...column.cards, { ...moved, columnId }] }
              : column
          )
        }))
      };
    });

    try {
      await api("card.move", { id: cardId, columnId });
    } catch (err) {
      setError(err?.message || "Não foi possível mover o cartão.");
      await load({ silent: true });
    }
  }

  /* ------------------------------- Boards ------------------------------- */
  async function createBoard() {
    const title = newBoardTitle.trim() || "Novo quadro";
    try {
      const data = await api("board.create", { title });
      setNewBoardTitle("");
      setAddingBoard(false);
      await load({ silent: true });
      setActiveBoardId(data.board.id);
    } catch (err) {
      setError(err?.message || "Não foi possível criar o quadro.");
    }
  }

  async function renameBoard(title) {
    if (!activeBoard) return;
    try {
      await api("board.update", { id: activeBoard.id, title });
      setEditingBoard(false);
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível renomear o quadro.");
    }
  }

  async function deleteBoard() {
    if (!activeBoard || !window.confirm(`Excluir o quadro "${activeBoard.title}" e todos os cartões?`)) {
      return;
    }
    try {
      await api("board.delete", { id: activeBoard.id });
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível excluir o quadro.");
    }
  }

  /* ------------------------------- Columns ------------------------------ */
  async function createColumn() {
    if (!activeBoard) return;
    const title = newColumnTitle.trim();
    if (!title) {
      setAddingColumn(false);
      return;
    }
    try {
      await api("column.create", { boardId: activeBoard.id, title });
      setNewColumnTitle("");
      setAddingColumn(false);
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível criar a coluna.");
    }
  }

  async function renameColumn() {
    if (!editingColumn) return;
    const title = editingColumn.title.trim();
    if (!title) {
      setEditingColumn(null);
      return;
    }
    try {
      await api("column.update", { id: editingColumn.id, title });
      setEditingColumn(null);
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível renomear a coluna.");
    }
  }

  async function deleteColumn(columnId, title) {
    if (!window.confirm(`Excluir a coluna "${title}" e seus cartões?`)) return;
    try {
      await api("column.delete", { id: columnId });
      await load({ silent: true });
    } catch (err) {
      setError(err?.message || "Não foi possível excluir a coluna.");
    }
  }

  /* -------------------------------- Search ------------------------------ */
  useEffect(() => {
    if (searchTimer.current) window.clearTimeout(searchTimer.current);
    const query = search.trim();
    if (query.length < 2) {
      setResults([]);
      return undefined;
    }
    searchTimer.current = window.setTimeout(async () => {
      try {
        const data = await api("search", { q: query });
        setResults(data.results || []);
      } catch {
        setResults([]);
      }
    }, 320);
    return () => {
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    };
  }, [search, api]);

  useEffect(
    () => () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
      if (searchTimer.current) window.clearTimeout(searchTimer.current);
    },
    []
  );

  async function sendAi(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed || aiThinking) return;

    const userMessage = { id: `ai-user-${Date.now()}`, role: "user", content: trimmed };
    const nextMessages = [...aiMessages, userMessage];
    setAiMessages(nextMessages);
    setAiInput("");
    setAiError("");
    setAiNotice("");
    setAiThinking(true);

    try {
      const history = nextMessages
        .filter((message) => message.id !== AI_INTRO.id)
        .map((message) => ({ role: message.role, content: message.content }));
      const data = await api("ai.chat", { messages: history, boardId: activeBoard?.id || null });
      setAiMessages((prev) => [
        ...prev,
        {
          id: `ai-assistant-${Date.now()}`,
          role: "assistant",
          content: data.reply || "Não consegui responder agora."
        }
      ]);

      const createdCards = data.createdCards?.length || 0;
      const createdLinks = data.createdLinks?.length || 0;
      if (createdCards || createdLinks) {
        setAiNotice(
          `${createdCards} cartão(es) criado(s) · ${createdLinks} conexão(ões) nova(s) no grafo`
        );
        await load({ silent: true });
      }
    } catch (err) {
      setAiError(err?.message || "Não foi possível falar com a IA do Obtrello agora.");
    } finally {
      setAiThinking(false);
    }
  }

  async function handleCopyLink() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Não foi possível copiar o link automaticamente.");
    }
  }

  if (isLoading && !workspace) {
    return (
      <main className="obtrello-loading">
        <Loader2 size={20} className="spin-icon" aria-hidden="true" />
        <span>Abrindo seu Obtrello...</span>
      </main>
    );
  }

  if (!workspace) {
    return (
      <main className="obtrello-loading">
        <p>{error || "Não foi possível carregar o Obtrello."}</p>
        <button type="button" className="account-primary-btn" onClick={() => load()}>
          Tentar de novo
        </button>
      </main>
    );
  }

  return (
    <main className={`obtrello-view${sidebarOpen ? " sidebar-open" : ""}`}>
      <header className="obtrello-topbar">
        <div className="obtrello-topbar-left">
          <button
            type="button"
            className="ob-icon-btn obtrello-menu-btn"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label="Abrir quadros"
          >
            <Menu size={17} aria-hidden="true" />
          </button>
          <span className="obtrello-logo" aria-hidden="true">
            <StickyNote size={16} />
          </span>
          <div className="obtrello-brand">
            <span className="account-kicker">OBTRELLO</span>
            <strong>{activeBoard?.title || "Meu workspace"}</strong>
          </div>
        </div>

        <div className="obtrello-topbar-right">
          <span className="obtrello-counter" title="Cartões e conexões no workspace">
            <Layers size={13} aria-hidden="true" />
            {stats.cards} cartões · {stats.done || 0} concluídos · {stats.links || 0} conexões
          </span>

          {trial && mode === "account" && onUpgrade && (
            <button
              type="button"
              className="obtrello-upgrade-btn"
              onClick={onUpgrade}
              disabled={upgradeBusy}
              title="Sair do teste grátis e manter o acesso"
            >
              {upgradeBusy ? (
                <Loader2 size={12} className="spin-icon" aria-hidden="true" />
              ) : (
                <Sparkles size={12} aria-hidden="true" />
              )}
              Fazer upgrade
            </button>
          )}

          <button
            type="button"
            className="account-ghost-btn obtrello-ai-trigger"
            onClick={() => setAiOpen(true)}
          >
            <Sparkles size={13} aria-hidden="true" />
            IA
          </button>

          {mode === "link" ? (
            <>
              <span className="obtrello-mode-badge" title="Acesso por link pessoal">
                <Link2 size={12} aria-hidden="true" />
                Link pessoal
              </span>
              <button type="button" className="account-ghost-btn" onClick={onExitLink}>
                <Lock size={13} aria-hidden="true" />
                Modo seguro
              </button>
            </>
          ) : (
            <button type="button" className="account-ghost-btn" onClick={() => onNavigate?.("account")}>
              Minha conta
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="obtrello-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Fechar aviso">
            <X size={14} />
          </button>
        </div>
      )}

      <button
        type="button"
        className="obtrello-sidebar-backdrop"
        aria-label="Fechar quadros"
        onClick={() => setSidebarOpen(false)}
      />

      <div className="obtrello-body">
        <aside className="obtrello-sidebar">
          <div className="obtrello-sidebar-top">
            <span>SEU WORKSPACE</span>
            <button
              type="button"
              className="ob-icon-btn obtrello-sidebar-close"
              onClick={() => setSidebarOpen(false)}
              aria-label="Fechar menu de quadros"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="obtrello-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar cartões..."
              aria-label="Buscar cartões"
            />
          </div>

          {results.length > 0 && (
            <div className="obtrello-results">
              {results.map((result) => (
                <button
                  key={result.id}
                  type="button"
                  className="obtrello-result"
                  onClick={() => {
                    setActiveBoardId(result.boardId);
                    openCard(result.id, result.columnTitle);
                    setSearch("");
                    setSidebarOpen(false);
                  }}
                >
                  <strong>{result.title}</strong>
                  <small>
                    {result.boardTitle} · {result.columnTitle}
                  </small>
                  {result.excerpt && <span>{result.excerpt}</span>}
                </button>
              ))}
            </div>
          )}

          <div className="obtrello-sidebar-head">
            <span>QUADROS</span>
            <button
              type="button"
              className="ob-icon-btn"
              onClick={() => setAddingBoard((prev) => !prev)}
              aria-label="Novo quadro"
            >
              <Plus size={14} />
            </button>
          </div>

          {addingBoard && (
            <div className="obtrello-inline-form">
              <input
                type="text"
                value={newBoardTitle}
                autoFocus
                onChange={(event) => setNewBoardTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") createBoard();
                  if (event.key === "Escape") setAddingBoard(false);
                }}
                placeholder="Nome do quadro"
                maxLength={80}
              />
              <button type="button" className="ob-icon-btn" onClick={createBoard} aria-label="Criar quadro">
                <Check size={14} />
              </button>
            </div>
          )}

          <nav className="obtrello-boards" aria-label="Quadros do Obtrello">
            {workspace.boards.map((board) => (
              <button
                key={board.id}
                type="button"
                className={`obtrello-board${board.id === activeBoard?.id ? " active" : ""}`}
                onClick={() => {
                  setActiveBoardId(board.id);
                  setStage("board");
                  setSidebarOpen(false);
                }}
              >
                <span aria-hidden="true">{board.emoji}</span>
                <span className="obtrello-board-name">{board.title}</span>
                <small>{board.columns.reduce((total, column) => total + column.cards.length, 0)}</small>
              </button>
            ))}
          </nav>

          <div className="obtrello-sidebar-foot">
            <div className="obtrello-tip">
              <BookOpen size={14} aria-hidden="true" />
              <p>
                Use <code>[[Título do cartão]]</code> nas notas para criar conexões entre ideias.
              </p>
            </div>
            <button type="button" className="account-ghost-btn" onClick={handleCopyLink}>
              <Copy size={13} aria-hidden="true" />
              {copied ? "Link copiado" : "Copiar link desta página"}
            </button>
            {mode === "account" && (
              <button type="button" className="account-ghost-btn danger" onClick={deleteBoard}>
                <Trash2 size={13} aria-hidden="true" />
                Excluir quadro
              </button>
            )}
          </div>
        </aside>

        <section className="obtrello-stage">
          {activeBoard ? (
            <>
              <div className="obtrello-board-head">
                {editingBoard ? (
                  <input
                    className="obtrello-board-title-input"
                    defaultValue={activeBoard.title}
                    autoFocus
                    maxLength={80}
                    onBlur={(event) => renameBoard(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") renameBoard(event.currentTarget.value);
                      if (event.key === "Escape") setEditingBoard(false);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="obtrello-board-title"
                    onClick={() => setEditingBoard(true)}
                    title="Renomear quadro"
                  >
                    <span aria-hidden="true">{activeBoard.emoji}</span>
                    {activeBoard.title}
                  </button>
                )}
                <span className="obtrello-board-note">
                  {mode === "link"
                    ? `Link pessoal de ${workspace.owner?.displayName || ownerName || "assinante"} · qualquer pessoa com este link edita este workspace`
                    : "Arraste cartões entre colunas · clique para editar"}
                </span>

                <div className="obtrello-view-toggle" role="group" aria-label="Visualização do Obtrello">
                  <button
                    type="button"
                    className={stage === "board" ? "active" : ""}
                    aria-pressed={stage === "board"}
                    onClick={() => setStage("board")}
                  >
                    <Layers size={12} aria-hidden="true" />
                    Quadro
                  </button>
                  <button
                    type="button"
                    className={stage === "graph" ? "active" : ""}
                    aria-pressed={stage === "graph"}
                    onClick={() => setStage("graph")}
                  >
                    <Network size={12} aria-hidden="true" />
                    Grafo
                  </button>
                </div>
              </div>

              {stage === "graph" ? (
                <ConnectionGraph workspace={workspace} onOpenCard={openCard} />
              ) : (
              <div className="obtrello-columns">
                {activeBoard.columns.map((column) => {
                  const doneInColumn = column.cards.filter((card) => card.done).length;
                  return (
                    <div
                      key={column.id}
                      className={`obtrello-column${dropTarget === column.id ? " drop-target" : ""}`}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDropTarget(column.id);
                      }}
                      onDragLeave={() => setDropTarget((prev) => (prev === column.id ? null : prev))}
                      onDrop={(event) => {
                        event.preventDefault();
                        const cardId = event.dataTransfer.getData("text/plain") || draggingId;
                        setDropTarget(null);
                        setDraggingId(null);
                        if (cardId) moveCard(cardId, column.id);
                      }}
                    >
                      <header className="obtrello-column-head">
                        <span className="obtrello-column-dot" style={{ background: columnTone(column.color) }} />
                        {editingColumn?.id === column.id ? (
                          <input
                            className="obtrello-column-input"
                            defaultValue={column.title}
                            autoFocus
                            maxLength={60}
                            onBlur={renameColumn}
                            onChange={(event) => setEditingColumn({ ...editingColumn, title: event.target.value })}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") renameColumn();
                              if (event.key === "Escape") setEditingColumn(null);
                            }}
                          />
                        ) : (
                          <button
                            type="button"
                            className="obtrello-column-title"
                            onClick={() => setEditingColumn({ id: column.id, title: column.title })}
                            title="Renomear coluna"
                          >
                            {column.title}
                          </button>
                        )}
                        <span className="obtrello-column-count">
                          {doneInColumn}/{column.cards.length}
                        </span>
                        <button
                          type="button"
                          className="ob-icon-btn obtrello-column-del"
                          onClick={() => deleteColumn(column.id, column.title)}
                          aria-label={`Excluir coluna ${column.title}`}
                        >
                          <X size={13} />
                        </button>
                      </header>

                      <div className="obtrello-card-list">
                        {column.cards.map((card) => {
                          const due = formatDue(card.dueDate);
                          const overdue =
                            card.dueDate && !card.done && new Date(`${card.dueDate}T23:59:59`) < new Date();
                          return (
                            <article
                              key={card.id}
                              className={`obtrello-card${card.done ? " is-done" : ""}${draggingId === card.id ? " is-dragging" : ""}`}
                              draggable
                              onDragStart={(event) => {
                                event.dataTransfer.setData("text/plain", card.id);
                                event.dataTransfer.effectAllowed = "move";
                                setDraggingId(card.id);
                              }}
                              onDragEnd={() => {
                                setDraggingId(null);
                                setDropTarget(null);
                              }}
                              onClick={() => openCard(card.id, column.title)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  openCard(card.id, column.title);
                                }
                              }}
                            >
                              <div className="obtrello-card-top">
                                <strong>{card.title}</strong>
                                {card.done && <Check size={13} className="ob-card-done" aria-hidden="true" />}
                              </div>

                              {card.content && (
                                <p className="obtrello-card-preview">
                                  {card.content.replace(/[#*`>\-\[\]]/g, "").replace(/\s+/g, " ").slice(0, 120)}
                                </p>
                              )}

                              {(card.labels?.length > 0 || due || linkIndex.get(card.id) > 0) && (
                                <div className="obtrello-card-meta">
                                  {linkIndex.get(card.id) > 0 && (
                                    <span className="ob-card-links" title="Conexões neurais">
                                      <Link2 size={10} aria-hidden="true" />
                                      {linkIndex.get(card.id)}
                                    </span>
                                  )}
                                  {card.labels?.map((label) => (
                                    <span key={label} className="ob-card-label">
                                      <Hash size={10} aria-hidden="true" />
                                      {label}
                                    </span>
                                  ))}
                                  {due && (
                                    <span className={`ob-card-due${overdue ? " overdue" : ""}`}>
                                      <CalendarDays size={10} aria-hidden="true" />
                                      {due}
                                    </span>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}

                        {addingTo === column.id ? (
                          <form
                            className="obtrello-add-card"
                            onSubmit={(event) => {
                              event.preventDefault();
                              createCard(column.id);
                            }}
                          >
                            <input
                              type="text"
                              value={newCardTitle}
                              autoFocus
                              onChange={(event) => setNewCardTitle(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                  setAddingTo(null);
                                  setNewCardTitle("");
                                }
                              }}
                              placeholder="Título do cartão"
                              maxLength={160}
                            />
                            <div className="obtrello-add-actions">
                              <button type="submit" className="account-primary-btn small">
                                Adicionar
                              </button>
                              <button
                                type="button"
                                className="account-ghost-btn"
                                onClick={() => {
                                  setAddingTo(null);
                                  setNewCardTitle("");
                                }}
                              >
                                Cancelar
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            className="obtrello-add-trigger"
                            onClick={() => {
                              setAddingTo(column.id);
                              setNewCardTitle("");
                            }}
                          >
                            <Plus size={13} aria-hidden="true" />
                            Adicionar cartão
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <div className="obtrello-column obtrello-column-new">
                  {addingColumn ? (
                    <form
                      className="obtrello-add-card"
                      onSubmit={(event) => {
                        event.preventDefault();
                        createColumn();
                      }}
                    >
                      <input
                        type="text"
                        value={newColumnTitle}
                        autoFocus
                        onChange={(event) => setNewColumnTitle(event.target.value)}
                        placeholder="Nome da coluna"
                        maxLength={60}
                      />
                      <div className="obtrello-add-actions">
                        <button type="submit" className="account-primary-btn small">
                          Criar
                        </button>
                        <button type="button" className="account-ghost-btn" onClick={() => setAddingColumn(false)}>
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button type="button" className="obtrello-add-column" onClick={() => setAddingColumn(true)}>
                      <Plus size={15} aria-hidden="true" />
                      Nova coluna
                    </button>
                  )}
                </div>
              </div>
              )}
            </>
          ) : (
            <div className="obtrello-empty">
              <Sparkles size={22} aria-hidden="true" />
              <h2>Seu workspace está pronto</h2>
              <p>Crie um quadro para começar a organizar ideias e tarefas.</p>
            </div>
          )}
        </section>
      </div>

      {aiOpen && (
        <ObtrelloAiPanel
          messages={aiMessages}
          input={aiInput}
          onInput={setAiInput}
          onSend={sendAi}
          onClose={() => setAiOpen(false)}
          onReset={() => {
            setAiMessages([AI_INTRO]);
            setAiError("");
            setAiNotice("");
          }}
          isThinking={aiThinking}
          error={aiError}
          notice={aiNotice}
        />
      )}

      {editor && (
        <CardEditor
          editor={editor}
          saveState={saveState}
          onPatch={patchCard}
          onClose={closeEditor}
          onDelete={deleteCard}
          onSaveNow={saveEditor}
          onOpenCard={(cardId) => openCard(cardId)}
        />
      )}
    </main>
  );
}

/* ---------------------------------------------------------------------------
   Entrada da página
--------------------------------------------------------------------------- */
export function ObtrelloView({ token, account, authStatus, onNavigate, onRefresh }) {
  const [linkError, setLinkError] = useState("");
  const [upgradeBusy, setUpgradeBusy] = useState(false);

  function exitLinkMode() {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.delete("obtrello");
    window.history.pushState({}, "", url);
    window.location.reload();
  }

  if (token) {
    if (linkError) {
      return (
        <ObtrelloGate
          authStatus={authStatus}
          account={account}
          onNavigate={onNavigate}
          reason={linkError}
        />
      );
    }
    return (
      <ObtrelloWorkspace
        token={token}
        mode="link"
        ownerName={account?.user?.displayName || account?.user?.email}
        onExitLink={exitLinkMode}
        onNavigate={onNavigate}
        onLinkError={setLinkError}
      />
    );
  }

  if (authStatus === "loading") {
    return (
      <main className="obtrello-loading">
        <Loader2 size={20} className="spin-icon" aria-hidden="true" />
        <span>Verificando seu acesso...</span>
      </main>
    );
  }

  const entitlement = account?.entitlement;
  if (authStatus !== "ready" || !entitlement?.active) {
    return (
      <ObtrelloGate
        authStatus={authStatus}
        account={account}
        onNavigate={onNavigate}
        reason={
          authStatus === "error"
            ? "Não foi possível validar sua sessão. Entre novamente."
            : entitlement?.source === "suspended"
              ? "Sua conta está suspensa."
              : null
        }
      />
    );
  }

  async function handleUpgrade() {
    setUpgradeBusy(true);
    try {
      await startCheckout();
    } catch {
      setUpgradeBusy(false);
      onNavigate?.("account");
    }
  }

  return (
    <ObtrelloWorkspace
      mode="account"
      onNavigate={onNavigate}
      onRefresh={onRefresh}
      ownerName={account?.user?.displayName}
      trial={entitlement?.source === "trial"}
      onUpgrade={handleUpgrade}
      upgradeBusy={upgradeBusy}
    />
  );
}

export default ObtrelloView;
