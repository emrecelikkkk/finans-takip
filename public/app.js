import { parseNum, positions, valuate, month, validState } from "./lib.js";
import { getQuotes, getHistory, STATIC } from "./source.js";

const GROUPS = [
  ["Döviz", { USD: "Amerikan doları", EUR: "Euro", GBP: "İngiliz sterlini", CHF: "İsviçre frangı" }],
  ["Altın ve gümüş", { GRAM: "Gram altın", CEYREK: "Çeyrek altın", YARIM: "Yarım altın", TAM: "Tam altın", CUMHURIYET: "Cumhuriyet altını", GUMUS: "Gram gümüş" }],
];
const FIXED = Object.assign({}, ...GROUPS.map((g) => g[1]));
const UNITS = { USD: "dolar", EUR: "euro", GBP: "sterlin", CHF: "frank", GRAM: "gram", GUMUS: "gram", CEYREK: "adet", YARIM: "adet", TAM: "adet", CUMHURIYET: "adet" };
const COINS = ["CEYREK", "YARIM", "TAM", "CUMHURIYET"];
const RANGES = { "1d": "1 gün", "5d": "5 gün", "1mo": "1 ay", "6mo": "6 ay", "1y": "1 yıl" };
const CATS = { expense: ["Market", "Kira", "Faturalar", "Ulaşım", "Yeme içme", "Sağlık", "Eğlence", "Diğer"], income: ["Maaş", "Ek gelir", "Kira geliri", "Diğer"] };
const STATE = "finans.state", QUOTES = "finans.quotes";

const $ = (s) => document.querySelector(s);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const saved = load(STATE, null);
let state = validState(saved) ? saved : { stocks: ["THYAO", "GARAN", "ASELS"], trades: [], entries: [] };
let data = load(QUOTES, { items: {}, missing: [], fetchedAt: null });
let tab = "market", selected = "USD", range = "1mo", failed = false, busy = false;
const pad = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
let ym = today().slice(0, 7);

