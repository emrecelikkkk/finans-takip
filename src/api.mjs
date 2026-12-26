// Canlı veri katmanı. Hem Node (server.mjs) hem Cloudflare Worker (worker.mjs) kullanır.
const OUNCE = 31.1034768;
const UA = { "User-Agent": "Mozilla/5.0" };

// key: truncgil alanı
export const RATES = {
  USD: { key: "USD" }, EUR: { key: "EUR" }, GBP: { key: "GBP" }, CHF: { key: "CHF" },
  GRAM: { key: "GRA" }, CEYREK: { key: "CEYREKALTIN" }, YARIM: { key: "YARIMALTIN" },
  TAM: { key: "TAMALTIN" }, CUMHURIYET: { key: "CUMHURIYETALTINI" }, GUMUS: { key: "GUMUS" },
};
const HISTORY = {
  USD: ["USDTRY=X"], EUR: ["EURTRY=X"], GBP: ["GBPTRY=X"], CHF: ["CHFTRY=X"],
  GRAM: ["GC=F", "USDTRY=X"], GUMUS: ["SI=F", "USDTRY=X"],
};
const RANGES = { "1d": "5m", "5d": "30m", "1mo": "1d", "6mo": "1d", "1y": "1d" };
const STOCK = /^[A-Z0-9]{3,6}$/;

const cache = new Map();
async function cached(key, ttl, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  const value = load();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  try { return await value; } catch (e) { cache.delete(key); throw e; }
}

async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const yahoo = (symbol, range, interval, ttl) =>
  cached(`y:${symbol}:${range}`, ttl, async () => {
    const d = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`);
    const res = d.chart?.result?.[0];
    if (!res?.meta?.regularMarketPrice) throw new Error("veri yok");
    return res;
  });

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

async function quote(symbol) {
  const { meta: m } = await yahoo(symbol, "1d", "5m", 30000);
  const prev = m.chartPreviousClose ?? m.previousClose;
  return {
    buy: m.regularMarketPrice, sell: m.regularMarketPrice, single: true,
    change: prev ? (m.regularMarketPrice / prev - 1) * 100 : null,
    time: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
    name: m.longName || m.shortName || null,
  };
}

// Ana kaynak yanıt vermezse döviz, gram altın ve gümüş uluslararası fiyattan hesaplanır.
async function fallbackRates() {
  const ids = Object.keys(HISTORY);
  const got = await Promise.allSettled(ids.map(async (id) => {
    const qs = await Promise.all(HISTORY[id].map(quote));
    if (qs.length === 1) return { ...qs[0], name: null, approx: true };
    const p = (qs[0].sell * qs[1].sell) / OUNCE;
    return { buy: p, sell: p, single: true, approx: true, time: qs[0].time,
      change: ((1 + (qs[0].change ?? 0) / 100) * (1 + (qs[1].change ?? 0) / 100) - 1) * 100 };
  }));
  return Object.fromEntries(got.flatMap((r, i) => (r.status === "fulfilled" ? [[ids[i], r.value]] : [])));
}

async function quotes(stocks) {
  const [rates, ...rest] = await Promise.allSettled([
    cached("rates", 30000, async () => {
      const items = parseRates(await getJson("https://finans.truncgil.com/v4/today.json"));
      if (!items.USD) throw new Error("beklenmeyen yanıt");
      return items;
    }).catch(fallbackRates),
    quote("XU100.IS"),
    ...stocks.map((s) => quote(`${s}.IS`)),
  ]);
  const items = rates.status === "fulfilled" ? { ...rates.value } : {};
  const missing = [];
  ["XU100", ...stocks].forEach((id, i) => {
    if (rest[i].status === "fulfilled") items[id] = rest[i].value; else missing.push(id);
  });
  for (const id of Object.keys(RATES)) if (!items[id]) missing.push(id);
  return { fetchedAt: new Date().toISOString(), items, missing };
}

const points = (res) => {
  const close = res.indicators?.quote?.[0]?.close ?? [];
  return (res.timestamp ?? []).flatMap((t, i) => (close[i] > 0 ? [[t * 1000, close[i]]] : []));
};

// İki seriyi zamana göre eşler: her noktada diğer serinin o ana kadarki son değeri kullanılır.
export function multiply(a, b, divisor) {
  let j = 0;
  return a.flatMap(([t, v]) => {
    while (j + 1 < b.length && b[j + 1][0] <= t) j++;
    return b.length ? [[t, (v * b[j][1]) / divisor]] : [];
  });
}

async function history(id, range) {
  const symbols = HISTORY[id] ?? (id in RATES ? null : [`${id}.IS`]);
  if (!symbols) return { points: [] };
  const s = (await Promise.all(symbols.map((x) => yahoo(x, range, RANGES[range], 300000)))).map(points);
  return { points: s.length === 1 ? s[0] : multiply(s[0], s[1], OUNCE), approx: s.length > 1 };
}

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

export async function handleApi(url) {
  try {
    if (url.pathname === "/api/quotes") {
      const stocks = [...new Set((url.searchParams.get("stocks") ?? "").split(",").filter((s) => STOCK.test(s) && !(s in RATES) && s !== "XU100"))];
      return json(await quotes(stocks.slice(0, 30)));
    }
    if (url.pathname === "/api/history") {
      const id = url.searchParams.get("id") ?? "", range = url.searchParams.get("range") ?? "";
      if (!(id in RATES || STOCK.test(id)) || !(range in RANGES)) return json({ error: "Geçersiz istek" }, 400);
      return json(await history(id, range));
    }
    return json({ error: "Bulunamadı" }, 404);
  } catch (e) {
    return json({ error: `Veri alınamadı: ${e.message}` }, 502);
  }
}
