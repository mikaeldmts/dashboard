import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Background } from "./components/Background.jsx";
import { OpeningGate } from "./components/OpeningGate.jsx";
import { ErrorBoundary, ViewLoading } from "./components/ErrorBoundary.jsx";
import { useGithubData } from "./hooks/useGithubData.js";
import { useSkillsAnalysis } from "./hooks/useSkillsAnalysis.js";
import { useWorldIntel } from "./hooks/useWorldIntel.js";
import { startPresenceTracking } from "./lib/firebase.js";
import { useI18n } from "./lib/i18n.jsx";
import { applyViewMeta } from "./lib/viewMeta.js";

const GitHubDashboardView = lazy(() => import("./components/GitHubDashboardView.jsx"));
const ProjectsView = lazy(() => import("./components/ProjectsView.jsx"));
const StreamingView = lazy(() => import("./components/StreamingView.jsx"));
const PortfolioPages = lazy(() => import("./components/PortfolioPages.jsx"));
const Topbar = lazy(() => import("./components/Topbar.jsx"));
const WorldAnalysisView = lazy(() => import("./components/WorldAnalysisView.jsx"));
const WelcomePortal = lazy(() => import("./components/WelcomePortal.jsx"));
const LeakChat = lazy(() => import("./components/LeakChat.jsx"));
const MotionRoot = lazy(() => import("./components/MotionRoot.jsx"));
const MascotOverlay = lazy(() =>
  import("./components/MascotCameo.jsx").then((mod) => ({ default: mod.MascotOverlay }))
);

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

  const isGate = activeView === "gate";
  const usesGithub = activeView === "welcome" || activeView === "github";
  const usesWorld = activeView === "world";
  const presenceActive = !isGate;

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

  // Meta por view e idioma: título, descrição, OG, Twitter e canonical.
  useEffect(() => {
    applyViewMeta(activeView, lang);
  }, [activeView, lang]);

  // Presença em tempo real: só começa depois do Entrar, nunca na porta.
  useEffect(() => {
    if (!presenceActive) return undefined;
    const stopTracking = startPresenceTracking();
    return typeof stopTracking === "function" ? stopTracking : undefined;
  }, [presenceActive]);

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
  } = useGithubData(undefined, { enabled: usesGithub });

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
  } = useWorldIntel({ enabled: usesWorld });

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

  const errorProps = {
    title: t("core.viewErrorTitle"),
    body: t("core.viewErrorBody"),
    retry: t("core.viewRetry")
  };

  return (
    <>
      <Background particles={!isGate} />

      {isGate ? (
        <OpeningGate
          key="opening-gate"
          onEnter={() => handleNavigate("welcome")}
          onNavigate={handleNavigate}
        />
      ) : (
        <Suspense fallback={<ViewLoading label={t("core.loading")} />}>
          <MotionRoot>
            {activeView === "welcome" ? (
              <div key="welcome-portal" className="view-shell">
                <ErrorBoundary key="welcome-portal-error" {...errorProps}>
                  <Suspense fallback={<ViewLoading label={t("core.loading")} />}>
                    <WelcomePortal
                      profile={profile}
                      onEnterGithub={() => handleNavigate("github")}
                      onEnterProjects={() => handleNavigate("projects")}
                      onEnterStreaming={() => handleNavigate("streaming")}
                      onNavigate={handleNavigate}
                    />
                  </Suspense>
                </ErrorBoundary>
              </div>
            ) : (
              <div key={`suite-${activeView}`} className="view-shell">
                <ErrorBoundary key={`suite-error-${activeView}`} {...errorProps}>
                  <Suspense fallback={<ViewLoading label={t("core.loading")} />}>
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
                </ErrorBoundary>
              </div>
            )}

            {activeView === "world" && (
              <ErrorBoundary key="leak-chat-error" {...errorProps}>
                <Suspense fallback={null}>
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
                </Suspense>
              </ErrorBoundary>
            )}

            <Suspense fallback={null}>
              <MascotOverlay enabled />
            </Suspense>
          </MotionRoot>
        </Suspense>
      )}
    </>
  );
}

export default App;
