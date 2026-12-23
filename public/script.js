import LocomotiveScroll from "locomotive-scroll";
import { initScene } from "./scene.js";

/* ---------- libraries ----------
   gsap, ScrollTrigger, Motion and Leaflet (L) are loaded as classic scripts in index.html.
   Locomotive Scroll (which wraps Lenis) and Three.js are ES modules mapped in the import map. */
const { gsap, ScrollTrigger, Motion, L } = window;
const { animate, stagger, hover } = Motion;
gsap.registerPlugin(ScrollTrigger);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(pointer: fine)").matches;
if (reduced) document.documentElement.classList.add("reduced");

const API_URL = "/api/places/nearby";
const state = { all: [], filter: "all", sort: "popular", query: "", user: null, activeId: null };

const container = $("#cafe-container");
const searchInput = $("#search-input");
const cafeCount = $("#cafe-count");
const sortSelect = $("#sort-select");
const nearBtn = $("#near-btn");

/* ============================================================
   1. SCROLL ENGINE: Locomotive Scroll v5 (Lenis inside) driven by gsap.ticker
   ============================================================ */
let loco = null;
let velocity = 0;

function onScroll(scroll, vel, progress) {
  velocity = vel;
  $("#scroll-progress").style.transform = `scaleX(${Math.min(1, Math.max(0, progress))})`;
  $("#navbar").classList.toggle("solid", scroll > 80);
}

$$("[data-scroll-to]").forEach(a => { a.dataset.scrollToOffset = "-70"; });

if (!reduced) {
  loco = new LocomotiveScroll({
    lenisOptions: { lerp: 0.1 },
    scrollCallback: (lenis) => { ScrollTrigger.update(); onScroll(lenis.scroll, lenis.velocity, lenis.progress); },
    autoStart: false, // we start it ourselves after the preloader
    initCustomTicker: (render) => gsap.ticker.add(render),
    destroyCustomTicker: (render) => gsap.ticker.remove(render)
  });
  loco.lenisInstance.stop(); // page stays locked until the preloader finishes
  gsap.ticker.lagSmoothing(0);
} else {
  addEventListener("scroll", () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    onScroll(scrollY, 0, max > 0 ? scrollY / max : 0);
  }, { passive: true });
}

function scrollToEl(el, offset = -120) {
  if (loco) loco.scrollTo(el, { offset });
  else el.scrollIntoView({ block: "center" });
}

/* ============================================================
   2. PRELOADER AND HERO INTRO (GSAP)
   ============================================================ */
function runPreloader() {
  return new Promise(resolve => {
    const pre = $("#preloader");
    if (reduced) { pre.remove(); return resolve(); }
    const o = { v: 0 };
    gsap.to(o, {
      v: 100, duration: 1.3, ease: "power2.inOut",
      onUpdate() { $("#pre-num").textContent = Math.round(o.v); $("#pre-fill").style.transform = `scaleX(${o.v / 100})`; },
      onComplete() {
        gsap.to(pre, { yPercent: -100, duration: 0.9, ease: "power4.inOut", onComplete() { pre.remove(); resolve(); } });
      }
    });
  });
}

function heroIntro() {
  if (reduced) return;
  gsap.from(".hero h1 .ln > span", { yPercent: 115, duration: 1.2, stagger: 0.12, ease: "power4.out" });
  gsap.from(".hero-eyebrow, .hero-text, .hero-actions, .hero-stats > div, .scroll-cue", {
    opacity: 0, y: 24, duration: 0.9, stagger: 0.08, delay: 0.5, ease: "power3.out"
  });
}

/* ============================================================
   3. THREE.JS HERO SCENE (beans + steam), paused when off-screen
   ============================================================ */
const scene = initScene($("#scene"), { reduced });
if (scene && !reduced) {
  gsap.ticker.add(scene.render);
  ScrollTrigger.create({
    trigger: "#hero", start: "top bottom", end: "bottom top",
    onToggle: self => self.isActive ? gsap.ticker.add(scene.render) : gsap.ticker.remove(scene.render),
    onUpdate: self => scene.setProgress(self.progress)
  });
  if (fine) {
    $("#hero").addEventListener("pointermove", e => {
      scene.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    });
  }
}

/* ============================================================
   4. SCROLL ANIMATIONS (GSAP ScrollTrigger)
   ============================================================ */
