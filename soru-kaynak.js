// MatAtölye · Birleşik Soru Kaynağı (Soru Bankam + MatAtölye Soruları)
// Merkezi depo sorularını kişisel Firestore'a kopyalamadan tüm modüllerde referans olarak kullanır.
import { KONU, bul } from "./konular.js";
import {
  ZORLUKLAR,
  zorlukEtiketi,
  gecerliZorluk,
  katalogYukle,
  sinifListesi,
  temaListesi,
  altBaslikListesi,
  sinifIcerikVarMi,
  temaIcerikVarMi,
  altBaslikKaydi,
  altBaslikSorulariYukle,
  altBaslikCozumleriYukle,
  soruFiltrele
} from "./soru-depo.js";

export const KAYNAKLAR = [
  { kod: "kisisel", ad: "Soru Bankam" },
  { kod: "matatolye", ad: "MatAtölye Soruları" },
  { kod: "ikisi", ad: "Her ikisi" }
];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

export function gecerliKaynak(kod, ikisiDahil = true) {
  const k = String(kod || "").toLowerCase();
  if (k === "matatolye") return "matatolye";
  if (k === "ikisi" && ikisiDahil) return "ikisi";
  return "kisisel";
}

export function kaynakEtiketi(kod) {
  return KAYNAKLAR.find(k => k.kod === kod)?.ad || "Soru Bankam";
}

export function merkeziMi(qOrId, depoRefs = null) {
  if (qOrId && typeof qOrId === "object") {
    if (qOrId.kaynak === "matatolye") return true;
    const id = qOrId.id;
    return !!(id && depoRefs && depoRefs[id]?.kaynak === "matatolye");
  }
  const id = String(qOrId || "");
  return !!(id && depoRefs && depoRefs[id]?.kaynak === "matatolye");
}

/** Merkezi soru kaydını mevcut platform modülleriyle tam uyumlu biçime getirir. */
export function merkeziSoruyuUyarla(soru) {
  if (!soru || !soru.id) return null;
  const altKod = String(soru.altBaslikKod || soru.konuId || soru.kod || "").trim();
  const info = altKod ? bul(altKod) : null;
  const zorluk = gecerliZorluk(soru.zorluk || soru.level);
  const gorselUrl = String(soru.gorselUrl || soru.thumb || "").trim();
  const altBaslik = String(soru.altBaslik || info?.a?.ad || soru.topic || "").trim();
  const tema = String(soru.tema || info?.t?.ad || "").trim();
  return {
    id: String(soru.id),
    kaynak: "matatolye",
    sinif: Number(soru.sinif || info?.g || 0),
    tema,
    temaKod: String(soru.temaKod || info?.t?.id || ""),
    altBaslik,
    altBaslikKod: altKod,
    konuId: altKod,
    kod: altKod,
    topic: altBaslik || tema,
    level: zorluk,
    zorluk,
    tur: "coktan",
    soruTuru: String(soru.soruTuru || "coktan_secmeli"),
    gorselUrl,
    thumb: gorselUrl,
    surum: Number(soru.surum || 1),
    w: Number.isFinite(soru.w) && soru.w > 0 ? soru.w : 800,
    h: Number.isFinite(soru.h) && soru.h > 0 ? soru.h : 480,
    answer: String(soru.answer || "")
  };
}

/** Firestore belgesinde saklanacak hafif referans nesnesi (görsel verisi içermez). */
export function soruReferansiOlustur(q) {
  if (!q || q.kaynak !== "matatolye" || !q.id) return null;
  const gorselUrl = String(q.gorselUrl || q.thumb || "").trim();
  // Veri URI (base64) asla merkezi referans olarak yazılmaz.
  const temizUrl = /^data:/i.test(gorselUrl) ? "" : gorselUrl.slice(0, 320);
  return {
    id: String(q.id).slice(0, 80),
    kaynak: "matatolye",
    altBaslikKod: String(q.altBaslikKod || q.konuId || q.kod || "").slice(0, 40),
    sinif: Number(q.sinif || 0),
    tema: String(q.tema || "").slice(0, 120),
    temaKod: String(q.temaKod || "").slice(0, 40),
    altBaslik: String(q.altBaslik || q.topic || "").slice(0, 140),
    zorluk: gecerliZorluk(q.zorluk || q.level),
    gorselUrl: temizUrl,
    surum: Number(q.surum || 1)
  };
}

