// MatAtölye · 3. adım: test oluşturucu (A4 önizleme, A/B kitapçık, cevap anahtarı, PDF)
import { pageSlice, pageControls, bindPages } from "./perf.js";
import { makePdf } from "./pdfyaz.js";
import { odevPublishModal, waitFor } from "./odev.js";
import { seciliSorularAl, seciliSorulariTemizle, zorlukEtiketi } from "./soru-depo.js";
import {
  merkeziSoruyuUyarla,
  depoRefsTopla,
  depoReferanslariniCoz,
  soruCozumleriHazirla,
  soruGorselGetir,
  kaynakSeciciHTML,
  kaynakSeciciBagla,
  mountMerkeziKademeli
} from "./soru-kaynak.js";

const PW = 210, PH = 297, M = 12, FOOT = 10, NUMW = 7, GAP = 8;   // milimetre
const PX_PER_MM_SRC = 2000 / 210;                                  // kesme aracının sayfa çözünürlüğü
const FONT = '-apple-system, "Segoe UI", Arial, sans-serif';
const pt = v => v * 0.3528;                                        // punto → mm
const DEF = { title: "", school: "", exam: "", lesson: "", student: true, timeScore: true, duration: "", cols: 2, space: 10, scale: 100, ab: false, seed: 1, qs: [], depoRefs: {} };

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
  const headH = T.school || T.exam || T.lesson || T.student || T.timeScore || T.ab ? 30 : 10;
  const colW = (PW - 2 * M - (T.cols - 1) * GAP) / T.cols, imgMax = colW - NUMW;
  const pages = []; let page, col, y, top;
  const newPage = () => { page = { items: [], top: pages.length ? M + 8 : M + headH + 4 }; pages.push(page); col = 0; top = page.top; y = top; };
  newPage();
  const bottom = PH - M - FOOT;
  qs.forEach((q, i) => {
    if (!(Number.isFinite(q.w) && Number.isFinite(q.h) && q.w > 0 && q.h > 0)) throw new Error((i + 1) + ". sorunun görsel boyutu geçersiz.");
    let w = Math.min(imgMax, (q.w / PX_PER_MM_SRC) * T.scale / 100), h = w * q.h / q.w;
    const ex = exH(q);
    if (y + Math.min(h, bottom - top - ex) + ex > bottom + 1e-6 && y > top) {
      col++; if (col >= T.cols) newPage(); else y = top;
    }
    const maxH = bottom - y - ex;
    if (h > maxH) { w *= maxH / h; h = maxH; }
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
    else { font(8); c.fillText("Görsel yüklenemedi", it.x + NUMW, it.y + 4); }
    if (it.ex) { // cevap alanı: D ( ) Y ( ) ya da çizgili boşluk
      const by = it.y + it.ih + 1, x0 = it.x + NUMW; c.textAlign = "left"; c.lineWidth = 0.25;
      if (it.q.tur === "dy") { font(11, 1); c.fillText("D ( )", x0 + 2, by + 6); c.fillText("Y ( )", x0 + 30, by + 6); }
      else { font(9); c.fillText("Cevap:", x0, by + 6); c.beginPath(); c.moveTo(x0 + 13, by + 6.5); c.lineTo(it.x + L.colW, by + 6.5); c.stroke(); }
    }
  }
  font(8.5); c.fillStyle = "#555"; c.textAlign = "center"; c.fillText(`${pi + 1} / ${L.pages.length}`, PW / 2, PH - M + 1);
  if (book1) { c.textAlign = "right"; c.fillText(book1 + " kitapçığı", PW - M, PH - M + 1); }
  return cv;
}

