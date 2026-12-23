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
      subtitle: "Globo 3D interativo, acontecimentos globais ao vivo e previsões com IA",
      description:
        "Meu observatório planetário em tempo real. Num globo 3D com 177 países clicáveis eu reúno notícias verificadas, sensores sísmicos da USGS, eventos naturais da NASA e séries macroeconômicas do Banco Mundial. O Leak no modo World analisa o painel comigo e o motor Groq AI gera previsões e cenários.",
      highlights: [
        "Globo 3D com 177 países clicáveis e busca por país",
        "Feeds ao vivo, sismos USGS, NASA EONET e Banco Mundial",
        "Leak modo World, previsões Groq AI e relatório em PDF"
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
      subtitle: "Leak e Muza completos em produção, os dois agentes do meu ecossistema de IA",
      description:
        "Meu ecossistema de IA completo em produção, no meu hub myagent. O Leak é o primeiro agente e o meu agente pessoal e social: recebe visitantes, registra conversas e cuida da minha agenda. A Muza é a segunda agente e um segundo Mikael: controla todo o meu ecossistema automatizado e só é chamada pelo Leak com o comando @muza, em assuntos específicos e complexos. Além deles, você fala comigo pelo GitHub Dashboard e pelo Realtime World Analysis.",
      highlights: [
        "Leak, o agente pessoal e social, e Muza, a segunda agente",
        "Assistente de IA completo rodando em produção",
        "Abre em nova aba"
      ],
      tech: ["IA", "Leak", "Muza", "myagent", "Vercel"],
      actionLabel: "Abrir Leak & Muza"
    }
  },
  en: {
    world: {
      kicker: "INTERACTIVE OBSERVATORY · LIVE",
      subtitle: "Interactive 3D globe, live global events and AI forecasts",
      description:
        "My real-time planetary observatory. On a 3D globe with 177 clickable countries I bring together verified news, USGS seismic sensors, NASA natural events and World Bank macroeconomic series. Leak in World mode analyses the panel with me and the Groq AI engine generates forecasts and scenarios.",
      highlights: [
        "3D globe with 177 clickable countries and country search",
        "Live feeds, USGS earthquakes, NASA EONET and World Bank",
        "Leak World mode, Groq AI forecasts and PDF report"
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
      subtitle: "Full Leak and Muza in production, the two agents of my AI ecosystem",
      description:
        "My full AI ecosystem in production, at my myagent hub. Leak is the first agent and my personal and social agent: he welcomes visitors, registers conversations and handles my schedule. Muza is the second agent and a second Mikael: she controls my whole automated ecosystem and is only called by Leak with the @muza command, for specific and complex matters. Besides them, you talk to me through GitHub Dashboard and Realtime World Analysis.",
      highlights: [
        "Leak, the personal and social agent, and Muza, the second agent",
        "Full AI assistant running in production",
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
