// MatAtölye · 2. adım: kesme aracı ve soru bankam
import { openFile, cutRegion, encode, thumb } from "./pdfmotor.js";

const LEVELS = [["kolay", "Kolay"], ["orta", "Orta"], ["zor", "Zor"]];
const LV = Object.fromEntries(LEVELS);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("mt_" + k)) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem("mt_" + k, JSON.stringify(v)) } catch { } }
};
const rememberTopic = t => { if (!t) return; const a = store.get("topics", []).filter(x => x !== t); a.unshift(t); store.set("topics", a.slice(0, 40)); };
const niceTitle = s => { s = String(s || "").replace(/\.(pdf|png|jpe?g|heic|webp)$/i, "").replace(/[_]+/g, " ").trim(); return s ? s.toLocaleLowerCase("tr-TR").replace(/(^|\s)\S/g, m => m.toLocaleUpperCase("tr-TR")) : ""; };

/* ====================== KESME ARACI ====================== */
export function kesView(ctx) {
  const { view, $, E, toast, run, fb, uid } = ctx;
  const touch = matchMedia("(pointer: coarse)").matches;
  const S = { doc: null, name: "", pageNo: 1, canvas: null, boxes: [], done: new Set(), sel: null, cut: null, answer: "", mode: "ciz", saved: 0,
    topic: "", grade: store.get("grade", ""), level: "" };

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
  $("#file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) run(null, () => load(f)); };

  async function load(f) {
    $("#empty").innerHTML = "Dosya açılıyor…";
    S.doc = await openFile(f); S.name = f.name; S.done = new Set(); S.saved = 0;
    S.topic = niceTitle(S.doc.title) || niceTitle(f.name);
    $("#empty").hidden = true; $("#work").hidden = false;
    await showPage(1);
  }

  async function showPage(n) {
    S.pageNo = n; S.sel = null; S.cut = null;
    $("#pgno").value = n; $("#pgno").max = S.doc.numPages; $("#pgn").textContent = S.doc.numPages;
    $("#prev").disabled = n <= 1; $("#next").disabled = n >= S.doc.numPages;
    stage.innerHTML = `<p class="mu pad">Sayfa hazırlanıyor…</p>`;
    if (S.canvas) { S.canvas.width = 0; S.canvas.height = 0; } // iPad belleğini boşalt
    const { canvas, boxes } = await S.doc.page(n);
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
    S.sel = { x: b.x, y: b.y, w: b.w, h: b.h, no: b.no, mask: b.mask }; S.answer = ""; drawOverlay(); refreshCut();
    const el = $("#ov .sel"), r = el?.getBoundingClientRect();
    if (r && (r.top < 0 || r.top > innerHeight * 0.45)) scrollTo({ top: scrollY + r.top - 80, behavior: "smooth" });
  }
  function refreshCut() { S.cut = S.sel ? cutRegion(S.canvas, S.sel) : null; panel(); }

  /* ---- Dokunma / fare: kutu çiz, köşeden boyutlandır, içinden sürükle, öneriye dokun ---- */
  let drag = null;
  const pt = e => { const r = stage.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), cx: e.clientX, cy: e.clientY }; };
  stage.addEventListener("pointerdown", e => {
    if (!S.canvas || e.button > 0) return;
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
    if (d.type !== "tap") { if (d.type === "draw") S.answer = ""; refreshCut(); }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", () => { drag = null; });

  /* ---- Sağ panel ---- */
  function panel() {
    const left = S.boxes.filter(b => !S.done.has(key(b))).length;
    const foot = `<p class="mu sm">Bu dosyadan kaydedilen: <b>${S.saved}</b> soru</p>`;
    if (!S.sel || !S.cut) {
      side.innerHTML = `<h3>Soru seç</h3><p class=mu>${S.boxes.length ? (left ? "Sayfadaki çerçevelerden birine dokun ya da kendin kutu çiz." : "Bu sayfadaki soruların hepsi kaydedildi. ▶ ile sonraki sayfaya geç.") : "Kesmek istediğin sorunun etrafına kutu çiz."}</p>${foot}`;
      return;
    }
    side.innerHTML = `<h3>${S.sel.no ? S.sel.no + ". soru" : "Seçilen bölge"}</h3>
      <div class=fl>Doğru cevap</div><div class="seg ans" id=ans>${"ABCDE".split("").map(c => `<button data-a=${c} class="${S.answer === c ? "on" : ""}">${c}</button>`).join("")}</div>
      <div class=acts2><button class="btn primary" id=save>💾 Bankaya kaydet</button><button class="btn ghost" id=cancel>Vazgeç</button></div>
      <div class=prev><img id=pimg alt="kesilen soru"></div>
      <p class="mu sm">Kenarlar otomatik kırpıldı${S.sel.mask ? ", orijinal soru numarası silindi (testte yeniden numaralanacak)" : ""}. Eksik kaldıysa çerçeveyi köşesinden büyüt.</p>
      <label>Konu<input id=topic list=topics value="${E(S.topic)}" maxlength=80 placeholder="Örn. Dış açıortay"></label>
      <datalist id=topics>${store.get("topics", []).map(t => `<option value="${E(t)}">`).join("")}</datalist>
      <div class=two><label>Sınıf<select id=grade><option value="">—</option>${[5, 6, 7, 8, 9, 10, 11, 12].map(g => `<option ${String(g) === S.grade ? "selected" : ""}>${g}</option>`).join("")}</select></label>
      <div><div class=fl>Zorluk</div><div class=seg id=lvl>${LEVELS.map(([k, t]) => `<button data-l=${k} class="${S.level === k ? "on" : ""}">${t}</button>`).join("")}</div></div></div>${foot}`;
    $("#pimg").src = S.cut.toDataURL("image/jpeg", .8);
    $("#ans").onclick = e => { const a = e.target.dataset?.a; if (!a) return; S.answer = S.answer === a ? "" : a; $("#ans").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.a === S.answer)); };
    $("#lvl").onclick = e => { const l = e.target.dataset?.l; if (!l) return; S.level = S.level === l ? "" : l; $("#lvl").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.l === S.level)); };
    $("#topic").oninput = e => S.topic = e.target.value;
    $("#grade").onchange = e => { S.grade = e.target.value; store.set("grade", S.grade); };
    $("#cancel").onclick = () => { S.sel = null; S.cut = null; drawOverlay(); panel(); };
    $("#save").onclick = () => run($("#save"), save);
  }

  async function save() {
    if (!S.answer && !confirm("Doğru cevabı işaretlemedin. Yine de kaydedilsin mi?")) return;
    const big = encode(S.cut);
    const meta = { thumb: thumb(S.cut), w: big.w, h: big.h, answer: S.answer, topic: S.topic.trim().slice(0, 80), grade: S.grade, level: S.level, source: S.name.slice(0, 120), page: S.pageNo, no: S.sel.no || null };
    await fb.addQuestion(uid, meta, big.img);
    rememberTopic(meta.topic);
    S.saved++;
    const no = S.sel.no; if (no) S.done.add(S.pageNo + ":" + no);
    toast(`${no ? no + ". soru" : "Soru"} bankana kaydedildi.`);
    S.sel = null; S.cut = null;
    const next = S.boxes.find(b => !S.done.has(key(b)));
    if (next) pick(next); else { drawOverlay(); panel(); }
  }

  // Klavye kısayolları (bilgisayarda): A–E cevap, Enter kaydet
  const onKey = e => {
    if (!document.body.contains(stage)) return removeEventListener("keydown", onKey);
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !S.cut) return;
    const k = e.key.toUpperCase();
    if ("ABCDE".includes(k) && k.length === 1) $(`#ans [data-a=${k}]`)?.click();
    else if (e.key === "Enter") $("#save")?.click();
  };
  addEventListener("keydown", onKey);
}

