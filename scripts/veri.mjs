// Borsa fiyatlarını ve grafik verilerini toplar: node scripts/veri.mjs <klasör>
// Klasördeki eski veriler, bu turda alınamayanların yerine korunur.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { HISTORY, fallbackRates, history, quote } from "../src/api.mjs";

const out = process.argv[2] ?? "veri";
const stocks = JSON.parse(await readFile(new URL("../stocks.json", import.meta.url)));
const read = async (f, d) => { try { return JSON.parse(await readFile(`${out}/${f}`)); } catch { return d; } };
const compact = (points) => points.map(([t, v]) => [t, +v.toPrecision(7)]);
await mkdir(`${out}/h`, { recursive: true });

const items = (await read("quotes.json", { items: {} })).items;
const failed = [];
let fresh = 0;
Object.assign(items, await fallbackRates());

const queue = [...Object.keys(HISTORY), "XU100", ...stocks];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let id; (id = queue.shift()); ) {
    try {
      if (!HISTORY[id]) items[id] = await quote(`${id}.IS`);
      const [d1, d5, y1] = await Promise.all(["1d", "5d", "1y"].map(async (r) => compact((await history(id, r)).points)));
      await writeFile(`${out}/h/${id}.json`, JSON.stringify({ d1, d5, y1 }));
      fresh++;
    } catch (e) { failed.push(`${id} (${e.message})`); }
  }
}));
await writeFile(`${out}/quotes.json`, JSON.stringify({ at: new Date().toISOString(), items }));
console.log(`${fresh} varlık güncellendi. Alınamayan: ${failed.join(", ") || "yok"}`);
if (!fresh) process.exit(1);
