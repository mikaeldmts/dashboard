import { dbQuery } from "./db.js";

export const DEFAULT_SETTINGS = {
  price_cents: 999,
  currency: "BRL",
  trial_enabled: "1",
  trial_days: "1",
  plan_name: "Datazeromi Premium"
};

const NUMERIC_KEYS = new Set(["price_cents", "trial_days"]);

function normalize(key, value) {
  const raw = String(value ?? "").trim();
  if (NUMERIC_KEYS.has(key)) {
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? String(parsed) : DEFAULT_SETTINGS[key];
  }
  return raw;
}

/** Lê as configurações comerciais (preço, trial, nome do plano). */
export async function getSettings() {
  const rows = await dbQuery(`SELECT key, value FROM app_settings`);
  const stored = {};
  for (const row of rows) stored[row.key] = row.value;

  const merged = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (stored[key] !== undefined) merged[key] = normalize(key, stored[key]);
  }

  const priceCents = Math.min(100000, Math.max(100, Number.parseInt(merged.price_cents, 10) || 999));
  const trialDays = Math.min(365, Math.max(0, Number.parseInt(merged.trial_days, 10) || 0));

  return {
    priceCents,
    price: priceCents / 100,
    currency: merged.currency === "BRL" ? "BRL" : "BRL",
    trialEnabled: merged.trial_enabled === "1",
    trialDays,
    planName: merged.plan_name || DEFAULT_SETTINGS.plan_name
  };
}

/** Atualiza (upsert) uma ou mais configurações. */
export async function updateSettings(patch = {}) {
  const entries = Object.entries(patch).filter(([key]) => key in DEFAULT_SETTINGS);
  for (const [key, value] of entries) {
    await dbQuery(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ($1, $2, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [key, normalize(key, value)]
    );
  }
  return getSettings();
}
