// Kombin asistanı: ürün adından tür/renk/kumaş tanıma, renk uyumu kuralları,
// mağaza arama linkleri ve yapay zeka manken görseli için ayrıntılı tarif.

export const CATEGORIES = {
  ust: "Üst", alt: "Alt", dis: "Dış giyim", elbise: "Elbise / tulum", ayakkabi: "Ayakkabı", aksesuar: "Aksesuar",
};

// Renkler: Türkçe ve İngilizce adlar, yapay zekaya giden İngilizce ad, ekranda gösterilen ton
export const COLORS = [
  { key: "siyah", tr: "Siyah", words: ["siyah", "black", "kömür"], en: "black", hex: "#16161a", neutral: true },
  { key: "beyaz", tr: "Beyaz", words: ["beyaz", "white", "optik beyaz"], en: "white", hex: "#f6f6f2", neutral: true },
  { key: "krem", tr: "Krem", words: ["krem", "ekru", "ecru", "kırık beyaz", "cream", "off white", "=taş", "stone"], en: "cream off-white", hex: "#efe6d2", neutral: true },
  { key: "bej", tr: "Bej", words: ["bej", "beige", "camel", "=kum", "sand", "vizon", "taupe"], en: "beige", hex: "#d6bf98", neutral: true },
  { key: "gri", tr: "Gri", words: ["gri", "grey", "gray", "antrasit", "füme", "melanj", "anthracite"], en: "heather grey", hex: "#8d9097", neutral: true },
  { key: "lacivert", tr: "Lacivert", words: ["lacivert", "navy", "gece mavisi"], en: "navy blue", hex: "#1f2a4d", neutral: true },
  { key: "acikmavi", tr: "Açık mavi", words: ["açık mavi", "buz mavisi", "bebek mavisi", "light blue", "sky blue"], en: "light blue", hex: "#a9c8ea", neutral: true },
  { key: "mavi", tr: "Mavi", words: ["mavi", "blue", "indigo", "denim", "saks"], en: "mid blue", hex: "#3f6fb5", neutral: true },
  { key: "kahve", tr: "Kahverengi", words: ["kahverengi", "kahve", "taba", "brown", "çikolata", "tarçın", "cognac", "konyak"], en: "brown", hex: "#6b4429", neutral: true },
  { key: "haki", tr: "Haki", words: ["haki", "khaki", "zeytin", "olive", "asker yeşili"], en: "olive khaki", hex: "#6f6b45", neutral: true },
  { key: "yesil", tr: "Yeşil", words: ["yeşil", "green", "zümrüt", "mint", "nane", "çağla"], en: "green", hex: "#2f7d4f", neutral: false },
  { key: "bordo", tr: "Bordo", words: ["bordo", "burgundy", "şarap", "vişne"], en: "burgundy", hex: "#6d1f2e", neutral: false },
  { key: "kirmizi", tr: "Kırmızı", words: ["kırmızı", "red", "nar çiçeği"], en: "red", hex: "#c62a32", neutral: false },
  { key: "pembe", tr: "Pembe", words: ["pembe", "pink", "pudra", "fuşya", "gül kurusu", "rose"], en: "pink", hex: "#e59bb4", neutral: false },
  { key: "sari", tr: "Sarı", words: ["sarı", "yellow", "hardal", "mustard", "limon"], en: "yellow", hex: "#e3b93a", neutral: false },
  { key: "turuncu", tr: "Turuncu", words: ["turuncu", "orange", "kiremit", "somon", "terracotta"], en: "orange", hex: "#d9682b", neutral: false },
  { key: "mor", tr: "Mor", words: ["=mor", "purple", "lila", "lavanta", "lilac", "eflatun"], en: "purple", hex: "#7a4da3", neutral: false },
];
export const colorOf = (key) => COLORS.find((c) => c.key === key) || null;

