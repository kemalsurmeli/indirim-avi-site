import { STORE_GROUPS } from "./stores.js?v=19";
import { initLanding } from "./landing.js?v=19";
import { CATEGORIES, COLORS, colorOf, analyze, buildOutfits, outfitPrompt, imageUrl } from "./kombin.js?v=19";

const SUPABASE_URL = "https://ohuxcuqyafqnsfwzpkoe.supabase.co";
const SUPABASE_KEY = "sb_publishable_wTLD_vqDKoccHrQsiOR8Ng_wsvPWD28";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "indirim-avi-oturum" },
});

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = {
  user: null,
  profile: null,
  config: null,       // { urunler, kupon_sayfalari, ayarlar } ekranların beklediği biçimde
  durum: { urunler: {}, kuponlar: {} },
  tab: "urunler",
  addMode: "urun",
  storeEdit: false,
  hiddenStores: new Set(JSON.parse(localStorage.getItem("indirim-avi-gizli") || "[]")),
  wardrobe: [],       // gardıroptaki tüm parçalar (takipteki ürünler + elle eklenenler)
  manual: [],
  kombinBase: null,
  kombinShuffle: 0,
  kombinImages: {},
  catalog: {},
};
const TABS = ["urunler", "kombin", "magazalar", "kuponlar", "ayarlar"];

/* ---------- yardımcılar ---------- */
const tl = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 });
const fmtTL = (v) => (v == null ? "—" : tl.format(v));
const pctFmt = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}%${Math.abs(v).toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;
const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
const dateTimeFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };
const cleanTitle = (t) => {
  if (!t) return null;
  const el = document.createElement("textarea");
  el.innerHTML = t;
  const v = el.value.replace(/\s+/g, " ").trim();
  return v.length > 1 ? v : null;
};
const thumb = (url, img, cls = "favicon") => img
  ? `<img class="${cls} photo" src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.dataset.f){this.style.visibility='hidden'}else{this.dataset.f=1;this.classList.remove('photo');this.src='${favicon(url)}'}">`
  : `<img class="${cls}" onerror="this.style.visibility='hidden'" src="${favicon(url)}" alt="" loading="lazy">`;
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

/* ---------- Supabase ---------- */
function must({ data, error }) {
  if (error) throw error;
  return data;
}

async function loadAll() {
  const [profile, products, subs, manual] = await Promise.all([
    sb.from("profiles").select("*").eq("id", state.user.id).single().then(must),
    sb.from("products").select("id,url,name,target,created_at,category,color").order("created_at").then(must),
    sb.from("user_coupon_pages").select("page_id, coupon_pages(id,url,name,offers,last_checked,last_error)").then(must),
    sb.from("wardrobe_items").select("*").order("created_at").then(must),
  ]);
  const urls = products.map((p) => p.url);
  let listings = [], prices = [];
  if (urls.length) {
    [listings, prices] = await Promise.all([
      sb.from("listings").select("*").in("url", urls).then(must),
      sb.from("listing_prices").select("url,checked_at,price").in("url", urls).order("checked_at").limit(5000).then(must),
    ]);
  }
  state.profile = profile;
  const byUrl = Object.fromEntries(listings.map((l) => [l.url, l]));
  const hist = {};
  for (const p of prices) (hist[p.url] ||= []).push([p.checked_at, Number(p.price)]);
  for (const k in hist) {
    const seen = new Set();
    hist[k] = hist[k].filter(([t]) => !seen.has(t) && seen.add(t)).sort((a, b) => new Date(a[0]) - new Date(b[0]));
  }

  state.config = {
    urunler: products.map((p) => ({ id: p.id, url: p.url, ad: p.name, hedef: p.target != null ? Number(p.target) : undefined, eklendi: p.created_at, tur: p.category, renk: p.color })),
    kupon_sayfalari: subs.map((s) => s.coupon_pages).filter(Boolean).map((c) => ({ id: c.id, url: c.url, ad: c.name })),
    ayarlar: { min_degisim_yuzde: Number(profile.min_change_pct), sadece_indirimler: profile.only_drops },
    gizli_magazalar: profile.hidden_stores || [],
  };
  const urunler = {};
  for (const p of products) {
    const l = byUrl[p.url] || {};
    // Kullanıcı eklediğinden beri olan geçmiş (ekleme anındaki fiyat başlangıç kabul edilir)
    const all = hist[p.url] || [];
    const added = new Date(p.created_at).getTime();
    let k = all.findIndex(([t]) => new Date(t).getTime() > added);
    if (k === -1) k = all.length;
    const gecmis = all.slice(Math.max(0, k - 1));
    urunler[p.url] = {
      ad: cleanTitle(l.title), resim: l.image, fiyat: l.price != null ? Number(l.price) : null, en_dusuk: l.lowest != null ? Number(l.lowest) : null,
      stokta: l.in_stock, son_kontrol: l.last_checked, son_hata: l.last_error, gecmis, aciklama: l.description,
    };
  }
  state.manual = manual;
  const kuponlar = {};
  for (const s of subs) if (s.coupon_pages?.offers) kuponlar[s.coupon_pages.url] = s.coupon_pages.offers;
  state.durum = { urunler, kuponlar };
  buildWardrobe();
}

// "KETEN KARIŞIMLI GÖMLEK - Ekru" gibi büyük harfli adları okunur yap
const niceCase = (t) => {
  if (!t) return t;
  const letters = t.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, "");
  const upper = letters.replace(/[^A-ZÇĞİÖŞÜ]/g, "").length;
  if (letters.length < 4 || upper / letters.length < 0.7) return t;
  const low = t.toLocaleLowerCase("tr");
  return low.charAt(0).toLocaleUpperCase("tr") + low.slice(1);
};

// Takipteki ürünler ve elle eklenen parçalar tek gardıropta: tür ve renk elle seçilmediyse addan tanınır
function buildWardrobe() {
  const items = [];
  for (const p of state.config.urunler) {
    const rec = state.durum.urunler[p.url] || {};
    const name = p.ad || niceCase(rec.ad) || host(p.url);
    const info = analyze(`${rec.ad || ""} ${p.ad || ""}`, rec.aciklama || "");
    items.push({ key: `p${p.id}`, kind: "urun", id: p.id, name, url: p.url, image: rec.resim, price: rec.fiyat ?? null,
      store: host(p.url), category: p.tur || info.category, color: p.renk || info.color, info, auto: !p.tur });
  }
  for (const m of state.manual) {
    const info = analyze(m.name);
    items.push({ key: `w${m.id}`, kind: "elle", id: m.id, name: m.name, url: m.url, image: null, price: m.price != null ? Number(m.price) : null,
      store: m.store || (m.url ? host(m.url) : ""), category: m.category || info.category, color: m.color || info.color, info });
  }
  state.wardrobe = items;
}

async function callApi(body) {
  const { data, error } = await sb.functions.invoke("api", { body });
  if (error) throw error;
  return data;
}

// Fiyatı otomatik okunamayan siteler sistemde tutulmaz.
const UNSUPPORTED_HOSTS = ["tommy.com", "puma.com", "damattween.com", "letgo.com", "sahibinden.com", "hepsiburada.com", "a101.com.tr", "adidas.com.tr", "defacto.com.tr", "koton.com", "hm.com", "n11.com", "ciceksepeti.com", "pazarama.com", "koctas.com.tr", "teknosa.com", "mediamarkt.com.tr", "vatanbilgisayar.com", "dolap.com", "gardrops.com", "etsy.com", "carrefoursa.com", "getir.com", "happy.com.tr", "istegelsin.com", "skechers.com.tr", "vans.com.tr", "watsons.com.tr", "sephora.com.tr", "eveshop.com.tr", "tommy.com.tr", "puma.com.tr", "damat.com.tr", "amazon.com.tr", "nike.com", "sokmarket.com.tr", "bim.com.tr"];
const unsupportedHost = (url) => {
  const h = host(url);
  return UNSUPPORTED_HOSTS.find((d) => h === d || h.endsWith("." + d)) || null;
};