/** Verilen soru listesindeki yalnızca merkezi sorular için referans haritası üretir. */
export function depoRefsTopla(sorular) {
  const refs = {};
  for (const q of sorular || []) {
    const ref = soruReferansiOlustur(q);
    if (ref) refs[ref.id] = ref;
  }
  return refs;
}

/** Kaydedilmiş depoRefs haritasını güncel katalog/indeks ile çözümler; yoksa kayıtlı referansa düşer. */
export async function depoReferanslariniCoz(depoRefs) {
  const sonuc = Object.create(null);
  if (!depoRefs || typeof depoRefs !== "object") return sonuc;
  const gruplar = new Map();
  for (const [id, raw] of Object.entries(depoRefs)) {
    if (!raw || raw.kaynak !== "matatolye") continue;
    const altKod = String(raw.altBaslikKod || raw.konuId || raw.kod || "").trim();
    if (!gruplar.has(altKod)) gruplar.set(altKod, []);
    gruplar.get(altKod).push({ id: raw.id || id, raw });
  }
  await Promise.all(Array.from(gruplar.entries()).map(async ([altKod, liste]) => {
    let canliMap = null;
    if (altKod) {
      try {
        const res = await altBaslikSorulariYukle(altKod);
        if (res.mevcut && res.sorular.length) {
          canliMap = new Map(res.sorular.map(s => [s.id, s]));
        }
      } catch { /* katalog/indeks erişilemezse kayıtlı referans kullanılır */ }
    }
    for (const { id, raw } of liste) {
      const canli = canliMap?.get(id);
      const q = merkeziSoruyuUyarla(canli ? { ...raw, ...canli } : { ...raw, id });
      if (q) sonuc[q.id] = q;
    }
  }));
  return sonuc;
}

/** TYMM kapsamına (sınıf, tema, alt başlık) ve çoklu zorluğa göre merkezi soruları tembel yükler. */
export async function depoSorulariniYukle({ sinif = "", tema = "", kod = "", zorluklar = [] } = {}) {
  const altKod = String(kod || "").trim();
  const temaKod = String(tema || "").trim();
  const sinifNo = Number(sinif) || 0;
  let ham = [];
  if (altKod) {
    const res = await altBaslikSorulariYukle(altKod);
    ham = res.sorular || [];
  } else {
    const katalog = await katalogYukle();
    const altlar = Object.entries(katalog.altBasliklar || {}).filter(([, entry]) => {
      if (!entry || !entry.index) return false;
      if (temaKod && entry.temaKod !== temaKod) return false;
      if (sinifNo && Number(entry.sinif) !== sinifNo) return false;
      return true;
    });
    const sonuclar = await Promise.all(altlar.map(([k]) => altBaslikSorulariYukle(k)));
    for (const r of sonuclar) {
      if (r.sorular?.length) ham.push(...r.sorular);
    }
  }
  const suzulmus = soruFiltrele(ham, { zorluklar });
  return suzulmus.map(merkeziSoruyuUyarla).filter(Boolean);
}

/** Merkezi soruların cevap anahtarlarını alt başlık bazında tek seferde tembel yükler. */
export async function soruCozumleriHazirla(sorular) {
  const gruplar = new Map();
  for (const q of sorular || []) {
    if (!q || q.kaynak !== "matatolye") continue;
    if (q.answer) continue;
    const altKod = String(q.altBaslikKod || q.konuId || q.kod || "").trim();
    if (!altKod) continue;
    if (!gruplar.has(altKod)) gruplar.set(altKod, []);
    gruplar.get(altKod).push(q);
  }
  await Promise.all(Array.from(gruplar.entries()).map(async ([altKod, liste]) => {
    try {
      const harita = await altBaslikCozumleriYukle(altKod);
      for (const q of liste) {
        const cz = harita?.[q.id];
        if (cz?.dogruCevap) q.answer = String(cz.dogruCevap).trim();
        if (cz?.cozum) q.cozum = String(cz.cozum).trim();
      }
    } catch { /* çözüm dosyası erişilemezse sessizce geç */ }
  }));
  return sorular;
}