// Parça türleri: özelden genele sırayla; ilk eşleşen kazanır
const GARMENTS = [
  ["eşofman altı", "alt", "jogger sweatpants"], ["kargo pantolon", "alt", "cargo pants"], ["jogger", "alt", "jogger pants"],
  ["tayt", "alt", "leggings"], ["jean", "alt", "jeans"], ["=kot", "alt", "denim jeans"], ["chino", "alt", "chino trousers"],
  ["pantolon", "alt", "trousers"], ["trousers", "alt", "trousers"], ["şort", "alt", "shorts"], ["bermuda", "alt", "bermuda shorts"],
  ["etek", "alt", "skirt"], ["skirt", "alt", "skirt"],
  ["elbise", "elbise", "dress"], ["dress", "elbise", "dress"], ["tulum", "elbise", "jumpsuit"], ["salopet", "elbise", "dungarees"],
  ["şişme mont", "dis", "puffer jacket"], ["trençkot", "dis", "trench coat"], ["trenchcoat", "dis", "trench coat"],
  ["kaban", "dis", "wool coat"], ["palto", "dis", "overcoat"], ["parka", "dis", "parka"], ["blazer", "dis", "blazer jacket"],
  ["deri ceket", "dis", "leather jacket"], ["ceket", "dis", "jacket"], ["=mont", "dis", "jacket"], ["jacket", "dis", "jacket"],
  ["coat", "dis", "coat"], ["yelek", "dis", "vest"], ["hırka", "dis", "cardigan"], ["cardigan", "dis", "cardigan"],
  ["sneaker", "ayakkabi", "sneakers"], ["spor ayakkabı", "ayakkabi", "sneakers"], ["loafer", "ayakkabi", "loafers"],
  ["çizme", "ayakkabi", "knee-high boots"], ["=bot", "ayakkabi", "ankle boots"], ["boots", "ayakkabi", "boots"],
  ["topuklu", "ayakkabi", "heeled pumps"], ["stiletto", "ayakkabi", "stiletto heels"], ["babet", "ayakkabi", "ballet flats"],
  ["sandalet", "ayakkabi", "sandals"], ["terlik", "ayakkabi", "slides"], ["oxford", "ayakkabi", "oxford shoes"],
  ["ayakkabı", "ayakkabi", "shoes"], ["shoes", "ayakkabi", "shoes"],
  ["sweatshirt", "ust", "sweatshirt"], ["hoodie", "ust", "hoodie"], ["kapüşonlu", "ust", "hoodie"], ["tişört", "ust", "t-shirt"],
  ["t-shirt", "ust", "t-shirt"], ["tshirt", "ust", "t-shirt"], ["polo", "ust", "polo shirt"], ["gömlek", "ust", "shirt"],
  ["shirt", "ust", "shirt"], ["bluz", "ust", "blouse"], ["blouse", "ust", "blouse"], ["kazak", "ust", "sweater"],
  ["sweater", "ust", "sweater"], ["triko", "ust", "knit sweater"], ["süveter", "ust", "sweater vest"], ["atlet", "ust", "tank top"],
  ["büstiyer", "ust", "bustier top"], ["crop", "ust", "crop top"], ["=body", "ust", "bodysuit"], ["=top", "ust", "top"],
  ["çanta", "aksesuar", "bag"], ["kemer", "aksesuar", "belt"], ["şapka", "aksesuar", "cap"], ["bere", "aksesuar", "beanie"],
  ["atkı", "aksesuar", "scarf"], ["gözlük", "aksesuar", "sunglasses"], ["=saat", "aksesuar", "watch"],
];