const h = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k != null && k !== false));
  return e;
};
const nf = (min, max) => new Intl.NumberFormat("tr-TR", { minimumFractionDigits: min, maximumFractionDigits: max });
const two = nf(2, 2), qtyF = nf(0, 6);
const price = (n) => (n == null ? "–" : two.format(n));
const tl = (n) => (n == null ? "–" : `${n < 0 ? "−" : ""}₺${two.format(Math.abs(n))}`);
const signed = (n) => (n > 0 ? "+" : "") + tl(n);
const tone = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");
const pct = (n) => (n == null ? "–" : `${n > 0 ? "▲" : n < 0 ? "▼" : ""} %${two.format(Math.abs(n))}`);
const dateTr = (d) => new Date(`${d}T12:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const name = (id) => FIXED[id] ?? (id === "XU100" ? "BIST 100" : id);

function save() {
  try { localStorage.setItem(STATE, JSON.stringify(state)); }
  catch { alert("Kayıt yapılamadı: tarayıcı depolamaya izin vermiyor veya alan dolu."); }
}

/* Canlı veri */
async function refresh() {
  if (busy) return;
  busy = true;
  status("Yenileniyor…");
  const wanted = [...new Set([...state.stocks, ...positions(state.trades).filter((p) => p.qty > 0 && !FIXED[p.asset]).map((p) => p.asset)])];
  try {
    const next = await getQuotes(wanted);
    if (!Object.keys(next.items).length) throw new Error();
    // Bu turda gelmeyen fiyatın yerine son bilineni kalır ve "eski" diye işaretlenir.
    for (const id of next.missing) if (data.items[id]) next.items[id] = { ...data.items[id], stale: true };
    data = next; failed = false;
    try { localStorage.setItem(QUOTES, JSON.stringify(data)); } catch {}
  } catch { failed = true; }
  busy = false;
  status();
  if (tab !== "budget") { const y = scrollY; render(false); scrollTo(0, y); }
}
function status(text) {
  const t = data.fetchedAt && new Date(data.fetchedAt).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  $("#status").textContent = text ?? (failed ? "Yeniden dene" : t ? `Yenilendi ${t}` : "Yenile");
  const n = $("#notice");
  n.hidden = !failed;
  n.textContent = t ? `Fiyatlara ulaşılamıyor. Ekrandakiler ${new Date(data.fetchedAt).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })} tarihli.` : "Fiyatlara ulaşılamıyor. İnternet bağlantını kontrol edip yeniden dene.";
}

/* Piyasa */
function board(title, ids, foot) {
  return h("table", {}, h("caption", {}, title),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, ""), foot ? null : h("th", { scope: "col", class: "bid" }, "Alış"), h("th", { scope: "col" }, foot ? "Son" : "Satış"), h("th", { scope: "col" }, "Değişim"))),
    h("tbody", {}, ids.map((id) => {
      const q = data.items[id];
      return h("tr", { class: id === selected ? "on" : "", onclick: () => { selected = id; render(); if (innerWidth < 860) $(".side").scrollIntoView(); } },
        h("th", { scope: "row" }, h("button", { "aria-pressed": String(id === selected), "data-id": id }, name(id), q?.stale ? h("span", { class: "muted small" }, " eski") : null)),
        foot ? null : h("td", { class: "num bid muted" }, price(q?.buy)),
        h("td", { class: "num price" }, price(q?.sell)),
        h("td", { class: `num ${tone(q?.change)}` }, pct(q?.change)));
    })));
}
function market() {
  const input = h("input", { name: "code", placeholder: "Hisse kodu, örneğin SISE", "aria-label": "Hisse kodu", autocomplete: "off", autocapitalize: "characters", maxlength: 6 });
  const err = h("p", { class: "small", role: "alert", style: "flex-basis:100%" });
  const add = h("form", { onsubmit: async (e) => {
    e.preventDefault();
    const code = input.value.trim().toLocaleUpperCase("en-US").replace(/İ/g, "I");
    if (!/^[A-Z0-9]{3,6}$/.test(code) || FIXED[code] || code === "XU100") return void (err.textContent = "Borsa kodunu yaz: 3-6 harf, örneğin THYAO.");
    if (state.stocks.includes(code)) return void (err.textContent = `${code} zaten listede.`);
    if (state.stocks.length >= 25) return void (err.textContent = "En fazla 25 hisse eklenebilir.");
    err.textContent = "Kontrol ediliyor…";
    try {
      const r = await getQuotes([code]);
      if (!r.items?.[code]) return void (err.textContent = `${code} için fiyat bulunamadı. ${STATIC ? "Kod doğruysa depodaki stocks.json listesine eklenmesi gerekir." : "Kodu kontrol et."}`);
      data.items[code] = r.items[code];
    } catch { return void (err.textContent = "Fiyat kaynağına ulaşılamadı. Biraz sonra yeniden dene."); }
    state.stocks.push(code); selected = code; save(); render();
  } }, input, h("button", { class: "btn" }, "Hisse ekle"), err);
  return h("div", { class: "split" },
    h("section", { class: "board", "aria-label": "Fiyat tabelası" }, GROUPS.map(([t, g]) => board(t, Object.keys(g))), board("Borsa İstanbul", ["XU100", ...state.stocks], true), add),
    detail());
}
function detail() {
  const id = selected, q = data.items[id], coin = COINS.includes(id), stock = !FIXED[id];
  const chart = h("div", { class: "chart loading" }), table = h("div");
  drawHistory(coin ? "GRAM" : id, chart, table);
  const notes = [
    coin && "Grafik gram altını gösterir; çeyrek, yarım ve tam altının geçmiş fiyatı ücretsiz kaynaklarda yok.",
    (id === "GRAM" || id === "GUMUS" || coin) && "Grafik uluslararası fiyat ve dolar kurundan hesaplanır, kuyumcu fiyatından biraz farklı olabilir.",
    q?.approx && "Ana kaynak yanıt vermediği için bu fiyat yaklaşıktır.",
    stock && (STATIC ? "Borsa fiyatları seans boyunca aralıklarla güncellenir, yarım saat veya daha fazla gecikebilir." : "Borsa verisi yaklaşık 15 dakika gecikmeli olabilir."),
  ].filter(Boolean);
  return h("section", { class: "panel stack side" },
    h("div", {}, h("h1", {}, name(id)), stock && q?.name && id !== "XU100" ? h("p", { class: "muted" }, q.name) : null),
    h("div", {}, h("p", { class: "big" }, id === "XU100" ? price(q?.sell) : tl(q?.sell)), h("p", { class: `num ${tone(q?.change)}` }, pct(q?.change), h("span", { class: "muted" }, " önceki güne göre")), q?.time ? h("p", { class: "muted small" }, `Fiyatın saati: ${new Date(q.time.includes("T") ? q.time : `${q.time.replace(" ", "T")}+03:00`).toLocaleString("tr-TR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`) : null,
      !stock && q && !q.single ? h("p", { class: "muted num" }, `Alış ${tl(q.buy)}, makas ${tl(q.sell - q.buy)}`) : null),
    h("div", { class: "ranges", role: "group", "aria-label": "Grafik aralığı" }, Object.entries(RANGES).map(([k, v]) => h("button", { "aria-pressed": String(k === range), "data-range": k, onclick: () => { range = k; render(); } }, v))),
    chart, h("details", {}, h("summary", {}, "Değerleri tablo olarak göster"), table),
    notes.map((n) => h("p", { class: "muted small" }, n)),
    id === "XU100" ? null : h("div", { class: "actions" }, h("button", { class: "btn", onclick: () => tradeForm(id) }, "Portföye ekle"),
      stock ? h("button", { class: "btn plain", onclick: () => { state.stocks = state.stocks.filter((s) => s !== id); selected = "USD"; save(); render(); } }, "Listeden çıkar") : null));
}

