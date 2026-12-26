export const CONTRIBUTIONS_CACHE_KEY = "gh_contributions_mikaeldmts";

const LEVELS = new Set([
  "NONE",
  "FIRST_QUARTILE",
  "SECOND_QUARTILE",
  "THIRD_QUARTILE",
  "FOURTH_QUARTILE"
]);

export function shiftIsoDate(iso, delta) {
  const [year, month, day] = String(iso).split("-").map(Number);
  if (!year || !month || !day) return iso;
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function isContributionPayload(data) {
  return Boolean(
    data &&
      typeof data === "object" &&
      Number.isFinite(data.totalContributions) &&
      Array.isArray(data.weeks)
  );
}

export function flattenContributionDays(weeks) {
  const days = [];
  for (const week of weeks || []) {
    const list = Array.isArray(week) ? week : week?.contributionDays;
    if (!Array.isArray(list)) continue;
    for (const day of list) {
      if (!day || typeof day.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) continue;
      const count = Number(day.count ?? day.contributionCount);
      days.push({
        date: day.date,
        count: Number.isFinite(count) && count > 0 ? count : 0,
        level: LEVELS.has(day.level) ? day.level : "NONE",
        weekday: Number.isFinite(Number(day.weekday)) ? Number(day.weekday) : null
      });
    }
  }
  days.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return days;
}

function pickBusiest(days) {
  let busiest = null;
  for (const day of days) {
    if (day.count <= 0) continue;
    if (
      !busiest ||
      day.count > busiest.count ||
      (day.count === busiest.count && day.date > busiest.date)
    ) {
      busiest = { date: day.date, count: day.count };
    }
  }
  return busiest;
}

function longestRun(days) {
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of days) {
    const adjacent = previous && shiftIsoDate(previous, 1) === day.date;
    if (day.count > 0 && (previous === null || adjacent)) {
      run += 1;
      if (run > best) best = run;
    } else if (day.count > 0) {
      run = 1;
      if (best < 1) best = 1;
    } else {
      run = 0;
    }
    previous = day.date;
  }
  return best;
}

/**
 * Sequência atual: dias seguidos com contribuição, terminando hoje.
 * Se hoje ainda está em zero, a sequência de ontem continua valendo —
 * o dia ainda não acabou. Um buraco no calendário zera a sequência.
 */
export function contributionStats(weeks, today = new Date().toISOString().slice(0, 10)) {
  const days = flattenContributionDays(weeks);
  if (!days.length) {
    return { currentStreak: 0, bestStreak: 0, busiest: null };
  }

  const byDate = new Map(days.map((day) => [day.date, day]));
  let cursor = today;
  if ((byDate.get(cursor)?.count || 0) === 0) cursor = shiftIsoDate(today, -1);

  let currentStreak = 0;
  while ((byDate.get(cursor)?.count || 0) > 0) {
    currentStreak += 1;
    cursor = shiftIsoDate(cursor, -1);
  }

  return {
    currentStreak,
    bestStreak: longestRun(days),
    busiest: pickBusiest(days)
  };
}
