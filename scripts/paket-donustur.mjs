#!/usr/bin/env node
/**
 * MatAtölye · Geliştirici Soru Paketi Doğrulama ve Aktarım Aracı (CLI)
 *
 * Kullanım:
 *   node scripts/paket-donustur.mjs --girdi <paket.zip|klasor> [secenekler]
 *
 * Seçenekler:
 *   --girdi <yol>            Soru paketi ZIP dosyası veya açılmış klasör (icerik.json + WebP görselleri)
 *   --hedef <klasor>         Çıktı depo klasörü (varsayılan: soru-deposu)
 *   --gorsel-klasoru <yol>   WebP görselleri ayrı bir klasördeyse klasör yolu
 *   --gorsel-harita <json>   İsteğe bağlı { "MAT-...webp": "/mutlak/veya/goreli/dosya.webp" } eşleme dosyası
 *   --sadece-dogrula         Dosya yazmadan yalnızca doğrulama raporu üretir
 *   --ozel-izin              yayimlanabilir:false / private_reference paketlerin YALNIZCA
 *                            soru-deposu DIŞINDAKİ özel klasöre (örn. private-deposu) yazılmasına izin verir
 *   --surum-artir            Aynı soru ID'sinde içerik/görsel değişimi tespit edilirse soru sürümünü otomatik artırır
 *   --yardim                 Yardım metnini gösterir
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { KONU, bul } from "../konular.js";
import { slugifyTr, DEPO_SINIFLAR } from "../soru-depo.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJE_KOKU = path.resolve(__dirname, "..");
const ACIK_DEPO_YOLU = path.resolve(PROJE_KOKU, "soru-deposu");

const GECERLI_ZORLUK = new Set(["kolay", "orta", "zor"]);
const YASAK_ZORLUK_ADLARI = new Set(["sari", "sarı", "mavi", "pembe"]);
const GECERLI_SIKLAR = new Set(["A", "B", "C", "D", "E"]);

const ZORUNLU_SORU_ALANLARI = [
  "id",
  "sinif",
  "tema",
  "altBaslik",
  "ogrenmeCiktisi",
  "ogrenmeCiktisiKodu",
  "testKodu",
  "soruNo",
  "zorluk",
  "soruTuru",
  "dogruCevap",
  "soruGorseli",
  "soruPdfSayfa",
  "soruKoordinatlari",
  "cozumPdfSayfa",
  "cozum",
  "surum"
];

/** Önerilen kısa ASCII klasör adları (soru-deposu mimarisiyle birebir uyumlu). */
const OZEL_ALT_SLUG = new Map([
  ["ebob ve ekok", "ebob-ekok"]
]);

export function altBaslikSlug(altAd) {
  const norm = String(altAd || "").trim().toLocaleLowerCase("tr-TR");
  if (OZEL_ALT_SLUG.has(norm)) return OZEL_ALT_SLUG.get(norm);
  return slugifyTr(altAd);
}

/** Argüman ayrıştırıcı (sıfır dış bağımlılık). */
export function parseArgs(argv) {
  const opts = {
    girdi: "",
    hedef: "soru-deposu",
    gorselKlasoru: "",
    gorselHarita: "",
    sadeceDogrula: false,
    ozelIzin: false,
    surumArtir: false,
    yardim: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--yardim" || a === "-h") opts.yardim = true;
    else if (a === "--sadece-dogrula") opts.sadeceDogrula = true;
    else if (a === "--ozel-izin") opts.ozelIzin = true;
    else if (a === "--surum-artir") opts.surumArtir = true;
    else if (a === "--girdi" && argv[i + 1]) opts.girdi = argv[++i];
    else if (a === "--hedef" && argv[i + 1]) opts.hedef = argv[++i];
    else if (a === "--gorsel-klasoru" && argv[i + 1]) opts.gorselKlasoru = argv[++i];
    else if (a === "--gorsel-harita" && argv[i + 1]) opts.gorselHarita = argv[++i];
    else throw new Error(`Bilinmeyen veya eksik argüman: ${a}`);
  }
  return opts;
}

/** Verilen buffer'ın geçerli WebP (RIFF....WEBP) başlığına sahip olup olmadığını denetler. */
export function gecerliWebpMi(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return false;
  return (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  );
}