const histCache = new Map();
async function drawHistory(id, box, table) {
  const key = `${id}:${range}`, r = range;
  let hit = histCache.get(key);
  if (hit) paint(box, table, hit.points, r);
  if (hit && Date.now() - hit.at < 300000) return;
  try {
    hit = { at: Date.now(), points: await getHistory(id, r) };
    histCache.set(key, hit);
    paint(box, table, hit.points, r);
  } catch { if (!hit) { box.classList.remove("loading"); box.replaceChildren(h("p", { class: "muted" }, "Grafik yüklenemedi. Başka bir aralık seç veya sayfayı yenile.")); } }
}
const svg = (tag, a) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
function paint(box, table, pts, r) {
  box.classList.remove("loading");
  if (pts.length < 2) return box.replaceChildren(h("p", { class: "muted" }, "Bu aralık için veri yok. Daha uzun bir aralık seç."));
  const intraday = r === "1d" || r === "5d";
  const label = (t) => new Date(t).toLocaleString("tr-TR", r === "1d" ? { hour: "2-digit", minute: "2-digit" } : intraday ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
  const axis = (t) => new Date(t).toLocaleString("tr-TR", r === "1d" ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" });
  const draw = () => {
    const W = Math.max(box.clientWidth, 200), H = 240, B = 24, T = 48;
    const vs = pts.map((p) => p[1]), lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || hi * 0.01;
    const raw = span / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * mag).find((m) => m >= raw);
    const y0 = Math.floor(lo / step) * step, y1 = Math.max(Math.ceil(hi / step) * step, y0 + step);
    const dec = Math.max(0, Math.min(4, -Math.floor(Math.log10(step)))), f = nf(dec, dec);
    const L = f.format(y1).length * 7.4 + 10;
    const x = (i) => L + (i / (pts.length - 1)) * (W - L - 6), y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: 0, "aria-label": `Fiyat grafiği: ${price(vs[0])} ile başladı, son değer ${price(vs.at(-1))}. Ok tuşlarıyla gezilebilir.` });
    const text = (a, t) => { const e = svg("text", a); e.textContent = t; s.append(e); };
    for (let v = y0; v <= y1 + step / 2; v += step) { s.append(svg("line", { x1: L, x2: W, y1: y(v), y2: y(v), stroke: "var(--line)" })); text({ x: L - 8, y: y(v) + 4, "text-anchor": "end" }, f.format(v)); }
    text({ x: L, y: H - 4 }, axis(pts[0][0])); text({ x: W, y: H - 4, "text-anchor": "end" }, axis(pts.at(-1)[0]));
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p[1]).toFixed(1)}`).join("");
    s.append(svg("path", { d: `${line}L${x(pts.length - 1)} ${H - B}L${L} ${H - B}Z`, fill: "var(--accent)", opacity: 0.1 }),
      svg("path", { d: line, fill: "none", stroke: "var(--accent)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    const cross = svg("line", { y1: T, y2: H - B, stroke: "var(--muted)", visibility: "hidden" }), dot = svg("circle", { r: 5, fill: "var(--accent)", stroke: "var(--surface)", "stroke-width": 2 });
    s.append(cross, dot);
    const tip = h("div", { class: "tip", hidden: true });
    let at = pts.length - 1;
    const show = (i) => {
      at = Math.max(0, Math.min(pts.length - 1, i));
      cross.setAttribute("x1", x(at)); cross.setAttribute("x2", x(at)); cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", x(at)); dot.setAttribute("cy", y(pts[at][1]));
      tip.replaceChildren(h("b", {}, price(pts[at][1])), label(pts[at][0])); tip.hidden = false;
      tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, x(at) - tip.offsetWidth / 2))}px`;
    };
    const hide = () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); dot.setAttribute("cx", x(pts.length - 1)); dot.setAttribute("cy", y(vs.at(-1))); };
    hide();
    const move = (e) => show(Math.round(((e.clientX - s.getBoundingClientRect().left - L) / (W - L - 6)) * (pts.length - 1)));
    s.addEventListener("pointermove", move); s.addEventListener("pointerdown", move); s.addEventListener("pointerleave", hide);
    s.addEventListener("focus", () => show(at)); s.addEventListener("blur", hide);
    s.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(at + d); } });
    box.replaceChildren(s, tip);
  };
  let width = 0;
  new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; draw(); } }).observe(box);
  table.replaceChildren(h("table", { class: "plain" }, [...pts].reverse().map((p) => h("tr", {}, h("td", {}, label(p[0])), h("td", { class: "num" }, price(p[1]))))));
}