/**
 * Bir sorunun görsel kaynağını döndürür.
 * Merkezi sorularda doğrudan statik gorselUrl döner; Firestore qimg okuması/kopyalaması yapmaz.
 */
export async function soruGorselGetir(fb, uid, qOrId, depoRefs = null) {
  if (qOrId && typeof qOrId === "object") {
    if (qOrId.kaynak === "matatolye") {
      if (qOrId.gorselUrl) return qOrId.gorselUrl;
      if (qOrId.thumb) return qOrId.thumb;
      const altKod = qOrId.altBaslikKod || qOrId.konuId || qOrId.kod;
      if (altKod) {
        const res = await altBaslikSorulariYukle(altKod);
        const found = res.sorular?.find(s => s.id === qOrId.id);
        if (found?.gorselUrl) return found.gorselUrl;
      }
      return null;
    }
    const id = qOrId.id;
    if (id && depoRefs?.[id]?.kaynak === "matatolye") {
      return soruGorselGetir(fb, uid, depoRefs[id], null);
    }
    return id ? fb.getQuestionImg(uid, id) : null;
  }
  const id = String(qOrId || "").trim();
  if (!id) return null;
  const ref = depoRefs?.[id];
  if (ref && ref.kaynak === "matatolye") {
    if (ref.altBaslikKod) {
      try {
        const res = await altBaslikSorulariYukle(ref.altBaslikKod);
        const found = res.sorular?.find(s => s.id === id);
        if (found?.gorselUrl) return found.gorselUrl;
      } catch { /* kayıtlı URL'ye düş */ }
    }
    return ref.gorselUrl || ref.thumb || null;
  }
  return fb.getQuestionImg(uid, id);
}

/** Tarayıcıda görselin doğal boyutlarını ölçer (test yerleşimi ve tahta en-boy oranı için). */
export function gorselBoyutuOlc(url, timeoutMs = 10000) {
  return new Promise(resolve => {
    if (!url || typeof Image === "undefined") return resolve({ w: 800, h: 480, img: null });
    const img = new Image();
    let bitti = false;
    const bitir = sonuc => {
      if (bitti) return;
      bitti = true;
      clearTimeout(t);
      img.onload = img.onerror = null;
      resolve(sonuc);
    };
    const t = setTimeout(() => bitir({ w: 800, h: 480, img: null }), timeoutMs);
    img.onload = () => bitir({
      w: img.naturalWidth || 800,
      h: img.naturalHeight || 480,
      img
    });
    img.onerror = () => bitir({ w: 800, h: 480, img: null });
    img.src = url;
  });
}

/* ====================== ORTAK ARAYÜZ BİLEŞENLERİ ====================== */

export function kaynakSeciciHTML(aktif = "kisisel", { ikisiDahil = true, ariaLabel = "Soru kaynağı" } = {}) {
  const secenekler = ikisiDahil ? KAYNAKLAR : KAYNAKLAR.filter(k => k.kod !== "ikisi");
  const cur = gecerliKaynak(aktif, ikisiDahil);
  return `<div class="mk-src-tabs" role="group" aria-label="${esc(ariaLabel)}">${secenekler.map(k =>
    `<button type="button" class="mk-src-btn${k.kod === cur ? " is-active" : ""}" data-kaynak="${k.kod}" aria-pressed="${k.kod === cur}">${esc(k.ad)}</button>`
  ).join("")}</div>`;
}

