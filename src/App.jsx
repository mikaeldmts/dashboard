import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Background } from "./components/Background.jsx";
import { ChatWidget } from "./components/ChatWidget.jsx";
import { FlightRadarView } from "./components/FlightRadarView.jsx";
import { GitHubDashboardView } from "./components/GitHubDashboardView.jsx";
import { OverthinkerChat } from "./components/OverthinkerChat.jsx";
import { StreamingView } from "./components/StreamingView.jsx";
import { Topbar } from "./components/Topbar.jsx";
import { WelcomePortal } from "./components/WelcomePortal.jsx";
import { WorldAnalysisView } from "./components/WorldAnalysisView.jsx";
import { useFlights } from "./hooks/useFlights.js";
import { useGithubData } from "./hooks/useGithubData.js";
import { useSkillsAnalysis } from "./hooks/useSkillsAnalysis.js";
import { useWorldIntel } from "./hooks/useWorldIntel.js";
import { startPresenceTracking } from "./lib/firebase.js";

const KNOWN_VIEWS = ["welcome", "world", "flights", "github", "streaming"];
const FLIGHT_VIEWS = ["welcome", "world", "flights"];

function resolveInitialView() {
  if (typeof window === "undefined") return "welcome";
  const params = new URLSearchParams(window.location.search);
  if (params.get("post")) return "streaming";
  const view = params.get("view");
  return KNOWN_VIEWS.includes(view) ? view : "welcome";
}

function syncLocation(view) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (view === "welcome") {
    url.search = "";
  } else {
    url.searchParams.set("view", view);
    url.searchParams.delete("post");
  }
  window.history.pushState({ view }, "", url);
}

export function App() {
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

  const flights = useFlights({ enabled: FLIGHT_VIEWS.includes(activeView) });

  const isColdSkillsLoading = ghIsLoading && !hasReposData;

  const worldStatusText = worldIsBusy
    ? "Sincronizando..."
    : worldError
      ? "Sinal parcial"
      : selectedCountry
        ? `${selectedCountry.iso2 || "PAÍS"} · Ao vivo`
        : "Planeta · Online";

  const worldStatusVariant = worldIsBusy
    ? "updating"
    : worldError
      ? "offline"
      : "online";

  const flightsStatusText = flights.isLoading && !flights.fetchedAt
    ? "Sincronizando voos..."
    : flights.fetchedAt
      ? `${flights.aircraft.length.toLocaleString("pt-BR")} aeronaves · ${
          flights.status === "live" ? "ao vivo" : flights.status === "unavailable" ? "indisponível" : "adiado"
        }`
      : "Fonte de voos offline";

  const flightsStatusVariant =
    flights.status === "live" && !flights.isStale
      ? "online"
      : flights.fetchedAt
        ? "updating"
        : "offline";

  // Minimal world context snapshot passed to Overthinker (World view mode only)
  const worldSnapshot = useMemo(() => {
    if (activeView !== "world") return null;
    const src = activeIntel || globalData;
    if (!src) return null;
    return {
      scope: selectedCountry ? selectedCountry.namePt : "Global",
      tensionIndex: src.tensionIndex,
      statusLabel: src.statusLabel,
      executiveBrief: src.executiveBrief,
      topPredictions: (src.predictions || []).map((p) => ({
        horizon: p.horizon,
        title: p.title,
        probability: p.probability
      }))
    };
  }, [activeIntel, globalData, selectedCountry, activeView]);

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
        {activeView === "welcome" ? (
          <motion.div
            key="welcome-portal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <WelcomePortal
              onEnterWorld={() => handleNavigate("world")}
              onEnterFlights={() => handleNavigate("flights")}
              onEnterGithub={() => handleNavigate("github")}
              onEnterStreaming={() => handleNavigate("streaming")}
              flights={flights}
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
                  ? "Biblioteca · Online"
                  : activeView === "world"
                    ? worldStatusText
                    : activeView === "flights"
                      ? flightsStatusText
                      : ghStatusText
              }
              statusVariant={
                activeView === "streaming"
                  ? "online"
                  : activeView === "world"
                    ? worldStatusVariant
                    : activeView === "flights"
                      ? flightsStatusVariant
                      : ghStatusVariant
              }
              isLoading={
                activeView === "streaming"
                  ? false
                  : activeView === "world"
                    ? worldIsBusy
                    : activeView === "flights"
                      ? flights.isLoading
                      : ghIsLoading
              }
              isRateLimited={
                activeView === "world" || activeView === "streaming" || activeView === "flights"
                  ? false
                  : ghIsRateLimited
              }
              onRefresh={
                activeView === "streaming"
                  ? undefined
                  : activeView === "world"
                    ? refreshWorld
                    : activeView === "flights"
                      ? flights.refresh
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
                flights={flights}
                onOpenFlights={() => handleNavigate("flights")}
              />
            ) : activeView === "flights" ? (
              <FlightRadarView flights={flights} />
            ) : activeView === "streaming" ? (
              <StreamingView />
            ) : (
              <GitHubDashboardView
                profile={profile}
                repos={repos}
                syncedAt={syncedAt}
                error={ghError}
                isLoading={ghIsLoading}
                hasReposData={hasReposData}
                skills={isColdSkillsLoading ? [] : skills}
                skillsCountNote={isColdSkillsLoading ? "Aguardando análise..." : skillsCountNote}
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

      {/* Overthinker: World mode = world analyst; GitHub mode = inline chat; Flight Radar = painel sempre aberto na própria página */}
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

      <ChatWidget />
    </MotionConfig>
  );
}

export default App;
