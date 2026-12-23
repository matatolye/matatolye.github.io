// MatAtölye · Soru Bankası ana ekranı ve MatAtölye Soruları merkezi soru deposu arayüzü.
import { bul } from "./konular.js";
import { onDetach } from "./perf.js";
import {
  SAYFA_BOYUTU,
  ZORLUKLAR,
  altBaslikKaydi,
  altBaslikListesi,
  altBaslikSorulariYukle,
  depoGorunumAl,
  depoGorunumKaydet,
  katalogYukle,
  seciliSoruToggle,
  seciliSoruVarMi,
  seciliSorularAl,
  seciliSorulariTemizle,
  sinifListesi,
  soruCozumGetir,
  soruFiltrele,
  temaListesi,
  zorlukEtiketi
} from "./soru-depo.js";

const KATEX_CSS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css";
const KATEX_JS = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js";

const ICONS = {
  arrow: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12h18m-8-8 8 8-8 8"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
  chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>',
  zoomIn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>',
  zoomOut: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></svg>',
  full: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
  close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>'
};

const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- Güvenli ve tembel KaTeX çözüm oluşturucu ---------- */
let katexLoadPromise = null;

function katexYukle() {
  if (globalThis.katex?.render) return Promise.resolve(globalThis.katex);
  if (katexLoadPromise) return katexLoadPromise;
  katexLoadPromise = new Promise(resolve => {
    if (typeof document === "undefined") return resolve(null);
    if (!document.querySelector('link[data-katex="1"]')) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = KATEX_CSS;
      link.dataset.katex = "1";
      document.head.append(link);
    }
    const existing = document.querySelector('script[data-katex="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve(globalThis.katex || null), { once: true });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = KATEX_JS;
    script.defer = true;
    script.dataset.katex = "1";
    script.onload = () => resolve(globalThis.katex || null);
    script.onerror = () => resolve(null);
    document.head.append(script);
  });
  return katexLoadPromise;
}

/**
 * Çözüm metnini düz metin ve LaTeX parçalarına güvenli biçimde ayırır.
 * Kaçışlı `\$` para birimi ifadelerini matematik sınırlayıcısıyla karıştırmaz.
 */
export function parseMathSegments(rawText) {
  const s = String(rawText ?? "");
  const out = [];
  let buf = "";
  let i = 0;

  const flushText = () => {
    if (buf) {
      out.push({ type: "text", value: buf });
      buf = "";
    }
  };

  while (i < s.length) {
    if (s[i] === "\\" && s[i + 1] === "$") {
      buf += "$";
      i += 2;
      continue;
    }
    if (s[i] === "$") {
      const display = s[i + 1] === "$";
      const delim = display ? "$$" : "$";
      const start = i + delim.length;
      let j = start;
      let closed = false;
      while (j < s.length) {
        if (s[j] === "\\" && s[j + 1] === "$") {
          j += 2;
          continue;
        }
        if (display ? (s[j] === "$" && s[j + 1] === "$") : s[j] === "$") {
          closed = true;
          break;
        }
        j++;
      }
      if (closed && j > start) {
        flushText();
        out.push({ type: display ? "display" : "inline", value: s.slice(start, j).trim() });
        i = j + delim.length;
        continue;
      }
      buf += "$";
      i += 1;
      continue;
    }
    buf += s[i];
    i += 1;
  }
  flushText();
  return out;
}

/**
 * JSON kaynaklı çözüm metnini ham HTML enjekte etmeden DOM'a güvenli biçimde çizer.
 * KaTeX mevcutsa formülleri `trust: false` ile işler; yoksa okunaklı düz metin gösterir.
 */
export function renderSafeMath(container, text, katexApi = globalThis.katex) {
  const doc = container.ownerDocument || document;
  container.textContent = "";
  const lines = String(text ?? "").replace(/\r\n/g, "\n").split(/\n+/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const p = doc.createElement("p");
    p.className = "ms-sol-line";
    for (const seg of parseMathSegments(trimmed)) {
      if (seg.type === "text") {
        p.append(doc.createTextNode(seg.value));
      } else {
        const span = doc.createElement("span");
        span.className = seg.type === "display" ? "ms-math-display" : "ms-math-inline";
        if (katexApi?.render) {
          try {
            katexApi.render(seg.value, span, {
              displayMode: seg.type === "display",
              throwOnError: false,
              trust: false,
              strict: "ignore"
            });
          } catch {
            span.textContent = seg.value;
          }
        } else {
          span.textContent = seg.value;
        }
        p.append(span);
      }
    }
    container.append(p);
  }
}

