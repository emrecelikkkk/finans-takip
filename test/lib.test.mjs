import test from "node:test";
import assert from "node:assert/strict";
import { parseNum, positions, valuate, month, validState } from "../public/lib.js";
import { toNumber, parseRates } from "../public/rates.js";
import { cut } from "../public/source.js";
import { multiply, handleApi } from "../src/api.mjs";

const t = (side, qty, price, date = "2026-01-01", created = 0) => ({ asset: "GRAM", side, qty, price, date, created });

test("Türkçe sayı girişi", () => {
  assert.equal(parseNum("1.234,56"), 1234.56);
  assert.equal(parseNum("2,5"), 2.5);
  assert.equal(parseNum("85.000"), 85000); assert.equal(parseNum("0.250"), 0.25); assert.equal(parseNum("48.20"), 48.2);
  assert.equal(parseNum("1.250.000"), 1250000);
  assert.ok(Number.isNaN(parseNum("abc")) && Number.isNaN(parseNum("")) && Number.isNaN(parseNum("-5")));
});
test("ortalama maliyet, satış ve kâr", () => {
  const r = valuate([t("buy", 10, 100), t("buy", 10, 200, "2026-01-02"), t("sell", 5, 300, "2026-01-03")], { GRAM: { buy: 250, sell: 260 } });
  assert.equal(r.realized, 750); assert.equal(r.cost, 2250); assert.equal(r.value, 3750); assert.equal(r.profit, 1500);
});
test("fazla satış reddedilir", () => assert.throws(() => positions([t("buy", 1, 1), t("sell", 2, 1, "2026-01-02")])));
test("fiyatı olmayan varlık toplamı bozmaz", () => {
  const r = valuate([t("buy", 1, 100)], {});
  assert.equal(r.unpriced, 1); assert.equal(r.profit, 0);
});
test("aylık özet", () => {
  const e = (kind, amount, date, category) => ({ kind, amount, date, category, created: 0 });
  const m = month([e("income", 100, "2026-01-01", "Maaş"), e("expense", 30, "2026-01-05", "Market"), e("expense", 9, "2026-02-01", "Market")], "2026-01");
  assert.equal(m.net, 70); assert.deepEqual(m.categories, [["Market", 30]]);
});
test("bozuk yedek reddedilir", () => {
  assert.ok(validState({ stocks: [], trades: [], entries: [] }));
  assert.ok(!validState({ stocks: ["<b>"], trades: [], entries: [] })); assert.ok(!validState(null));
});
test("kaynak ayrıştırma", async () => {
  assert.equal(toNumber("%1,25"), 1.25); assert.equal(toNumber("$2.650,10"), 2650.1);
  assert.equal(parseRates({ GRA: { Buying: 10, Selling: 11, Change: -1 } }).GRAM.sell, 11);
  assert.deepEqual(multiply([[1, 10], [5, 20]], [[0, 2], [4, 3]], 1), [[1, 20], [5, 60]]);
  assert.equal((await handleApi(new URL("http://x/api/history?id=../x&range=1d"))).status, 400);
});
test("grafik aralığı kesilir", () => {
  const day = 864e5, now = 400 * day, y1 = Array.from({ length: 366 }, (_, i) => [now - (365 - i) * day, i]);
  assert.equal(cut({ y1 }, "1mo", now).length, 32); assert.equal(cut({ y1 }, "1y", now).length, 366);
  assert.deepEqual(cut({ y1 }, "1d", now), []);
});
