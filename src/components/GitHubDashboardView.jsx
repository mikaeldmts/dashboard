import { motion } from "framer-motion";
import { Lock } from "lucide-react";
import "../github-dashboard.css";
import { DonutChart } from "./DonutChart.jsx";
import { Footer } from "./Footer.jsx";
import { HeroCard } from "./HeroCard.jsx";
import { LanguagesCard } from "./LanguagesCard.jsx";
import { LeakPanel } from "./LeakChat.jsx";
import { SkillsGrid } from "./SkillsGrid.jsx";
import { TelemetryCard } from "./TelemetryCard.jsx";
import { ContributionsCard } from "./ContributionsCard.jsx";
import { DashboardHowSummary } from "./HowIWork.jsx";
import { useI18n } from "../lib/i18n.jsx";

const layoutContainerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.07 } }
};

const cardVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] }
  }
};

export function GitHubDashboardView({
  profile,
  repos,
  syncedAt,
  error,
  isLoading,
  hasReposData,
  skills,
  skillsCountNote,
  languages,
  totalLanguagesCount,
  totalBytes,
  chartNote,
  ghStatusText,
  onSelectView
}) {
  const { t } = useI18n();
  return (
    <motion.main
      className="github-dashboard-layout"
      variants={layoutContainerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Chat-first page: Leak + Muza as the main surface (ChatGPT-style) */}
      <motion.section
        className="github-chat-hero"
        variants={cardVariants}
        aria-label={t("dashboard.chatAria")}
      >
        <LeakPanel
          profile={profile}
          skills={skills}
          languages={languages}
          totalLanguagesCount={totalLanguagesCount}
          syncedAt={syncedAt}
          statusText={ghStatusText}
        />
      </motion.section>

      {/* Below the chat: the dashboard cards */}
      <div className="github-dashboard-cards">
        <div className="bento-top">
          <HeroCard profile={profile} variants={cardVariants} />
          <TelemetryCard profile={profile} syncedAt={syncedAt} variants={cardVariants} />
        </div>

        <ContributionsCard variant="card" showStats variants={cardVariants} />

        <div className="bento-mid">
          <DonutChart
            slices={languages}
            totalLanguages={totalLanguagesCount}
            totalBytes={totalBytes}
            chartNote={chartNote}
            variants={cardVariants}
          />
          <LanguagesCard variants={cardVariants} />
        </div>

        <SkillsGrid
          skills={skills}
          skillsCountNote={skillsCountNote}
          isLoading={isLoading}
          hasReposData={hasReposData}
          error={error}
          variants={cardVariants}
        />

        <DashboardHowSummary
          variants={cardVariants}
          onOpen={() => onSelectView?.("how")}
        />
      </div>

      <Footer />

      <div className="admin-access-row">
        <a className="admin-access-link" href="login.html" title={t("dashboard.adminTitle")}>
          <Lock size={11} aria-hidden="true" />
          Admin
        </a>
      </div>
    </motion.main>
  );
}

export default GitHubDashboardView;
