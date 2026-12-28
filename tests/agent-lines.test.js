// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../api/agent-lines.js";
import { resetRateLimits } from "../api/_lib/http.js";
import {
  BATCH_SIZE,
  CACHE_TTL_MS,
  FAILURE_COOLDOWN_MS,
  GENERATION_LIMIT,
  MIN_VALID_LINES,
  clearAgentLinesBatchCache,
  generateAgentLines,
  getAgentLinesBatch,
  getCachedAgentLines,
  normalizeGeneratedLines,
  resetAgentLinesCache
} from "../api/_lib/agentLines.js";
import {
  AGENT_LINES_CLIENT_TTL_MS,
  AGENT_LINES_RETRY_MS,
  createAgentLinesDeck
} from "../src/lib/agentLinesDeck.js";

function groqReply(lines) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      choices: [{ message: { content: JSON.stringify({ lines }) } }]
    })
  };
}

function makeLines(count, prefix = "Fala gerada") {
  return Array.from({ length: count }, (_, index) => `${prefix} número ${index + 1}: eu deixei isso pronto para você.`);
}

function makeReq({ method = "GET", url = "/api/agent-lines?lang=pt", ip = "203.0.113.7" } = {}) {
  return {
    method,
    url,
    headers: { "x-forwarded-for": ip }
  };
}

function makeRes() {
  const headers = {};
  let raw = "";
  return {
    statusCode: 200,
    setHeader(name, value) {
      headers[name.toLowerCase()] = String(value);
    },
    end(chunk = "") {
      raw += chunk;
    },
    getHeader(name) {
      return headers[name.toLowerCase()];
    },
    get body() {
      return JSON.parse(raw);
    }
  };
}

