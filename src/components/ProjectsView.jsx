import { motion } from "framer-motion";
import { ArrowRight, ExternalLink } from "lucide-react";
import { PROJECTS } from "../lib/projects.js";

export function ProjectsView({ onSelectView }) {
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
        <span className="projects-kicker">MY PROJECTS // PORTFÓLIO EM PRODUÇÃO</span>
        <h1>Meus projetos</h1>
        <p>
          Reuni nesta página os projetos que eu construí e coloquei no ar. Alguns abrem dentro do
          próprio datazeromi, como o meu observatório; os outros abrem em uma nova aba, prontos
          para você testar.
        </p>
        <div className="projects-stats" aria-label="Resumo dos meus projetos">
          <span>
            <strong>{PROJECTS.length}</strong> projetos
          </span>
          <span>
            <strong>{internalCount}</strong> dentro do portfólio
          </span>
          <span>
            <strong>{externalCount}</strong> em produção fora do portfólio
          </span>
        </div>
      </header>

      <section className="projects-grid" aria-label="Lista dos meus projetos">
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

              <div className="projects-card-tech" aria-label={`Tecnologias de ${project.name}`}>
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

      <p className="projects-foot">
        Meus projetos em produção e experimentos · atualizados sempre que entra algo novo no ar
      </p>
    </motion.main>
  );
}

export default ProjectsView;
