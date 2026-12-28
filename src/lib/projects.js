import { ExternalLink, Globe2, Layers, Sparkles } from "lucide-react";

// Demonstrações online e o observatório. A mesma lista alimenta a página
// dedicada My Projects e a lista rápida do menu hamburguer, em português e inglês.
const PROJECT_DEFINITIONS = [
  {
    id: "world",
    name: "Realtime World Analysis",
    Icon: Globe2,
    action: { type: "view", view: "world" },
    tech: ["React 19", "Vite", "d3-geo", "USGS", "NASA EONET", "World Bank", "Groq AI", "Vercel"]
  },
  {
    id: "6point",
    name: "6Point",
    Icon: Layers,
    action: {
      type: "href",
      href: "https://6point.vercel.app",
      host: "6point.vercel.app"
    }
  },
  {
    id: "ferreraz",
    name: "Toca do Coelho",
    Icon: Layers,
    action: {
      type: "href",
      href: "https://tocadocoelho.vercel.app",
      host: "tocadocoelho.vercel.app"
    }
  },
  {
    id: "saas-myagent",
    name: "Leak & Muza",
    Icon: Sparkles,
    action: {
      type: "href",
      href: "https://myagent-mikael.vercel.app/",
      host: "myagent-mikael.vercel.app"
    },
    tech: ["JavaScript", "Vite", "Node.js", "Neon PostgreSQL", "Neon Auth", "Groq AI", "API v1", "Vercel"]
  }
];