describe("Lote de falas do agente (servidor)", () => {
  const originalKey = process.env.GROQ_API_KEY;
  const originalModel = process.env.GROQ_MODEL;

  beforeEach(() => {
    resetAgentLinesCache();
    resetRateLimits();
    process.env.GROQ_API_KEY = "test-groq-key";
    delete process.env.GROQ_MODEL;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetAgentLinesCache();
    if (originalKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.GROQ_MODEL;
    else process.env.GROQ_MODEL = originalModel;
  });

  it("limpa e valida o lote: tira cercas, duplicatas, texto banido e tamanho inválido", () => {
    const raw = {
      lines: [
        '"Eu deixei o 6Point pronto para você."',
        "Eu deixei o 6Point pronto para você.",
        "Curta",
        "A agente do Mikael disse para clicar em My Projects e ver tudo.",
        "NB Professional é o melhor lugar para o seu projeto hoje.",
        "Meus projetos demo estão online: vale dar uma olhada no meu observatório.",
        "x".repeat(200)
      ]
    };
    const lines = normalizeGeneratedLines(raw);
    expect(lines).toEqual([
      "Eu deixei o 6Point pronto para você.",
      "Meus projetos demo estão online: vale dar uma olhada no meu observatório."
    ]);
  });

  it("gera o lote inteiro em uma única chamada lógica à Groq", async () => {
    const lines = makeLines(BATCH_SIZE);
    const fetchMock = vi.fn().mockResolvedValue(groqReply(lines));
    vi.stubGlobal("fetch", fetchMock);

    const batch = await generateAgentLines("pt");
    expect(batch).toHaveLength(BATCH_SIZE);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer test-groq-key");
    const payload = JSON.parse(init.body);
    expect(payload.messages[0].content).toMatch(/primeira pessoa/i);
    expect(payload.messages[0].content).toMatch(/Não cite NB Professional/);
    expect(payload.messages[1].content).toContain(`exatamente ${BATCH_SIZE}`);
    expect(payload.model).toBeTruthy();
  });

  it("pede o lote em inglês quando o idioma ativo é en", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(makeLines(BATCH_SIZE, "Generated line")));
    vi.stubGlobal("fetch", fetchMock);

    await generateAgentLines("en");
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(payload.messages[1].content).toMatch(/Generate 24 different lines in English/);
  });

  it("falha da Groq (erro, limite ou demora) devolve lista vazia sem lançar erro", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("429 rate limit"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateAgentLines("pt")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("lote incompleto abaixo do mínimo é rejeitado e cai nos textos fixos", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(groqReply(makeLines(MIN_VALID_LINES - 1)));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateAgentLines("pt")).resolves.toEqual([]);
  });

  it("cacheia o lote por 6 horas: visitantes diferentes não chamam a Groq de novo", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(makeLines(BATCH_SIZE)));
    vi.stubGlobal("fetch", fetchMock);
    const now = 1_000_000;

    const first = await getAgentLinesBatch("pt", { now });
    const second = await getAgentLinesBatch("pt", { now: now + 60_000 });
    expect(first.generated).toBe(true);
    expect(second.generated).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.lines).toEqual(first.lines);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(CACHE_TTL_MS).toBe(6 * 60 * 60 * 1000);
    expect(first.expiresAt).toBe(now + CACHE_TTL_MS);

    const expired = await getAgentLinesBatch("pt", { now: now + CACHE_TTL_MS + 1 });
    expect(expired.generated).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(getCachedAgentLines("pt", now + CACHE_TTL_MS + 1)).not.toBeNull();
  });

  it("handler GET devolve 200 com lote, cache CDN de 6h e nunca expõe a chave", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(makeLines(BATCH_SIZE)));
    vi.stubGlobal("fetch", fetchMock);

    const res = makeRes();
    await handler(makeReq({ url: "/api/agent-lines?lang=pt" }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body.lines).toHaveLength(BATCH_SIZE);
    expect(res.body.count).toBe(BATCH_SIZE);
    expect(res.getHeader("cache-control")).toBe(
      "public, s-maxage=21600, stale-while-revalidate=43200"
    );
    expect(JSON.stringify(res.body)).not.toContain("test-groq-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const resCached = makeRes();
    await handler(makeReq({ url: "/api/agent-lines?lang=pt", ip: "198.51.100.9" }), resCached);
    expect(resCached.statusCode).toBe(200);
    expect(resCached.body.cached).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("handler devolve 503 sem cache quando a Groq falha (front cai nos textos fixos)", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("timeout"));
    vi.stubGlobal("fetch", fetchMock);

    const res = makeRes();
    await handler(makeReq({ url: "/api/agent-lines?lang=en", ip: "192.0.2.10" }), res);
    expect(res.statusCode).toBe(503);
    expect(res.getHeader("cache-control")).toBe("no-store, max-age=0");
    expect(res.body.error).toBeTruthy();
    expect(res.body.lines).toBeUndefined();
  });

  it("handler recusa métodos diferentes de GET", async () => {
    const res = makeRes();
    await handler(makeReq({ method: "POST" }), res);
    expect(res.statusCode).toBe(405);
    expect(res.getHeader("allow")).toBe("GET");
  });

  it("limita o IP e não chama a Groq de novo nem expõe a chave", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(makeLines(BATCH_SIZE)));
    vi.stubGlobal("fetch", fetchMock);
    const ip = "198.51.100.77";

    for (let index = 0; index < 8; index += 1) {
      const res = makeRes();
      await handler(makeReq({ ip }), res);
      expect(res.statusCode).toBe(200);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const blocked = makeRes();
    await handler(makeReq({ ip }), blocked);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.getHeader("cache-control")).toBe("no-store, max-age=0");
    expect(blocked.body.lines).toBeUndefined();
    expect(JSON.stringify(blocked.body)).not.toContain("test-groq-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("segura a geração por instância mesmo com IPs diferentes e cache frio", async () => {
    const fetchMock = vi.fn().mockResolvedValue(groqReply(makeLines(BATCH_SIZE)));
    vi.stubGlobal("fetch", fetchMock);

    for (let index = 0; index < GENERATION_LIMIT; index += 1) {
      clearAgentLinesBatchCache();
      const res = makeRes();
      await handler(makeReq({ ip: `203.0.113.${index + 20}` }), res);
      expect(res.statusCode).toBe(200);
    }
    expect(fetchMock).toHaveBeenCalledTimes(GENERATION_LIMIT);

    clearAgentLinesBatchCache();
    const blocked = makeRes();
    await handler(makeReq({ ip: "203.0.113.200" }), blocked);
    expect(blocked.statusCode).toBe(503);
    expect(blocked.getHeader("cache-control")).toBe("no-store, max-age=0");
    expect(fetchMock).toHaveBeenCalledTimes(GENERATION_LIMIT);
    expect(JSON.stringify(blocked.body)).not.toContain("test-groq-key");
  });

  it("não martela a Groq enquanto a falha ainda está em cooldown", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("timeout"));
    vi.stubGlobal("fetch", fetchMock);

    const first = makeRes();
    await handler(makeReq({ ip: "192.0.2.21" }), first);
    expect(first.statusCode).toBe(503);
    const callsAfterFailure = fetchMock.mock.calls.length;
    expect(callsAfterFailure).toBeGreaterThan(0);

    const second = makeRes();
    await handler(makeReq({ ip: "192.0.2.22" }), second);
    expect(second.statusCode).toBe(503);
    expect(second.getHeader("cache-control")).toBe("no-store, max-age=0");
    expect(fetchMock.mock.calls.length).toBe(callsAfterFailure);
    expect(FAILURE_COOLDOWN_MS).toBeGreaterThan(0);
  });

  it("deduplica chamadas simultâneas do mesmo idioma numa única ida à Groq", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const fetchMock = vi.fn(() => gate.then(() => groqReply(makeLines(BATCH_SIZE))));
    vi.stubGlobal("fetch", fetchMock);

    const pending = Promise.all([getAgentLinesBatch("pt"), getAgentLinesBatch("pt")]);
    release();
    const [first, second] = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.lines).toEqual(second.lines);
    expect(first.generated).toBe(true);
    expect(second.generated).toBe(true);
  });
});

