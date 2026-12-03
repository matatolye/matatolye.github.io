// MatAtölye · TYMM (Türkiye Yüzyılı Maarif Modeli) matematik konu yapısı, 8–12. sınıf.
// Kaynak: tymm.meb.gov.tr öğretim programı sayfaları (tema → içerik çerçevesi). Aralık 2026'da alındı.
// Kimlikler: "sınıf.tema" ve "sınıf.tema.alt" (örn. "9.1", "9.1.2"). Yeni sürümde liste buradan güncellenir.
// Her alt başlığın yanındaki kelimeler, kesilen sorunun metninden konu önermek için kullanılır.

const T = (ad, altlar) => ({ ad, altlar });
const A = (ad, kel = "") => ({ ad, kel: kel.split(",").map(s => s.trim()).filter(Boolean) });

const RAW = {
  8: [
    T("Sayılar ve Nicelikler", [
      A("Gerçek Sayılar", "gerçek sayı"),
      A("Üslü İfadeler, Özellikleri ve İşlemler", "üslü,üssü,kuvvet,taban,bilimsel gösterim,^"),
      A("Kareköklü İfadeler", "karekök,kök,√,tam kare"),
      A("İrrasyonel Sayılar", "irrasyonel,rasyonel"),
      A("Gerçek Sayılar ve Sayı Aralıkları", "aralık,sayı doğrusu")]),
    T("Cebirsel Düşünme ve Değişimler", [
      A("Doğrusal Fonksiyonlar", "doğrusal fonksiyon"),
      A("Dik Koordinat Sistemi", "koordinat,apsis,ordinat,sıralı ikili"),
      A("Doğrusal İlişkiden Doğrusal Fonksiyonlara", "doğrusal ilişki,bağımlı değişken,bağımsız değişken"),
      A("Doğrusal Fonksiyonların Grafikleri", "grafik,eğim,doğrunun"),
      A("Doğrusal Fonksiyonlar ve Algoritma", "algoritma,akış şeması")]),
    T("Geometrik Şekiller", [
      A("Üçgende Açı-Kenar İlişkisi", "üçgen,açı,kenar,en uzun kenar"),
      A("Üçgen Eşitsizliği", "üçgen eşitsizliği,kenar uzunluğu,tam sayı değer"),
      A("Üçgenlerde Eşlik ve Benzerlik", "eş üçgen,benzer,benzerlik oranı,eşlik"),
      A("Pisagor Bağıntısı", "pisagor,dik üçgen,hipotenüs")]),
    T("Geometrik Nicelikler", [
      A("Dik Prizmalar", "prizma,küp,dikdörtgenler prizması"),
      A("Dikdörtgen Dik Piramit", "piramit"),
      A("Dik Dairesel Silindir ve Dik Dairesel Koninin Yüzey Açınımları", "açınım,koni,silindir"),
      A("Dik Dairesel Silindirin Yüzey Alanı ve Hacmi", "silindir,hacim,yüzey alanı")]),
    T("Dönüşüm", [A("Dik Koordinat Sisteminde Öteleme ve Yansıma Dönüşümü", "öteleme,yansıma,simetri,dönüşüm")]),
    T("İstatistiksel Araştırma Süreci", [A("Kategorik ve Nicel (Kesikli-Sürekli) Veri Dağılımları", "veri,grafik,histogram,ortalama,medyan,tepe değer,açıklık,tablo")]),
    T("Veriden Olasılığa", [A("Öznel, Deneysel ve Teorik Olasılık İlişkisi", "olasılık,zar,madeni para,torba,rastgele,deney")])
  ],
  9: [
    T("Sayılar", [
      A("Gerçek Sayıların Üslü ve Köklü Gösterimleri ile Yapılan İşlemler", "üslü,üssü,kuvvet,karekök,köklü,√,^"),
      A("Gerçek Sayı Aralıkları ve Küme Sembolleri", "aralık,kapalı aralık,açık aralık,kesişim,birleşim,küme,∩,∪"),
      A("Sayı Kümeleri ve İşlem Özellikleri", "doğal sayı,tam sayı,rasyonel,irrasyonel,sayı kümesi,değişme,birleşme,dağılma"),
      A("Gerçek Sayıların İşlem Özelliklerini Cebirsel Olarak İfade Etme", "cebirsel,özdeşlik,etkisiz eleman,ters eleman")]),
    T("Nicelikler ve Değişimler", [
      A("Doğrusal Fonksiyonlar ve Nitel Özellikleri", "doğrusal fonksiyon,eğim,artan,azalan,f(x),grafik"),
      A("Mutlak Değer Fonksiyonu ve Nitel Özellikleri", "mutlak değer,mutlak değerli"),
      A("Doğrusal Denklem ve Eşitsizlik Problemleri", "denklem,eşitsizlik,birinci dereceden,problem")]),
    T("Geometrik Şekiller", [A("Üçgende Açı ve Kenar Özellikleri", "üçgen,iç açı,dış açı,açıortay,kenar,ikizkenar,eşkenar,üçgen eşitsizliği")]),
    T("Eşlik ve Benzerlik", [
      A("Geometrik Dönüşümler", "öteleme,yansıma,dönme,dönüşüm,simetri"),
      A("Eşlik ve Benzerlik Koşulları", "eş üçgen,benzer üçgen,eşlik,benzerlik,açı-açı,kenar-açı-kenar"),
      A("Benzer Üçgenler Oluşturma", "benzerlik oranı,ölçek"),
      A("Tales, Öklid ve Pisagor Teoremleri", "tales,öklid,pisagor,dik üçgen,hipotenüs,paralel"),
      A("Eşlik ve Benzerlik Problemleri", "benzer,oran,gölge")]),
    T("Algoritma ve Bilişim", [
      A("Algoritma Temelli Problemler", "algoritma,akış şeması,adım,döngü,sözde kod"),
      A("Mantık Bağlaçları ve Niceleyiciler", "önerme,bağlaç,niceleyici,∀,∃,∧,∨"),
      A("Mantık Bağlaçlarının Algoritmik Problemlerde Kullanımı", "koşul,eğer,doğruluk değeri")]),
    T("İstatistiksel Araştırma Süreci", [
      A("Tek Nicel Değişkenli Veri Dağılımları", "histogram,nokta grafiği,kutu grafiği,medyan,ortalama,çeyrek,açıklık,standart sapma,veri"),
      A("Başkalarının Oluşturduğu Veri Dağılımlarını İnceleme", "yanlılık,yorum,araştırma sonucu,haber")]),
    T("Veriden Olasılığa", [
      A("Deneysel Olasılık", "deneysel,göreli sıklık,deney,tekrar"),
      A("Teorik Olasılık", "olasılık,zar,madeni para,torba,örnek uzay,olay")])
  ],
  10: [
    T("Geometrik Şekiller", [
      A("Dik Üçgende Trigonometrik Oranlar ve Özdeşlikler", "sinüs,kosinüs,tanjant,kotanjant,sin,cos,tan,cot,trigonometri"),
      A("Üçgende Yardımcı Elemanlar", "açıortay,kenarortay,yükseklik,ağırlık merkezi,diklik merkezi,iç teğet,çevrel"),
      A("Üçgenin Alanı", "alan,taban,yükseklik"),
      A("Sinüs ve Kosinüs Teoremleri", "sinüs teoremi,kosinüs teoremi")]),
    T("İstatistiksel Araştırma Süreci", [
      A("İki Kategorik Değişkenli Veriler", "iki yönlü tablo,kategorik,göreli sıklık,koşullu yüzde,ilişki"),
      A("Başkalarının Oluşturduğu İki Kategorik Değişkenli Verileri İnceleme", "ilişkili,neden-sonuç,yorum")]),
    T("Sayılar", [
      A("Asal Çarpanlar ve Bölenler", "asal,asal çarpan,bölen,pozitif bölen,tek bölen,çarpanlarına"),
      A("EBOB ve EKOK", "ebob,ekok,en büyük ortak bölen,en küçük ortak kat"),
      A("Bölünebilme", "bölünebilme,kalan,bölünür,kalanı")]),
    T("Nicelikler ve Değişimler", [
      A("Gerçek Sayılarda Fonksiyon Olma Şartları", "fonksiyon,tanım kümesi,görüntü kümesi,birebir,örten"),
      A("Karesel Fonksiyon ve Nitel Özellikleri", "karesel,parabol,x²,tepe noktası"),
      A("Karekök Fonksiyonu ve Nitel Özellikleri", "karekök fonksiyon,√x"),
      A("Rasyonel Fonksiyon ve Nitel Özellikleri", "rasyonel fonksiyon,1/x,asimptot"),
      A("Ters Fonksiyonlar", "ters fonksiyon,f⁻¹,f^-1"),
      A("Fonksiyonlarla Denklem ve Eşitsizlik Problemleri", "denklem,eşitsizlik,ikinci dereceden,kök")]),
    T("Sayma, Algoritma ve Bilişim", [
      A("Sayma Stratejileri", "sayma,permütasyon,kombinasyon,faktöriyel,kaç farklı,kaç yolla,toplama yoluyla,çarpma yoluyla"),
      A("Cebirsel ve Fonksiyonel İşlemlerin Algoritmik Yapısı", "algoritma,akış şeması")]),
    T("Analitik İnceleme", [
      A("Noktanın Analitik İncelenmesi", "iki nokta arasındaki uzaklık,orta nokta,koordinat,analitik"),
      A("Doğrunun Analitik İncelenmesi", "doğru denklemi,eğim,paralel,dik,y=mx")]),
    T("Veriden Olasılığa", [
      A("Koşullu Olasılık", "koşullu olasılık,olasılık,bağımsız olay"),
      A("Bayes Teoremi", "bayes")])
  ],
  11: [
    T("İstatistiksel Araştırma Süreci", [
      A("İki Nicel Değişkenli Veriler", "serpme,saçılım,korelasyon,doğrusal ilişki,regresyon"),
      A("Başkalarının Oluşturduğu İki Nicel Değişkenli Verileri İnceleme", "ilişkili,yorum")]),
    T("Geometrik Şekiller", [
      A("Dörtgenlerin Özellikleri", "dörtgen,köşegen"),
      A("Özel Dörtgenler Arasındaki İlişkiler", "paralelkenar,dikdörtgen,kare,eşkenar dörtgen,yamuk,deltoid"),
      A("Çokgenlerin Sınıflandırılması", "içbükey,dışbükey,çokgen"),
      A("Dışbükey Çokgenlerin Özellikleri", "düzgün çokgen,iç açılar toplamı,köşegen sayısı,altıgen,beşgen"),
      A("Çokgenlerle İlgili Problemler", "çokgen,alan,çevre")]),
    T("Nicelikler ve Değişimler", [
      A("Trigonometrik Fonksiyonlar ve Nitel Özellikleri", "sin,cos,tan,cot,periyot,birim çember,radyan"),
      A("Trigonometrik Denklem Problemleri", "trigonometrik denklem"),
      A("Üstel Fonksiyonlar ve Nitel Özellikleri", "üstel,a^x,büyüme,azalma"),
      A("Üstel Fonksiyonların Ters Fonksiyonları", "ters fonksiyon,logaritma"),
      A("Logaritmik Fonksiyonlar ve Nitel Özellikleri", "logaritma,log"),
      A("Üstel ve Logaritmik Denklem ve Eşitsizlik Problemleri", "log,üstel denklem,faiz,yarı ömür"),
      A("Fonksiyonların Bileşkesi", "bileşke,fog,gof,∘"),
      A("Fonksiyonlarda Dört İşlem", "f+g,f-g,f.g,f/g")])
  ],
  12: [
    T("Nicelikler ve Değişimler", [
      A("Aritmetik ve Geometrik Diziler", "aritmetik dizi,geometrik dizi,ortak fark,ortak çarpan,genel terim"),
      A("Gerçek Sayı Dizileri", "dizi,terim"),
      A("Doğrusal ve Karesel Fonksiyonlar ile Polinom Fonksiyonlar", "polinom"),
      A("Polinom Fonksiyonlar ve Nitel Özellikleri", "polinom,derece,katsayı,kök"),
      A("Polinom ve Rasyonel Fonksiyonlarla Denklem ve Eşitsizlik Problemleri", "polinom,rasyonel,eşitsizlik,işaret tablosu")]),
    T("Geometrik Şekiller", [
      A("Çemberin Elemanları", "çember,kiriş,kesen,teğet,çap,yay,yarıçap"),
      A("Çemberin Açı, Kiriş ve Teğet Özellikleri", "çevre açı,merkez açı,teğet,kiriş"),
      A("Çember ve Daire ile İlgili Problemler", "daire,alan,dilim,π")]),
    T("Geometrik Cisimler", [
      A("Dik Prizma ve Dik Dairesel Silindir", "prizma,silindir"),
      A("Dik Piramit, Dik Dairesel Koni ve Küre", "piramit,koni,küre"),
      A("Geometrik Cisimlerle İlgili Problemler", "hacim,yüzey alanı")]),
    T("Değişimin Matematiği", [
      A("Grafik Temsili Verilen Fonksiyonların Limiti", "limit,soldan,sağdan,grafik"),
      A("Cebirsel Temsili Verilen Fonksiyonların Limiti", "limit,lim"),
      A("Limitte Belirsizlik Durumları", "belirsizlik,0/0,∞/∞"),
      A("Fonksiyonların Sürekliliği", "süreklilik,sürekli"),
      A("Fonksiyonların Türevi", "türev,değişim oranı,f'(x)"),
      A("Türevin Olmadığı Noktalar", "türevli değil,kırılma"),
      A("Fonksiyonel İşlemlerin Türevi", "çarpımın türevi,bölümün türevi,zincir kuralı"),
      A("Türevin Geometrik Yorumu", "teğet doğru,artan,azalan,ekstremum"),
      A("Türev Uygulamaları", "maksimum,minimum,en büyük,en küçük,optimizasyon")]),
    T("Hazır Veriler Üzerinde Çalışma", [A("Toplumsal ve Bilimsel Durumlara İlişkin Hazır Veriler", "hazır veri,istatistik,tüik,grafik")])
  ]
};

