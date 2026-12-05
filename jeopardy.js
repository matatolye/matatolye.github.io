// MatAtölye · Jeopardy: kurulum ekranı (sütunlar = alt başlık, satırlar = değer, her kare bir soru, gizli kare işareti).
// Oyunun tahtadaki akışı (kare seçimi, bahis, çark, cevap) sonraki adımda eklenecek.
import { KONU, SINIFLAR, etiket } from "./konular.js";
import { oyunSekmeleri } from "./yarisma.js";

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
    view.innerHTML = `<div class="card wide yb"><div class=row><h1>🎯 Jeopardy kur</h1><div class=row><a class=btn href="#/jeopardy">Oyunlar</a><button class=btn id=save>💾 Kaydet</button></div></div>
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