if (!reduced) {
  gsap.to(".hero-inner", {
    y: -80, opacity: 0, ease: "none",
    scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom 35%", scrub: true }
  });
  gsap.from(".section-heading, .toolbar", {
    y: 50, opacity: 0, duration: 0.9, stagger: 0.1, ease: "power3.out",
    scrollTrigger: { trigger: ".explore", start: "top 80%" }
  });

  // about headline: words light up one by one
  const h = $("#about-words");
  h.innerHTML = h.textContent.split(" ").map(w => `<span class="w">${w}</span>`).join(" ");
  gsap.fromTo("#about-words .w", { opacity: 0.12, y: 24 }, {
    opacity: 1, y: 0, stagger: 0.2, ease: "none",
    scrollTrigger: { trigger: ".about", start: "top 70%", end: "center 55%", scrub: true }
  });
}

// marquee that speeds up and skews with scroll velocity
const words = ["Espresso", "Flat white", "Cortado", "Pour over", "Cold brew", "Filter kaapi", "Cappuccino", "Mocha"];
const mq = $("#marquee-track");
mq.innerHTML = Array(3).fill(words.map(w => `<span>${w}</span><i>✦</i>`).join("")).join("");
if (!reduced) {
  let mx = 0, one = 0;
  const measure = () => { one = mq.scrollWidth / 3; };
  measure();
  addEventListener("resize", measure);
  document.fonts?.ready.then(measure);
  gsap.ticker.add(() => {
    mx -= 1 + Math.abs(velocity) * 0.4;
    if (one && mx <= -one) mx += one;
    gsap.set(mq, { x: mx, skewX: gsap.utils.clamp(-10, 10, -velocity * 0.5) });
    velocity *= 0.9;
  });
}

/* ============================================================
   5. MOTION: magnetic buttons + spring hovers (vanilla Motion)
   ============================================================ */
const spring = { type: "spring", stiffness: 260, damping: 18 };
if (fine && !reduced) {
  $$(".magnetic").forEach(el => {
    el.addEventListener("pointermove", e => {
      const b = el.getBoundingClientRect();
      animate(el, { x: (e.clientX - b.left - b.width / 2) * 0.3, y: (e.clientY - b.top - b.height / 2) * 0.3 }, spring);
    });
    el.addEventListener("pointerleave", () => animate(el, { x: 0, y: 0 }, spring));
  });
}

/* ============================================================
   6. HELPERS
   ============================================================ */
const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = n => Number(n).toLocaleString("en-IN");
const typeLabel = t => String(t).replaceAll("_", " ");

