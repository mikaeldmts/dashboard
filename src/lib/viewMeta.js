// Metadados por view e idioma. Usado no cliente (App) e no build (HTML
// estático por ?view= para o preview de link em produção).
import { STATIC_HTML_VIEWS, previewLang } from "./staticViews.js";

export { STATIC_HTML_VIEWS };
export const SITE_URL = "https://datazeromi.vercel.app";
export const SITE_NAME = "Mikael F. de Matos";

const VIEW_META = {
  gate: {
    pt: {
      title: "Mikael F. de Matos · Observatório & Portfólio",
      description:
        "Observatório planetário em tempo real, globo 3D e o meu portfólio de operações, dados e IA — com o dashboard do GitHub."
    },
    en: {
      title: "Mikael F. de Matos · Observatory & Portfolio",
      description:
        "Real-time planetary observatory, 3D globe and my portfolio of operations, data and AI — with the GitHub dashboard."
    }
  },
  welcome: {
    pt: {
      title: "Boas-vindas · Observatório & Portfólio de Mikael F. de Matos",
      description:
        "Meu observatório e meu portfólio: quem eu sou, os meus agentes Leak e Muza, a prévia do My Streaming e dos projetos, em sete anos de operação, dados e IA aplicada."
    },
    en: {
      title: "Welcome · Observatory & Portfolio of Mikael F. de Matos",
      description:
        "My observatory and portfolio: who I am, my agents Leak and Muza, the My Streaming preview and the projects — seven years of operations, data and applied AI."
    }
  },
  how: {
    pt: {
      title: "Como eu trabalho · Método em 30 dias · Mikael F. de Matos",
      description:
        "Em 30 dias, o mapa completo da operação e a primeira automação rodando. As cinco etapas do meu método, a linha do tempo semana a semana e sete anos de operação administrativa, fiscal e logística."
    },
    en: {
      title: "How I work · 30-day method · Mikael F. de Matos",
      description:
        "In 30 days, the complete map of the operation and the first automation running. The five steps of my method, the week-by-week timeline and seven years in administrative, tax and logistics operations."
    }
  },
  proposal: {
    pt: {
      title: "Proposta comercial · Como contratar · Mikael F. de Matos",
      description:
        "Para empresas com processo manual repetitivo em operação, fiscal, logística ou administrativo: mapa da operação, priorização, primeira automação rodando em 30 dias, documentação, treinamento e medição. Valores combinados caso a caso."
    },
    en: {
      title: "Commercial proposal · How to hire · Mikael F. de Matos",
      description:
        "For companies with repetitive manual processes in operations, tax, logistics or administrative work: map of the operation, prioritization, first automation running in 30 days, documentation, training and measurement. Values agreed case by case."
    }
  },
  about: {
    pt: {
      title: "O que é este site · Mikael F. de Matos",
      description:
        "O datazeromi é o meu observatório e o meu portfólio: projetos, dashboard do GitHub, Realtime World Analysis e os meus agentes Leak e Muza."
    },
    en: {
      title: "What this site is · Mikael F. de Matos",
      description:
        "datazeromi is my observatory and portfolio: projects, GitHub dashboard, Realtime World Analysis and my agents Leak and Muza."
    }
  },
  contact: {
    pt: {
      title: "Entre em contato comigo · Mikael F. de Matos",
      description:
        "Fale comigo pelo myagent, onde os meus agentes Leak e Muza atendem e podem me chamar em tempo real, ou pelo LinkedIn e GitHub."
    },
    en: {
      title: "Contact me · Mikael F. de Matos",
      description:
        "Talk to me through myagent, where my agents Leak and Muza answer and can call me in real time, or through LinkedIn and GitHub."
    }
  },
  projects: {
    pt: {
      title: "My Projects · Mikael F. de Matos",
      description:
        "Meus projetos no ar: Realtime World Analysis, 6Point, Leak e Muza, datazeromi e a demonstração online Toca do Coelho, com a stack de cada um."
    },
    en: {
      title: "My Projects · Mikael F. de Matos",
      description:
        "My live projects: Realtime World Analysis, 6Point, Leak and Muza, datazeromi and the online demo Toca do Coelho, with the stack of each one."
    }
  },
  streaming: {
    pt: {
      title: "My Streaming · Mikael F. de Matos",
      description: "Minha biblioteca de vídeos e textos: aulas, materiais e conteúdos publicados."
    },
    en: {
      title: "My Streaming · Mikael F. de Matos",
      description: "My library of videos and texts: classes, materials and published content."
    }
  },
  github: {
    pt: {
      title: "GitHub Dashboard · Mikael F. de Matos",
      description:
        "Meu perfil ao vivo: linguagens de programação, idiomas, informações do perfil e contribuições do GitHub."
    },
    en: {
      title: "GitHub Dashboard · Mikael F. de Matos",
      description:
        "My live profile: programming languages, spoken languages, profile information and GitHub contributions."
    }
  },
  world: {
    pt: {
      title: "Realtime World Analysis · Observatório em tempo real",
      description:
        "Observatório planetário em tempo real: globo 3D interativo, acontecimentos por país, indicadores macroeconômicos e previsões por IA."
    },
    en: {
      title: "Realtime World Analysis · Real-time observatory",
      description:
        "Real-time planetary observatory: interactive 3D globe, country events, macroeconomic indicators and AI forecasts."
    }
  }
};

