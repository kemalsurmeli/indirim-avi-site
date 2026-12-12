import yaml from "./vendor/js-yaml.mjs";
import { STORE_GROUPS } from "./stores.js";

// Ürün listesi ve fiyatların durduğu gizli depo
const DATA_REPO = "kemalsurmeli/indirim-avi";
const BRANCH = "main";
const WORKFLOW = "kontrol.yml";
const TOKEN_KEY = "indirim-avi-token";
const API = "https://api.github.com";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  token: localStorage.getItem(TOKEN_KEY),
  config: null,       // takip.yaml içeriği
  configSha: null,
  durum: { urunler: {}, kuponlar: {} },
  tab: "urunler",
  addMode: "urun",
  storeEdit: false,
  hiddenStores: new Set(JSON.parse(localStorage.getItem("indirim-avi-gizli") || "[]")),
};
const TABS = ["urunler", "magazalar", "kuponlar", "ayarlar"];

/* ---------- yardımcılar ---------- */
const tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 });
const fmtTL = (v) => (v == null ? "—" : tl.format(v));
const pctFmt = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}%${Math.abs(v).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
const dateTimeFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const favicon = (url) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host(url))}&sz=64`;
const CODE_RE = /\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{5,15}\b/g;

function ago(iso) {
  if (!iso) return "henüz kontrol edilmedi";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} saat önce`;
  return `${Math.round(h / 24)} gün önce`;
}