/* ---------- Gezinme yolu (Breadcrumb) ---------- */
function breadcrumbHTML(items) {
  return `<nav class="ms-crumb" aria-label="Konum yolu">
    <ol>${items.map((item, idx) => {
      const last = idx === items.length - 1;
      if (last || !item.href) {
        return `<li aria-current="page"><span>${E(item.label)}</span></li>`;
      }
      return `<li><a href="${item.href}">${E(item.label)}</a></li>`;
    }).join('<li class="ms-crumb-sep" aria-hidden="true">/</li>')}</ol>
  </nav>`;
}

/* ---------- 1. SORU BANKASI ANA EKRANI (#/banka) ---------- */
export function bankaHubView(ctx) {
  document.body.classList.add("teacher-games");
  ctx.view.innerHTML = `<section class="desk ms-hub" aria-labelledby="banka-hub-title">
    <header class="ms-hub-head">
      <h1 id="banka-hub-title">Soru Bankası</h1>
    </header>
    <div class="desk-grid ms-hub-grid">
      <a class="tile" href="#/banka/benim">
        <img src="assets/banka.webp" alt="">
        <div>
          <b>Soru Bankam</b>
          <p>Kendi sorularınızı oluşturun ve düzenleyin.</p>
        </div>
        ${ICONS.arrow}
      </a>
      <a class="tile" href="#/banka/matatolye">
        <img src="assets/matatolye-sorular.webp" alt="">
        <div>
          <b>MatAtölye Soruları</b>
          <p>Müfredata uygun hazır soruları keşfedin.</p>
        </div>
        ${ICONS.arrow}
      </a>
    </div>
  </section>`;
}

/* ---------- 2. MATATÖLYE SORULARI KADEMELİ EKRANI ---------- */
export async function matatolyeSorularView(ctx, sinifParam = "", temaParam = "", altParam = "") {
  document.body.classList.add("teacher-games");

  const sinif = sinifParam ? Number(sinifParam) : 0;
  const siniflar = sinifListesi();
  const gecerliSinif = siniflar.some(s => s.sinif === sinif);

  if (sinifParam && !gecerliSinif) {
    location.hash = "#/banka/matatolye";
    return;
  }

  // Aşama 1: Yalnızca Sınıf Seçimi
  if (!sinif) {
    renderSinifSecimi(ctx, siniflar);
    return;
  }

  const temalar = temaListesi(sinif);
  if (!temaParam) {
    renderTemaSecimi(ctx, sinif, temalar);
    return;
  }

  const temaInfo = bul(temaParam);
  if (!temaInfo || temaInfo.g !== sinif || !temaInfo.t || temaInfo.a) {
    location.hash = `#/banka/matatolye/${sinif}`;
    return;
  }

  // Aşama 3: Alt Başlık Seçimi
  const altlar = altBaslikListesi(temaInfo.t.id);
  if (!altParam) {
    renderAltBaslikSecimi(ctx, sinif, temaInfo.t, altlar);
    return;
  }

  const altInfo = bul(altParam);
  if (!altInfo || altInfo.g !== sinif || altInfo.t?.id !== temaInfo.t.id || !altInfo.a) {
    location.hash = `#/banka/matatolye/${sinif}/${encodeURIComponent(temaInfo.t.id)}`;
    return;
  }

  // Aşama 4: Sorular
  await renderSorularEkrani(ctx, altInfo);
}

function renderSinifSecimi(ctx, siniflar) {
  const crumbs = [
    { label: "Soru Bankası", href: "#/banka" },
    { label: "MatAtölye Soruları" }
  ];
  ctx.view.innerHTML = `<section class="desk ms-repo" aria-labelledby="ms-title">
    ${breadcrumbHTML(crumbs)}
    <header class="ms-head">
      <div>
        <h1 id="ms-title">MatAtölye Soruları</h1>
        <p class="ms-sub">Önce çalışmak istediğiniz sınıf düzeyini seçin.</p>
      </div>
      <a class="ms-back" href="#/banka">${ICONS.back}<span>Soru Bankası</span></a>
    </header>
    <div class="ms-grade-grid" role="list">
      ${siniflar.map(s => `
        <a class="ms-step-card ms-grade-card" role="listitem" href="#/banka/matatolye/${s.sinif}">
          <span class="ms-grade-num" aria-hidden="true">${s.sinif}</span>
          <div class="ms-step-body">
            <b>${E(s.ad)}</b>
            <span>TYMM matematik temalarını görüntüle</span>
          </div>
          <span class="ms-step-arrow">${ICONS.chev}</span>
        </a>
      `).join("")}
    </div>
  </section>`;
}