/** Kaçışlı para birimi '\$' karakterlerini yok sayarak $ ve $$ dengesini kontrol eder. */
export function latexDengeliMi(metin) {
  const s = String(metin || "");
  let i = 0;
  let mode = null; // null | "$" | "$$"
  while (i < s.length) {
    if (s[i] === "\\" && s[i + 1] === "$") {
      i += 2;
      continue;
    }
    if (s[i] === "$" && s[i + 1] === "$") {
      if (mode === null) mode = "$$";
      else if (mode === "$$") mode = null;
      else return false;
      i += 2;
      continue;
    }
    if (s[i] === "$") {
      if (mode === null) mode = "$";
      else if (mode === "$") mode = null;
      else return false;
      i += 1;
      continue;
    }
    i += 1;
  }
  return mode === null;
}

/** TYMM müfredatındaki (konular.js) eşleşen alt başlığı bulur. */
export function tymmAltBaslikBul(soru) {
  const sinif = Number(soru?.sinif);
  if (!DEPO_SINIFLAR.includes(sinif)) return null;

  // 1) ogrenmeCiktisiKodu "MAT.10.3.1" -> "10.3.1" üzerinden doğrudan eşleme
  const kodEslesme = String(soru?.ogrenmeCiktisiKodu || "").match(/(\d+\.\d+\.\d+)/);
  if (kodEslesme) {
    const info = bul(kodEslesme[1]);
    if (info && info.g === sinif && info.t && info.a) {
      return { sinif: info.g, tema: info.t, alt: info.a };
    }
  }

  // 2) Sınıf + tema adı + alt başlık adı üzerinden eşleme
  const temalar = KONU[sinif] || [];
  const hedefTema = slugifyTr(soru?.tema);
  const hedefAlt = slugifyTr(soru?.altBaslik);
  for (const t of temalar) {
    if (slugifyTr(t.ad) !== hedefTema) continue;
    for (const a of t.altlar) {
      if (slugifyTr(a.ad) === hedefAlt) {
        return { sinif, tema: t, alt: a };
      }
    }
  }
  return null;
}

function sha256(veri) {
  return crypto.createHash("sha256").update(veri).digest("hex").slice(0, 16);
}

/** Klasör içinde özyinelemeli olarak tüm dosyaları bulur. */
function dosyalariTopla(kokDir, sonuc = []) {
  if (!fs.existsSync(kokDir)) return sonuc;
  for (const entry of fs.readdirSync(kokDir, { withFileTypes: true })) {
    const tam = path.join(kokDir, entry.name);
    if (entry.isDirectory()) dosyalariTopla(tam, sonuc);
    else if (entry.isFile()) sonuc.push(tam);
  }
  return sonuc;
}

