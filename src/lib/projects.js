import { ExternalLink, Globe2, Layers, Sparkles } from "lucide-react";

// Meus projetos em produção e experimentos. A mesma lista alimenta a página
// dedicada My Projects e a lista rápida do menu hamburguer.
export const PROJECTS = [
  {
    id: "world",
    name: "Realtime World Analysis",
    kicker: "OBSERVATÓRIO INTERATIVO · AO VIVO",
    subtitle: "Globo 3D interativo, acontecimentos globais ao vivo e previsões com IA",
    description:
      "Meu observatório planetário em tempo real. Num globo 3D com 177 países clicáveis eu reúno notícias verificadas, sensores sísmicos da USGS, eventos naturais da NASA e séries macroeconômicas do Banco Mundial. O Overthinker no modo World analisa o painel comigo e o motor Groq AI gera previsões e cenários.",
    highlights: [
      "Globo 3D com 177 países clicáveis e busca por país",
      "Feeds ao vivo, sismos USGS, NASA EONET e Banco Mundial",
      "Overthinker modo World, previsões Groq AI e relatório em PDF"
    ],
    tech: ["React", "d3-geo", "Groq AI", "USGS", "NASA EONET", "Vercel"],
    Icon: Globe2,
    action: { type: "view", view: "world", label: "Abrir observatório" }
  },
  {
    id: "6point",
    name: "6Point",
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
    Icon: Layers,
    action: {
      type: "href",
      href: "https://6point.vercel.app",
      host: "6point.vercel.app",
      label: "Abrir 6Point"
    }
  },
  {
    id: "ferreraz",
    name: "Ferreraz",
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
    Icon: Layers,
    action: {
      type: "href",
      href: "https://ferreraz.vercel.app",
      host: "ferreraz.vercel.app",
      label: "Abrir Ferreraz"
    }
  },
  {
    id: "saas-myagent",
    name: "Overthinker",
    kicker: "AGENTE DE IA EM PRODUÇÃO",
    subtitle: "Overthinker completo em produção, um dos canais do ecossistema de IA",
    description:
      "Meu agente de IA completo em produção, no meu hub myagent. O Overthinker é um ecossistema e este é um dos canais: além dele, você fala comigo pelo GitHub Dashboard, pelo Realtime World Analysis e pelo chat de recados do canto da tela. Para falar com o Mikael, use o Overthinker em qualquer lugar — e se quiser agendar uma conversa, eu registro sua solicitação.",
    highlights: [
      "Um dos canais do ecossistema Overthinker",
      "Assistente de IA completo rodando em produção",
      "Abre em nova aba"
    ],
    tech: ["IA", "Overthinker", "myagent", "Vercel"],
    Icon: Sparkles,
    action: {
      type: "href",
      href: "https://myagent-mikael.vercel.app/",
      host: "myagent-mikael.vercel.app",
      label: "Abrir Overthinker"
    }
  }
];

// Lista rápida exibida no menu hamburguer (mesmos projetos da página My Projects).
export const PROJECT_MENU_ITEMS = PROJECTS.map((project) => ({
  id: project.id,
  title: project.name,
  subtitle: project.subtitle,
  Icon: project.action.type === "href" ? ExternalLink : project.Icon,
  href: project.action.type === "href" ? project.action.href : undefined
}));
