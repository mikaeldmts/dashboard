import { Activity, Globe2, Newspaper, Search, Sparkles } from "lucide-react";
import { useI18n } from "../lib/i18n.jsx";
import { AgentLine } from "./AgentLine.jsx";

const STORY = ["what", "demo", "place"];
const STACK = ["ui", "route", "news", "sensors", "bank", "ai", "monid"];
const ARCH = ["1", "2", "3"];
const USE = [
  { id: "bar", Icon: Activity },
  { id: "filter", Icon: Search },
  { id: "globe", Icon: Globe2 },
  { id: "brief", Icon: Newspaper },
  { id: "charts", Icon: Sparkles }
];

// Fechamento da página World: o que é, de onde vêm os dados e como ler a vista.
// Os textos só afirmam o que api/world-intel.js e esta interface realmente fazem.
export function WorldHowMade() {
  const { t } = useI18n();

  return (
    <section className="world-made" aria-labelledby="world-made-title">
      <div className="world-made-head">
        <div className="world-made-heading">
          <span className="world-card-kicker">{t("world.made.kicker")}</span>
          <h2 id="world-made-title">{t("world.made.title")}</h2>
          <p>{t("world.made.lead")}</p>
        </div>
        <span className="world-made-agents" aria-hidden="true">
          <AgentLine agent="leak" size={36} decorative />
          <AgentLine agent="muza" state="waiting" size={36} decorative />
        </span>
      </div>

      <div className="world-made-story">
        {STORY.map((id) => (
          <article
            key={id}
            className={`world-made-note${id === "demo" ? " is-demo" : ""}`}
          >
            <span>{t(`world.made.${id}Label`)}</span>
            <p>{t(`world.made.${id}`)}</p>
          </article>
        ))}
      </div>

      <div className="world-made-split">
        <div className="world-made-panel">
          <span className="world-card-kicker">{t("world.made.stackLabel")}</span>
          <p className="world-made-intro">{t("world.made.stackIntro")}</p>
          <ul className="world-made-stack">
            {STACK.map((id) => (
              <li key={id}>{t(`world.made.stack.${id}`)}</li>
            ))}
          </ul>
        </div>

        <div className="world-made-panel">
          <span className="world-card-kicker">{t("world.made.archLabel")}</span>
          <ol className="world-made-arch">
            {ARCH.map((id) => (
              <li key={id}>
                <span aria-hidden="true">{id.padStart(2, "0")}</span>
                <p>{t(`world.made.arch${id}`)}</p>
              </li>
            ))}
          </ol>
          <p className="world-made-auto">{t("world.made.auto")}</p>
        </div>
      </div>

      <div className="world-made-panel">
        <span className="world-card-kicker">{t("world.made.useLabel")}</span>
        <ul className="world-made-use">
          {USE.map(({ id, Icon }) => (
            <li key={id}>
              <span className="world-made-use-icon" aria-hidden="true">
                <Icon size={15} />
              </span>
              <div>
                <h3>{t(`world.made.use.${id}.title`)}</h3>
                <p>{t(`world.made.use.${id}.body`)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default WorldHowMade;
