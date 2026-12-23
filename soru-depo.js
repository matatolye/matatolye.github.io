// MatAtölye · Merkezi Soru Deposu (MatAtölye Soruları) veri katmanı.
// Yayımlanmış statik içerikleri GitHub Pages üzerinden tembel yükler; Firebase kotası tüketmez.
import { KONU, bul } from "./konular.js";
import { memo } from "./perf.js";

export const DEPO_SINIFLAR = [9, 10, 11, 12];
export const SAYFA_BOYUTU = 12;

export const ZORLUKLAR = [
  { kod: "kolay", ad: "Kolay" },
  { kod: "orta", ad: "Orta" },
  { kod: "zor", ad: "Zor" }
];

const ZORLUK_AD = Object.fromEntries(ZORLUKLAR.map(z => [z.kod, z.ad]));
const GECERLI_ZORLUK = new Set(ZORLUKLAR.map(z => z.kod));
const SECIM_KEY = "matatolye:depo-secim";

let tabanYol = "soru-deposu";
let fetchImpl = (...args) => fetch(...args);

const katalogCache = memo({ maxEntries: 4 });
const indexCache = memo({ maxEntries: 48 });
const cozumCache = memo({ maxEntries: 24 });
const gorunumDurumu = new Map();
const seciliSorular = new Map();

