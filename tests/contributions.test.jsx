import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MotionConfig } from "framer-motion";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../api/github.js";
import { GitHubDashboardView } from "../src/components/GitHubDashboardView.jsx";
import { WelcomePortal } from "../src/components/WelcomePortal.jsx";
import { FALLBACK_PROFILE } from "../src/lib/constants.js";
import {
  CONTRIBUTIONS_CACHE_KEY,
  contributionStats,
  shiftIsoDate
} from "../src/lib/contributions.js";
import { writeCacheEntry } from "../src/lib/github.js";
import { LanguageProvider } from "../src/lib/i18n.jsx";

const TOKEN_ENV = ["GITHUB_API_KEY", "GH_PROFILE_PAT", "GITHUB_TOKEN"];

function mockRes() {
  const headers = {};
  return {
    statusCode: 0,
    body: "",
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    end(body) {
      this.body = body ?? "";
      return this;
    },
    header(name) {
      return headers[name.toLowerCase()];
    }
  };
}

function day(date, count, weekday = 0) {
  return {
    date,
    weekday,
    count,
    contributionCount: count,
    contributionLevel: count > 0 ? "FOURTH_QUARTILE" : "NONE",
    color: count > 0 ? "#34d399" : "rgba(255,255,255,0.07)"
  };
}

function calendarPayload(total = 425, days = []) {
  return {
    login: "mikaeldmts",
    totalContributions: total,
    includePrivate: true,
    weeks: [days]
  };
}

function renderPt(ui) {
  return render(
    <LanguageProvider initialLanguage="pt">
      <MotionConfig reducedMotion="always">{ui}</MotionConfig>
    </LanguageProvider>
  );
}

describe("contributionStats", () => {
  const today = "2026-03-10";

  it("keeps yesterday's streak when today is still zero", () => {
    const stats = contributionStats(
      [
        [
          day("2026-03-08", 2),
          day("2026-03-09", 4),
          day(today, 0)
        ]
      ],
      today
    );
    expect(stats.currentStreak).toBe(2);
    expect(stats.bestStreak).toBe(2);
  });

  it("counts today when it already has contributions", () => {
    const stats = contributionStats(
      [[day("2026-03-09", 1), day(today, 3)]],
      today
    );
    expect(stats.currentStreak).toBe(2);
  });

  it("breaks the best streak on a missing day and picks the latest busiest tie", () => {
    const stats = contributionStats(
      [
        [
          day("2026-03-01", 5),
          day("2026-03-02", 1),
          day("2026-03-03", 5),
          day("2026-03-05", 2),
          day("2026-03-08", 5)
        ]
      ],
      today
    );
    expect(stats.bestStreak).toBe(3);
    expect(stats.currentStreak).toBe(0);
    expect(stats.busiest).toEqual({ date: "2026-03-08", count: 5 });
  });

  it("stops the current streak at a calendar gap", () => {
    const stats = contributionStats(
      [[day("2026-03-08", 9), day(today, 2)]],
      today
    );
    expect(stats.currentStreak).toBe(1);
    expect(stats.bestStreak).toBe(1);
  });

  it("returns zeros for an empty calendar", () => {
    expect(contributionStats([], today)).toEqual({
      currentStreak: 0,
      bestStreak: 0,
      busiest: null
    });
    expect(shiftIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("GET /api/github?action=contributions", () => {
  const savedEnv = {};

  beforeEach(() => {
    for (const key of TOKEN_ENV) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of TOKEN_ENV) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    vi.restoreAllMocks();
  });

  function graphqlBody(extraDay = {}) {
    return {
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: 425,
              weeks: [
                {
                  contributionDays: [
                    {
                      date: "2026-03-09",
                      weekday: 1,
                      contributionCount: 4,
                      contributionLevel: "THIRD_QUARTILE",
                      ...extraDay
                    }
                  ]
                }
              ]
            }
          }
        }
      },
      errors: []
    };
  }

  it("returns day counts only, with edge cache, and sends the token when present", async () => {
    process.env.GITHUB_TOKEN = "ghp_test_secret_token";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify(
          graphqlBody({
            repository: { name: "secret-private-repo", nameWithOwner: "mikaeldmts/secret-private-repo" }
          })
        ),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = mockRes();
    await handler({ method: "GET", url: "/api/github?action=contributions", headers: {} }, res);

    expect(res.statusCode).toBe(200);
    expect(res.header("cache-control")).toContain("s-maxage=14400");
    expect(res.header("cache-control")).toContain("stale-while-revalidate=86400");
    expect(res.header("cdn-cache-control")).toBe(res.header("cache-control"));

    const sent = fetchSpy.mock.calls[0];
    expect(String(sent[0])).toBe("https://api.github.com/graphql");
    expect(sent[1].headers.Authorization).toBe("Bearer ghp_test_secret_token");
    expect(sent[1].body).not.toMatch(/repository|nameWithOwner/i);

    const body = JSON.parse(res.body);
    expect(body.totalContributions).toBe(425);
    expect(body.includePrivate).toBe(true);
    expect(body.weeks[0][0]).toEqual({
      date: "2026-03-09",
      count: 4,
      level: "THIRD_QUARTILE",
      color: "rgba(52,211,153,0.74)",
      weekday: 1
    });
    expect(res.body).not.toContain("secret-private-repo");
    expect(res.body).not.toContain("ghp_test_secret_token");
  });

  it("omits the token when none is configured and does not cache failures", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("nope", { status: 502 })
    );
    const res = mockRes();
    await handler({ method: "GET", url: "/?action=contributions", headers: {} }, res);

    expect(fetchSpy.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(res.statusCode).toBe(502);
    expect(res.header("cache-control")).toBe("no-store");
    expect(res.header("cdn-cache-control")).toBeUndefined();
    expect(JSON.parse(res.body).error).toBeTruthy();
  });

  it("rejects a GraphQL error payload and still proxies a plain REST path", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (String(url).includes("/graphql")) {
        return new Response(
          JSON.stringify({
            data: { user: { contributionsCollection: { contributionCalendar: null } } },
            errors: [{ message: "hidden" }]
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ login: "mikaeldmts" }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    });

    const failed = mockRes();
    await handler({ method: "GET", url: "/api/github?action=contributions", headers: {} }, failed);
    expect(failed.statusCode).toBe(502);
    expect(failed.header("cache-control")).toBe("no-store");

    const proxied = mockRes();
    await handler(
      { method: "GET", url: "/api/github?path=/users/mikaeldmts", headers: {} },
      proxied
    );
    expect(proxied.statusCode).toBe(200);
    expect(proxied.header("cache-control")).toBe("no-store");
    expect(JSON.parse(proxied.body).login).toBe("mikaeldmts");
    expect(String(fetchSpy.mock.calls.at(-1)[0])).toBe("https://api.github.com/users/mikaeldmts");

    const denied = mockRes();
    await handler({ method: "POST", url: "/api/github?action=contributions", headers: {} }, denied);
    expect(denied.statusCode).toBe(405);
  });
});

