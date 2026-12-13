// Giriş öncesi ana sayfanın etkileşimleri: menüler, kaydırınca belirme, 3D eğim, paralaks, sayaçlar.
// Harici kütüphane yok; hareket azaltma tercihine uyar.
import { STORE_GROUPS } from "./stores.js?v=16";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

export function initLanding({ onLogin, onInstall, onTheme, botLink }) {
  const root = document.getElementById("setup");
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];

  // Düğmeler
  $$("[data-login]").forEach((b) => b.addEventListener("click", () => { closeMenus(); onLogin(); }));
  $$("[data-install]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); closeMenus(); onInstall(); }));
  $$("[data-theme-toggle]").forEach((b) => b.addEventListener("click", onTheme));
  botLink().then((href) => { if (href) $$(".tg-bot-link").forEach((a) => (a.href = href)); else $$(".tg-bot-link").forEach((a) => a.remove()); });

  // Mağaza şeridi (logo değil, isim): iki kez yazılır ki kesintisiz dönsün
  const names = STORE_GROUPS.flatMap((g) => g.stores).filter(([, u]) => !/hepsiburada\.com/.test(u)).slice(0, 28);
  const track = $("#l-marquee");
  const items = names.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n.replace(/&/g, "&amp;")}</a>`).join("");
  track.innerHTML = items + items.replace(/<a /g, '<a tabindex="-1" aria-hidden="true" ');

  // Açılır menüler
  const drops = $$(".l-drop");
  function closeMenus(except) {
    drops.forEach((d) => { if (d !== except) { d.classList.remove("open"); d.querySelector("button").setAttribute("aria-expanded", "false"); } });
  }
  drops.forEach((d) => {
    const btn = d.querySelector("button");
    const set = (open) => { closeMenus(d); d.classList.toggle("open", open); btn.setAttribute("aria-expanded", String(open)); };
    btn.addEventListener("click", () => set(!d.classList.contains("open")));
    if (finePointer) {
      let t;
      d.addEventListener("pointerenter", () => { clearTimeout(t); set(true); });
      d.addEventListener("pointerleave", () => { t = setTimeout(() => set(false), 160); });
    }
    d.querySelectorAll(".l-menu a").forEach((a) => a.addEventListener("click", () => set(false)));
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".l-drop")) closeMenus(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { closeMenus(); toggleMobile(false); } });

  // Mobil menü
  const burger = $(".l-burger");
  const mobile = $("#l-mobile");
  function toggleMobile(open = mobile.hidden) {
    mobile.hidden = !open;
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Menüyü kapat" : "Menüyü aç");
  }
  burger.addEventListener("click", () => toggleMobile());
  mobile.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => toggleMobile(false)));

  // Kaydırınca beliren öğeler
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  }, { rootMargin: "0px 0px -8% 0px", threshold: .12 });
  $$(".sr").forEach((el) => (reduce ? el.classList.add("in") : io.observe(el)));

  // Hero istatistik sayaçları
  const fmt = (n) => Math.round(n).toLocaleString("tr-TR");
  const counters = $$(".l-stat b[data-count]");
  if (!reduce) {
    counters.forEach((el) => (el.textContent = (el.dataset.prefix || "") + "0"));
    setTimeout(() => counters.forEach((el) => {
      const to = +el.dataset.count, t0 = performance.now(), dur = 1400;
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = (el.dataset.prefix || "") + fmt(to * e);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }), 500);
  }

  // Menü: kaydırınca cam arka plan, aşağı inerken gizlen, yukarı çıkınca görün; bölüm takibi
  const nav = $("#l-nav");
  const glows = $$("[data-parallax]");
  const spyLinks = $$(".l-links a[data-spy]");
  const spyTargets = spyLinks.map((a) => document.getElementById(a.dataset.spy)).filter(Boolean);
  let lastY = scrollY, ticking = false;
  function onScroll() {
    if (root.hidden) return;
    const y = scrollY;
    nav.classList.toggle("scrolled", y > 8);
    nav.classList.toggle("hide", y > 640 && y > lastY + 4 && mobile.hidden && !drops.some((d) => d.classList.contains("open")));
    if (y < lastY - 4) nav.classList.remove("hide");
    lastY = y;
    if (!reduce) for (const g of glows) g.style.transform = `translate3d(0, ${y * +g.dataset.parallax}px, 0)`;
    let current = "top";
    for (const t of spyTargets) if (t.getBoundingClientRect().top < innerHeight * .35) current = t.id;
    spyLinks.forEach((a) => a.classList.toggle("active", a.dataset.spy === current));
    ticking = false;
  }
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  if (reduce || !finePointer) return;

  // Kartlarda 3D eğim + imleci izleyen ışık
  $$("[data-tilt]").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${px * 100}%`);
      card.style.setProperty("--my", `${py * 100}%`);
      card.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 7}deg) rotateY(${(px - 0.5) * 9}deg) translateY(-4px)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });

  // Hero cihazı imleci hafifçe takip eder
  const hero = $(".l-hero");
  const device = $("[data-tilt-hero]");
  hero.addEventListener("pointermove", (e) => {
    const r = hero.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    device.style.transform = `rotateY(${-14 + px * 10}deg) rotateX(${7 - py * 8}deg) rotateZ(1.5deg)`;
  });
  hero.addEventListener("pointerleave", () => { device.style.transform = ""; });
}
