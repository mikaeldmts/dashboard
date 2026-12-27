import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { Background } from "./components/Background.jsx";
import { LeakChat } from "./components/LeakChat.jsx";
import { MascotOverlay } from "./components/MascotCameo.jsx";
import { WelcomePortal } from "./components/WelcomePortal.jsx";
import { OpeningGate } from "./components/OpeningGate.jsx";
import { useGithubData } from "./hooks/useGithubData.js";
import { useSkillsAnalysis } from "./hooks/useSkillsAnalysis.js";
import { useWorldIntel } from "./hooks/useWorldIntel.js";
import { startPresenceTracking } from "./lib/firebase.js";
import { useI18n } from "./lib/i18n.jsx";

const GitHubDashboardView = lazy(() => import("./components/GitHubDashboardView.jsx"));
const ProjectsView = lazy(() => import("./components/ProjectsView.jsx"));
const StreamingView = lazy(() => import("./components/StreamingView.jsx"));
const PortfolioPages = lazy(() => import("./components/PortfolioPages.jsx"));
const Topbar = lazy(() => import("./components/Topbar.jsx"));
const WorldAnalysisView = lazy(() => import("./components/WorldAnalysisView.jsx"));

const KNOWN_VIEWS = [
  "gate",
  "welcome",
  "world",
  "github",
  "projects",
  "streaming",
  "about",
  "how",
  "proposal",
  "contact"
];

const STATIC_VIEWS = new Set(["streaming", "projects", "about", "how", "proposal", "contact"]);
const PAGE_VIEWS = new Set(["about", "how", "proposal", "contact"]);

function normalizeView(view) {
  // As antigas rotas "intro" e "welcome" agora apontam para a página única de boas-vindas.
  if (view === "intro") return "welcome";
  return KNOWN_VIEWS.includes(view) ? view : "welcome";
}

export function resolveInitialView() {
  if (typeof window === "undefined") return "gate";
  const params = new URLSearchParams(window.location.search);
  if (params.get("post")) return "streaming";
  const raw = params.get("view");
  // Sem ?view= a abertura é a porta. Link direto (?view=how e os demais) entra na página.
  if (!raw) return "gate";
  if (raw === "intro") return "welcome";
  return KNOWN_VIEWS.includes(raw) ? raw : "welcome";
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
    const boot = document.getElementById("boot");
    if (!boot) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      boot.remove();
      return undefined;
    }
    boot.classList.add("is-leaving");
    const timer = window.setTimeout(() => boot.remove(), 180);
    return () => window.clearTimeout(timer);
  }, []);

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

  const isStaticView = STATIC_VIEWS.has(activeView);

  // Minimal world context snapshot passed to Leak (World view mode only)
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

  function handleNavigate(nextView, anchor) {
    const resolvedView = normalizeView(nextView);
    setActiveView(resolvedView);
    syncLocation(resolvedView);
    if (typeof window === "undefined") return;
    if (anchor) {
      window.setTimeout(() => {
        const target = document.getElementById(anchor);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 90);
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <MotionConfig reducedMotion="user">
      <Background />

      <AnimatePresence mode="wait">
        {activeView === "gate" ? (
          <OpeningGate
            key="opening-gate"
            onEnter={() => handleNavigate("welcome")}
            onNavigate={handleNavigate}
          />
        ) : activeView === "welcome" ? (
          <div key="welcome-portal" className="view-shell">
            <WelcomePortal
              profile={profile}
              onEnterGithub={() => handleNavigate("github")}
              onEnterProjects={() => handleNavigate("projects")}
              onEnterStreaming={() => handleNavigate("streaming")}
              onNavigate={handleNavigate}
            />
          </div>
        ) : (
          <div key={`suite-${activeView}`} className="view-shell">
            <Suspense fallback={null}>
            <Topbar
              activeView={activeView}
              onSelectView={handleNavigate}
              statusText={
                activeView === "streaming"
                  ? t("app.status.libraryOnline")
                  : activeView === "projects"
                    ? t("app.status.projectsOnline")
                    : PAGE_VIEWS.has(activeView)
                      ? t("app.status.pageOnline")
                      : activeView === "world"
                        ? worldStatusText
                        : ghStatusText
              }
              statusVariant={
                isStaticView
                  ? "online"
                  : activeView === "world"
                    ? worldStatusVariant
                    : ghStatusVariant
              }
              isLoading={isStaticView ? false : activeView === "world" ? worldIsBusy : ghIsLoading}
              isRateLimited={isStaticView ? false : activeView === "world" ? false : ghIsRateLimited}
              onRefresh={
                isStaticView ? undefined : activeView === "world" ? refreshWorld : refreshGithub
              }
            />

            {PAGE_VIEWS.has(activeView) ? (
              <PortfolioPages view={activeView} onNavigate={handleNavigate} />
            ) : activeView === "world" ? (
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
                onSelectView={handleNavigate}
              />
            )}
            </Suspense>
          </div>
        )}
      </AnimatePresence>

      {/* Leak + Muza: World mode = floating chat; GitHub mode = inline chat in GitHubDashboardView */}
      {activeView === "world" && (
        <LeakChat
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

      <MascotOverlay />

    </MotionConfig>
  );
}

export default App;