function km(a, b) {
  const r = Math.PI / 180, R = 6371;
  const dLat = (b.latitude - a.lat) * r, dLng = (b.longitude - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.latitude * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function counter(el, to, { decimals = 0 } = {}) {
  const text = v => (decimals ? v.toFixed(decimals) : fmt(Math.round(v)));
  if (reduced) { el.textContent = text(to); return; }
  animate(0, to, { duration: 1.4, ease: "easeOut", onUpdate: v => { el.textContent = text(v); } });
}

/* ============================================================
   7. DATA
   ============================================================ */
function showSkeletons() {
  container.innerHTML = Array(4).fill('<div class="skeleton"></div>').join("");
  cafeCount.textContent = "Loading cafés...";
}

async function loadCafes(coords) {
  showSkeletons();
  try {
    const qs = coords ? `?lat=${coords.lat}&lng=${coords.lng}&radius=8000` : "";
    const response = await fetch(API_URL + qs);
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "API request failed");

    state.all = (data.cafes || []).map((c, i) => ({ ...c, _i: i, distance: coords ? km(coords, c.location) : null }));
    $("#demo-note").hidden = !data.demo;
    sortSelect.querySelector('[value="nearest"]').disabled = !coords;

    updateStats();
    render({ fit: true });
    buildFavourites();
  } catch (error) {
    console.error(error);
    container.innerHTML = `<p class="loading">Unable to load cafés (${esc(error.message)}). Please refresh the page.</p>`;
    cafeCount.textContent = "Connection error";
  }
}

function updateStats() {
  const rated = state.all.filter(c => c.rating != null);
  const avg = rated.length ? rated.reduce((s, c) => s + c.rating, 0) / rated.length : 0;
  counter($("#stat-count"), state.all.length);
  counter($("#stat-rating"), avg, { decimals: 1 });
  counter($("#stat-reviews"), state.all.reduce((s, c) => s + c.reviews, 0));
}

function getView() {
  const q = state.query.trim().toLowerCase();
  const list = state.all.filter(c =>
    (c.name.toLowerCase().includes(q) || c.address.toLowerCase().includes(q)) &&
    (state.filter === "all" || c.type === state.filter)
  );
  const by = {
    popular: (a, b) => a._i - b._i,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviews - a.reviews,
    reviews: (a, b) => b.reviews - a.reviews,
    nearest: (a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9)
  };
  return list.sort(by[state.sort] || by.popular);
}

/* ============================================================
   8. RENDER LIST
   ============================================================ */
let shown = 0;
function animateCount(n) {
  const write = v => { cafeCount.textContent = `${Math.round(v)} café${Math.round(v) === 1 ? "" : "s"} found`; };
  if (reduced) { write(n); return; }
  animate(shown, n, { duration: 0.6, onUpdate: write });
  shown = n;
}

function cardHTML(c) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.name + " " + c.address)}`;
  const pct = c.rating ? Math.round((c.rating / 5) * 100) : 0;
  const open = c.status === "OPERATIONAL";
  return `
    <article class="cafe-card" data-id="${esc(c.id)}">
      <div class="card-top">
        <span class="chip">${esc(typeLabel(c.type))}</span>
        ${c.distance != null ? `<span class="dist">${c.distance.toFixed(1)} km away</span>` : ""}
      </div>
      <h3>${esc(c.name)}</h3>
      <p class="addr">📍 ${esc(c.address)}</p>
      <div class="rate-row">
        <span>⭐ ${c.rating ?? "Not rated"}</span>
        <span class="bar"><i data-w="${pct}"></i></span>
        <span>${fmt(c.reviews)} reviews</span>
      </div>
      <p class="status ${open ? "" : "off"}">${open ? "● Operational" : "Status unavailable"}</p>
      <div class="card-actions">
        <button type="button" data-show>Show on map</button>
        <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer">Directions ↗</a>
      </div>
    </article>`;
}

function render({ fit = false } = {}) {
  const list = getView();
  animateCount(list.length);
  updateMap(list, fit);

  if (!list.length) {
    container.innerHTML = '<p class="loading">No cafés found. Try another search.</p>';
    return;
  }

  container.innerHTML = list.map(cardHTML).join("");
  const cards = $$(".cafe-card", container);

  cards.forEach(card => {
    const id = card.dataset.id;
    card.addEventListener("pointerenter", () => setActive(id, { pan: true }));
    $("[data-show]", card).addEventListener("click", () => showOnMap(id));
  });
  if (state.activeId) setActive(state.activeId);

  if (reduced) { $$(".bar i", container).forEach(i => { i.style.width = i.dataset.w + "%"; }); return; }

  animate(cards, { opacity: [0, 1], y: [28, 0] }, { delay: stagger(0.045), duration: 0.55, ease: "easeOut" });
  $$(".bar i", container).forEach((i, n) => animate(i, { width: i.dataset.w + "%" }, { delay: 0.25 + n * 0.04, duration: 0.8, ease: "easeOut" }));
  if (fine) {
    hover(cards, el => {
      animate(el, { y: -6 }, spring);
      return () => animate(el, { y: 0 }, spring);
    });
  }
}

/* ============================================================
   9. FILTERS, SEARCH, SORT, NEAR ME
   ============================================================ */
const filtersEl = $(".filters");
const pill = $("#pill");
filtersEl.classList.add("has-pill");

function movePill(btn, instant = false) {
  animate(pill, { x: btn.offsetLeft, y: btn.offsetTop, width: btn.offsetWidth, height: btn.offsetHeight }, instant || reduced ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 32 });
}
movePill($(".filter.active"), true);
addEventListener("resize", () => movePill($(".filter.active"), true));
document.fonts?.ready.then(() => movePill($(".filter.active"), true));

$$(".filter").forEach(button => {
  button.addEventListener("click", () => {
    $$(".filter").forEach(item => item.classList.remove("active"));
    button.classList.add("active");
    movePill(button);
    state.filter = button.dataset.filter;
    render({ fit: true });
  });
});

searchInput.addEventListener("input", () => { state.query = searchInput.value; render({ fit: true }); });
sortSelect.addEventListener("change", () => { state.sort = sortSelect.value; render(); });

nearBtn.addEventListener("click", () => {
  if (!navigator.geolocation) { cafeCount.textContent = "Location is not supported in this browser"; return; }
  nearBtn.textContent = "Locating...";
  navigator.geolocation.getCurrentPosition(
    pos => {
      state.user = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      nearBtn.classList.add("on");
      nearBtn.textContent = "◎ Near me ✓";
      state.sort = "nearest";
      loadCafes(state.user).then(() => { sortSelect.value = "nearest"; addUserMarker(); });
    },
    () => { nearBtn.textContent = "◎ Near me"; cafeCount.textContent = "Location permission was denied"; },
    { timeout: 10000 }
  );
});

/* ============================================================
   10. MAP (Leaflet) with custom pins, linked to the cards
   ============================================================ */
let map = null;
const markers = new Map();
let userMarker = null;

function initMap() {
  if (map || !L) return;
  map = L.map("cafe-map", { scrollWheelZoom: false }).setView([19.076, 72.8777], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors", maxZoom: 19
  }).addTo(map);
  // the page keeps scrolling over the map until you click it
  map.on("focus", () => map.scrollWheelZoom.enable());
  map.on("blur", () => map.scrollWheelZoom.disable());
  addEventListener("resize", () => map.invalidateSize());
}

function updateMap(cafes, fit) {
  try { initMap(); } catch (e) { console.error(e); }
  if (!map) return;

  markers.forEach(m => m.remove());
  markers.clear();
  const bounds = [];

  cafes.forEach(cafe => {
    const lat = cafe.location?.latitude, lng = cafe.location?.longitude;
    if (typeof lat !== "number" || typeof lng !== "number") return;

    const marker = L.marker([lat, lng], {
      icon: L.divIcon({ className: "cf-pin", html: "<span><b>☕</b></span>", iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -34] })
    }).addTo(map);

    marker.bindPopup(`
      <strong>${esc(cafe.name)}</strong><br>
      ⭐ ${cafe.rating ?? "Not rated"}<br>
      ${esc(cafe.address)}
    `);
    marker.on("click", () => setActive(cafe.id, { scroll: true }));
    markers.set(cafe.id, marker);
    bounds.push([lat, lng]);
  });

  if (fit && bounds.length) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15, animate: !reduced });
}

function addUserMarker() {
  if (!map || !state.user) return;
  userMarker?.remove();
  userMarker = L.marker([state.user.lat, state.user.lng], {
    icon: L.divIcon({ className: "", html: '<div class="user-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] })
  }).addTo(map).bindPopup("You are here");
}

function setActive(id, { pan = false, scroll = false } = {}) {
  state.activeId = id;
  $$(".cafe-card").forEach(c => c.classList.toggle("is-active", c.dataset.id === id));
  markers.forEach((m, key) => {
    m.getElement()?.classList.toggle("active", key === id);
    m.setZIndexOffset(key === id ? 1000 : 0);
  });
  const marker = markers.get(id);
  if (pan && map && marker && !map.getBounds().contains(marker.getLatLng())) map.panTo(marker.getLatLng());
  if (scroll) {
    const card = $(`.cafe-card[data-id="${CSS.escape(id)}"]`);
    if (card) scrollToEl(card, -Math.round(innerHeight / 3));
  }
}

function showOnMap(id) {
  const marker = markers.get(id);
  if (!marker || !map) return;
  setActive(id);
  const rect = $("#cafe-map").getBoundingClientRect();
  if (rect.top < 0 || rect.bottom > innerHeight) scrollToEl($("#cafe-map"), -100);
  map.flyTo(marker.getLatLng(), 16, { duration: reduced ? 0 : 1 });
  marker.openPopup();
}

/* ============================================================
   11. CROWD FAVOURITES (horizontal scroll, built from the data)
   ============================================================ */
let favCtx = null;
function buildFavourites() {
  favCtx?.revert();
  favCtx = null;

  const section = $("#favourites");
  const track = $("#fav-track");
  const top = state.all
    .filter(c => c.rating != null)
    .sort((a, b) => b.rating - a.rating || b.reviews - a.reviews)
    .slice(0, 8);

  if (top.length < 4) { section.hidden = true; ScrollTrigger.refresh(); return; }

  section.hidden = false;
  track.innerHTML = top.map((c, i) => `
    <article class="fav-card">
      <span class="no">${String(i + 1).padStart(2, "0")}</span>
      <span class="chip" style="color:#c8864f">${esc(typeLabel(c.type))}</span>
      <h3>${esc(c.name)}</h3>
      <p>📍 ${esc(c.address)}</p>
      <div class="fav-score">${c.rating}<small>${fmt(c.reviews)} reviews</small></div>
      <button type="button" data-id="${esc(c.id)}">View on map ↗</button>
    </article>`).join("");

  $$("button[data-id]", track).forEach(btn => btn.addEventListener("click", () => {
    scrollToEl($("#explore"), -70);
    setTimeout(() => showOnMap(btn.dataset.id), reduced ? 0 : 900);
  }));

  if (!reduced) {
    favCtx = gsap.context(() => {
      gsap.to(track, {
        x: () => -(track.scrollWidth - innerWidth), ease: "none",
        scrollTrigger: {
          trigger: "#favourites", start: "top top", end: () => "+=" + (track.scrollWidth - innerWidth),
          pin: true, scrub: 1, invalidateOnRefresh: true,
          onUpdate: s => { $("#fav-prog").style.transform = `scaleX(${s.progress})`; }
        }
      });
    });
  }
  ScrollTrigger.refresh();
}

/* ============================================================
   START
   ============================================================ */
loadCafes();
runPreloader().then(() => {
  loco?.start();
  heroIntro();
});
