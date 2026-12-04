// MatAtölye · 3. adım: test oluşturucu (A4 önizleme, A/B kitapçık, cevap anahtarı, PDF)
import { makePdf } from "./pdfyaz.js";
import { odevPublishModal } from "./odev.js";

const PW = 210, PH = 297, M = 12, FOOT = 10, NUMW = 7, GAP = 8;   // milimetre
const PX_PER_MM_SRC = 2000 / 210;                                  // kesme aracının sayfa çözünürlüğü
const FONT = '-apple-system, "Segoe UI", Arial, sans-serif';
const pt = v => v * 0.3528;                                        // punto → mm
const DEF = { title: "", school: "", exam: "", lesson: "", student: true, timeScore: true, duration: "", cols: 2, space: 10, scale: 100, ab: false, seed: 1, qs: [] };

const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function shuffled(arr, seed) {
  if (arr.length < 2) return [...arr];
  for (let k = 0; k < 20; k++) {
    const r = rng(seed + k * 7919), a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.some((x, i) => x !== arr[i])) return a;
  }
  return [...arr].reverse();
}

/* ---------------- Sayfa yerleşimi (mm) ---------------- */
// Doğru/yanlış ve boşluk soruların altına eklenen cevap alanının yüksekliği (mm)
const exH = q => q.tur === "dy" ? 9 : q.tur === "bosluk" ? 10 : 0;
export function layout(T, qs) {
  const headH = T.school || T.exam || T.student || T.timeScore ? 30 : 10;
  const colW = (PW - 2 * M - (T.cols - 1) * GAP) / T.cols, imgMax = colW - NUMW;
  const pages = []; let page, col, y, top;
  const newPage = () => { page = { items: [], top: pages.length ? M + 8 : M + headH + 4 }; pages.push(page); col = 0; top = page.top; y = top; };
  newPage();
  const bottom = PH - M - FOOT;
  qs.forEach((q, i) => {
    let w = Math.min(imgMax, (q.w / PX_PER_MM_SRC) * T.scale / 100), h = w * q.h / q.w;
    const ex = exH(q), maxH = bottom - (M + 8) - ex;
    if (h > maxH) { w *= maxH / h; h = maxH; }
    if (y + h + ex > bottom && y > top) {
      col++; if (col >= T.cols) newPage(); else y = top;
    }
    page.items.push({ q, n: i + 1, x: M + col * (colW + GAP), y, w, ih: h, h: h + ex, ex });
    y += h + ex + Math.max(4, T.space);
  });
  return { pages, colW, headH };
}

/* ---------------- Çizim (tuval) ---------------- */
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fitText(c, s, maxW) { if (c.measureText(s).width <= maxW) return s; while (s.length > 1 && c.measureText(s + "…").width > maxW) s = s.slice(0, -1); return s + "…"; }

