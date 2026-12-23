// MatAtölye · 4. adım: yarışma modu (kurulum, tahta, öğrenci/grup telefonu)
import { mapLimit, presencePolicy, canHeartbeat, onDetach } from "./perf.js";
import { oyunSekmeleri, tahtaSonucu, confirmGameDialog, openGameModal } from "./game-common.js";
export { oyunSekmeleri, tahtaSonucu };
const copyText = async (txt, toast, okMsg) => {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt);
    else {
      const ta = document.createElement("textarea");
      ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.append(ta); ta.select(); document.execCommand("copy"); ta.remove();
    }
    toast(okMsg);
  } catch { toast("Kopyalanamadı, metni seçip kopyalayabilirsin.", "err"); }
};
import { QR } from "./qr.js";
import { makePdf } from "./pdfyaz.js";
import { manuelForm, soruEkleSecimi } from "./manuel.js";
import { zorlukEtiketi } from "./soru-depo.js";
import {
  gecerliKaynak,
  depoRefsTopla,
  depoReferanslariniCoz,
  soruCozumleriHazirla,
  soruGorselGetir,
  gorselBoyutuOlc,
  kaynakSeciciHTML,
  kaynakSeciciBagla,
  mountMerkeziKademeli
} from "./soru-kaynak.js";

const L5 = "ABCDE";
const SPD = [15, 10, 5];
const SITE = () => location.href.split("#")[0];
const joinURL = code => `${SITE()}#/katil/${code}`;
const now = () => Date.now();
const kOf = (s, i) => `${s}_${i}`;
// Soru türü yardımcıları: türler yalnızca canlı yarışmanın "types" haritasında tutulur (yoksa çoktan seçmeli)
const tipOf = (L, k) => L?.types?.[k] || "coktan";
const TXT = t => t === "bosluk" || t === "acik";                      // yazılı cevap
const OPTS = (t, n) => t === "dy" ? ["D", "Y"] : L5.slice(0, n).split(""); // seçenek harfleri
const normT = v => String(v ?? "").toLocaleLowerCase("tr-TR").replace(/\s+/g, "").replace(",", ".");
const cevapGoster = (t, a) => t === "dy" ? ({ D: "Doğru", Y: "Yanlış" }[a] || a) : a;
const gecerliCevap = (L, k, a) => TXT(tipOf(L, k)) ? typeof a === "string" && a.trim().length > 0 : OPTS(tipOf(L, k), L.choices).includes(a);
const fmtT = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const clean = v => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
const hintCost = (pts, w) => Math.round(pts * (w === 3 ? 0.35 : 0.25));
const W_NAMES = pts => [`+${Math.round(pts * .25)} Bonus`, "Ücretsiz ipucu", `−${Math.round(pts * .2)} Ceza`, "İpucu cezası (%35)", "Etkisiz"];
const W_INFO = pts => [`Bu aşamada en az bir doğru cevap verirsen +${Math.round(pts * .25)} puan.`, "Bu aşamada alacağın ilk ipucu ücretsiz.", `Bu aşamanın puanından ${Math.round(pts * .2)} düşülecek.`, `Bu aşamada her ipucu ${Math.round(pts * .35)} puan.`, "Çarkın bir etkisi yok."];
const W_COL = ["#5df2a8", "#6ec1ff", "#ff7d8a", "#ff9a62", "#d9e2dc"]; // proje1 çark renkleri
const GCOL = ["#6ec1ff", "#ff9a62", "#ff8fd0", "#b79bff", "#5df2a8", "#ffd84d", "#7fe3e0", "#f7a3a3"]; // proje1 grup renkleri

/* ---------------- Sesler (yalnızca tahtada; dosya yok) ---------------- */
let AC = null, muted = (() => { try { return localStorage.getItem("mt_mute") === "1"; } catch { return false; } })();
const ac = () => { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (AC && AC.state === "suspended") AC.resume().catch(() => { }); return AC; };
function tone(f, t0, dur, type, vol, f2) {
  const a = ac(); if (!a || muted) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + t0;
  o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || .25, t + .015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + .05);
}
const SFX = {
  start() { [523, 659, 784].forEach((f, i) => tone(f, i * .13, .18, "triangle", .3)); tone(1047, .39, .6, "triangle", .32); },
  tick(n) { tone(n <= 3 ? 1320 : 990, 0, .07, "square", n <= 3 ? .16 : .08); },
  end() { for (let i = 0; i < 3; i++) { tone(988, i * .5, .32, "square", .2); tone(740, i * .5 + .17, .3, "square", .16); } },
  reveal() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .3, "triangle", .25)); },
  join() { tone(880, 0, .1, "sine", .15); tone(1320, .1, .15, "sine", .15); },
  gong() { [[82, .5], [123, .42], [165, .3], [247, .22], [331, .14]].forEach(([f, v]) => tone(f, 0, 5, "sine", v)); tone(55, 0, 2.8, "triangle", .35); tone(1800, 0, .08, "square", .04); },
  first() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .22, "square", .14)); tone(1568, .42, .6, "triangle", .28); },
  opt() { tone(520, 0, .055, "triangle", .14, 620); },
  lock() { tone(360, 0, .06, "triangle", .18, 720); tone(660, .05, .09, "sine", .16); },
  spin() { let t = 0, d = .03; while (t < 4.05) { tone(1700, t, .03, "square", .05); d *= 1.075; t += d; } },
  w: [() => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .09, .25, "triangle", .28)); },
    () => { [1319, 1568, 2093].forEach((f, i) => tone(f, i * .16, .9, "sine", .22)); },
    () => { [392, 370, 349].forEach((f, i) => tone(f, i * .32, .3, "sawtooth", .16)); tone(330, .96, .9, "sawtooth", .16, 220); },
    () => { tone(110, 0, .75, "square", .22); tone(104, 0, .75, "sawtooth", .12); },
    () => { tone(660, 0, .18, "sine", .22); tone(660, .24, .25, "sine", .18); }]
};
// Yarışma bitince kısa konfeti yağmuru (CSS ile düşer, 5 sn sonra kaldırılır)
function konfeti() {
  const cols = ["#ffd34d", "#ff7a1a", "#5df2a8", "#6ec1ff", "#ff8fd0"], box = document.createElement("div");
  box.className = "konfeti";
  for (let i = 0; i < 90; i++) { const d = document.createElement("i"); d.style.left = Math.random() * 100 + "vw"; d.style.background = cols[i % cols.length]; d.style.animationDelay = Math.random() * .8 + "s"; d.style.animationDuration = (2.4 + Math.random() * 1.6) + "s"; box.appendChild(d); }
  document.body.appendChild(box); setTimeout(() => box.remove(), 5000);
}

const HANDOFF = {};   // "Canlı başlat"tan tahtaya, aynı sayfada veri aktarımı

/* ---------------- Puan hesabı (yalnızca tahtada; doğru cevaplar telefona gitmez) ---------------- */
export function computeScores(live, key, B, players) {
  const ids = players.map(p => p.id), out = {};
  ids.forEach(id => out[id] = { tot: 0, per: {}, wheel: {} });
  live.stages.forEach((S, s) => {
    for (let i = 0; i < S.n; i++) {
      const k = kOf(s, i), correct = [];
      ids.forEach(id => {
        const a = B.ans[id]?.[k], ov = B.ov[id]?.[k], t = live.types?.[k] || "coktan";
        let auto = false, pend = false;
        if (t === "acik") { auto = !!key[k] && a != null && normT(a) === normT(key[k]); pend = !auto && a != null && ov == null; }
        else if (t === "bosluk") auto = a != null && normT(a) === normT(key[k]);
        else auto = a != null && a === key[k];
        const ok = ov != null ? ov : auto;
        const w = B.wheel[id]?.[s], hn = B.hint[id]?.[k] ? 1 : 0;
        let hc = 0; if (hn) hc = B.free[id]?.[s] === k ? 0 : hintCost(S.pts, w);
        let p = -hc;
        if (ok) { p += S.pts; if (a != null) correct.push(id); }
        else if (a != null && !pend) p -= Math.round(S.pts * (live.penalty || 0) / 100);
        out[id].per[k] = { a: a ?? null, ok: !!ok, pts: p, hint: hn, spd: 0, pend };
        out[id].tot += p;
      });
      if (live.speed) correct.sort((x, y) => (B.arr[x]?.[k] || 0) - (B.arr[y]?.[k] || 0)).slice(0, 3).forEach((id, r) => { out[id].per[k].spd = SPD[r]; out[id].per[k].pts += SPD[r]; out[id].tot += SPD[r]; });
    }
    ids.forEach(id => {
      const w = B.wheel[id]?.[s]; let v = 0;
      if (w === 0 && Object.keys(out[id].per).some(k => k.startsWith(s + "_") && out[id].per[k].ok)) v = Math.round(S.pts * .25);
      if (w === 2) v = -Math.round(S.pts * .2);
      if (v) { out[id].wheel[s] = v; out[id].tot += v; }
    });
  });
  ids.forEach(id => out[id].tot += B.adj[id] || 0);
  return out;
}

/* ====================== YARIŞMALARIM (liste) ====================== */
/* ---------------- Sonuç raporu ---------------- */
// Bitince her soru ve her grup için ayrıntılar saklanır (rapor ve Excel/PDF çıktısı için)
function reportData(L, key, B, act, sc, nm) {
  const sorular = [];
  L.stages.forEach((s, st) => { for (let i = 0; i < s.n; i++) {
    const k = kOf(st, i), dagilim = {};
    act.forEach(p => { const a = B.ans[p.id]?.[k]; if (a) dagilim[a] = (dagilim[a] || 0) + 1; });
    sorular.push({ asama: s.name, no: i + 1, k, cevap: key[k] || "", dagilim,
      cevaplayan: act.filter(p => B.ans[p.id]?.[k] != null).length, dogru: act.filter(p => sc[p.id].per[k]?.ok).length }); } });
  const gruplar = act.map(p => ({ ad: nm(p), puan: sc[p.id].tot,
    dogru: sorular.filter(q => sc[p.id].per[q.k]?.ok).length, cevaplanan: sorular.filter(q => B.ans[p.id]?.[q.k] != null).length,
    asama: L.stages.map((s, st) => { let t = 0; for (let i = 0; i < s.n; i++) t += sc[p.id].per[kOf(st, i)]?.pts || 0; return t; }) }));
  gruplar.sort((a, b) => b.puan - a.puan);
  return { sorular, gruplar, asamalar: L.stages.map(s => s.name) };
}
const pct = (d, n) => n ? Math.round(d * 100 / n) + "%" : "—";
const sorularSatir = d => d.sorular.map(x => [x.asama, x.no, x.cevap || "?", x.cevaplayan, x.dogru, pct(x.dogru, x.cevaplayan)]);
const gruplarSatir = d => d.gruplar.map(x => [x.ad, x.puan, x.dogru, x.cevaplanan, x.asama.join(" · ")]);
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
// Excel'de açılan CSV (noktalı virgül ayraçlı, Türkçe karakterler için BOM'lu)
function reportCSV(d, title) {
  const line = r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";");
  return "\uFEFF" + [title, "", "SORULAR", line(["Aşama", "Soru", "Doğru cevap", "Cevaplayan", "Doğru", "Doğruluk"]), ...sorularSatir(d).map(line),
    "", "GRUPLAR", line(["Grup", "Puan", "Doğru", "Cevaplanan", "Aşama puanları"]), ...gruplarSatir(d).map(line)].join("\r\n");
}
// A4 PDF raporu (sayfa sonunda tablo başlığı tekrarlanır)
function reportPdf(d, title) {
  const K = 200 / 25.4, W = 210, H = 297, M = 14, rh = 7, cw = [44, 16, 36, 30, 22, 30];
  const pt = v => v * 0.3528, pages = []; let c, y;
  const fitT = (s, w) => { while (c.measureText(s).width > w && s.length > 1) s = s.slice(0, -1); return s; };
  const newPage = () => { const cv = document.createElement("canvas"); cv.width = Math.round(W * K); cv.height = Math.round(H * K); c = cv.getContext("2d"); c.fillStyle = "#fff"; c.fillRect(0, 0, cv.width, cv.height); c.scale(K, K); c.fillStyle = "#111"; c.textBaseline = "middle"; pages.push(cv); y = M; };
  const row = (vals, head) => { let x = M; c.font = `${head ? "700 " : ""}${pt(9)}px Arial`; c.textAlign = "left";
    vals.forEach((v, i) => { c.fillText(fitT(String(v), cw[i] - 2), x + 1.5, y + rh / 2); x += cw[i]; });
    c.lineWidth = 0.2; c.strokeStyle = "#bbb"; c.beginPath(); c.moveTo(M, y + rh); c.lineTo(M + cw.reduce((a, b) => a + b, 0), y + rh); c.stroke(); y += rh; };
  newPage();
  c.font = `700 ${pt(16)}px Arial`; c.fillText(fitT(title, W - 2 * M), M, y + 4); y += 12;
  const secs = [["Sorular", ["Aşama", "Soru", "Doğru cevap", "Cevaplayan", "Doğru", "Doğruluk"], sorularSatir(d)],
    ["Gruplar", ["Grup", "Puan", "Doğru", "Cevaplanan", "Aşama puanları", ""], gruplarSatir(d).map(r => r.slice(0, 5).concat([""]))]];
  for (const [name, head, rows] of secs) {
    if (y + rh * 3 > H - M) newPage();
    c.font = `700 ${pt(11)}px Arial`; c.textAlign = "left"; c.fillText(name, M, y + 3); y += 7;
    row(head, true);
    for (const r of rows) { if (y + rh > H - M) { newPage(); row(head, true); } row(r, false); }
    y += 6;
  }
  const bytes = pages.map(cv => ({ jpeg: Uint8Array.from(atob(cv.toDataURL("image/jpeg", 0.9).split(",")[1]), ch => ch.charCodeAt(0)), w: Math.round(W * K), h: Math.round(H * K) }));
  return makePdf(bytes, W, H);
}