const FABRICS = [
  ["keten", "linen"], ["linen", "linen"], ["kaşmir", "cashmere"], ["yün", "wool"], ["wool", "wool"], ["denim", "denim"],
  ["=kot", "denim"], ["jean", "denim"], ["süet", "suede"], ["deri", "leather"], ["leather", "leather"], ["saten", "satin"],
  ["ipek", "silk"], ["şifon", "chiffon"], ["kadife", "velvet"], ["fitilli kadife", "corduroy"], ["polar", "fleece"],
  ["triko", "knit"], ["örgü", "chunky knit"], ["viskon", "viscose"], ["tüvit", "tweed"], ["gabardin", "gabardine"],
  ["pamuk", "cotton"], ["cotton", "cotton"], ["poplin", "cotton poplin"], ["oxford", "oxford cotton"], ["dantel", "lace"],
  ["=file", "mesh"], ["kaşe", "wool felt"], ["pike", "pique cotton"],
];
const FITS = [
  ["oversize", "oversized"], ["bol kesim", "loose fit"], ["relaxed", "relaxed fit"], ["regular", "regular fit"],
  ["slim", "slim fit"], ["skinny", "skinny"], ["dar kesim", "slim fit"], ["wide leg", "wide-leg"], ["bol paça", "wide-leg"],
  ["geniş paça", "wide-leg"], ["ispanyol", "flared"], ["flare", "flared"], ["mom", "mom fit high-waisted"],
  ["straight", "straight leg"], ["düz paça", "straight leg"], ["boyfriend", "boyfriend fit"], ["baggy", "baggy"],
  ["yüksek bel", "high-waisted"], ["crop", "cropped"], ["maxi", "maxi length"], ["midi", "midi length"], ["=mini", "mini length"],
  ["kruvaze", "double-breasted"], ["pileli", "pleated"], ["pilili", "pleated"],
];
const PATTERNS = [
  ["çizgili", "striped"], ["striped", "striped"], ["ekose", "tartan plaid"], ["kareli", "checked"], ["pötikare", "gingham"],
  ["puantiye", "polka dot"], ["puantiyeli", "polka dot"], ["çiçekli", "floral print"], ["floral", "floral print"],
  ["leopar", "leopard print"], ["kamuflaj", "camouflage"], ["baskılı", "graphic print"], ["desenli", "patterned"],
  ["kazayağı", "houndstooth"], ["batik", "tie-dye"], ["nakışlı", "embroidered"], ["işlemeli", "embroidered"], ["yırtık", "ripped"],
];
const NECKS = [
  ["bisiklet yaka", "crew neck"], ["v yaka", "v-neck"], ["polo yaka", "polo collar"], ["gömlek yaka", "classic shirt collar"],
  ["balıkçı", "turtleneck"], ["boğazlı", "mock neck"], ["yarım balıkçı", "mock neck"], ["hakim yaka", "mandarin collar"],
  ["kapüşon", "hood"], ["yarım fermuar", "half-zip"], ["fermuarlı", "zip-up"], ["düğmeli", "button-up"], ["kare yaka", "square neckline"], ["klasik yaka", "classic collar"], ["italyan yaka", "spread collar"], ["ceket yaka", "notch lapel"],
  ["kayık yaka", "boat neck"], ["halter", "halter neck"], ["askılı", "spaghetti strap"], ["straplez", "strapless"],
];
const SLEEVES = [["kısa kollu", "short sleeves"], ["uzun kollu", "long sleeves"], ["kolsuz", "sleeveless"], ["balon kol", "puff sleeves"], ["kolları katlamalı", "rolled sleeves"]];

const norm = (s) => " " + String(s || "").toLocaleLowerCase("tr").replace(/[^a-z0-9çğıöşüâî-]+/g, " ").replace(/\s+/g, " ") + " ";
const has = (text, w) => (w[0] === "=" ? text.includes(` ${w.slice(1)} `) : text.includes(" " + w));
const firstHit = (text, list) => list.find(([w]) => has(text, w)) || null;
const allHits = (text, list, max = 2) => {
  const out = [];
  for (const [w, en] of list) if (has(text, w) && !out.includes(en)) out.push(en);
  return out.slice(0, max);
};

