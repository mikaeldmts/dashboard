import { motion } from "framer-motion";
import { ArrowRight, ExternalLink } from "lucide-react";
import "../projects.view.css";
import { getProjects } from "../lib/projects.js";
import { useI18n } from "../lib/i18n.jsx";

export function ProjectsView({ onSelectView }) {
  const { t, lang } = useI18n();
  const PROJECTS = getProjects(lang);
  const internalCount = PROJECTS.filter((project) => project.action.type === "view").length;
  const externalCount = PROJECTS.length - internalCount;

  function openProject(project) {
    if (project.action.type === "view" && typeof onSelectView === "function") {
      onSelectView(project.action.view);
    }
  }

  return (
    <motion.main
      className="projects-view"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <header className="projects-hero">
        <span className="projects-kicker">{t("projects.kicker")}</span>
        <h1>{t("projects.title")}</h1>
        <p>{t("projects.lead")}</p>
        <div className="projects-stats" aria-label={t("projects.statsAria")}>
          <span>
            <strong>{PROJECTS.length}</strong> {t("projects.statProjects")}
          </span>
          <span>
            <strong>{internalCount}</strong> {t("projects.statInside")}
          </span>
          <span>
            <strong>{externalCount}</strong> {t("projects.statOutside")}
          </span>
        </div>
      </header>

      <section className="projects-grid" aria-label={t("projects.listAria")}>
        {PROJECTS.map((project, index) => {
          const Icon = project.Icon;
          const isExternal = project.action.type === "href";
          const actionContent = (
            <>
              {isExternal ? (
                <ExternalLink size={15} aria-hidden="true" />
              ) : (
                <Icon size={15} aria-hidden="true" />
              )}
              <span>{project.action.label}</span>
              <ArrowRight size={15} className="projects-action-arrow" aria-hidden="true" />
            </>
          );

          return (
            <motion.article
              key={project.id}
              className="projects-card"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.38,
                delay: Math.min(index * 0.06, 0.3),
                ease: [0.22, 1, 0.36, 1]
              }}
            >
              <div className="projects-card-head">
                <span className="projects-card-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="projects-card-icon">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="projects-card-heading">
                  <span className="projects-card-kicker">{project.kicker}</span>
                  <h2>{project.name}</h2>
                </div>
              </div>

              <p className="projects-card-subtitle">{project.subtitle}</p>
              <p className="projects-card-description">{project.description}</p>

              <ul className="projects-card-highlights">
                {project.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>

              {project.stack?.length > 0 && (
                <section
                  className="projects-card-stack"
                  aria-label={t("projects.stackAria", { name: project.name })}
                >
                  <h3 className="projects-card-stack-title">{t("projects.stackTitle")}</h3>
                  <ul className="projects-card-stack-list">
                    {project.stack.map((item) => (
                      <li key={item.name}>
                        <strong>{item.name}</strong> <span>{item.role}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="projects-card-tech" aria-label={t("projects.techAria", { name: project.name })}>
                {project.tech.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>

              <div className="projects-card-foot">
                {isExternal ? (
                  <a
                    className="projects-card-action"
                    href={project.action.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {actionContent}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="projects-card-action"
                    onClick={() => openProject(project)}
                  >
                    {actionContent}
                  </button>
                )}
                <span className="projects-card-host">
                  {isExternal ? project.action.host : "datazeromi.vercel.app"}
                </span>
              </div>
            </motion.article>
          );
        })}
      </section>

      <p className="projects-foot">{t("projects.foot")}</p>
    </motion.main>
  );
}

export default ProjectsView;
