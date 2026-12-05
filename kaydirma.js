// MatAtölye · Doğru mu, Yanlış mı? (kaydırma) oyunu. Öğretmen ifadeleri yazar; sınıf tahtada kartları birlikte çözer.
import { oyunSekmeleri, tahtaSonucu } from "./yarisma.js";

export const KART_MAX = 20;
export const SURE_SECENEK = [10, 15, 20, 30, 45, 60];
export const PUAN_SECENEK = [5, 10, 20];

const karistir = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const secenekler = [["d", "✔ Doğru"], ["y", "✘ Yanlış"], ["e", "? Emin değilim"]];

/** Kaydırma listesi (kaydedilmiş oyunlar) */
export async function kaydirmaView(ctx) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>🎮 Oyunlar</h1><a class="btn primary" href="#/kaydirma/yeni">＋ Yeni kart oyunu</a></div>${oyunSekmeleri("k")}<div id=kl class=mu>Yükleniyor…</div></div>`;
  let list;
  try { list = (await fb.listComps(uid)).filter(c => c.tip === "kaydirma"); } catch (e) { $("#kl").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  $("#kl").innerHTML = list.length ? `<div class=odevlist>${list.map(c => `<a class=oq href="#/kaydirma/${E(c.id)}"><b>${E(c.title || "Adsız oyun")}</b><span class=mu>${c.kartlar?.length || 0} kart</span></a>`).join("")}</div>`
    : `<div class="drop mu">Henüz kart oyunu yok. "Yeni kart oyunu" ile başla.</div>`;
}

/** Kurulum ekranı: ifadeler, doğru/yanlış, açıklama ve kart başına süre */
export async function kaydirmaBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = id === "yeni" ? { tip: "kaydirma", title: "", puan: 10, kartlar: [1, 2, 3].map(() => ({ metin: "", dogru: true, aciklama: "", sure: 20 })) } : await fb.getComp(uid, id); }
  catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "kaydirma") { view.innerHTML = `<div class=card><p class=err>Kart oyunu bulunamadı.</p><a href="#/kaydirma">Oyunlar</a></div>`; return; }
  let cid = id === "yeni" ? null : id;

  function oku() {
    C.title = $("#kt").value.trim().slice(0, 80); C.puan = +$("#kp").value;
    C.kartlar = [...view.querySelectorAll("[data-m]")].map(el => {
      const i = el.dataset.m;
      return {
        metin: el.value.trim().slice(0, 200),
        dogru: view.querySelector(`[data-d="${i}"]`).value === "d",
        aciklama: view.querySelector(`[data-a="${i}"]`).value.trim().slice(0, 200),
        sure: +view.querySelector(`[data-s="${i}"]`).value
      };
    });
  }
  function draw() {
    view.innerHTML = `<div class="card wide yb"><div class=row><h1>🃏 Doğru mu, Yanlış mı? kur</h1><div class=row><a class=btn href="#/kaydirma">Oyunlar</a>${cid ? `<a class=btn href="#/kaydirma/${cid}/tahta">▶ Tahtada aç</a>` : ""}<button class=btn id=save>💾 Kaydet</button></div></div>
      ${oyunSekmeleri("k")}
      <label>Başlık<input id=kt value="${E(C.title)}" maxlength=80 placeholder="Örn. Kesir işlemleri doğru-yanlış"></label>
      <label>Her doğru cevap için puan<select id=kp>${PUAN_SECENEK.map(v => `<option value=${v} ${+C.puan === v ? "selected" : ""}>${v} puan</option>`).join("")}</select></label>
      <div class=kartlist>${C.kartlar.map((k, i) => `<div class=kartrow>
          <div class=row><span class=mu>${i + 1}.</span><textarea data-m="${i}" maxlength=200 rows=2 placeholder="İfade (örn. (-3)² = -9)" style="flex:1">${E(k.metin)}</textarea>
          <button class="btn sm danger" data-sil="${i}" ${C.kartlar.length <= 3 ? "disabled" : ""}>✕</button></div>
          <div class=row>
            <select data-d="${i}"><option value=d ${k.dogru ? "selected" : ""}>Doğru</option><option value=y ${k.dogru ? "" : "selected"}>Yanlış</option></select>
            <input data-a="${i}" value="${E(k.aciklama)}" maxlength=200 placeholder="Açıklama (cevap açılınca görünür)" style="flex:1">
            <select data-s="${i}">${SURE_SECENEK.map(v => `<option value=${v} ${+k.sure === v ? "selected" : ""}>${v} sn</option>`).join("")}</select>
          </div></div>`).join("")}</div>
      <div class=row>${C.kartlar.length < KART_MAX ? `<button class=btn id=ekle>＋ Kart ekle</button>` : ""}<span class="mu sm">${C.kartlar.length} / ${KART_MAX} kart</span></div>
      <p class="mu sm">Her kartta ifade dolu olmalı. Süre dolunca cevap vermeyen gruplar "emin değilim" sayılır ve puan almaz.</p></div>`;
    bind();
  }
  function bind() {
    view.querySelectorAll("[data-sil]").forEach(b => b.onclick = () => { oku(); C.kartlar.splice(+b.dataset.sil, 1); draw(); });
    const e = $("#ekle"); if (e) e.onclick = () => { oku(); C.kartlar.push({ metin: "", dogru: true, aciklama: "", sure: 20 }); draw(); };
    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.kartlar.length < 3) return toast("En az 3 kart gerekli.", "err");
      if (C.kartlar.some(k => !k.metin)) return toast("Her kartın ifadesi dolu olmalı.", "err");
      cid = await fb.saveComp(uid, cid, { tip: "kaydirma", title: C.title, kartlar: C.kartlar, puan: C.puan });
      if (location.hash !== "#/kaydirma/" + cid) history.replaceState(null, "", "#/kaydirma/" + cid);
      toast("Kart oyunu kaydedildi.");
    });
  }
  draw();
}

/** Sınıf tahtası. Durum tarayıcıda saklanır; süre dolunca kart otomatik açılır. */
export async function kaydirmaTahta(ctx, id) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = await fb.getComp(uid, id); } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "kaydirma") { view.innerHTML = `<div class=card><p class=err>Kart oyunu bulunamadı.</p><a href="#/kaydirma">Oyunlar</a></div>`; return; }
  const KEY = "kay_" + id;
  const yeni = () => ({ teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }], sira: karistir(C.kartlar.map((_, i) => i)), i: 0, oy: {}, acik: false, bitis: 0, hist: [], kayit: false });
  let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.sira?.length !== C.kartlar.length) S = yeni();
  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  const bitti = () => S.i >= S.sira.length;
  const kart = () => C.kartlar[S.sira[S.i]];
  let tm = null;
  if (!S.acik && !bitti() && !S.bitis) S.bitis = Date.now() + (+kart().sure || 20) * 1000;
  kaydet();   // yenilemede kart sırası ve süre değişmesin

  /** Cevabı açar: doğru gruplar puan alır, emin değilim ve cevapsızlar almaz. */
  function ac() {
    if (S.acik || bitti()) return;
    S.acik = true;
    const k = kart(), dogru = k.dogru ? "d" : "y";
    S.teams.forEach((t, i) => { if ((S.oy[i] || "e") === dogru) t.puan += +C.puan; });
    S.hist[S.i] = { d: k.dogru, oy: S.teams.map((_, i) => S.oy[i] || "e") };
    kaydet(); draw();
  }
  function sonraki() {
    const el = $("#kart"), k = kart();
    if (el) el.classList.add(k.dogru ? "git-sag" : "git-sol");
    setTimeout(() => {
      S.i++; S.oy = {}; S.acik = false;
      S.bitis = bitti() ? 0 : Date.now() + (+kart().sure || 20) * 1000;
      kaydet(); draw();
    }, 340);
  }
  /** Geri sayım. Süre dolunca kart kendiliğinden açılır. */
  function tik() {
    if (S.acik || bitti()) return;
    const g = () => {
      const el = $("#sayac");
      if (!el) return clearInterval(tm);   // başka ekrana geçildi
      const kalan = Math.max(0, Math.ceil((S.bitis - Date.now()) / 1000));
      el.textContent = kalan + " sn";
      el.classList.toggle("az", kalan <= 5);
      if (kalan <= 0) { clearInterval(tm); ac(); }
    };
    clearInterval(tm); g(); if (!S.acik) tm = setInterval(g, 250);
  }

  function draw() {
    clearInterval(tm);
    if (bitti()) return sonuc();
    const k = kart();
    view.innerHTML = `<div class="board kayjah">
      <div class=bbar><div><a href="#/kaydirma" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b> <span class=mu sm>${S.i + 1} / ${S.sira.length}</span></div>
        <div class=row><button class="btn sm" id=gekle ${S.teams.length >= 8 ? "disabled" : ""}>＋ Grup</button><button class="btn sm ghost" id=gcik ${S.teams.length <= 2 ? "disabled" : ""}>− Grup</button><button class="btn sm ghost" id=sifirla>Sıfırla</button></div></div>
      <div class=jteams>${S.teams.map((t, i) => `<button class=jtm data-t="${i}" title="Adı değiştirmek için dokun">${E(t.ad)}<b>${t.puan}</b></button>`).join("")}</div>
      <div class="kay-kart ${S.acik ? (k.dogru ? "ok" : "no") : ""}" id=kart>
        <div class=kay-ifade>${E(k.metin)}</div>
        ${S.acik ? `<div class=kay-cevap><b>${k.dogru ? "✔ DOĞRU" : "✘ YANLIŞ"}</b>${k.aciklama ? `<p>${E(k.aciklama)}</p>` : ""}</div>` : ""}
      </div>
      ${S.acik ? "" : `<div class=kay-sayac id=sayac></div>`}
      <div class=kay-oylar>${S.teams.map((t, i) => `<div class=kay-grup><b>${E(t.ad)}</b>${secenekler.map(([v, l]) => `<button class="btn sm ${S.oy[i] === v ? "primary" : ""}" data-oy="${v}" data-t="${i}" ${S.acik ? "disabled" : ""}>${l}</button>`).join("")}</div>`).join("")}</div>
      <div class=row style="justify-content:center;margin-top:14px">${S.acik ? `<button class="btn primary" id=sonraki>Sonraki kart →</button>` : `<button class="btn primary" id=ac>Cevabı aç</button>`}</div>
    </div>`;
    bind();
    tik();
  }
  function bind() {
    view.querySelectorAll("[data-oy]").forEach(b => b.onclick = () => {
      const t = +b.dataset.t;
      S.oy[t] = b.dataset.oy; kaydet(); draw();
    });
    view.querySelectorAll(".jtm").forEach(b => b.onclick = () => {
      const i = +b.dataset.t, ad = prompt("Grup adı:", S.teams[i].ad);
      if (ad && ad.trim()) { S.teams[i].ad = ad.trim().slice(0, 24); kaydet(); draw(); }
    });
    const ac_ = $("#ac"); if (ac_) ac_.onclick = ac;
    const so = $("#sonraki"); if (so) so.onclick = sonraki;
    $("#gekle").onclick = () => { S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };
    $("#gcik").onclick = () => {
      if (S.teams.length > 2 && confirm("Son grup silinsin mi? Puanı da silinir.")) { S.teams.pop(); delete S.oy[S.teams.length]; kaydet(); draw(); }
    };
    $("#sifirla").onclick = () => { if (confirm("Oyun baştan başlasın mı?")) { S = yeni(); kaydet(); draw(); } };
  }
  /** Sonuç: grup başına doğru/yanlış/emin değil sayıları ve kartların açıklamaları. */
  function sonuc() {
    if (!S.kayit) { S.kayit = true; kaydet(); tahtaSonucu(fb, uid, "Kaydırma", C.title, S.teams); }
    const n = S.sira.length;
    const say = ti => {
      let d = 0, y = 0, e = 0;
      S.hist.forEach(h => { const v = h.oy[ti] ?? "e"; if (v === "e") e++; else if (v === (h.d ? "d" : "y")) d++; else y++; });
      return { d, y, e };
    };
    const sirali = S.teams.map((t, i) => ({ ...t, i, s: say(i) })).sort((a, b) => b.puan - a.puan);
    view.innerHTML = `<div class="board"><div class=bbar><div><a href="#/kaydirma" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div></div>
      <div class=drop><h2>🏁 Bitti</h2>
      ${sirali.map((t, k) => `<p><b>${["🥇", "🥈", "🥉"][k] || ""} ${E(t.ad)}</b> · ${t.s.d} / ${n} doğru · ${t.s.y} yanlış · ${t.s.e} emin değil · ${t.puan} puan</p>`).join("")}
      <h3 style="margin-top:18px">Kartlar</h3>
      <div class=kay-ozet>${S.sira.map((ci, i) => `<p><b>${i + 1}.</b> ${E(C.kartlar[ci].metin)} <span class=mu>→ ${C.kartlar[ci].dogru ? "Doğru" : "Yanlış"}${C.kartlar[ci].aciklama ? ` · ${E(C.kartlar[ci].aciklama)}` : ""}</span></p>`).join("")}</div>
      <button class="btn primary" id=yeniden>Yeniden oyna</button></div></div>`;
    $("#yeniden").onclick = () => { S = yeni(); kaydet(); draw(); };
  }
  draw();
}