/* ====================== SORU BANKAM ====================== */
export async function bankaView(ctx) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card full"><div class=row><h1>🗂️ Soru bankam</h1><a class="btn primary" href="#/kes">✂️ Yeni soru kes</a></div>
    <div id=bank class=mu>Yükleniyor…</div></div>`;
  let all;
  try { all = await fb.listQuestions(uid); } catch (e) { $("#bank").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  const F = { topic: store.get("fTopic", ""), level: "" };

  function draw() {
    const topics = [...new Set(all.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
    if (F.topic && !topics.includes(F.topic)) F.topic = "";
    const list = all.filter(q => (!F.topic || q.topic === F.topic) && (!F.level || q.level === F.level));
    if (!all.length) { $("#bank").innerHTML = `<div class="drop mu">Bankan henüz boş. <a href="#/kes">Kesme aracıyla</a> bir PDF'ten soru kesmeye başla.</div>`; return; }
    $("#bank").innerHTML = `<div class="row filt">
        <label>Konu<select id=ft><option value="">Tümü (${all.length})</option>${topics.map(t => `<option ${t === F.topic ? "selected" : ""} value="${E(t)}">${E(t)} (${all.filter(q => q.topic === t).length})</option>`).join("")}</select></label>
        <label>Zorluk<select id=fl><option value="">Tümü</option>${LEVELS.map(([k, t]) => `<option value=${k} ${k === F.level ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <span class=mu>${list.length} soru</span></div>
      <div class=qgrid>${list.map(q => `<button class=qc data-id="${E(q.id)}"><img src="${E(q.thumb)}" alt="" loading=lazy>
        <span class=qm><b class="ansb ${q.answer ? "" : "none"}">${q.answer || "?"}</b><span class=tp>${E(q.topic || "Konusuz")}</span>${q.level ? `<span class="lv ${q.level}">${LV[q.level]}</span>` : ""}</span></button>`).join("")}</div>
      ${list.length ? "" : `<p class=mu>Bu süzgece uyan soru yok.</p>`}`;
    $("#ft").onchange = e => { F.topic = e.target.value; store.set("fTopic", F.topic); draw(); };
    $("#fl").onchange = e => { F.level = e.target.value; draw(); };
    $("#bank").querySelectorAll(".qc").forEach(b => b.onclick = () => open(all.find(q => q.id === b.dataset.id)));
  }

  async function open(q) {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class=mbox><div class=row><h3>Soru</h3><button class="btn sm ghost" id=mx>✕ Kapat</button></div>
      <div class=prev><img id=mimg src="${E(q.thumb)}" alt=""></div>
      <p class="mu sm">${E(q.source || "")}${q.page ? " · sayfa " + q.page : ""}${q.no ? " · " + q.no + ". soru" : ""}</p>
      <div class=fl>Doğru cevap</div><div class="seg ans" id=mans>${"ABCDE".split("").map(c => `<button data-a=${c} class="${q.answer === c ? "on" : ""}">${c}</button>`).join("")}</div>
      <label>Konu<input id=mtopic value="${E(q.topic || "")}" maxlength=80></label>
      <div class=two><label>Sınıf<select id=mgrade><option value="">—</option>${[5, 6, 7, 8, 9, 10, 11, 12].map(g => `<option ${String(g) === String(q.grade) ? "selected" : ""}>${g}</option>`).join("")}</select></label>
      <div><div class=fl>Zorluk</div><div class=seg id=mlvl>${LEVELS.map(([k, t]) => `<button data-l=${k} class="${q.level === k ? "on" : ""}">${t}</button>`).join("")}</div></div></div>
      <div class=row><button class="btn danger" id=mdel>🗑 Sil</button><button class="btn primary" id=msave>Değişiklikleri kaydet</button></div></div>`;
    document.body.append(m);
    const close = () => m.remove();
    m.onclick = e => { if (e.target === m) close(); };
    m.querySelector("#mx").onclick = close;
    let ans = q.answer || "", lvl = q.level || "";
    m.querySelector("#mans").onclick = e => { const a = e.target.dataset?.a; if (!a) return; ans = ans === a ? "" : a; m.querySelectorAll("#mans button").forEach(b => b.classList.toggle("on", b.dataset.a === ans)); };
    m.querySelector("#mlvl").onclick = e => { const l = e.target.dataset?.l; if (!l) return; lvl = lvl === l ? "" : l; m.querySelectorAll("#mlvl button").forEach(b => b.classList.toggle("on", b.dataset.l === lvl)); };
    m.querySelector("#msave").onclick = e => run(e.target, async () => {
      const data = { answer: ans, level: lvl, topic: m.querySelector("#mtopic").value.trim().slice(0, 80), grade: m.querySelector("#mgrade").value };
      await fb.updateQuestion(uid, q.id, data); Object.assign(q, data); rememberTopic(data.topic); toast("Kaydedildi."); close(); draw();
    });
    m.querySelector("#mdel").onclick = e => { if (!confirm("Bu soru bankandan silinsin mi?")) return; run(e.target, async () => { await fb.deleteQuestion(uid, q.id); all = all.filter(x => x !== q); toast("Soru silindi."); close(); draw(); }); };
    try { const img = await fb.getQuestionImg(uid, q.id); if (img && m.isConnected) m.querySelector("#mimg").src = img; } catch (e) { console.warn(e); }
  }
  draw();
}