export function drawPage(T, L, pi, book, imgs, k) {
  const cv = document.createElement("canvas"); cv.width = Math.round(PW * k); cv.height = Math.round(PH * k);
  const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.scale(k, k);
  c.fillStyle = "#111"; c.strokeStyle = "#111"; c.textBaseline = "alphabetic";
  const P = L.pages[pi], font = (s, b) => c.font = `${b ? "700 " : ""}${pt(s)}px ${FONT}`;
  const book1 = T.ab ? book : "";
  if (pi === 0) {
    const hh = L.headH; c.lineWidth = 0.3; rrect(c, M, M, PW - 2 * M, hh, 2); c.stroke();
    const right = book1 ? 16 : 0;
    if (book1) { c.lineWidth = 0.4; rrect(c, PW - M - 14, M + 3, 11, 11, 1.5); c.stroke(); font(20, 1); c.textAlign = "center"; c.fillText(book1, PW - M - 8.5, M + 11.8); font(6.5); c.fillText("KİTAPÇIK", PW - M - 8.5, M + 18); }
    c.textAlign = "center"; const cx = PW / 2 - right / 2, mw = PW - 2 * M - 8 - right * 2;
    let ty = M + 6.5;
    if (T.school) { font(10.5, 1); c.fillText(fitText(c, T.school, mw), cx, ty); ty += 5.5; }
    if (T.exam || T.lesson) { font(12.5, 1); c.fillText(fitText(c, [T.exam, T.lesson].filter(Boolean).join(" · "), mw), cx, ty); ty += 6; }
    c.textAlign = "left"; font(9.5);
    let ly = M + hh - (T.student && T.timeScore ? 9 : 4.5);
    if (T.student) { c.fillText("Adı Soyadı: ....................................................   Numara: ...............   Sınıf: ...........", M + 4, ly); ly += 5.5; }
    if (T.timeScore) { c.fillText(`Süre: ${T.duration ? T.duration + " dakika" : "..........."}      Soru sayısı: ${L.count}      Puan: ...............`, M + 4, ly); }
  } else {
    font(8.5); c.fillStyle = "#555"; c.textAlign = "left"; c.fillText(fitText(c, [T.exam || T.lesson, book1 && book1 + " kitapçığı"].filter(Boolean).join(" · "), 150), M, M + 4);
    c.lineWidth = 0.2; c.strokeStyle = "#999"; c.beginPath(); c.moveTo(M, M + 6); c.lineTo(PW - M, M + 6); c.stroke(); c.fillStyle = "#111"; c.strokeStyle = "#111";
  }
  if (T.cols > 1) { c.lineWidth = 0.2; c.strokeStyle = "#999"; for (let i = 1; i < T.cols; i++) { const x = M + i * (L.colW + GAP) - GAP / 2; c.beginPath(); c.moveTo(x, P.top); c.lineTo(x, PH - M - FOOT); c.stroke(); } c.strokeStyle = "#111"; }
  for (const it of P.items) {
    font(11, 1); c.textAlign = "left"; c.fillText(it.n + ".", it.x, it.y + pt(11) * 0.85);
    const im = imgs(it.q); if (im) c.drawImage(im, it.x + NUMW, it.y, it.w, it.ih);
    if (it.ex) { // cevap alanı: D ( ) Y ( ) ya da çizgili boşluk
      const by = it.y + it.ih + 1, x0 = it.x + NUMW; c.textAlign = "left"; c.lineWidth = 0.25;
      if (it.q.tur === "dy") { font(11, 1); c.fillText("D ( )", x0 + 2, by + 6); c.fillText("Y ( )", x0 + 30, by + 6); }
      else { font(9); c.fillText("Cevap:", x0, by + 6); c.beginPath(); c.moveTo(x0 + 13, by + 6.5); c.lineTo(it.x + it.w, by + 6.5); c.stroke(); }
    }
  }
  font(8.5); c.fillStyle = "#555"; c.textAlign = "center"; c.fillText(`${pi + 1} / ${L.pages.length}`, PW / 2, PH - M + 1);
  if (book1) { c.textAlign = "right"; c.fillText(book1 + " kitapçığı", PW - M, PH - M + 1); }
  return cv;
}

