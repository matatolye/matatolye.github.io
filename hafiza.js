// MatAtölye · Hafıza kartları: kartlar kapalı başlar; sıradaki grup iki kart açar.
// Eşleşirse puan alır ve devam eder; eşleşmezse kartlar kapanır ve sıra geçer.
import { oyunSekmeleri, tahtaSonucu } from "./game-common.js";

export const CIFT_MAX = 8;          // 8 çift = 16 kart (tahtada 4 sütun)
export const PUAN_SECENEK = [5, 10, 20];
const karistir = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Hafıza listesi */
export async function hafizaView(ctx) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>🎮 Oyunlar</h1><a class="btn primary" href="#/hafiza/yeni">＋ Yeni hafıza oyunu</a></div>${oyunSekmeleri("h")}<div id=hl class=mu>Yükleniyor…</div></div>`;
  let list;
  try { list = (await fb.listComps(uid)).filter(c => c.tip === "hafiza"); } catch (e) { $("#hl").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  $("#hl").innerHTML = list.length ? `<div class=odevlist>${list.map(c => `<a class=oq href="#/hafiza/${E(c.id)}"><b>${E(c.title || "Adsız hafıza oyunu")}</b><span class=mu>${c.pairs?.length || 0} çift</span></a>`).join("")}</div>`
    : `<div class="drop mu">Henüz hafıza oyunu yok. "Yeni hafıza oyunu" ile başla.</div>`;
}

/** Hafıza kurulum ekranı: çiftleri öğretmen yazar (sol–sağ metin; kartlarda ikisi de karışık yer alır) */
export async function hafizaBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = id === "yeni" ? { tip: "hafiza", title: "", pairs: [{ sol: "", sag: "" }, { sol: "", sag: "" }, { sol: "", sag: "" }], puan: 10 } : await fb.getComp(uid, id); }
  catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "hafiza") { view.innerHTML = `<div class=card><p class=err>Hafıza oyunu bulunamadı.</p><a href="#/hafiza">Oyunlar</a></div>`; return; }
  let cid = id === "yeni" ? null : id;

  function oku() {
    C.title = $("#ht").value.trim().slice(0, 80); C.puan = +$("#hp").value;
    C.pairs = [...view.querySelectorAll("[data-hsol]")].map(el => ({ sol: el.value.trim().slice(0, 60), sag: view.querySelector(`[data-hsag="${el.dataset.hsol}"]`).value.trim().slice(0, 60) }));
  }
  function draw() {
    view.innerHTML = `<div class="card wide yb"><div class=row><h1>🧠 Hafıza kur</h1><div class=row><a class=btn href="#/hafiza">Oyunlar</a>${cid ? `<a class=btn href="#/hafiza/${cid}/tahta">▶ Tahtada aç</a>` : ""}<button class="btn primary commit" id=save>Kaydet</button></div></div>
      ${oyunSekmeleri("h")}
      <label>Başlık<input id=ht value="${E(C.title)}" maxlength=80 placeholder="Örn. Asal sayılar hafıza"></label>
      <label>Her eşleşme için puan<select id=hp>${PUAN_SECENEK.map(v => `<option value=${v} ${+C.puan === v ? "selected" : ""}>${v} puan</option>`).join("")}</select></label>
      <div class=ecift>${C.pairs.map((p, i) => `<div class=row><span class=mu>${i + 1}.</span><input data-hsol="${i}" value="${E(p.sol)}" maxlength=60 placeholder="Birinci kart (örn. 4)" style="flex:1"><span>↔</span><input data-hsag="${i}" value="${E(p.sag)}" maxlength=60 placeholder="Eşi (örn. 2²)" style="flex:1"><button class="btn sm danger" data-hsil="${i}" ${C.pairs.length <= 2 ? "disabled" : ""}>✕</button></div>`).join("")}</div>
      <div class=row>${C.pairs.length < CIFT_MAX ? `<button class=btn id=hekle>＋ Çift ekle</button>` : ""}<span class="mu sm">${C.pairs.length} / ${CIFT_MAX} çift</span></div>
      <p class="mu sm">Her çiftin iki kartı da dolu olmalı. Kısa metinler (sayı, kısa terim) tahtada daha iyi görünür.</p></div>`;
    view.querySelectorAll("[data-hsil]").forEach(b => b.onclick = () => { oku(); C.pairs.splice(+b.dataset.hsil, 1); draw(); });
    const e = $("#hekle"); if (e) e.onclick = () => { oku(); C.pairs.push({ sol: "", sag: "" }); draw(); };
    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.pairs.length < 2) return toast("En az 2 çift gerekli.", "err");
      if (C.pairs.some(p => !p.sol || !p.sag)) return toast("Her çiftin iki kartı da dolu olmalı.", "err");
      cid = await fb.saveComp(uid, cid, { tip: "hafiza", title: C.title, pairs: C.pairs, puan: C.puan });
      if (location.hash !== "#/hafiza/" + cid) history.replaceState(null, "", "#/hafiza/" + cid);
      toast("Hafıza oyunu kaydedildi.");
    });
  }
  draw();
}

/** Hafıza tahtası (tek cihaz). Durum tarayıcıda saklanır. */
export async function hafizaTahta(ctx, id) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = await fb.getComp(uid, id); } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "hafiza") { view.innerHTML = `<div class=card><p class=err>Hafıza oyunu bulunamadı.</p><a href="#/hafiza">Oyunlar</a></div>`; return; }
  const KEY = "hafiza_" + id;
  // Kart destesi: her çiftten iki kart (sol ve sağ), karışık
  const deste = () => karistir(C.pairs.flatMap((p, i) => [{ p: i, m: p.sol }, { p: i, m: p.sag }]));
  const yeni = () => ({ teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }], turn: 0, deck: deste(), acik: [], eslen: {}, bildiri: "" });
  let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.deck?.length !== C.pairs.length * 2) S = yeni();
  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  kaydet();   // yenilemede kart düzeni değişmesin
  const bitti = () => Object.keys(S.eslen).length === C.pairs.length;
  let zamanlayici = null;

  function draw() {
    if (bitti()) {
      if (!S.kayit) { S.kayit = true; kaydet(); tahtaSonucu(fb, uid, "Hafıza", C.title, S.teams); }
      const sirali = S.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.puan - a.puan);
      view.innerHTML = `<div class="board"><div class=bbar><div><a href="#/hafiza" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div></div>
        <div class="drop"><h2>🏁 Bitti</h2>${sirali.map((t, k) => `<p><b>${["🥇", "🥈", "🥉"][k] || ""} ${E(t.ad)}</b> · ${t.puan} puan</p>`).join("")}
        <button class="btn primary" id=yeniO>Yeniden oyna</button></div></div>`;
      $("#yeniO").onclick = () => { S = yeni(); kaydet(); draw(); };
      return;
    }
    view.innerHTML = `<div class="board ejah">
      <div class=bbar><div><a href="#/hafiza" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div>
        <div class=row><button class="btn sm" id=gekle ${S.teams.length >= 8 ? "disabled" : ""}>＋ Grup</button><button class="btn sm ghost" id=gcik ${S.teams.length <= 2 ? "disabled" : ""}>− Grup</button><button class="btn sm ghost" id=sifirla>Sıfırla</button></div></div>
      <div class=jteams>${S.teams.map((t, i) => `<button class="jtm ${i === S.turn ? "sira" : ""}" data-t="${i}" title="Adı değiştirmek için dokun">${E(t.ad)}<b>${t.puan}</b></button>`).join("")}</div>
      <p class=mu>Sıra: <b>${E(S.teams[S.turn].ad)}</b> · İki kart aç. ${E(S.bildiri)}</p>
      <div class=hgrid>${S.deck.map((k, i) => {
        const ac = S.acik.includes(i) || S.eslen[k.p] !== undefined;
        return `<button class="hkart ${S.eslen[k.p] !== undefined ? "eslen" : ""} ${ac ? "acik" : ""}" data-i="${i}" ${S.eslen[k.p] !== undefined || S.acik.length >= 2 ? "disabled" : ""}>${ac ? E(k.m) : "?"}</button>`;
      }).join("")}</div></div>`;
    view.querySelectorAll(".hkart").forEach(b => b.onclick = () => tikla(+b.dataset.i));
    view.querySelectorAll(".jtm").forEach(b => b.onclick = () => {
      const i = +b.dataset.t, ad = prompt("Grup adı:", S.teams[i].ad);
      if (ad && ad.trim()) { S.teams[i].ad = ad.trim().slice(0, 24); kaydet(); draw(); }
    });
    $("#gekle").onclick = () => { S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };
    $("#gcik").onclick = () => { if (S.teams.length > 2 && confirm("Son grup silinsin mi? Puanı da silinir.")) { S.teams.pop(); S.turn = Math.min(S.turn, S.teams.length - 1); kaydet(); draw(); } };
    $("#sifirla").onclick = () => { if (confirm("Oyun baştan başlasın mı?")) { clearTimeout(zamanlayici); S = yeni(); kaydet(); draw(); } };
    // Yarım kalmış iki açık kart varsa (sayfa yenilendiyse) kısa süre sonra kapansın
    if (S.acik.length === 2 && !zamanlayici) zamanlayici = setTimeout(() => { zamanlayici = null; sonuc(); }, 1200);
  }
  function tikla(i) {
    S.bildiri = "";
    if (S.acik.includes(i) || S.acik.length >= 2) return;
    S.acik.push(i); kaydet(); draw();   // iki kart açılınca draw zamanlayıcıyı kurar
  }
  // İki açık kartı karşılaştırır: eşleşirse puan ve sıra devam; eşleşmezse kapanır ve sıra geçer
  function sonuc() {
    if (S.acik.length !== 2) return;
    const [a, b] = S.acik.map(i => S.deck[i]);
    S.acik = [];
    if (a.p === b.p) {
      S.eslen[a.p] = true; S.teams[S.turn].puan += +C.puan; S.bildiri = "✔ Eşleşme! Sıra aynı grupta.";
    } else {
      S.turn = (S.turn + 1) % S.teams.length; S.bildiri = "✘ Eşleşmedi. Sıra sonraki gruba geçti.";
    }
    kaydet(); draw();
  }
  draw();
}
