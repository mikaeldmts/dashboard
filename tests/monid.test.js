import { describe, expect, it, vi } from "vitest";
import {
  buildMonidInput,
  extractMonidItems,
  getMonidIntelligence,
  resetMonidCaches,
  normalizeCompanyItems,
  normalizeMarketItems,
  normalizeProductItems,
  normalizeSocialItems,
  normalizeWeatherItems,
  normalizeWebResults,
  pickDiscoveryResult
} from "../api/_lib/monid.js";

describe("Monid input builder guiado por schema", () => {
  it("mapeia searchTerms/maxItems do tweet scraper do Apify", () => {
    const input = buildMonidInput(
      {
        body: {
          type: "object",
          properties: {
            searchTerms: { type: "array", items: { type: "string" } },
            maxItems: { type: "number" },
            sort: { type: "string", enum: ["Top", "Latest"] }
          }
        }
      },
      { query: "world geopolitics", limit: 5, sort: "top" }
    );

    expect(input).toEqual({
      searchTerms: ["world geopolitics"],
      maxItems: 5,
      sort: "Top"
    });
  });

  it("mapeia query/numResults e parâmetros de localização/clima", () => {
    const search = buildMonidInput(
      {
        body: {
          properties: {
            query: { type: "string" },
            numResults: { type: "integer" },
            language: { type: "string", enum: ["en", "pt"] }
          }
        }
      },
      { query: "global markets", limit: 8, language: "en" }
    );
    expect(search).toEqual({ query: "global markets", numResults: 8, language: "en" });

    const weather = buildMonidInput(
      {
        body: {
          required: ["city"],
          properties: {
            city: { type: "string", description: "City name" },
            latitude: { type: "number" },
            longitude: { type: "number" }
          }
        }
      },
      { query: "Brasília", location: "Brazil", lat: -15.8, lon: -47.9 }
    );
    expect(weather).toEqual({ city: "Brazil", latitude: -15.8, longitude: -47.9 });
  });

  it("preenche campo obrigatório com enum/default quando não há intenção", () => {
    const input = buildMonidInput(
      {
        queryParams: {
          required: ["asset_class", "country"],
          properties: {
            asset_class: { type: "string", enum: ["stocks", "crypto"] },
            country: { type: "string", default: "US" }
          }
        }
      },
      {}
    );
    expect(input).toEqual({ asset_class: "stocks", country: "US" });
  });
});

describe("Monid discovery", () => {
  it("prefere provedor síncrono barato e ignora endpoint com path dinâmico", () => {
    const best = pickDiscoveryResult(
      [
        {
          provider: "apify",
          endpoint: "/apidojo/tweet-scraper",
          description: "Scrape tweets by search terms",
          score: 0.9,
          tags: ["twitter"],
          price: { type: "PER_CALL", amount: { value: 0.05, currency: "USD" } }
        },
        {
          provider: "litescrape",
          endpoint: "/twitter/search",
          description: "Search X posts by keyword",
          score: 0.8,
          tags: ["twitter"],
          price: { type: "PER_CALL", amount: { value: 0.00015, currency: "USD" } }
        },
        {
          provider: "litescrape",
          endpoint: "/users/{id}/posts",
          description: "Twitter posts by user id",
          score: 0.95,
          tags: ["twitter"],
          price: { type: "PER_CALL", amount: { value: 0.00015, currency: "USD" } }
        }
      ],
      { preferredProviders: ["litescrape"], keywords: ["twitter"], limit: 5, maxCostUsd: 0.03 }
    );

    expect(best.provider).toBe("litescrape");
    expect(best.endpoint).toBe("/twitter/search");
  });
});

