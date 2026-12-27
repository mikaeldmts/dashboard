import { ExternalLink, Globe2, Layers, Sparkles } from "lucide-react";

// Meus projetos em produção e experimentos. A mesma lista alimenta a página
// dedicada My Projects e a lista rápida do menu hamburguer, em português e inglês.
const PROJECT_DEFINITIONS = [
  {
    id: "world",
    name: "Realtime World Analysis",
    Icon: Globe2,
    action: { type: "view", view: "world" },
    tech: ["React", "d3-geo", "Groq AI", "USGS", "NASA EONET", "Vercel"]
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
    tech: ["IA", "Leak", "Muza", "myagent", "Vercel"]
  }
];

const PROJECT_COPY = {
  pt: {
    world: {
      kicker: "OBSERVATÓRIO INTERATIVO · AO VIVO",
      subtitle: "Problema: acompanhar o mundo em um só lugar — globo 3D, eventos ao vivo e previsões com IA",
      description:
        "Problema: dados globais chegam espalhados em várias fontes. Solução: um observatório em tempo real num globo 3D com 177 países clicáveis que reúne notícias verificadas, sensores sísmicos da USGS, eventos naturais da NASA e séries macroeconômicas do Banco Mundial. O Leak no modo World analisa o painel comigo e o motor Groq AI gera previsões e cenários. Tecnologia: React, d3-geo, USGS, NASA EONET, Banco Mundial e Groq AI.",
      highlights: [
        "Globo 3D com 177 países clicáveis e busca por país",
        "Feeds ao vivo, sismos USGS, NASA EONET e Banco Mundial",
        "Leak modo World, previsões Groq AI e relatório em PDF"
      ],
      actionLabel: "Abrir observatório"
    },
    "6point": {
      kicker: "PRODUTO DEMO ONLINE",
      subtitle: "Demo online do 6Point, aberta em uma nova aba",
      description:
        "Problema: chats de IA costumam esquecer o contexto e recomeçar do zero. Solução: o 6Point é uma demo online de um segundo cérebro com IA que guarda memórias de longo prazo, organiza os assuntos por sentimento, ajuda com contas a pagar e a receber, prazos e metas, e tem modo voz e bot no Telegram. Tecnologia: IA, memória de longo prazo e Vercel.",
      highlights: [
        "Demo online publicada na web",
        "Acesso direto pelo navegador",
        "Abre em nova aba"
      ],
      tech: ["Demo online", "IA", "Memória de longo prazo", "Vercel"],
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
      kicker: "DEMONSTRAÇÃO ONLINE · AGENTES DE IA",
      subtitle: "Leak e Muza completos na demonstração online, os dois agentes do meu ecossistema de IA",
      description:
        "Problema: um visitante precisa de respostas sobre a minha trajetória e de um canal para registrar conversas e agendamentos. Solução: meu ecossistema de IA completo em demonstração online, no meu hub myagent. O Leak é o primeiro agente e o meu agente pessoal e social: recebe visitantes, registra conversas e cuida da minha agenda. A Muza é a segunda agente e um segundo Mikael: controla todo o meu ecossistema automatizado e só é chamada pelo Leak com o comando @muza, em assuntos específicos e complexos. Além deles, você fala comigo pelo GitHub Dashboard e pelo Realtime World Analysis. Tecnologia: Leak, Muza, myagent e Vercel.",
      highlights: [
        "Leak, o agente pessoal e social, e Muza, a segunda agente",
        "Demonstração online dos dois agentes de IA",
        "Abre em nova aba"
      ],
      tech: ["IA", "Leak", "Muza", "myagent", "Vercel"],
      actionLabel: "Abrir Leak & Muza"
    }
  },
  en: {
    world: {
      kicker: "INTERACTIVE OBSERVATORY · LIVE",
      subtitle: "Problem: follow the world in one place — 3D globe, live events and AI forecasts",
      description:
        "Problem: global data arrives scattered across many sources. Solution: a real-time observatory on a 3D globe with 177 clickable countries that brings together verified news, USGS seismic sensors, NASA natural events and World Bank macroeconomic series. Leak in World mode analyses the panel with me and the Groq AI engine generates forecasts and scenarios. Technology: React, d3-geo, USGS, NASA EONET, World Bank and Groq AI.",
      highlights: [
        "3D globe with 177 clickable countries and country search",
        "Live feeds, USGS earthquakes, NASA EONET and World Bank",
        "Leak World mode, Groq AI forecasts and PDF report"
      ],
      actionLabel: "Open observatory"
    },
    "6point": {
      kicker: "DEMO PRODUCT ONLINE",
      subtitle: "6Point online demo, opens in a new tab",
      description:
        "Problem: AI chats often forget context and start from zero again. Solution: 6Point is an online demo of a second brain with AI that keeps long-term memories, organises topics by feeling, helps with bills payable and receivable, deadlines and goals, and includes a voice mode and a Telegram bot. Technology: AI, long-term memory and Vercel.",
      highlights: [
        "Online demo published on the web",
        "Direct access from the browser",
        "Opens in a new tab"
      ],
      tech: ["Online demo", "AI", "Long-term memory", "Vercel"],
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
      kicker: "ONLINE DEMO · AI AGENTS",
      subtitle: "Full Leak and Muza in the online demo, the two agents of my AI ecosystem",
      description:
        "Problem: a visitor needs answers about my career and a channel to register conversations and meeting requests. Solution: my full AI ecosystem in an online demo, at my myagent hub. Leak is the first agent and my personal and social agent: he welcomes visitors, registers conversations and handles my schedule. Muza is the second agent and a second Mikael: she controls my whole automated ecosystem and is only called by Leak with the @muza command, for specific and complex matters. Besides them, you talk to me through GitHub Dashboard and Realtime World Analysis. Technology: Leak, Muza, myagent and Vercel.",
      highlights: [
        "Leak, the personal and social agent, and Muza, the second agent",
        "Online demo of the two AI agents",
        "Opens in a new tab"
      ],
      tech: ["AI", "Leak", "Muza", "myagent", "Vercel"],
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