async function preview(url) {
  let res;
  try {
    res = await callApi({ action: "preview", url });
  } catch {
    return; /* bağlantı sorunu: düzenli kontrol halleder */
  }
  if (res && res.ok === false && !res.price) {
    // Bu siteden fiyat okunamadı: ürünü takipten çıkar ve nedenini söyle
    const item = state.config.urunler.find((p) => p.url === url);
    await sb.from("products").delete().eq("url", url);
    await refresh(false);
    toast(`${host(url)} sitesinden fiyat otomatik okunamadı. Parçayı gardıroba elle ekleyebilirsin.`, 7000);
    openAdd({ mode: "elle", url, name: item?.ad || cleanTitle(res.title) || "", note: `${host(url)} sayfası otomatik okunamadı. Adını ve istersen fiyatını yaz, gardırobuna ekleyeyim. Fiyat takibi bu parça için yapılmaz.` });
    return;
  }
  await refresh(false);
  if (res?.price) toast(`İlk fiyat: ${fmtTL(res.price)}. Değişince Telegram'dan haber vereceğim.`, 5000);
}

/* ---------- ekranlar ---------- */
function show(tab) {
  state.tab = tab;
  $$(".tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
  for (const t of TABS) $(`#tab-${t}`).hidden = t !== tab;
  $(".fab").hidden = tab !== "urunler";
  if (tab === "kombin") renderKombin();
  moveIndicator();
}

function moveIndicator() {
  const btn = $(`.tabs button[aria-selected="true"]`);
  const ind = $(".tab-indicator");
  if (!btn || !ind || $(".tabs").hidden) return;
  ind.style.width = `${btn.offsetWidth}px`;
  ind.style.transform = `translateX(${btn.offsetLeft}px)`;
}

function productView(item) {
  const rec = state.durum.urunler[item.url] || {};
  const hist = rec.gecmis || [];
  const first = hist.length ? hist[0][1] : null;
  const prev = hist.length > 1 ? hist[hist.length - 2][1] : null;
  const price = rec.fiyat ?? null;
  return {
    item, rec, hist, price, first, prev,
    name: item.ad || niceCase(rec.ad) || host(item.url),
    lastChange: prev && price ? ((price - prev) / prev) * 100 : 0,
    totalChange: first && price ? ((price - first) / first) * 100 : 0,
    low: rec.en_dusuk ?? null,
  };
}

function sparkline(hist, down = false, w = 280, h = 40) {
  if (hist.length < 2) return "";
  const pts = [...hist.map(([t, v]) => [new Date(t).getTime(), v]), [Date.now(), hist[hist.length - 1][1]]];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = (x) => 4 + ((x - x0) / (x1 - x0 || 1)) * (w - 8);
  const Y = (y) => (y1 === y0 ? h / 2 : 6 + (1 - (y - y0) / (y1 - y0)) * (h - 12));
  let d = `M${X(pts[0][0])},${Y(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) d += ` H${X(pts[i][0])} V${Y(pts[i][1])}`;
  const area = `${d} V${h} H${X(pts[0][0])} Z`;
  return `<svg class="spark${down ? " down" : ""}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path class="area" stroke="none" d="${area}"/><path class="line" fill="none" d="${d}" vector-effect="non-scaling-stroke"/>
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
  const total = views.length + state.manual.length;
  const key = `${total}|${dropped.length}|${saving}`;
  if ($("#stats").dataset.key === key) return;
  $("#stats").dataset.key = key;
  $("#stats").innerHTML = `
    <div class="stat reveal"><div class="label"><i></i>Gardıropta</div><div class="value num" data-count="${total}">0</div></div>
    <div class="stat reveal" style="--i:1"><div class="label"><i class="down"></i>Fiyatı düşen</div><div class="value num down" data-count="${dropped.length}">0</div></div>
    <div class="stat reveal" style="--i:2"><div class="label"><i class="down"></i>Toplam düşüş</div><div class="value num down" data-count="${saving}" data-money="1">₺0</div></div>`;
  $$("#stats [data-count]").forEach((el) => countUp(el, Number(el.dataset.count), el.dataset.money ? (v) => fmtTL(v).replace(/,\d+$/, "") : (v) => String(Math.round(v))));
}

function renderProducts() {
  const q = $("#search").value.trim().toLocaleLowerCase("tr");
  let views = state.config.urunler.map(productView);
  renderStats(views);
  $("#empty").hidden = views.length + state.manual.length > 0;
  if (q) views = views.filter((v) => (v.name + " " + v.item.url).toLocaleLowerCase("tr").includes(q));
  const byKey = Object.fromEntries(state.wardrobe.map((w) => [w.key, w]));
  const sort = $("#sort").value;
  const idx = new Map(state.config.urunler.map((p, i) => [p.url, i]));
  views.sort({
    degisim: (a, b) => a.totalChange - b.totalChange,
    yeni: (a, b) => idx.get(b.item.url) - idx.get(a.item.url),
    ucuz: (a, b) => (a.price ?? 1e12) - (b.price ?? 1e12),
    ad: (a, b) => a.name.localeCompare(b.name, "tr"),
  }[sort]);

  const best = views.filter((v) => v.price != null && v.totalChange < -1).sort((a, b) => a.totalChange - b.totalChange)[0];
  const beamUrl = best?.item.url;
  $("#products").innerHTML = views.map((v, i) => {
    const target = v.item.hedef;
    const hitTarget = target && v.price != null && v.price <= target;
    const atLow = v.price != null && v.low != null && v.hist.length > 1 && v.price <= v.low;
    const priceHtml = v.price != null
      ? `<div class="price">${fmtTL(v.price)}</div>`
      : `<div class="price pending">${v.rec.son_hata ? "Fiyat okunamadı" : "İlk kontrol bekleniyor…"}</div>`;
    const dropped = v.price != null && v.first && v.price < v.first;
    const oldHtml = dropped ? `<div class="old-price">${fmtTL(v.first)}</div>` : "";
    return `<div class="product reveal${v.item.url === beamUrl ? " beam" : ""}" role="button" tabindex="0" aria-label="${esc(v.name)} ayrıntıları" style="--i:${Math.min(i, 12)}" data-url="${esc(v.item.url)}">
      <a class="product-head product-link" href="${esc(v.item.url)}" target="_blank" rel="noopener" title="Ürün sayfasını aç">
        ${thumb(v.item.url, v.rec.resim)}
        <div><div class="product-name">${esc(v.name)}</div><div class="product-site">${esc(host(v.item.url))} <svg class="ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></div></div>
      </a>
      <div class="price-row"><div class="price-stack">${oldHtml}${priceHtml}</div>${v.price != null ? changeBadge(v.totalChange) : ""}</div>
      ${sparkline(v.hist, dropped)}
      ${wardrobeTags(byKey[`p${v.item.id}`])}
      <div class="meta">
        ${hitTarget ? `<span class="badge target">🎯 Hedefin altında</span>` : target ? `<span>🎯 Hedef ${fmtTL(target)}</span>` : ""}
        ${atLow ? `<span class="badge down">⭐ En düşük fiyat</span>` : v.low != null ? `<span>En düşük ${fmtTL(v.low)}</span>` : ""}
        ${v.rec.son_hata && v.price != null ? `<span class="badge warn">Son kontrolde hata</span>` : ""}
        <span>${v.rec.son_kontrol ? ago(v.rec.son_kontrol) : v.rec.son_hata ? (/403/.test(v.rec.son_hata) ? "Site otomatik kontrolü engelledi" : "Sayfa okunamadı") : "henüz kontrol edilmedi"}</span>
      </div>
    </div>`;
  }).join("") + state.wardrobe.filter((w) => w.kind === "elle" && (!q || (w.name + " " + w.store).toLocaleLowerCase("tr").includes(q))).map((w, i) => {
    const c = colorOf(w.color);
    const head = `<span class="manual-swatch" style="--sw:${c?.hex || "var(--surface-2)"}" aria-hidden="true">${esc((CATEGORIES[w.category] || "?")[0])}</span>
        <div><div class="product-name">${esc(w.name)}</div><div class="product-site">${esc(w.store || "Elle eklendi")}${w.url ? ` <svg class="ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>` : ""}</div></div>`;
    return `<div class="product manual reveal" style="--i:${Math.min(views.length + i, 12)}" data-key="${w.key}">
      ${w.url ? `<a class="product-head product-link" href="${esc(w.url)}" target="_blank" rel="noopener" title="Ürün sayfasını aç">${head}</a>` : `<div class="product-head">${head}</div>`}
      <div class="price-row"><div class="price-stack"><div class="price${w.price == null ? " pending" : ""}">${w.price != null ? fmtTL(w.price) : "Fiyat girilmedi"}</div></div>
        <button class="icon-btn" data-del-manual="${w.id}" aria-label="Gardıroptan çıkar" title="Gardıroptan çıkar"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>
      ${wardrobeTags(w)}
      <div class="meta"><span>Elle eklendi, fiyat takibi yok</span></div>
    </div>`;
  }).join("");
}

function wardrobeTags(w) {
  if (!w) return "";
  const c = colorOf(w.color);
  return `<div class="wtags">
    <span class="wtag">${esc(CATEGORIES[w.category] || "Türü belirsiz")}</span>
    ${c ? `<span class="wtag"><i style="background:${c.hex}"></i>${esc(c.tr)}</span>` : ""}
    <button type="button" class="wtag kombin-go" data-kombin="${w.key}">✨ Kombin öner</button>
  </div>`;
}

/* ---------- kombinler ---------- */
const catOptions = (sel) => `<option value="">Otomatik tanı</option>` + Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${v}</option>`).join("");
const colorOptions = (sel) => `<option value="">Otomatik tanı</option>` + COLORS.map((c) => `<option value="${c.key}"${c.key === sel ? " selected" : ""}>${c.tr}</option>`).join("");

function openKombin(key) {
  state.kombinBase = key;
  state.kombinShuffle = 0;
  show("kombin");
  scrollTo({ top: 0, behavior: reduceMotion.matches ? "auto" : "smooth" });
}

function renderKombin() {
  if (!state.config) return;
  const items = state.wardrobe.filter((w) => w.category);
  const picker = $("#kombin-base");
  const gender = state.profile?.gender;
  $("#kombin-shuffle").hidden = !items.length;
  if (!items.length) {
    picker.innerHTML = "";
    $("#kombins").innerHTML = `<div class="empty"><div class="empty-icon">✨</div><h2>Önce gardırobuna bir parça ekle</h2>
      <p>${state.wardrobe.length ? "Eklediğin parçaların türünü tanıyamadım. Kartın üstüne basıp türünü seçebilirsin." : "Beğendiğin bir giysinin linkini ekle, ona yakışan kombinleri hemen göstereyim."}</p>
      <button class="btn btn-primary" data-open-add-k>Parça ekle</button></div>`;
    return;
  }
  if (!items.some((w) => w.key === state.kombinBase)) state.kombinBase = items[items.length - 1].key;
  picker.innerHTML = items.map((w) => {
    const c = colorOf(w.color);
    const pic = w.image ? `<img src="${esc(w.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
    return `<button type="button" class="base-chip" role="option" aria-selected="${w.key === state.kombinBase}" data-base="${w.key}">
      <span class="base-pic" style="--sw:${c?.hex || "var(--surface-2)"}">${pic}</span><span class="base-name">${esc(w.name)}</span></button>`;
  }).join("");
  const base = items.find((w) => w.key === state.kombinBase);
  if (!gender) { $("#kombins").innerHTML = `<div class="empty"><p>Önce kombinleri kimin için hazırlayacağımı seç.</p><button class="btn btn-primary" data-ask-gender>Seç</button></div>`; return; }
  const cat = state.catalog[gender];
  if (cat === undefined) { loadCatalog(gender); }
  const outfits = buildOutfits(base, state.wardrobe.filter((w) => w.category), gender, state.kombinShuffle, cat || null);
  state.outfits = outfits;
  $("#kombins").innerHTML = outfits.map((o, oi) => {
    const known = o.items.filter((i) => i.price != null);
    const sum = known.reduce((t, i) => t + i.price, 0);
    const unknown = o.items.length - known.length;
    const img = state.kombinImages[imageKey(o)];
    return `<article class="card kombin-card reveal" style="--i:${oi}">
      <header class="kombin-head"><div><h3>${esc(o.title)}</h3><p class="muted">${esc(o.note)}</p></div></header>
      <div class="kombin-visual" data-o="${oi}">
        ${img ? `<img src="${esc(img)}" alt="${esc(o.title)} kombin, yapay zeka çizimi" referrerpolicy="no-referrer">`
              : `<div class="kombin-collage n${Math.min(o.items.length, 4)}" aria-hidden="true">${o.items.slice(0, 4).map((i) => i.image
                  ? `<span><img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.background='${colorOf(i.color)?.hex || "var(--surface-2)"}';this.remove()"></span>`
                  : `<span class="sw-tile" style="background:${colorOf(i.color)?.hex || "var(--surface-2)"}"><em>${esc(CATEGORIES[i.category] || "")}</em></span>`).join("")}</div>
                 <button type="button" class="btn btn-primary btn-sm" data-draw="${oi}">🪄 Mankende gör</button>`}
        ${img ? `<p class="ai-note">Yapay zeka çizimi, ürünler farklı görünebilir.</p>` : ""}
      </div>
      <ul class="kombin-items">${o.items.map((i) => kombinItem(i)).join("")}</ul>
      <footer class="kombin-total"><span>Toplam</span><b>${known.length ? fmtTL(sum) : "—"}</b>${unknown ? `<span class="muted">+ ${unknown} parça mağaza fiyatıyla</span>` : ""}</footer>
    </article>`;
  }).join("");
}