export function drawKey(T, books, k) {
  const cv = document.createElement("canvas"); cv.width = Math.round(PW * k); cv.height = Math.round(PH * k);
  const c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.scale(k, k); c.fillStyle = "#111"; c.strokeStyle = "#111";
  const font = (s, b) => c.font = `${b ? "700 " : ""}${pt(s)}px ${FONT}`;
  c.textAlign = "center"; font(14, 1); c.fillText("CEVAP ANAHTARI", PW / 2, M + 8);
  font(10); c.fillStyle = "#444"; c.fillText([T.school, T.exam, T.lesson].filter(Boolean).join(" · "), PW / 2, M + 14); c.fillStyle = "#111";
  let y = M + 26;
  for (const [name, list] of books) {
    font(12, 1); c.textAlign = "left"; c.fillText(name, M, y); y += 4;
    const per = 10, cw = (PW - 2 * M) / per, rh = 13;
    for (let r = 0; r < Math.ceil(list.length / per); r++) {
      for (let j = 0; j < per; j++) {
        const i = r * per + j; if (i >= list.length) break;
        const x = M + j * cw; c.lineWidth = 0.25; c.strokeRect(x, y, cw, rh);
        c.textAlign = "center"; font(8.5); c.fillStyle = "#666"; c.fillText(i + 1 + ".", x + cw / 2, y + 4.3);
        const q = list[i];
        if (q.tur === "bosluk") { font(7.5, 1); c.fillStyle = q.answer ? "#111" : "#b3261e"; c.fillText(fitText(c, q.answer || "?", cw - 1.5), x + cw / 2, y + 10.8); }
        else { font(13, 1); c.fillStyle = q.answer ? "#111" : "#b3261e"; c.fillText(q.answer || "?", x + cw / 2, y + 10.8); }
        c.fillStyle = "#111";
      }
      y += rh;
    }
    y += 12;
  }
  if (books.some(([, l]) => l.some(q => !q.answer))) { font(9); c.textAlign = "left"; c.fillStyle = "#b3261e"; c.fillText("? : Bu sorunun cevabı soru bankasında işaretlenmemiş.", M, y); }
  return cv;
}

