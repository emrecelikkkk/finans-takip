// Hesaplamalar: tarayıcıda ve testlerde aynı kod çalışır.
export function parseNum(text) {
  let s = String(text ?? "").replace(/[₺\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d+)?$/.test(s) ? +s : NaN;
}

const order = (a, b) => a.date.localeCompare(b.date) || a.created - b.created;

// Ortalama maliyet yöntemi. Elde olandan fazla satış varsa hata verir.
export function positions(trades) {
  const pos = {};
  for (const t of [...trades].sort(order)) {
    const p = (pos[t.asset] ??= { asset: t.asset, qty: 0, cost: 0, realized: 0 });
    if (t.side === "buy") { p.qty += t.qty; p.cost += t.qty * t.price; continue; }
    if (t.qty > p.qty + 1e-9) throw new Error("oversold");
    const avg = p.cost / p.qty;
    p.realized += t.qty * (t.price - avg);
    p.qty -= t.qty; p.cost -= t.qty * avg;
    if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; }
  }
  return Object.values(pos);
}

export function valuate(trades, items) {
  const rows = positions(trades).map((p) => {
    const price = items[p.asset]?.buy ?? null;
    const value = price === null ? null : p.qty * price;
    return { ...p, price, value, profit: value === null ? null : value - p.cost };
  });
  const open = rows.filter((r) => r.qty > 0), priced = open.filter((r) => r.value !== null);
  const sum = (a, k) => a.reduce((n, r) => n + r[k], 0);
  return { open: open.sort((a, b) => (b.value ?? 0) - (a.value ?? 0)), value: sum(priced, "value"), cost: sum(priced, "cost"),
    profit: sum(priced, "profit"), realized: sum(rows, "realized"), unpriced: open.length - priced.length };
}

export function month(entries, ym) {
  const list = entries.filter((e) => e.date.startsWith(ym)).sort((a, b) => order(b, a));
  const total = (k) => list.filter((e) => e.kind === k).reduce((n, e) => n + e.amount, 0);
  const cats = {};
  for (const e of list) if (e.kind === "expense") cats[e.category] = (cats[e.category] ?? 0) + e.amount;
  return { list, income: total("income"), expense: total("expense"), net: total("income") - total("expense"),
    categories: Object.entries(cats).sort((a, b) => b[1] - a[1]) };
}

const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d), pos = (n) => Number.isFinite(n) && n > 0;
export function validState(s) {
  return !!s && Array.isArray(s.stocks) && s.stocks.every((x) => /^[A-Z0-9]{3,6}$/.test(x)) &&
    Array.isArray(s.trades) && s.trades.every((t) => t && /^[A-Z0-9]{3,12}$/.test(t.asset) && ["buy", "sell"].includes(t.side) && pos(t.qty) && Number.isFinite(t.price) && t.price >= 0 && isDate(t.date)) &&
    Array.isArray(s.entries) && s.entries.every((e) => e && ["income", "expense"].includes(e.kind) && pos(e.amount) && isDate(e.date) && typeof e.category === "string");
}