/** Sınıf listesi ve ağaç: KONU[sınıf] = [{id, ad, altlar:[{id, ad, kel}]}] */
export const SINIFLAR = Object.keys(RAW).map(Number);
export const KONU = Object.fromEntries(SINIFLAR.map(g => [g, RAW[g].map((t, ti) => ({
  id: `${g}.${ti + 1}`, ad: t.ad, altlar: t.altlar.map((a, ai) => ({ id: `${g}.${ti + 1}.${ai + 1}`, ad: a.ad, kel: a.kel }))
}))]));
const IDX = {};
SINIFLAR.forEach(g => KONU[g].forEach(t => { IDX[t.id] = { g, t }; t.altlar.forEach(a => IDX[a.id] = { g, t, a }); }));

/** Kimlikten bilgi: {g, t, a} */
export const bul = id => IDX[id] || null;
/** Kısa etiket: "9 · Sayılar › Sayı Kümeleri…" */
export function etiket(id, kisa) {
  const x = bul(id); if (!x) return "";
  return kisa ? (x.a ? x.a.ad : x.t.ad) : `${x.g}. sınıf · ${x.t.ad}${x.a ? " › " + x.a.ad : ""}`;
}

/** Metinden konu önerisi: en çok anahtar kelime eşleşen 3 alt başlık. sınıf verilirse önce o sınıf. */
export function oner(metin, sinif) {
  const s = " " + String(metin || "").toLocaleLowerCase("tr-TR").replace(/\s+/g, " ") + " ";
  if (s.trim().length < 4) return [];
  const L = "a-zçğıöşüâîû0-9";
  const has = k => k.length <= 3 && /^[a-zçğıöşü]+$/.test(k) ? new RegExp(`(^|[^${L}])${k}([^a-zçğıöşü]|$)`).test(s) : s.includes(k); // kısa kelimeler tam kelime olarak
  const out = [];
  for (const g of SINIFLAR) for (const t of KONU[g]) for (const a of t.altlar) {
    let p = 0;
    for (const k of a.kel) {
      let kk = k.toLocaleLowerCase("tr-TR");
      if (kk.length > 4 && /[kt]$/.test(kk) && !kk.includes(" ")) kk = kk.slice(0, -1); // ünsüz yumuşaması: olasılık → olasılığı
      if (has(kk)) p += kk.length > 6 ? 2 : 1;
    }
    if (p) out.push({ id: a.id, p: p + (sinif && +sinif === g ? 1.5 : 0) });
  }
  return out.sort((x, y) => y.p - x.p).slice(0, 3).map(x => x.id);
}

