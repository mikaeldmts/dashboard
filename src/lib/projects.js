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
    name: "Ferreraz",
    Icon: Layers,
    action: {
      type: "href",
      href: "https://ferreraz.vercel.app",
      host: "ferreraz.vercel.app"
    }
  },
  {
    id: "saas-myagent",
    name: "Overthinker",
    Icon: Sparkles,
    action: {
      type: "href",
      href: "https://myagent-mikael.vercel.app/",
      host: "myagent-mikael.vercel.app"
    },
    tech: ["IA", "Overthinker", "myagent", "Vercel"]
  }
];

const PROJECT_COPY = {
  pt: {
    world: {
      kicker: "OBSERVATÓRIO INTERATIVO · AO VIVO",
      subtitle: "Globo 3D interativo, acontecimentos globais ao vivo e previsões com IA",
      description:
        "Meu observatório planetário em tempo real. Num globo 3D com 177 países clicáveis eu reúno notícias verificadas, sensores sísmicos da USGS, eventos naturais da NASA e séries macroeconômicas do Banco Mundial. O Overthinker no modo World analisa o painel comigo e o motor Groq AI gera previsões e cenários.",
      highlights: [
        "Globo 3D com 177 países clicáveis e busca por país",
        "Feeds ao vivo, sismos USGS, NASA EONET e Banco Mundial",
        "Overthinker modo World, previsões Groq AI e relatório em PDF"
      ],
      actionLabel: "Abrir observatório"
    },
    "6point": {
      kicker: "SAAS EM PRODUÇÃO",
      subtitle: "Meu produto SaaS em produção, aberto em uma nova aba",
      description:
        "O 6Point é um dos meus SaaS em produção. Está publicado na web e abre em nova aba para você conhecer e testar direto do navegador — um dos meus produtos próprios fora do portfólio.",
      highlights: [
        "Produto próprio em produção",
        "Acesso direto pelo navegador",
        "Abre em nova aba"
      ],
      tech: ["SaaS", "Produção", "Vercel"],
      actionLabel: "Abrir 6Point"
    },
    ferreraz: {
      kicker: "SAAS EM PRODUÇÃO",
      subtitle: "Outro SaaS meu em produção, aberto em uma nova aba",
      description:
        "O Ferreraz é outro SaaS meu em produção. Também está publicado na web e abre em nova aba, pronto para você explorar — outro dos meus produtos próprios.",
      highlights: [
        "Produto próprio em produção",
        "Acesso direto pelo navegador",
        "Abre em nova aba"
      ],
      tech: ["SaaS", "Produção", "Vercel"],
      actionLabel: "Abrir Ferreraz"
    },
    "saas-myagent": {
      kicker: "AGENTE DE IA EM PRODUÇÃO",
      subtitle: "Overthinker completo em produção, um dos canais do ecossistema de IA",
      description:
        "Meu agente de IA completo em produção, no meu hub myagent. O Overthinker é um ecossistema e este é um dos canais: além dele, você fala comigo pelo GitHub Dashboard e pelo Realtime World Analysis. Para falar com o Mikael, use o Overthinker em qualquer lugar — e se quiser agendar uma conversa, eu registro sua solicitação.",
      highlights: [
        "Um dos canais do ecossistema Overthinker",
        "Assistente de IA completo rodando em produção",
        "Abre em nova aba"
      ],
      tech: ["IA", "Overthinker", "myagent", "Vercel"],
      actionLabel: "Abrir Overthinker"
    }
  },
  en: {
    world: {
      kicker: "INTERACTIVE OBSERVATORY · LIVE",
      subtitle: "Interactive 3D globe, live global events and AI forecasts",
      description:
        "My real-time planetary observatory. On a 3D globe with 177 clickable countries I bring together verified news, USGS seismic sensors, NASA natural events and World Bank macroeconomic series. Overthinker in World mode analyses the panel with me and the Groq AI engine generates forecasts and scenarios.",
      highlights: [
        "3D globe with 177 clickable countries and country search",
        "Live feeds, USGS earthquakes, NASA EONET and World Bank",
        "Overthinker World mode, Groq AI forecasts and PDF report"
      ],
      actionLabel: "Open observatory"
    },
    "6point": {
      kicker: "SAAS IN PRODUCTION",
      subtitle: "My SaaS product in production, opens in a new tab",
      description:
        "6Point is one of my SaaS products in production. It is published on the web and opens in a new tab so you can explore and test it right from the browser — one of my own products outside the portfolio.",
      highlights: [
        "My own product in production",
        "Direct access from the browser",
        "Opens in a new tab"
      ],
      tech: ["SaaS", "Production", "Vercel"],
      actionLabel: "Open 6Point"
    },
    ferreraz: {
      kicker: "SAAS IN PRODUCTION",
      subtitle: "Another SaaS of mine in production, opens in a new tab",
      description:
        "Ferreraz is another SaaS of mine in production. It is also published on the web and opens in a new tab, ready for you to explore — another one of my own products.",
      highlights: [
        "My own product in production",
        "Direct access from the browser",
        "Opens in a new tab"
      ],
      tech: ["SaaS", "Production", "Vercel"],
      actionLabel: "Open Ferreraz"
    },
    "saas-myagent": {
      kicker: "AI AGENT IN PRODUCTION",
      subtitle: "Full Overthinker in production, one of the channels of my AI ecosystem",
      description:
        "My full AI agent in production, at my myagent hub. Overthinker is an ecosystem and this is one of its channels: besides it, you talk to me through GitHub Dashboard and Realtime World Analysis. To talk to Mikael, use Overthinker anywhere — and if you want to schedule a conversation, I register your request.",
      highlights: [
        "One of the Overthinker ecosystem channels",
        "Full AI assistant running in production",
        "Opens in a new tab"
      ],
      tech: ["AI", "Overthinker", "myagent", "Vercel"],
      actionLabel: "Open Overthinker"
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