/** ZIP arşivini güvenli biçimde geçici klasöre açar (zip-slip korumalı). */
function zipAcGuvenli(zipYolu, geciciDir) {
  // Önce arşiv içeriğinde tehlikeli yol (.. veya mutlak yol) var mı denetle
  const liste = execFileSync("unzip", ["-Z1", zipYolu], { encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
  for (const ad of liste) {
    if (ad.startsWith("/") || ad.startsWith("\\") || ad.split(/[\\/]/).includes("..")) {
      throw new Error(`Güvensiz arşiv yolu reddedildi: ${ad}`);
    }
  }
  execFileSync("unzip", ["-q", "-o", zipYolu, "-d", geciciDir], { stdio: "pipe" });
}

/** Girdi klasörü veya ZIP'ten icerik.json ile WebP görsel haritasını çözümler. */
function girdiHazirla(opts, geciciDirler) {
  const girdiTam = path.resolve(opts.girdi);
  if (!fs.existsSync(girdiTam)) {
    throw new Error(`Girdi bulunamadı: ${girdiTam}`);
  }

  let calismaDir = girdiTam;
  if (fs.statSync(girdiTam).isFile()) {
    if (girdiTam.toLowerCase().endsWith(".zip")) {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "matatolye-paket-"));
      geciciDirler.push(tmp);
      zipAcGuvenli(girdiTam, tmp);
      calismaDir = tmp;
    } else if (girdiTam.toLowerCase().endsWith(".json")) {
      calismaDir = path.dirname(girdiTam);
    } else {
      throw new Error("Girdi bir .zip arşivi, klasör veya icerik.json dosyası olmalıdır.");
    }
  }

  // icerik.json dosyasını bul
  let icerikYolu = "";
  if (fs.statSync(girdiTam).isFile() && girdiTam.toLowerCase().endsWith(".json")) {
    icerikYolu = girdiTam;
  } else {
    const tumDosyalar = dosyalariTopla(calismaDir);
    icerikYolu =
      tumDosyalar.find(f => path.basename(f).toLowerCase() === "icerik.json") ||
      tumDosyalar.find(f => /^icerik[_-].*\.json$/i.test(path.basename(f))) ||
      "";
  }
  if (!icerikYolu || !fs.existsSync(icerikYolu)) {
    throw new Error("Paket içinde icerik.json dosyası bulunamadı.");
  }

  // WebP görsellerini topla
  const webpHarita = new Map(); // normalized basename -> absolute file path
  const haritaHedefYollari = new Set();

  // 1) İsteğe bağlı harita JSON'u
  if (opts.gorselHarita) {
    const haritaTam = path.resolve(opts.gorselHarita);
    const haritaObj = JSON.parse(fs.readFileSync(haritaTam, "utf8"));
    for (const [ad, dosyaYolu] of Object.entries(haritaObj)) {
      const cozulen = path.resolve(
        path.isAbsolute(dosyaYolu) ? dosyaYolu : path.resolve(path.dirname(haritaTam), dosyaYolu)
      );
      webpHarita.set(path.basename(ad), cozulen);
      haritaHedefYollari.add(cozulen);
    }
  }

  // 2) Ayrı görsel klasörü veya çalışma klasörü içinde Sorular-WebP.zip varsa aç
  const taranacakDirler = [];
  if (opts.gorselKlasoru) taranacakDirler.push(path.resolve(opts.gorselKlasoru));
  taranacakDirler.push(calismaDir);

  for (const dir of taranacakDirler) {
    const dosyalar = dosyalariTopla(dir);
    for (const f of dosyalar) {
      const tam = path.resolve(f);
      if (haritaHedefYollari.has(tam)) continue;
      const base = path.basename(tam);
      if (base.toLowerCase() === "sorular-webp.zip") {
        const tmpWebp = fs.mkdtempSync(path.join(os.tmpdir(), "matatolye-webp-"));
        geciciDirler.push(tmpWebp);
        zipAcGuvenli(tam, tmpWebp);
        for (const wf of dosyalariTopla(tmpWebp)) {
          if (wf.toLowerCase().endsWith(".webp") && !webpHarita.has(path.basename(wf))) {
            webpHarita.set(path.basename(wf), wf);
          }
        }
      } else if (base.toLowerCase().endsWith(".webp") && !webpHarita.has(base)) {
        webpHarita.set(base, tam);
      }
    }
  }

  return { icerikYolu, webpHarita };
}

/**
 * Paketi eksiksiz doğrular; hiçbir soru içeriğini, ID'sini, cevabını veya zorluğunu değiştirmez.
 */