function renderTemaSecimi(ctx, sinif, temalar) {
  const crumbs = [
    { label: "Soru Bankası", href: "#/banka" },
    { label: "MatAtölye Soruları", href: "#/banka/matatolye" },
    { label: `${sinif}. Sınıf` }
  ];
  ctx.view.innerHTML = `<section class="desk ms-repo" aria-labelledby="ms-title">
    ${breadcrumbHTML(crumbs)}
    <header class="ms-head">
      <div>
        <h1 id="ms-title">${sinif}. Sınıf Temaları</h1>
        <p class="ms-sub">İncelemek istediğiniz müfredat temasını seçin.</p>
      </div>
      <a class="ms-back" href="#/banka/matatolye">${ICONS.back}<span>Sınıflar</span></a>
    </header>
    <div class="ms-list-grid" role="list">
      ${temalar.map((t, i) => `
        <a class="ms-step-card" role="listitem" href="#/banka/matatolye/${sinif}/${encodeURIComponent(t.kod)}">
          <span class="ms-step-idx" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
          <div class="ms-step-body">
            <b>${E(t.ad)}</b>
          </div>
          <span class="ms-step-arrow">${ICONS.chev}</span>
        </a>
      `).join("")}
    </div>
  </section>`;
}

function renderAltBaslikSecimi(ctx, sinif, tema, altlar) {
  const crumbs = [
    { label: "Soru Bankası", href: "#/banka" },
    { label: "MatAtölye Soruları", href: "#/banka/matatolye" },
    { label: `${sinif}. Sınıf`, href: `#/banka/matatolye/${sinif}` },
    { label: tema.ad }
  ];
  ctx.view.innerHTML = `<section class="desk ms-repo" aria-labelledby="ms-title">
    ${breadcrumbHTML(crumbs)}
    <header class="ms-head">
      <div>
        <h1 id="ms-title">${E(tema.ad)}</h1>
        <p class="ms-sub">Soruları görüntülemek için bir alt başlık seçin.</p>
      </div>
      <a class="ms-back" href="#/banka/matatolye/${sinif}">${ICONS.back}<span>Temalar</span></a>
    </header>
    <div class="ms-list-grid" role="list">
      ${altlar.map((a, i) => `
        <a class="ms-step-card" role="listitem" href="#/banka/matatolye/${sinif}/${encodeURIComponent(tema.id)}/${encodeURIComponent(a.kod)}">
          <span class="ms-step-idx" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
          <div class="ms-step-body">
            <b>${E(a.ad)}</b>
          </div>
          <span class="ms-step-arrow">${ICONS.chev}</span>
        </a>
      `).join("")}
    </div>
  </section>`;
}

