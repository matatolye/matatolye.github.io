// MatAtölye · Jeopardy: kurulum ekranı (sütunlar = alt başlık, satırlar = değer, her kare bir soru, gizli kare işareti).
// Oyunun tahtadaki akışı (kare seçimi, bahis, çark, cevap) sonraki adımda eklenecek.
import { KONU, SINIFLAR, etiket } from "./konular.js";
import { oyunSekmeleri, tahtaSonucu } from "./game-common.js";

export const DEGERLER = [100, 200, 300, 400, 500];
export const CEZA = [0, 10, 20, 25, 50];

const bos = () => ({ kod: "", cells: DEGERLER.map(pts => ({ pts, qid: "", gizli: false })) });
const yeniOyun = () => ({ tip: "jeopardy", title: "", cols: [bos(), bos(), bos(), bos(), bos()], ceza: 0 });

// Alt başlık seçeneklerini sınıf → tema gruplarıyla verir
function altSecenekleri(secili) {
  return `<option value="">— konu seç —</option>` + SINIFLAR.map(g => `<optgroup label="${g}. sınıf">${KONU[g].map((t, i) =>
    t.altlar.map(a => `<option value="${a.id}" ${secili === a.id ? "selected" : ""}>${i + 1}. ${t.ad} › ${a.ad}</option>`).join("")).join("")}</optgroup>`).join("");
}