export function paketiDogrula(veri, webpHarita) {
  const hatalar = [];
  const uyarilar = [];

  if (!veri || typeof veri !== "object") {
    return { gecerli: false, hatalar: ["icerik.json geçerli bir JSON nesnesi değil."], uyarilar };
  }

  const meta = veri.paketMeta;
  const sorular = veri.sorular;

  if (!meta || typeof meta !== "object") {
    hatalar.push("paketMeta alanı eksik.");
  }
  if (!Array.isArray(sorular) || sorular.length === 0) {
    hatalar.push("sorular dizisi eksik veya boş.");
    return { gecerli: false, hatalar, uyarilar };
  }

  if (meta?.soruSayisi !== undefined && Number(meta.soruSayisi) !== sorular.length) {
    hatalar.push(`paketMeta.soruSayisi (${meta.soruSayisi}) ile gerçek soru sayısı (${sorular.length}) uyuşmuyor.`);
  }

  const yayimlanabilir = meta?.yayimlanabilir === true;
  const statu = String(meta?.statu || (yayimlanabilir ? "published" : "private_reference"));

  const gorulenId = new Set();
  const kullanilanGorseller = new Set();
  const zorlukSayaci = { kolay: 0, orta: 0, zor: 0 };
  const altGruplar = new Map(); // altKod -> { sinif, tema, alt, sorular: [] }

  for (let i = 0; i < sorular.length; i++) {
    const s = sorular[i];
    const etiket = s?.id ? `[${s.id}]` : `[sıra ${i + 1}]`;

    if (!s || typeof s !== "object") {
      hatalar.push(`${etiket} Soru kaydı geçerli nesne değil.`);
      continue;
    }

    for (const alan of ZORUNLU_SORU_ALANLARI) {
      if (s[alan] === undefined || s[alan] === null || s[alan] === "") {
        hatalar.push(`${etiket} Zorunlu alan eksik: ${alan}`);
      }
    }

    const id = String(s.id || "").trim();
    if (!/^[A-Z0-9-]+$/.test(id)) {
      hatalar.push(`${etiket} Geçersiz soru kodu biçimi (yalnızca büyük ASCII harf, rakam ve tire): ${id}`);
    }
    if (gorulenId.has(id)) {
      hatalar.push(`${etiket} Tekrarlayan soru kodu: ${id}`);
    }
    gorulenId.add(id);

    const zorluk = String(s.zorluk || "").toLowerCase();
    if (YASAK_ZORLUK_ADLARI.has(zorluk) || !GECERLI_ZORLUK.has(zorluk)) {
      hatalar.push(`${etiket} Geçersiz zorluk değeri "${s.zorluk}" (yalnızca kolay, orta, zor olabilir).`);
    } else {
      zorlukSayaci[zorluk]++;
    }

    const cevap = String(s.dogruCevap || "").trim();
    if (String(s.soruTuru || "").toLowerCase() === "coktan" && !GECERLI_SIKLAR.has(cevap)) {
      hatalar.push(`${etiket} Çoktan seçmeli soru için geçersiz dogruCevap: "${cevap}"`);
    }

    if (!latexDengeliMi(s.cozum)) {
      hatalar.push(`${etiket} Çözüm metninde dengesiz $ / $$ sınırlayıcısı tespit edildi.`);
    }

    // TYMM müfredat eşleşmesi
    const tymm = tymmAltBaslikBul(s);
    if (!tymm) {
      hatalar.push(`${etiket} TYMM müfredatında (konular.js) eşleşmedi: ${s.sinif}. Sınıf / ${s.tema} / ${s.altBaslik} (${s.ogrenmeCiktisiKodu})`);
    }

    // WebP görsel kontrolü (benzersiz soru kodu / soruGorseli üzerinden)
    const gorselAd = path.basename(String(s.soruGorseli || "").trim());
    const beklenenAd = `${id}.webp`;
    if (gorselAd !== beklenenAd) {
      uyarilar.push(`${etiket} soruGorseli ("${gorselAd}") soru kodu ile ("${beklenenAd}") birebir aynı değil.`);
    }
    const gorselKaynak = webpHarita.get(gorselAd) || webpHarita.get(beklenenAd) || "";
    if (!gorselKaynak || !fs.existsSync(gorselKaynak)) {
      hatalar.push(`${etiket} WebP görseli bulunamadı: ${gorselAd}`);
    } else {
      const buf = fs.readFileSync(gorselKaynak);
      if (!gecerliWebpMi(buf)) {
        hatalar.push(`${etiket} Geçersiz veya bozuk WebP dosyası: ${gorselAd}`);
      } else {
        kullanilanGorseller.add(gorselAd);
      }
    }

    if (tymm) {
      const altKod = tymm.alt.id;
      if (!altGruplar.has(altKod)) {
        altGruplar.set(altKod, {
          sinif: tymm.sinif,
          tema: tymm.tema,
          alt: tymm.alt,
          sorular: []
        });
      }
      altGruplar.get(altKod).sorular.push({
        ham: s,
        gorselAd,
        gorselKaynak
      });
    }
  }

  // Eşleşmemiş yetim WebP dosyaları varsa uyar
  for (const ad of webpHarita.keys()) {
    if (!kullanilanGorseller.has(ad)) {
      uyarilar.push(`JSON kaydı olmayan ekstra WebP dosyası: ${ad}`);
    }
  }

  return {
    gecerli: hatalar.length === 0,
    hatalar,
    uyarilar,
    ozet: {
      paketAdi: String(meta?.paketAdi || ""),
      sinif: Number(meta?.sinif || 0),
      tema: String(meta?.tema || ""),
      statu,
      yayimlanabilir,
      surum: Number(meta?.surum || 1),
      toplamSoru: sorular.length,
      zorlukDagilimi: zorlukSayaci,
      altBasliklar: Array.from(altGruplar.entries()).map(([kod, g]) => ({
        kod,
        ad: g.alt.ad,
        sayi: g.sorular.length,
        kolay: g.sorular.filter(x => x.ham.zorluk === "kolay").length,
        orta: g.sorular.filter(x => x.ham.zorluk === "orta").length,
        zor: g.sorular.filter(x => x.ham.zorluk === "zor").length
      }))
    },
    altGruplar
  };
}