// Kombin kataloğu: seçilen cinsiyet ve unisex ürünler, tür başına en yeni 300 ürün (oturum boyunca saklanır)
async function loadCatalog(gender) {
  state.catalog[gender] = null;
  try {
    const cats = ["ust", "alt", "dis", "elbise", "ayakkabi"];
    const parts = await Promise.all(cats.map((c) => sb.from("catalog").select("url,store,title,image,price,category,color,gender")
      .eq("category", c).in("gender", [gender, "unisex"]).order("updated_at", { ascending: false }).limit(300).then(must)));
    state.catalog[gender] = parts.flat().sort(() => Math.random() - 0.5);
  } catch {
    state.catalog[gender] = [];
  }
  if (state.tab === "kombin" && state.profile?.gender === gender) renderKombin();
}

function kombinItem(i) {
  const c = colorOf(i.color);
  const sw = `<i class="sw" style="background:${c?.hex || "var(--surface-2)"}"></i>`;
  const label = i.role === "base" ? "Seçtiğin parça" : i.role === "own" ? "Gardırobundan" : i.role === "catalog" ? `${CATEGORIES[i.category]} · ${i.store}` : CATEGORIES[i.category];
  const name = i.url ? `<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.name)}</a>` : esc(i.name);
  const right = i.role === "suggest"
    ? `<span class="muted">fiyat mağazada</span>`
    : `<b>${i.price != null ? fmtTL(i.price) : "—"}</b>`;
  const links = i.links ? `<div class="kombin-links"><span class="muted">Benzerine bak:</span>${i.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.store)} ↗</a>`).join("")}</div>` : "";
  if (i.role === "catalog") {
    return `<li class="ki ki-catalog"><a class="ki-photo" href="${esc(i.url)}" target="_blank" rel="noopener" aria-label="${esc(i.name)} ürününe git">
        <img src="${esc(i.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('noimg');this.remove()"></a>
      <div class="ki-body"><span class="ki-role">${esc(label)}</span><span class="ki-name">${name}</span>
        <a class="ki-go" href="${esc(i.url)}" target="_blank" rel="noopener">Ürüne git ↗</a></div>
      <div class="ki-price"><b>${fmtTL(i.price)}</b></div></li>`;
  }
  return `<li class="ki ki-${i.role}">${sw}<div class="ki-body"><span class="ki-role">${esc(label)}</span><span class="ki-name">${name}</span>${links}</div><div class="ki-price">${right}</div></li>`;
}

const imageKey = (o) => `${state.profile?.gender}|${o.items.map((i) => i.key || i.name).join("|")}`;
let drawing = false;
function drawOutfit(oi) {
  const o = state.outfits?.[oi];
  if (!o || drawing) { if (drawing) toast("Bir çizim sürüyor, bitince sıradakini başlatabilirsin."); return; }
  drawing = true;
  const box = $(`.kombin-visual[data-o="${oi}"]`);
  box.innerHTML = `<div class="drawing"><span class="spinner" aria-hidden="true"></span><p>Manken çiziliyor…<br><span class="muted">Ücretsiz çizim servisi 20 ile 60 saniye sürebilir.</span></p></div>`;
  const prompt = outfitPrompt(o, state.profile?.gender);
  const seed = [...imageKey(o)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 1000000;
  const url = imageUrl(prompt, seed);
  const img = new Image();
  img.referrerPolicy = "no-referrer";
  const done = () => { drawing = false; clearTimeout(timer); };
  const timer = setTimeout(() => { img.src = ""; fail(); }, 120000);
  const fail = () => {
    done();
    box.innerHTML = `<div class="drawing"><p>Çizim şu an gelmedi. Ücretsiz servis yoğun olabilir.</p><button type="button" class="btn btn-ghost btn-sm" data-draw="${oi}">Tekrar dene</button></div>`;
  };
  img.onload = () => { done(); state.kombinImages[imageKey(o)] = url; renderKombin(); };
  img.onerror = fail;
  img.src = url;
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
  const line = $(".line", svg);
  try { line.style.setProperty("--len", Math.ceil(line.getTotalLength())); } catch { /* eski tarayıcı */ }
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
      ${thumb(url, v.rec.resim)}
      <div><h2>${esc(v.name)}</h2><div class="product-site">${esc(host(url))} · ${ago(v.rec.son_kontrol)}</div></div>
      <button class="close-x" aria-label="Kapat" data-close>✕</button>
    </div>
    <div class="detail-prices">
      <div><div class="label">Şimdi</div><div class="value" ${v.price != null ? `data-count="${v.price}"` : ""}>${fmtTL(v.price)}</div></div>
      <div><div class="label">En düşük</div><div class="value">${fmtTL(v.low)}</div></div>
      <div><div class="label">Eklendiğinde</div><div class="value">${fmtTL(v.first)}</div></div>
    </div>
    ${v.rec.son_hata ? `<p class="error">Son kontrolde sorun: ${esc(v.rec.son_hata.replace(/^\S+\s/, ""))}</p>` : ""}
    ${v.hist.length ? `<div class="chart-wrap"></div>${tableView(v.hist)}` : `<p class="muted">Fiyat geçmişi ilk kontrolden sonra burada görünecek.</p>`}
    <div class="grid-2 detail-kind">
      <label>Türü<select id="detail-cat">${catOptions(item.tur)}</select></label>
      <label>Rengi<select id="detail-color">${colorOptions(item.renk)}</select></label>
    </div>
    <form class="row" id="target-form">
      <input type="number" step="0.01" min="0" inputmode="decimal" id="target-input" placeholder="Hedef fiyat (isteğe bağlı)" value="${item.hedef ?? ""}" aria-label="Hedef fiyat">
      <button class="btn btn-ghost" type="submit">Kaydet</button>
    </form>
    <div class="row wrap" style="margin-top:14px">
      <a class="btn btn-primary" href="${esc(url)}" target="_blank" rel="noopener">Ürüne git ↗</a>
      <button class="btn btn-ghost" id="detail-kombin">✨ Kombin öner</button>
      <button class="btn btn-danger" id="delete-btn">Gardıroptan çıkar</button>
    </div>`;
  $("[data-close]", root).onclick = () => $("#detail-dialog").close();
  const saveKind = () => guarded(async () => {
    must(await sb.from("products").update({ category: $("#detail-cat", root).value || null, color: $("#detail-color", root).value || null }).eq("id", item.id));
    await refresh(false);
    toast("Türü ve rengi kaydedildi.");
  });
  $("#detail-cat", root).onchange = saveKind;
  $("#detail-color", root).onchange = saveKind;
  $("#detail-kombin", root).onclick = () => { $("#detail-dialog").close(); openKombin(`p${item.id}`); };
  $("#target-form", root).onsubmit = async (e) => {
    e.preventDefault();
    const val = parseFloat($("#target-input", root).value);
    await guarded(async () => {
      must(await sb.from("products").update({ target: val > 0 ? val : null }).eq("id", item.id));
      await refresh(false);
      toast("Hedef fiyat kaydedildi.");
    });
  };
  $("#delete-btn", root).onclick = async () => {
    if (!confirm(`"${v.name}" gardıroptan çıkarılsın mı?`)) return;
    await guarded(async () => {
      must(await sb.from("products").delete().eq("id", item.id));
      $("#detail-dialog").close();
      await refresh(false);
      toast("Gardıroptan çıkarıldı.");
    });
  };
  $("#detail-dialog").showModal();
  drawChart(root, v.hist);
  const now = $("[data-count]", root);
  if (now) countUp(now, Number(now.dataset.count), fmtTL, v.first || Number(now.dataset.count) * 1.15);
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
        <span class="store-name">${esc(name)}</span>${unsupportedHost(url) ? `<span class="store-note">Fiyat takibi yok</span>` : ""}`;
      return editing
        ? `<label class="store${hidden.has(url) ? " off" : ""}"><input type="checkbox" data-store="${esc(url)}" ${hidden.has(url) ? "" : "checked"} aria-label="${esc(name)}">${inner}</label>`
        : `<a class="store" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(name)} sitesine git"><span class="go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg></span>${inner}</a>`;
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
    must(await sb.from("profiles").update({ hidden_stores: list }).eq("id", state.user.id));
    state.config.gizli_magazalar = list;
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
  $("#coupons").innerHTML = pages.map((p, i) => {
    const offers = state.durum.kuponlar[p.url];
    const list = offers == null
      ? `<p class="muted">Henüz okunamadı. Bu site otomatik kontrolleri engelliyor olabilir.</p>`
      : offers.length
        ? `<ul class="offer-list">${offers.slice(0, 12).map((o) => `<li>${esc(o).replace(CODE_RE, (m) => `<mark title="Kopyalamak için dokun" data-code="${m}">${m}</mark>`)}</li>`).join("")}</ul>
           ${offers.length > 12 ? `<p class="muted" style="margin-top:8px">… ve ${offers.length - 12} kampanya daha</p>` : ""}`
        : `<p class="muted">Şu an kampanya bulunamadı.</p>`;
    return `<div class="card coupon-card reveal" style="--i:${Math.min(i, 10)}">
      <h3><img class="favicon" onerror="this.style.visibility='hidden'" src="${favicon(p.url)}" alt=""><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.ad || host(p.url))}</a>
        <span class="actions"><button class="icon-btn" data-del-coupon="${esc(p.url)}" aria-label="Kaldır" title="Kaldır">
          <svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></span></h3>
      <div class="perf" aria-hidden="true"></div>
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