/** Üç kademeli seçici (sınıf → tema → alt başlık). st = {g, t, a}; değişince cb(st) */
export function seciciHTML(st, pre = "k") {
  const opt = (v, txt, sel) => `<option value="${v}" ${sel ? "selected" : ""}>${txt}</option>`;
  const temalar = st.g ? KONU[st.g] || [] : [], tema = temalar.find(t => t.id === st.t), altlar = tema ? tema.altlar : [];
  return `<div class=ksec>
    <label>Sınıf<select id=${pre}_g>${opt("", "—", !st.g)}${SINIFLAR.map(g => opt(g, g + ". sınıf", +st.g === g)).join("")}</select></label>
    <label>Tema<select id=${pre}_t ${st.g ? "" : "disabled"}>${opt("", st.g ? "Tema seç" : "—", !st.t)}${temalar.map((t, i) => opt(t.id, `${i + 1}. ${t.ad}`, st.t === t.id)).join("")}</select></label>
    <label>Alt başlık<select id=${pre}_a ${st.t ? "" : "disabled"}>${opt("", st.t ? "Alt başlık seç" : "—", !st.a)}${altlar.map(a => opt(a.id, a.ad, st.a === a.id)).join("")}</select></label></div>`;
}
export function seciciBagla(root, st, cb, pre = "k") {
  const q = s => root.querySelector("#" + pre + "_" + s);
  q("g").onchange = e => { st.g = e.target.value ? +e.target.value : ""; st.t = ""; st.a = ""; cb(st, true); };
  q("t").onchange = e => { st.t = e.target.value; st.a = ""; cb(st, true); };
  q("a").onchange = e => { st.a = e.target.value; cb(st, false); };
}
/** Bir alt başlık ya da tema kimliğinden seçici durumu */
export const durum = id => { const x = bul(id); return x ? { g: x.g, t: x.t.id, a: x.a ? x.a.id : "" } : { g: "", t: "", a: "" }; };