/** Doğrulanmış paketi hedef depo klasörüne yazar ve katalog.json dosyasını günceller. */
export function paketiAktar(dogrulama, hedefKok, { ozelIzin = false, surumArtir = false } = {}) {
  const { ozet, altGruplar } = dogrulama;
  const hedefTam = path.resolve(hedefKok);

  // Çift kilitli gizlilik koruması: yayimlanabilir:false veya private_reference paket ASLA açık soru-deposu'na yazılamaz!
  const ozelPaket = !ozet.yayimlanabilir || ozet.statu === "private_reference";
  const acikDepoIcindeMi =
    hedefTam === ACIK_DEPO_YOLU || hedefTam.startsWith(ACIK_DEPO_YOLU + path.sep);

  if (ozelPaket) {
    if (!ozelIzin) {
      throw new Error(
        `Yayın koruması: Bu paket yayimlanabilir:${ozet.yayimlanabilir} (statu: ${ozet.statu}). ` +
        `Açık soru deposuna aktarılamaz. Özel yerel test için --ozel-izin ve --hedef private-deposu kullanın.`
      );
    }
    if (acikDepoIcindeMi) {
      throw new Error(
        `Yayın koruması: yayimlanabilir:false veya private_reference paketler --ozel-izin verilse bile ` +
        `açık "${path.relative(PROJE_KOKU, ACIK_DEPO_YOLU)}" klasörüne yazılamaz.`
      );
    }
  }

  fs.mkdirSync(hedefTam, { recursive: true });

  const katalogYolu = path.join(hedefTam, "katalog.json");
  let katalog = {
    semaSurum: 1,
    surum: 1,
    guncelleme: new Date().toISOString().slice(0, 10),
    siniflar: DEPO_SINIFLAR.slice(),
    paketler: [],
    altBasliklar: {}
  };
  if (fs.existsSync(katalogYolu)) {
    katalog = JSON.parse(fs.readFileSync(katalogYolu, "utf8"));
    if (!Array.isArray(katalog.paketler)) katalog.paketler = [];
    if (!katalog.altBasliklar || typeof katalog.altBasliklar !== "object") katalog.altBasliklar = {};
  }

  const degisenSorular = [];

  for (const [altKod, grup] of altGruplar.entries()) {
    const temaSlug = slugifyTr(grup.tema.ad);
    const altSlug = altBaslikSlug(grup.alt.ad);
    const goreliYol = `${grup.sinif}/${temaSlug}/${altSlug}`;
    const altDir = path.join(hedefTam, goreliYol);
    const sorularDir = path.join(altDir, "sorular");
    const cozumlerDir = path.join(altDir, "cozumler");
    fs.mkdirSync(sorularDir, { recursive: true });
    fs.mkdirSync(cozumlerDir, { recursive: true });

    // Mevcut index/cozumler varsa sürüm devamlılığını koru
    const indexYolu = path.join(altDir, "index.json");
    const cozumYolu = path.join(cozumlerDir, "cozumler.json");
    const eskiSorular = new Map();
    const eskiCozumler = fs.existsSync(cozumYolu)
      ? (JSON.parse(fs.readFileSync(cozumYolu, "utf8")).cozumler || {})
      : {};
    if (fs.existsSync(indexYolu)) {
      const eskiIdx = JSON.parse(fs.readFileSync(indexYolu, "utf8"));
      for (const s of eskiIdx.sorular || []) {
        if (s?.id) eskiSorular.set(s.id, s);
      }
    }

    const yeniSorular = [];
    const yeniCozumler = { ...eskiCozumler };

    for (const { ham, gorselAd, gorselKaynak } of grup.sorular) {
      const hedefGorsel = path.join(sorularDir, gorselAd);
      const buf = fs.readFileSync(gorselKaynak);
      const gorselHash = sha256(buf);
      fs.writeFileSync(hedefGorsel, buf);

      let soruSurum = Number(ham.surum || 1);
      const onceki = eskiSorular.get(ham.id);
      const oncekiCozum = eskiCozumler[ham.id];
      if (onceki) {
        const icerikDegisti =
          (onceki.gorselHash && onceki.gorselHash !== gorselHash) ||
          (oncekiCozum && (oncekiCozum.dogruCevap !== ham.dogruCevap || oncekiCozum.cozum !== ham.cozum));
        if (icerikDegisti) {
          if (surumArtir) {
            soruSurum = Math.max(soruSurum, Number(onceki.surum || 1) + 1);
          }
          degisenSorular.push({ id: ham.id, yeniSurum: soruSurum });
        } else {
          soruSurum = Math.max(soruSurum, Number(onceki.surum || 1));
        }
      }

      // Hafif soru indeksi: çözüm ve doğru cevap metni BURADA tutulmaz (tembel yüklenir)
      yeniSorular.push({
        id: ham.id,
        sinif: Number(ham.sinif),
        tema: ham.tema,
        temaKod: grup.tema.id,
        altBaslik: ham.altBaslik,
        altBaslikKod: altKod,
        ogrenmeCiktisi: ham.ogrenmeCiktisi,
        ogrenmeCiktisiKodu: ham.ogrenmeCiktisiKodu,
        testKodu: ham.testKodu,
        soruNo: Number(ham.soruNo),
        zorluk: ham.zorluk,
        soruTuru: ham.soruTuru,
        soruGorseli: `sorular/${gorselAd}`,
        soruPdfSayfa: ham.soruPdfSayfa,
        soruKoordinatlari: ham.soruKoordinatlari,
        gorselHash,
        surum: soruSurum
      });

      yeniCozumler[ham.id] = {
        dogruCevap: ham.dogruCevap,
        cozum: ham.cozum,
        cozumPdfSayfa: ham.cozumPdfSayfa,
        surum: soruSurum
      };
    }

    const mevcutAltSurum = Number(katalog.altBasliklar[altKod]?.surum || 0);
    const yeniAltSurum = mevcutAltSurum > 0
      ? (degisenSorular.length && surumArtir ? mevcutAltSurum + 1 : Math.max(mevcutAltSurum, ozet.surum))
      : ozet.surum;

    fs.writeFileSync(
      indexYolu,
      JSON.stringify(
        {
          semaSurum: 1,
          surum: yeniAltSurum,
          sinif: grup.sinif,
          temaKod: grup.tema.id,
          tema: grup.tema.ad,
          altBaslikKod: altKod,
          altBaslik: grup.alt.ad,
          paketAdi: ozet.paketAdi,
          statu: ozet.statu,
          yayimlanabilir: ozet.yayimlanabilir,
          sorular: yeniSorular
        },
        null,
        2
      ) + "\n",
      "utf8"
    );

    fs.writeFileSync(
      cozumYolu,
      JSON.stringify(
        {
          semaSurum: 1,
          surum: yeniAltSurum,
          altBaslikKod: altKod,
          cozumler: yeniCozumler
        },
        null,
        2
      ) + "\n",
      "utf8"
    );

    // Katalogda yalnızca hafif yol ve sürüm bilgisi saklanır (soru kayıtları eklenmez)
    katalog.altBasliklar[altKod] = {
      sinif: grup.sinif,
      temaKod: grup.tema.id,
      tema: grup.tema.ad,
      altBaslik: grup.alt.ad,
      yol: goreliYol,
      index: `${goreliYol}/index.json`,
      cozumler: `${goreliYol}/cozumler/cozumler.json`,
      surum: yeniAltSurum
    };
  }

  // Paket kaydını güncelle (tekrarlı eklemeyi önle)
  const paketKaydi = {
    paketAdi: ozet.paketAdi,
    sinif: ozet.sinif,
    tema: ozet.tema,
    statu: ozet.statu,
    yayimlanabilir: ozet.yayimlanabilir,
    surum: ozet.surum,
    guncelleme: new Date().toISOString().slice(0, 10)
  };
  const eskiIdx = katalog.paketler.findIndex(p => p.paketAdi === ozet.paketAdi);
  if (eskiIdx >= 0) katalog.paketler[eskiIdx] = paketKaydi;
  else katalog.paketler.push(paketKaydi);

  katalog.guncelleme = new Date().toISOString().slice(0, 10);
  katalog.surum = Math.max(1, Number(katalog.surum || 1));

  fs.writeFileSync(katalogYolu, JSON.stringify(katalog, null, 2) + "\n", "utf8");

  return { hedefTam, katalogYolu, degisenSorular };
}