function openAdd({ mode = "urun", url = "", name = "", note = "" } = {}) {
  state.addMode = mode;
  const manual = mode === "elle";
  $("#add-title").textContent = { urun: "Parça ekle", elle: "Parçayı elle ekle", kupon: "Kampanya sayfası ekle" }[mode];
  $("#add-target-wrap").hidden = mode !== "urun";
  $("#add-manual").hidden = !manual;
  $("#add-switch").hidden = mode !== "urun";
  $("#add-pick").hidden = mode !== "urun";
  $("#add-paste").hidden = mode === "kupon" || !navigator.clipboard?.readText;
  if (mode === "urun") renderPickStores();
  $("#add-note").hidden = !note && !manual;
  $("#add-note").textContent = note || "Linki okunamayan mağazalardaki (H&M, Koton, Nike gibi) parçaları böyle ekleyebilirsin. Fiyat takibi yapılmaz ama kombinlerde kullanılır.";
  $("#add-url").required = !manual;
  $("#add-url-label").innerHTML = manual ? `Ürün linki <span class="muted">(isteğe bağlı)</span>` : "Ürün linki";
  $("#add-name-label").innerHTML = manual ? "Parçanın adı" : `Kısa ad <span class="muted">(isteğe bağlı)</span>`;
  $("#add-name").required = manual;
  $("#add-submit").textContent = { urun: "Gardıroba ekle", elle: "Gardıroba ekle", kupon: "İzlemeye al" }[mode];
  $("#add-url").placeholder = mode === "kupon" ? "https://www.ornek.com/kampanyalar" : "https://www.zara.com/tr/...";
  $("#add-url").value = url;
  $("#add-name").value = name;
  $("#add-target").value = "";
  $("#add-store").value = url ? storeName(url) : "";
  $("#add-price").value = "";
  $("#add-cat").innerHTML = catOptions("");
  $("#add-color").innerHTML = colorOptions("");
  $("#add-error").hidden = true;
  updateSiteChip();
  $("#add-dialog").showModal();
  if (!url && (mode !== "urun" || matchMedia("(hover: hover)").matches)) setTimeout(() => $(mode === "elle" ? "#add-name" : "#add-url").focus(), 50);
}