/* ---------- Aşama 4: Alt Başlık Soru Listesi + Çoklu Zorluk Filtresi + Modal ---------- */
async function renderSorularEkrani(ctx, altInfo) {
  const { g: sinif, t: tema, a: alt } = altInfo;
  const viewKey = `alt:${alt.id}`;
  const geriHref = `#/banka/matatolye/${sinif}/${encodeURIComponent(tema.id)}`;
  const crumbs = [
    { label: "Soru Bankası", href: "#/banka" },
    { label: "MatAtölye Soruları", href: "#/banka/matatolye" },
    { label: `${sinif}. Sınıf`, href: `#/banka/matatolye/${sinif}` },
    { label: tema.ad, href: geriHref },
    { label: alt.ad }
  ];

  ctx.view.innerHTML = `<section class="desk ms-repo" aria-labelledby="ms-title">
    ${breadcrumbHTML(crumbs)}
    <header class="ms-head">
      <div>
        <h1 id="ms-title">${E(alt.ad)}</h1>
        <p class="ms-sub">${sinif}. Sınıf · ${E(tema.ad)}</p>
      </div>
      <a class="ms-back" href="${geriHref}">${ICONS.back}<span>Alt başlıklar</span></a>
    </header>
    <div id="ms-stage" class="ms-stage">
      <div class="ms-loading">Sorular yükleniyor…</div>
    </div>
  </section>`;

  const isCurrent = () => (typeof ctx.current === "function" ? ctx.current() : true);
  let sonuc;
  try {
    const katalog = await katalogYukle();
    if (!isCurrent()) return;
    const kayit = altBaslikKaydi(katalog, alt.id);
    sonuc = kayit ? await altBaslikSorulariYukle(alt.id) : { mevcut: false, sorular: [] };
  } catch (err) {
    if (!isCurrent()) return;
    const stage = ctx.$("#ms-stage");
    stage.innerHTML = `<div class="ms-empty">
      <h2>Sorular şu an yüklenemedi</h2>
      <p>${E(err?.message || "Bağlantınızı kontrol edip yeniden deneyin.")}</p>
      <div class="ms-empty-actions">
        <button type="button" class="btn primary" id="msRetry">Yeniden dene</button>
        <a class="btn" href="${geriHref}">Alt başlıklara dön</a>
      </div>
    </div>`;
    ctx.$("#msRetry").onclick = () => renderSorularEkrani(ctx, altInfo);
    return;
  }

  if (!isCurrent()) return;
  const stage = ctx.$("#ms-stage");

  if (!sonuc.mevcut || !sonuc.sorular.length) {
    stage.innerHTML = `<div class="ms-empty">
      <h2>Bu alt başlık için henüz soru eklenmedi</h2>
      <p>${sinif}. Sınıf ${E(tema.ad)} temasındaki <strong>${E(alt.ad)}</strong> alt başlığına ait hazır sorular yayınlandığında burada görüntülenecektir.</p>
      <div class="ms-empty-actions">
        <a class="btn primary" href="${geriHref}">Alt başlıklara dön</a>
        <a class="btn" href="#/banka/benim">Soru Bankam'a git</a>
      </div>
    </div>`;
    return;
  }

  const tumSorular = sonuc.sorular;
  const kayitliDurum = depoGorunumAl(viewKey);
  let aktifZorluklar = Array.isArray(kayitliDurum.zorluklar) ? [...kayitliDurum.zorluklar] : [];
  let gosterilen = Math.max(SAYFA_BOYUTU, Number(kayitliDurum.gosterilen) || SAYFA_BOYUTU);
  let suzulenSorular = [];

  stage.innerHTML = `
    <div class="ms-toolbar" role="region" aria-label="Zorluk filtresi">
      <div class="ms-filter-group" role="group" aria-label="Zorluk seviyesi">
        <button type="button" class="ms-filter-btn" data-zorluk="tumu">Tümü</button>
        ${ZORLUKLAR.map(z => `<button type="button" class="ms-filter-btn" data-zorluk="${z.kod}">${E(z.ad)}</button>`).join("")}
      </div>
      <div class="ms-toolbar-hint" id="msFilterHint"></div>
    </div>
    <div id="msGrid" class="ms-q-grid"></div>
    <div id="msMoreWrap" class="ms-more-wrap" hidden>
      <button type="button" class="btn ms-more-btn" id="msMoreBtn">Daha fazla yükle</button>
    </div>
    <div id="msSelectionBar" class="ms-sel-bar" hidden role="region" aria-label="Seçili sorular">
      <span class="ms-sel-text" id="msSelText"></span>
      <div class="ms-sel-actions">
        <button type="button" class="btn sm ghost" id="msSelClear">Seçimi temizle</button>
        <a class="btn sm" id="msSelOdev" href="#/test/yeni?depo=1&odev=1">Ödev hazırla</a>
        <a class="btn sm primary" id="msSelTest" href="#/test/yeni?depo=1">Test oluştur</a>
      </div>
    </div>
  `;

  const filterButtons = Array.from(stage.querySelectorAll(".ms-filter-btn"));
  const filterHint = stage.querySelector("#msFilterHint");
  const grid = stage.querySelector("#msGrid");
  const moreWrap = stage.querySelector("#msMoreWrap");
  const moreBtn = stage.querySelector("#msMoreBtn");
  const selBar = stage.querySelector("#msSelectionBar");
  const selText = stage.querySelector("#msSelText");
  const selClear = stage.querySelector("#msSelClear");

  const persistState = () => {
    depoGorunumKaydet(viewKey, {
      zorluklar: [...aktifZorluklar],
      gosterilen,
      scrollY: typeof window !== "undefined" ? Math.round(window.scrollY || 0) : 0
    });
  };

  function syncFilterButtons() {
    const tumuAktif = aktifZorluklar.length === 0;
    for (const btn of filterButtons) {
      const kod = btn.dataset.zorluk;
      const aktif = kod === "tumu" ? tumuAktif : aktifZorluklar.includes(kod);
      btn.classList.toggle("is-active", aktif);
      btn.setAttribute("aria-pressed", String(aktif));
    }
    if (tumuAktif) {
      filterHint.textContent = "Tüm zorluk seviyeleri gösteriliyor";
    } else {
      filterHint.textContent = aktifZorluklar.map(zorlukEtiketi).join(", ") + " soruları";
    }
  }

  function syncSelectionBar() {
    const secili = seciliSorularAl();
    const n = secili.length;
    selBar.hidden = n === 0;
    if (n > 0) {
      selText.textContent = `${n} soru seçildi`;
    }
  }

  function renderGrid() {
    suzulenSorular = soruFiltrele(tumSorular, { zorluklar: aktifZorluklar });
    if (!suzulenSorular.length) {
      grid.innerHTML = `<div class="ms-empty ms-empty-inline">
        <h2>Seçilen zorlukta soru bulunamadı</h2>
        <p>Diğer zorluk seviyelerini açarak soruları görüntüleyebilirsiniz.</p>
        <div class="ms-empty-actions">
          <button type="button" class="btn primary" id="msResetFilter">Tümünü göster</button>
        </div>
      </div>`;
      moreWrap.hidden = true;
      const resetBtn = grid.querySelector("#msResetFilter");
      if (resetBtn) {
        resetBtn.onclick = () => {
          aktifZorluklar = [];
          gosterilen = SAYFA_BOYUTU;
          syncFilterButtons();
          persistState();
          renderGrid();
        };
      }
      return;
    }

    const gorunen = suzulenSorular.slice(0, gosterilen);
    grid.innerHTML = gorunen.map((soru, idx) => {
      const secili = seciliSoruVarMi(soru.id);
      const zorlukAd = zorlukEtiketi(soru.zorluk);
      return `<article class="ms-q-card${secili ? " is-selected" : ""}" data-qid="${E(soru.id)}" data-idx="${idx}">
        <button type="button" class="ms-q-preview" data-action="inspect" aria-label="${E(soru.id)} sorusunu büyüt">
          <img src="${E(soru.gorselUrl)}" alt="${E(soru.altBaslik)} — ${E(soru.id)}" loading="lazy" decoding="async">
        </button>
        <div class="ms-q-foot">
          <div class="ms-q-meta">
            <span class="ms-q-code">${E(soru.id)}</span>
            <span class="ms-q-dot" aria-hidden="true">·</span>
            <span class="ms-q-diff ms-diff-${E(soru.zorluk)}">${E(zorlukAd)}</span>
          </div>
          <div class="ms-q-actions">
            <button type="button" class="ms-q-btn" data-action="inspect">İncele</button>
            <button type="button" class="ms-q-btn ms-q-select${secili ? " is-selected" : ""}" data-action="select" aria-pressed="${String(secili)}">
              ${secili ? ICONS.check : ""}<span>${secili ? "Seçildi" : "Seç"}</span>
            </button>
          </div>
        </div>
      </article>`;
    }).join("");

    moreWrap.hidden = gorunen.length >= suzulenSorular.length;
  }

  for (const btn of filterButtons) {
    btn.onclick = () => {
      const kod = btn.dataset.zorluk;
      if (kod === "tumu") {
        aktifZorluklar = [];
      } else {
        const set = new Set(aktifZorluklar);
        if (set.has(kod)) set.delete(kod);
        else set.add(kod);
        aktifZorluklar = set.size === ZORLUKLAR.length ? [] : ZORLUKLAR.map(z => z.kod).filter(k => set.has(k));
      }
      gosterilen = SAYFA_BOYUTU;
      syncFilterButtons();
      persistState();
      renderGrid();
    };
  }

  moreBtn.onclick = () => {
    gosterilen += SAYFA_BOYUTU;
    persistState();
    renderGrid();
  };

  selClear.onclick = () => {
    seciliSorulariTemizle();
    syncSelectionBar();
    renderGrid();
  };

  grid.onclick = e => {
    const actionBtn = e.target.closest("[data-action]");
    if (!actionBtn) return;
    const card = actionBtn.closest("[data-qid]");
    if (!card) return;
    const idx = Number(card.dataset.idx);
    const soru = suzulenSorular[idx];
    if (!soru) return;

    if (actionBtn.dataset.action === "select") {
      const nowSelected = seciliSoruToggle(soru);
      card.classList.toggle("is-selected", nowSelected);
      actionBtn.classList.toggle("is-selected", nowSelected);
      actionBtn.setAttribute("aria-pressed", String(nowSelected));
      actionBtn.innerHTML = `${nowSelected ? ICONS.check : ""}<span>${nowSelected ? "Seçildi" : "Seç"}</span>`;
      syncSelectionBar();
      return;
    }

    if (actionBtn.dataset.action === "inspect") {
      openQuestionModal(ctx, {
        sorular: suzulenSorular,
        baslangicIndex: idx,
        onSelectionChange: () => {
          syncSelectionBar();
          renderGrid();
        }
      });
    }
  };

  syncFilterButtons();
  renderGrid();
  syncSelectionBar();

  // Geri dönüşte kaydırma konumunu koru
  if (kayitliDurum.scrollY > 0 && typeof window !== "undefined" && typeof window.scrollTo === "function") {
    requestAnimationFrame(() => {
      if (ctx.current()) window.scrollTo(0, kayitliDurum.scrollY);
    });
  }

  const onScroll = () => persistState();
  if (typeof window !== "undefined") {
    window.addEventListener("scroll", onScroll, { passive: true });
    onDetach(ctx.view, () => {
      persistState();
      window.removeEventListener("scroll", onScroll);
    });
  }
}