export function canonicalUrl(view) {
  if (!view || view === "gate") return `${SITE_URL}/`;
  const key = VIEW_META[view] ? view : "welcome";
  return `${SITE_URL}/?view=${key}`;
}

/** URL que o preview de link deve anunciar. Inglês leva ?lang=en; pt fica sem. */
export function shareUrl(view, lang = "pt") {
  const url = canonicalUrl(view);
  if (previewLang(lang) !== "en") return url;
  return url.includes("?") ? `${url}&lang=en` : `${url}?lang=en`;
}

export function resolveViewMeta(view, lang = "en") {
  const key = VIEW_META[view] ? view : "welcome";
  const langKey = String(lang || "").toLowerCase().startsWith("pt") ? "pt" : "en";
  const meta = VIEW_META[key][langKey];
  return {
    title: meta.title,
    description: meta.description,
    url: canonicalUrl(key),
    locale: langKey === "pt" ? "pt_BR" : "en_US",
    alternateLocale: langKey === "pt" ? "en_US" : "pt_BR"
  };
}

function ensureMeta(attr, name) {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  return el;
}

export function applyViewMeta(view, lang) {
  if (typeof document === "undefined") return null;
  const meta = resolveViewMeta(view, lang);

  document.title = meta.title;
  ensureMeta("name", "description").setAttribute("content", meta.description);
  ensureMeta("property", "og:title").setAttribute("content", meta.title);
  ensureMeta("property", "og:description").setAttribute("content", meta.description);
  ensureMeta("property", "og:url").setAttribute("content", meta.url);
  ensureMeta("property", "og:locale").setAttribute("content", meta.locale);
  ensureMeta("property", "og:locale:alternate").setAttribute("content", meta.alternateLocale);
  ensureMeta("name", "twitter:title").setAttribute("content", meta.title);
  ensureMeta("name", "twitter:description").setAttribute("content", meta.description);

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", meta.url);

  return meta;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function replaceMetaTag(html, attr, key, value) {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*>`, "i");
  const tag = `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace("</head>", `    ${tag}\n  </head>`);
}

/** HTML estático do preview: título, descrição, OG e canonical na língua pedida. */
export function renderViewDocument(html, view, lang = "pt") {
  const language = previewLang(lang);
  const meta = resolveViewMeta(view, language);
  const url = shareUrl(view, language);
  let next = html.replace(/<html[^>]*>/, `<html lang="${language === "en" ? "en" : "pt-BR"}">`);
  next = next.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(meta.title)}</title>`);
  next = replaceMetaTag(next, "name", "description", meta.description);
  next = replaceMetaTag(next, "property", "og:title", meta.title);
  next = replaceMetaTag(next, "property", "og:description", meta.description);
  next = replaceMetaTag(next, "property", "og:url", url);
  next = replaceMetaTag(next, "property", "og:locale", meta.locale);
  next = replaceMetaTag(next, "property", "og:locale:alternate", meta.alternateLocale);
  next = replaceMetaTag(next, "name", "twitter:title", meta.title);
  next = replaceMetaTag(next, "name", "twitter:description", meta.description);
  next = next.replace(
    /<link[^>]*rel="canonical"[^>]*>/,
    `<link rel="canonical" href="${escapeHtml(url)}" />`
  );
  return next;
}

export default VIEW_META;
