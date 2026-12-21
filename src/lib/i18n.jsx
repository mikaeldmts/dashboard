import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import coreMessages from "./i18n/messages/core.js";
import introMessages from "./i18n/messages/intro.js";
import githubMessages from "./i18n/messages/github.js";
import worldMessages from "./i18n/messages/world.js";
import streamingMessages from "./i18n/messages/streaming.js";
import overthinkerMessages from "./i18n/messages/overthinker.js";

// Idioma padrão do site (português) e suporte completo a inglês.
export const DEFAULT_LANGUAGE = "pt";
export const LANGUAGE_STORAGE_KEY = "datazeromi_language";

export const SUPPORTED_LANGUAGES = [
  { code: "pt", label: "PT", htmlLang: "pt-BR" },
  { code: "en", label: "EN", htmlLang: "en" }
];

const MESSAGE_SOURCES = [
  coreMessages,
  introMessages,
  githubMessages,
  worldMessages,
  streamingMessages,
  overthinkerMessages
];

const MESSAGES = {};
for (const lang of ["pt", "en"]) {
  MESSAGES[lang] = Object.assign({}, ...MESSAGE_SOURCES.map((source) => source?.[lang] || {}));
}

function interpolate(text, vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) =>
    vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match
  );
}

/** Traduz uma chave para o idioma pedido (usável fora de componentes React). */
export function translate(lang, key, vars) {
  const table = MESSAGES[lang] || MESSAGES[DEFAULT_LANGUAGE];
  let text = table[key];
  if (text === undefined) text = MESSAGES[DEFAULT_LANGUAGE][key];
  if (text === undefined) text = key;
  return interpolate(String(text), vars);
}

export function normalizeLanguage(value) {
  return String(value || "").toLowerCase().startsWith("en") ? "en" : DEFAULT_LANGUAGE;
}

function detectInitialLanguage() {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE;
  try {
    const stored = window.localStorage?.getItem(LANGUAGE_STORAGE_KEY);
    if (stored) return normalizeLanguage(stored);
  } catch {
    // localStorage indisponível
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const queryLang = params.get("lang");
    if (queryLang) return normalizeLanguage(queryLang);
  } catch {
    // URL inválida
  }
  // Visitantes estrangeiros: navegador fora de português recebe inglês por padrão.
  const browserLanguages =
    typeof navigator !== "undefined"
      ? Array.isArray(navigator.languages) && navigator.languages.length
        ? navigator.languages
        : [navigator.language]
      : [];
  const first = String(browserLanguages[0] || "").toLowerCase();
  if (first && !first.startsWith("pt")) return "en";
  return DEFAULT_LANGUAGE;
}

const defaultContext = {
  lang: DEFAULT_LANGUAGE,
  setLang: () => {},
  t: (key, vars) => translate(DEFAULT_LANGUAGE, key, vars)
};

const I18nContext = createContext(defaultContext);

export function LanguageProvider({ children, initialLanguage }) {
  const [lang, setLangState] = useState(() =>
    initialLanguage ? normalizeLanguage(initialLanguage) : detectInitialLanguage()
  );

  const setLang = useCallback((next) => {
    const normalized = normalizeLanguage(next);
    setLangState(normalized);
    try {
      if (typeof window !== "undefined") {
        window.localStorage?.setItem(LANGUAGE_STORAGE_KEY, normalized);
      }
    } catch {
      // localStorage indisponível
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const htmlLang = lang === "en" ? "en" : "pt-BR";
    document.documentElement.lang = htmlLang;
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute("content", translate(lang, "core.metaDescription"));
    }
  }, [lang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars)
    }),
    [lang, setLang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}

export default I18nContext;