function toast(msg, ms = 3200) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), ms);
}

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decode(b64) {
  const bin = atob(b64.replace(/\s/g, ""));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/* ---------- GitHub ---------- */
async function gh(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    ...opts,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${state.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const err = new Error(`GitHub ${res.status}`);
    err.status = res.status;
    try { err.detail = (await res.json()).message; } catch {}
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

async function loadConfig() {
  const data = await gh(`/repos/${DATA_REPO}/contents/takip.yaml?ref=${BRANCH}`);
  state.configSha = data.sha;
  const cfg = yaml.load(b64decode(data.content)) || {};
  cfg.ayarlar = cfg.ayarlar || {};
  cfg.urunler = cfg.urunler || [];
  cfg.kupon_sayfalari = cfg.kupon_sayfalari || [];
  state.config = cfg;
}

async function loadDurum() {
  try {
    const data = await gh(`/repos/${DATA_REPO}/contents/veri/durum.json?ref=${BRANCH}`);
    state.durum = JSON.parse(b64decode(data.content));
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  state.durum.urunler ||= {};
  state.durum.kuponlar ||= {};
}

const YAML_HEADER = `# İndirim Avı takip listesi. Bu dosyayı siteden ya da elle düzenleyebilirsiniz.
# Ürün: url (zorunlu), ad, hedef (fiyat bunun altına inince ayrıca uyarır), secici (CSS, fiyat bulunamazsa)
`;

async function saveConfig(message, mutate) {
  // Başka bir cihazdan yapılan değişikliği ezmemek için önce en güncel hali al
  for (let attempt = 0; attempt < 2; attempt++) {
    await loadConfig();
    mutate(state.config);
    const text = YAML_HEADER + "\n" + yaml.dump(state.config, { lineWidth: -1, noRefs: true });
    try {
      const res = await gh(`/repos/${DATA_REPO}/contents/takip.yaml`, {
        method: "PUT",
        body: JSON.stringify({ message, content: b64encode(text), sha: state.configSha, branch: BRANCH }),
      });
      state.configSha = res.content.sha;
      return;
    } catch (e) {
      if (e.status !== 409 || attempt) throw e;
    }
  }
}

async function runCheck({ quiet = false } = {}) {
  try {
    await gh(`/repos/${DATA_REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: "POST",
      body: JSON.stringify({ ref: BRANCH }),
    });
    if (!quiet) toast("Kontrol başladı. Sonuçlar birkaç dakika içinde gelir.");
    scheduleReload();
    return true;
  } catch (e) {
    if (!quiet) toast(e.status === 403 ? "Anahtarın Actions izni yok. Ayarlar'dan yeni anahtar oluştur." : "Kontrol başlatılamadı.");
    return false;
  }
}

function scheduleReload() {
  const btn = $("#refresh-btn");
  btn.classList.add("spinning");
  clearTimeout(scheduleReload.t);
  // GitHub'daki kontrol ~2 dakika sürer
  scheduleReload.t = setTimeout(async () => {
    await refresh(false);
    btn.classList.remove("spinning");
  }, 150000);
}

/* ---------- ekranlar ---------- */
function show(tab) {
  state.tab = tab;
  $$(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  for (const t of TABS) $(`#tab-${t}`).hidden = t !== tab;
  $(".fab").hidden = tab !== "urunler";
}

function productView(item) {
  const rec = state.durum.urunler[item.url] || {};
  const hist = rec.gecmis || [];
  const first = hist.length ? hist[0][1] : null;
  const prev = hist.length > 1 ? hist[hist.length - 2][1] : null;
  const price = rec.fiyat ?? null;
  return {
    item, rec, hist, price, first, prev,
    name: item.ad || rec.ad || host(item.url),
    lastChange: prev && price ? ((price - prev) / prev) * 100 : 0,
    totalChange: first && price ? ((price - first) / first) * 100 : 0,
    low: rec.en_dusuk ?? null,
  };
}

function sparkline(hist, w = 280, h = 44) {
  if (hist.length < 2) return "";
  const pts = [...hist.map(([t, v]) => [new Date(t).getTime(), v]), [Date.now(), hist[hist.length - 1][1]]];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = (x) => 4 + ((x - x0) / (x1 - x0 || 1)) * (w - 8);
  const Y = (y) => (y1 === y0 ? h / 2 : 6 + (1 - (y - y0) / (y1 - y0)) * (h - 12));
  let d = `M${X(pts[0][0])},${Y(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) d += ` H${X(pts[i][0])} V${Y(pts[i][1])}`;
  const area = `${d} V${h} H${X(pts[0][0])} Z`;
  const last = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path class="area" d="${area}"/><path class="line" d="${d}" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

function changeBadge(pct, label = "") {
  if (!pct || Math.abs(pct) < 0.05) return `<span class="badge flat">${label || "Değişmedi"}</span>`;
  const cls = pct < 0 ? "down" : "up";
  const arrow = pct < 0 ? "↓" : "↑";
  return `<span class="badge ${cls}">${arrow} ${pctFmt(pct).replace(/^[+−]/, "")}${label ? " " + label : ""}</span>`;
}

function renderStats(views) {
  const priced = views.filter((v) => v.price != null);
  const dropped = priced.filter((v) => v.first && v.price < v.first);
  const saving = dropped.reduce((s, v) => s + (v.first - v.price), 0);
  $("#stats").innerHTML = `
    <div class="stat"><div class="label">Takipte</div><div class="value">${views.length}</div></div>
    <div class="stat"><div class="label">Fiyatı düşen</div><div class="value down">${dropped.length}</div></div>
    <div class="stat"><div class="label">Toplam düşüş</div><div class="value down">${fmtTL(saving).replace(",00", "")}</div></div>`;
}

function renderProducts() {
  const q = $("#search").value.trim().toLocaleLowerCase("tr");
  let views = state.config.urunler.map(productView);
  renderStats(views);
  $("#empty").hidden = views.length > 0;
  if (q) views = views.filter((v) => (v.name + " " + v.item.url).toLocaleLowerCase("tr").includes(q));
  const sort = $("#sort").value;
  const idx = new Map(state.config.urunler.map((p, i) => [p.url, i]));
  views.sort({
    degisim: (a, b) => a.totalChange - b.totalChange,
    yeni: (a, b) => idx.get(b.item.url) - idx.get(a.item.url),
    ucuz: (a, b) => (a.price ?? 1e12) - (b.price ?? 1e12),
    ad: (a, b) => a.name.localeCompare(b.name, "tr"),
  }[sort]);

  $("#products").innerHTML = views.map((v) => {
    const target = v.item.hedef;
    const hitTarget = target && v.price != null && v.price <= target;
    const atLow = v.price != null && v.low != null && v.hist.length > 1 && v.price <= v.low;
    const priceHtml = v.price != null
      ? `<div class="price">${fmtTL(v.price)}</div>`
      : `<div class="price pending">${v.rec.son_hata ? "Fiyat okunamadı" : "İlk kontrol bekleniyor…"}</div>`;
    return `<button class="product" data-url="${esc(v.item.url)}">
      <div class="product-head">
        <img class="favicon" onerror="this.style.visibility='hidden'" src="${favicon(v.item.url)}" alt="" loading="lazy">
        <div><div class="product-name">${esc(v.name)}</div><div class="product-site">${esc(host(v.item.url))}</div></div>
      </div>
      <div class="price-row">${priceHtml}${v.price != null ? changeBadge(v.totalChange) : ""}</div>
      ${sparkline(v.hist)}
      <div class="meta">
        ${hitTarget ? `<span class="badge target">🎯 Hedefin altında</span>` : target ? `<span>🎯 Hedef ${fmtTL(target)}</span>` : ""}
        ${atLow ? `<span class="badge down">⭐ En düşük fiyat</span>` : v.low != null ? `<span>En düşük ${fmtTL(v.low)}</span>` : ""}
        ${v.rec.son_hata && v.price != null ? `<span class="badge warn">Son kontrolde hata</span>` : ""}
        <span>${v.rec.son_kontrol ? ago(v.rec.son_kontrol) : v.rec.son_hata ? (/403/.test(v.rec.son_hata) ? "Site otomatik kontrolü engelledi" : "Sayfa okunamadı") : "henüz kontrol edilmedi"}</span>
      </div>
    </button>`;
  }).join("");
}

/* ---------- ürün detayı ve grafik ---------- */
function chartGeom(hist, W) {
  const pts = [...hist.map(([t, v]) => [new Date(t).getTime(), v]), [Date.now(), hist[hist.length - 1][1]]];
  const H = 220, L = 70, R = 12, T = 14, B = 26;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0 || y1 * 0.1 || 1) * 0.15;
  y0 = Math.max(0, y0 - pad); y1 += pad;
  const X = (x) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (y) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  return { pts, W, H, L, R, T, B, x0, x1, y0, y1, X, Y };
}

function chart(hist, W) {
  if (!hist.length) return `<p class="muted">Fiyat geçmişi ilk kontrolden sonra burada görünecek.</p>`;
  const { pts, H, L, R, T, B, x0, x1, y0, y1, X, Y } = chartGeom(hist, W);
  let d = `M${X(pts[0][0])},${Y(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) d += ` H${X(pts[i][0])} V${Y(pts[i][1])}`;
  const ticks = [0, 0.5, 1].map((f) => y0 + f * (y1 - y0));
  const grid = ticks.map((t) => `<line class="grid-line" x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}"/>
    <text class="axis-label" x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${esc(tl.format(t).replace(/,\d+$/, ""))}</text>`).join("");
  const xl = [x0, x1].map((x, i) => `<text class="axis-label" x="${X(x)}" y="${H - 6}" text-anchor="${i ? "end" : "start"}">${i ? "Bugün" : dateFmt.format(x)}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Fiyat geçmişi grafiği">
      ${grid}${xl}
      <path class="area" d="${d} V${H - B} H${X(pts[0][0])} Z"/>
      <path class="line" d="${d}"/>
      <line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/>
      <circle class="dot" r="5" visibility="hidden"/>
    </svg>
    <div class="tooltip" hidden></div>`;
}

function tableView(hist) {
  if (!hist.length) return "";
  return `<details class="table-view"><summary>Fiyat geçmişini tablo olarak gör</summary>
    <table>${[...hist].reverse().map(([t, v]) => `<tr><td>${dateTimeFmt.format(new Date(t))}</td><td>${fmtTL(v)}</td></tr>`).join("")}</table>
  </details>`;
}

function drawChart(root, hist) {
  const wrap = $(".chart-wrap", root);
  if (!wrap || !hist.length) return;
  const W = Math.max(260, Math.round(wrap.clientWidth));
  wrap.innerHTML = chart(hist, W);
  const svg = $(".chart", wrap);
  const { pts, H, x0, x1, X, Y } = chartGeom(hist, W);
  const cross = $(".cross", svg), dot = $(".dot", svg), tip = $(".tooltip", wrap);
  const move = (e) => {
    const r = svg.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const t = x0 + ((vx - X(x0)) / (X(x1) - X(x0) || 1)) * (x1 - x0);
    // basamaklı grafik: o andaki fiyat, o zamandan önceki son değişim
    let i = 0;
    while (i < pts.length - 1 && pts[i + 1][0] <= t) i++;
    const tt = Math.min(Math.max(t, x0), x1);
    const px = X(tt), py = Y(pts[i][1]);
    cross.setAttribute("x1", px); cross.setAttribute("x2", px);
    dot.setAttribute("cx", px); dot.setAttribute("cy", py);
    cross.setAttribute("visibility", "visible"); dot.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max((px / W) * r.width, 60), r.width - 60)}px`;
    tip.style.top = `${(py / H) * r.height}px`;
    tip.innerHTML = `<b>${fmtTL(pts[i][1])}</b>${dateFmt.format(new Date(tt))}`;
  };
  const leave = () => { cross.setAttribute("visibility", "hidden"); dot.setAttribute("visibility", "hidden"); tip.hidden = true; };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", leave);
}

function openDetail(url) {
  const item = state.config.urunler.find((p) => p.url === url);
  if (!item) return;
  const v = productView(item);
  const root = $("#detail");
  root.innerHTML = `
    <div class="detail-head">
      <img class="favicon" onerror="this.style.visibility='hidden'" src="${favicon(url)}" alt="">
      <div><h2>${esc(v.name)}</h2><div class="product-site">${esc(host(url))} · ${ago(v.rec.son_kontrol)}</div></div>
      <button class="close-x" aria-label="Kapat" data-close>✕</button>
    </div>
    <div class="detail-prices">
      <div><div class="label">Şimdi</div><div class="value">${fmtTL(v.price)}</div></div>
      <div><div class="label">En düşük</div><div class="value">${fmtTL(v.low)}</div></div>
      <div><div class="label">Eklendiğinde</div><div class="value">${fmtTL(v.first)}</div></div>
    </div>
    ${v.rec.son_hata ? `<p class="error">Son kontrolde sorun: ${esc(v.rec.son_hata.replace(/^\S+\s/, ""))}</p>` : ""}
    ${v.hist.length ? `<div class="chart-wrap"></div>${tableView(v.hist)}` : `<p class="muted">Fiyat geçmişi ilk kontrolden sonra burada görünecek.</p>`}
    <form class="row" id="target-form">
      <input type="number" step="0.01" min="0" inputmode="decimal" id="target-input" placeholder="Hedef fiyat (isteğe bağlı)" value="${item.hedef ?? ""}" aria-label="Hedef fiyat">
      <button class="btn btn-ghost" type="submit">Kaydet</button>
    </form>
    <div class="row wrap" style="margin-top:14px">
      <a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener">Ürüne git ↗</a>
      <button class="btn btn-danger" id="delete-btn">Takipten çıkar</button>
    </div>`;
  $("[data-close]", root).onclick = () => $("#detail-dialog").close();
  $("#target-form", root).onsubmit = async (e) => {
    e.preventDefault();
    const val = parseFloat($("#target-input", root).value);
    await guarded(async () => {
      await saveConfig(`Hedef fiyat: ${v.name}`, (cfg) => {
        const p = cfg.urunler.find((x) => x.url === url);
        if (!p) return;
        if (val > 0) p.hedef = val; else delete p.hedef;
      });
      toast("Hedef fiyat kaydedildi.");
      renderProducts();
    });
  };
  $("#delete-btn", root).onclick = async () => {
    if (!confirm(`"${v.name}" takipten çıkarılsın mı?`)) return;
    await guarded(async () => {
      await saveConfig(`Takipten çıkarıldı: ${v.name}`, (cfg) => { cfg.urunler = cfg.urunler.filter((x) => x.url !== url); });
      $("#detail-dialog").close();
      toast("Takipten çıkarıldı.");
      renderProducts();
    });
  };
  $("#detail-dialog").showModal();
  drawChart(root, v.hist);
}

/* ---------- mağazalar ---------- */
const storeLogo = (url) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host(url))}&sz=128`;

function renderStores() {
  const editing = state.storeEdit;
  const q = $("#store-search").value.trim().toLocaleLowerCase("tr");
  const hidden = state.hiddenStores;
  const total = STORE_GROUPS.reduce((n, g) => n + g.stores.length, 0);
  const visibleCount = STORE_GROUPS.reduce((n, g) => n + g.stores.filter(([, u]) => !hidden.has(u)).length, 0);
  $("#stores-sub").textContent = editing
    ? "Görmek istemediğin mağazaların tikini kaldır, sonra Bitti'ye bas."
    : `Logoya ya da adına bas, mağazaya git. ${visibleCount}/${total} mağaza gösteriliyor.`;
  $("#stores-edit").innerHTML = editing
    ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>Bitti`
    : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>Düzenle`;
  $("#stores-edit").classList.toggle("btn-primary", editing);
  $("#stores-edit").classList.toggle("btn-ghost", !editing);
  $("#stores-all").hidden = !editing;
  $("#stores-all").textContent = hidden.size ? "Tümünü seç" : "Hiçbirini seçme";
  $("#stores").classList.toggle("editing", editing);

  const html = STORE_GROUPS.map((g) => {
    let list = g.stores.filter(([name, url]) => editing || !hidden.has(url));
    if (q) list = list.filter(([name, url]) => (name + " " + url).toLocaleLowerCase("tr").includes(q));
    if (!list.length) return "";
    const on = g.stores.filter(([, u]) => !hidden.has(u)).length;
    const tiles = list.map(([name, url]) => {
      const inner = `<span class="store-logo"><img src="${storeLogo(url)}" alt="" loading="lazy"
          onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'letter',textContent:'${esc(name[0])}'}))"></span>
        <span class="store-name">${esc(name)}</span>`;
      return editing
        ? `<label class="store${hidden.has(url) ? " off" : ""}"><input type="checkbox" data-store="${esc(url)}" ${hidden.has(url) ? "" : "checked"} aria-label="${esc(name)}">${inner}</label>`
        : `<a class="store" href="${esc(url)}" target="_blank" rel="noopener">${inner}</a>`;
    }).join("");
    return `<div class="store-group"><h3>${esc(g.title)}${editing ? `<span class="count">${on}/${g.stores.length}</span>` : ""}</h3><div class="stores-grid">${tiles}</div></div>`;
  }).join("");
  $("#stores").innerHTML = html || `<div class="empty"><p>${q ? "Bu isimde mağaza yok." : "Tüm mağazaları gizledin. Düzenle'ye basıp istediklerini seçebilirsin."}</p></div>`;
}

function syncHiddenFromConfig() {
  if (state.storeEdit) return;
  const list = state.config?.gizli_magazalar;
  if (Array.isArray(list)) {
    state.hiddenStores = new Set(list);
    localStorage.setItem("indirim-avi-gizli", JSON.stringify(list));
  }
}

async function finishStoreEdit() {
  state.storeEdit = false;
  const list = [...state.hiddenStores];
  localStorage.setItem("indirim-avi-gizli", JSON.stringify(list));
  renderStores();
  const before = JSON.stringify((state.config.gizli_magazalar || []).slice().sort());
  if (before === JSON.stringify(list.slice().sort())) return;
  await guarded(async () => {
    await saveConfig("Mağaza listesi güncellendi", (cfg) => {
      if (list.length) cfg.gizli_magazalar = list; else delete cfg.gizli_magazalar;
    });
    toast("Mağaza listen kaydedildi.");
  });
}

/* ---------- kuponlar ---------- */
function renderCoupons() {
  const pages = state.config.kupon_sayfalari;
  if (!pages.length) {
    $("#coupons").innerHTML = `<div class="empty"><p>Henüz kupon sayfası yok.</p></div>`;
    return;
  }
  $("#coupons").innerHTML = pages.map((p) => {
    const offers = state.durum.kuponlar[p.url];
    const list = offers == null
      ? `<p class="muted">Henüz okunamadı. Bu site otomatik kontrolleri engelliyor olabilir.</p>`
      : offers.length
        ? `<ul class="offer-list">${offers.slice(0, 12).map((o) => `<li>${esc(o).replace(CODE_RE, (m) => `<mark>${m}</mark>`)}</li>`).join("")}</ul>
           ${offers.length > 12 ? `<p class="muted" style="margin-top:8px">… ve ${offers.length - 12} kampanya daha</p>` : ""}`
        : `<p class="muted">Şu an kampanya bulunamadı.</p>`;
    return `<div class="card coupon-card">
      <h3><img class="favicon" onerror="this.style.visibility='hidden'" src="${favicon(p.url)}" alt=""><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.ad || host(p.url))}</a>
        <span class="actions"><button class="icon-btn" data-del-coupon="${esc(p.url)}" aria-label="Kaldır" title="Kaldır">
          <svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></span></h3>
      ${list}
    </div>`;
  }).join("");
}

/* ---------- ürün / kupon ekleme ---------- */
function extractUrl(...texts) {
  for (const t of texts) {
    const m = String(t || "").match(/https?:\/\/[^\s"'<>]+/);
    if (m) return m[0];
  }
  return "";
}

function cleanUrl(raw) {
  try {
    const u = new URL(raw.trim());
    // takip parametrelerini temizle
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|gclid|fbclid|boutiqueId|merchantId|adjust_|_gl|srsltid)/i.test(k)) u.searchParams.delete(k);
    }
    u.hash = "";
    return u.toString();
  } catch {
    return "";
  }
}

function openAdd({ mode = "urun", url = "", name = "" } = {}) {
  state.addMode = mode;
  $("#add-title").textContent = mode === "urun" ? "Ürün ekle" : "Kupon sayfası ekle";
  $("#add-target-wrap").hidden = mode !== "urun";
  $("#add-submit").textContent = mode === "urun" ? "Takibe al" : "İzlemeye al";
  $("#add-url").placeholder = mode === "urun" ? "https://www.trendyol.com/..." : "https://www.ornek.com/kampanyalar";
  $("#add-url").value = url;
  $("#add-name").value = name;
  $("#add-target").value = "";
  $("#add-error").hidden = true;
  updateSiteChip();
  $("#add-dialog").showModal();
  if (!url) setTimeout(() => $("#add-url").focus(), 50);
}

function updateSiteChip() {
  const url = cleanUrl($("#add-url").value);
  const chip = $("#add-site");
  chip.hidden = !url;
  if (url) chip.innerHTML = `<img onerror="this.style.visibility='hidden'" src="${favicon(url)}" alt="">${esc(host(url))}`;
}

async function submitAdd() {
  const url = cleanUrl($("#add-url").value);
  const err = $("#add-error");
  if (!url) { err.textContent = "Geçerli bir link yapıştır."; err.hidden = false; return false; }
  const name = $("#add-name").value.trim();
  const target = parseFloat($("#add-target").value);
  const mode = state.addMode;
  const listKey = mode === "urun" ? "urunler" : "kupon_sayfalari";
  if (state.config[listKey].some((p) => p.url === url)) { err.textContent = "Bu link zaten takipte."; err.hidden = false; return false; }
  $("#add-submit").disabled = true;
  try {
    await saveConfig(mode === "urun" ? `Takibe alındı: ${name || host(url)}` : `Kupon sayfası: ${name || host(url)}`, (cfg) => {
      if (cfg[listKey].some((p) => p.url === url)) return;
      const entry = { url };
      if (name) entry.ad = name;
      if (mode === "urun" && target > 0) entry.hedef = target;
      cfg[listKey].push(entry);
    });
    $("#add-dialog").close();
    render();
    const started = await runCheck({ quiet: true });
    toast(started ? "Eklendi! İlk fiyat birkaç dakika içinde gelecek." : "Eklendi! İlk fiyat bir sonraki kontrolde gelecek.", 4500);
    return true;
  } catch (e) {
    err.textContent = errorText(e);
    err.hidden = false;
    return false;
  } finally {
    $("#add-submit").disabled = false;
  }
}

/* ---------- ayarlar ---------- */
function renderSettings() {
  const a = state.config.ayarlar;
  $("#only-drops").checked = !!a.sadece_indirimler;
  $("#min-pct").value = a.min_degisim_yuzde ?? 1;
  $("#conn-info").textContent = `Veriler gizli ${DATA_REPO} deposunda. Bu cihaz bağlı.`;
  $("#actions-link").href = `https://github.com/${DATA_REPO}/actions`;
  const base = new URL("./", location.href).href;
  $("#bookmarklet").href =
    `javascript:(()=>{window.open('${base}?ekle='+encodeURIComponent(location.href)+'&ad='+encodeURIComponent(document.title.slice(0,80)))})()`;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  $("#ios-install").hidden = !ios || standalone || !!deferredInstall;
  $("#android-install").hidden = ios || standalone || !!deferredInstall || !/android/i.test(navigator.userAgent);
  if (standalone) $("#install-text").textContent = "✓ İndirim Avı bu cihazda uygulama olarak yüklü.";
}

/* ---------- genel ---------- */
function errorText(e) {
  if (e.status === 401) return "Anahtar geçersiz ya da süresi dolmuş. Yeni bir anahtar oluşturup tekrar bağlan.";
  if (e.status === 403 || e.status === 404) return "Anahtarın bu depoya yazma izni yok. Contents için Read and write seçtiğinden emin ol.";
  if (!navigator.onLine) return "İnternet bağlantısı yok.";
  return `Bir sorun oldu (${e.detail || e.message}).`;
}

async function guarded(fn) {
  try { await fn(); } catch (e) { toast(errorText(e), 5000); }
}

function render() {
  syncHiddenFromConfig();
  renderProducts();
  renderStores();
  renderCoupons();
  renderSettings();
}

async function refresh(showSkeleton = true) {
  if (showSkeleton && !state.config) $("#products").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  await Promise.all([loadConfig(), loadDurum()]);
  render();
}

function showApp() {
  $("#setup").hidden = true;
  $(".tabs").hidden = false;
  $("#refresh-btn").hidden = false;
  show(state.tab);
}

function showSetup() {
  $("#setup").hidden = false;
  $(".tabs").hidden = true;
  $("#refresh-btn").hidden = true;
  $(".fab").hidden = true;
  for (const t of TABS) $(`#tab-${t}`).hidden = true;
  const owner = DATA_REPO.split("/")[0];
  const p = new URLSearchParams({
    name: "İndirim Avı sitesi",
    description: "İndirim Avı sitesinin ürün listesini okuyup yazabilmesi için",
    target_name: owner,
    expires_in: "none",
    contents: "write",
    actions: "write",
  });
  $("#token-link").href = `https://github.com/settings/personal-access-tokens/new?${p}`;
}

function pendingShare() {
  const q = new URLSearchParams(location.search);
  const url = cleanUrl(q.get("ekle") || extractUrl(q.get("url"), q.get("text"), q.get("title")));
  if (!url) {
    if (!q.has("yeni")) return null;
    history.replaceState(null, "", location.pathname);
    return { url: "", name: "" };
  }
  const titleParam = q.get("ad") || q.get("title") || "";
  const name = /^https?:/i.test(titleParam) ? "" : titleParam.split(/\s[|\-–]\s/)[0].trim().slice(0, 80);
  history.replaceState(null, "", location.pathname);
  return { url, name };
}

/* ---------- uygulama olarak yükleme ---------- */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredInstall = e;
  $("#install-btn").hidden = false;
  $("#install-btn-2").hidden = false;
  if (state.config) renderSettings();
});
window.addEventListener("appinstalled", () => {
  deferredInstall = null;
  $("#install-btn").hidden = true;
  $("#install-btn-2").hidden = true;
  toast("İndirim Avı yüklendi! Ana ekranında bulabilirsin.");
});
async function install() {
  if (!deferredInstall) { show("ayarlar"); return; }
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
}

/* ---------- başlat ---------- */
function bind() {
  $$(".tabs button").forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  $$("[data-open-add]").forEach((b) => (b.onclick = () => openAdd()));
  $("#add-coupon-btn").onclick = () => openAdd({ mode: "kupon" });
  $("#store-search").oninput = renderStores;
  $("#stores-edit").onclick = () => { if (state.storeEdit) finishStoreEdit(); else { state.storeEdit = true; renderStores(); } };
  $("#stores-all").onclick = () => {
    if (state.hiddenStores.size) state.hiddenStores.clear();
    else STORE_GROUPS.forEach((g) => g.stores.forEach(([, u]) => state.hiddenStores.add(u)));
    renderStores();
  };
  $("#stores").addEventListener("change", (e) => {
    const cb = e.target.closest("[data-store]");
    if (!cb) return;
    if (cb.checked) state.hiddenStores.delete(cb.dataset.store); else state.hiddenStores.add(cb.dataset.store);
    renderStores();
  });
  $("#install-btn").onclick = install;
  $("#install-btn-2").onclick = install;
  $("#refresh-btn").onclick = () => runCheck();
  $("#search").oninput = renderProducts;
  $("#sort").onchange = renderProducts;
  $("#add-url").oninput = updateSiteChip;
  $("#add-form").addEventListener("submit", async (e) => {
    if (e.submitter?.value === "cancel") return;
    e.preventDefault();
    await submitAdd();
  });
  $("#products").onclick = (e) => {
    const card = e.target.closest(".product");
    if (card) openDetail(card.dataset.url);
  };
  $("#coupons").onclick = async (e) => {
    const btn = e.target.closest("[data-del-coupon]");
    if (!btn || !confirm("Bu kupon sayfası izlemeden çıkarılsın mı?")) return;
    const url = btn.dataset.delCoupon;
    await guarded(async () => {
      await saveConfig("Kupon sayfası kaldırıldı", (cfg) => { cfg.kupon_sayfalari = cfg.kupon_sayfalari.filter((p) => p.url !== url); });
      renderCoupons();
      toast("Kaldırıldı.");
    });
  };
  $("#detail-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#add-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#save-settings").onclick = () => guarded(async () => {
    const minPct = Math.max(0, parseFloat($("#min-pct").value) || 0);
    const onlyDrops = $("#only-drops").checked;
    await saveConfig("Bildirim ayarları", (cfg) => {
      cfg.ayarlar.min_degisim_yuzde = minPct;
      cfg.ayarlar.sadece_indirimler = onlyDrops;
    });
    toast("Ayarlar kaydedildi.");
  });
  $("#logout").onclick = () => {
    if (!confirm("Bu cihazdaki anahtar silinsin mi? Ürün listen silinmez.")) return;
    localStorage.removeItem(TOKEN_KEY);
    location.reload();
  };
  $("#bookmarklet").onclick = (e) => { e.preventDefault(); toast("Bu düğmeyi yer imleri çubuğuna sürükle."); };
  $("#token-form").onsubmit = async (e) => {
    e.preventDefault();
    const token = $("#token-input").value.trim();
    state.token = token;
    const err = $("#token-error");
    err.hidden = true;
    try {
      await refresh();
      localStorage.setItem(TOKEN_KEY, token);
      showApp();
      toast("Bağlandı! 🎉");
      if (share) { openAdd(share); share = null; }
    } catch (ex) {
      state.token = null;
      err.textContent = errorText(ex);
      err.hidden = false;
    }
  };
}

let share = pendingShare();

async function start() {
  bind();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (!state.token) { showSetup(); return; }
  showApp();
  try {
    await refresh();
    if (share) { openAdd(share); share = null; }
  } catch (e) {
    if (e.status === 401) { localStorage.removeItem(TOKEN_KEY); state.token = null; showSetup(); $("#token-error").textContent = errorText(e); $("#token-error").hidden = false; }
    else toast(errorText(e), 6000);
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.config) refresh(false).catch(() => {});
});

start();
