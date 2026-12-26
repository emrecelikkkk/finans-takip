// Veri kaynağı seçimi. GitHub Pages'ta sunucu yoktur: döviz ve altın doğrudan kaynaktan,
// borsa ve grafikler .github/workflows/veri.yml görevinin "veri" dalına yazdığı dosyalardan okunur.
import { RATES, RATES_URL, parseRates } from "./rates.js";

const host = globalThis.location?.hostname ?? "";
export const STATIC = host.endsWith(".github.io");
const DATA = STATIC ? `https://raw.githubusercontent.com/${host.split(".")[0]}/${location.pathname.split("/")[1]}/veri` : "";

async function json(url) {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export async function getQuotes(stocks) {
  if (!STATIC) return json(`/api/quotes?stocks=${stocks.join(",")}`);
  const [live, stored] = await Promise.allSettled([json(RATES_URL).then(parseRates), json(`${DATA}/quotes.json`)]);
  const s = stored.status === "fulfilled" ? stored.value.items : {};
  const rates = live.status === "fulfilled" ? live.value : {};
  const items = {}, missing = [];
  for (const id of [...Object.keys(RATES), "XU100", ...stocks]) {
    const q = rates[id] ?? s[id];
    if (q) items[id] = q; else missing.push(id);
  }
  return { fetchedAt: new Date().toISOString(), items, missing };
}

const DAYS = { "1mo": 31, "6mo": 183, "1y": 367 };
export function cut(file, range, now = Date.now()) {
  if (range === "1d") return file.d1 ?? [];
  if (range === "5d") return file.d5 ?? [];
  return (file.y1 ?? []).filter((p) => p[0] >= now - DAYS[range] * 864e5);
}

const files = new Map();
export async function getHistory(id, range) {
  if (!STATIC) return (await json(`/api/history?id=${id}&range=${range}`)).points;
  let f = files.get(id);
  if (!f || Date.now() - f.at > 300000) files.set(id, (f = { at: Date.now(), data: json(`${DATA}/h/${id}.json`) }));
  try { return cut(await f.data, range); } catch (e) { files.delete(id); throw e; }
}
