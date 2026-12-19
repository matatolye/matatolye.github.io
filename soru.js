// MatAtölye · 2. adım: kesme aracı ve soru bankam
import { pageSlice, pageControls, bindPages } from "./perf.js";
import { openFile, cutRegion, encode, thumb } from "./pdfmotor.js";
import { KONU, SINIFLAR, etiket, oner, seciciHTML, seciciBagla, durum, bul } from "./konular.js";
import { manuelForm } from "./manuel.js";

const LEVELS = [["kolay", "Kolay"], ["orta", "Orta"], ["zor", "Zor"]];
const LV = Object.fromEntries(LEVELS);
// Soru türleri: çoktan seçmeli (varsayılan), doğru/yanlış (D/Y), boşluk doldurma (yazılı cevap)
const TUR = { coktan: "Çoktan seçmeli", dy: "Doğru / Yanlış", bosluk: "Boşluk doldurma", acik: "Açık uçlu" };
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const secenek = tur => tur === "dy" ? ["D", "Y"] : (tur === "bosluk" || tur === "acik") ? [] : ["A", "B", "C", "D", "E"];
const cevapHTML = (tur, ans, id) => tur === "bosluk"
  ? `<input id=${id} class=ansin maxlength=60 placeholder="Doğru cevap (ör. 12)" value="${esc(ans)}">`
  : `<div class="seg ans" id=${id}>${secenek(tur).map(c => `<button data-a=${c} class="${ans === c ? "on" : ""}">${c}</button>`).join("")}</div>`;
const turHTML = (tur, id) => `<div class="seg" id=${id}>${Object.entries(TUR).map(([k, t]) => `<button data-t=${k} class="${(tur || "coktan") === k ? "on" : ""}">${t}</button>`).join("")}</div>`;
// Cevap düğmeleri ya da boşluk alanı: seçime tıklayınca ya da yazınca set çağrılır
function cevapBagla(el, tur, cur, set) {
  if (!el) return;
  if (tur === "bosluk") { el.oninput = e => set(e.target.value.trim().slice(0, 60)); return; }
  el.onclick = e => { const a = e.target.dataset?.a; if (!a) return; const v = cur() === a ? "" : a; set(v); el.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.a === v)); };
}
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("mt_" + k)) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem("mt_" + k, JSON.stringify(v)) } catch { } }
};
const rememberTopic = t => { if (!t) return; const a = store.get("topics", []).filter(x => x !== t); a.unshift(t); store.set("topics", a.slice(0, 40)); };
// Parçaları alt alta tek görsele çevirir (iki sütuna bölünmüş sorular için: önce bir parça, sonra devamı)
function stackCv(cvs) {
  const gap = 14, W = Math.max(...cvs.map(c => c.width)), H = cvs.reduce((s, c) => s + c.height, 0) + gap * (cvs.length - 1);
  const scale = Math.min(1, 8192 / Math.max(W, H), Math.sqrt(12e6 / (W * H)));
  const o = document.createElement("canvas"); o.width = Math.max(1, Math.round(W * scale)); o.height = Math.max(1, Math.round(H * scale));
  const x = o.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, o.width, o.height); x.scale(scale, scale);
  let y = 0; for (const c of cvs) { x.drawImage(c, (W - c.width) / 2, y); y += c.height + gap; }
  return o;
}
const niceTitle = s => { s = String(s || "").replace(/\.(pdf|png|jpe?g|heic|webp)$/i, "").replace(/[_]+/g, " ").trim(); return s ? s.toLocaleLowerCase("tr-TR").replace(/(^|\s)\S/g, m => m.toLocaleUpperCase("tr-TR")) : ""; };

