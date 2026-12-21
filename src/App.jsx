import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Background } from "./components/Background.jsx";
import { GitHubDashboardView } from "./components/GitHubDashboardView.jsx";
import { IntroPage } from "./components/IntroPage.jsx";
import { OverthinkerChat } from "./components/OverthinkerChat.jsx";
import { ProjectsView } from "./components/ProjectsView.jsx";
import { StreamingView } from "./components/StreamingView.jsx";
import { Topbar } from "./components/Topbar.jsx";
import { WelcomePortal } from "./components/WelcomePortal.jsx";
import { WorldAnalysisView } from "./components/WorldAnalysisView.jsx";
import { useGithubData } from "./hooks/useGithubData.js";
import { useSkillsAnalysis } from "./hooks/useSkillsAnalysis.js";
import { useWorldIntel } from "./hooks/useWorldIntel.js";
import { startPresenceTracking } from "./lib/firebase.js";
import { useI18n } from "./lib/i18n.jsx";

const KNOWN_VIEWS = ["intro", "welcome", "world", "github", "projects", "streaming"];

function resolveInitialView() {
  if (typeof window === "undefined") return "intro";
  const params = new URLSearchParams(window.location.search);
  if (params.get("post")) return "streaming";
  const view = params.get("view");
  // A página de introdução vem antes das boas-vindas; as boas-vindas abrem os ambientes da suíte.
  return KNOWN_VIEWS.includes(view) ? view : "intro";
}

function syncLocation(view) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.searchParams.set("view", view);
  url.searchParams.delete("post");
  window.history.pushState({ view }, "", url);
}