// Parça ekle penceresindeki mağaza listesi: basınca mağaza yeni sekmede açılır
function renderPickStores() {
  const list = STORE_GROUPS.flatMap((g) => g.stores).filter(([, u]) => !state.hiddenStores.has(u));
  $("#add-stores").innerHTML = list.map(([name, url]) => `<a class="pick-store${state.pickStore === name ? " on" : ""}" href="${esc(url)}" target="_blank" rel="noopener" data-pick="${esc(name)}">
      <span class="store-logo"><img src="${storeLogo(url)}" alt="" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'letter',textContent:'${esc(name[0])}'}))"></span>
      <span class="pick-name">${esc(name)}</span>${unsupportedHost(url) ? `<span class="pick-note">elle</span>` : ""}</a>`).join("");
}

async function pasteLink() {
  try {
    const text = await navigator.clipboard.readText();
    const url = extractUrl(text);
    if (!url) { toast("Panoda bir link bulamadım. Ürün sayfasında linki kopyalayıp tekrar dene."); return; }
    $("#add-url").value = url;
    updateSiteChip();
  } catch {
    toast("Tarayıcı yapıştırmaya izin vermedi. Linki kutuya uzun basıp yapıştırabilirsin.");
    $("#add-url").focus();
  }
}

function updateSiteChip() {
  const url = cleanUrl($("#add-url").value);
  const chip = $("#add-site");
  chip.hidden = !url;
  if (url) chip.innerHTML = `<img onerror="this.style.visibility='hidden'" src="${favicon(url)}" alt="">${esc(host(url))}`;
}

async function submitManual() {
  const err = $("#add-error");
  const raw = $("#add-url").value.trim();
  const url = raw ? cleanUrl(raw) : null;
  const name = $("#add-name").value.trim();
  if (raw && !url) { err.textContent = "Link geçersiz görünüyor, boş da bırakabilirsin."; err.hidden = false; return false; }
  if (!name) { err.textContent = "Parçanın adını yaz, örneğin: Siyah oversize tişört."; err.hidden = false; return false; }
  const price = parseFloat($("#add-price").value);
  const info = analyze(name);
  const row = {
    name: name.slice(0, 120), url, store: $("#add-store").value.trim().slice(0, 60) || null, price: price >= 0 ? price : null,
    category: $("#add-cat").value || info.category || null, color: $("#add-color").value || info.color || null,
  };
  $("#add-submit").disabled = true;
  try {
    must(await sb.from("wardrobe_items").insert(row));
    $("#add-dialog").close();
    await refresh(false);
    toast(row.category ? "Gardırobuna eklendi. Kombin önerileri hazır." : "Eklendi. Türünü tanıyamadım, Kombin önerisi için kartından tür seçebilirsin.", 5000);
    return true;
  } catch (e) {
    err.textContent = errorText(e);
    err.hidden = false;
    return false;
  } finally {
    $("#add-submit").disabled = false;
  }
}