/* ====================== KESME ARACI ====================== */
export function kesView(ctx) {
  const { view, $, E, toast, run, fb, uid } = ctx;
  const touch = matchMedia("(pointer: coarse)").matches;
  const S = { doc: null, name: "", pageNo: 1, canvas: null, boxes: [], done: new Set(), sel: null, cut: null, answer: "", tur: "coktan", parts: [], saving: false, rendering: false, mode: "ciz", saved: 0,
    k: { g: store.get("kg", ""), t: "", a: "" }, sug: [], texts: [], level: "" };

  view.innerHTML = `<div class="card full kes">
    <div class="row"><h1>✂️ Kesme aracı</h1><div class=row><a class="btn" href="#/banka">🗂️ Soru bankam</a>
      <label class="btn primary">📄 PDF ya da resim seç<input id=file type=file accept="application/pdf,image/*" hidden></label></div></div>
    <div id=empty class="drop mu"><b>Bir PDF seç.</b> Dosya cihazında açılır, hiçbir yere yüklenmez.<br>Soruları kestikçe sadece kestiğin parçalar bankana kaydedilir.</div>
    <div id=work hidden>
      <div class="kbar row">
        <div class=row><button class="btn sm" id=prev>◀</button><span class=pgin>Sayfa <input id=pgno type=number inputmode=numeric min=1 enterkeyhint=go> / <b id=pgn></b></span><button class="btn sm" id=next>▶</button></div>
        <div class="seg" id=modes><button data-m=ciz>✏️ Çiz</button><button data-m=kaydir>✋ Kaydır</button></div>
        <span class="mu sm" id=hint></span>
      </div>
      <div class=kwrap>
        <div class=stagebox><div id=stage class=stage></div></div>
        <aside id=side></aside>
      </div>
    </div></div>`;

  const stage = $("#stage"), side = $("#side");
  $("#file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f && !S.saving && (!S.parts.length || confirm("Biriktirilen parçalar yeni dosyaya geçince silinecek. Devam edilsin mi?"))) run(null, () => load(f)); };

  async function load(f) {
    $("#empty").innerHTML = "Dosya açılıyor…";
    let doc, first;
    S.rendering = true; stage.style.pointerEvents = side.style.pointerEvents = "none";
    try { doc = await openFile(f); first = await doc.page(1); }
    catch (e) {
      await doc?.close?.().catch(console.warn);
      if (stage.isConnected) $("#empty").textContent = "Dosya açılamadı. Başka bir PDF ya da resim seç.";
      throw e;
    } finally { S.rendering = false; stage.style.pointerEvents = side.style.pointerEvents = ""; }
    if (!stage.isConnected) { await doc.close?.(); return; }
    await S.doc?.close?.().catch(console.warn);
    S.doc = doc; S.name = f.name; S.done = new Set(); S.saved = 0; S.parts = []; S.answer = "";
    $("#empty").hidden = true; $("#work").hidden = false;
    await showPage(1, first);
  }

  async function showPage(n, prepared = null) {
    if (!S.doc || S.rendering || S.saving || n < 1 || n > S.doc.numPages) return;
    S.rendering = true; drag = null;
    const previous = S.pageNo;
    $("#pgno").disabled = $("#prev").disabled = $("#next").disabled = true;
    side.style.pointerEvents = stage.style.pointerEvents = "none";
    let result;
    try { result = prepared || await S.doc.page(n); }
    catch (e) { if (stage.isConnected) { $("#pgno").value = previous; toast("Sayfa açılamadı. Tekrar dene.", "err"); } throw e; }
    finally {
      S.rendering = false; side.style.pointerEvents = stage.style.pointerEvents = "";
      if (stage.isConnected) { $("#pgno").disabled = false; $("#prev").disabled = previous <= 1; $("#next").disabled = previous >= S.doc.numPages; }
    }
    if (!stage.isConnected) { result.canvas.width = result.canvas.height = 0; return; }
    S.pageNo = n; S.sel = null; S.cut = null;
    if (!S.parts.length) S.answer = "";
    $("#pgno").value = n; $("#pgno").max = S.doc.numPages; $("#pgn").textContent = S.doc.numPages;
    $("#prev").disabled = n <= 1; $("#next").disabled = n >= S.doc.numPages;
    const { canvas, boxes, texts } = result; S.texts = texts || [];
    if (S.canvas && S.canvas !== canvas) { S.canvas.width = 0; S.canvas.height = 0; }
    S.canvas = canvas; S.boxes = boxes;
    canvas.className = "pagecv"; stage.innerHTML = ""; stage.append(canvas);
    stage.insertAdjacentHTML("beforeend", `<div id=ov class=ov></div>`);
    setMode(touch && boxes.length ? "kaydir" : "ciz");
    $("#hint").textContent = boxes.length ? `${boxes.length} soru bulundu: kesmek istediğine dokun.` : (touch ? "Çiz modunda parmağınla sorunun etrafına kutu çiz." : "Sorunun etrafına kutu çiz.");
    drawOverlay(); panel();
    const first = boxes.find(b => !S.done.has(key(b))); if (first) pick(first);
  }
  const key = b => S.pageNo + ":" + b.no;

  function setMode(m) { S.mode = m; stage.classList.toggle("draw", m === "ciz"); $("#modes").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.m === m)); }
  $("#modes").onclick = e => { const m = e.target.dataset?.m; if (m) setMode(m); };
  $("#prev").onclick = () => run(null, () => showPage(S.pageNo - 1));
  $("#next").onclick = () => run(null, () => showPage(S.pageNo + 1));
  const goTo = () => {
    const el = $("#pgno"), n = parseInt(el.value, 10);
    if (!S.doc) return;
    if (!(n >= 1 && n <= S.doc.numPages)) { toast(`1 ile ${S.doc.numPages} arasında bir sayfa numarası yaz.`, "err"); el.value = S.pageNo; return; }
    el.blur(); if (n !== S.pageNo) run(null, () => showPage(n));
  };
  $("#pgno").onchange = goTo;
  $("#pgno").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); goTo(); } };
  $("#pgno").onfocus = e => e.target.select();

  const pct = v => (v * 100).toFixed(3) + "%";
  const place = (el, r) => Object.assign(el.style, { left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) });
  function drawOverlay() {
    const ov = $("#ov"); if (!ov) return;
    ov.innerHTML = S.boxes.map((b, i) => `<div class="sug ${S.done.has(key(b)) ? "done" : ""}" data-i=${i}><span>${S.done.has(key(b)) ? "✓ " : ""}${b.no}.</span></div>`).join("")
      + (S.sel ? `<div class=sel><i class="h nw" data-h=nw></i><i class="h ne" data-h=ne></i><i class="h sw" data-h=sw></i><i class="h se" data-h=se></i></div>` : "");
    ov.querySelectorAll(".sug").forEach(el => place(el, S.boxes[el.dataset.i]));
    if (S.sel) place(ov.querySelector(".sel"), S.sel);
  }

  function pick(b) {
    S.sel = { x: b.x, y: b.y, w: b.w, h: b.h, no: b.no, mask: b.mask }; if (!S.parts.length) S.answer = ""; drawOverlay(); refreshCut();
    const el = $("#ov .sel"), r = el?.getBoundingClientRect();
    if (r && (r.top < 0 || r.top > innerHeight * 0.45)) scrollTo({ top: scrollY + r.top - 80, behavior: "smooth" });
  }
  // Seçilen bölgedeki yazıdan konu önerisi (taranmış PDF'te yazı yoksa öneri çıkmaz)
  const selText = () => !S.sel ? "" : S.texts.filter(t => t.x + t.w / 2 >= S.sel.x && t.x + t.w / 2 <= S.sel.x + S.sel.w && t.y >= S.sel.y && t.y <= S.sel.y + S.sel.h + .01).map(t => t.s).join(" ");
  function refreshCut() { S.cut = S.sel ? cutRegion(S.canvas, S.sel) : null; S.sug = S.cut ? oner(selText(), S.k.g).filter(id => id !== S.k.a) : []; panel(); }

  /* ---- Dokunma / fare: kutu çiz, köşeden boyutlandır, içinden sürükle, öneriye dokun ---- */
  let drag = null;
  const pt = e => { const r = stage.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), cx: e.clientX, cy: e.clientY }; };
  stage.addEventListener("pointerdown", e => {
    if (!S.canvas || S.rendering || S.saving || e.button > 0) return;
    const p = pt(e), h = e.target.dataset?.h;
    if (h) drag = { type: "resize", h, p0: p, s0: { ...S.sel } };
    else if (e.target.closest(".sel")) drag = { type: "move", p0: p, s0: { ...S.sel } };
    else drag = { type: S.mode === "ciz" ? "draw" : "tap", p0: p };
    if (drag.type !== "tap") { stage.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  stage.addEventListener("pointermove", e => {
    if (!drag || drag.type === "tap") return;
    const p = pt(e), d0 = drag.p0, dx = p.x - d0.x, dy = p.y - d0.y;
    if (drag.type === "draw") {
      if (Math.hypot(p.cx - d0.cx, p.cy - d0.cy) < 8) return;
      S.sel = { x: Math.min(d0.x, p.x), y: Math.min(d0.y, p.y), w: Math.abs(dx), h: Math.abs(dy) };
    } else if (drag.type === "move") {
      const s = drag.s0; S.sel = { ...s, x: Math.min(1 - s.w, Math.max(0, s.x + dx)), y: Math.min(1 - s.h, Math.max(0, s.y + dy)) };
    } else {
      const s = drag.s0; let L = s.x, T = s.y, R = s.x + s.w, B = s.y + s.h;
      if (drag.h.includes("w")) L = Math.min(R - .02, s.x + dx); else R = Math.max(L + .02, R + dx);
      if (drag.h.includes("n")) T = Math.min(B - .01, s.y + dy); else B = Math.max(T + .01, B + dy);
      S.sel = { ...s, x: Math.max(0, L), y: Math.max(0, T), w: Math.min(1, R) - Math.max(0, L), h: Math.min(1, B) - Math.max(0, T) };
    }
    drawOverlay();
  });
  const end = e => {
    if (!drag) return; const d = drag; drag = null;
    const p = pt(e), moved = Math.hypot(p.cx - d.p0.cx, p.cy - d.p0.cy) >= 8;
    if ((d.type === "draw" || d.type === "tap") && !moved) {
      const b = S.boxes.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (b) pick(b);
      return;
    }
    if (d.type === "draw" && S.sel && (S.sel.w < .02 || S.sel.h < .01)) { S.sel = null; drawOverlay(); }
    if (d.type !== "tap") { if (d.type === "draw" && !S.parts.length) S.answer = ""; refreshCut(); }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", () => { drag = null; });

  /* ---- Sağ panel ---- */
  // Parça birleştirme: soru iki yere bölünmüşse her parçayı sırayla kes, sonra tek soru olarak kaydet
  const partsHTML = () => `<div class=partbar><button class="btn sm" id=addpart>➕ Devamını ekle</button>${S.parts.length ? `<span class="mu sm">🧩 ${S.parts.length} parça hazır</span> <button class="btn sm ghost" id=clrparts>Parçaları sil</button>` : ""}</div>`;
  function bindParts() {
    const ap = $("#addpart"); if (ap) ap.onclick = () => { if (S.saving || S.rendering) return; if (!S.cut) return toast("Önce soruyu ya da bölgeyi seç."); S.parts.push({ cv: S.cut, no: S.sel?.no || null, page: S.pageNo }); S.sel = null; S.cut = null; drawOverlay(); panel(); toast("Parça eklendi. Sorunun devamını seç."); };
    const cp = $("#clrparts"); if (cp) cp.onclick = () => { if (S.saving || S.rendering) return; S.parts = []; panel(); };
  }
  function panel() {
    const left = S.boxes.filter(b => !S.done.has(key(b))).length;
    const foot = `<p class="mu sm">Bu dosyadan kaydedilen: <b>${S.saved}</b> soru</p>`;
    if (!S.sel || !S.cut) {
      side.innerHTML = `<h3>Soru seç</h3><p class=mu>${S.boxes.length ? (left ? "Sayfadaki çerçevelerden birine dokun ya da kendin kutu çiz." : "Bu sayfadaki soruların hepsi kaydedildi. ▶ ile sonraki sayfaya geç.") : "Kesmek istediğin sorunun etrafına kutu çiz."}</p>${S.parts.length ? partsHTML() : ""}${foot}`;
      bindParts();
      return;
    }
    side.innerHTML = `<h3>${S.sel.no ? S.sel.no + ". soru" : "Seçilen bölge"}</h3>
      <div class=fl>Soru türü</div>${turHTML(S.tur, "tur")}
      <div class=fl>${S.tur === "bosluk" ? "Doğru cevap (yazılı)" : "Doğru cevap"}</div>${cevapHTML(S.tur, S.answer, "ans")}
      ${partsHTML()}
      <div class=acts2><button class="btn primary commit" id=save>Bankaya kaydet</button><button class="btn ghost" id=cancel>Vazgeç</button></div>
      <div class=prev><img id=pimg alt="kesilen soru"></div>
      <p class="mu sm">Kenarlar otomatik kırpıldı${S.sel.mask ? ", orijinal soru numarası silindi (testte yeniden numaralanacak)" : ""}. Eksik kaldıysa çerçeveyi köşesinden büyüt.</p>
      <div class=fl>Konu <span class="mu sm">· sonraki sorularda da aynı kalır</span></div>
      ${S.sug.length ? `<div class=sugs><span class="mu sm">Önerilen:</span>${S.sug.map(id => `<button class=sugb data-k="${id}">${E(etiket(id))}</button>`).join("")}</div>` : ""}
      ${seciciHTML(S.k)}
      <div class=fl>Zorluk</div><div class=seg id=lvl>${LEVELS.map(([k, t]) => `<button data-l=${k} class="${S.level === k ? "on" : ""}">${t}</button>`).join("")}</div>${foot}`;
    $("#pimg").src = S.cut.toDataURL("image/jpeg", .8);
    $("#tur").onclick = e => { const t = e.target.dataset?.t; if (!t || t === S.tur) return; S.tur = t; S.answer = ""; panel(); };
    cevapBagla($("#ans"), S.tur, () => S.answer, v => { S.answer = v; });
    $("#lvl").onclick = e => { const l = e.target.dataset?.l; if (!l) return; S.level = S.level === l ? "" : l; $("#lvl").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.l === S.level)); };
    seciciBagla(side, S.k, (st, redraw) => { store.set("kg", st.g); if (redraw) panel(); });
    side.querySelectorAll(".sugb").forEach(b => b.onclick = () => { S.k = durum(b.dataset.k); store.set("kg", S.k.g); S.sug = S.sug.filter(x => x !== b.dataset.k); panel(); });
    $("#cancel").onclick = () => { if (S.saving || S.rendering) return; S.sel = null; S.cut = null; S.parts = []; drawOverlay(); panel(); };
    bindParts();
    $("#save").onclick = () => run($("#save"), save);
  }

  async function save() {
    if (!S.cut || S.saving || S.rendering) return;
    if (!S.answer && !confirm(S.tur === "bosluk" ? "Doğru cevabı yazmadın. Yine de kaydedilsin mi?" : "Doğru cevabı işaretlemedin. Yine de kaydedilsin mi?")) return;
    S.saving = true; side.style.pointerEvents = stage.style.pointerEvents = "none";
    try {
    const cut = S.parts.length ? stackCv([...S.parts.map(p => p.cv), S.cut]) : S.cut;
    const firstPart = S.parts[0];
    const big = encode(cut);
    const meta = { thumb: thumb(cut), w: big.w, h: big.h, answer: S.answer, tur: S.tur, kod: S.k.a || S.k.t || "", topic: etiket(S.k.a || S.k.t, true), grade: S.k.g ? String(S.k.g) : "", level: S.level, source: S.name.slice(0, 120), page: firstPart?.page ?? S.pageNo, no: firstPart ? firstPart.no : (S.sel.no || null) };
    await fb.addQuestion(uid, meta, big.img);
    if (!stage.isConnected) return;
    S.saved++;
    const no = S.sel.no; if (no) S.done.add(S.pageNo + ":" + no);
    S.parts.forEach(p => { if (p.no) S.done.add(p.page + ":" + p.no); }); S.parts = [];
    toast(`${no ? no + ". soru" : "Soru"} bankana kaydedildi.`);
    S.sel = null; S.cut = null;
    const next = S.boxes.find(b => !S.done.has(key(b)));
    if (next) pick(next); else { drawOverlay(); panel(); }
    } finally { S.saving = false; side.style.pointerEvents = stage.style.pointerEvents = ""; }
  }

  // Klavye kısayolları (bilgisayarda): A–E cevap, Enter kaydet
  const onKey = e => {
    if (!document.body.contains(stage)) return removeEventListener("keydown", onKey);
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !S.cut) return;
    const k = e.key.toUpperCase();
    if (secenek(S.tur).includes(k)) $(`#ans [data-a=${k}]`)?.click();
    else if (e.key === "Enter") $("#save")?.click();
  };
  addEventListener("keydown", onKey);
}