/** Jeopardy listesi (kaydedilmiş oyunlar) */
export async function jeopardyView(ctx) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>🎮 Oyunlar</h1><a class="btn primary" href="#/jeopardy/yeni">＋ Yeni Jeopardy</a></div>${oyunSekmeleri("j")}<div id=jl class=mu>Yükleniyor…</div></div>`;
  let list;
  try { list = (await fb.listComps(uid)).filter(c => c.tip === "jeopardy"); } catch (e) { $("#jl").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  $("#jl").innerHTML = list.length ? `<div class=odevlist>${list.map(c => `<a class=oq href="#/jeopardy/${E(c.id)}"><b>${E(c.title || "Adsız Jeopardy")}</b><span class=mu>${c.cols?.length || 0} sütun</span></a>`).join("")}</div>`
    : `<div class="drop mu">Henüz Jeopardy yok. "Yeni Jeopardy" ile başla.</div>`;
}

/** Jeopardy kurulum ekranı */
export async function jeopardyBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let bank, C;
  try {
    bank = await fb.listQuestions(uid);
    C = id === "yeni" ? yeniOyun() : await fb.getComp(uid, id);
  } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "jeopardy") { view.innerHTML = `<div class=card><p class=err>Jeopardy bulunamadı.</p><a href="#/jeopardy">Oyunlar</a></div>`; return; }
  let cid = id === "yeni" ? null : id;
  const cevapli = q => q.answer || q.tur === "acik";
  const byId = Object.fromEntries(bank.map(q => [q.id, q]));

  function soruSecenekleri(kod, secili) {
    const esles = bank.filter(q => cevapli(q) && q.kod === kod);
    const liste = esles.length ? esles : bank.filter(cevapli);
    const not = !esles.length && kod ? `<option disabled>Bu konuda cevaplı soru yok; tüm bankadan gösteriliyor</option>` : "";
    return `<option value="">— soru seç —</option>${not}${liste.map(q => `<option value="${E(q.id)}" ${q.id === secili ? "selected" : ""}>${E(q.answer || "?")} · ${E(q.kod ? etiket(q.kod, true) : q.topic || "Konusuz")}${q.source ? " · " + E(q.source) : ""}</option>`).join("")}`;
  }

  function draw() {
    view.innerHTML = `<div class="card wide yb"><div class=row><h1>🎯 Jeopardy kur</h1><div class=row><a class=btn href="#/jeopardy">Oyunlar</a>${cid ? `<a class=btn href="#/jeopardy/${cid}/tahta">▶ Tahtada aç</a>` : ""}<button class="btn primary commit" id=save>Kaydet</button></div></div>
      ${oyunSekmeleri("j")}
      <label>Başlık<input id=jt value="${E(C.title)}" maxlength=80 placeholder="Örn. 9-A Mutlak Değer Jeopardy"></label>
      <div class=row><label>Yanlış cevap cezası<select id=jc>${CEZA.map(v => `<option value=${v} ${+C.ceza === v ? "selected" : ""}>${v ? "Kare puanının %" + v + "'i" : "Ceza yok"}</option>`).join("")}</select></label>
      <span class="mu sm">Sütun sayısı ${C.cols.length} / 6</span></div>
      <div class=jgrid style="overflow-x:auto"><table class=jtab><thead><tr><th>Değer</th>${C.cols.map((c, i) => `<th><select data-kol=${i} class=jkonu>${altSecenekleri(c.kod)}</select>
        <button class="btn sm danger" data-kolsil=${i} ${C.cols.length < 2 ? "disabled" : ""}>Sütunu sil</button></th>`).join("")}${C.cols.length < 6 ? `<th><button class="btn sm" id=kolekle>＋ Sütun</button></th>` : ""}</tr></thead>
        <tbody>${DEGERLER.map((pts, r) => `<tr><th>${pts}</th>${C.cols.map((c, i) => { const h = c.cells[r]; return `<td><select data-q="${i}:${r}" class=jq>${soruSecenekleri(c.kod, h.qid)}</select>
          <label class="check sm"><input type=checkbox data-g="${i}:${r}" ${h.gizli ? "checked" : ""}> <span>🎲 Gizli kare</span></label></td>`; }).join("")}<td></td></tr>`).join("")}</tbody></table></div>
      <p class="mu sm">Her sütun bir alt başlık, her satır bir değer. Kare boş bırakılırsa oyunda kullanılmaz; kaydetmeden önce tüm karelerde soru olmalı.</p>`;
    bind();
  }

  // Ekrandaki seçimleri nesneye geri yazar (sütun sayısı değişmeden önce)
  function oku() {
    C.title = $("#jt").value.trim().slice(0, 80); C.ceza = +$("#jc").value;
    C.cols.forEach((c, i) => {
      c.kod = view.querySelector(`[data-kol="${i}"]`).value;
      c.cells.forEach((h, r) => {
        h.qid = view.querySelector(`[data-q="${i}:${r}"]`).value;
        h.gizli = view.querySelector(`[data-g="${i}:${r}"]`).checked;
      });
    });
  }

  function bind() {
    view.querySelectorAll("[data-kol]").forEach(el => el.onchange = () => { oku(); draw(); });   // konu değişince soru listesi güncellenir
    view.querySelectorAll("[data-kolsil]").forEach(el => el.onclick = () => { oku(); C.cols.splice(+el.dataset.kolsil, 1); draw(); });
    const k = $("#kolekle"); if (k) k.onclick = () => { oku(); C.cols.push(bos()); draw(); };
    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.cols.some(c => !c.kod)) return toast("Her sütun için bir konu seç.", "err");
      if (C.cols.some(c => c.cells.some(h => !h.qid))) return toast("Boş kare var; her karede bir soru olmalı.", "err");
      cid = await fb.saveComp(uid, cid, { tip: "jeopardy", title: C.title, cols: C.cols, ceza: C.ceza });
      if (location.hash !== "#/jeopardy/" + cid) history.replaceState(null, "", "#/jeopardy/" + cid);
      toast("Jeopardy kaydedildi.");
    });
  }

  draw();
}

/* ====================== TAHTA (öğretmen, tek cihaz) ====================== */
// Çark ağırlıkları: 1x en sık, 5x en nadir (gizli karedeki kat)
export const KATLAR = [{ k: 1, w: 45 }, { k: 2, w: 30 }, { k: 3, w: 15 }, { k: 5, w: 10 }];
export const BAHIS = [10, 25, 50, 100];
const kat = () => { let r = Math.random() * KATLAR.reduce((t, x) => t + x.w, 0); for (const x of KATLAR) { if ((r -= x.w) < 0) return x.k; } return 1; };
const yuvarla = n => Math.round(n);

export async function jeopardyTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let C;
  try { C = await fb.getComp(uid, id); } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C || C.tip !== "jeopardy") { view.innerHTML = `<div class=card><p class=err>Jeopardy bulunamadı.</p><a href="#/jeopardy">Oyunlar</a></div>`; return; }
  const KEY = "jep_" + id;
  const yeni = () => ({ teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }], used: {}, turn: 0 });
  let S; try { S = JSON.parse(localStorage.getItem(KEY)) || yeni(); } catch { S = yeni(); }
  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  const imgs = {};
  const img = async qid => imgs[qid] ??= (await fb.getQuestionImg(uid, qid).catch(() => null)) || "";
  const tamam = () => C.cols.every(c => c.cells.every((h, r) => S.used[kk(c, r)]));
  const kk = (c, r) => `${C.cols.indexOf(c)}:${r}`;

  function puan(t) { return S.teams[t].puan; }

  function draw() {
    if (tamam() && !S.kayit) { S.kayit = true; kaydet(); tahtaSonucu(fb, uid, "Jeopardy", C.title, S.teams); }
    view.innerHTML = `<div class="board jtah">
      <div class=bbar><div><a href="#/jeopardy" class="mu sm">← Oyunlar</a> <b class=btitle>${E(C.title)}</b></div>
        <div class=row><button class="btn sm" id=gekle ${S.teams.length >= 8 ? "disabled" : ""}>＋ Grup</button><button class="btn sm ghost" id=gcik ${S.teams.length <= 2 ? "disabled" : ""}>− Grup</button><button class="btn sm ghost" id=sifirla>Sıfırla</button></div></div>
      <div class=jteams>${S.teams.map((t, i) => `<button class="jtm ${i === S.turn ? "sira" : ""}" data-t="${i}" title="Adı değiştirmek için dokun">${E(t.ad)}<b>${t.puan}</b></button>`).join("")}</div>
      <div style="overflow-x:auto"><table class="jtab jtah-t"><thead><tr><th></th>${C.cols.map(c => `<th>${E(etiket(c.kod, true) || "")}</th>`).join("")}</tr></thead>
        <tbody>${DEGERLER.map((pts, r) => `<tr><th>${pts}</th>${C.cols.map(c => { const h = c.cells[r], u = S.used[kk(c, r)]; return `<td><button class="jkare ${u ? "bos" : ""}" data-c="${C.cols.indexOf(c)}" data-r="${r}" ${u ? "disabled" : ""}>${u ? "✓" : (h.gizli ? "🎲 " : "") + pts}</button></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
      ${tamam() ? `<p class="hintbox">🏁 Tüm kareler açıldı. Sonuçlar yukarıda.</p>` : ""}</div>`;
    bind();
  }

  function bind() {
    view.querySelectorAll(".jkare").forEach(b => b.onclick = () => soru(+b.dataset.c, +b.dataset.r));
    view.querySelectorAll(".jtm").forEach(b => b.onclick = () => {
      const i = +b.dataset.t, ad = prompt("Grup adı:", S.teams[i].ad);
      if (ad && ad.trim()) { S.teams[i].ad = ad.trim().slice(0, 24); kaydet(); draw(); }
    });
    $("#gekle").onclick = () => { S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };
    $("#gcik").onclick = () => { if (S.teams.length > 2 && confirm("Son grup silinsin mi? Puanı da silinir.")) { S.teams.pop(); S.turn = Math.min(S.turn, S.teams.length - 1); kaydet(); draw(); } };
    $("#sifirla").onclick = () => { if (confirm("Oyun baştan başlasın mı? Tüm puanlar sıfırlanır.")) { S = yeni(); kaydet(); draw(); } };
  }

  // Bir kare. Kareyi sıradaki grup seçer (1-A).
  // Gizli kare: yalnız seçen grup cevaplar, bahis uygulanır.
  // Normal kare: seçen grup cevaplar; yanlış ya da "bilemedi" olursa soru sıradaki gruba geçer (2-B).
  async function soru(ci, r) {
    const c = C.cols[ci], h = c.cells[r], q = h.qid, n = S.teams.length, secen = S.turn;
    const m = document.createElement("div"); m.className = "modal"; document.body.append(m);
    const kapat = () => m.remove();
    const ad = i => E(S.teams[i].ad);
    const bitir = () => { S.used[kk(c, r)] = true; S.turn = (secen + 1) % n; kaydet(); kapat(); draw(); };
    const baslik = `<div class=row><h3>${E(etiket(c.kod, true))} · ${h.pts} puan${h.gizli ? " · 🎲 Gizli kare" : ""}</h3><button class="btn ghost" id=mx>Kapat</button></div>
      <p class=mu>Kareyi seçen: <b>${ad(secen)}</b></p>`;
    const adim1 = () => {
      m.innerHTML = `<div class="mbox big">${baslik}
        ${h.gizli ? `<p class=mu>Bahis tutarını seç; çark katı belirleyecek. Soru yalnızca ${ad(secen)} grubuna gider.</p>
          <div class=row><label>Bahis (puanın %)<select id=mb>${BAHIS.map(v => `<option value=${v}>%${v}</option>`).join("")}</select></label><button class="btn primary" id=mc>🎡 Çarkı çevir</button></div>`
          : `<div class=row><button class="btn primary" id=mc>Soruyu göster</button></div>`}
        <div id=mq></div></div>`;
      m.querySelector("#mx").onclick = kapat;
      m.querySelector("#mc").onclick = () => h.gizli ? cark() : soruGoster(null);
    };
    const cark = () => {
      const pct = +m.querySelector("#mb").value;
      const bahis = Math.max(0, yuvarla(Math.max(0, puan(secen)) * pct / 100));
      m.querySelector("#mc").disabled = true;
      const mq = m.querySelector("#mq");
      mq.innerHTML = `<div class=jcark>${KATLAR.map(x => `<span data-k="${x.k}">${x.k}x</span>`).join("")}</div><p class=mu id=mkat>Çark dönüyor…</p>`;
      let t = 0; const tm = setInterval(() => { mq.querySelectorAll("[data-k]").forEach((el, i) => el.classList.toggle("on", i === t % KATLAR.length)); t++; }, 110);
      setTimeout(() => {
        clearInterval(tm);
        const k = kat();
        mq.querySelectorAll("[data-k]").forEach(el => el.classList.toggle("on", +el.dataset.k === k));
        mq.querySelector("#mkat").innerHTML = `Kat: <b class=bigans>${k}x</b> · Bahis: <b>${bahis}</b> puan · Doğru <b>+${bahis * k}</b>, yanlış <b>−${bahis}</b>`;
        soruGoster({ bahis, k });
      }, 1500);
    };
    // Soru ve cevap düğmeleri. Normal karede aday grup sırayla değişir.
    const soruGoster = gz => {
      const mq = m.querySelector("#mq");
      let akt = secen; const denenen = [];
      const sonraki = () => { for (let j = 1; j < n; j++) { const i = (secen + j) % n; if (!denenen.includes(i)) return i; } return -1; };
      mq.insertAdjacentHTML("beforeend", `<div class=prev id=mprev></div><div id=mdurum></div><div class=row id=mdg></div>`);
      fb.getQuestionImg(uid, q).catch(() => null).then(s => { const el = mq.querySelector("#mprev"); if (el) el.innerHTML = `<img src="${E(s || "")}" alt="soru" style="max-width:100%">`; });
      const durum = () => {
        const d = mq.querySelector("#mdurum"), g = mq.querySelector("#mdg");
        if (gz) {
          d.innerHTML = `<p>Cevap veren: <b>${ad(secen)}</b></p>`;
          g.innerHTML = `<button class="btn primary" id=dgr>✔ Doğru</button><button class="btn danger" id=ygr>✘ Yanlış</button><button class="btn ghost" id=bos>Bilemedi (bahis iade)</button>`;
          g.querySelector("#dgr").onclick = () => { S.teams[secen].puan += gz.bahis * gz.k; bitir(); };
          g.querySelector("#ygr").onclick = () => { S.teams[secen].puan -= gz.bahis; bitir(); };
          g.querySelector("#bos").onclick = () => bitir();
          return;
        }
        d.innerHTML = `<p>Cevap veren: <b>${ad(akt)}</b>${denenen.length ? ` <span class=mu>· denenen: ${denenen.map(i => ad(i)).join(", ")}</span>` : ""}</p>`;
        g.innerHTML = `<button class="btn primary" id=dgr>✔ Doğru</button><button class="btn danger" id=ygr>✘ Yanlış (ceza)</button><button class="btn ghost" id=bos>⏭ Bilemedi (ceza yok)</button><button class="btn ghost" id=kap>Kimse bilemedi, kapat</button>`;
        const gecis = (cezali) => {
          if (cezali) S.teams[akt].puan -= yuvarla(h.pts * (C.ceza || 0) / 100);
          denenen.push(akt);
          const nx = sonraki();
          if (nx < 0) return bitir();
          akt = nx; durum();
        };
        g.querySelector("#dgr").onclick = () => { S.teams[akt].puan += h.pts; bitir(); };
        g.querySelector("#ygr").onclick = () => gecis(true);
        g.querySelector("#bos").onclick = () => gecis(false);
        g.querySelector("#kap").onclick = () => bitir();
      };
      durum();
    };
    adim1();
  }

  draw();
}