// Ürün adı (+ sayfa açıklaması) -> tür, renk ve tarif ayrıntıları
// Marka adlarını renk/tür sanmamak için çıkar (Mavi, U.S. Polo Assn., Koton...)
const BRANDS = / (mavi jeans|mavi|u s polo assn|us polo assn|polo assn|koton|lc waikiki|lcw|defacto|zara|bershka|pull bear|stradivarius|massimo dutti|tommy hilfiger|tommy jeans|lacoste|beymen|boyner|trendyol) /;
export function analyze(title, desc = "") {
  const strip = (s) => norm(s).replace(new RegExp("^" + BRANDS.source), " ").replace(/ (u s polo assn|us polo assn|polo assn) /g, " ");
  const t = strip(title);
  const all = strip(`${title} ${desc}`);
  const g = firstHit(t, GARMENTS) || firstHit(all, GARMENTS);
  let color = null;
  // Önce "açık mavi" gibi iki kelimelik adlar
  const words = COLORS.flatMap((c) => c.words.map((w) => [w, c])).sort((a, b) => b[0].replace("=", "").length - a[0].replace("=", "").length);
  for (const [w, c] of words) if (has(t, w)) { color = c; break; }
  if (!color) for (const [w, c] of words) if (has(all, w)) { color = c; break; }
  if (!color && g && /jeans|denim/.test(g[2])) color = colorOf("mavi");
  return {
    category: g?.[1] || null,
    garment: g?.[2] || null,
    color: color?.key || null,
    fabric: allHits(all, FABRICS, 2),
    fit: allHits(all, FITS, 2),
    pattern: allHits(all, PATTERNS, 1),
    neck: allHits(all, NECKS, 1),
    sleeve: allHits(all, SLEEVES, 1),
  };
}

// İki rengin yan yana uyumu
function goes(a, b) {
  if (!a || !b) return true;
  const A = colorOf(a), B = colorOf(b);
  if (!A || !B) return true;
  if (!A.neutral && !B.neutral) return false; // iki canlı renk birlikte fazla
  const bad = [["siyah", "lacivert"], ["siyah", "kahve"], ["lacivert", "mavi"], ["gri", "bej"], ["haki", "yesil"]];
  if (bad.some(([x, y]) => (a === x && b === y) || (a === y && b === x))) return false;
  if (a === b && !["siyah", "beyaz", "krem", "mavi"].includes(a)) return false;
  return true;
}