describe("Monid normalizadores", () => {
  it("extrai itens de formatos variados de output", () => {
    expect(extractMonidItems({ results: [{ title: "A" }] })).toHaveLength(1);
    expect(extractMonidItems({ data: { items: [{ title: "B" }, { title: "C" }] } })).toHaveLength(2);
    expect(extractMonidItems([{ title: "D" }])).toHaveLength(1);
    expect(extractMonidItems({ temperature: 22, city: "London" })).toEqual([
      { temperature: 22, city: "London" }
    ]);
  });

  it("normaliza posts sociais com autor, métricas e URL", () => {
    const items = normalizeSocialItems(
      {
        tweets: [
          {
            id: "123",
            text: "Líderes discutem novo acordo comercial global",
            createdAt: "2026-12-18T10:00:00Z",
            author: { userName: "newsdesk", name: "News Desk" },
            public_metrics: { like_count: 1200, reply_count: 30, retweet_count: 80 },
            url: "https://x.com/newsdesk/status/123"
          }
        ]
      },
      "X / Twitter"
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      platform: "X / Twitter",
      author: "News Desk",
      url: "https://x.com/newsdesk/status/123",
      metrics: { likes: 1200, comments: 30, shares: 80 }
    });
    expect(items[0].engagement).toBe(1500);
  });

  it("normaliza resultados web, produtos, empresas, clima e mercados", () => {
    const web = normalizeWebResults({
      results: [
        {
          title: "Global outlook",
          url: "https://example.com/outlook",
          description: "Análise **econômica** global",
          date: "2026-12-17"
        }
      ]
    });
    expect(web[0]).toMatchObject({
      source: "example.com",
      title: "Global outlook",
      url: "https://example.com/outlook"
    });

    const products = normalizeProductItems(
      {
        results: [
          {
            title: "Gold Bar 1 oz",
            price: "$2,650.00",
            rating: 4.8,
            reviews: 1234,
            url: "https://www.amazon.com/dp/B000"
          }
        ]
      },
      "Amazon"
    );
    expect(products[0]).toMatchObject({
      price: "$2,650.00",
      priceValue: 2650,
      rating: 4.8,
      reviews: 1234
    });

    const companies = normalizeCompanyItems({
      organizations: [
        {
          name: "Orbital AI",
          industry: "Artificial Intelligence",
          estimated_num_employees: 420,
          city: "Austin",
          country: "United States",
          website_url: "orbital.example.com",
          linkedin_url: "https://www.linkedin.com/company/orbital"
        }
      ]
    });
    expect(companies[0]).toMatchObject({
      name: "Orbital AI",
      employees: 420,
      location: "Austin, United States",
      website: "https://orbital.example.com"
    });

    const weather = normalizeWeatherItems({
      location: "Brasília",
      current: { temp_c: 27, condition: { text: "Parcialmente nublado" }, humidity: 62, wind_kph: 14 }
    });
    expect(weather[0]).toMatchObject({
      location: "Brasília",
      temperature: 27,
      unit: "°C",
      condition: "Parcialmente nublado",
      humidity: 62
    });

    const markets = normalizeMarketItems({
      data: [
        { symbol: "^GSPC", name: "S&P 500", price: "6,100.25", change_percent: "0.42%" },
        { symbol: "BTC", name: "Bitcoin", price: 98000, change_percent: -1.5 }
      ]
    });
    expect(markets).toHaveLength(2);
    expect(markets[0]).toMatchObject({ name: "S&P 500", value: 6100.25, changePercent: 0.42 });
    expect(markets[1]).toMatchObject({ value: 98000, changePercent: -1.5 });

    const chains = normalizeMarketItems(
      { data: [{ name: "Ethereum", gecko_id: "ethereum", tvl: 60000000000 }] },
      "blockchain"
    );
    expect(chains[0]).toMatchObject({ kind: "chain", name: "Ethereum", tvl: 60000000000 });
  });
});

describe("Monid desabilitado sem chave", () => {
  it("retorna payload vazio sem chamar a API", async () => {
    const payload = await getMonidIntelligence({ scope: "global", apiKey: "" });
    expect(payload.enabled).toBe(false);
    expect(payload.sections).toEqual([]);
    expect(payload.signals).toEqual([]);
    expect(payload.stats.totalSignals).toBe(0);
  });
});