/* ---------- 3. BÜYÜK SORU İNCELEME VE ÇÖZÜM MODALI ---------- */
export function openQuestionModal(ctx, { sorular, baslangicIndex = 0, onSelectionChange } = {}) {
  if (!Array.isArray(sorular) || !sorular.length) return null;
  document.querySelectorAll(".ms-modal-backdrop").forEach(el => el.remove());

  let index = Math.max(0, Math.min(sorular.length - 1, baslangicIndex));
  let zoom = 100;
  let answerVisible = false;
  let solutionVisible = false;
  let loadToken = 0;

  const backdrop = document.createElement("div");
  backdrop.className = "ms-modal-backdrop";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-labelledby", "msModalCode");

  backdrop.innerHTML = `
    <div class="ms-modal" tabindex="-1">
      <header class="ms-modal-bar">
        <div class="ms-modal-id">
          <strong id="msModalCode"></strong>
          <span class="ms-q-dot" aria-hidden="true">·</span>
          <span id="msModalDiff"></span>
          <span class="ms-q-dot" aria-hidden="true">·</span>
          <span id="msModalPos"></span>
        </div>
        <div class="ms-modal-tools">
          <div class="ms-zoom-group" role="group" aria-label="Yakınlaştırma">
            <button type="button" class="ms-icon-btn" id="msZoomOut" aria-label="Uzaklaştır">${ICONS.zoomOut}</button>
            <button type="button" class="ms-zoom-val" id="msZoomReset" aria-label="Yakınlaştırmayı sıfırla">100%</button>
            <button type="button" class="ms-icon-btn" id="msZoomIn" aria-label="Yakınlaştır">${ICONS.zoomIn}</button>
          </div>
          <button type="button" class="ms-icon-btn" id="msFullscreen" aria-label="Tam ekran">${ICONS.full}</button>
          <button type="button" class="ms-q-btn ms-q-select" id="msModalSelect"></button>
          <button type="button" class="ms-icon-btn ms-close-btn" id="msModalClose" aria-label="Kapat">${ICONS.close}</button>
        </div>
      </header>

      <div class="ms-modal-body">
        <button type="button" class="ms-nav-arrow ms-nav-prev" id="msPrevBtn" aria-label="Önceki soru">${ICONS.prev}</button>
        <div class="ms-modal-canvas" id="msCanvas">
          <img id="msModalImg" alt="">
        </div>
        <button type="button" class="ms-nav-arrow ms-nav-next" id="msNextBtn" aria-label="Sonraki soru">${ICONS.next}</button>
      </div>

      <footer class="ms-modal-foot">
        <div class="ms-modal-reveal-bar">
          <button type="button" class="btn sm" id="msToggleAnswer" aria-expanded="false">Doğru Cevabı Göster</button>
          <button type="button" class="btn sm" id="msToggleSolution" aria-expanded="false">Ayrıntılı Çözümü Göster</button>
          <span class="ms-answer-inline" id="msAnswerBox" hidden></span>
        </div>
        <div class="ms-solution-panel" id="msSolutionPanel" hidden>
          <div class="ms-solution-label">Ayrıntılı Çözüm</div>
          <div class="ms-solution-body" id="msSolutionBody"></div>
        </div>
      </footer>
    </div>
  `;

  document.body.append(backdrop);
  const modal = backdrop.querySelector(".ms-modal");
  const codeEl = backdrop.querySelector("#msModalCode");
  const diffEl = backdrop.querySelector("#msModalDiff");
  const posEl = backdrop.querySelector("#msModalPos");
  const imgEl = backdrop.querySelector("#msModalImg");
  const zoomOutBtn = backdrop.querySelector("#msZoomOut");
  const zoomResetBtn = backdrop.querySelector("#msZoomReset");
  const zoomInBtn = backdrop.querySelector("#msZoomIn");
  const fullBtn = backdrop.querySelector("#msFullscreen");
  const selectBtn = backdrop.querySelector("#msModalSelect");
  const closeBtn = backdrop.querySelector("#msModalClose");
  const prevBtn = backdrop.querySelector("#msPrevBtn");
  const nextBtn = backdrop.querySelector("#msNextBtn");
  const toggleAnswerBtn = backdrop.querySelector("#msToggleAnswer");
  const toggleSolutionBtn = backdrop.querySelector("#msToggleSolution");
  const answerBox = backdrop.querySelector("#msAnswerBox");
  const solutionPanel = backdrop.querySelector("#msSolutionPanel");
  const solutionBody = backdrop.querySelector("#msSolutionBody");

  const currentQuestion = () => sorular[index];

  function applyZoom() {
    zoomResetBtn.textContent = `${zoom}%`;
    imgEl.style.width = zoom === 100 ? "" : `${zoom}%`;
    imgEl.classList.toggle("is-zoomed", zoom !== 100);
    zoomOutBtn.disabled = zoom <= 75;
    zoomInBtn.disabled = zoom >= 200;
  }

  function syncSelectButton() {
    const q = currentQuestion();
    const selected = seciliSoruVarMi(q.id);
    selectBtn.classList.toggle("is-selected", selected);
    selectBtn.setAttribute("aria-pressed", String(selected));
    selectBtn.innerHTML = `${selected ? ICONS.check : ""}<span>${selected ? "Seçildi" : "Seç"}</span>`;
  }

  function resetReveals() {
    loadToken++;
    answerVisible = false;
    solutionVisible = false;
    answerBox.hidden = true;
    answerBox.textContent = "";
    solutionPanel.hidden = true;
    solutionBody.textContent = "";
    toggleAnswerBtn.textContent = "Doğru Cevabı Göster";
    toggleAnswerBtn.setAttribute("aria-expanded", "false");
    toggleSolutionBtn.textContent = "Ayrıntılı Çözümü Göster";
    toggleSolutionBtn.setAttribute("aria-expanded", "false");
  }

  function renderSlide() {
    const q = currentQuestion();
    resetReveals();
    zoom = 100;
    applyZoom();
    codeEl.textContent = q.id;
    diffEl.textContent = zorlukEtiketi(q.zorluk);
    diffEl.className = `ms-q-diff ms-diff-${q.zorluk}`;
    posEl.textContent = `${index + 1} / ${sorular.length}`;
    imgEl.src = q.gorselUrl;
    imgEl.alt = `${q.altBaslik} — ${q.id}`;
    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index >= sorular.length - 1;
    syncSelectButton();
  }

  toggleAnswerBtn.onclick = async () => {
    if (answerVisible) {
      answerVisible = false;
      answerBox.hidden = true;
      toggleAnswerBtn.textContent = "Doğru Cevabı Göster";
      toggleAnswerBtn.setAttribute("aria-expanded", "false");
      return;
    }
    const token = ++loadToken;
    const q = currentQuestion();
    toggleAnswerBtn.disabled = true;
    try {
      const cz = await soruCozumGetir(q.altBaslikKod, q.id);
      if (token !== loadToken || !backdrop.isConnected) return;
      answerVisible = true;
      answerBox.textContent = cz?.dogruCevap ? `Doğru Cevap: ${cz.dogruCevap}` : "Doğru cevap kaydı bulunamadı.";
      answerBox.hidden = false;
      toggleAnswerBtn.textContent = "Doğru Cevabı Gizle";
      toggleAnswerBtn.setAttribute("aria-expanded", "true");
    } catch {
      if (token !== loadToken || !backdrop.isConnected) return;
      ctx?.toast?.("Doğru cevap yüklenemedi.", "err");
    } finally {
      toggleAnswerBtn.disabled = false;
    }
  };

  toggleSolutionBtn.onclick = async () => {
    if (solutionVisible) {
      solutionVisible = false;
      solutionPanel.hidden = true;
      toggleSolutionBtn.textContent = "Ayrıntılı Çözümü Göster";
      toggleSolutionBtn.setAttribute("aria-expanded", "false");
      return;
    }
    const token = ++loadToken;
    const q = currentQuestion();
    toggleSolutionBtn.disabled = true;
    solutionBody.textContent = "Çözüm yükleniyor…";
    solutionPanel.hidden = false;
    try {
      const [cz, katexApi] = await Promise.all([
        soruCozumGetir(q.altBaslikKod, q.id),
        katexYukle()
      ]);
      if (token !== loadToken || !backdrop.isConnected) return;
      solutionVisible = true;
      if (cz?.cozum) {
        renderSafeMath(solutionBody, cz.cozum, katexApi);
      } else {
        solutionBody.textContent = "Bu soru için ayrıntılı çözüm metni bulunamadı.";
      }
      toggleSolutionBtn.textContent = "Ayrıntılı Çözümü Gizle";
      toggleSolutionBtn.setAttribute("aria-expanded", "true");
    } catch {
      if (token !== loadToken || !backdrop.isConnected) return;
      solutionPanel.hidden = true;
      ctx?.toast?.("Ayrıntılı çözüm yüklenemedi.", "err");
    } finally {
      toggleSolutionBtn.disabled = false;
    }
  };

  prevBtn.onclick = () => {
    if (index > 0) {
      index--;
      renderSlide();
    }
  };

  nextBtn.onclick = () => {
    if (index < sorular.length - 1) {
      index++;
      renderSlide();
    }
  };

  zoomOutBtn.onclick = () => {
    zoom = Math.max(75, zoom - 25);
    applyZoom();
  };

  zoomInBtn.onclick = () => {
    zoom = Math.min(200, zoom + 25);
    applyZoom();
  };

  zoomResetBtn.onclick = () => {
    zoom = 100;
    applyZoom();
  };

  fullBtn.onclick = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else {
        await modal.requestFullscreen?.();
      }
    } catch {
      modal.classList.toggle("is-expanded");
    }
  };

  selectBtn.onclick = () => {
    seciliSoruToggle(currentQuestion());
    syncSelectButton();
    onSelectionChange?.();
  };

  function closeModal() {
    document.removeEventListener("keydown", onKeyDown);
    if (document.fullscreenElement === modal) {
      document.exitFullscreen?.().catch(() => {});
    }
    backdrop.remove();
  }

  function onKeyDown(e) {
    if (!backdrop.isConnected) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
    } else if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      index--;
      renderSlide();
    } else if (e.key === "ArrowRight" && index < sorular.length - 1) {
      e.preventDefault();
      index++;
      renderSlide();
    } else if (e.key === "+" || e.key === "=") {
      zoom = Math.min(200, zoom + 25);
      applyZoom();
    } else if (e.key === "-") {
      zoom = Math.max(75, zoom - 25);
      applyZoom();
    }
  }

  closeBtn.onclick = closeModal;
  backdrop.onclick = e => {
    if (e.target === backdrop) closeModal();
  };
  document.addEventListener("keydown", onKeyDown);
  if (ctx?.view) onDetach(ctx.view, closeModal);

  renderSlide();
  modal.focus?.();
  return { close: closeModal };
}