/* ====================== SORU BANKAM ====================== */
export async function bankaView(ctx) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card full"><div class=row><h1>🗂️ Soru bankam</h1><span class=row><button class="btn primary" id=elle>＋ Elle soru ekle</button><a class="btn primary" href="#/kes">✂️ Yeni soru kes</a></span></div>
    <div id=bank class=mu>Yükleniyor…</div></div>`;
  let all;
  try { all = await fb.listQuestions(uid); } catch (e) { $("#bank").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  $("#elle").onclick = async () => { const q = await manuelForm(ctx, { st: store.get("kg", "") ? { g: store.get("kg", "") } : {} }); if (q && !q.tmp) { all.unshift({ ...q, createdAt: { seconds: Math.floor(Date.now() / 1000) } }); draw(); } };
  // Süzgeç: sınıf → tema → alt başlık (TYMM), "yok" = konusu atanmamış sorular
  const F = Object.assign({ g: "", t: "", a: "", yok: false, level: "" }, store.get("fK", {}));
  let page = 0, bulk = null; // toplu konu atama: seçilen soru kimlikleri
  const K = { g: store.get("kg", ""), t: "", a: "" };
  const match = q => {
    if (F.yok) return !q.kod;
    if (F.a) return q.kod === F.a;
    if (F.t) return q.kod === F.t || String(q.kod || "").startsWith(F.t + ".");
    if (F.g) return bul(q.kod)?.g === +F.g || (!q.kod && String(q.grade) === String(F.g));
    return true;
  };
  const cnt = fn => all.filter(fn).length;

  function draw() {
    if (!all.length) { $("#bank").innerHTML = `<div class="drop mu">Bankan henüz boş. <a href="#/kes">Kesme aracıyla</a> bir PDF'ten soru kesmeye başla.</div>`; return; }
    const list = all.filter(q => match(q) && (!F.level || q.level === F.level)), nYok = cnt(q => !q.kod);
    const pg = pageSlice(list, page); page = pg.index;
    const temalar = F.g ? KONU[F.g] : [], tema = temalar.find(t => t.id === F.t);
    $("#bank").innerHTML = `<div class="row filt">
        <label>Sınıf<select id=fg><option value="">Tümü (${all.length})</option>${SINIFLAR.map(g => `<option value=${g} ${+F.g === g ? "selected" : ""}>${g}. sınıf (${cnt(q => bul(q.kod)?.g === g)})</option>`).join("")}</select></label>
        <label>Tema<select id=ft ${F.g ? "" : "disabled"}><option value="">Tümü</option>${temalar.map((t, i) => `<option value="${t.id}" ${F.t === t.id ? "selected" : ""}>${i + 1}. ${E(t.ad)} (${cnt(q => q.kod === t.id || String(q.kod || "").startsWith(t.id + "."))})</option>`).join("")}</select></label>
        <label>Alt başlık<select id=fa ${F.t ? "" : "disabled"}><option value="">Tümü</option>${(tema?.altlar || []).map(a => `<option value="${a.id}" ${F.a === a.id ? "selected" : ""}>${E(a.ad)} (${cnt(q => q.kod === a.id)})</option>`).join("")}</select></label>
        <label>Zorluk<select id=fl><option value="">Tümü</option>${LEVELS.map(([k, t]) => `<option value=${k} ${k === F.level ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <span class=mu>${list.length} soru</span></div>
      ${nYok ? `<div class="hintbox row"><span>📌 <b>${nYok}</b> sorunun konusu henüz TYMM yapısına göre atanmamış.</span><span class=row><button class="btn sm" id=fyok>${F.yok ? "Tümünü göster" : "Sadece onları göster"}</button>${bulk ? "" : `<button class="btn sm primary" id=bon>Toplu konu ata</button>`}</span></div>` : bulk ? "" : `<div class=row style="justify-content:flex-end"><button class="btn sm" id=bon>☑️ Toplu konu ata</button></div>`}
      ${bulk ? `<div class=bulkbar><b>${bulk.size} soru seçildi</b> <button class="btn sm" id=ball>Filtrelenenlerin hepsini seç</button>${seciciHTML(K, "b")}<span class=row><button class="btn primary commit" id=bok ${bulk.size && K.t ? "" : "disabled"}>Seçilenlere uygula</button><button class="btn ghost" id=bx>Vazgeç</button></span></div>` : ""}
      <div class=qgrid>${pg.items.map(q => `<button class="qc ${bulk?.has(q.id) ? "chosen" : ""}" data-id="${E(q.id)}">${bulk ? `<span class=ord>${bulk.has(q.id) ? "✓" : ""}</span>` : ""}<img src="${E(q.thumb)}" alt="" loading=lazy>
        <span class=qm><b class="ansb ${q.answer ? "" : "none"}">${q.tur === "bosluk" ? (q.answer ? "✎ " + esc(q.answer) : "?") : E(q.answer || "?")}</b>${q.tur && q.tur !== "coktan" ? `<span class=turb>${TUR[q.tur]}</span>` : ""}${q.kod ? `<span class=gr>${bul(q.kod)?.g || ""}</span>` : ""}<span class=tp title="${E(etiket(q.kod) || q.topic || "")}">${E(q.kod ? etiket(q.kod, true) : q.topic ? q.topic + " (eski)" : "Konusuz")}</span>${q.level ? `<span class="lv ${q.level}">${LV[q.level]}</span>` : ""}</span></button>`).join("")}</div>
      ${pageControls(pg)}${list.length ? "" : `<p class=mu>Bu süzgece uyan soru yok.</p>`}`;
    bindPages($("#bank"), step => { page += step; draw(); });
    const save = () => store.set("fK", { g: F.g, t: F.t, a: F.a });
    $("#fg").onchange = e => { page = 0; F.g = e.target.value; F.t = F.a = ""; F.yok = false; save(); draw(); };
    $("#ft").onchange = e => { page = 0; F.t = e.target.value; F.a = ""; save(); draw(); };
    $("#fa").onchange = e => { page = 0; F.a = e.target.value; save(); draw(); };
    $("#fl").onchange = e => { page = 0; F.level = e.target.value; draw(); };
    const yk = $("#fyok"); if (yk) yk.onclick = () => { page = 0; F.yok = !F.yok; draw(); };
    const bon = $("#bon"); if (bon) bon.onclick = () => { bulk = new Set(); draw(); };
    if (bulk) {
      seciciBagla($("#bank"), K, st => { store.set("kg", st.g); draw(); }, "b");
      $("#ball").onclick = () => { list.forEach(q => bulk.add(q.id)); draw(); };
      $("#bx").onclick = () => { bulk = null; draw(); };
      $("#bok").onclick = () => run($("#bok"), async () => {
        const kod = K.a || K.t, data = { kod, topic: etiket(kod, true), grade: String(K.g) };
        for (const id of bulk) await fb.updateQuestion(uid, id, data);
        all.forEach(q => { if (bulk.has(q.id)) Object.assign(q, data); });
        toast(`${bulk.size} sorunun konusu "${etiket(kod, true)}" yapıldı.`); bulk = null; draw();
      });
    }
    $("#bank").querySelectorAll(".qc").forEach(b => b.onclick = () => { if (bulk) { bulk.has(b.dataset.id) ? bulk.delete(b.dataset.id) : bulk.add(b.dataset.id); draw(); } else open(all.find(q => q.id === b.dataset.id)); });
  }

  async function open(q) {
    const st = q.kod ? durum(q.kod) : { g: q.grade && KONU[q.grade] ? +q.grade : "", t: "", a: "" };
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class=mbox><div class=row><h3>Soru</h3><button class="btn sm ghost" id=mx>✕ Kapat</button></div>
      <div class=prev><img id=mimg src="${E(q.thumb)}" alt=""></div>
      <p class="mu sm">${E(q.source || "")}${q.page ? " · sayfa " + q.page : ""}${q.no ? " · " + q.no + ". soru" : ""}${!q.kod && q.topic ? ` · eski konu: <b>${E(q.topic)}</b>` : ""}</p>
      <div class=fl>Soru türü</div>${turHTML(q.tur, "mtur")}
      <div class=fl>Doğru cevap</div><div id=mansw></div>
      <div class=fl>Konu</div><div id=mk>${seciciHTML(st, "m")}</div>
      <div class=fl>Zorluk</div><div class=seg id=mlvl>${LEVELS.map(([k, t]) => `<button data-l=${k} class="${q.level === k ? "on" : ""}">${t}</button>`).join("")}</div>
      <div class=row style="margin-top:14px"><button class="btn danger" id=mdel>🗑 Sil</button><button class="btn primary commit" id=msave>Değişiklikleri kaydet</button></div></div>`;
    document.body.append(m);
    const close = () => m.remove();
    m.onclick = e => { if (e.target === m) close(); };
    m.querySelector("#mx").onclick = close;
    const bindK = () => seciciBagla(m, st, () => { m.querySelector("#mk").innerHTML = seciciHTML(st, "m"); bindK(); }, "m"); bindK();
    let ans = q.answer || "", lvl = q.level || "", ttur = q.tur || "coktan";
    const paintAns = () => { m.querySelector("#mansw").innerHTML = cevapHTML(ttur, ans, "mans"); cevapBagla(m.querySelector("#mans"), ttur, () => ans, v => { ans = v; }); };
    m.querySelector("#mtur").onclick = e => { const t = e.target.dataset?.t; if (!t || t === ttur) return; ttur = t; ans = ""; m.querySelectorAll("#mtur button").forEach(b => b.classList.toggle("on", b.dataset.t === t)); paintAns(); };
    paintAns();
    m.querySelector("#mlvl").onclick = e => { const l = e.target.dataset?.l; if (!l) return; lvl = lvl === l ? "" : l; m.querySelectorAll("#mlvl button").forEach(b => b.classList.toggle("on", b.dataset.l === lvl)); };
    m.querySelector("#msave").onclick = e => run(e.target, async () => {
      const kod = st.a || st.t || "";
      const data = { answer: ans, tur: ttur, level: lvl, ...(kod ? { kod, topic: etiket(kod, true), grade: String(st.g) } : {}) };
      await fb.updateQuestion(uid, q.id, data); Object.assign(q, data); toast("Kaydedildi."); close(); draw();
    });
    m.querySelector("#mdel").onclick = e => { if (!confirm("Bu soru bankandan silinsin mi?")) return; run(e.target, async () => { await fb.deleteQuestion(uid, q.id); all = all.filter(x => x !== q); toast("Soru silindi."); close(); draw(); }); };
    try { const img = await fb.getQuestionImg(uid, q.id); if (img && m.isConnected) m.querySelector("#mimg").src = img; } catch (e) { console.warn(e); }
  }
  draw();
}