// Stil şablonları: her parça için Türkçe ad, İngilizce tarif ve renk tercihleri (sırayla denenir)
const P = (tr, en, colors) => ({ tr, en, colors });
const STYLES = {
  erkek: [
    { key: "gunluk", title: "Günlük", note: "Rahat, her gün giyilir", slots: {
      ust: [P("pamuklu basic tişört", "plain cotton crew neck t-shirt", ["beyaz", "krem", "gri", "lacivert", "siyah"])],
      alt: [P("straight jean", "straight leg denim jeans", ["mavi", "acikmavi", "siyah"]), P("chino pantolon", "cotton chino trousers", ["bej", "haki", "lacivert"])],
      dis: [P("denim ceket", "classic denim jacket", ["mavi", "siyah"]), P("bomber ceket", "bomber jacket", ["haki", "lacivert", "siyah"])],
      ayakkabi: [P("deri sneaker", "minimal leather sneakers", ["beyaz", "krem", "siyah"])],
    } },
    { key: "sik", title: "Şık", note: "Akşam yemeği, ofis, davet", slots: {
      ust: [P("oxford gömlek", "slim fit oxford cotton shirt with classic collar", ["beyaz", "acikmavi", "krem", "lacivert"]), P("ince triko kazak", "fine merino knit crew neck sweater", ["lacivert", "krem", "gri", "siyah"])],
      alt: [P("kumaş pantolon", "tailored wool trousers with pressed crease", ["gri", "lacivert", "bej", "siyah"])],
      dis: [P("blazer ceket", "tailored single-breasted blazer", ["lacivert", "bej", "gri", "kahve"])],
      ayakkabi: [P("deri loafer", "polished leather loafers", ["kahve", "siyah"])],
    } },
    { key: "sokak", title: "Sokak", note: "Rahat, spor ve iddialı", slots: {
      ust: [P("oversize sweatshirt", "oversized cotton sweatshirt", ["gri", "siyah", "krem", "haki", "lacivert"]), P("oversize tişört", "oversized heavyweight t-shirt", ["siyah", "beyaz", "krem"])],
      alt: [P("kargo pantolon", "relaxed fit cargo pants", ["haki", "siyah", "bej"]), P("jogger eşofman altı", "cotton jogger sweatpants", ["gri", "siyah"])],
      dis: [P("şişme mont", "short puffer jacket", ["siyah", "haki", "krem"])],
      ayakkabi: [P("spor sneaker", "chunky running sneakers", ["beyaz", "gri", "siyah"])],
    } },
  ],
  kadin: [
    { key: "gunluk", title: "Günlük", note: "Rahat, her gün giyilir", slots: {
      ust: [P("pamuklu basic tişört", "fitted cotton crew neck t-shirt", ["beyaz", "krem", "siyah", "gri"]), P("triko kazak", "soft knit sweater", ["krem", "bej", "gri"])],
      alt: [P("yüksek bel mom jean", "high-waisted mom fit denim jeans", ["mavi", "acikmavi", "siyah"]), P("bol paça pantolon", "wide-leg trousers", ["bej", "siyah", "krem"])],
      elbise: [P("midi elbise", "flowy midi dress", ["siyah", "krem", "lacivert"])],
      dis: [P("trençkot", "classic belted trench coat", ["bej", "krem"]), P("denim ceket", "cropped denim jacket", ["mavi"])],
      ayakkabi: [P("beyaz sneaker", "minimal white leather sneakers", ["beyaz", "krem"]), P("babet", "leather ballet flats", ["siyah", "bej"])],
    } },
    { key: "sik", title: "Şık", note: "Akşam yemeği, ofis, davet", slots: {
      ust: [P("saten bluz", "silky satin blouse", ["krem", "siyah", "beyaz", "bordo"]), P("ince triko", "fine knit top", ["siyah", "krem", "lacivert"])],
      alt: [P("kumaş pantolon", "high-waisted tailored wide-leg trousers", ["siyah", "krem", "bej", "gri"]), P("midi etek", "satin midi slip skirt", ["siyah", "bej", "krem"])],
      elbise: [P("saten midi elbise", "elegant satin midi dress", ["siyah", "bordo", "lacivert"])],
      dis: [P("blazer ceket", "oversized tailored blazer", ["siyah", "bej", "krem", "lacivert"])],
      ayakkabi: [P("topuklu ayakkabı", "pointed toe heeled pumps", ["siyah", "bej"]), P("deri loafer", "leather loafers", ["siyah", "kahve"])],
    } },
    { key: "sokak", title: "Sokak", note: "Rahat, spor ve iddialı", slots: {
      ust: [P("crop sweatshirt", "cropped oversized sweatshirt", ["gri", "krem", "siyah", "pembe"]), P("oversize tişört", "oversized graphic t-shirt", ["siyah", "beyaz"])],
      alt: [P("kargo pantolon", "baggy cargo pants", ["haki", "siyah", "bej"]), P("tayt", "high-waisted leggings", ["siyah"])],
      elbise: [P("sweat elbise", "oversized sweatshirt dress", ["gri", "siyah"])],
      dis: [P("bomber ceket", "oversized bomber jacket", ["siyah", "haki"]), P("deri ceket", "biker leather jacket", ["siyah"])],
      ayakkabi: [P("kalın taban sneaker", "chunky platform sneakers", ["beyaz", "siyah"])],
    } },
  ],
};

// Ana parçanın türüne göre kombinde olacak diğer parçalar
const NEEDS = {
  ust: ["alt", "ayakkabi", "dis"], alt: ["ust", "ayakkabi", "dis"], elbise: ["ayakkabi", "dis"],
  dis: ["ust", "alt", "ayakkabi"], ayakkabi: ["ust", "alt", "dis"], aksesuar: ["ust", "alt", "ayakkabi"],
};