/* Portföy */
function portfolio() {
  const v = valuate(state.trades, data.items);
  const list = [...state.trades].sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const unit = (id) => UNITS[id] ?? "lot";
  const head = h("div", { class: "head" }, h("h1", {}, "Portföyün"), h("button", { class: "btn", onclick: () => tradeForm() }, "İşlem ekle"));
  if (!list.length) return h("div", { class: "stack" }, head, h("section", { class: "panel stack" }, h("h2", {}, "İlk varlığını ekle"),
    h("p", {}, "Elindeki altın, döviz veya hisseyi alış fiyatıyla gir. Güncel değerini ve kârını buradan izlersin."), backup()));
  return h("div", { class: "stack" }, head, h("div", { class: "split" },
    h("div", { class: "stack" },
      h("section", { class: "panel stack" }, h("div", {}, h("p", { class: "muted" }, "Bugün satsan eline geçecek"), h("p", { class: "big" }, tl(v.value))),
        h("div", { class: "figures" }, h("div", {}, "Kâr / zarar", h("b", { class: tone(v.profit) }, signed(v.profit)), v.cost ? h("span", { class: tone(v.profit) }, pct((v.profit / v.cost) * 100)) : null),
          h("div", {}, "Maliyet", h("b", {}, tl(v.cost))), h("div", {}, "Satışlardan kâr", h("b", { class: tone(v.realized) }, signed(v.realized)))),
        v.unpriced ? h("p", { class: "error" }, `${v.unpriced} varlığın fiyatı alınamadı, toplama katılmadı.`) : null,
        h("p", { class: "muted small" }, "Değerler alış kurundan hesaplanır; komisyon ve vergi dahil değildir.")),
      h("section", { class: "panel" }, h("h2", {}, "Varlıklar"), v.open.length ? h("ul", { class: "rows" }, v.open.map((p) => h("li", {},
        h("div", { class: "grow" }, h("b", {}, name(p.asset)), h("div", { class: "muted small" }, `${qtyF.format(p.qty)} ${unit(p.asset)}, ortalama ${tl(p.cost / p.qty)}`),
          p.value !== null && v.value ? h("div", { class: "small" }, `Portföy payı %${nf(0, 1).format((p.value / v.value) * 100)}`, h("div", { class: "bar", style: `width:${(p.value / v.value) * 100}%` })) : null),
        h("div", { class: "end num" }, h("b", {}, tl(p.value)), p.profit === null ? null : h("div", { class: tone(p.profit) }, signed(p.profit)))))) : h("p", { class: "muted" }, "Elinde varlık kalmadı."))),
    h("section", { class: "panel stack" }, h("h2", {}, "İşlem geçmişi"), h("ul", { class: "rows" }, list.map((t) => h("li", {},
      h("div", { class: "grow" }, h("b", {}, `${name(t.asset)} ${t.side === "buy" ? "alış" : "satış"}`), h("div", { class: "muted small" }, `${dateTr(t.date)}, ${qtyF.format(t.qty)} ${unit(t.asset)} × ${tl(t.price)}`)),
      h("span", { class: "num" }, tl(t.qty * t.price)),
      h("button", { class: "del", "aria-label": `${name(t.asset)} işlemini sil`, onclick: () => {
        const rest = state.trades.filter((x) => x !== t);
        try { positions(rest); } catch { return alert("Bu alış silinemez: sonraki bir satış bu miktarı kullanıyor. Önce o satışı sil."); }
        if (confirm("Bu işlem silinsin mi?")) { state.trades = rest; save(); render(); }
      } }, "Sil")))), backup())));
}
function backup() {
  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async () => {
    try {
      const s = JSON.parse(await file.files[0].text());
      if (!validState(s)) throw new Error();
      positions(s.trades);
      if (!confirm("Bu cihazdaki tüm kayıtların yerine yedektekiler gelecek. Devam edilsin mi?")) return;
      state = s; save(); render(); refresh();
    } catch { alert("Bu dosya geçerli bir yedek değil."); }
  } });
  return h("div", { class: "stack" }, h("p", { class: "muted small" }, "Kayıtların yalnızca bu cihazda durur. Başka cihaza taşımak için yedek indirip orada geri yükle."),
    h("div", { class: "actions" }, h("button", { class: "btn plain", onclick: () => {
      const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: "application/json" })), download: `finans-yedek-${today()}.json` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } }, "Yedek indir"), h("button", { class: "btn plain", onclick: () => file.click() }, "Yedeği geri yükle"), file));
}