export function App() {
  const { t, lang } = useI18n();
  const [activeView, setActiveView] = useState(resolveInitialView);

  useEffect(() => {
    const onPopState = () => setActiveView(resolveInitialView());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Presença em tempo real: alimenta a métrica "online agora" do painel admin.
  useEffect(() => {
    const stopTracking = startPresenceTracking();
    return typeof stopTracking === "function" ? stopTracking : undefined;
  }, []);

  const {
    profile,
    repos,
    statusText: ghStatusText,
    statusVariant: ghStatusVariant,
    syncedAt,
    error: ghError,
    isLoading: ghIsLoading,
    isRateLimited: ghIsRateLimited,
    hasReposData,
    refresh: refreshGithub
  } = useGithubData();

  const {
    skills,
    skillsCountNote,
    languages,
    totalLanguagesCount,
    totalBytes,
    chartNote
  } = useSkillsAnalysis(repos);

  const {
    globalData,
    selectedCountry,
    countryData,
    activeIntel,
    isLoadingGlobal,
    isLoadingCountry,
    isBusy: worldIsBusy,
    error: worldError,
    selectCountry,
    clearCountry,
    refreshActive: refreshWorld
  } = useWorldIntel({ enabled: true });

  const isColdSkillsLoading = ghIsLoading && !hasReposData;

  const worldStatusText = worldIsBusy
    ? t("app.status.syncing")
    : worldError
      ? t("app.status.partial")
      : selectedCountry
        ? t("app.status.countryLive", { iso: selectedCountry.iso2 || "PAÍS" })
        : t("app.status.planetOnline");

  const worldStatusVariant = worldIsBusy
    ? "updating"
    : worldError
      ? "offline"
      : "online";

  // Minimal world context snapshot passed to Overthinker (World view mode only)
  const worldSnapshot = useMemo(() => {
    if (activeView !== "world") return null;
    const src = activeIntel || globalData;
    if (!src) return null;
    return {
      scope: selectedCountry
        ? lang === "en"
          ? selectedCountry.nameEn || selectedCountry.namePt
          : selectedCountry.namePt
        : "Global",
      tensionIndex: src.tensionIndex,
      statusLabel: src.statusLabel,
      executiveBrief: src.executiveBrief,
      collectedHeadlines: (src.articles || []).slice(0, 12).map((a) => ({
        domain: a.domain,
        title: a.title,
        source: a.source
      })),
      topPredictions: (src.predictions || []).map((p) => ({
        horizon: p.horizon,
        title: p.title,
        probability: p.probability
      })),
      monid: src.monid?.enabled
        ? {
            signals: src.monid.stats?.articleSignals || src.monid.stats?.totalSignals || 0,
            sections: (src.monid.sections || []).map((section) => ({
              id: section.id,
              title: section.title,
              count: section.items?.length || 0
            })),
            headlines: (src.monid.signals || [])
              .slice(0, 8)
              .map((signal) => `${signal.platform || signal.source}: ${signal.title}`)
          }
        : null
    };
  }, [activeIntel, globalData, selectedCountry, activeView, lang]);

  function handleNavigate(nextView) {
    setActiveView(nextView);
    syncLocation(nextView);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <Background />

      <AnimatePresence mode="wait">
        {activeView === "intro" ? (
          <motion.div
            key="intro-page"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <IntroPage profile={profile} onContinue={() => handleNavigate("welcome")} />
          </motion.div>
        ) : activeView === "welcome" ? (
          <motion.div
            key="welcome-portal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <WelcomePortal
              profile={profile}
              onEnterGithub={() => handleNavigate("github")}
              onEnterProjects={() => handleNavigate("projects")}
              onEnterStreaming={() => handleNavigate("streaming")}
            />
          </motion.div>
        ) : (
          <motion.div
            key={`suite-${activeView}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
          >
            <Topbar
              activeView={activeView}
              onSelectView={handleNavigate}
              statusText={
                activeView === "streaming"
                  ? t("app.status.libraryOnline")
                  : activeView === "projects"
                    ? t("app.status.projectsOnline")
                    : activeView === "world"
                      ? worldStatusText
                      : ghStatusText
              }
              statusVariant={
                activeView === "streaming" || activeView === "projects"
                  ? "online"
                  : activeView === "world"
                    ? worldStatusVariant
                    : ghStatusVariant
              }
              isLoading={
                activeView === "streaming" || activeView === "projects"
                  ? false
                  : activeView === "world"
                    ? worldIsBusy
                    : ghIsLoading
              }
              isRateLimited={
                activeView === "world" || activeView === "streaming" || activeView === "projects"
                  ? false
                  : ghIsRateLimited
              }
              onRefresh={
                activeView === "streaming" || activeView === "projects"
                  ? undefined
                  : activeView === "world"
                    ? refreshWorld
                    : refreshGithub
              }
            />

            {activeView === "world" ? (
              <WorldAnalysisView
                globalData={globalData}
                selectedCountry={selectedCountry}
                countryData={countryData}
                activeIntel={activeIntel}
                isLoadingGlobal={isLoadingGlobal}
                isLoadingCountry={isLoadingCountry}
                error={worldError}
                onSelectCountry={selectCountry}
                onClearCountry={clearCountry}
              />
            ) : activeView === "streaming" ? (
              <StreamingView />
            ) : activeView === "projects" ? (
              <ProjectsView onSelectView={handleNavigate} />
            ) : (
              <GitHubDashboardView
                profile={profile}
                repos={repos}
                syncedAt={syncedAt}
                error={ghError}
                isLoading={ghIsLoading}
                hasReposData={hasReposData}
                skills={isColdSkillsLoading ? [] : skills}
                skillsCountNote={isColdSkillsLoading ? t("skills.waiting") : skillsCountNote}
                languages={languages}
                totalLanguagesCount={totalLanguagesCount}
                totalBytes={totalBytes}
                chartNote={chartNote}
                ghStatusText={ghStatusText}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overthinker: World mode = world analyst; GitHub mode = renders as inline chat in GitHubDashboardView */}
      {activeView === "world" && (
        <OverthinkerChat
          activeView="world"
          worldSnapshot={worldSnapshot}
          profile={null}
          skills={[]}
          languages={[]}
          totalLanguagesCount={0}
          syncedAt={null}
          statusText={worldStatusText}
        />
      )}

    </MotionConfig>
  );
}

export default App;
