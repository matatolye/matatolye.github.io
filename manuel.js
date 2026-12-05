// MatAtölye · Elle soru girişi: öğretmen soruyu yazar, sistem onu bir görsele çevirir.
// Görsel, kesilen sorularla aynı biçimde saklanır; böylece banka, test, yarışma ve ödev değişmeden çalışır.
import { encode, thumb } from "./pdfmotor.js";
import { seciciHTML, seciciBagla, etiket } from "./konular.js";

export const TURLER = { coktan: "Çoktan seçmeli", dy: "Doğru / Yanlış", bosluk: "Boşluk doldurma", acik: "Açık uçlu" };
const SEV = ["A", "B", "C", "D", "E"];
const FS = 34, LH = 46, P = 50, W = 1000;

function sar(g, metin, maxW) {
  const satirlar = [];
  for (const paragraf of String(metin).split("\n")) {
    let s = "";
    for (const k of paragraf.split(/\s+/).filter(Boolean)) {
      const t = s ? s + " " + k : k;
      if (g.measureText(t).width > maxW && s) { satirlar.push(s); s = k; } else s = t;
    }
    satirlar.push(s);
  }
  return satirlar;
}

// Aynı yerleşim hem ölçüm (ciz=false) hem çizim (ciz=true) için kullanılır; yükseklik buradan çıkar
function yerlesim(x, d, ciz) {
  const maxW = W - 2 * P;
  let y = P;
  const yaz = (t, dx = P) => { if (ciz) x.fillText(t, dx, y); };
  x.font = `${FS}px Arial, sans-serif`;
  for (const l of sar(x, d.metin, maxW)) { yaz(l); y += LH; }
  y += 30;
  if (d.tur === "coktan") {
    d.secenekler.forEach((s, i) => {
      for (const l of sar(x, `${SEV[i]}) ${s}`, maxW - 20)) { yaz(l, P + 20); y += LH; }
      y += 14;
    });
  } else if (d.tur === "dy") {
    yaz("D) Doğru"); y += LH; yaz("Y) Yanlış"); y += LH + 20;
  } else if (d.tur === "bosluk") {
    yaz("Cevap: ____________________________"); y += LH + 20;
  } else if (d.tur === "acik") {
    if (ciz) x.strokeRect(P, y, maxW, 200);
    y += 220;
  }
  return y + P;
}

/** Soru metni ve şıklarından sorunun görselini (canvas) çizer. */
export function soruCiz(d) {
  const olc = document.createElement("canvas").getContext("2d");
  const h = Math.ceil(yerlesim(olc, d, false));
  const c = document.createElement("canvas");
  c.width = W; c.height = Math.max(h, 200);
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, c.height);
  x.fillStyle = "#111"; x.font = `${FS}px Arial, sans-serif`; x.textBaseline = "top";
  if (d.tur === "acik") x.lineWidth = 2;
  yerlesim(x, d, true);
  return c;
}

/**
 * Elle soru formu. Kaydedilince { id, tur, answer, thumb, w, h, ... } döner; iptalde null.
 * opts.st: {g, t, a} başlangıç konusu. Bankaya kaydetme kutusu işaretsizse soru yalnızca bu oturumda kalır (tmp: true).
 */