// Mağaza arama linkleri. Arama adresi bilinmeyen mağazalarda Google'da o sitede arama açılır.
export const SEARCH = {
  "Trendyol": (q) => `https://www.trendyol.com/sr?q=${encodeURIComponent(q)}`,
  "Zara": (q) => `https://www.zara.com/tr/tr/search?searchTerm=${encodeURIComponent(q)}`,
  "H&M": (q) => `https://www2.hm.com/tr_tr/search-results.html?q=${encodeURIComponent(q)}`,
  "Nike": (q) => `https://www.nike.com/tr/w?q=${encodeURIComponent(q)}`,
};
const SITE = {
  "Mavi": "mavi.com", "LC Waikiki": "lcw.com", "Koton": "koton.com", "DeFacto": "defacto.com.tr", "Pull&Bear": "pullandbear.com",
  "Bershka": "bershka.com", "Stradivarius": "stradivarius.com", "Massimo Dutti": "massimodutti.com", "Kiğılı": "kigili.com",
  "Altınyıldız Classics": "altinyildizclassics.com", "Damat Tween": "damattween.com", "Beymen": "beymen.com", "Boyner": "boyner.com.tr",
  "FLO": "flo.com.tr", "adidas": "adidas.com.tr", "Puma": "puma.com", "Converse": "converse.com.tr", "Derimod": "derimod.com.tr",
  "Tommy Hilfiger": "tommy.com", "Lacoste": "lacoste.com.tr", "U.S. Polo Assn.": "uspoloassn.com", "AVVA": "avva.com.tr",
  "Skechers": "skechers.com.tr", "Vans": "vans.com.tr", "SuperStep": "superstep.com.tr", "New Balance": "newbalance.com.tr",
};
export function searchUrl(store, q) {
  if (SEARCH[store]) return SEARCH[store](q);
  const site = SITE[store];
  return `https://www.google.com/search?q=${encodeURIComponent(`site:${site} ${q}`)}`;
}
const STORE_PICKS = {
  gunluk: { ust: ["Mavi", "LC Waikiki", "H&M", "Koton"], alt: ["Mavi", "Pull&Bear", "LC Waikiki", "DeFacto"], dis: ["Zara", "Mavi", "Koton"], elbise: ["Zara", "Koton", "Stradivarius"], ayakkabi: ["FLO", "Converse", "Derimod"] },
  sik: { ust: ["Massimo Dutti", "Zara", "Altınyıldız Classics"], alt: ["Massimo Dutti", "Kiğılı", "Zara"], dis: ["Massimo Dutti", "Damat Tween", "Beymen"], elbise: ["Zara", "Massimo Dutti", "Beymen"], ayakkabi: ["Derimod", "Massimo Dutti", "Zara"] },
  sokak: { ust: ["Bershka", "Pull&Bear", "H&M", "adidas"], alt: ["Bershka", "Pull&Bear", "Nike"], dis: ["Pull&Bear", "Puma", "Bershka"], elbise: ["Bershka", "Stradivarius"], ayakkabi: ["Nike", "adidas", "New Balance", "Vans"] },
};

function pickColor(prefs, chosen) {
  for (const c of prefs) if (chosen.every((x) => goes(c, x))) return c;
  return prefs[0];
}

/*
 * base: { name, category, color, info(analyze), price, url, image, source }
 * wardrobe: aynı biçimde diğer parçalar
 * Dönen: [{ key, title, note, items: [{ role, name, category, color, price, url, image, source, links, en }] }]
 */
const STYLE_WORDS = {
  gunluk: /jean|denim|tişört|t-shirt|basic|sneaker|chino|sweatshirt|gömlek|triko|kazak|mom|straight/i,
  sik: /gömlek|kumaş|klasik|blazer|ceket|loafer|oxford|triko|deri|saten|kruvaze|takım|topuklu|midi|keten|yün|kaşmir/i,
  sokak: /oversize|sweatshirt|kargo|jogger|eşofman|sneaker|hoodie|kapüşon|spor|baggy|bomber|grafik|baskılı|crop/i,
};

// Katalogdan bir parça seç: renk uyumu şart; planlanan renk, stile uyan ad ve çeşitlilik öne çıkar
function pickCatalog(list, need, color, chosen, style, usedUrls, n) {
  const ok = (list || []).filter((p) => p.category === need && !usedUrls.has(p.url) && chosen.every((c) => goes(p.color, c)));
  if (!ok.length) return null;
  const score = (p) => (p.color === color ? 3 : p.color ? 1 : 0) + (STYLE_WORDS[style].test(p.title) ? 2 : 0);
  const best = Math.max(...ok.map(score));
  const top = ok.filter((p) => score(p) >= best - 1);
  return top[n % top.length];
}