async function submitAdd() {
  if (state.addMode === "elle") return submitManual();
  const url = cleanUrl($("#add-url").value);
  const err = $("#add-error");
  if (!url) { err.textContent = "Geçerli bir link yapıştır."; err.hidden = false; return false; }
  const name = $("#add-name").value.trim();
  const target = parseFloat($("#add-target").value);
  const mode = state.addMode;
  const listKey = mode === "urun" ? "urunler" : "kupon_sayfalari";
  if (state.config[listKey].some((p) => p.url === url)) { err.textContent = "Bu link zaten takipte."; err.hidden = false; return false; }
  if (mode === "urun" && unsupportedHost(url)) {
    // Bu site otomatik okumayı engelliyor: parçayı elle eklemeye geç
    openAdd({ mode: "elle", url, name, note: `${unsupportedHost(url)} otomatik okumayı engelliyor, bu yüzden fiyatını takip edemem. Adını ve istersen fiyatını yaz, parçayı yine de gardırobuna ekleyip kombinlerde kullanayım.` });
    return false;
  }
  $("#add-submit").disabled = true;
  try {
    if (mode === "urun") {
      must(await sb.from("products").insert({ url, name: name || null, target: target > 0 ? target : null }));
    } else {
      must(await sb.rpc("add_coupon_page", { p_url: url, p_name: name || host(url) }));
    }
    $("#add-dialog").close();
    await refresh(false);
    if (mode === "urun") {
      toast("Eklendi! Ürün sayfası okunuyor, türünü ve rengini tanıyıp kombin hazırlayacağım…", 6000);
      preview(url);
    } else {
      toast("Kupon sayfası eklendi. Yeni kampanya çıkınca haber vereceğim.", 4500);
    }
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
  $$(".seg [data-gender]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.gender === state.profile?.gender)));
  const a = state.config.ayarlar;
  $("#only-drops").checked = !!a.sadece_indirimler;
  $("#min-pct").value = a.min_degisim_yuzde ?? 1;
  const tgName = state.profile?.telegram_name;
  $("#conn-info").textContent = `${tgName ? tgName + " olarak" : "Telegram ile"} giriş yaptın. Bildirimler Telegram'daki The Icon botundan gelir.`;
  const base = new URL("./", location.href).href;
  $("#bookmarklet").href =
    `javascript:(()=>{window.open('${base}?ekle='+encodeURIComponent(location.href)+'&ad='+encodeURIComponent(document.title.slice(0,80)))})()`;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  $("#ios-install").hidden = !ios || standalone || !!deferredInstall;
  $("#android-install").hidden = ios || standalone || !!deferredInstall || !/android/i.test(navigator.userAgent);
  if (standalone) $("#install-text").textContent = "✓ The Icon bu cihazda uygulama olarak yüklü.";
}

// Linkten mağaza adı: listede varsa adı, yoksa alan adı
function storeName(url) {
  const h = host(url).replace(/^www\d?\./, "");
  for (const g of STORE_GROUPS) for (const [name, u] of g.stores) {
    const d = host(u).replace(/^(www\d?|tr)\./, "");
    if (h === d || h.endsWith("." + d)) return name;
  }
  return h;
}

/* ---------- cinsiyet ---------- */
function askGender() {
  if (!$("#gender-dialog").open) $("#gender-dialog").showModal();
}

async function setGender(g) {
  await guarded(async () => {
    must(await sb.from("profiles").update({ gender: g }).eq("id", state.user.id));
    state.profile.gender = g;
    state.kombinImages = {};
    if ($("#gender-dialog").open) $("#gender-dialog").close();
    renderSettings();
    renderKombin();
    toast(g === "kadin" ? "Kombinler kadın modasına göre hazırlanacak." : "Kombinler erkek modasına göre hazırlanacak.");
    if (share) { openAdd(share); share = null; }
  });
}

/* ---------- genel ---------- */
function errorText(e) {
  if (!navigator.onLine) return "İnternet bağlantısı yok.";
  if (e?.code === "23505") return "Bu link zaten takipte.";
  if (/200 ürün/.test(e?.message || "")) return "En fazla 200 ürün takip edebilirsin.";
  if (/JWT|session|401/i.test(e?.message || "")) return "Oturumun sona ermiş, tekrar giriş yap.";
  return `Bir sorun oldu (${e?.message || e}).`;
}

// "Kontrol et": tüm ürünlerini şimdi sunucuda okut, değişen varsa Telegram'dan haber gelir.
let checking = false;
async function checkNow() {
  if (checking) return;
  if (!state.config?.urunler.length) { toast("Önce bir ürün ekle, sonra kontrol edebilirim."); return; }
  checking = true;
  const btns = [$("#check-btn"), $("#refresh-btn")];
  btns.forEach((b) => { b.classList.add("spinning"); b.disabled = true; b.setAttribute("aria-busy", "true"); });
  const label = $("#check-btn span");
  label.textContent = "Kontrol ediliyor…";
  try {
    const res = await callApi({ action: "check_now" });
    await refresh(false);
    if (!res?.ok) toast(res?.reason || "Şu an kontrol edilemedi.", 5000);
    else {
      const parts = [`${res.checked} ürün kontrol edildi`];
      parts.push(res.changed ? `${res.changed} üründe fiyat değişti, Telegram'a haber gitti` : "fiyat değişmemiş");
      if (res.failed) parts.push(`${res.failed} site okunamadı`);
      if (res.checked < res.total) parts.push("kalanlar düzenli kontrolde bakılacak");
      toast(parts.join(", ") + ".", 6000);
    }
  } catch (e) {
    toast(errorText(e), 5000);
  } finally {
    checking = false;
    label.textContent = "Kontrol et";
    btns.forEach((b) => { b.classList.remove("spinning"); b.disabled = false; b.removeAttribute("aria-busy"); });
  }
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
  if (state.tab === "kombin") renderKombin();
}

// İsmi ya da görseli eksik ürünler için sayfayı bir kez daha okut (oturum başına bir kez).
async function backfillLooks() {
  const tried = JSON.parse(sessionStorage.getItem("indirim-avi-gorsel") || "[]");
  const todo = state.config.urunler.filter((p) => {
    const r = state.durum.urunler[p.url] || {};
    return !tried.includes(p.url) && (!r.resim || !(r.ad || "").trim() || r.aciklama == null || (!p.ad && /^&\w+;$/.test(r.ad || "")));
  }).slice(0, 5);
  if (!todo.length) return;
  sessionStorage.setItem("indirim-avi-gorsel", JSON.stringify([...tried, ...todo.map((p) => p.url)]));
  const results = await Promise.allSettled(todo.map((p) => callApi({ action: "preview", url: p.url })));
  if (results.some((r) => r.status === "fulfilled" && (r.value?.image || r.value?.title || r.value?.price))) await refresh(false);
}

async function refresh(showSkeleton = true) {
  if (showSkeleton && !state.config) $("#products").innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  await loadAll();
  render();
}

function showApp() {
  $("#setup").hidden = true;
  document.body.classList.remove("landing-mode");
  if ($("#login-dialog").open) $("#login-dialog").close();
  $(".tabs").hidden = false;
  $("#refresh-btn").hidden = false;
  $("#search-btn").hidden = false;
  $("#logout-top").hidden = false;
  show(state.tab);
}

function showSetup() {
  $("#setup").hidden = false;
  document.body.classList.add("landing-mode");
  $(".tabs").hidden = true;
  $("#refresh-btn").hidden = true;
  $("#search-btn").hidden = true;
  $("#logout-top").hidden = true;
  $(".fab").hidden = true;
  for (const t of TABS) $(`#tab-${t}`).hidden = true;
}

/* ---------- Telegram ile giriş ---------- */
const LOGIN_KEY = "indirim-avi-giris-kodu";
let pollTimer = null;

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function botUsername() {
  const { data } = await sb.from("app_public").select("value").eq("key", "bot_username").maybeSingle();
  return data?.value || null;
}

async function startLogin() {
  const err = $("#token-error");
  err.hidden = true;
  const bot = await botUsername();
  if (!bot) {
    err.textContent = "Giriş şu an hazırlanıyor, birkaç dakika sonra tekrar dene.";
    err.hidden = false;
    return;
  }
  const code = newCode();
  sessionStorage.setItem(LOGIN_KEY, JSON.stringify({ code, at: Date.now() }));
  const link = `https://t.me/${bot}?start=${code}`;
  $("#tg-open").href = link;
  const win = window.open(link, "_blank");
  if (!win) location.href = link;
  waitLogin(code);
}

function openLogin() {
  const d = $("#login-dialog");
  if (!d.open) d.showModal();
}

function waitLogin(code) {
  openLogin();
  $("#tg-login").hidden = true;
  $("#login-wait").hidden = false;
  clearTimeout(pollTimer);
  const started = Date.now();
  const tick = async () => {
    if (Date.now() - started > 10 * 60 * 1000) return stopLogin("Süre doldu, tekrar dene.");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (data.ready && data.token_hash) {
        const { error } = await sb.auth.verifyOtp({ token_hash: data.token_hash, type: "email" });
        if (error) throw error;
        sessionStorage.removeItem(LOGIN_KEY);
        return; // onAuthStateChange devralır
      }
    } catch (e) {
      console.warn(e);
    }
    pollTimer = setTimeout(tick, document.visibilityState === "visible" ? 2000 : 3000);
  };
  waitLogin.tick = () => { clearTimeout(pollTimer); tick(); };
  tick();
}

function stopLogin(msg) {
  clearTimeout(pollTimer);
  waitLogin.tick = null;
  sessionStorage.removeItem(LOGIN_KEY);
  $("#tg-login").hidden = false;
  $("#login-wait").hidden = true;
  if (msg) { $("#token-error").textContent = msg; $("#token-error").hidden = false; }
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
  toast("The Icon yüklendi! Ana ekranında bulabilirsin.");
});
async function install() {
  if (!deferredInstall) {
    if (!state.user) {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      toast(ios ? "Safari'de Paylaş düğmesine, sonra Ana Ekrana Ekle'ye dokun." : "Tarayıcı menüsünden (⋮) Uygulamayı yükle ya da Ana ekrana ekle'yi seç.", 6000);
      return;
    }
    show("ayarlar");
    return;
  }
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
}