export function kaynakSeciciBagla(container, onChange) {
  const buttons = Array.from(container.querySelectorAll(".mk-src-btn[data-kaynak]"));
  buttons.forEach(btn => {
    btn.onclick = () => {
      const kod = btn.dataset.kaynak;
      buttons.forEach(b => {
        const on = b.dataset.kaynak === kod;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      onChange(kod);
    };
  });
}

export function zorlukFiltreHTML(aktifZorluklar = []) {
  const set = new Set((aktifZorluklar || []).map(gecerliZorluk).filter(Boolean));
  const tumu = set.size === 0 || set.size === ZORLUKLAR.length;
  return `<div class="mk-diff-group" role="group" aria-label="Zorluk seviyesi">
    <button type="button" class="mk-diff-btn${tumu ? " is-active" : ""}" data-zorluk="tumu" aria-pressed="${tumu}">Tümü</button>
    ${ZORLUKLAR.map(z => {
      const on = !tumu && set.has(z.kod);
      return `<button type="button" class="mk-diff-btn${on ? " is-active" : ""}" data-zorluk="${z.kod}" aria-pressed="${on}">${esc(z.ad)}</button>`;
    }).join("")}
  </div>`;
}

export function zorlukFiltreBagla(container, baslangic, onChange) {
  let secili = [...new Set((baslangic || []).map(gecerliZorluk).filter(Boolean))];
  if (secili.length === ZORLUKLAR.length) secili = [];
  const buttons = Array.from(container.querySelectorAll(".mk-diff-btn[data-zorluk]"));
  const sync = () => {
    const tumu = secili.length === 0;
    buttons.forEach(b => {
      const k = b.dataset.zorluk;
      const on = k === "tumu" ? tumu : secili.includes(k);
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
  };
  buttons.forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.zorluk;
      if (k === "tumu") {
        secili = [];
      } else if (secili.includes(k)) {
        secili = secili.filter(x => x !== k);
      } else {
        secili = [...secili, k];
        if (secili.length === ZORLUKLAR.length) secili = [];
      }
      sync();
      onChange([...secili]);
    };
  });
  sync();
}

/**
 * MatAtölye Soruları için kademeli seçici:
 * Sınıf → Tema → Alt başlık → Çoklu zorluk.
 * Yalnızca alt başlık seçildiğinde o alt başlığın soru indeksini tembel yükler.
 */
export function mountMerkeziKademeli({ container, initial = {}, onChange }) {
  const state = {
    sinif: String(initial.sinif || ""),
    temaKod: String(initial.temaKod || ""),
    altKod: String(initial.altKod || ""),
    zorluklar: Array.isArray(initial.zorluklar) ? [...initial.zorluklar] : [],
    sorular: [],
    hamSorular: [],
    yukleniyor: false,
    hata: "",
    bosNeden: ""
  };
  let katalog = null;
  let loadSeq = 0;

  async function ensureKatalog() {
    if (!katalog) katalog = await katalogYukle();
    return katalog;
  }

  function emit() {
    onChange({
      ...state,
      sorular: soruFiltrele(state.hamSorular, { zorluklar: state.zorluklar })
    });
  }

  async function yukleAltBaslik() {
    const seq = ++loadSeq;
    state.hata = "";
    state.bosNeden = "";
    if (!state.altKod) {
      state.hamSorular = [];
      state.yukleniyor = false;
      emit();
      return;
    }
    state.yukleniyor = true;
    emit();
    try {
      const res = await altBaslikSorulariYukle(state.altKod);
      if (seq !== loadSeq) return;
      state.yukleniyor = false;
      if (!res.mevcut || !res.sorular.length) {
        state.hamSorular = [];
        state.bosNeden = "Bu alt başlık için henüz hazır soru eklenmedi.";
      } else {
        state.hamSorular = res.sorular.map(merkeziSoruyuUyarla).filter(Boolean);
      }
      emit();
    } catch (e) {
      if (seq !== loadSeq) return;
      state.yukleniyor = false;
      state.hamSorular = [];
      state.hata = e?.message || "Sorular yüklenemedi.";
      emit();
    }
  }

  async function render() {
    await ensureKatalog().catch(() => { katalog = { altBasliklar: {} }; });
    const siniflar = sinifListesi();
    const temalar = state.sinif ? temaListesi(state.sinif) : [];
    const altlar = state.temaKod ? altBaslikListesi(state.temaKod) : [];
    const sinifBos = state.sinif && !sinifIcerikVarMi(katalog, state.sinif);
    const temaBos = state.temaKod && !temaIcerikVarMi(katalog, state.temaKod);

    container.innerHTML = `<div class="mk-cascade">
      <div class="mk-cascade-row">
        <label class="mk-field"><span>Sınıf</span>
          <select class="mk-sel-sinif">
            <option value="">Sınıf seçin</option>
            ${siniflar.map(s => `<option value="${s.sinif}"${String(s.sinif) === state.sinif ? " selected" : ""}>${esc(s.ad)}</option>`).join("")}
          </select>
        </label>
        ${state.sinif ? `<label class="mk-field"><span>Tema</span>
          <select class="mk-sel-tema">
            <option value="">Tema seçin</option>
            ${temalar.map(t => `<option value="${esc(t.kod)}"${t.kod === state.temaKod ? " selected" : ""}>${esc(t.ad)}</option>`).join("")}
          </select>
        </label>` : ""}
        ${state.temaKod ? `<label class="mk-field"><span>Alt başlık</span>
          <select class="mk-sel-alt">
            <option value="">Alt başlık seçin</option>
            ${altlar.map(a => `<option value="${esc(a.kod)}"${a.kod === state.altKod ? " selected" : ""}>${esc(a.ad)}</option>`).join("")}
          </select>
        </label>` : ""}
      </div>
      ${state.altKod ? `<div class="mk-cascade-diff">${zorlukFiltreHTML(state.zorluklar)}</div>` : ""}
      ${sinifBos ? `<p class="mk-hint">Bu sınıf için henüz hazır soru paketi yayınlanmadı.</p>`
        : temaBos ? `<p class="mk-hint">Bu tema için henüz hazır soru paketi yayınlanmadı.</p>`
        : !state.sinif ? `<p class="mk-hint">Soruları görüntülemek için önce sınıf seçin.</p>`
        : !state.temaKod ? `<p class="mk-hint">Devam etmek için bir tema seçin.</p>`
        : !state.altKod ? `<p class="mk-hint">Soruları listelemek için bir alt başlık seçin.</p>` : ""}
    </div>`;

    container.querySelector(".mk-sel-sinif").onchange = e => {
      state.sinif = e.target.value;
      state.temaKod = "";
      state.altKod = "";
      state.hamSorular = [];
      render();
      emit();
    };
    const temaEl = container.querySelector(".mk-sel-tema");
    if (temaEl) temaEl.onchange = e => {
      state.temaKod = e.target.value;
      state.altKod = "";
      state.hamSorular = [];
      render();
      emit();
    };
    const altEl = container.querySelector(".mk-sel-alt");
    if (altEl) altEl.onchange = e => {
      state.altKod = e.target.value;
      render();
      yukleAltBaslik();
    };
    if (state.altKod) {
      zorlukFiltreBagla(container, state.zorluklar, next => {
        state.zorluklar = next;
        emit();
      });
    }
  }

  render().then(() => {
    if (state.altKod) yukleAltBaslik();
    else emit();
  });

  return {
    getState: () => ({ ...state }),
    getFiltered: () => soruFiltrele(state.hamSorular, { zorluklar: state.zorluklar })
  };
}

/**
 * Çarkıfelek, Milyoner, Çıkış Bileti gibi konu/havuz bazlı oyunlarda kullanılan birleşik kaynak + TYMM seçici.
 */
export function mountKaynakliHavuz({
  container,
  bank = [],
  initial = {},
  filterFn = null,
  onChange = () => {}
}) {
  const state = {
    kaynak: gecerliKaynak(initial.kaynak || "kisisel", true),
    sinif: String(initial.sinif || ""),
    tema: String(initial.tema || ""),
    kod: String(initial.kod || ""),
    zorluklar: Array.isArray(initial.zorluklar) ? [...initial.zorluklar] : [],
    merkeziHavuz: [],
    yukleniyor: false,
    hata: ""
  };
  let seq = 0;

  function kisiselSuz() {
    const zSet = new Set(state.zorluklar.map(gecerliZorluk).filter(Boolean));
    return bank.filter(q => {
      if (filterFn && !filterFn(q)) return false;
      const b = q.kod ? bul(q.kod) : null;
      if (state.kod && q.kod !== state.kod) return false;
      if (!state.kod && state.tema && b?.t?.id !== state.tema) return false;
      if (!state.kod && !state.tema && state.sinif && String(b?.g || "") !== state.sinif) return false;
      if (zSet.size && zSet.size < ZORLUKLAR.length && !zSet.has(gecerliZorluk(q.level))) return false;
      return true;
    });
  }

  function birlesikHavuz() {
    if (state.kaynak === "kisisel") return kisiselSuz();
    const merkezi = soruFiltrele(state.merkeziHavuz, { zorluklar: state.zorluklar });
    if (state.kaynak === "matatolye") return merkezi;
    const gorulen = new Set();
    const out = [];
    for (const q of [...kisiselSuz(), ...merkezi]) {
      if (!gorulen.has(q.id)) {
        gorulen.add(q.id);
        out.push(q);
      }
    }
    return out;
  }

  function emit() {
    const havuz = birlesikHavuz();
    const ozetEl = container.querySelector(".mk-pool-summary");
    if (ozetEl) {
      if (state.yukleniyor) ozetEl.textContent = "Merkezi sorular yükleniyor…";
      else if (state.hata) ozetEl.textContent = state.hata;
      else if (state.kaynak !== "kisisel" && !state.sinif && !havuz.length) {
        ozetEl.textContent = "MatAtölye Soruları için sınıf, tema ve alt başlık seçin.";
      } else {
        ozetEl.textContent = havuz.length ? `Uygun soru havuzu: ${havuz.length} soru` : "Bu seçimde uygun soru bulunamadı.";
      }
    }
    onChange({
      kaynak: state.kaynak,
      sinif: state.sinif,
      tema: state.tema,
      kod: state.kod,
      zorluklar: [...state.zorluklar],
      havuz,
      yukleniyor: state.yukleniyor
    });
  }

  async function merkeziYukle() {
    if (state.kaynak === "kisisel") {
      state.merkeziHavuz = [];
      state.yukleniyor = false;
      state.hata = "";
      emit();
      return;
    }
    // Alt başlık veya tema/sınıf seçiliyse tembel yükle; hiç seçim yapılmadıysa katalogdan yalnızca mevcut paketleri al
    const my = ++seq;
    state.yukleniyor = true;
    state.hata = "";
    emit();
    try {
      const list = await depoSorulariniYukle({
        sinif: state.sinif,
        tema: state.tema,
        kod: state.kod,
        zorluklar: []
      });
      if (my !== seq) return;
      state.merkeziHavuz = list;
      state.yukleniyor = false;
      emit();
    } catch (e) {
      if (my !== seq) return;
      state.merkeziHavuz = [];
      state.yukleniyor = false;
      state.hata = e?.message || "Merkezi sorular yüklenemedi.";
      emit();
    }
  }

  function render() {
    const siniflar = state.kaynak === "kisisel"
      ? Object.keys(KONU).map(g => ({ sinif: Number(g), ad: `${g}. Sınıf` }))
      : sinifListesi();
    const temalar = state.sinif ? (KONU[Number(state.sinif)] || []).map(t => ({ kod: t.id, ad: t.ad })) : [];
    const altlar = state.tema ? (bul(state.tema)?.t?.altlar || []).map(a => ({ kod: a.id, ad: a.ad })) : [];

    container.innerHTML = `<div class="mk-pool-wrap">
      <div class="mk-pool-head">
        <span class="mk-pool-lbl">Soru kaynağı</span>
        ${kaynakSeciciHTML(state.kaynak, { ikisiDahil: true })}
      </div>
      <div class="mk-cascade-row">
        <label class="mk-field"><span>Sınıf</span>
          <select class="mk-sel-sinif">
            <option value="">Tümü</option>
            ${siniflar.map(s => `<option value="${s.sinif}"${String(s.sinif) === state.sinif ? " selected" : ""}>${esc(s.ad)}</option>`).join("")}
          </select>
        </label>
        ${state.sinif ? `<label class="mk-field"><span>Tema</span>
          <select class="mk-sel-tema">
            <option value="">Tümü</option>
            ${temalar.map(t => `<option value="${esc(t.kod)}"${t.kod === state.tema ? " selected" : ""}>${esc(t.ad)}</option>`).join("")}
          </select>
        </label>` : ""}
        ${state.tema ? `<label class="mk-field"><span>Alt başlık</span>
          <select class="mk-sel-alt">
            <option value="">Tümü</option>
            ${altlar.map(a => `<option value="${esc(a.kod)}"${a.kod === state.kod ? " selected" : ""}>${esc(a.ad)}</option>`).join("")}
          </select>
        </label>` : ""}
      </div>
      <div class="mk-cascade-diff">${zorlukFiltreHTML(state.zorluklar)}</div>
      <p class="mk-pool-summary mu sm"></p>
    </div>`;

    kaynakSeciciBagla(container, next => {
      state.kaynak = gecerliKaynak(next, true);
      if (state.kaynak !== "kisisel" && state.sinif && !sinifListesi().some(s => String(s.sinif) === state.sinif)) {
        state.sinif = ""; state.tema = ""; state.kod = "";
      }
      render();
      merkeziYukle();
    });
    container.querySelector(".mk-sel-sinif").onchange = e => {
      state.sinif = e.target.value; state.tema = ""; state.kod = "";
      render(); merkeziYukle();
    };
    const temaEl = container.querySelector(".mk-sel-tema");
    if (temaEl) temaEl.onchange = e => {
      state.tema = e.target.value; state.kod = "";
      render(); merkeziYukle();
    };
    const altEl = container.querySelector(".mk-sel-alt");
    if (altEl) altEl.onchange = e => {
      state.kod = e.target.value;
      render(); merkeziYukle();
    };
    zorlukFiltreBagla(container, state.zorluklar, next => {
      state.zorluklar = next;
      emit();
    });
  }

  render();
  merkeziYukle();

  return {
    getState: () => ({ ...state }),
    getPool: () => birlesikHavuz()
  };
}

/**
 * Tekil soru seçimi modalı (Eşleştirme, Hafıza, Kaydırma, Tahtaya Yansıt, Canlı Ders).
 * Öğretmen "Soru Bankam" veya "MatAtölye Soruları" arasında geçiş yapabilir.
 */
export async function soruSecModal({
  fb,
  uid,
  E = esc,
  root = document.body,
  etiketFn = null,
  title = "Soru seç",
  onPick
}) {
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="mbox mk-modal-box">
    <div class="mk-modal-head">
      <h3>${E(title)}</h3>
      <button type="button" class="btn sm ghost" data-close>Kapat</button>
    </div>
    <div class="mk-modal-src">${kaynakSeciciHTML("kisisel", { ikisiDahil: false })}</div>
    <div class="mk-modal-filters"></div>
    <div class="mk-modal-list"><p class="mu sm">Yükleniyor…</p></div>
  </div>`;
  root.append(m);

  const close = () => m.remove();
  m.querySelector("[data-close]").onclick = close;
  m.onclick = e => { if (e.target === m) close(); };

  const filtersEl = m.querySelector(".mk-modal-filters");
  const listEl = m.querySelector(".mk-modal-list");
  let aktifKaynak = "kisisel";
  let kisiselBank = null;
  let kisiselTopic = "";
  let kisiselQuery = "";

  async function kisiselYukle() {
    if (kisiselBank === null) {
      listEl.innerHTML = `<p class="mu sm">Sorular yükleniyor…</p>`;
      kisiselBank = await fb.listQuestions(uid);
    }
    const topics = [...new Set(kisiselBank.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
    filtersEl.innerHTML = `<div class="mk-cascade-row">
      <label class="mk-field"><span>Konu</span>
        <select class="mk-k-topic"><option value="">Tümü</option>${topics.map(t => `<option value="${E(t)}"${t === kisiselTopic ? " selected" : ""}>${E(t)}</option>`).join("")}</select>
      </label>
      <label class="mk-field"><span>Ara</span>
        <input class="mk-k-q" type="search" value="${E(kisiselQuery)}" placeholder="Konu veya cevap ara…">
      </label>
    </div>`;

    const ciz = () => {
      const qLower = kisiselQuery.trim().toLocaleLowerCase("tr-TR");
      const filtered = kisiselBank.filter(q => {
        if (kisiselTopic && q.topic !== kisiselTopic) return false;
        if (qLower) {
          const metin = `${q.topic || ""} ${q.answer || ""} ${etiketFn && q.kod ? etiketFn(q.kod) : ""}`.toLocaleLowerCase("tr-TR");
          if (!metin.includes(qLower)) return false;
        }
        return true;
      });
      if (!filtered.length) {
        listEl.innerHTML = `<p class="mu sm">${kisiselBank.length ? "Bu filtrede soru bulunamadı." : "Kişisel soru bankanızda henüz soru yok."}</p>`;
        return;
      }
      listEl.innerHTML = `<div class="mk-pick-grid">${filtered.slice(0, 60).map(q => {
        const konuAd = (etiketFn && q.kod ? etiketFn(q.kod) : q.topic) || "Konusuz";
        return `<button type="button" class="mk-pick-card" data-qid="${E(q.id)}">
          <div class="mk-pick-img"><img src="${E(q.thumb || "")}" alt="" loading="lazy"></div>
          <div class="mk-pick-meta"><span>${E(konuAd)}</span>${q.answer ? `<b>${E(q.answer)}</b>` : ""}</div>
        </button>`;
      }).join("")}</div>${filtered.length > 60 ? `<p class="mu sm" style="margin-top:8px">İlk 60 soru gösteriliyor; daraltmak için konu seçin veya arama yapın.</p>` : ""}`;
      listEl.querySelectorAll("[data-qid]").forEach(btn => {
        btn.onclick = () => {
          const q = kisiselBank.find(x => x.id === btn.dataset.qid);
          close();
          if (q) onPick(q);
        };
      });
    };

    filtersEl.querySelector(".mk-k-topic").onchange = e => { kisiselTopic = e.target.value; ciz(); };
    filtersEl.querySelector(".mk-k-q").oninput = e => { kisiselQuery = e.target.value; ciz(); };
    ciz();
  }

  function merkeziGoster() {
    listEl.innerHTML = `<p class="mu sm">Soruları görüntülemek için sınıf, tema ve alt başlık seçin.</p>`;
    mountMerkeziKademeli({
      container: filtersEl,
      onChange: ({ sorular, yukleniyor, hata, bosNeden, altKod }) => {
        if (yukleniyor) {
          listEl.innerHTML = `<p class="mu sm">Sorular yükleniyor…</p>`;
          return;
        }
        if (hata) {
          listEl.innerHTML = `<p class="err">${E(hata)}</p>`;
          return;
        }
        if (!altKod) {
          listEl.innerHTML = `<p class="mu sm">Soruları görüntülemek için alt başlık seçin.</p>`;
          return;
        }
        if (!sorular.length) {
          listEl.innerHTML = `<p class="mu sm">${E(bosNeden || "Seçilen zorluk seviyelerinde soru bulunamadı.")}</p>`;
          return;
        }
        listEl.innerHTML = `<div class="mk-pick-grid">${sorular.slice(0, 60).map(q => `<button type="button" class="mk-pick-card" data-mid="${E(q.id)}">
          <div class="mk-pick-img"><img src="${E(q.gorselUrl)}" alt="" loading="lazy"></div>
          <div class="mk-pick-meta"><span>${E(q.altBaslik || q.tema)}</span>${q.zorluk ? `<b>${E(zorlukEtiketi(q.zorluk))}</b>` : ""}</div>
        </button>`).join("")}</div>`;
        listEl.querySelectorAll("[data-mid]").forEach(btn => {
          btn.onclick = () => {
            const q = sorular.find(x => x.id === btn.dataset.mid);
            close();
            if (q) onPick(q);
          };
        });
      }
    });
  }

  kaynakSeciciBagla(m.querySelector(".mk-modal-src"), next => {
    aktifKaynak = gecerliKaynak(next, false);
    if (aktifKaynak === "matatolye") merkeziGoster();
    else kisiselYukle();
  });

  await kisiselYukle();
}