/* Gelir gider */
function budget() {
  const m = month(state.entries, ym), max = m.categories[0]?.[1] ?? 0;
  return h("div", { class: "stack" },
    h("div", { class: "head" }, h("h1", {}, "Gelir ve gider"), h("div", { class: "actions" }, h("input", { type: "month", value: ym, "aria-label": "Ay", onchange: (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { ym = e.target.value; render(); } } }), h("button", { class: "btn", onclick: entryForm }, "Kayıt ekle"))),
    h("div", { class: "split" },
      h("div", { class: "stack" },
        h("section", { class: "panel stack" }, h("div", {}, h("p", { class: "muted" }, m.net < 0 ? "Bu ay fazla harcanan" : "Bu ay kalan"), h("p", { class: "big" }, tl(Math.abs(m.net)))),
          h("div", { class: "figures" }, h("div", {}, "Gelir", h("b", {}, tl(m.income))), h("div", {}, "Gider", h("b", {}, tl(m.expense))))),
        m.categories.length ? h("section", { class: "panel" }, h("h2", {}, "Para nereye gitti"), h("ul", { class: "rows" }, m.categories.map(([c, n]) => h("li", {}, h("div", { class: "grow" }, h("div", { class: "head" }, h("span", {}, c), h("b", { class: "num" }, tl(n))), h("div", { class: "bar", style: `width:${(n / max) * 100}%` })))))) : null),
      h("section", { class: "panel stack" }, h("h2", {}, "Kayıtlar"), m.list.length ? h("ul", { class: "rows" }, m.list.map((e) => h("li", {},
        h("div", { class: "grow" }, h("b", {}, e.category), h("div", { class: "muted small" }, dateTr(e.date) + (e.note ? `, ${e.note}` : ""))),
        h("span", { class: `num ${e.kind === "income" ? "up" : ""}` }, e.kind === "income" ? signed(e.amount) : tl(-e.amount)),
        h("button", { class: "del", "aria-label": `${e.category} kaydını sil`, onclick: () => { if (confirm("Bu kayıt silinsin mi?")) { state.entries = state.entries.filter((x) => x !== e); save(); render(); } } }, "Sil")))) : h("p", { class: "muted" }, "Bu ayda kayıt yok. Maaşını veya ilk harcamanı ekle."), backup())));
}