export function buildOutfits(base, wardrobe, gender, shuffle = 0, catalog = null) {
  const styles = STYLES[gender === "kadin" ? "kadin" : "erkek"];
  const cat = base.category || "ust";
  const usedUrls = new Set([base.url].filter(Boolean));
  return styles.map((style, si) => {
    const items = [{ ...base, role: "base" }];
    const chosen = [base.color].filter(Boolean);
    let needs = NEEDS[cat] || NEEDS.ust;
    // Kadın kombinlerinde ayakkabı ya da dış giyim ana parçaysa bazen elbiseli öneri
    if (gender === "kadin" && ["ayakkabi", "dis"].includes(cat) && (si + shuffle) % 3 === 1 && style.slots.elbise) needs = ["elbise", ...needs.filter((n) => !["ust", "alt"].includes(n))];
    const used = new Set();
    for (const need of needs) {
      // Gardıropta uyan parça varsa önce onu kullan (her kombinde farklısını dene)
      const own = wardrobe.filter((w) => w.category === need && w.key !== base.key && !used.has(w.key) && chosen.every((c) => goes(w.color, c)));
      if (own.length && (si + shuffle) % 2 === 0) {
        const w = own[(si + shuffle) % own.length];
        used.add(w.key);
        items.push({ ...w, role: "own" });
        if (w.color) chosen.push(w.color);
        continue;
      }
      const options = style.slots[need];
      if (!options) continue;
      const opt = options[(shuffle + si) % options.length];
      const color = pickColor(rotate(opt.colors, shuffle), chosen);
      chosen.push(color);
      const c = colorOf(color);
      const real = pickCatalog(catalog, need, color, chosen.slice(0, -1), style.key, usedUrls, shuffle * 3 + si);
      if (real) {
        usedUrls.add(real.url);
        chosen[chosen.length - 1] = real.color || color;
        items.push({ role: "catalog", key: real.url, name: real.title, category: need, color: real.color, price: Number(real.price),
          url: real.url, image: real.image, store: real.store, info: analyze(real.title) });
        continue;
      }
      const name = `${c.tr} ${opt.tr}`;
      const stores = rotate(STORE_PICKS[style.key][need] || ["Trendyol"], shuffle).slice(0, 2).concat("Trendyol");
      items.push({
        role: "suggest", name, category: need, color,
        en: `${c.en} ${opt.en}`,
        links: [...new Set(stores)].map((s) => ({ store: s, url: searchUrl(s, `${gender === "kadin" ? "kadın" : "erkek"} ${name}`) })),
      });
    }
    return { key: style.key, title: style.title, note: style.note, items };
  });
}
const rotate = (arr, n) => arr.map((_, i) => arr[(i + n) % arr.length]);

// Bir gardırop parçasının yapay zeka için İngilizce tarifi
export function describe(item) {
  if (item.en) return item.en;
  const i = item.info || analyze(item.name);
  const c = colorOf(item.color || i.color);
  const garment = i.garment || { ust: "top", alt: "trousers", dis: "jacket", elbise: "dress", ayakkabi: "shoes", aksesuar: "accessory" }[item.category] || "garment";
  const extras = [...i.neck, ...i.sleeve];
  return [c?.en, ...i.pattern, ...i.fit, ...i.fabric, garment, extras.length ? `with ${extras.join(" and ")}` : ""]
    .filter(Boolean).join(" ").replace(/\s+/g, " ");
}

export function outfitPrompt(outfit, gender) {
  const who = gender === "kadin" ? "female" : "male";
  const order = { dis: 0, ust: 1, elbise: 1, alt: 2, ayakkabi: 3, aksesuar: 4 };
  const parts = outfit.items.slice().sort((a, b) => (order[a.category] ?? 5) - (order[b.category] ?? 5)).map(describe);
  return `Full body fashion catalog photo of a faceless matte white ${who} display mannequin standing straight, front view, head to toe visible, wearing exactly: ${parts.join("; ")}. `
    + `Clean light grey seamless studio background, soft even lighting, realistic fabric texture and true colors, high detail, no text, no logo, no people.`;
}

export function imageUrl(prompt, seed) {
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=640&height=960&seed=${seed}&nologo=true&model=flux`;
}