export function manuelForm(ctx, opts = {}) {
  const { E, toast, fb, uid, msg } = ctx;
  const st = Object.assign({ g: "", t: "", a: "" }, opts.st || {});
  return new Promise(resolve => {
    const m = document.createElement("div");
    m.className = "modal"; document.body.append(m);
    const kapat = v => { m.remove(); resolve(v); };
    m.innerHTML = `<div class="mbox big"><div class=row><h3>✍️ Elle soru ekle</h3><button class="btn ghost" id=mx>Vazgeç</button></div>
      <label>Soru türü<select id=mt>${Object.entries(TURLER).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label>
      <label>Soru metni<textarea id=mm rows=4 placeholder="Soruyu buraya yaz"></textarea></label>
      <div id=mcev></div>
      <div class=mkonu><div class="fl">Konu <span class="mu sm">(isteğe bağlı)</span></div><div id=mk>${seciciHTML(st, "mn")}</div></div>
      <label>Zorluk<select id=mlv><option value="">Belirtme</option><option value=kolay>Kolay</option><option value=orta>Orta</option><option value=zor>Zor</option></select></label>
      <label class=check><input type=checkbox id=mbk checked> <span>Bankaya da kaydet (sonra testte ve ödevde de kullanılır)</span></label>
      <p class="mu sm" id=mhata></p>
      <div class=row><span></span><button class="btn primary" id=mok>Soruyu ekle</button></div></div>`;
    const tur = () => m.querySelector("#mt").value;
    function cevapAlani() {
      const t = tur(), k = m.querySelector("#mcev");
      if (t === "coktan") k.innerHTML = `<div class=mcoktan>${SEV.map((h, i) => `<label>${h} şıkkı<input data-sik="${i}" maxlength=160 placeholder="${i < 4 ? "Zorunlu" : "İsteğe bağlı"}"></label>`).join("")}</div>
        <label>Doğru şık<select id=mdog>${SEV.map(h => `<option value="${h}">${h}</option>`).join("")}</select></label>`;
      else if (t === "dy") k.innerHTML = `<label>Doğru cevap<select id=mdog><option value="D">Doğru</option><option value="Y">Yanlış</option></select></label>`;
      else if (t === "bosluk") k.innerHTML = `<label>Doğru cevap<input id=mdog maxlength=60 placeholder="Örn. 5"></label>`;
      else k.innerHTML = `<label>Model cevap <span class="mu sm">(isteğe bağlı; öğrenci cevabı bununla karşılaştırılır)</span><input id=mdog maxlength=120 placeholder="Örn. 5"></label>`;
    }
    cevapAlani();
    m.querySelector("#mt").onchange = cevapAlani;
    const bindK = () => seciciBagla(m, st, () => { m.querySelector("#mk").innerHTML = seciciHTML(st, "mn"); bindK(); }, "mn");
    bindK();
    m.querySelector("#mx").onclick = () => kapat(null);
    m.querySelector("#mok").onclick = async () => {
      const hata = m.querySelector("#mhata"), t = tur();
      const metin = m.querySelector("#mm").value.trim();
      const secenekler = t === "coktan" ? [...m.querySelectorAll("[data-sik]")].map(i => i.value.trim()) : [];
      let answer = (m.querySelector("#mdog")?.value || "").trim();
      if (!metin) return hata.textContent = "Soru metnini yaz.";
      if (t === "coktan") {
        if (secenekler.slice(0, 4).some(s => !s)) return hata.textContent = "A–D şıklarının hepsini yaz.";
        if (!secenekler[SEV.indexOf(answer)]) return hata.textContent = "Doğru şık boş bırakılmış.";
      }
      if (t === "bosluk" && !answer) return hata.textContent = "Boşluk doldurma için doğru cevabı yaz.";
      // A–D zorunlu, yalnız E isteğe bağlı: harfler kaymaz, doğru harf doğrudan kullanılır
      const d = { metin, tur: t, secenekler: t === "coktan" ? secenekler.filter(Boolean) : [] };
      const okBtn = m.querySelector("#mok"); okBtn.disabled = true; hata.textContent = "Kaydediliyor…";
      try {
        const c = soruCiz(d);
        const big = encode(c), th = thumb(c);
        const kod = st.a || st.t || "";
        const meta = { thumb: th, w: big.w, h: big.h, answer, tur: t, kod, topic: etiket(kod, true), grade: st.g ? String(st.g) : "", level: m.querySelector("#mlv").value, source: "Elle yazıldı", page: null, no: null, manual: true, metin: d.metin, secenekler: d.secenekler };
        const kaydet = m.querySelector("#mbk").checked;
        let id;
        if (kaydet) id = await fb.addQuestion(uid, meta, big.img);
        else id = "tmp" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        toast(kaydet ? "Soru bankaya eklendi." : "Soru bu oturumda kullanılabilir (bankaya eklenmedi).");
        kapat({ ...meta, id, tmp: !kaydet, tmpImg: kaydet ? undefined : big.img });
      } catch (e) {
        hata.textContent = msg(e); okBtn.disabled = false;
      }
    };
  });
}

/** "Soru ekle" tıklanınca: bankadan seç ya da elle yaz. */
export function soruEkleSecimi(E, onBanka, onElle) {
  const m = document.createElement("div");
  m.className = "modal"; document.body.append(m);
  m.innerHTML = `<div class="mbox"><div class=row><h3>Soru nereden eklensin?</h3><button class="btn ghost" id=sx>Vazgeç</button></div>
    <div class=row><button class="btn primary" id=sb>📚 Soru bankasından seç</button><button class="btn" id=se>✍️ Elle yaz</button></div></div>`;
  const kapat = () => m.remove();
  m.querySelector("#sx").onclick = kapat;
  m.querySelector("#sb").onclick = () => { kapat(); onBanka(); };
  m.querySelector("#se").onclick = () => { kapat(); onElle(); };
}