const PROJECT_COPY = {
  pt: {
    world: {
      kicker: "OBSERVATÓRIO INTERATIVO · DENTRO DESTE PORTFÓLIO",
      subtitle: "Problema: acompanhar o mundo em um só lugar — globo 3D, eventos ao vivo e previsões com IA",
      description:
        "Problema: dados globais chegam espalhados em várias fontes, sem contexto e sem leitura em português. Solução: o Realtime World Analysis é um observatório em tempo real que vive dentro deste dashboard/portfólio (datazeromi), aberto na página ?view=world. Num globo 3D com 177 países clicáveis, ele reúne notícias do Google Notícias RSS, sensores sísmicos da USGS, eventos naturais da NASA EONET, séries macroeconômicas do Banco Mundial e, quando configurada, a API Monid. A síntese, os destaques e três cenários são gerados pela Groq API em JSON, com leitura local de reserva, e o Leak no modo World analisa o painel comigo. No código, a interface é React 19 com Vite e JavaScript; o globo usa d3-geo, topojson-client e world-atlas; as funções serverless ficam em /api na Vercel.",
      highlights: [
        "Vive dentro do meu dashboard/portfólio, com globo 3D de 177 países clicáveis e busca por país",
        "Feeds ao vivo, sismos USGS, NASA EONET, Banco Mundial e API Monid",
        "Leak modo World, previsões Groq AI e relatório em PDF"
      ],
      stack: [
        {
          name: "React 19 + Vite 7",
          role: "Monta a interface do observatório, o globo, os gráficos e o relatório."
        },
        {
          name: "JavaScript (ESM e JSX)",
          role: "Linguagem do front-end e das funções serverless em /api."
        },
        {
          name: "d3-geo + topojson-client + world-atlas",
          role: "Desenha o globo 3D e os contornos dos 177 países clicáveis."
        },
        {
          name: "Framer Motion",
          role: "Anima a entrada dos painéis e as transições da página."
        },
        {
          name: "Google Notícias RSS",
          role: "Alimenta as manchetes em português e em inglês, classificadas por domínio."
        },
        {
          name: "USGS",
          role: "Fornece o feed diário de terremotos de magnitude 4.5 ou mais."
        },
        {
          name: "NASA EONET",
          role: "Fornece os eventos naturais abertos no planeta."
        },
        {
          name: "Banco Mundial (World Bank API)",
          role: "Traz crescimento do PIB, inflação, população e usuários de internet por país."
        },
        {
          name: "Groq API",
          role: "Gera a síntese, os destaques e os cenários em JSON e responde no chat do Leak."
        },
        {
          name: "API Monid (opcional)",
          role: "Acrescenta sinais de redes, web aberta, mercados e outras fontes quando a chave está configurada."
        },
        {
          name: "Vercel (funções serverless)",
          role: "Hospeda o site e executa /api/world-intel, que busca as fontes em paralelo."
        }
      ],
      tech: ["React 19", "Vite", "d3-geo", "USGS", "NASA EONET", "World Bank", "Groq AI", "Vercel"],
      actionLabel: "Abrir observatório"
    },
    "6point": {
      kicker: "PRODUTO DEMO ONLINE",
      subtitle: "Demo online do 6Point, construída com agentes de IA, aberta em uma nova aba",
      description:
        "Problema: chats de IA costumam esquecer o contexto e recomeçar do zero. Solução: o 6Point é uma demonstração online, construída com agentes de IA, de um segundo cérebro com IA que guarda memórias de longo prazo, organiza os assuntos por sentimento, ajuda com contas a pagar e a receber, prazos e metas, e tem modo voz e bot no Telegram. No código, é um app Next.js 16 com React 19 e TypeScript, renderizado no servidor, com rotas de API próprias, banco e autenticação no Supabase, grafos 3D em three.js e react-force-graph-3d, voz nativa no Android via Capacitor, cobrança pelo Mercado Pago, e-mails pelo Resend e uma cadeia de modelos no Vercel AI SDK com Groq, Google Gemini e Cloudflare Workers AI.",
      highlights: [
        "Demo online publicada na web, construída com agentes de IA",
        "Acesso direto pelo navegador",
        "Abre em nova aba"
      ],
      stack: [
        {
          name: "TypeScript",
          role: "Linguagem do app Next.js, dos componentes e das rotas de API."
        },
        {
          name: "Next.js 16 (App Router) + React 19",
          role: "Faz a interface, a renderização no servidor, as rotas de API e o proxy de sessão."
        },
        {
          name: "Tailwind CSS 4",
          role: "Estiliza a interface do app."
        },
        {
          name: "Vercel AI SDK + Groq, Google Gemini e Cloudflare Workers AI",
          role: "Cadeia de provedores de IA com fallback quando um limite ou cota estoura."
        },
        {
          name: "Supabase (PostgreSQL + Auth)",
          role: "Guarda o mapa neural, a agenda e as contas, e cuida do login e da sessão."
        },
        {
          name: "three.js + react-force-graph-3d",
          role: "Desenha o grafo 3D dos nós e conexões do mapa neural."
        },
        {
          name: "Capacitor (Android)",
          role: "Shell nativo que carrega a versão web e dá acesso a voz e notificações locais no aparelho."
        },
        {
          name: "Telegram Bot API",
          role: "Leva o bot e os lembretes da agenda para o Telegram."
        },
        {
          name: "Mercado Pago",
          role: "Processa assinaturas e pagamentos com checkout e webhook."
        },
        {
          name: "Resend",
          role: "Envia e-mails de cadastro, confirmação e redefinição de senha."
        },
        {
          name: "web-push (VAPID)",
          role: "Envia notificações push no navegador."
        },
        {
          name: "Zod",
          role: "Valida os dados de entrada das ferramentas do agente."
        },
        {
          name: "Vercel",
          role: "Hospeda o app e faz o deploy."
        }
      ],
      tech: [
        "TypeScript",
        "Next.js",
        "React",
        "Tailwind CSS",
        "Supabase",
        "Vercel AI SDK",
        "three.js",
        "Capacitor",
        "Telegram Bot API",
        "Mercado Pago",
        "Resend",
        "Vercel"
      ],
      actionLabel: "Abrir 6Point"
    },
    ferreraz: {
      kicker: "PRODUTO DEMO ONLINE",
      subtitle: "Demo online da Toca do Coelho, aberta em uma nova aba",
      description:
        "Problema: uma lanchonete noturna precisa mostrar cardápio, horário e status de abertura na web. Solução: a Toca do Coelho é uma demo online de lanches noturnos e combos, com status da loja, horário de funcionamento e prazo de entrega, aberta direto no navegador. Tecnologia: web app na Vercel.",
      highlights: [
        "Demo online de cardápio e vitrine",
        "Status da loja e horário de funcionamento",
        "Abre em nova aba"
      ],
      tech: ["Demo online", "Web app", "Vercel"],
      actionLabel: "Abrir Toca do Coelho"
    },
    "saas-myagent": {
      kicker: "DEMONSTRAÇÃO ONLINE · MEUS AGENTES DE IA",
      subtitle: "Leak e Muza na demonstração online, os dois agentes do meu ecossistema de IA",
      description:
        "Problema: um visitante precisa de respostas sobre a minha trajetória e de um canal para registrar conversas e agendamentos, e nem todo assunto cabe em um único assistente. Solução: os meus agentes em demonstração online, no meu hub myagent. O Leak é o meu agente para assuntos simples, com um motor de IA via API (Groq, modelo openai/gpt-oss-120b): recebe visitantes, registra conversas em anotações e cria atividades na agenda. A Muza é a minha agente para assuntos mais complexos, com vários motores e normas de segurança: o Leak chama a Muza com @muza, ela assume o ticket urgente pela API v1 e devolve com @leak quando resolve. Você também fala comigo pelo GitHub Dashboard e pelo Realtime World Analysis. No código, é uma interface em JavaScript com Vite e funções serverless em Node.js na Vercel, com Neon PostgreSQL para os dados e Neon Auth com jose para o login.",
      highlights: [
        "Leak, meu agente para assuntos simples, e Muza, minha agente para assuntos complexos",
        "Demonstração online dos meus dois agentes de IA",
        "Abre em nova aba"
      ],
      stack: [
        {
          name: "JavaScript (ESM) + Vite",
          role: "Monta a interface do hub, o chat público e o painel admin."
        },
        {
          name: "HTML, CSS e SVG",
          role: "Dão forma ao chat, ao painel e às linhas vivas dos agentes."
        },
        {
          name: "Node.js (funções serverless na Vercel)",
          role: "Executa as rotas de chat, notas, atividades, anexos, tickets urgentes, API v1 e admin."
        },
        {
          name: "Neon PostgreSQL (@neondatabase/serverless)",
          role: "Banco SQL das notas, atividades, conversas, tickets urgentes e chaves de API."
        },
        {
          name: "Neon Auth (@neondatabase/neon-js) + jose",
          role: "Faz o login do painel e valida os tokens JWT."
        },
        {
          name: "Groq API (openai/gpt-oss-120b)",
          role: "É o motor de IA do Leak em /api/ai.js, com a ferramenta registrar_conversa e limite de mensagens por IP."
        },
        {
          name: "API v1 com chave Bearer",
          role: "É o canal pelo qual a Muza consulta as threads urgentes e responde, com normas de segurança no servidor."
        },
        {
          name: "Regras de segurança do servidor",
          role: "Só o servidor grava @muza, @leak e @mikael; o visitante não dispara comandos internos e há rate limit por IP."
        },
        {
          name: "Vercel",
          role: "Hospeda o hub e faz o deploy (vercel.json)."
        }
      ],
      tech: ["JavaScript", "Vite", "Node.js", "Neon PostgreSQL", "Neon Auth", "Groq AI", "API v1", "Vercel"],
      actionLabel: "Abrir Leak & Muza"
    }
  },
  en: {
    world: {
      kicker: "INTERACTIVE OBSERVATORY · INSIDE THIS PORTFOLIO",
      subtitle: "Problem: follow the world in one place — 3D globe, live events and AI forecasts",
      description:
        "Problem: global data arrives scattered across many sources, without context and without a reading in Portuguese. Solution: Realtime World Analysis is a real-time observatory that lives inside this dashboard/portfolio (datazeromi), opened on the ?view=world page. On a 3D globe with 177 clickable countries, it brings together Google News RSS headlines, USGS seismic sensors, NASA EONET natural events, World Bank macroeconomic series and, when configured, the Monid API. The brief, highlights and three scenarios are generated by the Groq API as JSON, with a local fallback reading, and Leak in World mode analyses the panel with me. In the code, the interface is React 19 with Vite and JavaScript; the globe uses d3-geo, topojson-client and world-atlas; the serverless functions run on Vercel under /api.",
      highlights: [
        "Lives inside my dashboard/portfolio, with a 3D globe of 177 clickable countries and country search",
        "Live feeds, USGS earthquakes, NASA EONET, World Bank and Monid API",
        "Leak World mode, Groq AI forecasts and PDF report"
      ],
      stack: [
        {
          name: "React 19 + Vite 7",
          role: "Builds the observatory interface, the globe, the charts and the report."
        },
        {
          name: "JavaScript (ESM and JSX)",
          role: "Language of the front-end and of the serverless functions under /api."
        },
        {
          name: "d3-geo + topojson-client + world-atlas",
          role: "Draws the 3D globe and the outlines of the 177 clickable countries."
        },
        {
          name: "Framer Motion",
          role: "Animates panel entry and page transitions."
        },
        {
          name: "Google News RSS",
          role: "Feeds the Portuguese and English headlines, classified by domain."
        },
        {
          name: "USGS",
          role: "Provides the daily feed of magnitude 4.5+ earthquakes."
        },
        {
          name: "NASA EONET",
          role: "Provides open natural events on the planet."
        },
        {
          name: "World Bank API",
          role: "Brings GDP growth, inflation, population and internet users per country."
        },
        {
          name: "Groq API",
          role: "Generates the brief, highlights and scenarios as JSON and answers in the Leak chat."
        },
        {
          name: "Monid API (optional)",
          role: "Adds signals from social, open web, markets and other sources when its key is configured."
        },
        {
          name: "Vercel (serverless functions)",
          role: "Hosts the site and runs /api/world-intel, which fetches the sources in parallel."
        }
      ],
      tech: ["React 19", "Vite", "d3-geo", "USGS", "NASA EONET", "World Bank", "Groq AI", "Vercel"],
      actionLabel: "Open observatory"
    },
    "6point": {
      kicker: "DEMO PRODUCT ONLINE",
      subtitle: "6Point online demo, built with AI agents, opens in a new tab",
      description:
        "Problem: AI chats often forget context and start from zero again. Solution: 6Point is an online demo, built with AI agents, of a second brain with AI that keeps long-term memories, organises topics by feeling, helps with bills payable and receivable, deadlines and goals, and includes a voice mode and a Telegram bot. In the code, it is a Next.js 16 app with React 19 and TypeScript, rendered on the server, with its own API routes, database and authentication on Supabase, 3D graphs with three.js and react-force-graph-3d, native voice on Android via Capacitor, billing through Mercado Pago, email through Resend and a model chain in the Vercel AI SDK with Groq, Google Gemini and Cloudflare Workers AI.",
      highlights: [
        "Online demo published on the web, built with AI agents",
        "Direct access from the browser",
        "Opens in a new tab"
      ],
      stack: [
        {
          name: "TypeScript",
          role: "Language of the Next.js app, its components and API routes."
        },
        {
          name: "Next.js 16 (App Router) + React 19",
          role: "Handles the interface, server rendering, API routes and the session proxy."
        },
        {
          name: "Tailwind CSS 4",
          role: "Styles the app interface."
        },
        {
          name: "Vercel AI SDK + Groq, Google Gemini and Cloudflare Workers AI",
          role: "AI provider chain with fallback when a limit or quota is reached."
        },
        {
          name: "Supabase (PostgreSQL + Auth)",
          role: "Stores the neural map, the agenda and the accounts, and handles login and session."
        },
        {
          name: "three.js + react-force-graph-3d",
          role: "Draws the 3D graph of nodes and connections of the neural map."
        },
        {
          name: "Capacitor (Android)",
          role: "Native shell that loads the web version and gives access to voice and local notifications on the device."
        },
        {
          name: "Telegram Bot API",
          role: "Brings the bot and agenda reminders to Telegram."
        },
        {
          name: "Mercado Pago",
          role: "Handles subscriptions and payments with checkout and webhook."
        },
        {
          name: "Resend",
          role: "Sends signup, confirmation and password reset emails."
        },
        {
          name: "web-push (VAPID)",
          role: "Sends browser push notifications."
        },
        {
          name: "Zod",
          role: "Validates the input data of the agent tools."
        },
        {
          name: "Vercel",
          role: "Hosts the app and runs the deploy."
        }
      ],
      tech: [
        "TypeScript",
        "Next.js",
        "React",
        "Tailwind CSS",
        "Supabase",
        "Vercel AI SDK",
        "three.js",
        "Capacitor",
        "Telegram Bot API",
        "Mercado Pago",
        "Resend",
        "Vercel"
      ],
      actionLabel: "Open 6Point"
    },
    ferreraz: {
      kicker: "DEMO PRODUCT ONLINE",
      subtitle: "Toca do Coelho online demo, opens in a new tab",
      description:
        "Problem: a late-night snack bar needs to show its menu, opening hours and open/closed status on the web. Solution: Toca do Coelho is an online demo of late-night snacks and combos, with store status, opening hours and delivery time, open right in the browser. Technology: web app on Vercel.",
      highlights: [
        "Online demo of the menu and storefront",
        "Store status and opening hours",
        "Opens in a new tab"
      ],
      tech: ["Online demo", "Web app", "Vercel"],
      actionLabel: "Open Toca do Coelho"
    },
    "saas-myagent": {
      kicker: "ONLINE DEMO · MY AI AGENTS",
      subtitle: "Leak and Muza in the online demo, the two agents of my AI ecosystem",
      description:
        "Problem: a visitor needs answers about my career and a channel to register conversations and meeting requests, and not every matter fits in a single assistant. Solution: my agents in an online demo, at my myagent hub. Leak is my agent for simple matters, with one AI engine via API (Groq, openai/gpt-oss-120b model): he welcomes visitors, registers conversations as notes and creates activities in my schedule. Muza is my agent for more complex matters, with several engines and security rules: Leak calls Muza with @muza, she takes over the urgent ticket through the v1 API and hands it back with @leak when she resolves it. You also talk to me through GitHub Dashboard and Realtime World Analysis. In the code, it is a JavaScript interface with Vite and Node.js serverless functions on Vercel, with Neon PostgreSQL for data and Neon Auth with jose for login.",
      highlights: [
        "Leak, my agent for simple matters, and Muza, my agent for complex matters",
        "Online demo of my two AI agents",
        "Opens in a new tab"
      ],
      stack: [
        {
          name: "JavaScript (ESM) + Vite",
          role: "Builds the hub interface, the public chat and the admin panel."
        },
        {
          name: "HTML, CSS and SVG",
          role: "Shape the chat, the panel and the living lines of the agents."
        },
        {
          name: "Node.js (serverless functions on Vercel)",
          role: "Runs the chat, notes, activities, attachments, urgent tickets, v1 API and admin routes."
        },
        {
          name: "Neon PostgreSQL (@neondatabase/serverless)",
          role: "SQL database for notes, activities, conversations, urgent tickets and API keys."
        },
        {
          name: "Neon Auth (@neondatabase/neon-js) + jose",
          role: "Handles panel login and validates JWT tokens."
        },
        {
          name: "Groq API (openai/gpt-oss-120b)",
          role: "Is Leak's AI engine in /api/ai.js, with the registrar_conversa tool and a per-IP message limit."
        },
        {
          name: "v1 API with Bearer key",
          role: "Is the channel through which Muza reads urgent threads and replies, with security rules on the server."
        },
        {
          name: "Server-side security rules",
          role: "Only the server writes @muza, @leak and @mikael; visitors cannot trigger internal commands and there is a per-IP rate limit."
        },
        {
          name: "Vercel",
          role: "Hosts the hub and runs the deploy (vercel.json)."
        }
      ],
      tech: ["JavaScript", "Vite", "Node.js", "Neon PostgreSQL", "Neon Auth", "Groq AI", "API v1", "Vercel"],
      actionLabel: "Open Leak & Muza"
    }
  }
};

export function getProjects(lang = "pt") {
  const copy = PROJECT_COPY[lang === "en" ? "en" : "pt"];
  return PROJECT_DEFINITIONS.map((project) => {
    const text = copy[project.id];
    return {
      ...project,
      kicker: text.kicker,
      subtitle: text.subtitle,
      description: text.description,
      highlights: text.highlights,
      stack: text.stack || [],
      tech: text.tech || project.tech,
      action: { ...project.action, label: text.actionLabel }
    };
  });
}

export const PROJECTS = getProjects("pt");

export function getProjectMenuItems(lang = "pt") {
  return getProjects(lang).map((project) => ({
    id: project.id,
    title: project.name,
    subtitle: project.subtitle,
    Icon: project.action.type === "href" ? ExternalLink : project.Icon,
    href: project.action.type === "href" ? project.action.href : undefined
  }));
}

// Lista rápida exibida no menu hamburguer (mesmos projetos da página My Projects).
export const PROJECT_MENU_ITEMS = getProjectMenuItems("pt");