/* ====================== TESTLERİM (liste) ====================== */
export async function testsView(ctx) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>📝 Testlerim</h1><a class="btn primary" href="#/test/yeni">＋ Yeni test</a></div><div id=tl class=mu>Yükleniyor…</div></div>`;
  let list; try { list = await fb.listTests(uid); } catch (e) { $("#tl").innerHTML = `<p class=err>${E(msg(e))}</p>`; return; }
  const draw = () => {
    if (!list.length) { $("#tl").innerHTML = `<div class="drop mu">Henüz kayıtlı testin yok. <a href="#/test/yeni">Yeni test</a> oluştur.</div>`; return; }
    $("#tl").innerHTML = `<div class=tw><table><tr><th>Test</th><th>Soru</th><th>Son değişiklik</th><th></th></tr>${list.map(t => `<tr><td><a href="#/test/${E(t.id)}"><b>${E(t.title || t.exam || "Adsız test")}</b></a><br><span class="mu sm">${E(t.school || "")}</span></td><td>${(t.qs || []).length}</td>
      <td>${t.updatedAt?.seconds ? new Date(t.updatedAt.seconds * 1000).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
      <td class=acts><a class="btn sm" href="#/test/${E(t.id)}">Aç</a><button class="btn sm" data-odev="${E(t.id)}">📝 Ödev</button><button class="btn sm danger" data-del="${E(t.id)}">Sil</button></td></tr>`).join("")}</table></div>`;
    $("#tl").querySelectorAll("[data-odev]").forEach(b => b.onclick = () => run(b, () => odevPublishModal(ctx, list.find(t => t.id === b.dataset.odev))));
    $("#tl").querySelectorAll("[data-del]").forEach(b => b.onclick = () => { if (!confirm("Bu test silinsin mi? (Bankadaki sorular silinmez.)")) return; run(b, async () => { await fb.deleteTest(uid, b.dataset.del); list = list.filter(t => t.id !== b.dataset.del); toast("Test silindi."); draw(); }); });
  };
  draw();
}

/* ====================== TEST OLUŞTURUCU ====================== */
export async function builderView(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg, profile } = ctx;
  view.innerHTML = `<div class="card full"><p class=mu>Yükleniyor…</p></div>`;
  let bank, T;
  try {
    bank = (await fb.listQuestions(uid)).sort((a, b) => (a.createdAt?.seconds || 9e9) - (b.createdAt?.seconds || 9e9)); // kesilme sırası: PDF'teki sıra korunur
    T = id && id !== "yeni" ? { ...DEF, ...(await fb.getTest(uid, id)) } : { ...DEF, school: profile?.school || "", seed: Math.floor(Math.random() * 1e9) };
  } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!T) { view.innerHTML = `<div class=card><p class=err>Test bulunamadı.</p><a href="#/test">Testlerim</a></div>`; return; }
  let testId = id && id !== "yeni" ? id : null, dirty = false;
  const byId = Object.fromEntries(bank.map(q => [q.id, q]));
  T.qs = (T.qs || []).filter(x => byId[x]);
  const full = {}, thumbs = {}, loading = {};
  const F = { topic: "", level: "" };
  let tab = T.qs.length ? "sira" : "sec", pv = "A";

  view.innerHTML = `<div class="card full tb">
    <div class=row><h1>📝 Test oluşturucu</h1><div class=row><a class=btn href="#/test">Testlerim</a><button class="btn primary" id=save>💾 Kaydet</button></div></div>
    <div class=tbwrap>
      <section class=tbleft>
        <div class=tabs><button class=tab data-t=sec>1 · Soru seç</button><button class=tab data-t=sira>2 · Sırala <span id=cnt class=pill></span></button><button class=tab data-t=ayar>3 · Kâğıt</button></div>
        <div id=pane></div>
      </section>
      <section class=tbright>
        <div class="row pvbar"><div class=seg id=pvseg></div>
          <div class=row><button class="btn" id=dlkey>🔑 Cevap anahtarı PDF</button><button class="btn primary" id=dl>⬇️ Test PDF</button></div></div>
        <div id=pv class=pvpages></div>
      </section>
    </div></div>`;
  const pane = $("#pane");

  /* ---------- görsel yükleme ---------- */
  const imgOf = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const imgs = q => full[q.id] || thumbs[q.id] || null;
  async function ensure(ids, withFull) {
    await Promise.all(ids.map(async id => {
      const q = byId[id];
      if (!thumbs[id] && q.thumb) thumbs[id] = await imgOf(q.thumb);
      if (withFull && !full[id]) {
        loading[id] ??= fb.getQuestionImg(uid, id).then(s => s ? imgOf(s) : null).then(im => { if (im) full[id] = im; }).catch(e => console.warn(e));
        await loading[id];
      }
    }));
  }

  /* ---------- sekmeler ---------- */
  function setTab(t) { tab = t; document.querySelectorAll(".tbleft .tab").forEach(b => b.classList.toggle("on", b.dataset.t === t)); ({ sec: paneSec, sira: paneSira, ayar: paneAyar })[t](); }
  document.querySelectorAll(".tbleft .tab").forEach(b => b.onclick = () => setTab(b.dataset.t));
  const changed = () => { dirty = true; $("#cnt").textContent = T.qs.length || ""; schedule(); };

  function paneSec() {
    if (!bank.length) { pane.innerHTML = `<div class="drop mu">Bankan boş. Önce <a href="#/kes">kesme aracıyla</a> soru kes.</div>`; return; }
    const topics = [...new Set(bank.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
    const list = bank.filter(q => (!F.topic || q.topic === F.topic) && (!F.level || q.level === F.level));
    pane.innerHTML = `<div class="row filt"><label>Konu<select id=ft><option value="">Tümü</option>${topics.map(t => `<option ${t === F.topic ? "selected" : ""} value="${E(t)}">${E(t)}</option>`).join("")}</select></label>
      <label>Zorluk<select id=fl><option value="">Tümü</option><option value=kolay>Kolay</option><option value=orta>Orta</option><option value=zor>Zor</option></select></label></div>
      <div class="row sm"><span class=mu>${list.length} soru · dokunarak ekle / çıkar</span><span class=row><button class="btn sm" id=addall>Hepsini ekle</button><button class="btn sm ghost" id=clr>Seçimi temizle</button></span></div>
      <div class="qgrid pick">${list.map(q => { const n = T.qs.indexOf(q.id) + 1; return `<button class="qc ${n ? "chosen" : ""}" data-id="${E(q.id)}">${n ? `<span class=ord>${n}</span>` : ""}<img src="${E(q.thumb)}" alt="" loading=lazy><span class=qm><b class="ansb ${q.answer ? "" : "none"}">${q.answer || "?"}</b><span class=tp>${E(q.topic || "Konusuz")}</span></span></button>`; }).join("")}</div>`;
    $("#fl").value = F.level;
    $("#ft").onchange = e => { F.topic = e.target.value; paneSec(); };
    $("#fl").onchange = e => { F.level = e.target.value; paneSec(); };
    $("#addall").onclick = () => { list.forEach(q => { if (!T.qs.includes(q.id)) T.qs.push(q.id); }); changed(); paneSec(); };
    $("#clr").onclick = () => { if (T.qs.length && !confirm("Seçilen tüm sorular testten çıkarılsın mı?")) return; T.qs = []; changed(); paneSec(); };
    pane.querySelectorAll(".qc").forEach(b => b.onclick = () => { const id = b.dataset.id, i = T.qs.indexOf(id); i >= 0 ? T.qs.splice(i, 1) : T.qs.push(id); changed(); paneSec(); });
  }

  function paneSira() {
    if (!T.qs.length) { pane.innerHTML = `<p class=mu>Henüz soru seçmedin. <a href="#" id=go1>1 · Soru seç</a> sekmesinden ekle.</p>`; $("#go1").onclick = e => { e.preventDefault(); setTab("sec"); }; return; }
    pane.innerHTML = `<p class="mu sm">☰ tutamağından sürükleyerek ya da oklarla sırayı değiştir.</p><ol class=sira id=sira>${T.qs.map((id, i) => { const q = byId[id]; return `<li data-id="${E(id)}"><span class=hd title="Sürükle">☰</span><b class=no>${i + 1}.</b><img src="${E(q.thumb)}" alt=""><span class="ansb ${q.answer ? "" : "none"}">${q.answer || "?"}</span>
      <span class=ar><button class="btn sm" data-up>▲</button><button class="btn sm" data-dn>▼</button><button class="btn sm danger" data-rm>✕</button></span></li>`; }).join("")}</ol>`;
    const ol = $("#sira");
    const sync = () => { T.qs = [...ol.children].map(li => li.dataset.id); [...ol.children].forEach((li, i) => li.querySelector(".no").textContent = i + 1 + "."); changed(); };
    ol.onclick = e => {
      const li = e.target.closest("li"); if (!li) return;
      if (e.target.closest("[data-up]") && li.previousElementSibling) { ol.insertBefore(li, li.previousElementSibling); sync(); }
      else if (e.target.closest("[data-dn]") && li.nextElementSibling) { ol.insertBefore(li.nextElementSibling, li); sync(); }
      else if (e.target.closest("[data-rm]")) { li.remove(); sync(); if (!T.qs.length) paneSira(); }
    };
    let drag = null;
    ol.addEventListener("pointerdown", e => { const h = e.target.closest(".hd"); if (!h) return; e.preventDefault(); drag = h.closest("li"); drag.classList.add("drag"); h.setPointerCapture(e.pointerId); });
    ol.addEventListener("pointermove", e => {
      if (!drag) return;
      for (const li of ol.children) { if (li === drag) continue; const r = li.getBoundingClientRect();
        if (e.clientY > r.top && e.clientY < r.bottom) { ol.insertBefore(drag, e.clientY < r.top + r.height / 2 ? li : li.nextElementSibling); break; } }
      const r = ol.getBoundingClientRect(); if (e.clientY > innerHeight - 40) scrollBy(0, 12); else if (e.clientY < 40) scrollBy(0, -12);
    });
    const end = () => { if (!drag) return; drag.classList.remove("drag"); drag = null; sync(); };
    ol.addEventListener("pointerup", end); ol.addEventListener("pointercancel", end);
  }

  function paneAyar() {
    pane.innerHTML = `
      <label>Okul adı<input id=s_school value="${E(T.school)}" maxlength=100></label>
      <div class=two2><label>Sınav adı<input id=s_exam value="${E(T.exam)}" maxlength=80 placeholder="Örn. 1. Dönem 2. Yazılı"></label><label>Ders / konu<input id=s_lesson value="${E(T.lesson)}" maxlength=60 placeholder="Örn. 10. Sınıf Matematik"></label></div>
      <label class=check><input type=checkbox id=s_student ${T.student ? "checked" : ""}> <span>Ad soyad / numara / sınıf alanı</span></label>
      <label class=check><input type=checkbox id=s_ts ${T.timeScore ? "checked" : ""}> <span>Süre ve puan alanı</span></label>
      <label>Süre (dakika)<input id=s_dur type=number inputmode=numeric min=0 max=300 value="${E(T.duration)}" placeholder="boş bırakılabilir"></label>
      <div class=fl>Sütun</div><div class=seg id=s_cols><button data-v=1>Tek sütun</button><button data-v=2>İki sütun</button></div>
      <div class=fl>Sorular arası cevap boşluğu: <b id=v_space></b></div><input type=range id=s_space min=0 max=120 step=2 value="${T.space}">
      <div class=fl>Soru boyutu: <b id=v_scale></b></div><input type=range id=s_scale min=60 max=140 step=5 value="${T.scale}">
      <label class=check><input type=checkbox id=s_ab ${T.ab ? "checked" : ""}> <span>A ve B kitapçığı (B'de soru sırası karışık)</span></label>
      <button class="btn sm" id=s_shuf ${T.ab ? "" : "hidden"}>🔀 B kitapçığını yeniden karıştır</button>`;
    const lab = () => { $("#v_space").textContent = T.space ? (T.space / 10).toLocaleString("tr-TR") + " cm" : "yok"; $("#v_scale").textContent = "%" + T.scale; $("#s_cols").querySelectorAll("button").forEach(b => b.classList.toggle("on", +b.dataset.v === T.cols)); };
    lab();
    const bind = (sel, key, f = v => v) => $(sel).oninput = e => { T[key] = f(e.target.type === "checkbox" ? e.target.checked : e.target.value); lab(); changed(); };
    bind("#s_school", "school"); bind("#s_exam", "exam"); bind("#s_lesson", "lesson"); bind("#s_student", "student"); bind("#s_ts", "timeScore");
    bind("#s_dur", "duration"); bind("#s_space", "space", Number); bind("#s_scale", "scale", Number);
    $("#s_ab").onchange = e => { T.ab = e.target.checked; $("#s_shuf").hidden = !T.ab; if (!T.ab) pv = "A"; changed(); };
    $("#s_cols").onclick = e => { const v = +e.target.dataset?.v; if (v) { T.cols = v; lab(); changed(); } };
    $("#s_shuf").onclick = () => { T.seed = Math.floor(Math.random() * 1e9); changed(); pv = "B"; toast("B kitapçığı yeniden karıştırıldı."); };
  }

  /* ---------- önizleme ---------- */
  const books = () => { const A = T.qs.map(id => byId[id]); return T.ab ? [["A", A], ["B", shuffled(T.qs, T.seed).map(id => byId[id])]] : [["A", A]]; };
  let timer = 0, gen = 0;
  function schedule() { clearTimeout(timer); timer = setTimeout(preview, 150); }
  async function preview() {
    const my = ++gen;
    const opts = [["A", T.ab ? "A kitapçığı" : "Test"], ...(T.ab ? [["B", "B kitapçığı"]] : []), ["K", "Cevap anahtarı"]];
    if (!opts.some(o => o[0] === pv)) pv = "A";
    $("#pvseg").innerHTML = opts.map(([k, t]) => `<button data-p=${k} class="${k === pv ? "on" : ""}">${t}</button>`).join("");
    const box = $("#pv");
    if (!T.qs.length) { box.innerHTML = `<div class="drop mu">Önizleme burada görünecek. Soldan soru seç.</div>`; return; }
    await ensure(T.qs, false); if (my !== gen) return;
    const k = Math.min(4, Math.max(2.4, (box.clientWidth || 600) * (devicePixelRatio || 1) / PW));
    const bk = books();
    let pages;
    if (pv === "K") pages = [drawKey(T, bk.map(([n, l]) => [T.ab ? n + " kitapçığı" : "Cevaplar", l]), k)];
    else { const list = bk.find(b => b[0] === pv)[1]; const L = layout(T, list); L.count = list.length; pages = L.pages.map((_, i) => drawPage(T, L, i, pv, imgs, k)); }
    box.innerHTML = ""; pages.forEach(cv => { cv.className = "a4"; box.append(cv); });
    // tam çözünürlüklü görselleri arkadan yükle, gelince önizlemeyi tazele
    if (T.qs.some(id => !full[id])) ensure(T.qs, true).then(() => { if (my === gen) schedule(); });
  }
  $("#pvseg").onclick = e => { const p = e.target.dataset?.p; if (p) { pv = p; preview(); } };

  /* ---------- PDF ---------- */
  const fname = s => (String(s || "test").replace(/[\\/:*?"<>|]+/g, "").trim() || "test").slice(0, 60);
  function download(bytes, name) {
    const blob = new Blob([bytes], { type: "application/pdf" }), url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const K = 200 / 25.4; // 200 dpi
  const toJpeg = cv => { const s = cv.toDataURL("image/jpeg", 0.9); cv.width = 0; return Uint8Array.from(atob(s.split(",")[1]), ch => ch.charCodeAt(0)); };
  $("#dl").onclick = () => run($("#dl"), async () => {
    if (!T.qs.length) return toast("Önce teste soru ekle.", "err");
    await ensure(T.qs, true);
    const miss = T.qs.filter(id => !full[id]).length; if (miss) toast(`${miss} sorunun büyük görseli yüklenemedi, küçük hâli kullanıldı.`, "err");
    const out = [];
    for (const [name, list] of books()) { const L = layout(T, list); L.count = list.length; for (let i = 0; i < L.pages.length; i++) { out.push(toJpeg(drawPage(T, L, i, name, imgs, K))); await new Promise(r => setTimeout(r)); } }
    download(makePdf(out.map(j => ({ jpeg: j, w: Math.round(PW * K), h: Math.round(PH * K) })), PW, PH), fname(T.exam || T.lesson || "test") + ".pdf");
  });
  $("#dlkey").onclick = () => run($("#dlkey"), async () => {
    if (!T.qs.length) return toast("Önce teste soru ekle.", "err");
    const cv = drawKey(T, books().map(([n, l]) => [T.ab ? n + " kitapçığı" : "Cevaplar", l]), K);
    download(makePdf([{ jpeg: toJpeg(cv), w: Math.round(PW * K), h: Math.round(PH * K) }], PW, PH), fname(T.exam || T.lesson || "test") + " - cevap anahtarı.pdf");
  });

  /* ---------- kaydet ---------- */
  $("#save").onclick = () => run($("#save"), async () => {
    const data = { title: (T.exam || T.lesson || "Adsız test").slice(0, 100), school: T.school, exam: T.exam, lesson: T.lesson, student: T.student, timeScore: T.timeScore, duration: String(T.duration || ""),
      cols: T.cols, space: T.space, scale: T.scale, ab: T.ab, seed: T.seed, qs: T.qs };
    testId = await fb.saveTest(uid, testId, data); dirty = false;
    if (location.hash !== "#/test/" + testId) history.replaceState(null, "", "#/test/" + testId);
    toast("Test kaydedildi.");
  });
  const leave = e => { if (!document.body.contains(pane)) return removeEventListener("beforeunload", leave); if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  addEventListener("beforeunload", leave);

  $("#cnt").textContent = T.qs.length || "";
  setTab(tab); preview();
  addEventListener("resize", function rs() { if (!document.body.contains(pane)) return removeEventListener("resize", rs); schedule(); });
}