/* ---------- hareket yardımcıları ---------- */
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

function countUp(el, to, format, from = 0) {
  if (reduceMotion.matches || !isFinite(to)) { el.textContent = format(to); return; }
  const dur = 900, t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = format(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- tema ---------- */
const THEME_KEY = "indirim-avi-tema";
const darkMq = matchMedia("(prefers-color-scheme: dark)");
const effectiveTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

function setTheme(mode) {
  const root = document.documentElement;
  if (mode === "system") {
    root.removeAttribute("data-theme");
    localStorage.setItem(THEME_KEY, "system");
  } else {
    root.dataset.theme = mode;
    localStorage.setItem(THEME_KEY, mode);
  }
  const label = { light: "açık", dark: "koyu", system: "sistem" }[mode];
  $("#theme-btn").title = `Tema: ${label}`;
  if (state.config) toast(`Tema: ${label}`);
}

/* ---------- komut paleti ---------- */
const cmdk = { items: [], sel: 0 };
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function cmdkActions() {
  const nav = (tab, label, icon) => ({ group: "Git", label, icon, run: () => show(tab) });
  return [
    { group: "Komutlar", label: "Parça ekle", icon: "➕", sub: "N", run: () => openAdd() },
    { group: "Komutlar", label: "Parçayı elle ekle", icon: "✍️", run: () => { show("urunler"); openAdd({ mode: "elle" }); } },
    { group: "Komutlar", label: "Kampanya sayfası ekle", icon: "🎟️", run: () => { show("kuponlar"); openAdd({ mode: "kupon" }); } },
    { group: "Komutlar", label: effectiveTheme() === "dark" ? "Açık temaya geç" : "Koyu temaya geç", icon: "🌓", run: () => setTheme(effectiveTheme() === "dark" ? "light" : "dark") },
    { group: "Komutlar", label: "Sistem temasını kullan", icon: "💻", run: () => setTheme("system") },
    { group: "Komutlar", label: "Fiyatları şimdi kontrol et", icon: "🔄", run: checkNow },
    { group: "Komutlar", label: "Çıkış yap", icon: "🚪", run: () => $("#logout-top").click() },
    nav("urunler", "Gardırop", "👕"), nav("kombin", "Kombinler", "✨"), nav("magazalar", "Mağazalar", "🏬"), nav("kuponlar", "Kampanyalar", "🎟️"), nav("ayarlar", "Ayarlar", "⚙️"),
  ];
}

function cmdkRender() {
  const q = $("#cmdk-input").value.trim().toLocaleLowerCase("tr");
  const match = (t) => !q || t.toLocaleLowerCase("tr").includes(q);
  const items = [];
  for (const p of state.config?.urunler || []) {
    const v = productView(p);
    if (match(v.name + " " + p.url)) {
      items.push({ group: "Gardırobun", label: v.name, img: v.rec.resim || favicon(p.url), sub: v.price != null ? fmtTL(v.price) : "", run: () => { show("urunler"); openDetail(p.url); } });
    }
  }
  for (const g of STORE_GROUPS) for (const [name, url] of g.stores) {
    if (q && match(name)) items.push({ group: "Mağazalar", label: name, img: storeLogo(url), sub: host(url), run: () => window.open(url, "_blank", "noopener") });
  }
  for (const a of cmdkActions()) if (match(a.label)) items.push(a);
  cmdk.items = items.slice(0, 40);
  cmdk.sel = Math.min(cmdk.sel, Math.max(0, cmdk.items.length - 1));
  let last = "";
  $("#cmdk-list").innerHTML = cmdk.items.length ? cmdk.items.map((it, i) => {
    const head = it.group !== last ? `<div class="cmdk-group">${esc(it.group)}</div>` : "";
    last = it.group;
    const icon = it.img ? `<img src="${it.img}" alt="" onerror="this.style.visibility='hidden'">` : `<span class="ic">${it.icon || "•"}</span>`;
    return `${head}<button class="cmdk-item" role="option" data-i="${i}" aria-selected="${i === cmdk.sel}">${icon}<span>${esc(it.label)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ""}</button>`;
  }).join("") : `<div class="cmdk-empty">Sonuç yok</div>`;
  $(`#cmdk-list [aria-selected="true"]`)?.scrollIntoView({ block: "nearest" });
}

function openCmdk() {
  if (!state.user) return;
  $("#cmdk-input").value = "";
  cmdk.sel = 0;
  cmdkRender();
  if (!$("#cmdk").open) $("#cmdk").showModal();
  $("#cmdk-input").focus();
}

function runCmdk(i) {
  const it = cmdk.items[i];
  if (!it) return;
  $("#cmdk").close();
  setTimeout(it.run, 10);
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
  $("#refresh-btn").onclick = checkNow;
  $("#check-btn").onclick = checkNow;
  $("#search").oninput = renderProducts;
  $("#sort").onchange = renderProducts;
  $("#add-url").oninput = updateSiteChip;
  $("#add-form").addEventListener("submit", async (e) => {
    if (e.submitter?.value === "cancel") return;
    e.preventDefault();
    await submitAdd();
  });
  $("#products").onclick = async (e) => {
    if (e.target.closest("a")) return; // ürün adı / görseli: mağaza sayfası yeni sekmede açılır
    const k = e.target.closest("[data-kombin]");
    if (k) { openKombin(k.dataset.kombin); return; }
    const del = e.target.closest("[data-del-manual]");
    if (del) {
      if (!confirm("Bu parça gardıroptan çıkarılsın mı?")) return;
      await guarded(async () => {
        must(await sb.from("wardrobe_items").delete().eq("id", Number(del.dataset.delManual)));
        await refresh(false);
        toast("Gardıroptan çıkarıldı.");
      });
      return;
    }
    const card = e.target.closest(".product");
    if (card?.dataset.url) openDetail(card.dataset.url);
  };
  $("#add-paste").onclick = pasteLink;
  $("#add-stores").addEventListener("click", (e) => {
    const a = e.target.closest("[data-pick]");
    if (!a) return;
    state.pickStore = a.dataset.pick;
    $$(".pick-store", $("#add-stores")).forEach((x) => x.classList.toggle("on", x === a));
    $("#add-url").placeholder = `${a.dataset.pick} ürün linkini buraya yapıştır`;
  });
  $("#add-switch").onclick = () => openAdd({ mode: "elle", url: cleanUrl($("#add-url").value), name: $("#add-name").value.trim() });
  $("#kombin-base").onclick = (e) => {
    const b = e.target.closest("[data-base]");
    if (!b) return;
    state.kombinBase = b.dataset.base;
    state.kombinShuffle = 0;
    renderKombin();
  };
  $("#kombin-shuffle").onclick = () => { state.kombinShuffle++; renderKombin(); };
  $("#kombins").onclick = (e) => {
    const d = e.target.closest("[data-draw]");
    if (d) { drawOutfit(Number(d.dataset.draw)); return; }
    if (e.target.closest("[data-open-add-k]")) { show("urunler"); openAdd(); return; }
    if (e.target.closest("[data-ask-gender]")) askGender();
  };
  $$("[data-gender]").forEach((b) => (b.onclick = () => setGender(b.dataset.gender)));
  $("#products").onkeydown = (e) => {
    const card = e.target.classList?.contains("product") && e.target.dataset.url ? e.target : null;
    if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openDetail(card.dataset.url); }
  };
  $("#coupons").onclick = async (e) => {
    const btn = e.target.closest("[data-del-coupon]");
    if (!btn || !confirm("Bu kupon sayfası izlemeden çıkarılsın mı?")) return;
    const url = btn.dataset.delCoupon;
    await guarded(async () => {
      const page = state.config.kupon_sayfalari.find((p) => p.url === url);
      must(await sb.from("user_coupon_pages").delete().eq("page_id", page.id).eq("user_id", state.user.id));
      await refresh(false);
      toast("Kaldırıldı.");
    });
  };
  $("#detail-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#add-dialog").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  $("#save-settings").onclick = () => guarded(async () => {
    const minPct = Math.max(0, parseFloat($("#min-pct").value) || 0);
    const onlyDrops = $("#only-drops").checked;
    must(await sb.from("profiles").update({ min_change_pct: Math.min(minPct, 50), only_drops: onlyDrops }).eq("id", state.user.id));
    await refresh(false);
    toast("Ayarlar kaydedildi.");
  });
  const logout = async () => {
    if (!confirm("Bu cihazdan çıkış yapılsın mı? Ürün listen silinmez.")) return;
    // Sadece bu cihazdan çık: ağ hatası olsa bile oturum kesin kapanır
    await sb.auth.signOut({ scope: "local" }).catch(() => {});
    if (state.user) { state.user = null; state.config = null; showSetup(); }
    scrollTo(0, 0);
  };
  $("#logout").onclick = logout;
  $("#logout-top").onclick = logout;
  $("#delete-account").onclick = async () => {
    if (!confirm("Hesabın, ürün listen ve tüm ayarların kalıcı olarak silinsin mi? Bu geri alınamaz.")) return;
    await guarded(async () => {
      await callApi({ action: "delete_account" });
      await sb.auth.signOut();
      toast("Hesabın silindi.");
    });
  };
  $("#bookmarklet").onclick = (e) => { e.preventDefault(); toast("Bu düğmeyi yer imleri çubuğuna sürükle."); };
  $("#tg-login").onclick = startLogin;
  $("[data-close-login]").onclick = () => $("#login-dialog").close();
  initLanding({
    onLogin: openLogin,
    onInstall: install,
    onTheme: () => setTheme(document.documentElement.dataset.theme === "light" ? "dark" : "light"),
    botLink: () => botUsername().then((b) => (b ? `https://t.me/${b}` : null)).catch(() => null),
  });

  // Tema
  $("#theme-btn").onclick = () => setTheme(effectiveTheme() === "dark" ? "light" : "dark");
  $("#theme-btn").title = `Tema: ${{ light: "açık", dark: "koyu" }[localStorage.getItem(THEME_KEY)] || "sistem"}`;

  // Üst çubuk kaydırınca çizgi
  const onScroll = () => $(".topbar").classList.toggle("scrolled", scrollY > 4);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  addEventListener("resize", moveIndicator);

  // Kartlarda fareyi takip eden ışık
  $("#products").addEventListener("pointermove", (e) => {
    const card = e.target.closest(".product");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  });

  // Kupon koduna dokununca kopyala
  $("#coupons").addEventListener("click", async (e) => {
    const m = e.target.closest("mark[data-code]");
    if (!m) return;
    try { await navigator.clipboard.writeText(m.dataset.code); toast(`${m.dataset.code} kopyalandı`); } catch { /* izin yok */ }
  });

  // Komut paleti
  $$(".mod-key").forEach((k) => (k.textContent = isMac ? "⌘" : "Ctrl"));
  $("#search-btn").onclick = openCmdk;
  $("#cmdk-input").oninput = () => { cmdk.sel = 0; cmdkRender(); };
  $("#cmdk-input").onkeydown = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); cmdk.sel = Math.min(cmdk.sel + 1, cmdk.items.length - 1); cmdkRender(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); cmdk.sel = Math.max(cmdk.sel - 1, 0); cmdkRender(); }
    else if (e.key === "Enter") { e.preventDefault(); runCmdk(cmdk.sel); }
  };
  $("#cmdk-list").onclick = (e) => { const b = e.target.closest(".cmdk-item"); if (b) runCmdk(Number(b.dataset.i)); };
  $("#cmdk").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

  // Klavye kısayolları
  addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openCmdk(); return; }
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector("dialog[open]");
    if (typing || e.metaKey || e.ctrlKey || e.altKey || !state.user) return;
    if (e.key === "/") { e.preventDefault(); show("urunler"); $("#search").focus(); }
    else if (e.key.toLowerCase() === "n") { e.preventDefault(); openAdd(); }
    else if (["1", "2", "3", "4", "5"].includes(e.key)) show(TABS[Number(e.key) - 1]);
  });
}