export async function compsView(ctx) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Yarışma</h1>
        <p class="jp-page-sub">QR kodla telefonlardan veya gruplarla canlı bilgi yarışması başlat.</p>
      </div>
      <a class="btn primary" href="#/yarisma/yeni">＋ Yeni yarışma</a>
    </div>
    <div id="cl" class="mu" style="margin-top:16px">Yükleniyor…</div>
    <div id="rl"></div>
  </div>`;
  let list; try { list = (await fb.listComps(uid)).filter(c => !c.tip); } catch (e) { $("#cl").innerHTML = `<p class="err">${E(msg(e))}</p>`; return; }
  const draw = () => {
    if (!list.length) {
      $("#cl").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/oyunlar.webp" alt="">
        <h2>Henüz yarışma yok</h2>
        <p>Soru bankandan aşamalı veya soru soru canlı yarışma oluşturup QR kodla başlat.</p>
        <a class="btn primary" href="#/yarisma/yeni">İlk yarışmanı kur</a>
      </div>`;
      return;
    }
    $("#cl").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const qCount = (c.stages || []).reduce((t, s) => t + (s.qs || []).length, 0);
      const kindText = c.kind === "birey" ? "Bireysel" : `${c.groups} grup`;
      const flowText = c.flow === "soru" ? "Soru soru" : "Aşama aşama";
      return `<article class="jp-game-card">
        <div class="gm-comp-card-preview" aria-hidden="true">
          <strong>${qCount} soru</strong>
          <span>${E(kindText)} · ${E(flowText)}</span>
        </div>
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız yarışma")}</h2>
          <div class="jp-meta">${c.liveCode ? `<span class="gm-live-note">Canlı kod: ${E(c.liveCode)}</span>` : `${(c.stages || []).length} aşama · ${E(kindText)}`}</div>
          <div class="jp-card-actions">
            ${c.liveCode
              ? `<a class="btn primary jp-btn-play" href="#/tahta/${E(c.liveCode)}">Tahtaya dön</a>`
              : `<a class="btn primary jp-btn-play" href="#/yarisma/${E(c.id)}">Düzenle</a>`}
            <button type="button" class="btn danger" data-del="${E(c.id)}">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;
    $("#cl").querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      const ok = await confirmGameDialog({
        title: "Yarışmayı sil",
        text: "Bu yarışma kalıcı olarak silinecek. Bankadaki sorular korunur.",
        confirmLabel: "Sil",
        danger: true,
        root: view
      });
      if (!ok) return;
      run(b, async () => { await fb.deleteComp(uid, b.dataset.del); list = list.filter(c => c.id !== b.dataset.del); toast("Silindi."); draw(); });
    });
  };
  draw();
  try {
    const rs = await fb.listResults(uid);
    if (rs.length) {
      $("#rl").innerHTML = `<h3 style="margin-top:24px">📊 Geçmiş sonuçlar</h3><div class=tw><table><tr><th>Yarışma</th><th>Tarih</th><th>Sıralama</th><th></th></tr>${rs.slice(0, 30).map((r, i) => `<tr><td>${E(r.title || "")}</td><td class=sm>${r.at?.seconds ? new Date(r.at.seconds * 1000).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : ""}</td>
        <td class=sm>${(r.ranking || []).slice(0, 8).map((x, j) => `${j + 1}. ${E(x.name)} <b>${x.tot}</b>`).join(" · ")}</td><td>${r.detail ? `<button class="btn sm" data-rep="${i}">Rapor</button>` : `<span class="mu sm">rapor yok</span>`}</td></tr>`).join("")}</table></div>`;
      $("#rl").querySelectorAll("[data-rep]").forEach(b => b.onclick = () => openReport(rs[+b.dataset.rep]));
    }
  } catch (e) { console.warn(e); }
  function openReport(r) {
    const d = r.detail, title = `${r.title || "Yarışma"} - rapor`;
    const tb = (head, rows) => `<div class=tw><table><tr>${head.map(h => `<th>${E(h)}</th>`).join("")}</tr>${rows.map(x => `<tr>${x.map(v => `<td>${E(String(v ?? ""))}</td>`).join("")}</tr>`).join("")}</table></div>`;
    const modal = openGameModal({
      root: view,
      html: `<div class="gm-report-modal">
        <div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">Yarışma raporu</p>
            <h2 class="jp-modal-title">${E(r.title || "Yarışma")}</h2>
          </div>
          <button type="button" class="jp-close" id="rx" aria-label="Kapat">×</button>
        </div>
        <h4>Sorular <span style="font-weight:400;font-size:0.84rem;color:#a8bad6">· doğruluk = doğru / cevaplayan</span></h4>
        ${tb(["Aşama", "Soru", "Doğru cevap", "Cevaplayan", "Doğru", "Doğruluk", "Dağılım"], d.sorular.map(x => [x.asama, x.no, x.cevap || "?", x.cevaplayan, x.dogru, pct(x.dogru, x.cevaplayan), Object.entries(x.dagilim).map(([a, n]) => `${a}:${n}`).join(" ")]))}
        <h4>Gruplar</h4>
        ${tb(["Grup", "Puan", "Doğru", "Cevaplanan", "Aşama puanları"], gruplarSatir(d))}
        <div class="jp-modal-footer">
          <button type="button" class="jp-btn subtle" id="rcsv">Excel (CSV)</button>
          <button type="button" class="jp-btn gold" id="rpdf">PDF indir</button>
        </div>
      </div>`
    });
    modal.box.querySelector("#rx").onclick = modal.close;
    modal.box.querySelector("#rcsv").onclick = () => saveBlob(new Blob([reportCSV(d, r.title || "Yarışma")], { type: "text/csv;charset=utf-8" }), title + ".csv");
    modal.box.querySelector("#rpdf").onclick = () => saveBlob(new Blob([reportPdf(d, r.title || "Yarışma")], { type: "application/pdf" }), title + ".pdf");
  }
}

/* ====================== YARIŞMA KURULUMU ====================== */
const DEF = () => ({ title: "", kind: "grup", flow: "asama", groups: 4, choices: 5, speed: true, penalty: 25, wheel: true, wheelBy: "tahta", hint: true,
  stages: [{ name: "1. Aşama", pts: 100, time: 8, qs: [] }, { name: "2. Aşama", pts: 200, time: 10, qs: [] }, { name: "3. Aşama", pts: 500, time: 8, qs: [] }] });

export async function compBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card wide"><p class=mu>Yükleniyor…</p></div>`;
  let bank, C;
  try {
    bank = (await fb.listQuestions(uid)).sort((a, b) => (a.createdAt?.seconds || 9e9) - (b.createdAt?.seconds || 9e9));
    C = id === "yeni" ? DEF() : await fb.getComp(uid, id);
  } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }
  if (!C) { view.innerHTML = `<div class=card><p class=err>Yarışma bulunamadı.</p><a href="#/yarisma">Yarışmalarım</a></div>`; return; }
  C = { ...DEF(), ...C };
  const depoMap = await depoReferanslariniCoz(C.depoRefs);
  const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
  C.stages.forEach(s => s.qs = (s.qs || []).filter(x => byId[x]));
  let compId = id === "yeni" ? null : id;

  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-builder-bar">
      <div class="jp-builder-title-wrap">
        <a class="jp-back-link" href="#/yarisma">← Yarışma oyunları</a>
        <h1>${compId ? "Yarışma düzenle" : "Yeni yarışma"}</h1>
      </div>
      <div class="jp-builder-actions">
        <button type="button" class="btn primary commit" id="save">Kaydet</button>
        <button type="button" class="btn primary" id="live">Canlı başlat</button>
      </div>
    </div>
    <div class="card wide yb" style="max-width:none"><div id="form"></div></div>
  </div>`;
  const seg = (id, opts, val) => `<div class=seg id=${id}>${opts.map(([v, t]) => `<button data-v="${v}" class="${String(v) === String(val) ? "on" : ""}">${t}</button>`).join("")}</div>`;
  function draw() {
    const tUnit = C.flow === "soru" ? "sn / soru" : "dk / aşama";
    $("#form").innerHTML = `
      <label>Yarışmanın adı<input id=f_title value="${E(C.title)}" maxlength=80 placeholder="Örn. 10-A Asal Sayılar Yarışması"></label>
      <div class=ygrid>
        <div><div class=fl>Katılım</div>${seg("f_kind", [["grup", "👥 Grup"], ["birey", "🙋 Bireysel"]], C.kind)}</div>
        <div ${C.kind === "grup" ? "" : "hidden"}><div class=fl>Grup sayısı</div>${seg("f_groups", [2, 3, 4, 5, 6, 7, 8].map(n => [n, n]), C.groups)}</div>
        <div><div class=fl>Akış</div>${seg("f_flow", [["asama", "📚 Aşama aşama"], ["soru", "⚡ Soru soru"]], C.flow)}</div>
        <div><div class=fl>Şık sayısı</div>${seg("f_choices", [[4, "A–D"], [5, "A–E"]], C.choices)}</div>
      </div>
      <p class="mu sm">${C.flow === "soru" ? "Soru soru: tahtada tek soru, herkes aynı anda çözer; süre her soruya ayrı verilir." : "Aşama aşama: bir aşamanın soruları birlikte açılır; gruplar kendi hızlarında çözer, süre aşamanın tamamı içindir."}</p>
      <div class=ygrid>
        <label class=check><input type=checkbox id=f_speed ${C.speed ? "checked" : ""}> <span>⚡ Hız bonusu (en hızlı 3 doğruya +15 / +10 / +5)</span></label>
        <div><label class=check><input type=checkbox id=f_wheel ${C.wheel ? "checked" : ""}> <span>🎡 Şans çarkı (aşama başına 1 çevirme)</span></label>
          <div ${C.wheel ? "" : "hidden"}><div class="fl sm">Çarkı kim çevirir?</div>${seg("f_wby", [["tahta", "🖥 Tahtadan (öğretmen)"], ["telefon", "📱 Yarışmacının telefonundan"]], C.wheelBy)}</div></div>
        <label class=check><input type=checkbox id=f_hint ${C.hint ? "checked" : ""}> <span>💡 Yarı yarıya jokeri (iki yanlış şıkkı eler, bedeli %25)</span></label>
        <label>Yanlış cevap cezası<select id=f_pen>${[0, 10, 20, 25, 50].map(v => `<option value=${v} ${+C.penalty === v ? "selected" : ""}>${v ? "Soru puanının %" + v + "'i" : "Ceza yok"}</option>`).join("")}</select></label>
      </div>
      <h3>Aşamalar</h3>
      <div id=stg>${C.stages.map((S, s) => `<div class=stg data-s=${s}>
        <div class="row"><input class=sname value="${E(S.name)}" maxlength=30><button class="btn sm danger" data-rm ${C.stages.length < 2 ? "disabled" : ""}>Aşamayı sil</button></div>
        <div class=two3><label>Soru puanı<input type=number class=spts min=1 max=10000 value=${S.pts}></label><label>Süre (${tUnit})<input type=number class=stime min=1 max=${C.flow === "soru" ? 600 : 120} value=${S.time}></label></div>
        <div class=qstrip>${S.qs.map((q, i) => {
          const item = byId[q];
          const hazir = !!(item.answer || item.tur === "acik" || item.kaynak === "matatolye");
          const ansText = item.answer || (item.kaynak === "matatolye" ? "Hazır" : "?");
          return `<div class=qs><span class=ord>${i + 1}</span><img src="${E(item.thumb || item.gorselUrl || "")}" alt=""><span class="ansb ${hazir ? "" : "none"}">${E(ansText)}</span>
          <span class=qsb><button class="btn sm" data-l=${i} title="Sola">◀</button><button class="btn sm" data-r=${i} title="Sağa">▶</button><button class="btn sm danger" data-x=${i}>✕</button></span></div>`;
        }).join("")}
          <button class="btn qadd" data-add>＋ Soru ekle</button></div>
      </div>`).join("")}</div>
      <button class=btn id=addst>＋ Aşama ekle</button>
      <p class="mu sm">Cevabı işaretlenmemiş (?) kişisel sorular yarışmada kullanılamaz; MatAtölye Soruları cevap anahtarı başlatılırken otomatik yüklenir.</p>`;
    const bindSeg = (sel, key, num) => $(sel).onclick = e => { const v = e.target.dataset?.v; if (v == null) return; C[key] = num ? +v : v; read(); draw(); };
    bindSeg("#f_kind", "kind"); bindSeg("#f_groups", "groups", 1); bindSeg("#f_flow", "flow"); bindSeg("#f_choices", "choices", 1); bindSeg("#f_wby", "wheelBy");
    $("#f_wheel").onchange = () => { read(); draw(); };
    $("#form").querySelectorAll(".stg").forEach(el => {
      const s = +el.dataset.s, S = C.stages[s];
      el.onclick = async e => {
        const t = e.target, d = t.dataset;
        if (d.rm != null) {
          const ok = await confirmGameDialog({ title: "Aşamayı sil", text: `"${S.name}" aşaması kaldırılacak.`, confirmLabel: "Sil", danger: true, root: view });
          if (ok) { read(); C.stages.splice(s, 1); draw(); }
        }
        else if (d.l != null && +d.l > 0) { read(); [S.qs[+d.l - 1], S.qs[+d.l]] = [S.qs[+d.l], S.qs[+d.l - 1]]; draw(); }
        else if (d.r != null && +d.r < S.qs.length - 1) { read(); [S.qs[+d.r + 1], S.qs[+d.r]] = [S.qs[+d.r], S.qs[+d.r + 1]]; draw(); }
        else if (d.x != null) { read(); S.qs.splice(+d.x, 1); draw(); }
        else if (d.add != null) { read(); soruEkleSecimi(E, () => picker(s), async () => { const q = await manuelForm(ctx, { st: {} }); if (!q) return; bank.unshift(q); byId[q.id] = q; S.qs.push(q.id); draw(); }); }
      };
    });
    $("#addst").onclick = () => { read(); const n = C.stages.length + 1; C.stages.push({ name: n + ". Aşama", pts: 100 * n, time: C.flow === "soru" ? 30 : 8, qs: [] }); draw(); };
  }
  function read() {
    if (!$("#f_title")) return;
    C.title = $("#f_title").value.trim().slice(0, 80); C.speed = $("#f_speed").checked; C.wheel = $("#f_wheel").checked; C.hint = $("#f_hint").checked; C.penalty = +$("#f_pen").value;
    $("#form").querySelectorAll(".stg").forEach(el => { const S = C.stages[+el.dataset.s]; S.name = clean(el.querySelector(".sname").value) || "Aşama"; S.pts = Math.max(1, Math.min(10000, +el.querySelector(".spts").value || 100)); S.time = Math.max(1, +el.querySelector(".stime").value || 1); });
  }
  function picker(s) {
    const F = { kaynak: "kisisel", topic: "", merkeziSorular: [], yukleniyor: false, hata: "", bosNeden: "", altKod: "" };
    const S = C.stages[s], used = new Set(C.stages.flatMap(x => x.qs));
    const m = document.createElement("div"); m.className = "modal"; document.body.append(m);
    const topics = [...new Set(bank.map(q => q.topic).filter(Boolean))].sort((a, b) => a.localeCompare(b, "tr"));
    const ok = q => !!(q.answer || q.tur === "acik" || q.kaynak === "matatolye");

    m.innerHTML = `<div class="mbox big">
      <div class=row><h3>${E(S.name)} · soru seç</h3><button class="btn primary" id=pk>Tamam (${S.qs.length})</button></div>
      <div id="pkSrc" style="margin:8px 0">${kaynakSeciciHTML(F.kaynak, { ikisiDahil: true })}</div>
      <div id="pkFilters"></div>
      <div class=rnd><span>Rastgele ekle:</span><input id=rn type=number min=1 max=50 value=5 style="width:64px"> soru <button class="btn sm" id=rgo>Çek</button> <span class="mu sm">(Aktif filtredeki uygun sorulardan seçilir)</span></div>
      <div id="pkList"></div>
    </div>`;

    const pkBtn = m.querySelector("#pk");
    const filtersEl = m.querySelector("#pkFilters");
    const listEl = m.querySelector("#pkList");

    const aktifListe = () => {
      const kis = bank.filter(q => !F.topic || q.topic === F.topic);
      if (F.kaynak === "kisisel") return kis;
      if (F.kaynak === "matatolye") return F.merkeziSorular;
      const gorulen = new Set();
      const birlesik = [];
      for (const q of [...kis, ...F.merkeziSorular]) {
        if (!gorulen.has(q.id)) { gorulen.add(q.id); birlesik.push(q); }
      }
      return birlesik;
    };

    const drawList = () => {
      pkBtn.textContent = `Tamam (${S.qs.length})`;
      const list = aktifListe();
      if (F.kaynak !== "kisisel" && F.yukleniyor) {
        listEl.innerHTML = `<p class="mu sm">MatAtölye Soruları yükleniyor…</p>`;
        return;
      }
      if (F.kaynak === "matatolye" && F.hata) {
        listEl.innerHTML = `<p class="err">${E(F.hata)}</p>`;
        return;
      }
      if (F.kaynak === "matatolye" && !F.altKod) {
        listEl.innerHTML = `<p class="mu sm">Soruları görüntülemek için sınıf, tema ve alt başlık seçin.</p>`;
        return;
      }
      if (!list.length) {
        const bosMsg = F.kaynak === "kisisel"
          ? (bank.length ? "Bu konuda soru bulunamadı." : `Kişisel soru bankanız boş. Önce <a href="#/kes">kesme aracıyla</a> soru ekleyin veya MatAtölye Soruları sekmesine geçin.`)
          : E(F.bosNeden || "Seçili filtrede soru bulunamadı.");
        listEl.innerHTML = `<p class="mu sm">${bosMsg}</p>`;
        return;
      }
      listEl.innerHTML = `<div class="qgrid pick">${list.map(q => {
        const n = S.qs.indexOf(q.id) + 1;
        const other = !n && used.has(q.id);
        const merkez = q.kaynak === "matatolye";
        const badge = merkez ? (zorlukEtiketi(q.zorluk) || "Hazır") : (q.answer || "?");
        const etiketTxt = merkez ? (q.altBaslik || q.tema || "MatAtölye") : (q.topic || "Konusuz");
        return `<button class="qc ${n ? "chosen" : ""} ${other ? "dim" : ""}" data-id="${E(q.id)}" ${ok(q) ? "" : `disabled title='Cevabı işaretlenmemiş'`}>${n ? `<span class=ord>${n}</span>` : ""}<img src="${E(q.thumb || q.gorselUrl || "")}" alt="" loading=lazy><span class=qm><b class="ansb ${ok(q) ? "" : "none"}">${E(badge)}</b><span class=tp>${E(etiketTxt)}</span>${merkez ? `<span class="mk-src-tag">MatAtölye</span>` : ""}${other ? "<span class=tp>başka aşamada</span>" : ""}</span></button>`;
      }).join("")}</div>`;
      listEl.querySelectorAll(".qc").forEach(b => b.onclick = () => {
        const id = b.dataset.id;
        const i = S.qs.indexOf(id);
        if (i >= 0) S.qs.splice(i, 1);
        else {
          const found = list.find(x => x.id === id);
          if (found) byId[id] = found;
          S.qs.push(id);
        }
        drawList();
      });
    };

    const drawFilters = () => {
      filtersEl.innerHTML = "";
      if (F.kaynak === "kisisel" || F.kaynak === "ikisi") {
        const kWrap = document.createElement("div");
        kWrap.innerHTML = `<label>Soru Bankam konusu<select id=pt><option value="">Tümü</option>${topics.map(t => `<option ${t === F.topic ? "selected" : ""} value="${E(t)}">${E(t)}</option>`).join("")}</select></label>`;
        filtersEl.append(kWrap);
        kWrap.querySelector("#pt").onchange = e => { F.topic = e.target.value; drawList(); };
      }
      if (F.kaynak === "matatolye" || F.kaynak === "ikisi") {
        const mWrap = document.createElement("div");
        mWrap.style.marginTop = F.kaynak === "ikisi" ? "10px" : "0";
        filtersEl.append(mWrap);
        mountMerkeziKademeli({
          container: mWrap,
          onChange: ({ sorular, yukleniyor, hata, bosNeden, altKod }) => {
            F.merkeziSorular = sorular || [];
            F.yukleniyor = !!yukleniyor;
            F.hata = hata || "";
            F.bosNeden = bosNeden || "";
            F.altKod = altKod || "";
            for (const q of F.merkeziSorular) byId[q.id] = q;
            drawList();
          }
        });
      } else {
        F.merkeziSorular = [];
        F.yukleniyor = false;
        F.hata = "";
        F.altKod = "";
        drawList();
      }
    };

    kaynakSeciciBagla(m.querySelector("#pkSrc"), next => {
      F.kaynak = gecerliKaynak(next, true);
      drawFilters();
    });

    pkBtn.onclick = () => { m.remove(); draw(); };
    m.querySelector("#rgo").onclick = () => {
      const n = Math.max(1, Math.min(50, +m.querySelector("#rn").value || 1));
      const pool = aktifListe().filter(q => ok(q) && !S.qs.includes(q.id) && !used.has(q.id));
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const pick = pool.slice(0, n);
      for (const q of pick) byId[q.id] = q;
      S.qs.push(...pick.map(q => q.id));
      toast(pick.length < n ? `Havuzda yalnızca ${pick.length} uygun soru vardı; hepsi eklendi.` : `${pick.length} soru rastgele eklendi.`);
      drawList();
    };

    drawFilters();
  }
  const syncDepoRefs = () => {
    const usedQs = C.stages.flatMap(S => (S.qs || []).map(id => byId[id]).filter(Boolean));
    const refs = depoRefsTopla(usedQs);
    if (Object.keys(refs).length) C.depoRefs = refs;
    else delete C.depoRefs;
  };
  const save = async () => { read(); syncDepoRefs(); compId = await fb.saveComp(uid, compId, structuredClone(C)); if (location.hash !== "#/yarisma/" + compId) history.replaceState(null, "", "#/yarisma/" + compId); };
  $("#save").onclick = () => run($("#save"), async () => { await save(); toast("Yarışma kaydedildi."); });
  $("#live").onclick = () => run($("#live"), async () => {
    read();
    const st = C.stages.filter(S => S.qs.length);
    if (!st.length) return toast("Önce en az bir aşamaya soru ekle.", "err");
    if (st.some(S => S.qs.some(q => !byId[q].answer && byId[q].tur !== "acik" && byId[q].kaynak !== "matatolye"))) return toast("Cevabı işaretlenmemiş sorular var.", "err");
    // Hangi adımın ne kadar sürdüğünü ölç (tahtada küçük yazıyla gösterilir)
    const btn = $("#live"), tm = [], t0 = now(); let tp = t0;
    const step = (txt) => { btn.textContent = txt; };
    const mark = name => { const t = now(); tm.push(`${name} ${((t - tp) / 1000).toFixed(1)}`); tp = t; };
    step("1/3 Kaydediliyor…"); await save(); mark("kaydet");
    const newCode = () => String(100000 + Math.floor(Math.random() * 900000));
    let code = newCode();
    const key = {}, jobs = [], nQ = st.reduce((t, S) => t + S.qs.length, 0); let got = 0;
    step(`2/3 Sorular hazırlanıyor 0/${nQ}…`);
    const allStageQs = st.flatMap(S => S.qs.map(id => byId[id]).filter(Boolean));
    await soruCozumleriHazirla(allStageQs);
    if (st.some(S => S.qs.some(q => !byId[q].answer && byId[q].tur !== "acik"))) {
      return toast("Bazı soruların cevap anahtarı yüklenemedi.", "err");
    }
    // Sınırlı paralellik: soru sırası korunur, yüzlerce ağ isteği aynı anda açılmaz.
    for (let s = 0; s < st.length; s++) for (let i = 0; i < st[s].qs.length; i++) {
      const q = byId[st[s].qs[i]]; key[kOf(s, i)] = q.answer;
      jobs.push({ q, s, i });
    }
    const qs = await mapLimit(jobs, 6, async ({ q, s, i }) => {
      const img = q.tmpImg || await soruGorselGetir(fb, uid, q, C.depoRefs).catch(() => null) || q.thumb;
      if (!img) throw new Error("Bir sorunun görseli bulunamadı.");
      let w = q.w, h = q.h;
      if (q.kaynak === "matatolye" && (!w || !h || (w === 800 && h === 480))) {
        const m = await gorselBoyutuOlc(img).catch(() => null);
        if (m) { w = m.w; h = m.h; }
      }
      step(`2/3 Sorular hazırlanıyor ${++got}/${nQ}…`);
      return { k: kOf(s, i), st: s, i, img, w, h, tur: q.tur || "coktan" };
    }); mark("indir");
    const types = Object.fromEntries(qs.map(x => [x.k, x.tur]));
    const live = { owner: uid, title: C.title || "Yarışma", kind: C.kind, flow: C.flow, groups: C.kind === "grup" ? C.groups : 0, choices: C.choices, speed: C.speed, wheel: C.wheel, wheelBy: C.wheelBy || "tahta", hint: C.hint, penalty: C.penalty,
      stages: st.map(S => ({ name: S.name, n: S.qs.length, pts: S.pts, time: S.time * (C.flow === "soru" ? 1000 : 60000) })),
      phase: "ready", st: 0, qi: 0, run: false, left: 0, roster: {}, res: {}, rev: 0, compId, types };
    live.left = live.stages[0].time;
    step("3/3 Canlı yarışma kuruluyor…");
    // Kodun boş olup olmadığını ayrıca sormuyoruz (yavaş bir okuma); başkasına aitse kurallar reddeder, yeni kodla tekrar dener
    for (let t = 0; ; t++) { try { await fb.createLive(code, live, qs, key); break; } catch (e) { if (t < 4 && e?.code === "permission-denied") code = newCode(); else throw e; } }
    mark("kur");
    HANDOFF[code] = { live: { ...live }, key, qs };   // tahta bunları yeniden indirmeden hemen açılır
    C.liveCode = code; await fb.saveComp(uid, compId, structuredClone(C)); mark("bitir");
    try { sessionStorage.setItem("mt_launch", JSON.stringify({ code, tm, t0 })); } catch { }
    location.hash = "#/tahta/" + code;
  });
  draw();
}

/* ====================== TAHTA (öğretmen) ====================== */
export async function boardView(ctx, code) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="card full"><p class=mu>Yarışma açılıyor…</p></div>`;
  let L, key, B, players = [], qimg = {}, launchInfo = "", editPts = false;
  try {
    const H = HANDOFF[code]; delete HANDOFF[code];
    const firstP = H ? Promise.resolve(H.live) : new Promise((ok, no) => { const u = fb.watchLive(code, d => { u(); ok(d); }, no); });
    // Okumalar aynı anda yapılır (tek tek beklemek tahtanın açılışını uzatıyordu)
    const [first, k0, b0, q0] = await Promise.all([firstP, H ? H.key : fb.getKey(code).catch(() => ({})), H ? null : fb.getBoard(code).catch(() => null), H ? H.qs : fb.getLiveQs(code).catch(() => [])]);
    if (!first) { view.innerHTML = `<div class=card><h1>Yarışma bulunamadı</h1><p>Bu kodla açık bir yarışma yok; kapatılmış olabilir.</p><a href="#/yarisma">Yarışmalarım</a></div>`; return; }
    if (first.owner !== uid) { view.innerHTML = `<div class=card><p class=err>Bu yarışmanın tahtasını yalnızca kuran öğretmen açabilir.</p></div>`; return; }
    L = first; key = k0;
    if (!Object.keys(key).length) key = await fb.getKey(code);   // izin hatasında bir kez daha dene
    B = Object.assign({ ans: {}, arr: {}, ov: {}, adj: {}, hint: {}, free: {}, wheel: {}, seen: {}, endAt: 0 }, b0 || {});
    q0.forEach(q => qimg[q.k] = q);
    try { const lt = JSON.parse(sessionStorage.getItem("mt_launch") || "null"); if (lt?.code === code) { lt.tm.push(`tahta ${((now() - lt.t0) / 1000 - lt.tm.reduce((a, x) => a + +x.split(" ")[1], 0)).toFixed(1)}`); launchInfo = `Açılış ${((now() - lt.t0) / 1000).toFixed(1)} sn (${lt.tm.join(" · ")})`; sessionStorage.removeItem("mt_launch"); } } catch { }
  } catch (e) { view.innerHTML = `<div class=card><p class=err>${E(msg(e))}</p></div>`; return; }

  if (!view.isConnected) return;
  const alive = () => document.body.contains(root);
  document.body.classList.add("yz", "tahta");
  view.innerHTML = `<div class="board" id=board><div class=bbar><div><a href="#/yarisma" class="mu sm">← Yarışmalarım</a> <b class=btitle>${E(L.title)}</b> <span class="mu sm">Kod: <b>${code}</b></span>${launchInfo ? ` <span class="mu sm" title="Canlı başlat süresi">⏱ ${E(launchInfo)}</span>` : ""}</div><div class="row" id=bctl></div></div><div class=bbody><div id=bmain></div><div id=bwheel></div></div></div>`;
  const root = $("#board");
  const S = () => L.stages[L.st];
  const win = () => L.flow === "soru" ? [kOf(L.st, L.qi)] : Array.from({ length: S().n }, (_, i) => kOf(L.st, i));
  const wkey = () => L.flow === "soru" ? kOf(L.st, L.qi) : `s${L.st}`; // bu aşama/soru için "ilk bitiren" kaydı
  const nm = p => L.kind === "grup" ? (p.name ? `${p.name}` : `Grup ${p.slot + 1}`) : (p.name || "?");
  const active = () => L.kind === "grup" ? Object.entries(L.roster || {}).map(([slot, pid]) => ({ ...(players.find(p => p.id === pid) || { id: pid, name: "" }), slot: +slot })).sort((a, b) => a.slot - b.slot) : players.filter(p => p.name);
  // Ayrılma sinyali anında; beklenmedik kopuşta 3 canlılık aralığı beklenir.
  const away = p => p.beat === -1;
  const online = p => !away(p) && now() - (B.seen[p.id] || p.beat || 0) < presencePolicy(L.kind).expires;
  const presTxt = p => online(p) ? "● bağlı" : away(p) ? "✗ ayrıldı" : "✗ bağlantı yok";
  const presence = () => JSON.stringify(active().map(p => [p.id,p.name,p.slot,online(p),away(p)]));
  let renderedPresence = null;

  /* ---- kalıcı tahta durumu (sayfa yenilense de kaybolmaz) ---- */
  let saveT = 0; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => fb.saveBoard(code, B).catch(e => console.warn(e)), 1200); };
  const pub = (patch, stamp) => { Object.assign(L, patch); return fb.updateLive(code, patch, stamp).catch(e => toast(msg(e), "err")); };
  // Süre olayları sunucu saatiyle damgalanır (at); telefonlar kalan süreyi bu damgadan hesaplar, böylece saatler kaymaz

  /* ---- zamanlayıcı ---- */
  const leftMs = () => L.run ? Math.max(0, B.endAt - now()) : L.left;
  let lastTick = -1, closing = false;
  const timer = setInterval(() => {
    if (!alive()) { clearInterval(timer); return; }
    if (L.phase === "run" && L.run) {
      const l = leftMs(), s = Math.ceil(l / 1000);
      const el = $("#bt"); if (el) { el.textContent = fmtT(l); el.classList.toggle("warn", s <= 10); }
      if (s <= 5 && s > 0 && s !== lastTick) { lastTick = s; SFX.tick(s); }
      if (l <= 0 && !closing) { closing = true; setTimeout(() => { if (alive() && closing) endWindow(); }, 1800); } // yoldaki son cevaplar için kısa bekleme
    }
  }, 250);

  function startWindow() {
    const t = L.phase === "ready" ? (L.left || S().time) : L.left;
    B.endAt = now() + t; persist(); SFX.gong();
    pub({ phase: "run", run: true, left: t }, true); draw();
  }
  function pause() { closing = false; const l = leftMs(); pub({ run: false, left: l }, true); draw(); }
  function resume() { B.endAt = now() + L.left; persist(); pub({ run: true, left: L.left }, true); draw(); }
  function addMin() { closing = false; if (L.run) { B.endAt += 60000; persist(); pub({ left: leftMs() }, true); } else pub({ left: L.left + 60000 }, true); draw(); }
  function endWindow() {
    closing = false;
    if (L.phase !== "run") return;
    SFX.end(); setTimeout(() => SFX.reveal(), 1600);
    const sc = computeScores(L, key, B, active());
    const res = {}; active().forEach(p => { const o = sc[p.id]; res[p.id] = { tot: o.tot, last: Object.fromEntries(win().map(k => [k, o.per[k] ? { ok: o.per[k].ok, pts: o.per[k].pts, spd: o.per[k].spd, c: key[k] } : null])), wv: o.wheel[L.st] || 0 }; });
    const rank = Object.entries(res).sort((a, b) => b[1].tot - a[1].tot); rank.forEach(([id], i) => res[id].rank = i + 1);
    pub({ phase: "reveal", run: false, left: 0, res, rev: (L.rev || 0) + 1 }); persist(); draw();
  }
  function next() {
    if (L.flow === "soru" && L.qi + 1 < S().n) pub({ phase: "ready", qi: L.qi + 1, left: S().time });
    else if (L.st + 1 < L.stages.length) pub({ phase: "ready", st: L.st + 1, qi: 0, left: L.stages[L.st + 1].time });
    else return finish();
    draw();
  }
  async function finish() {
    const sc = computeScores(L, key, B, active());
    const order = active().map(p => ({ p, tot: sc[p.id].tot })).sort((a, b) => b.tot - a.tot);
    const ranking = order.map(x => ({ name: nm(x.p), tot: x.tot }));
    const res = {}; order.forEach((x, i) => res[x.p.id] = { tot: x.tot, rank: i + 1, last: {} });
    await pub({ phase: "end", run: false, res });
    try { await fb.saveResult(uid, code, { title: L.title, kind: L.kind, ranking, detail: reportData(L, key, B, active(), sc, nm) }); } catch (e) { console.warn(e); }
    SFX.w[0](); konfeti(); draw();
  }

  /* ---- oyuncuları izle: cevaplar, ipuçları, çark, gruplar ---- */
  const spinQ = []; let spinning = false;
  const stopP = fb.watchPlayers(code, (list, changed) => {
    if (!alive()) { stopP(); return; }
    players = list; const t = now(); let dirty = false;
    changed.forEach(id => { B.seen[id] = t; });
    // Grup yerleri: her gruba ilk gelen cihaz
    if (L.kind === "grup") {
      const roster = { ...(L.roster || {}) }; let ch = false;
      Object.entries(roster).forEach(([slot, pid]) => { const p = list.find(x => x.id === pid); if (!p || p.slot !== +slot) { delete roster[slot]; ch = true; } });
      list.filter(p => p.slot != null && p.slot < L.groups && !roster[p.slot] && !Object.values(roster).includes(p.id)).sort((a, b) => (a.joined || 0) - (b.joined || 0)).forEach(p => { if (!roster[p.slot]) { roster[p.slot] = p.id; ch = true; SFX.join(); } });
      if (ch) pub({ roster });
    }
    const act = new Set(active().map(p => p.id)), open = L.phase === "run" && (L.run || closing) ? new Set(win()) : new Set();
    list.forEach(p => {
      if (!act.has(p.id)) return;
      for (const [k, a] of Object.entries(p.a || {})) {
        if (B.ans[p.id]?.[k] != null || !open.has(k) || !gecerliCevap(L, k, a)) continue;
        (B.ans[p.id] ??= {})[k] = a; (B.arr[p.id] ??= {})[k] = t; dirty = true;
      }
      if (L.phase === "run" && (L.run || closing) && !B.first?.[wkey()] && win().every(k => B.ans[p.id]?.[k] != null)) {
        (B.first ??= {})[wkey()] = p.id; dirty = true; SFX.first();
        pub({ first: { ...(L.first || {}), [wkey()]: p.id } });
      }
      for (const k of Object.keys(p.h || {})) {
        if (!L.hint || tipOf(L, k) !== "coktan" || B.hint[p.id]?.[k] || !open.has(k) || B.ans[p.id]?.[k] != null) continue;
        const wrong = L5.slice(0, L.choices).split("").filter(c => c !== key[k]).sort(() => Math.random() - .5).slice(0, 2).sort();
        (B.hint[p.id] ??= {})[k] = wrong; const s = +k.split("_")[0];
        if (B.wheel[p.id]?.[s] === 1 && !(B.free[p.id] ??= {})[s]) B.free[p.id][s] = k;
        fb.setPriv(code, p.id, { h: { [k]: wrong } }); dirty = true;
      }
      for (const s of Object.keys(p.spin || {}).map(Number)) {
        if (!L.wheel || L.wheelBy === "tahta" || B.wheel[p.id]?.[s] != null || s !== L.st || !["ready", "run"].includes(L.phase) || Object.keys(B.ans[p.id] || {}).some(k => k.startsWith(s + "_")) || spinQ.some(x => x.id === p.id && x.s === s)) continue;
        spinQ.push({ id: p.id, s, name: nm(p) });
      }
    });
    if (dirty) persist();
    runSpins(); if (dirty || presence() !== renderedPresence) draw();
  }, e => { if (alive()) toast(msg(e), "err"); });
  const stopL = fb.watchLive(code, d => { if (!alive()) { stopL(); return; } if (!d) { toast("Yarışma kapatıldı."); location.hash = "#/yarisma"; } });

  // Çark tahtada hep görünür (proje1 gibi); döndürme ekranı değiştirmeden yerinde olur
  let rot = 0, wg = null, wmsg = "", wStage = null, spinId = null;
  async function runSpins() {
    if (!alive() || spinning || !spinQ.length) return;
    wheelPanel(); const cv = $("#wc"); if (!cv) return;
    spinning = true;
    const { id, s, name } = spinQ.shift(), i = Math.floor(Math.random() * 5), pts = L.stages[s].pts;
    (B.wheel[id] ??= {})[s] = i; persist(); spinId = id;
    wg = null; wmsg = `${name} çeviriyor…`; wheelPanel(); SFX.spin();
    rot = 360 * (Math.ceil(rot / 360) + 5) - (i + .5) * 72;
    cv.style.transition = "transform 4.2s cubic-bezier(.12,.7,.1,1)"; cv.style.transform = `rotate(${rot}deg)`;
    await new Promise(r => setTimeout(r, 4400));
    SFX.w[i](); wmsg = `${name}: ${W_NAMES(pts)[i]}`;
    await fb.setPriv(code, id, { w: { [s]: i } }).catch(e => console.warn(e));
    spinning = false; spinId = null; draw(); runSpins();
  }
  function wheelPanel() {
    const box = $("#bwheel"); if (!box) return;
    if (!L.wheel || !["ready", "run"].includes(L.phase)) { box.innerHTML = ""; wStage = null; return; }
    const s = L.st, pts = S().pts;
    if (wStage !== s || !$("#wc")) {
      if (wStage !== s) { wg = null; wmsg = ""; }
      wStage = s;
      box.innerHTML = `<div class="wp"><div class=pw><div class=ptr></div><canvas id=wc width=420 height=420></canvas></div>
        <div class=wside><h2>🎡 Şans Çarkı · ${E(S().name)}</h2><p class="mu sm">${L.kind === "grup" ? "Grup" : "Yarışmacı"} başına aşamada 1 çevirme; ilk cevap kilitlenmeden önce.</p><div id=wbtns></div><p class=wmsg id=wmsg></p></div></div>`;
      drawWheel($("#wc"), pts); $("#wc").style.transform = `rotate(${rot}deg)`;
    }
    const can = p => B.wheel[p.id]?.[s] == null && !spinQ.some(x => x.id === p.id) && !Object.keys(B.ans[p.id] || {}).some(k => k.startsWith(s + "_"));
    const act = active(), shown = p => B.wheel[p.id]?.[s] != null && p.id !== spinId; // sonuç çark durmadan görünmesin
    $("#wbtns").innerHTML = L.wheelBy === "tahta"
      ? `<div class=wpl>${act.map(p => `<button class="wpb ${wg === p.id ? "on" : ""}" data-w="${E(p.id)}" ${can(p) && !spinning ? "" : "disabled"} ${L.kind === "grup" ? `style="--c:${GCOL[p.slot % 8]}"` : ""}>${E(nm(p))}${shown(p) ? `<small>${E(W_NAMES(pts)[B.wheel[p.id][s]])}</small>` : ""}</button>`).join("") || `<span class=mu>Henüz katılan yok.</span>`}</div>
         <button class="btn primary wgo" id=wgo ${wg && !spinning && act.some(p => p.id === wg && can(p)) ? "" : "disabled"}>ÇEVİR</button>`
      : `<p class=mu>📱 Yarışmacılar çarkı kendi telefonlarından çeviriyor.</p><div class=wpl>${act.filter(shown).map(p => `<span class="wpb done" ${L.kind === "grup" ? `style="--c:${GCOL[p.slot % 8]}"` : ""}>${E(nm(p))}<small>${E(W_NAMES(pts)[B.wheel[p.id][s]])}</small></span>`).join("")}</div>`;
    $("#wmsg").textContent = wmsg;
    $("#wbtns").querySelectorAll("[data-w]").forEach(b => b.onclick = () => { wg = b.dataset.w; ac(); wheelPanel(); });
    const go = $("#wgo"); if (go) go.onclick = () => { const p = act.find(x => x.id === wg); if (!p || !can(p)) return; spinQ.push({ id: p.id, s, name: nm(p) }); runSpins(); };
  }

  /* ---- çizim ---- */
  function controls() {
    const b = (id, t, cls = "") => `<button class="btn ${cls}" id=${id}>${t}</button>`;
    let h = "";
    if (L.phase === "ready") h += b("c_start", `▶ ${L.flow === "soru" ? `Soruyu başlat` : `${E(S().name)}'yı başlat`}`, "primary");
    if (L.phase === "run") h += (L.run ? b("c_pause", "⏸ Duraklat") : b("c_resume", "▶ Devam", "primary")) + b("c_min", "+1 dk") + b("c_end", "⏹ Süreyi bitir", "danger");
    if (L.phase === "reveal") h += b("c_next", L.flow === "soru" && L.qi + 1 < S().n ? "Sonraki soru →" : L.st + 1 < L.stages.length ? "Sonraki aşama →" : "🏁 Sonuçlar", "primary");
    h += b("c_qr", "📱 Katılım") + b("c_mute", muted ? "🔇" : "🔊") + (L.phase === "end" ? b("c_close", "Canlıyı kapat", "danger") : b("c_fin", "🏁 Bitir", "ghost"));
    $("#bctl").innerHTML = h;
    const on = (id, f) => { const el = $("#" + id); if (el) el.onclick = f; };
    on("c_start", () => { ac(); startWindow(); }); on("c_pause", pause); on("c_resume", resume); on("c_min", addMin);
    on("c_end", async () => {
      const ok = await confirmGameDialog({ title: "Süreyi bitir", text: "Süre şimdi bitirilip çözüme geçilecek.", confirmLabel: "Bitir", danger: true, root });
      if (ok) endWindow();
    }); on("c_next", next);
    on("c_qr", qrModal); on("c_mute", () => { muted = !muted; try { localStorage.setItem("mt_mute", muted ? "1" : "0"); } catch { } if (!muted) tone(880, 0, .12, "sine", .2); controls(); });
    on("c_fin", async () => {
      const ok = await confirmGameDialog({ title: "Yarışmayı bitir", text: "Yarışma şimdi sonlandırılacak ve sonuçlar gösterilecek.", confirmLabel: "Bitir", danger: true, root });
      if (ok) { if (L.phase === "run") endWindow(); finish(); }
    });
    on("c_close", async () => {
      const ok = await confirmGameDialog({ title: "Canlı yarışmayı kapat", text: "Telefonlar bağlantıyı kaybeder; sonuçlar Yarışmalarım bölümünde kalır.", confirmLabel: "Kapat", danger: true, root });
      if (!ok) return;
      run($("#c_close"), async () => { await fb.deleteLive(code); try { const c = await fb.getComp(uid, L.compId); if (c) { delete c.liveCode; await fb.saveComp(uid, L.compId, c); } } catch { } toast("Canlı yarışma kapatıldı."); location.hash = "#/yarisma"; });
    });
  }
  // proje1 tarzı grup kartı: ad + bağlantı, durum etiketi, kilit/ipucu, çark, soru değeri, puan
  function gcard(g) {
    const p = active().find(x => x.slot === g), c = GCOL[g % 8];
    if (!p) return `<div class="gcard empty" style="--c:${c}"><h2>Grup ${g + 1}</h2><span class=gst>Bekleniyor…</span></div>`;
    const ks = win(), s = L.st, pts = S().pts, nL = ks.filter(k => B.ans[p.id]?.[k] != null).length, nh = ks.filter(k => B.hint[p.id]?.[k]).length;
    const w = p.id === spinId ? undefined : B.wheel[p.id]?.[s];
    const st = L.phase === "ready" ? (w != null ? "Çark Çevirdi" : "Süre başlamadı") : nL === ks.length ? "Hepsi kilitli 🔒" : nL ? `${nL}/${ks.length} kilitli` : nh ? "İpucu Aldı" : w != null ? "Çark Çevirdi" : "Düşünüyor…";
    const val = L.flow === "soru" ? pts - (nh ? (B.free[p.id]?.[s] === ks[0] ? 0 : hintCost(pts, w)) : 0) : null;
    const tot = L.res?.[p.id]?.tot ?? 0, fire = B.first?.[wkey()] === p.id;
    return `<div class="gcard ${online(p) ? "" : "off"} ${fire ? "alev" : ""}" style="--c:${c}"><div class=gch><h2>${E(nm(p))}${fire ? " <span class=flame>🔥</span>" : ""}</h2><em class="pres ${online(p) ? "y" : "n"}">${presTxt(p)}</em></div>
      <span class=gst>${st}</span>
      <p>🔒 Kilitli: <b>${nL}/${ks.length}</b> · 💡 İpucu: <b>${nh}</b></p>
      ${L.wheel ? `<p>🎡 Çark: <b>${w != null ? E(W_NAMES(pts)[w]) : "—"}</b></p>` : ""}
      ${val != null ? `<p>Bu sorunun değeri: <b>${val}</b></p>` : ""}
      <p class=gpts>Puan: ${tot}</p></div>`;
  }
  const gcards = () => `<div class="gcards ${L.groups > 4 ? "many" : ""}">${Array.from({ length: L.groups }, (_, g) => gcard(g)).join("")}</div>`;
  function rosterHTML() {
    const act = active();
    if (L.kind === "grup") return gcards();
    if (false) return `<div class=groster>${Array.from({ length: L.groups }, (_, g) => { const p = act.find(x => x.slot === g); return `<div class="gchip ${p ? (online(p) ? "on" : "off") : "empty"}" style="--c:${GCOL[g % 8]}"><i></i><b>${p ? E(nm(p)) : `Grup ${g + 1}`}</b><span>${p ? presTxt(p) : "bekleniyor"}</span></div>`; }).join("")}</div>`;
    return `<p class=mu>${act.length} öğrenci katıldı</p><div class=groster>${act.map(p => `<div class="gchip ${online(p) ? "on" : "off"}"><i></i><b>${E(p.name)}</b><span>${online(p) ? "" : presTxt(p)}</span></div>`).join("")}</div>`;
  }
  // Puan durumunda sıra değişince satırlar eski yerinden yeni yerine kayarak geçer
  const lastY = new Map();
  const flip = m => {
    const rows = [...m.querySelectorAll(".srow[data-id]")], now = new Map(rows.map(r => [r.dataset.id, r.getBoundingClientRect().top]));
    rows.forEach(r => { const was = lastY.get(r.dataset.id), dy = was != null ? was - now.get(r.dataset.id) : 0;
      if (Math.abs(dy) > 1) r.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], { duration: 800, easing: "cubic-bezier(.2,.8,.2,1)" }); });
    lastY.clear(); now.forEach((v, k) => lastY.set(k, v));
  };
  function draw() { if (!alive()) return; drawRaw(); flip($("#bmain")); renderedPresence = presence(); }
  function drawRaw() {
    if (!alive()) return; controls(); wheelPanel();
    const m = $("#bmain"), act = active();
    if (L.phase === "ready") {
      const lobby = L.st === 0 && L.qi === 0;
      m.innerHTML = `<div class=bready>${lobby ? `<div class=qrbox>${QR.svg(joinURL(code), 300)}<div class=code>${code}</div><p class="mu sm">${E(SITE())} → Yarışmaya katıl</p></div>` : ""}
        <div class=bstage><h2>${E(S().name)}${L.flow === "soru" ? ` · Soru ${L.qi + 1} / ${S().n}` : ` · ${S().n} soru`}</h2>
        <p class=mu>Soru puanı <b>${S().pts}</b> · Süre <b>${fmtT(L.left)}</b>${L.wheel && L.qi === 0 ? " · 🎡 Çark çevrilebilir" : ""}</p>${rosterHTML()}${scoreTable(false)}</div></div>`;
    } else if (L.phase === "run") {
      const k = win();
      const done = p => k.filter(x => B.ans[p.id]?.[x] != null).length;
      m.innerHTML = `<div class=brun><div class=btrow><div class=btime><span id=bt class="${L.run ? "" : "paused"}">${fmtT(leftMs())}</span>${L.run ? "" : "<small>⏸ duraklatıldı</small>"}</div><h2>${E(S().name)}${L.flow === "soru" ? ` · Soru ${L.qi + 1} / ${S().n}` : ` · ${S().n} soru`}</h2></div>
        ${L.flow === "soru" ? `<div class=bq><img src="${E(qimg[k[0]]?.img || "")}" alt="">${TXT(tipOf(L, k[0])) ? `<span class=mu>✎ Yazılı cevap</span>` : `<div class=bopts>${OPTS(tipOf(L, k[0]), L.choices).map(c => `<span>${c}</span>`).join("")}</div>`}</div>` : ""}
        ${L.kind === "grup" ? gcards() : ""}<div class=gstat ${L.kind === "grup" ? "hidden" : ""}>${act.map(p => `<div class="gs ${online(p) ? "" : "off"}" ${L.kind === "grup" ? `style="--c:${GCOL[p.slot % 8]}"` : ""}><b>${E(nm(p))}</b><em class="pres ${online(p) ? "y" : "n"}">${presTxt(p)}</em><span>${done(p) === k.length ? "Hepsi kilitli 🔒" : done(p) ? `${done(p)}/${k.length} kilitli` : B.wheel[p.id]?.[L.st] != null && !done(p) ? "🎡 çevirdi" : "düşünüyor…"}</span><div class=dots>${k.map(x => `<i class="${B.ans[p.id]?.[x] != null ? "lk" : ""} ${B.hint[p.id]?.[x] ? "hn" : ""}"></i>`).join("")}</div></div>`).join("")}</div></div>`;
    } else if (L.phase === "reveal") {
      const ks = win(), sc = computeScores(L, key, B, act);
      const rows = Math.ceil(ks.length / Math.min(ks.length, 3));
      m.innerHTML = `<div class=brev style="--cols:${Math.min(ks.length, 3)};--rows:${rows}"><div class=revl><h2>✅ Çözüm · ${E(S().name)}${L.flow === "soru" ? ` · Soru ${L.qi + 1}` : ""}</h2>
        <div class=solgrid>${ks.map(k => { const cnt = {}; act.forEach(p => { const a = B.ans[p.id]?.[k]; if (a) cnt[a] = (cnt[a] || 0) + 1; }); const mx = Math.max(1, ...Object.values(cnt));
          return `<div class=sol><img src="${E(qimg[k]?.img || "")}" alt="">${TXT(tipOf(L, k)) ? `<div class=txtlist>${act.map(p => B.ans[p.id]?.[k] != null ? `<span>${E(nm(p))}: <b>${E(B.ans[p.id][k])}</b></span>` : "").join("")}</div>` : ""}<div class=dist>${(TXT(tipOf(L, k)) ? [] : OPTS(tipOf(L, k), L.choices)).map(c => `<div class="${c === key[k] ? "ok" : ""}"><span>${c}</span><i style="height:calc(${(cnt[c] || 0) / mx} * var(--bh) + 4px)"></i><small>${cnt[c] || 0}</small></div>`).join("")}</div>
          <p class=dc>${tipOf(L, k) === "acik" && !key[k] ? "Model cevap yok · öğretmen değerlendirir" : `Doğru cevap: <b class=bigans>${E(cevapGoster(tipOf(L, k), key[k]))}</b>`}</p>
          <div class=marks>${act.map(p => { const o = sc[p.id].per[k]; return `<button class="mk ${o.pend ? "pend" : o.ok ? "ok" : o.a ? "no" : "nil"}" data-p="${E(p.id)}" data-k=${k} title="Değiştirmek için dokun">${E(nm(p))}: ${E(o.a || "—")} ${o.pend ? "⏳" : o.ok ? "✔" : "✘"} <b>${o.pts > 0 ? "+" : ""}${o.pts}</b>${o.spd ? ` ⚡` : ""}${o.hint ? " 💡" : ""}</button>`; }).join("")}</div></div>`; }).join("")}</div>
        </div><div class=revr>${scoreTable(true)}</div></div>`;
      m.querySelectorAll(".mk").forEach(b => b.onclick = async () => {
        const p = b.dataset.p, k = b.dataset.k, cur = sc[p].per[k].ok;
        const ok = await confirmGameDialog({
          title: "Değerlendirmeyi değiştir",
          text: `${b.textContent.split(":")[0]} için bu soru ${cur ? "YANLIŞ" : "DOĞRU"} sayılsın mı?`,
          confirmLabel: cur ? "Yanlış say" : "Doğru say",
          root
        });
        if (!ok) return;
        (B.ov[p] ??= {})[k] = !cur; persist(); republish();
      });
    } else {
      const sc = computeScores(L, key, B, act), r = act.map(p => ({ p, t: sc[p.id].tot })).sort((a, b) => b.t - a.t);
      m.innerHTML = `<div class=bend><h2>🏁 Yarışma bitti</h2><div class=podium>${r.slice(0, 3).map((x, i) => `<div class="pd p${i + 1}" ${L.kind === "grup" ? `style="--c:${GCOL[x.p.slot % 8]}"` : ""}><span>${["🥇", "🥈", "🥉"][i]}</span><b>${E(nm(x.p))}</b><em>${x.t}</em></div>`).join("")}</div>${scoreTable(true)}
        <p class="mu sm">Sonuçlar "Yarışmalarım → Geçmiş sonuçlar"a kaydedildi. İşin bitince "Canlıyı kapat"a bas.</p></div>`;
    }
  }
  function republish() {
    const sc = computeScores(L, key, B, active()), res = { ...L.res };
    Object.keys(res).forEach(id => { if (sc[id]) { res[id] = { ...res[id], tot: sc[id].tot }; Object.keys(res[id].last || {}).forEach(k => { const o = sc[id].per[k]; if (o) res[id].last[k] = { ok: o.ok, pts: o.pts, spd: o.spd, c: key[k] }; }); } });
    const rank = Object.entries(res).sort((a, b) => b[1].tot - a[1].tot); rank.forEach(([id], i) => res[id].rank = i + 1);
    pub({ res }); draw();
  }
  function scoreTable(show) {
    const act = active(); if (!act.length) return "";
    const sc = computeScores(L, key, B, act), r = act.map(p => ({ p, t: sc[p.id].tot })).sort((a, b) => b.t - a.t);
    if (!show && r.every(x => !x.t)) return "";
    return `<div class="stable ${editPts ? "edit" : ""}"><h3>Puan durumu <button class="btn sm ghost" data-edit title="Puanları elle düzelt">${editPts ? "✔ Bitti" : "✍️"}</button></h3>${r.map((x, i) => `<div class=srow data-id="${E(x.p.id)}" ${L.kind === "grup" ? `style="--c:${GCOL[x.p.slot % 8]}"` : ""}><span class=sr>${i + 1}.</span><b>${E(nm(x.p))}</b>${B.wheel[x.p.id]?.[L.st] != null ? `<small>🎡 ${E(W_NAMES(S().pts)[B.wheel[x.p.id][L.st]])}</small>` : ""}<em>${x.t}</em>
      <span class=adj><button class="btn sm" data-adj="${E(x.p.id)}" data-v=-10>−10</button><button class="btn sm" data-adj="${E(x.p.id)}" data-v=10>+10</button></span></div>`).join("")}</div>`;
  }
  root.addEventListener("click", e => { if (e.target.closest("[data-edit]")) { editPts = !editPts; draw(); return; } const b = e.target.closest("[data-adj]"); if (!b) return; B.adj[b.dataset.adj] = (B.adj[b.dataset.adj] || 0) + +b.dataset.v; persist(); if (["reveal", "end"].includes(L.phase)) republish(); else draw(); });
  function qrModal() {
    const url = joinURL(code);
    const modal = openGameModal({
      compact: true,
      root,
      html: `<div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">Canlı katılım</p>
            <h2 class="jp-modal-title">Yarışmaya katıl</h2>
          </div>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <div style="background:#fff;padding:12px;border-radius:14px;display:flex;justify-content:center">${QR.svg(url, 320)}</div>
        <div style="text-align:center;font-family:Fraunces Variable,Georgia,serif;font-size:2.4rem;font-weight:700;letter-spacing:0.12em;color:#ffe69c;font-variant-numeric:tabular-nums">${code}</div>
        <p style="margin:0;text-align:center;font-size:0.84rem;color:#a8bad6;overflow-wrap:anywhere">${E(url)}</p>
        <div class="gm-copy-row">
          <button type="button" class="jp-btn subtle" data-cp-code>Kodu kopyala</button>
          <button type="button" class="jp-btn gold" data-cp-url>Linki kopyala</button>
        </div>`
    });
    modal.box.querySelector("[data-x]").onclick = modal.close;
    modal.box.querySelector("[data-cp-code]").onclick = () => copyText(code, toast, "Katılım kodu kopyalandı.");
    modal.box.querySelector("[data-cp-url]").onclick = () => copyText(url, toast, "Katılım bağlantısı kopyalandı.");
  }
  addEventListener("pointerdown", () => ac(), { once: true });
  draw();
  const pt = setInterval(() => { if (alive() && !spinning && presence() !== renderedPresence) draw(); }, 5000);
  onDetach(root, () => { clearInterval(timer); clearInterval(pt); stopP(); stopL(); });
}

