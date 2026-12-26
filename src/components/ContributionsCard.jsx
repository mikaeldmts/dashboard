import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { readCacheEntry, writeCacheEntry } from "../lib/github.js";
import {
  CONTRIBUTIONS_CACHE_KEY,
  contributionStats,
  isContributionPayload
} from "../lib/contributions.js";
import { useI18n } from "../lib/i18n.jsx";

const LEVEL_FALLBACK = {
  NONE: "rgba(255,255,255,0.07)",
  FIRST_QUARTILE: "rgba(52,211,153,0.32)",
  SECOND_QUARTILE: "rgba(52,211,153,0.52)",
  THIRD_QUARTILE: "rgba(52,211,153,0.74)",
  FOURTH_QUARTILE: "#34d399"
};

const LEGEND = [
  LEVEL_FALLBACK.NONE,
  LEVEL_FALLBACK.FIRST_QUARTILE,
  LEVEL_FALLBACK.SECOND_QUARTILE,
  LEVEL_FALLBACK.THIRD_QUARTILE,
  LEVEL_FALLBACK.FOURTH_QUARTILE
];

function padWeek(days) {
  const cells = Array(7).fill(null);
  let sequential = 0;
  for (const day of days || []) {
    const weekday = Number(day?.weekday);
    const index = Number.isFinite(weekday) && weekday >= 0 && weekday <= 6 ? weekday : sequential;
    if (index >= 0 && index < 7) cells[index] = day;
    sequential += 1;
  }
  return cells;
}

function monthLabels(weeks, locale) {
  const formatter = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  let previous = "";
  return weeks.map((week) => {
    const first = (week || []).find((day) => day?.date);
    if (!first) return "";
    const month = first.date.slice(0, 7);
    if (month === previous) return "";
    previous = month;
    const [year, mon, day] = first.date.split("-").map(Number);
    return formatter.format(new Date(Date.UTC(year, mon - 1, day)));
  });
}

function formatDay(date, locale) {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function ContributionsCard({ variant = "card", showStats = false, variants }) {
  const { t, lang } = useI18n();
  const reduceMotion = useReducedMotion();
  const locale = lang === "en" ? "en-US" : "pt-BR";
  const [data, setData] = useState(() => {
    const cached = readCacheEntry(CONTRIBUTIONS_CACHE_KEY);
    return isContributionPayload(cached?.data) ? cached.data : null;
  });
  const [active, setActive] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/github?action=contributions", {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!isContributionPayload(payload)) return;
        writeCacheEntry(CONTRIBUTIONS_CACHE_KEY, payload, null);
        setData(payload);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const weeks = data?.weeks || [];
  const labels = useMemo(() => monthLabels(weeks, locale), [weeks, locale]);
  const stats = useMemo(
    () => (showStats ? contributionStats(weeks) : null),
    [showStats, weeks]
  );
  const total = Number.isFinite(data?.totalContributions) ? data.totalContributions : null;
  const totalLabel = useMemo(
    () => (total === null ? "" : new Intl.NumberFormat(locale).format(total)),
    [total, locale]
  );

  if (!data) return null;

  const tip = active
    ? t(active.count === 1 ? "contrib.dayOne" : active.count === 0 ? "contrib.dayZero" : "contrib.day", {
        date: formatDay(active.date, locale),
        count: new Intl.NumberFormat(locale).format(active.count)
      })
    : t("contrib.hint");

  const motionProps = variants
    ? { variants }
    : {
        initial: reduceMotion ? false : { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: reduceMotion ? 0 : 0.42, ease: [0.22, 1, 0.36, 1] }
      };

  return (
    <motion.section
      className={`${variant === "band" ? "contrib-band" : "card contrib-card"}${reduceMotion ? " is-static" : ""}`}
      aria-label={t("contrib.aria")}
      {...motionProps}
    >
      <div className="contrib-head">
        <p className="kicker">{t("contrib.kicker")}</p>
        <p className="contrib-figure">
          <strong>{totalLabel}</strong>
          <span>{t("contrib.year")}</span>
        </p>
      </div>

      <div className="contrib-scroll">
        <div className="contrib-plot">
          <div className="contrib-months" aria-hidden="true">
            {labels.map((label, index) => (
              <span key={`${label}-${index}`}>{label}</span>
            ))}
          </div>
          <div className="contrib-weeks">
            {weeks.map((week, column) => (
              <div className="contrib-week" key={week[0]?.date || column}>
                {padWeek(week).map((day, row) =>
                  day ? (
                    <button
                      key={day.date}
                      type="button"
                      className="contrib-cell"
                      style={{
                        background: day.color || LEVEL_FALLBACK[day.level] || LEVEL_FALLBACK.NONE,
                        "--col": column
                      }}
                      aria-label={t(day.count === 1 ? "contrib.dayOne" : day.count === 0 ? "contrib.dayZero" : "contrib.day", {
                        date: formatDay(day.date, locale),
                        count: day.count
                      })}
                      onMouseEnter={() => setActive(day)}
                      onFocus={() => setActive(day)}
                    />
                  ) : (
                    <span key={`empty-${column}-${row}`} className="contrib-cell is-pad" aria-hidden="true" />
                  )
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="contrib-foot">
        <p className="contrib-tip" aria-live="polite">
          {tip}
        </p>
        <div className="contrib-legend" aria-hidden="true">
          <span>{t("contrib.less")}</span>
          {LEGEND.map((color) => (
            <i key={color} style={{ background: color }} />
          ))}
          <span>{t("contrib.more")}</span>
        </div>
      </div>

      {showStats && stats ? (
        <dl className="contrib-stats">
          <div>
            <dt>{t("contrib.current")}</dt>
            <dd>{t(stats.currentStreak === 1 ? "contrib.dayUnit" : "contrib.days", { count: stats.currentStreak })}</dd>
          </div>
          <div>
            <dt>{t("contrib.best")}</dt>
            <dd>{t(stats.bestStreak === 1 ? "contrib.dayUnit" : "contrib.days", { count: stats.bestStreak })}</dd>
          </div>
          <div>
            <dt>{t("contrib.busiest")}</dt>
            <dd>
              {stats.busiest
                ? t("contrib.busiestValue", {
                    date: formatDay(stats.busiest.date, locale),
                    count: stats.busiest.count
                  })
                : t("contrib.none")}
            </dd>
          </div>
        </dl>
      ) : null}
    </motion.section>
  );
}

export default ContributionsCard;