describe("contributions card on both screens", () => {
  const today = new Date().toISOString().slice(0, 10);

  function sampleDays() {
    return [
      day(shiftIsoDate(today, -2), 2, 0),
      day(shiftIsoDate(today, -1), 9, 1),
      day(today, 1, 2)
    ];
  }

  beforeEach(() => {
    localStorage.clear();
  });

  it("shows the API total on the welcome band and the github dashboard", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      const href = String(url);
      if (href.includes("action=contributions")) {
        return new Response(JSON.stringify(calendarPayload(425, sampleDays())), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });

    const { unmount } = renderPt(<WelcomePortal />);
    expect(await screen.findByText("425")).toBeInTheDocument();
    expect(screen.getByText("contribuições no último ano")).toBeInTheDocument();
    const band = screen.getByRole("region", { name: "Contribuições do GitHub no último ano" });
    expect(band).toHaveClass("contrib-band");
    expect(screen.queryByText("Sequência atual")).not.toBeInTheDocument();
    expect(screen.getByText("Menos")).toBeInTheDocument();
    expect(screen.getByText("Mais")).toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByRole("button", { name: /1 contribuição/ }));
    expect(screen.getByText(/1 contribuição/)).toBeInTheDocument();
    unmount();

    renderPt(
      <GitHubDashboardView
        profile={FALLBACK_PROFILE}
        repos={[]}
        skills={[]}
        languages={[]}
        totalLanguagesCount={0}
        totalBytes={0}
        hasReposData={false}
        isLoading={false}
      />
    );

    expect(await screen.findByText("425")).toBeInTheDocument();
    const card = screen.getByRole("region", { name: "Contribuições do GitHub no último ano" });
    expect(card).toHaveClass("contrib-card");
    expect(screen.getByText("Sequência atual")).toBeInTheDocument();
    expect(screen.getByText("Melhor sequência")).toBeInTheDocument();
    expect(screen.getByText("Dia mais ativo")).toBeInTheDocument();
    expect(screen.getAllByText("3 dias").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/· 9/)).toBeInTheDocument();
  });

  it("keeps the last cached total when GitHub fails and hides the card with no cache", async () => {
    writeCacheEntry(CONTRIBUTIONS_CACHE_KEY, calendarPayload(425, sampleDays()), null);
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));

    renderPt(<WelcomePortal />);
    expect(await screen.findByText("425")).toBeInTheDocument();
    expect(screen.getByText("contribuições no último ano")).toBeInTheDocument();

    localStorage.clear();
    const { unmount } = render(
      <MotionConfig reducedMotion="always">
        <GitHubDashboardView
          profile={FALLBACK_PROFILE}
          repos={[]}
          skills={[]}
          languages={[]}
          hasReposData
          isLoading={false}
        />
      </MotionConfig>
    );
    await waitFor(() => {
      expect(screen.queryByText("contributions in the last year")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("region", { name: /contributions in the last year/i })).not.toBeInTheDocument();
    unmount();
  });
});
