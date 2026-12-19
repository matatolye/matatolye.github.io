// MatAtölye · Eşleştirme oyunu: öğretmen çiftleri yazar; tahtada gruplar sırayla bir sol ve bir sağ kart seçer.
import { oyunSekmeleri, tahtaSonucu } from "./game-common.js";

export const CIFT_MAX = 12;
export const PUAN_SECENEK = [5, 10, 20];

const kisa = s => String(s || "").slice(0, 60);
const karistir = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Eşleştirme listesi (kaydedilmiş oyunlar) */
export async function eslestirmeView(ctx) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>🎮 Oyunlar</h1><a class="btn primary" href="#/eslestirme/yeni">＋ Yeni eşleştirme</a></div>${oyunSekmeleri("e")}<div id=el class=mu>Yükleniyor…</div></div>`;
  let list;
  try { list = (await fb.listComps(uid)).filter(c => c.tip === "eslestirme"); } catch (e) { $("#el").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  $("#el").innerHTML = list.length ? `<div class=odevlist>${list.map(c => `<a class=oq href="#/eslestirme/${E(c.id)}"><b>${E(c.title || "Adsız eşleştirme")}</b><span class=mu>${c.pairs?.length || 0} çift</span></a>`).join("")}</div>`
    : `<div class="drop mu">Henüz eşleştirme yok. "Yeni eşleştirme" ile başla.</div>`;
}

/** Eşleştirme kurulum ekranı */
export async function eslestirmeBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = id === "yeni" ? { tip: "eslestirme", title: "", pairs: [{ sol: "", sag: "" }, { sol: "", sag: "" }, { sol: "", sag: "" }], puan: 10 } : await fb.getComp(uid, id); }
  catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "eslestirme") { view.innerHTML = `<div class=card><p class=err>Eşleştirme bulunamadı.</p><a href="#/eslestirme">Oyunlar</a></div>`; return; }
  let cid = id === "yeni" ? null : id;

  function oku() {
    C.title = $("#et").value.trim().slice(0, 80); C.puan = +$("#ep").value;
    C.pairs = [...view.querySelectorAll("[data-sol]")].map(el => ({ sol: el.value.trim().slice(0, 120), sag: view.querySelector(`[data-sag="${el.dataset.sol}"]`).value.trim().slice(0, 120) }));
  }
  function draw() {
    view.innerHTML = `<div class="card wide yb"><div class=row><h1>🔗 Eşleştirme kur</h1><div class=row><a class=btn href="#/eslestirme">Oyunlar</a>${cid ? `<a class=btn href="#/eslestirme/${cid}/tahta">▶ Tahtada aç</a>` : ""}<button class="btn primary commit" id=save>Kaydet</button></div></div>
      ${oyunSekmeleri("e")}
      <label>Başlık<input id=et value="${E(C.title)}" maxlength=80 placeholder="Örn. Mutlak değer tanımları"></label>
      <label>Her doğru eşleştirme için puan<select id=ep>${PUAN_SECENEK.map(v => `<option value=${v} ${+C.puan === v ? "selected" : ""}>${v} puan</option>`).join("")}</select></label>
      <div class=ecift>${C.pairs.map((p, i) => `<div class=row><span class=mu>${i + 1}.</span><input data-sol="${i}" value="${E(p.sol)}" maxlength=120 placeholder="Sol (örn. terim)" style="flex:1"><span>↔</span><input data-sag="${i}" value="${E(p.sag)}" maxlength=120 placeholder="Sağ (örn. tanım)" style="flex:1"><button class="btn sm danger" data-sil="${i}" ${C.pairs.length <= 2 ? "disabled" : ""}>✕</button></div>`).join("")}</div>
      <div class=row>${C.pairs.length < CIFT_MAX ? `<button class=btn id=ekle>＋ Çift ekle</button>` : ""}<span class="mu sm">${C.pairs.length} / ${CIFT_MAX} çift</span></div>
      <p class="mu sm">Her çiftte sol ve sağ metin dolu olmalı. Tahtada kartlar karıştırılarak gösterilir.</p></div>`;
    bind();
  }
  function bind() {
    view.querySelectorAll("[data-sil]").forEach(b => b.onclick = () => { oku(); C.pairs.splice(+b.dataset.sil, 1); draw(); });
    const e = $("#ekle"); if (e) e.onclick = () => { oku(); C.pairs.push({ sol: "", sag: "" }); draw(); };
    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.pairs.length < 2) return toast("En az 2 çift gerekli.", "err");
      if (C.pairs.some(p => !p.sol || !p.sag)) return toast("Her çiftin iki yanı da dolu olmalı.", "err");
      cid = await fb.saveComp(uid, cid, { tip: "eslestirme", title: C.title, pairs: C.pairs, puan: C.puan });
      if (location.hash !== "#/eslestirme/" + cid) history.replaceState(null, "", "#/eslestirme/" + cid);
      toast("Eşleştirme kaydedildi.");
    });
  }
  draw();
}

/** Eşleştirme tahtası (tek cihaz). Durum tarayıcıda saklanır. */
export async function eslestirmeTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = await fb.getComp(uid, id); } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "eslestirme") { view.innerHTML = `<div class=card><p class=err>Eşleştirme bulunamadı.</p><a href="#/eslestirme">Oyunlar</a></div>`; return; }
  const KEY = "esl_" + id;
  const yeni = () => ({ teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }], turn: 0, eslen: {}, sol: karistir(C.pairs.map((_, i) => i)), sag: karistir(C.pairs.map((_, i) => i)), sel: null, bildiri: "" });
  let S; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.sol?.length !== C.pairs.length) S = yeni();
  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  kaydet();   // yenilemede kart düzeni değişmesin
  const bitti = () => Object.keys(S.eslen).length === C.pairs.length;

  function draw() {
    if (bitti()) {
      if (!S.kayit) { S.kayit = true; kaydet(); tahtaSonucu(fb, uid, "Eşleştirme", C.title, S.teams); }
      const sirali = S.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.puan - a.puan);
      view.innerHTML = `<div class="board"><div class=bbar><div><a href="#/eslestirme" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div></div>
        <div class="drop"><h2>🏁 Bitti</h2>${sirali.map((t, k) => `<p><b>${["🥇", "🥈", "🥉"][k] || ""} ${E(t.ad)}</b> · ${t.puan} puan</p>`).join("")}
        <button class="btn primary" id=yeni>Yeniden oyna</button></div></div>`;
      $("#yeni").onclick = () => { S = yeni(); kaydet(); draw(); };
      return;
    }
    const sel = S.sel;
    const kart = (side, idx, metin) => {
      const pid = idx, eslen = S.eslen[pid] !== undefined, secili = sel && sel.side === side && sel.idx === pid;
      return `<button class="ekart ${eslen ? "eslen" : ""} ${secili ? "secili" : ""}" data-side="${side}" data-idx="${pid}" ${eslen ? "disabled" : ""}>${E(metin)}</button>`;
    };
    view.innerHTML = `<div class="board ejah">
      <div class=bbar><div><a href="#/eslestirme" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div>
        <div class=row><button class="btn sm" id=gekle ${S.teams.length >= 8 ? "disabled" : ""}>＋ Grup</button><button class="btn sm ghost" id=gcik ${S.teams.length <= 2 ? "disabled" : ""}>− Grup</button><button class="btn sm ghost" id=sifirla>Sıfırla</button></div></div>
      <div class=jteams>${S.teams.map((t, i) => `<button class="jtm ${i === S.turn ? "sira" : ""}" data-t="${i}" title="Adı değiştirmek için dokun">${E(t.ad)}<b>${t.puan}</b></button>`).join("")}</div>
      <p class=mu>Sıra: <b>${E(S.teams[S.turn].ad)}</b> · Bir sol ve bir sağ kart seç. ${E(S.bildiri)}</p>
      <div class=ecols><div class=ecol>${S.sol.map(i => kart("sol", i, C.pairs[i].sol)).join("")}</div><div class=ecol>${S.sag.map(i => kart("sag", i, C.pairs[i].sag)).join("")}</div></div></div>`;
    bind();
  }
  function bind() {
    view.querySelectorAll(".ekart").forEach(b => b.onclick = () => tikla(b.dataset.side, +b.dataset.idx));
    view.querySelectorAll(".jtm").forEach(b => b.onclick = () => {
      const i = +b.dataset.t, ad = prompt("Grup adı:", S.teams[i].ad);
      if (ad && ad.trim()) { S.teams[i].ad = ad.trim().slice(0, 24); kaydet(); draw(); }
    });
    $("#gekle").onclick = () => { S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };
    $("#gcik").onclick = () => { if (S.teams.length > 2 && confirm("Son grup silinsin mi? Puanı da silinir.")) { S.teams.pop(); S.turn = Math.min(S.turn, S.teams.length - 1); kaydet(); draw(); } };
    $("#sifirla").onclick = () => { if (confirm("Oyun baştan başlasın mı?")) { S = yeni(); kaydet(); draw(); } };
  }
  function tikla(side, idx) {
    S.bildiri = "";
    if (!S.sel || S.sel.side === side) { S.sel = { side, idx }; kaydet(); return draw(); }
    // Karşı taraftan ikinci kart: eşleşiyor mu?
    const a = S.sel.side === "sol" ? S.sel.idx : idx, b = S.sel.side === "sol" ? idx : S.sel.idx;
    S.sel = null;
    if (a === b) {
      S.eslen[a] = true; S.teams[S.turn].puan += +C.puan; S.bildiri = "✔ Doğru eşleşme! Sıra aynı grupta kalıyor.";
      if (Object.keys(S.eslen).length === C.pairs.length) S.bildiri = "";
    } else {
      S.bildiri = "✘ Eşleşmedi. Sıra sonraki gruba geçti.";
      S.turn = (S.turn + 1) % S.teams.length;
    }
    kaydet(); draw();
  }
  draw();
}