describe("Monid fluxo completo (discover -> inspect -> run)", () => {
  it("consolida seções, sinais e conectores com fetch simulado", async () => {
    resetMonidCaches();

    const jsonResponse = (payload) => ({
      ok: true,
      status: 200,
      json: async () => payload
    });

    const schemas = {
      "litescrape|/reddit/search": {
        body: {
          properties: {
            query: { type: "string" },
            limit: { type: "number" },
            sort: { type: "string", enum: ["relevance", "top", "new"] }
          }
        }
      },
      "litescrape|/twitter/search": {
        body: { properties: { query: { type: "string" }, limit: { type: "number" } } }
      },
      "firecrawl|/search": {
        body: { properties: { query: { type: "string" }, limit: { type: "number" } } }
      },
      "litescrape|/amazon/search": {
        body: { properties: { query: { type: "string" }, limit: { type: "number" } } }
      },
      "apollo|/mixed_companies/search": {
        body: { properties: { q_keywords: { type: "string" }, per_page: { type: "number" } } }
      },
      "weather-underground|/get_current_weather": {
        body: {
          properties: {
            city: { type: "string", description: "City name" },
            latitude: { type: "number" },
            longitude: { type: "number" }
          }
        }
      },
      "dataforseo|/serp/google-finance-markets": {
        body: {
          properties: {
            location_name: { type: "string" },
            language_code: { type: "string", enum: ["en", "pt"] }
          }
        }
      },
      "defillama|/api/v2/chains": { body: { properties: {} } }
    };

    const outputs = {
      "litescrape|/reddit/search": {
        posts: [
          {
            title: "Debate global no Reddit",
            text: "Discussão sobre comércio internacional",
            author: "analyst",
            created_utc: 1766000000,
            score: 42,
            num_comments: 7,
            permalink: "/r/worldnews/comments/abc/debate/"
          }
        ]
      },
      "litescrape|/twitter/search": {
        tweets: [
          {
            id: "999",
            text: "Líderes anunciam novo acordo energético",
            createdAt: "2026-12-18T09:00:00Z",
            author: { userName: "globaldesk", name: "Global Desk" },
            public_metrics: { like_count: 500, reply_count: 12, retweet_count: 40 },
            url: "https://x.com/globaldesk/status/999"
          }
        ]
      },
      "firecrawl|/search": {
        success: true,
        data: [
          {
            title: "Global markets rally",
            url: "https://news.example.com/markets",
            description: "Stocks rise on technology optimism"
          }
        ]
      },
      "litescrape|/amazon/search": {
        results: [
          {
            title: "1 oz Gold Bar",
            price: "$2,650.00",
            rating: 4.8,
            reviews: 1200,
            url: "https://www.amazon.com/dp/B000"
          }
        ]
      },
      "apollo|/mixed_companies/search": {
        organizations: [
          {
            name: "Orbital AI",
            industry: "Artificial Intelligence",
            estimated_num_employees: 420,
            city: "Austin",
            country: "United States",
            website_url: "orbital.example.com"
          }
        ]
      },
      "weather-underground|/get_current_weather": {
        location: { name: "New York" },
        current: { temp_c: 20, condition: { text: "Clear" }, humidity: 55, wind_kph: 12 }
      },
      "dataforseo|/serp/google-finance-markets": {
        markets: [
          { symbol: "^GSPC", name: "S&P 500", price: 6000, change_percent: 0.5 },
          { symbol: "^IXIC", name: "Nasdaq", price: 20000, change_percent: -0.2 }
        ]
      },
      "defillama|/api/v2/chains": {
        data: [
          { name: "Ethereum", gecko_id: "ethereum", tvl: 60000000000 },
          { name: "Solana", gecko_id: "solana", tvl: 12000000000 }
        ]
      }
    };

    const runCalls = [];
    const fetchMock = vi.fn(async (url, init = {}) => {
      const { pathname } = new URL(url);
      const body = init.body ? JSON.parse(init.body) : {};

      if (pathname === "/v1/discover") {
        const query = String(body.query || "");
        let results = [];
        if (query.includes("X twitter")) {
          results = [
            {
              provider: "litescrape",
              endpoint: "/twitter/search",
              description: "Search X twitter posts by keyword",
              score: 0.9,
              tags: ["twitter"],
              price: { type: "PER_CALL", amount: { value: 0.00015, currency: "USD" } }
            }
          ];
        } else if (query.includes("companies")) {
          results = [
            {
              provider: "apollo",
              endpoint: "/mixed_companies/search",
              description: "Search companies by keyword",
              score: 0.9,
              tags: ["companies"],
              price: { type: "PER_CALL", amount: { value: 0.026, currency: "USD" } }
            }
          ];
        } else if (query.includes("weather")) {
          results = [
            {
              provider: "weather-underground",
              endpoint: "/get_current_weather",
              description: "Current weather conditions by city",
              score: 0.9,
              tags: ["weather"],
              price: { type: "PER_CALL", amount: { value: 0.01, currency: "USD" } }
            }
          ];
        }
        return jsonResponse({ results });
      }

      if (pathname === "/v1/inspect") {
        return jsonResponse(schemas[`${body.provider}|${body.endpoint}`] || {});
      }

      if (pathname === "/v1/run") {
        runCalls.push(body);
        return jsonResponse({
          status: "COMPLETED",
          output: outputs[`${body.provider}|${body.endpoint}`] ?? null,
          providerResponse: { httpStatus: 200 }
        });
      }

      return { ok: false, status: 404, json: async () => null };
    });

    vi.stubGlobal("fetch", fetchMock);
    try {
      const payload = await getMonidIntelligence({ scope: "global", apiKey: "test-key" });

      expect(payload.enabled).toBe(true);
      expect(payload.sections.map((section) => section.id)).toEqual([
        "social",
        "openweb",
        "marketplace",
        "b2b",
        "weather",
        "markets",
        "blockchain"
      ]);

      const social = payload.sections.find((section) => section.id === "social");
      expect(social.items.map((item) => item.platform)).toEqual(
        expect.arrayContaining(["Reddit", "X / Twitter"])
      );

      expect(payload.signals.some((signal) => signal.source === "news.example.com")).toBe(true);
      expect(payload.stats.providers).toEqual(
        expect.arrayContaining([
          "litescrape",
          "firecrawl",
          "apollo",
          "weather-underground",
          "dataforseo",
          "defillama"
        ])
      );

      const weatherCall = runCalls.find(
        (call) => call.endpoint === "/get_current_weather"
      );
      expect(weatherCall.input).toEqual({ city: "New York" });

      expect(fetchMock).toHaveBeenCalled();
      for (const [, init] of fetchMock.mock.calls) {
        expect(init.headers.Authorization).toBe("Bearer test-key");
      }
    } finally {
      vi.unstubAllGlobals();
      resetMonidCaches();
    }
  });
});