function yardimYazdir() {
  console.log(`MatAtölye Soru Paketi Doğrulama ve Aktarım Aracı

Kullanım:
  node scripts/paket-donustur.mjs --girdi <paket.zip|klasor> [seçenekler]

Seçenekler:
  --girdi <yol>            ZIP paketi veya icerik.json içeren klasör (zorunlu)
  --hedef <klasor>         Hedef depo klasörü (varsayılan: soru-deposu)
  --gorsel-klasoru <yol>   WebP görsellerinin bulunduğu ayrı klasör
  --gorsel-harita <json>   Dosya adı -> gerçek yol eşleme JSON dosyası
  --sadece-dogrula         Dosya yazmadan yalnızca doğrulama çalıştırır
  --ozel-izin              private_reference / yayimlanabilir:false paketleri özel hedefe yazmaya izin verir
  --surum-artir            İçeriği değişen mevcut soruların sürümünü otomatik artırır
  --yardim                 Bu yardım mesajını gösterir`);
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.yardim || !opts.girdi) {
    yardimYazdir();
    process.exit(opts.yardim ? 0 : 1);
  }

  const geciciDirler = [];
  try {
    const { icerikYolu, webpHarita } = girdiHazirla(opts, geciciDirler);
    const hamVeri = JSON.parse(fs.readFileSync(icerikYolu, "utf8"));
    const dogrulama = paketiDogrula(hamVeri, webpHarita);

    if (dogrulama.uyarilar.length) {
      console.warn(`Uyarılar (${dogrulama.uyarilar.length}):`);
      for (const u of dogrulama.uyarilar.slice(0, 20)) console.warn(`  - ${u}`);
    }

    if (!dogrulama.gecerli) {
      console.error(`Doğrulama BAŞARISIZ (${dogrulama.hatalar.length} hata):`);
      for (const h of dogrulama.hatalar.slice(0, 30)) console.error(`  - ${h}`);
      process.exit(1);
    }

    const { ozet } = dogrulama;
    console.log(`Paket doğrulandı: ${ozet.paketAdi}`);
    console.log(`  Sınıf/Tema: ${ozet.sinif}. Sınıf • ${ozet.tema} | Statü: ${ozet.statu} | Yayımlanabilir: ${ozet.yayimlanabilir}`);
    console.log(`  Toplam: ${ozet.toplamSoru} soru (kolay: ${ozet.zorlukDagilimi.kolay}, orta: ${ozet.zorlukDagilimi.orta}, zor: ${ozet.zorlukDagilimi.zor})`);
    for (const a of ozet.altBasliklar) {
      console.log(`  - ${a.kod} ${a.ad}: ${a.sayi} soru (kolay: ${a.kolay}, orta: ${a.orta}, zor: ${a.zor})`);
    }

    if (opts.sadeceDogrula) {
      console.log("Sadece doğrulama modu tamamlandı (dosya yazılmadı).");
      return;
    }

    const sonuc = paketiAktar(dogrulama, opts.hedef, {
      ozelIzin: opts.ozelIzin,
      surumArtir: opts.surumArtir
    });
    console.log(`Aktarım tamamlandı -> ${sonuc.hedefTam}`);
    if (sonuc.degisenSorular.length) {
      console.log(`Sürümü güncellenen soru sayısı: ${sonuc.degisenSorular.length}`);
    }
  } finally {
    for (const dir of geciciDirler) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(`Hata: ${err.message}`);
    process.exit(1);
  }
}