/* ---------- Konu dizini: TYMM sınıf → tema → alt başlık, her birinde banktaki soru sayısı ---------- */
export async function dizinView(ctx) {
  const { view, $, E, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card full"><div class=row><h1>📚 Konu dizini</h1><a class="btn ghost" href="#/banka">🗂️ Soru bankam</a></div>
    <p class=mu>TYMM matematik konuları. Sayılar, bu hesabın soru bankasındaki kayıtlı soru sayısıdır.</p><div id=dizin class=mu>Yükleniyor…</div></div>`;
  let qs;
  try { qs = await fb.listQuestions(uid); } catch (e) { $("#dizin").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  const alt = k => qs.filter(q => q.kod === k).length;
  const tema = k => qs.filter(q => q.kod === k || String(q.kod || "").startsWith(k + ".")).length;
  const ac = el => { store.set("fK", { g: +el.dataset.g, t: el.dataset.t, a: el.dataset.a || "", yok: false, level: "" }); location.hash = "#/banka"; };
  const kur = () => $("#dizin").querySelectorAll("li.dzk").forEach(el => el.onclick = () => ac(el));   // alt başlık → bankada o konu; tema başlığı açılır/kapanır
  $("#dizin").innerHTML = SINIFLAR.map(g => `<details class=dz>
      <summary><b>${g}. sınıf</b> <span class=mu>· ${tema(String(g)) || ""}</span></summary>
      ${KONU[g].map((t, i) => `<details class=dzt>
        <summary data-g="${g}" data-t="${t.id}">${i + 1}. ${E(t.ad)} <span class="mu sm">(${tema(t.id)})</span></summary>
        <ul class=dza>${t.altlar.map(a => `<li class=dzk data-g="${g}" data-t="${t.id}" data-a="${a.id}">${E(a.ad)} <span class="mu sm">· ${alt(a.id)} soru</span></li>`).join("")}</ul>
      </details>`).join("")}
    </details>`).join("");
  kur();
}