let share = pendingShare();

async function enterApp(user) {
  state.user = user;
  showApp();
  try {
    await refresh();
    if (!state.profile?.gender) askGender();
    else if (share) { openAdd(share); share = null; }
    backfillLooks();
  } catch (e) {
    toast(errorText(e), 6000);
  }
}

async function start() {
  bind();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && session && (!state.user || state.user.id !== session.user.id)) {
      const fromLogin = !!waitLogin.tick;
      stopLogin();
      enterApp(session.user).then(() => fromLogin && toast("Hoş geldin! 🎉"));
    } else if (event === "SIGNED_OUT") {
      state.user = null; state.config = null;
      showSetup();
    }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (session) { if (!state.user) enterApp(session.user); return; }
  showSetup();
  const pending = JSON.parse(sessionStorage.getItem(LOGIN_KEY) || "null");
  if (pending && Date.now() - pending.at < 10 * 60 * 1000) waitLogin(pending.code);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  // Mağazadan dönünce link kutusuna odaklan
  if ($("#add-dialog").open && state.addMode === "urun" && !$("#add-url").value) setTimeout(() => $("#add-url").focus(), 100);
  if (waitLogin.tick) waitLogin.tick();
  else if (state.user && state.config) refresh(false).catch(() => {});
});

start();
