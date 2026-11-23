import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { AccountView } from "./components/AccountView.jsx";
import { Background } from "./components/Background.jsx";
import { ChatWidget } from "./components/ChatWidget.jsx";
import { GitHubDashboardView } from "./components/GitHubDashboardView.jsx";
import { ObtrelloView } from "./components/ObtrelloView.jsx";
import { OverthinkerChat } from "./components/OverthinkerChat.jsx";
import { StreamingView } from "./components/StreamingView.jsx";
import { Topbar } from "./components/Topbar.jsx";
import { WelcomePortal } from "./components/WelcomePortal.jsx";
import { WorldAnalysisView } from "./components/WorldAnalysisView.jsx";
import { useAccount } from "./hooks/useAccount.js";
import { useGithubData } from "./hooks/useGithubData.js";
import { useSkillsAnalysis } from "./hooks/useSkillsAnalysis.js";
import { useWorldIntel } from "./hooks/useWorldIntel.js";
import { startCheckout } from "./lib/billing.js";
import { startPresenceTracking } from "./lib/firebase.js";

const KNOWN_VIEWS = ["welcome", "world", "github", "streaming", "obtrello", "account"];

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
  const [directToken] = useState(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("obtrello");
  });

  const { account, authStatus, accountError, isPremium, refresh: refreshAccount } = useAccount();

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
    ? "Sincronizando..."
    : worldError
      ? "Sinal parcial"
      : selectedCountry
        ? `${selectedCountry.iso2 || "PAÍS"} · Ao vivo`
        : "Planeta · Online";

  const worldStatusVariant = worldIsBusy ? "updating" : worldError ? "offline" : "online";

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

  async function handleUpgrade() {
    if (!account) {
      handleNavigate("account");
      return;
    }
    try {
      await startCheckout();
    } catch {
      handleNavigate("account");
    }
  }

  if (directToken) {
    return (
      <MotionConfig reducedMotion="user">
        <ObtrelloView
          token={directToken}
          account={account}
          authStatus={authStatus}
          onNavigate={handleNavigate}
          onRefresh={refreshAccount}
        />
      </MotionConfig>
    );
  }

  const viewStatusText =
    activeView === "streaming"
      ? "News · Online"
      : activeView === "world"
        ? worldStatusText
        : activeView === "obtrello"
          ? "Obtrello · Sincronizado"
          : activeView === "account"
            ? isPremium
              ? "Plano Premium · Ativo"
              : "Conta · Conectada"
            : ghStatusText;

  const viewStatusVariant =
    activeView === "streaming" || activeView === "obtrello" || activeView === "account"
      ? "online"
      : activeView === "world"
        ? worldStatusVariant
        : ghStatusVariant;

  return (
    <MotionConfig reducedMotion="user">
      {activeView !== "obtrello" && <Background />}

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
              account={account}
              authStatus={authStatus}
              onEnterWorld={() => handleNavigate("world")}
              onEnterGithub={() => handleNavigate("github")}
              onEnterStreaming={() => handleNavigate("streaming")}
              onEnterObtrello={() => handleNavigate("obtrello")}
              onEnterAccount={() => handleNavigate("account")}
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
              account={account}
              authStatus={authStatus}
              onAccount={() => handleNavigate("account")}
              statusText={viewStatusText}
              statusVariant={viewStatusVariant}
              isLoading={
                activeView === "streaming" || activeView === "obtrello" || activeView === "account"
                  ? false
                  : activeView === "world"
                    ? worldIsBusy
                    : ghIsLoading
              }
              isRateLimited={
                activeView === "world" ||
                activeView === "streaming" ||
                activeView === "obtrello" ||
                activeView === "account"
                  ? false
                  : ghIsRateLimited
              }
              onRefresh={
                activeView === "streaming" || activeView === "obtrello" || activeView === "account"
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
                isPremium={isPremium}
                onSubscribe={handleUpgrade}
              />
            ) : activeView === "streaming" ? (
              <StreamingView account={account} />
            ) : activeView === "obtrello" ? (
              <ObtrelloView
                account={account}
                authStatus={authStatus}
                onNavigate={handleNavigate}
                onRefresh={refreshAccount}
              />
            ) : activeView === "account" ? (
              <AccountView
                account={account}
                authStatus={authStatus}
                accountError={accountError}
                onRefresh={refreshAccount}
                onNavigate={handleNavigate}
              />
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

      {activeView !== "account" && <ChatWidget />}
    </MotionConfig>
  );
}

export default App;
