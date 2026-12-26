// Döviz ve altın kaynağı: hem sunucu hem tarayıcı kullanır.
export const RATES_URL = "https://finans.truncgil.com/v4/today.json";

// key: truncgil alanı
export const RATES = {
  USD: { key: "USD" }, EUR: { key: "EUR" }, GBP: { key: "GBP" }, CHF: { key: "CHF" },
  GRAM: { key: "GRA" }, CEYREK: { key: "CEYREKALTIN" }, YARIM: { key: "YARIMALTIN" },
  TAM: { key: "TAMALTIN" }, CUMHURIYET: { key: "CUMHURIYETALTINI" }, GUMUS: { key: "GUMUS" },
};

export function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[%$₺\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return s !== "" && Number.isFinite(+s) ? +s : null;
}

export function parseRates(d) {
  const out = {};
  for (const [id, { key }] of Object.entries(RATES)) {
    const x = d?.[key];
    const sell = toNumber(x?.Selling), buy = toNumber(x?.Buying);
    if (sell > 0) out[id] = { buy: buy > 0 ? buy : sell, sell, change: toNumber(x.Change), time: d.Update_Date ?? null };
  }
  return out;
}