function drawWheel(c, pts) {
  const x = c.getContext("2d"), r = 210, a = 2 * Math.PI / 5, names = ["+" + Math.round(pts * .25) + " Bonus", "Ücretsiz İpucu", "−" + Math.round(pts * .2) + " Puan", "İpucu Cezası", "0 Etki"];
  x.clearRect(0, 0, 420, 420);
  for (let i = 0; i < 5; i++) {
    x.beginPath(); x.moveTo(r, r); x.arc(r, r, r - 4, -Math.PI / 2 + i * a, -Math.PI / 2 + (i + 1) * a); x.closePath(); x.fillStyle = W_COL[i]; x.fill(); x.strokeStyle = "#f7f5ea"; x.lineWidth = 4; x.stroke();
    x.save(); x.translate(r, r); x.rotate(-Math.PI / 2 + (i + .5) * a); x.fillStyle = "#10312b"; x.font = "bold 21px sans-serif"; x.textAlign = "right"; x.fillText(names[i], r - 22, 7); x.restore();
  }
  x.beginPath(); x.arc(r, r, 22, 0, 7); x.fillStyle = "#f7f5ea"; x.fill();
}

/* ====================== TELEFON (öğrenci / grup) ====================== */
export async function joinView(ctx, codeIn) {
  const { view, $, E, toast, fb, msg } = ctx;
  document.body.classList.add("yz");
  if (!codeIn) {
    view.innerHTML = `<div class="card phone"><h1>🏆 Yarışmaya katıl</h1><p class=mu>Tahtadaki 6 haneli kodu yaz.</p><form id=jf><input id=jc inputmode=numeric maxlength=6 autocomplete=off placeholder="123456" class=bigin><button class="btn primary wide">Katıl</button></form></div>`;
    $("#jf").onsubmit = e => { e.preventDefault(); const c = $("#jc").value.replace(/\D/g, ""); if (c.length === 6) location.hash = "#/katil/" + c; else toast("Kod 6 haneli olmalı.", "err"); };
    return;
  }
  const code = codeIn.replace(/\D/g, "").slice(0, 6);
  view.innerHTML = `<div class="card phone"><p class=mu>Bağlanılıyor…</p></div>`;
  let me = fb.user();
  try { if (!me) { await fb.anon(); return; } } // giriş değişince sayfa kendiliğinden yeniden açılır
  catch (e) { view.innerHTML = `<div class="card phone"><h1>Bağlanılamadı</h1><p class=err>${e?.code === "auth/operation-not-allowed" || e?.code === "auth/admin-restricted-operation" ? "Misafir girişi henüz açılmamış. Öğretmenin Firebase'de Anonymous girişini açması gerekiyor." : E(msg(e))}</p></div>`; return; }
  const pid = me.uid;
  muted = localStorage.getItem("mt_psnd") !== "1"; // telefonda ses varsayılan kapalı; öğretmen istemezse hiç çalmaz
  document.body.classList.add("yz");
  let L = null, P = null, priv = {}, qs = null, sel = {}, timerEnd = 0, off = null, lastAt = null;
  let lastBeat = now(), beating = false;
  // Telefonun saati ile sunucu saati arasındaki farkı bir kez ölç (telefon saatleri birkaç saniye şaşabilir)
  const syncClock = async () => { try { const t0 = now(); lastBeat = t0; await fb.beat(code, pid); const p = await fb.getPlayer(code, pid), t1 = now(); if (p?.beat) { off = p.beat - (t0 + t1) / 2; setTimer(true); draw(); } } catch { } };
  const setTimer = force => {
    if (!L?.run) { timerEnd = 0; return; }
    if (L.at && off != null) timerEnd = L.at + L.left - off;                 // sunucu damgası + ölçülmüş fark: en doğru
    else if (force || L.at !== lastAt || !timerEnd) timerEnd = now() + L.left; // yedek: yalnızca yeni süre olayında kur
    lastAt = L.at;
  };
  const canAns = () => L.run && timerEnd - now() > 0;
  const alive = () => document.body.contains(root);
  view.innerHTML = `<div class="phone" id=ph><div class=pbar><b id=pt>🏆</b><span id=ptime></span><button class="btn sm ghost" id=psnd></button></div><div id=pm></div></div>`;
  const root = $("#ph");
  const sndBtn = () => { const b = $("#psnd"); if (b) b.textContent = muted ? "🔇 Ses kapalı" : "🔊 Ses açık"; };
  $("#psnd").onclick = () => { muted = !muted; try { localStorage.setItem("mt_psnd", muted ? "0" : "1"); } catch { } if (!muted) { ac(); SFX.join(); } sndBtn(); };
  sndBtn();
  try { P = await fb.getPlayer(code, pid); } catch (e) { P = null; }
  if (!alive()) return;
  if (P) syncClock();
  const stopL = fb.watchLive(code, d => {
    if (!alive()) { stopL(); return; }
    const prev = L; L = d;
    if (!L) { $("#pm").innerHTML = `<div class="card phone"><h2>Yarışma bulunamadı</h2><p class=mu>Kodu kontrol et ya da yarışma kapatılmış olabilir.</p><a class=btn href="#/katil">Başka kod gir</a></div>`; return; }
    setTimer(false);
    if (prev && L.phase === "run" && prev.phase !== "run") SFX.gong();
    if (L.first && Object.keys(L.first).some(k => L.first[k] === pid && prev?.first?.[k] !== pid)) SFX.first();
    if (prev && (prev.phase !== L.phase || prev.st !== L.st || prev.qi !== L.qi)) sel = {};
    if (P && L.phase === "run" && L.run) loadQs();
    draw();
  }, e => { $("#pm").innerHTML = `<p class=err>${E(msg(e))}</p>`; });
  const stopV = fb.watchPriv(code, pid, d => { if (!alive()) { stopV(); return; } priv = d || {}; draw(); });
  const pending = new Set();
  async function loadQs() {
    qs ||= {};
    const keys = win().filter(k => !qs[k] && !pending.has(k));
    if (!keys.length) return;
    keys.forEach(k => pending.add(k));
    try {
      const items = await fb.liveQuestions(code, keys);
      items.forEach((q, i) => { if (q) qs[keys[i]] = q; });
    } catch (e) {
      if (alive() && L?.run) toast(msg(e), "err");
    } finally { keys.forEach(k => pending.delete(k)); }
    if (alive() && L) draw();
  }
  // Düzenli canlılık: grup 15 sn, bireysel 30 sn. Bitmiş yarışmada yazma yok.
  fb.prepToken();
  const sendBeat = async () => {
    if (beating || !alive() || !P || !L || L.phase === "end") return;
    beating = true; lastBeat = now();
    try { await fb.beat(code, pid); } catch {} finally { beating = false; }
    if (alive()) fb.prepToken();
  };
  const hb = setInterval(() => {
    if (canHeartbeat(L?.kind, L?.phase, now() - lastBeat, document.visibilityState === "visible", P)) sendBeat();
  }, 5000);
  // Normal ayrılma sinyali gecikmeden gönderilir; görünür olunca yeni sinyal.
  const gone = () => { if (P && L && L.phase !== "end") { fb.awayBeacon(code, pid); fb.away(code, pid).catch(() => { }); } };
  const vis = () => { if (!alive() || !P) return; if (document.visibilityState === "visible") sendBeat(); else gone(); };
  document.addEventListener("visibilitychange", vis); addEventListener("pagehide", gone);
  let wasOpen = false;
  const tk = setInterval(() => {
    if (!alive()) { clearInterval(tk); return; } const el = $("#ptime"); if (!el || !L) return;
    el.textContent = L.phase === "run" ? (L.run ? "⏱ " + fmtT(timerEnd - now()) : "⏸ duraklatıldı") : "";
    const o = L.phase === "run" && canAns(); if (o !== wasOpen) { wasOpen = o; draw(); }   // süre bitince düğmeleri kapat
  }, 250);

  onDetach(root, () => {
    clearInterval(hb); clearInterval(tk); stopL(); stopV();
    document.removeEventListener("visibilitychange", vis); removeEventListener("pagehide", gone);
    gone();
  });
  const myName = () => L.kind === "grup" ? (P?.name || `Grup ${(P?.slot ?? 0) + 1}`) : P?.name;
  const mine = () => L.kind === "grup" ? L.roster?.[P?.slot] === pid : !!P?.name;
  const win = () => L.flow === "soru" ? [kOf(L.st, L.qi)] : Array.from({ length: L.stages[L.st].n }, (_, i) => kOf(L.st, i));

  function joinForm() {
    if (L.kind === "grup") {
      const taken = Object.entries(L.roster || {}).filter(([, p]) => p !== pid).map(([s]) => +s);
      return `<div class="card phone"><h2>Grubunu seç</h2><div class=gpick>${Array.from({ length: L.groups }, (_, g) => `<button class="gbtn ${P?.slot === g ? "on" : ""}" data-g=${g} ${taken.includes(g) ? "disabled" : ""} style="--c:${GCOL[g % 8]}">Grup ${g + 1}${taken.includes(g) ? "<small>alındı</small>" : ""}</button>`).join("")}</div>
        <label>Grubunuzun adı (isteğe bağlı)<input id=jn maxlength=24 value="${E(P?.name || "")}" placeholder="Örn. Asal Avcıları"></label><button class="btn primary wide" id=jgo>Katıl</button>
        ${P && P.slot != null && !mine() ? `<p class=mu>Bekleniyor… Bu grup başka bir cihazda açıksa başka bir grup seç.</p>` : ""}</div>`;
    }
    return `<div class="card phone"><h2>Takma adını yaz</h2><label>Gerçek adını kullanma<input id=jn maxlength=24 value="${E(P?.name || "")}" autocomplete=off></label><button class="btn primary wide" id=jgo>Katıl</button></div>`;
  }
  function bindJoin() {
    let g = P?.slot ?? null;
    root.querySelectorAll(".gbtn").forEach(b => b.onclick = () => { g = +b.dataset.g; root.querySelectorAll(".gbtn").forEach(x => x.classList.toggle("on", x === b)); });
    const go = $("#jgo"); if (!go) return;
    go.onclick = async () => {
      const name = clean($("#jn").value);
      if (L.kind === "grup" && g == null) return toast("Önce grubunu seç.", "err");
      if (L.kind !== "grup" && !name) return toast("Takma adını yaz.", "err");
      go.disabled = true;
      try {
        if (P) { await fb.updatePlayer(code, pid, { name, slot: L.kind === "grup" ? g : null }); P = { ...P, name, slot: L.kind === "grup" ? g : null }; }
        else { const d = { name, slot: L.kind === "grup" ? g : null, joined: Date.now() }; await fb.joinLive(code, pid, d); P = { ...d, a: {}, h: {}, spin: {} }; syncClock(); }
        if (L.run) loadQs();
        draw();
      } catch (e) { toast(msg(e), "err"); go.disabled = false; }
    };
  }
  function wheelBox() {
    if (!L.wheel || !["ready", "run"].includes(L.phase)) return "";
    if (L.phase === "run" && priv.w?.[L.st] == null && !canAns()) return "";
    const s = L.st, pts = L.stages[s].pts, w = priv.w?.[s];
    if (w != null) return `<div class=pwheel style="--c:${W_COL[w]}">🎡 <b>${W_NAMES(pts)[w]}</b><br><small>${W_INFO(pts)[w]}</small></div>`;
    if (L.flow === "soru" && L.qi > 0) return "";
    if (Object.keys(P?.a || {}).some(k => k.startsWith(s + "_"))) return "";
    if (L.wheelBy === "tahta") return `<div class=pwheel>🎡 Şans çarkı tahtadan çevrilecek. Sıran gelince öğretmenine söyle!</div>`;
    if (P?.spin?.[s]) return `<div class=pwheel>🎡 Çark tahtada dönüyor… tahtaya bak!</div>`;
    return `<button class="btn wide" id=spin>🎡 Şans çarkını çevir (bu aşamada 1 kez, ilk cevaptan önce)</button>`;
  }
  function qCard(k) {
    const locked = P?.a?.[k], elim = priv.h?.[k] || [], s = +k.split("_")[0], pts = L.stages[s].pts, w = priv.w?.[s];
    const hintTxt = w === 1 && !Object.keys(priv.h || {}).some(x => x.startsWith(s + "_") && x !== k) ? "ücretsiz" : "−" + hintCost(pts, w);
    const q = qs?.[k];
    return `<div class="pq ${locked ? "locked" : ""}" data-k=${k}><div class=pqh><b>${+k.split("_")[1] + 1}. soru</b>${locked ? `<span class=lk>🔒 ${E(locked)}</span>` : ""}</div>
      ${q ? `<img src="${E(q.img)}" alt="soru">` : `<p class=mu>Soru yükleniyor…</p>`}
      ${TXT(tipOf(L, k)) ? `<input class=txa data-tx="${k}" maxlength=120 placeholder="Cevabını yaz" value="${E(locked || sel[k] || "")}" ${locked || !canAns() ? "disabled" : ""}>` : `<div class=popts>${OPTS(tipOf(L, k), L.choices).map(c => `<button data-c=${c} class="${(locked || sel[k]) === c ? "on" : ""}" ${locked || elim.includes(c) || !canAns() ? "disabled" : ""}>${c}</button>`).join("")}</div>`}
      ${locked ? "" : `<div class=pqa>${L.hint && tipOf(L, k) === "coktan" ? (P?.h?.[k] ? (elim.length ? `<span class=mu>💡 ${E(elim.join(", "))} elendi</span>` : `<span class=mu>💡 İpucu bekleniyor…</span>`) : `<button class="btn sm" data-hint ${canAns() ? "" : "disabled"}>💡 Yarı yarıya (${hintTxt})</button>`) : "<span></span>"}
        <button class="btn primary" data-lock ${sel[k] && canAns() ? "" : "disabled"}>🔒 Kilitle</button></div>`}</div>`;
  }
  function draw() {
    if (!alive() || !L) return;
    const ae = document.activeElement; if (ae && ae.id === "jn" && root.contains(ae)) return; // yazarken ekranı yenileme
    $("#pt").textContent = (P && mine() ? myName() + " · " : "") + L.title;
    const m = $("#pm");
    if (!P || !mine()) { m.innerHTML = joinForm(); bindJoin(); return; }
    if (L.phase === "ready") {
      m.innerHTML = `<div class="card phone center"><h2>✅ Hazırsın, ${E(myName())}</h2><p class=mu>${E(L.stages[L.st].name)}${L.flow === "soru" ? ` · ${L.qi + 1}. soru` : ""} başlamak üzere. Öğretmen süreyi başlatınca sorular gelecek.</p>${wheelBox()}
        ${L.kind === "grup" ? `<details><summary>Grup adını değiştir</summary><label>Grup adı<input id=jn maxlength=24 value="${E(P.name || "")}"></label><button class="btn sm" id=rn>Kaydet</button></details>` : ""}${myScore()}</div>`;
    } else if (L.phase === "run") {
      m.innerHTML = `${!L.run ? `<p class="hint center">⏸ Süre durduruldu. Öğretmen devam ettirince cevap verebilirsin.</p>` : !canAns() ? `<p class="hint center">⌛ Süre doldu.</p>` : ""}${wheelBox()}${win().map(qCard).join("")}`;
    } else if (L.phase === "reveal") {
      const r = L.res?.[pid];
      m.innerHTML = `<div class="card phone center"><h2>Sonuç</h2>${r ? `${Object.entries(r.last || {}).map(([k, o]) => o ? `<div class="pres ${o.ok ? "ok" : "no"}">${+k.split("_")[1] + 1}. soru: ${o.ok ? "✔ Doğru" : "✘ Yanlış"} <b>${o.pts > 0 ? "+" : ""}${o.pts}</b>${o.spd ? ` ⚡+${o.spd}` : ""}<br><small>Doğru cevap: ${E(o.c)}</small></div>` : "").join("")}
        ${r.wv ? `<div class=pres>🎡 Çark: <b>${r.wv > 0 ? "+" : ""}${r.wv}</b></div>` : ""}<p class=big>Toplam <b>${r.tot}</b> puan · <b>${r.rank}.</b> sıradasın</p>` : `<p class=mu>Sonuçlar hesaplanıyor…</p>`}<p class=mu>Tahtadaki çözüme bak.</p></div>`;
    } else {
      const r = L.res?.[pid];
      m.innerHTML = `<div class="card phone center"><h2>🏁 Yarışma bitti</h2>${r ? `<p class=big>${["🥇", "🥈", "🥉"][r.rank - 1] || "🎉"} <b>${r.rank}.</b> oldun</p><p>Toplam <b>${r.tot}</b> puan</p>` : ""}<p class=mu>Katıldığın için teşekkürler!</p></div>`;
    }
    bindPlay();
  }
  function myScore() { const r = L.res?.[pid]; return r && r.tot != null ? `<p class=mu>Şu anki puanın: <b>${r.tot}</b> · ${r.rank}. sıra</p>` : ""; }
  function bindPlay() {
    const sp = $("#spin"); if (sp) sp.onclick = async () => { sp.disabled = true; try { await fb.updatePlayer(code, pid, { ["spin." + L.st]: true }); P.spin = { ...P.spin, [L.st]: true }; draw(); } catch (e) { toast(msg(e), "err"); sp.disabled = false; } };
    const rn = $("#rn"); if (rn) rn.onclick = async () => { const name = clean($("#jn").value); try { await fb.updatePlayer(code, pid, { name }); P.name = name; $("#jn").blur(); toast("Grup adı kaydedildi."); draw(); } catch (e) { toast(msg(e), "err"); } };
    root.querySelectorAll(".txa").forEach(inp => { inp.oninput = () => { const k = inp.dataset.tx; sel[k] = inp.value.trim(); const lk = inp.closest(".pq")?.querySelector("[data-lock]"); if (lk) lk.disabled = !sel[k] || !canAns(); }; });
    root.querySelectorAll(".pq").forEach(el => {
      const k = el.dataset.k;
      el.querySelectorAll("[data-c]").forEach(b => b.onclick = () => { sel[k] = b.dataset.c; SFX.opt(); draw(); });
      const lk = el.querySelector("[data-lock]"); if (lk) lk.onclick = async () => {
        if (!sel[k]) return;
        const ok = await confirmGameDialog({
          title: "Cevabı kilitle",
          text: `${+k.split("_")[1] + 1}. soru için cevabın "${sel[k]}" olarak kilitlenecek. Sonra değiştiremezsin.`,
          confirmLabel: "Kilitle",
          root
        });
        if (!ok) return;
        lk.disabled = true; try { await fb.updatePlayer(code, pid, { ["a." + k]: sel[k] }); P.a = { ...P.a, [k]: sel[k] }; SFX.lock(); draw(); } catch (e) { toast(msg(e), "err"); lk.disabled = false; }
      };
      const hn = el.querySelector("[data-hint]"); if (hn) hn.onclick = async () => {
        const ok = await confirmGameDialog({
          title: "Yarı yarıya jokeri",
          text: "İki yanlış şık elenir; joker bedeli puanından düşülür.",
          confirmLabel: "Kullan",
          root
        });
        if (!ok) return;
        hn.disabled = true; try { await fb.updatePlayer(code, pid, { ["h." + k]: 1 }); P.h = { ...P.h, [k]: 1 }; draw(); } catch (e) { toast(msg(e), "err"); }
      };
    });
  }
}