describe("Baralho local de falas (front)", () => {
  function memoryStorage() {
    const data = new Map();
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, value),
      removeItem: (key) => data.delete(key)
    };
  }

  it("consome o lote sem nova chamada até acabar e só então busca outro lote", async () => {
    const batches = [makeLines(4, "Lote A"), makeLines(4, "Lote B")];
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ lines: batches.shift() })
    }));
    let now = 50_000;
    const deck = createAgentLinesDeck({
      lang: "pt",
      fetchImpl,
      storage: memoryStorage(),
      now: () => now
    });

    await deck.prefetch();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/agent-lines?lang=pt");

    const first = deck.take();
    now += 20_000;
    const second = deck.take();
    now += 20_000;
    const third = deck.take();
    expect([first, second, third]).toEqual([
      "Lote A número 1: eu deixei isso pronto para você.",
      "Lote A número 2: eu deixei isso pronto para você.",
      "Lote A número 3: eu deixei isso pronto para você."
    ]);
    // As três primeiras falas não disparam nova chamada: o lote ainda tem uma.
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    // A quarta (última) esgota o lote e só então pede o próximo.
    now += 20_000;
    expect(deck.take()).toBe("Lote A número 4: eu deixei isso pronto para você.");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    await deck.prefetch();
    expect(deck.take()).toBe("Lote B número 1: eu deixei isso pronto para você.");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("guarda o lote e o cursor no localStorage com validade de 3 horas", async () => {
    const storage = memoryStorage();
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ lines: makeLines(5) })
    }));
    let now = 1_000_000;
    const deck = createAgentLinesDeck({ lang: "en", fetchImpl, storage, now: () => now });
    await deck.prefetch();
    deck.take();
    deck.take();

    const stored = JSON.parse(storage.getItem("datazeromi.agentLines.v1.en"));
    expect(stored.lang).toBe("en");
    expect(stored.cursor).toBe(2);
    expect(stored.lines).toHaveLength(5);
    expect(stored.expiresAt).toBe(now + AGENT_LINES_CLIENT_TTL_MS);

    // Outra visita (nova instância) continua do cursor salvo sem chamar a API.
    const secondVisit = createAgentLinesDeck({ lang: "en", fetchImpl, storage, now: () => now });
    expect(secondVisit.take()).toBe("Fala gerada número 3: eu deixei isso pronto para você.");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(AGENT_LINES_CLIENT_TTL_MS).toBe(3 * 60 * 60 * 1000);

    // Depois da validade, o lote expirado é descartado e um novo é buscado.
    now += AGENT_LINES_CLIENT_TTL_MS + 1;
    deck.take();
    await Promise.resolve();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("falha na API devolve null (textos fixos) e respeita a espera antes de tentar de novo", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    let now = 10_000;
    const deck = createAgentLinesDeck({
      lang: "pt",
      fetchImpl,
      storage: memoryStorage(),
      now: () => now
    });

    await expect(deck.prefetch()).resolves.toBeNull();
    expect(deck.take()).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    // Dentro da janela de espera (60 s), não insiste na API.
    now += 30_000;
    expect(deck.take()).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(AGENT_LINES_RETRY_MS).toBe(60_000);

    now += AGENT_LINES_RETRY_MS;
    await deck.prefetch();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("resposta 503 ou lote curto demais cai nos textos fixos sem quebrar", async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 503 }));
    const deck = createAgentLinesDeck({
      lang: "pt",
      fetchImpl,
      storage: memoryStorage(),
      now: () => 1
    });
    await expect(deck.prefetch()).resolves.toBeNull();
    expect(deck.take()).toBeNull();
  });
});