/* Formlar */
const field = (label, el) => h("label", {}, label, el);
const radios = (n, opts, on) => h("fieldset", { class: "seg", "aria-label": "Tür" }, opts.map(([v, t], i) => h("label", {}, h("input", { type: "radio", name: n, value: v, checked: i === 0, onchange: on }), t)));
function openForm(title, fields, action, submit) {
  const d = $("#dialog"), err = h("p", { class: "error", role: "alert" });
  const f = h("form", { onsubmit: (e) => { e.preventDefault(); const msg = submit(Object.fromEntries(new FormData(f))); if (msg) err.textContent = msg; else { d.close(); save(); render(); refresh(); } } },
    h("h2", {}, title), fields, err, h("div", { class: "actions" }, h("button", { class: "btn" }, action), h("button", { class: "btn plain", type: "button", onclick: () => d.close() }, "Vazgeç")));
  d.replaceChildren(f); d.showModal();
  return f;
}
function tradeForm(asset = "USD") {
  const stocks = [...new Set([...state.stocks, ...state.trades.map((t) => t.asset).filter((a) => !FIXED[a])])];
  const sel = h("select", { name: "asset", onchange: () => fill() }, [...GROUPS.map(([t, g]) => [t, Object.keys(g)]), ["Borsa İstanbul", stocks]].map(([t, ids]) => h("optgroup", { label: t }, ids.map((id) => h("option", { value: id, selected: id === asset }, name(id))))));
  const total = h("p", { class: "muted", "aria-live": "polite" }), p = h("input", { name: "price", inputmode: "decimal", autocomplete: "off", required: true }), q = h("input", { name: "qty", inputmode: "decimal", autocomplete: "off", required: true });
  const f = openForm("İşlem ekle", [radios("side", [["buy", "Aldım"], ["sell", "Sattım"]], () => fill()), field("Varlık", sel), field("Miktar (gram, adet, lot)", q), field("Birim fiyat (₺)", p), field("Tarih", h("input", { type: "date", name: "date", value: today(), max: today(), required: true })), total], "İşlemi kaydet", (v) => {
    const qty = parseNum(v.qty), pr = parseNum(v.price);
    if (!(qty > 0)) return "Miktarı sayı olarak yaz, örneğin 2,5.";
    if (!(pr >= 0)) return "Fiyatı sayı olarak yaz, örneğin 1.250,50.";
    const next = [...state.trades, { asset: v.asset, side: v.side, qty, price: pr, date: v.date, created: Date.now() }];
    try { positions(next); } catch { return "O tarihte elinde bu kadar yok. Miktarı veya tarihi düzelt."; }
    state.trades = next; tab = "portfolio";
  });
  const sum = () => { const a = parseNum(q.value), b = parseNum(p.value); total.textContent = a > 0 && b >= 0 ? `${qtyF.format(a)} × ${tl(b)} = ${tl(a * b)}` : ""; };
  const fill = () => { const x = data.items[sel.value]?.[f.elements.side.value === "buy" ? "sell" : "buy"]; p.value = x ? two.format(x) : ""; sum(); };
  f.addEventListener("input", sum); fill(); q.focus();
}
function entryForm() {
  const cat = h("select", { name: "category" });
  const fill = () => cat.replaceChildren(...CATS[f?.elements.kind.value ?? "expense"].map((c) => h("option", {}, c)));
  let f; fill();
  const amount = h("input", { name: "amount", inputmode: "decimal", autocomplete: "off", required: true });
  const shown = h("p", { class: "muted", "aria-live": "polite" });
  amount.addEventListener("input", () => { const n = parseNum(amount.value); shown.textContent = n > 0 ? tl(n) : ""; });
  f = openForm("Kayıt ekle", [radios("kind", [["expense", "Gider"], ["income", "Gelir"]], fill), field("Tutar (₺)", amount), shown, field("Kategori", cat), field("Tarih", h("input", { type: "date", name: "date", value: ym === today().slice(0, 7) ? today() : `${ym}-01`, required: true })), field("Not (isteğe bağlı)", h("input", { name: "note", maxlength: 80 }))], "Kaydı ekle", (v) => {
    const n = parseNum(v.amount);
    if (!(n > 0)) return "Tutarı sayı olarak yaz, örneğin 1.250,50.";
    state.entries.push({ kind: v.kind, amount: n, category: v.category, date: v.date, note: v.note.trim(), created: Date.now() });
    ym = v.date.slice(0, 7);
  });
  amount.focus();
}

function render(user = true) {
  // Otomatik yenileme, yazı yazılırken veya açık bir tablo varken ekranı değiştirmez.
  if (!user && ($("#view input:focus") || $("#view details[open]") || $("#view svg:focus"))) return;
  const a = document.activeElement?.dataset ?? {};
  const focus = a.id ? `[data-id="${a.id}"]` : a.range ? `[data-range="${a.range}"]` : null;
  document.querySelectorAll("nav button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.tab === tab));
  $("#view").replaceChildren({ market, portfolio, budget }[tab]());
  if (focus) $(focus)?.focus({ preventScroll: true });
}
document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => { tab = b.dataset.tab; render(); scrollTo(0, 0); }));
$("#status").addEventListener("click", refresh);
setInterval(() => { if (!document.hidden) refresh(); }, 30000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
status(); render(); refresh();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