// Çok sayıda soru ve uzun yazılı cevaplar için tüm anahtar sayfalarını üret.
export function drawKey(T, books, k, emit = null) {
  const pages = [], per = 10, cw = (PW - 2 * M) / per, bottom = PH - M - FOOT;
  let c, cv, y, pageNo = 0;
  const font = (s, b) => c.font = `${b ? "700 " : ""}${pt(s)}px ${FONT}`;
  function finishPage() {
    if (!emit || !cv) return;
    font(8.5); c.fillStyle = "#555"; c.textAlign = "center"; c.fillText(String(pageNo), PW / 2, PH - M + 1);
    emit(cv);
  }
  function newPage() {
    finishPage(); pageNo++;
    cv = document.createElement("canvas"); cv.width = Math.round(PW * k); cv.height = Math.round(PH * k);
    if (!emit) pages.push(cv); c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.scale(k, k);
    c.fillStyle = "#111"; c.strokeStyle = "#111"; c.textAlign = "center"; font(14, 1);
    c.fillText("CEVAP ANAHTARI", PW / 2, M + 8);
    font(10); c.fillStyle = "#444";
    c.fillText(fitText(c, [T.school, T.exam, T.lesson].filter(Boolean).join(" · "), PW - 2 * M), PW / 2, M + 14);
    c.fillStyle = "#111"; y = M + 23;
  }
  function heading(name, continued = false) {
    font(12, 1); c.textAlign = "left";
    c.fillText(name + (continued ? " (devam)" : ""), M, y + 4); y += 8;
  }
  function linesOf(q) {
    const val = String(q.answer || "?");
    if (val.length > 120) throw new Error("Cevap anahtarında 120 karakterden uzun bir cevap var. Soru bankasından kısalt.");
    font(q.tur === "bosluk" ? 7.5 : 11, 1);
    const lines = []; let line = "";
    for (const ch of val) {
      if (line && c.measureText(line + ch).width > cw - 2) { lines.push(line); line = ""; }
      line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }
  newPage();
  for (const [name, list] of books) {
    if (!list.length) continue;
    let first = true;
    for (let start = 0; start < list.length; start += per) {
      const group = list.slice(start, start + per);
      const rows = group.map(linesOf);
      const rh = Math.max(13, 8 + 4 * Math.max(...rows.map(r => r.length)));
      if (y + rh + (first ? 8 : 0) > bottom) { newPage(); heading(name, !first); first = false; }
      if (first) { heading(name); first = false; }
      group.forEach((q, j) => {
        const x = M + j * cw; c.lineWidth = 0.25; c.strokeRect(x, y, cw, rh);
        c.textAlign = "center"; font(8.5); c.fillStyle = "#666"; c.fillText(start + j + 1 + ".", x + cw / 2, y + 4.3);
        font(q.tur === "bosluk" ? 7.5 : 11, 1); c.fillStyle = q.answer ? "#111" : "#b3261e";
        rows[j].forEach((line, i) => c.fillText(line, x + cw / 2, y + 9.8 + 4 * i));
        c.fillStyle = "#111";
      });
      y += rh;
    }
    y += 8;
  }
  if (books.some(([, l]) => l.some(q => !q.answer))) {
    if (y + 6 > bottom) newPage();
    font(9); c.textAlign = "left"; c.fillStyle = "#b3261e";
    c.fillText("? : Bu sorunun cevabı soru bankasında işaretlenmemiş.", M, y + 4);
  }
  finishPage();
  pages.forEach((cv, i) => {
    const ctx = cv.getContext("2d"); ctx.font = `${pt(8.5)}px ${FONT}`;
    ctx.fillStyle = "#555"; ctx.textAlign = "center"; ctx.fillText(`${i + 1} / ${pages.length}`, PW / 2, PH - M + 1);
  });
  return pages;
}

/* ====================== TESTLERİM (liste) ====================== */
export async function testsView(ctx) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>Testlerim</h1><a class="btn primary" href="#/test/yeni">＋ Yeni test</a></div><div id=tl class=mu>Yükleniyor…</div></div>`;
  const panel = $("#tl");
  let list;
  try {
    list = await fb.listTests(uid);
  } catch (e) {
    panel.innerHTML = `<div class="notice err" role="alert"><span>${E(msg(e))}</span>
      <button class="retry" type="button">Tekrar dene</button></div>`;
    panel.querySelector(".retry").onclick = () => testsView(ctx);
    return;
  }
  const draw = () => {
    if (!list.length) { panel.innerHTML = `<div class="drop mu">Henüz kayıtlı testin yok. <a href="#/test/yeni">Yeni test</a> oluştur.</div>`; return; }
    panel.innerHTML = `<div class=tw><table><tr><th>Test</th><th>Soru</th><th>Son değişiklik</th><th></th></tr>${list.map(t => `<tr><td><a href="#/test/${E(t.id)}"><b>${E(t.title || t.exam || "Adsız test")}</b></a><br><span class="mu sm">${E(t.school || "")}</span></td><td>${(t.qs || []).length}</td>
      <td>${t.updatedAt?.seconds ? new Date(t.updatedAt.seconds * 1000).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "—"}</td>
      <td class=acts><a class="btn sm" href="#/test/${E(t.id)}">Aç</a><button class="btn sm" data-odev="${E(t.id)}">📝 Ödev</button><button class="btn sm danger" data-del="${E(t.id)}">Sil</button></td></tr>`).join("")}</table></div>`;
    panel.querySelectorAll("[data-odev]").forEach(b => b.onclick = () => run(b, () => odevPublishModal(ctx, list.find(t => t.id === b.dataset.odev))));
    panel.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { if (!confirm("Bu test silinsin mi? (Bankadaki sorular silinmez.)")) return; run(b, async () => { await fb.deleteTest(uid, b.dataset.del); list = list.filter(t => t.id !== b.dataset.del); toast("Test silindi."); draw(); }); });
  };
  draw();
}

/* ====================== TEST OLUŞTURUCU ====================== */
export async function builderView(ctx, rawId) {
  const { view, $, E, toast, run, fb, uid, msg, profile } = ctx;
  const [idPart, queryPart = ""] = String(rawId || "").split("?");
  const params = new URLSearchParams(queryPart);
  const fromDepo = params.get("depo") === "1";
  const openOdevHint = params.get("odev") === "1";
  const id = idPart || "yeni";

  view.innerHTML = `<div class="card full"><p class=mu>Yükleniyor…</p></div>`;
  let bank, T, resolvedDepo = Object.create(null);
  try {
    bank = (await fb.listQuestions(uid)).sort((a, b) => (a.createdAt?.seconds || 9e9) - (b.createdAt?.seconds || 9e9));
    const existing = id && id !== "yeni" ? await fb.getTest(uid, id) : null;
    T = id && id !== "yeni" ? (existing ? { ...DEF, ...existing } : null) : { ...DEF, school: profile?.school || "", seed: Math.floor(Math.random() * 1e9) };
    if (T?.depoRefs) resolvedDepo = await depoReferanslariniCoz(T.depoRefs);
  } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!T) { view.innerHTML = `<div class=card><p class=err>Test bulunamadı.</p><a href="#/test">Testlerim</a></div>`; return; }

  let testId = id && id !== "yeni" ? id : null, dirty = false;
  const byId = Object.create(null);
  bank.forEach(q => { byId[q.id] = q; });
  Object.values(resolvedDepo).forEach(q => { byId[q.id] = q; });

  // MatAtölye Soruları ekranından seçilerek gelindiyse soruları referans olarak ekle
  if (fromDepo && id === "yeni") {
    const secililer = seciliSorularAl();
    for (const raw of secililer) {
      const u = merkeziSoruyuUyarla(raw);
      if (u) {
        byId[u.id] = u;
        if (!T.qs.includes(u.id)) T.qs.push(u.id);
      }
    }
    if (secililer.length) {
      dirty = true;
      const ilk = secililer[0];
      if (!T.lesson && ilk.sinif) T.lesson = `${ilk.sinif}. Sınıf Matematik · ${ilk.altBaslik || ilk.tema || ""}`.replace(/ · $/, "");
    }
  }

  T.qs = (T.qs || []).filter(x => byId[x]);
  const full = Object.create(null), thumbs = Object.create(null), loading = Object.create(null);
  const attempted = new Set(), thumbAttempted = new Set();
  const F = { topic: "", level: "", kaynak: bank.length ? "kisisel" : "matatolye" };
  const merkeziFiltre = { sinif: "", temaKod: "", altKod: "", zorluklar: [], sorular: [] };
  let tab = T.qs.length ? "sira" : "sec", pv = "A";

  view.innerHTML = `<div class="card full tb">
    <div class=row><h1>Test oluşturucu</h1><div class=row><a class=btn href="#/test">Testlerim</a><button class="btn" id=pubOdev>Ödev olarak yayınla</button><button class="btn primary commit" id=save>Kaydet</button></div></div>
    <div class=tbwrap>
      <section class=tbleft>
        <div class=tabs><button class=tab data-t=sec>1 · Soru seç</button><button class=tab data-t=sira>2 · Sırala <span id=cnt class=pill></span></button><button class=tab data-t=ayar>3 · Kâğıt</button></div>
        <div id=pane></div>
      </section>
      <section class=tbright>
        <div class="row pvbar"><div class=seg id=pvseg></div>
          <div class=row><button class="btn" id=dlkey>Cevap anahtarı PDF</button><button class="btn primary" id=dl>Test PDF</button></div></div>
        <div id=pv class=pvpages></div>
      </section>
    </div></div>`;
  const pane = $("#pane");

  /* ---------- görsel yükleme ---------- */
  const imgOf = src => new Promise(ok => {
    const i = new Image();
    const done = result => { clearTimeout(timer); i.onload = i.onerror = null; ok(result); };
    const timer = setTimeout(() => done(null), 12000);
    i.onload = () => done(i); i.onerror = () => done(null); i.src = src;
  });
  const imgs = q => full[q.id] || thumbs[q.id] || null;
  async function ensure(ids, withFull, retry = false) {
    const unique = [...new Set(ids)];
    for (let start = 0; start < unique.length; start += 6) {
      await Promise.all(unique.slice(start, start + 6).map(async id => {
        const q = byId[id]; if (!q) return;
        if (q.kaynak === "matatolye") {
          if (!full[id] && (!attempted.has(id) || retry)) {
            if (!loading[id]) {
              attempted.add(id);
              loading[id] = Promise.resolve()
                .then(() => soruGorselGetir(fb, uid, q, T.depoRefs))
                .then(src => src ? imgOf(src) : null)
                .then(im => {
                  if (im) {
                    full[id] = im;
                    thumbs[id] = im;
                    if (im.naturalWidth > 0 && im.naturalHeight > 0) {
                      q.w = im.naturalWidth;
                      q.h = im.naturalHeight;
                    }
                  }
                })
                .catch(e => console.warn(e))
                .finally(() => { delete loading[id]; });
            }
            if (loading[id]) await loading[id];
          }
          return;
        }
        if (q.thumb && !thumbs[id] && !thumbAttempted.has(id)) {
          thumbAttempted.add(id); thumbs[id] = await imgOf(q.thumb);
        }
        if (withFull && !full[id]) {
          if (!loading[id] && (!attempted.has(id) || retry)) {
            attempted.add(id);
            loading[id] = Promise.resolve().then(() => waitFor(fb.getQuestionImg(uid, id)))
              .then(src => src ? imgOf(src) : null).then(im => { if (im) full[id] = im; })
              .catch(e => console.warn(e)).finally(() => { delete loading[id]; });
          }
          if (loading[id]) await loading[id];
        }
      }));
    }
  }

  function buildTestPayload() {
    const chosen = T.qs.map(id => byId[id]).filter(Boolean);
    const depoRefs = depoRefsTopla(chosen);
    T.depoRefs = depoRefs;
    return {
      title: (T.exam || T.lesson || "Adsız test").slice(0, 100),
      school: T.school, exam: T.exam, lesson: T.lesson, student: T.student, timeScore: T.timeScore,
      duration: String(T.duration || ""), cols: T.cols, space: T.space, scale: T.scale, ab: T.ab,
      seed: T.seed, qs: T.qs, depoRefs
    };
  }

  /* ---------- sekmeler ---------- */
  function setTab(t) { tab = t; document.querySelectorAll(".tbleft .tab").forEach(b => { b.classList.toggle("on", b.dataset.t === t); b.setAttribute("aria-pressed", String(b.dataset.t === t)); }); ({ sec: paneSec, sira: paneSira, ayar: paneAyar })[t](); }
  document.querySelectorAll(".tbleft .tab").forEach(b => b.onclick = () => setTab(b.dataset.t));
  const changed = () => { dirty = true; $("#cnt").textContent = T.qs.length || ""; schedule(); };

  let questionPage = 0;
  function cardHTML(q) {
    const n = T.qs.indexOf(q.id) + 1;
    const isCentral = q.kaynak === "matatolye";
    const metaRight = isCentral ? (zorlukEtiketi(q.zorluk) || "MatAtölye") : (q.topic || "Konusuz");
    const badge = isCentral
      ? `<span class="mk-badge">MatAtölye</span>`
      : `<b class="ansb ${q.answer ? "" : "none"}">${E(q.answer || "?")}</b>`;
    return `<button class="qc ${n ? "chosen" : ""}" data-id="${E(q.id)}">${n ? `<span class=ord>${n}</span>` : ""}<img src="${E(q.thumb || q.gorselUrl || "")}" alt="" loading=lazy><span class=qm>${badge}<span class=tp>${E(metaRight)}</span></span></button>`;
  }

  function paneSec() {
    const bekleyenSecim = seciliSorularAl().filter(s => !T.qs.includes(s.id));
    pane.innerHTML = `
      <div class="mk-panel-top">
        ${kaynakSeciciHTML(F.kaynak, { ikisiDahil: true })}
        ${bekleyenSecim.length ? `<div class="mk-import-bar"><span>MatAtölye Soruları'ndan ${bekleyenSecim.length} seçili soru hazır.</span><button type="button" class="btn sm primary" id="impDepo">Teste ekle</button></div>` : ""}
      </div>
      <div id="secFilters"></div>
      <div id="secGridWrap"></div>`;

    const impBtn = $("#impDepo");
    if (impBtn) impBtn.onclick = () => {
      bekleyenSecim.forEach(raw => {
        const u = merkeziSoruyuUyarla(raw);
        if (u) { byId[u.id] = u; if (!T.qs.includes(u.id)) T.qs.push(u.id); }
      });
      seciliSorulariTemizle();
      changed();
      paneSec();
      toast(`${bekleyenSecim.length} soru teste eklendi.`);
    };

    kaynakSeciciBagla(pane, next => {
      F.kaynak = next;
      questionPage = 0;
      paneSec();
    });

    const filtersEl = $("#secFilters");
    const gridWrap = $("#secGridWrap");

    const bindCards = (aktifListe) => {
      const addAll = gridWrap.querySelector("#addall");
      if (addAll) addAll.onclick = () => {
        aktifListe.forEach(q => { byId[q.id] = q; if (!T.qs.includes(q.id)) T.qs.push(q.id); });
        changed(); renderCurrentList(aktifListe);
      };
      const clr = gridWrap.querySelector("#clr");
      if (clr) clr.onclick = () => {
        if (T.qs.length && !confirm("Seçilen tüm sorular testten çıkarılsın mı?")) return;
        T.qs = []; changed(); renderCurrentList(aktifListe);
      };
      gridWrap.querySelectorAll(".qc").forEach(b => b.onclick = () => {
        const qid = b.dataset.id;
        const found = aktifListe.find(x => x.id === qid);
        if (found) byId[qid] = found;
        const i = T.qs.indexOf(qid);
        i >= 0 ? T.qs.splice(i, 1) : T.qs.push(qid);
        changed();
        renderCurrentList(aktifListe);
      });
    };

    const renderCurrentList = (list, bosMetin = "Bu filtrede soru bulunamadı.") => {
      if (!list.length) {
        gridWrap.innerHTML = `<div class="drop mu">${E(bosMetin)}</div>`;
        return;
      }
      const pg = pageSlice(list, questionPage); questionPage = pg.index;
      gridWrap.innerHTML = `<div class="row sm"><span class=mu>${list.length} soru · dokunarak ekle / çıkar</span><span class=row><button class="btn sm" id=addall>Filtrelenenleri ekle</button><button class="btn sm ghost" id=clr>Seçimi temizle</button></span></div>
        <div class="qgrid pick">${pg.items.map(cardHTML).join("")}</div>${pageControls(pg)}`;
      bindPages(gridWrap, step => { questionPage += step; renderCurrentList(list, bosMetin); });
      bindCards(list);
    };

    const kisiselSuz = () => bank.filter(q => (!F.topic || q.topic === F.topic) && (!F.level || q.level === F.level));

    if (F.kaynak === "kisisel") {
      if (!bank.length) {
        filtersEl.innerHTML = "";
        gridWrap.innerHTML = `<div class="drop mu">Kişisel soru bankanız boş. <a href="#/kes">Kesme aracıyla</a> soru ekleyebilir veya yukarıdan <b>MatAtölye Soruları</b> sekmesine geçebilirsiniz.</div>`;
        return;
      }
      const topics = [...new Set(bank.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
      filtersEl.innerHTML = `<div class="row filt"><label>Konu<select id=ft><option value="">Tümü</option>${topics.map(t => `<option ${t === F.topic ? "selected" : ""} value="${E(t)}">${E(t)}</option>`).join("")}</select></label>
        <label>Zorluk<select id=fl><option value="">Tümü</option><option value=kolay>Kolay</option><option value=orta>Orta</option><option value=zor>Zor</option></select></label></div>`;
      $("#fl").value = F.level;
      $("#ft").onchange = e => { questionPage = 0; F.topic = e.target.value; renderCurrentList(kisiselSuz()); };
      $("#fl").onchange = e => { questionPage = 0; F.level = e.target.value; renderCurrentList(kisiselSuz()); };
      renderCurrentList(kisiselSuz());
      return;
    }

    if (F.kaynak === "matatolye") {
      mountMerkeziKademeli({
        container: filtersEl,
        initial: merkeziFiltre,
        onChange: ({ sinif, temaKod, altKod, zorluklar, sorular, yukleniyor, hata, bosNeden }) => {
          merkeziFiltre.sinif = sinif; merkeziFiltre.temaKod = temaKod; merkeziFiltre.altKod = altKod; merkeziFiltre.zorluklar = zorluklar; merkeziFiltre.sorular = sorular;
          sorular.forEach(q => { byId[q.id] = q; });
          if (yukleniyor) { gridWrap.innerHTML = `<p class="mu sm">Sorular yükleniyor…</p>`; return; }
          if (hata) { gridWrap.innerHTML = `<p class="err">${E(hata)}</p>`; return; }
          if (!altKod) { gridWrap.innerHTML = ""; return; }
          questionPage = 0;
          renderCurrentList(sorular, bosNeden || "Seçilen zorluk seviyelerinde soru bulunamadı.");
        }
      });
      return;
    }

    // Her ikisi: kişisel banka filtresi + MatAtölye kademeli seçici birleşik liste
    const topics = [...new Set(bank.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
    filtersEl.innerHTML = `<div class="mk-both-block">
      <div class="mk-both-sec">
        <div class="mk-both-title">Soru Bankam filtresi</div>
        <div class="row filt"><label>Konu<select id=ft><option value="">Tümü</option>${topics.map(t => `<option ${t === F.topic ? "selected" : ""} value="${E(t)}">${E(t)}</option>`).join("")}</select></label>
          <label>Zorluk<select id=fl><option value="">Tümü</option><option value=kolay>Kolay</option><option value=orta>Orta</option><option value=zor>Zor</option></select></label></div>
      </div>
      <div class="mk-both-sec">
        <div class="mk-both-title">MatAtölye Soruları</div>
        <div id="secMerkezi"></div>
      </div>
    </div>`;
    $("#fl").value = F.level;
    const birlestirVeCiz = () => {
      const kList = kisiselSuz();
      const mList = merkeziFiltre.sorular || [];
      const seen = new Set();
      const combined = [];
      for (const q of [...kList, ...mList]) {
        if (!seen.has(q.id)) { seen.add(q.id); byId[q.id] = q; combined.push(q); }
      }
      renderCurrentList(combined, "Seçili filtrelerde soru bulunamadı. MatAtölye Soruları için alt başlık seçebilir veya kişisel bankanızı filtreleyebilirsiniz.");
    };
    $("#ft").onchange = e => { questionPage = 0; F.topic = e.target.value; birlestirVeCiz(); };
    $("#fl").onchange = e => { questionPage = 0; F.level = e.target.value; birlestirVeCiz(); };
    mountMerkeziKademeli({
      container: $("#secMerkezi"),
      initial: merkeziFiltre,
      onChange: ({ sinif, temaKod, altKod, zorluklar, sorular, yukleniyor }) => {
        merkeziFiltre.sinif = sinif; merkeziFiltre.temaKod = temaKod; merkeziFiltre.altKod = altKod; merkeziFiltre.zorluklar = zorluklar; merkeziFiltre.sorular = sorular;
        if (yukleniyor) { gridWrap.innerHTML = `<p class="mu sm">Merkezi sorular yükleniyor…</p>`; return; }
        questionPage = 0;
        birlestirVeCiz();
      }
    });
  }

  function paneSira() {
    if (!T.qs.length) { pane.innerHTML = `<p class=mu>Henüz soru seçmedin. <a href="#" id=go1>1 · Soru seç</a> sekmesinden ekle.</p>`; $("#go1").onclick = e => { e.preventDefault(); setTab("sec"); }; return; }
    pane.innerHTML = `<p class="mu sm">☰ tutamağından sürükleyerek ya da oklarla sırayı değiştir.</p><ol class=sira id=sira>${T.qs.map((id, i) => {
      const q = byId[id];
      const badge = q.kaynak === "matatolye"
        ? `<span class="mk-badge">${E(q.answer || zorlukEtiketi(q.zorluk) || "MatAtölye")}</span>`
        : `<span class="ansb ${q.answer ? "" : "none"}">${E(q.answer || "?")}</span>`;
      return `<li data-id="${E(id)}"><span class=hd title="Sürükle">☰</span><b class=no>${i + 1}.</b><img src="${E(q.thumb || q.gorselUrl || "")}" alt="">${badge}
      <span class=ar><button class="btn sm" data-up>▲</button><button class="btn sm" data-dn>▼</button><button class="btn sm danger" data-rm>✕</button></span></li>`;
    }).join("")}</ol>`;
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
      if (e.clientY > innerHeight - 40) scrollBy(0, 12); else if (e.clientY < 40) scrollBy(0, -12);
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
      <button class="btn sm" id=s_shuf ${T.ab ? "" : "hidden"}>B kitapçığını yeniden karıştır</button>`;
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
  function schedule() { ++gen; clearTimeout(timer); timer = setTimeout(preview, 150); }
  async function preview() {
    if (!pane.isConnected) return;
    const my = ++gen;
    const opts = [["A", T.ab ? "A kitapçığı" : "Test"], ...(T.ab ? [["B", "B kitapçığı"]] : []), ["K", "Cevap anahtarı"]];
    if (!opts.some(o => o[0] === pv)) pv = "A";
    $("#pvseg").innerHTML = opts.map(([k, t]) => `<button data-p=${k} class="${k === pv ? "on" : ""}">${t}</button>`).join("");
    const box = $("#pv");
    if (!T.qs.length) { box.innerHTML = `<div class="drop mu">Önizleme burada görünecek. Soldan soru seç.</div>`; return; }
    const ids = [...T.qs];
    if (pv === "K") await soruCozumleriHazirla(ids.map(id => byId[id]));
    else await ensure(ids, false);
    if (my !== gen || !pane.isConnected) return;
    const k = Math.min(4, Math.max(2.4, (box.clientWidth || 600) * (devicePixelRatio || 1) / PW));
    const bk = books();
    let pages;
    if (pv === "K") { try { pages = drawKey(T, bk.map(([n, l]) => [T.ab ? n + " kitapçığı" : "Cevaplar", l]), k); } catch (e) { box.textContent = msg(e); return; } }
    else { const list = bk.find(b => b[0] === pv)[1]; try { const L = layout(T, list); L.count = list.length; pages = L.pages.map((_, i) => drawPage(T, L, i, pv, imgs, k)); } catch (e) { box.textContent = msg(e); return; } }
    box.innerHTML = ""; pages.forEach(cv => { cv.className = "a4"; box.append(cv); });
    if (pv !== "K" && ids.some(id => !full[id] && (!attempted.has(id) || loading[id]))) {
      ensure(ids, true).then(() => { if (my === gen && pane.isConnected) schedule(); });
    }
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
    if (!T.qs.length) return toast("Önce teste soru ekle.", "warn");
    const settings = { ...T, qs: [...T.qs] }, lists = books();
    await ensure(settings.qs, true, true);
    const empty = settings.qs.filter(id => !imgs(byId[id]));
    if (empty.length) throw new Error(`${empty.length} sorunun görseli bulunamadı. Boş sayfa oluşmaması için PDF oluşturulmadı. Bağlantıyı kontrol edip yeniden dene.`);
    const miss = settings.qs.filter(id => !full[id]).length; if (miss) toast(`${miss} sorunun büyük görseli yüklenemedi, küçük hâli kullanıldı.`, "warn");
    const out = [];
    for (const [name, list] of lists) { const L = layout(settings, list); L.count = list.length; for (let i = 0; i < L.pages.length; i++) { out.push(toJpeg(drawPage(settings, L, i, name, imgs, K))); await new Promise(r => setTimeout(r)); } }
    download(makePdf(out.map(j => ({ jpeg: j, w: Math.round(PW * K), h: Math.round(PH * K) })), PW, PH), fname(settings.exam || settings.lesson || "test") + ".pdf");
  });
  $("#dlkey").onclick = () => run($("#dlkey"), async () => {
    if (!T.qs.length) return toast("Önce teste soru ekle.", "warn");
    await soruCozumleriHazirla(T.qs.map(id => byId[id]));
    const pages = [];
    drawKey(T, books().map(([n, l]) => [T.ab ? n + " kitapçığı" : "Cevaplar", l]), K, cv => { pages.push({ w: cv.width, h: cv.height, jpeg: toJpeg(cv) }); });
    download(makePdf(pages, PW, PH), fname(T.exam || T.lesson || "test") + " - cevap anahtarı.pdf");
  });

  /* ---------- kaydet & ödev yayınla ---------- */
  $("#save").onclick = () => run($("#save"), async () => {
    const data = buildTestPayload();
    testId = await fb.saveTest(uid, testId, data); dirty = false;
    if (fromDepo) seciliSorulariTemizle();
    if (location.hash !== "#/test/" + testId) history.replaceState(null, "", "#/test/" + testId);
    toast("Test kaydedildi.");
  });
  $("#pubOdev").onclick = () => run($("#pubOdev"), async () => {
    if (!T.qs.length) return toast("Önce teste soru ekle.", "warn");
    const data = buildTestPayload();
    await odevPublishModal(ctx, data);
  });
  const leave = e => { if (!document.body.contains(pane)) return removeEventListener("beforeunload", leave); if (dirty) { e.preventDefault(); e.returnValue = ""; } };
  addEventListener("beforeunload", leave);

  $("#cnt").textContent = T.qs.length || "";
  setTab(tab); preview();
  if (openOdevHint && T.qs.length) {
    setTimeout(() => { if (pane.isConnected) odevPublishModal(ctx, buildTestPayload()); }, 250);
  }
  addEventListener("resize", function rs() { if (!document.body.contains(pane)) return removeEventListener("resize", rs); schedule(); });
}
