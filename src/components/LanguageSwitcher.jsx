import { SUPPORTED_LANGUAGES, useI18n } from "../lib/i18n.jsx";

/** Alterna o idioma do site entre português (padrão) e inglês. */
export function LanguageSwitcher({ className = "" }) {
  const { lang, setLang, t } = useI18n();

  return (
    <div className={`lang-switch ${className}`.trim()} role="group" aria-label={t("core.languageLabel")}>
      {SUPPORTED_LANGUAGES.map(({ code, label }) => {
        const isActive = lang === code;
        const title = code === "pt" ? t("core.switchToPt") : t("core.switchToEn");
        return (
          <button
            key={code}
            type="button"
            className={`lang-switch-btn${isActive ? " is-active" : ""}`}
            onClick={() => setLang(code)}
            aria-pressed={isActive}
            title={title}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export default LanguageSwitcher;
