import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Compass,
  ExternalLink,
  FileText,
  Folder,
  Info,
  Mail,
  PlaySquare,
  Route,
  Sparkles,
  Terminal,
  X
} from "lucide-react";
import "../shell.css";
import { getProjectMenuItems } from "../lib/projects.js";
import { useI18n } from "../lib/i18n.jsx";

const MENU_ITEMS = [
  {
    id: "github",
    title: "GitHub Dashboard",
    Icon: Terminal
  },
  {
    id: "streaming",
    title: "My Streaming",
    Icon: PlaySquare
  }
];

export const INSTITUTIONAL_ITEMS = [
  { id: "about", Icon: Info },
  { id: "how", Icon: Route },
  { id: "proposal", Icon: FileText },
  { id: "contact", Icon: Mail }
];

function listFocusable(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.getAttribute("aria-hidden") !== "true");
}

export function HamburgerMenu({ activeView, onSelectView }) {
  const { t, lang } = useI18n();
  const PROJECT_ITEMS = getProjectMenuItems(lang);
  const [isOpen, setIsOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const wasOpenRef = useRef(false);

  // Foco inicial no painel ao abrir, Tab preso dentro e foco de volta ao botão ao fechar.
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
      const focusables = listFocusable(panel);
      const target = focusables[0] || panel;
      if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    }, 0);

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setIsOpen(false);
        return;
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = listFocusable(panel);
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

  function handlePick(viewId, anchor) {
    setIsOpen(false);
    if (typeof onSelectView === "function") {
      onSelectView(viewId, anchor);
    }
  }

  return (
    <>
      <button
        id="hamburger-menu-btn"
        ref={triggerRef}
        type="button"
        className={`hamburger-trigger ${isOpen ? "is-open" : ""}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? t("nav.closeMenu") : t("nav.openMenu")}
        aria-expanded={isOpen}
        aria-controls="main-navigation-drawer"
      >
        <span className="hamburger-bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <div className="nav-drawer-root" role="dialog" aria-modal="true" aria-label={t("nav.mainLabel")}>
                <motion.div
                  className="nav-drawer-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => setIsOpen(false)}
                />

                <motion.aside
                  id="main-navigation-drawer"
                  ref={panelRef}
                  tabIndex={-1}
                  className="nav-drawer-panel"
                  initial={{ x: "-100%", opacity: 0.6 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: "-100%", opacity: 0.6 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="nav-drawer-header">
                    <div>
                      <span className="nav-drawer-kicker">{t("nav.kicker")}</span>
                      <strong className="nav-drawer-title">{t("nav.title")}</strong>
                    </div>
                    <button
                      type="button"
                      className="nav-drawer-close"
                      onClick={() => setIsOpen(false)}
                      aria-label={t("nav.close")}
                    >
                      <X size={17} aria-hidden="true" />
                    </button>
                  </div>

                  <nav className="nav-drawer-list" aria-label={t("nav.listAria")}>
                    {INSTITUTIONAL_ITEMS.map(({ id, Icon }) => {
                      const isActive = activeView === id;
                      return (
                        <button
                          key={id}
                          id={`nav-option-${id}`}
                          type="button"
                          className={`nav-drawer-item ${isActive ? "active" : ""}`}
                          onClick={() => handlePick(id)}
                          aria-current={isActive ? "page" : undefined}
                        >
                          <div className="nav-drawer-item-icon">
                            <Icon size={19} aria-hidden="true" />
                          </div>
                          <div className="nav-drawer-item-body">
                            <div className="nav-drawer-item-top">
                              <strong>{t(`nav.${id}.title`)}</strong>
                              <span className="nav-drawer-badge">{t(`nav.${id}.badge`)}</span>
                            </div>
                            <p>{t(`nav.${id}.subtitle`)}</p>
                          </div>
                          {isActive && (
                            <span className="nav-drawer-check" aria-hidden="true">
                              <Check size={15} />
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {MENU_ITEMS.map(({ id, title, Icon }) => {
                      const isActive = activeView === id;
                      return (
                        <div key={id} className="nav-drawer-group">
                          <button
                            id={`nav-option-${id}`}
                            type="button"
                            className={`nav-drawer-item ${isActive ? "active" : ""}`}
                            onClick={() => handlePick(id)}
                            aria-current={isActive ? "page" : undefined}
                          >
                            <div className="nav-drawer-item-icon">
                              <Icon size={19} aria-hidden="true" />
                            </div>
                            <div className="nav-drawer-item-body">
                              <div className="nav-drawer-item-top">
                                <strong>{title}</strong>
                                <span className="nav-drawer-badge">{t(`nav.${id}.badge`)}</span>
                              </div>
                              <p>{t(`nav.${id}.subtitle`)}</p>
                            </div>
                            {isActive && (
                              <span className="nav-drawer-check" aria-hidden="true">
                                <Check size={15} />
                              </span>
                            )}
                          </button>

                          {id === "github" && (
                            <div className="nav-drawer-projects">
                              <div className="nav-drawer-projects-head">
                                <button
                                  id="nav-option-projects"
                                  type="button"
                                  className={`nav-drawer-item ${activeView === "projects" ? "active" : ""}`}
                                  onClick={() => handlePick("projects")}
                                  aria-current={activeView === "projects" ? "page" : undefined}
                                >
                                  <div className="nav-drawer-item-icon">
                                    <Folder size={19} aria-hidden="true" />
                                  </div>
                                  <div className="nav-drawer-item-body">
                                    <div className="nav-drawer-item-top">
                                      <strong>My Projects</strong>
                                      <span className="nav-drawer-badge">{t("nav.projects.badge")}</span>
                                    </div>
                                    <p>{t("nav.projects.subtitle")}</p>
                                  </div>
                                  {activeView === "projects" && (
                                    <span className="nav-drawer-check" aria-hidden="true">
                                      <Check size={15} />
                                    </span>
                                  )}
                                </button>
                                <button
                                  id="nav-option-projects-toggle"
                                  type="button"
                                  className={`nav-drawer-projects-toggle ${projectsOpen ? "is-open" : ""}`}
                                  onClick={() => setProjectsOpen((prev) => !prev)}
                                  aria-expanded={projectsOpen}
                                  aria-controls="nav-projects-list"
                                  aria-label={projectsOpen ? t("nav.collapseProjects") : t("nav.expandProjects")}
                                  title={projectsOpen ? t("nav.collapseProjects") : t("nav.expandProjects")}
                                >
                                  <ChevronDown
                                    size={18}
                                    className="nav-drawer-projects-chevron"
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>

                              <AnimatePresence initial={false}>
                                {projectsOpen && (
                                  <motion.ul
                                    id="nav-projects-list"
                                    className="nav-drawer-sublist"
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                  >
                                    {PROJECT_ITEMS.map(({ id: projectId, title, Icon, href }) => {
                                      const isProjectActive = !href && activeView === projectId;
                                      const projectContent = (
                                        <>
                                          <span className="nav-drawer-subitem-icon">
                                            <Icon size={15} aria-hidden="true" />
                                          </span>
                                          <span className="nav-drawer-subitem-title">{title}</span>
                                          {isProjectActive ? (
                                            <span className="nav-drawer-check" aria-hidden="true">
                                              <Check size={14} />
                                            </span>
                                          ) : (
                                            href && (
                                              <ExternalLink
                                                size={13}
                                                className="nav-drawer-subitem-ext"
                                                aria-hidden="true"
                                              />
                                            )
                                          )}
                                        </>
                                      );

                                      if (href) {
                                        return (
                                          <li key={projectId}>
                                            <a
                                              id={`nav-option-${projectId}`}
                                              className="nav-drawer-subitem"
                                              href={href}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={() => setIsOpen(false)}
                                            >
                                              {projectContent}
                                            </a>
                                          </li>
                                        );
                                      }

                                      return (
                                        <li key={projectId}>
                                          <button
                                            id={`nav-option-${projectId}`}
                                            type="button"
                                            className={`nav-drawer-subitem ${isProjectActive ? "active" : ""}`}
                                            onClick={() => handlePick(projectId)}
                                            aria-current={isProjectActive ? "page" : undefined}
                                          >
                                            {projectContent}
                                          </button>
                                        </li>
                                      );
                                    })}
                                  </motion.ul>
                                )}
                              </AnimatePresence>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </nav>

                  <div className="nav-drawer-footer">
                    <button
                      id="nav-option-welcome"
                      type="button"
                      className="nav-drawer-welcome-btn"
                      onClick={() => handlePick("welcome")}
                    >
                      <Compass size={15} aria-hidden="true" />
                      <span>{t("nav.backWelcome")}</span>
                    </button>
                    <div className="nav-drawer-footnote">
                      <Sparkles size={12} aria-hidden="true" />
                      <span>{t("nav.footnote")}</span>
                    </div>
                  </div>
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export default HamburgerMenu;