/** Türkçe başlığı tutarlı ASCII klasör adına dönüştürür. */
export function slugifyTr(metin) {
  return String(metin || "")
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .replace(/Ğ/g, "g")
    .replace(/ğ/g, "g")
    .replace(/Ü/g, "u")
    .replace(/ü/g, "u")
    .replace(/Ş/g, "s")
    .replace(/ş/g, "s")
    .replace(/Ö/g, "o")
    .replace(/ö/g, "o")
    .replace(/Ç/g, "c")
    .replace(/ç/g, "c")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function zorlukEtiketi(kod) {
  return ZORLUK_AD[String(kod || "").toLowerCase()] || "";
}

export function gecerliZorluk(kod) {
  const k = String(kod || "").toLowerCase();
  return GECERLI_ZORLUK.has(k) ? k : "";
}

export function depoTabanYolu() {
  return tabanYol;
}

/** Yalnızca test ve yerel geliştirme ortamı için taban yol / fetch ayarı. */
export function _depoYapilandir({ base, fetcher } = {}) {
  if (typeof base === "string" && base.trim()) tabanYol = base.replace(/\/+$/, "");
  if (typeof fetcher === "function") fetchImpl = fetcher;
  depoOnbellekTemizle();
}

export function depoOnbellekTemizle() {
  katalogCache.clear();
  indexCache.clear();
  cozumCache.clear();
}

function birlestir(yollar) {
  return yollar
    .filter(Boolean)
    .map((p, i) => (i === 0 ? String(p).replace(/\/+$/, "") : String(p).replace(/^\/+|\/+$/g, "")))
    .join("/");
}

async function jsonGetir(url) {
  const res = await fetchImpl(url, { headers: { Accept: "application/json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`İçerik yüklenemedi (${res.status})`);
  return res.json();
}

/** Merkezi katalog dosyasını yalnızca gerektiğinde yükler ve bellekte tutar. */
export async function katalogYukle(force = false) {
  const key = `${tabanYol}:katalog`;
  if (force) katalogCache.delete(key);
  return katalogCache.read(key, async () => {
    const raw = await jsonGetir(birlestir([tabanYol, "katalog.json"]));
    if (!raw || typeof raw !== "object") {
      return { semaSurum: 1, surum: 1, siniflar: DEPO_SINIFLAR, paketler: [], altBasliklar: {} };
    }
    return {
      semaSurum: Number(raw.semaSurum) || 1,
      surum: Number(raw.surum) || 1,
      guncelleme: String(raw.guncelleme || ""),
      siniflar: Array.isArray(raw.siniflar) && raw.siniflar.length ? raw.siniflar.map(Number) : DEPO_SINIFLAR,
      paketler: Array.isArray(raw.paketler) ? raw.paketler : [],
      altBasliklar: raw.altBasliklar && typeof raw.altBasliklar === "object" ? raw.altBasliklar : {}
    };
  });
}

/** TYMM müfredatındaki sınıfları (9–12) döndürür. */
export function sinifListesi() {
  return DEPO_SINIFLAR.filter(g => Array.isArray(KONU[g])).map(g => ({
    sinif: g,
    ad: `${g}. Sınıf`
  }));
}

/** Seçilen sınıfın TYMM temalarını döndürür. */
export function temaListesi(sinif) {
  const g = Number(sinif);
  if (!DEPO_SINIFLAR.includes(g)) return [];
  return (KONU[g] || []).map(t => ({
    kod: t.id,
    sinif: g,
    ad: t.ad,
    slug: slugifyTr(t.ad),
    altBaslikSayisi: t.altlar.length
  }));
}

/** Seçilen temanın TYMM alt başlıklarını döndürür. */
export function altBaslikListesi(temaKod) {
  const info = bul(temaKod);
  if (!info || !DEPO_SINIFLAR.includes(info.g) || !info.t) return [];
  return info.t.altlar.map(a => ({
    kod: a.id,
    sinif: info.g,
    temaKod: info.t.id,
    temaAd: info.t.ad,
    ad: a.ad,
    slug: slugifyTr(a.ad)
  }));
}

/** Bir sınıf, tema veya alt başlıkta yayımlanmış paket kaydı olup olmadığını kontrol eder. */
export function sinifIcerikVarMi(katalog, sinif) {
  const g = Number(sinif);
  const altlar = katalog?.altBasliklar || {};
  return Object.values(altlar).some(entry => Number(entry?.sinif) === g);
}

export function temaIcerikVarMi(katalog, temaKod) {
  const altlar = katalog?.altBasliklar || {};
  return Object.values(altlar).some(entry => entry?.temaKod === temaKod);
}

export function altBaslikKaydi(katalog, altKod) {
  const entry = katalog?.altBasliklar?.[altKod];
  return entry && typeof entry === "object" ? entry : null;
}

/** Soru kaydının tam görsel yolunu çözümler. */
export function soruGorselUrl(soru, altEntry) {
  const dosya = String(soru?.soruGorseli || "").trim();
  if (!dosya) return "";
  if (/^(https?:|data:|\/)/i.test(dosya)) return dosya;
  const yol = altEntry?.yol ? birlestir([tabanYol, altEntry.yol, dosya]) : birlestir([tabanYol, dosya]);
  const surum = Number(soru?.surum || altEntry?.surum || 1);
  return surum > 1 ? `${yol}?v=${surum}` : yol;
}

function soruyuNormalizeEt(raw, altKod, altEntry) {
  const info = bul(altKod);
  const id = String(raw?.id || "").trim();
  const zorluk = gecerliZorluk(raw?.zorluk);
  return {
    id,
    kaynak: "matatolye",
    sinif: Number(raw?.sinif || info?.g || altEntry?.sinif || 0),
    tema: String(raw?.tema || info?.t?.ad || altEntry?.tema || ""),
    temaKod: String(raw?.temaKod || info?.t?.id || altEntry?.temaKod || ""),
    altBaslik: String(raw?.altBaslik || info?.a?.ad || altEntry?.altBaslik || ""),
    altBaslikKod: altKod,
    konuId: altKod,
    ogrenmeCiktisi: String(raw?.ogrenmeCiktisi || ""),
    ogrenmeCiktisiKodu: String(raw?.ogrenmeCiktisiKodu || ""),
    testKodu: String(raw?.testKodu || ""),
    soruNo: Number(raw?.soruNo || 0),
    zorluk,
    soruTuru: String(raw?.soruTuru || "coktan_secmeli"),
    soruGorseli: String(raw?.soruGorseli || ""),
    gorselUrl: soruGorselUrl(raw, altEntry),
    surum: Number(raw?.surum || altEntry?.surum || 1)
  };
}

/** Yalnızca seçilen alt başlığın hafif soru indeksini yükler (çözüm metinleri hariç). */
export async function altBaslikSorulariYukle(altKod) {
  const katalog = await katalogYukle();
  const entry = altBaslikKaydi(katalog, altKod);
  if (!entry || !entry.index) {
    return { mevcut: false, entry: null, sorular: [], surum: 0 };
  }
  const key = `${tabanYol}:idx:${altKod}:v${entry.surum || 1}`;
  return indexCache.read(key, async () => {
    const url = birlestir([tabanYol, entry.index]);
    const data = await jsonGetir(url);
    if (!data || !Array.isArray(data.sorular)) {
      return { mevcut: false, entry, sorular: [], surum: Number(entry.surum || 1) };
    }
    const sorular = data.sorular
      .filter(s => s && typeof s.id === "string" && s.id.trim())
      .map(s => soruyuNormalizeEt(s, altKod, entry));
    return {
      mevcut: sorular.length > 0,
      entry,
      sorular,
      surum: Number(data.surum || entry.surum || 1)
    };
  });
}

/** Çözümler yalnızca öğretmen "Doğru Cevabı Göster" veya "Ayrıntılı Çözümü Göster" dediğinde indirilir. */
export async function altBaslikCozumleriYukle(altKod) {
  const katalog = await katalogYukle();
  const entry = altBaslikKaydi(katalog, altKod);
  if (!entry || !entry.cozumler) return {};
  const key = `${tabanYol}:czm:${altKod}:v${entry.surum || 1}`;
  return cozumCache.read(key, async () => {
    const url = birlestir([tabanYol, entry.cozumler]);
    const data = await jsonGetir(url);
    if (!data || typeof data !== "object") return {};
    if (data.cozumler && typeof data.cozumler === "object") return data.cozumler;
    return {};
  });
}

export async function soruCozumGetir(altKod, soruId) {
  const harita = await altBaslikCozumleriYukle(altKod);
  const kayit = harita?.[soruId];
  if (!kayit || typeof kayit !== "object") return null;
  return {
    dogruCevap: String(kayit.dogruCevap || "").trim(),
    cozum: String(kayit.cozum || "").trim(),
    surum: Number(kayit.surum || 1)
  };
}

/** Çoklu zorluk filtresi: zorluklar boşsa tüm soruları döndürür. */
export function soruFiltrele(sorular, { zorluklar = [] } = {}) {
  if (!Array.isArray(sorular)) return [];
  const aktif = new Set(
    (Array.isArray(zorluklar) ? zorluklar : [zorluklar])
      .map(gecerliZorluk)
      .filter(Boolean)
  );
  if (!aktif.size || aktif.size === ZORLUKLAR.length) return sorular.slice();
  return sorular.filter(s => aktif.has(s.zorluk));
}

/**
 * İleride zorluk dağılımına göre otomatik test oluşturma için hazırlanan altyapı yardımcısı.
 * Şu an arayüzde otomatik test oluşturma çalıştırılmaz.
 */
export function zorlukGruplari(sorular) {
  const gruplar = { kolay: [], orta: [], zor: [] };
  for (const s of sorular || []) {
    if (gruplar[s.zorluk]) gruplar[s.zorluk].push(s);
  }
  return gruplar;
}

/* ---------- Gezinme durumu ve kaydırma konumu ---------- */
export function depoGorunumAl(anahtar) {
  return gorunumDurumu.get(anahtar) || { zorluklar: [], gosterilen: SAYFA_BOYUTU, scrollY: 0 };
}

export function depoGorunumKaydet(anahtar, parca) {
  const mevcut = depoGorunumAl(anahtar);
  gorunumDurumu.set(anahtar, { ...mevcut, ...parca });
}

/* ---------- Hafif merkezi soru seçimi (yalnızca referans) ---------- */
function secimiDepodanYukle() {
  if (seciliSorular.size) return;
  try {
    const raw = globalThis.sessionStorage?.getItem(SECIM_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (item?.id) seciliSorular.set(item.id, item);
      }
    }
  } catch { /* sessionStorage kapalı olabilir */ }
}

function secimiDepoyaYaz() {
  try {
    globalThis.sessionStorage?.setItem(SECIM_KEY, JSON.stringify(Array.from(seciliSorular.values())));
  } catch { /* yoksay */ }
}

export function seciliSorularAl() {
  secimiDepodanYukle();
  return Array.from(seciliSorular.values());
}

export function seciliSoruVarMi(id) {
  secimiDepodanYukle();
  return seciliSorular.has(id);
}

export function seciliSoruToggle(soru) {
  secimiDepodanYukle();
  if (!soru?.id) return false;
  if (seciliSorular.has(soru.id)) {
    seciliSorular.delete(soru.id);
    secimiDepoyaYaz();
    return false;
  }
  // Kişisel bankaya görsel kopyalanmaz; yalnızca kalıcı merkezi referans tutulur.
  seciliSorular.set(soru.id, {
    id: soru.id,
    kaynak: "matatolye",
    sinif: soru.sinif,
    tema: soru.tema,
    temaKod: soru.temaKod,
    altBaslik: soru.altBaslik,
    altBaslikKod: soru.altBaslikKod,
    konuId: soru.konuId || soru.altBaslikKod,
    zorluk: soru.zorluk,
    gorselUrl: soru.gorselUrl,
    surum: soru.surum || 1
  });
  secimiDepoyaYaz();
  return true;
}

export function seciliSorulariTemizle() {
  seciliSorular.clear();
  secimiDepoyaYaz();
}
