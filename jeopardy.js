// MatAtölye · Jeopardy: liste, görsel kurulum ve canlı sınıf tahtası.
import { KONU, SINIFLAR, etiket } from "./konular.js";
import { tahtaSonucu, createGameAudio } from "./game-common.js";
import { onDetach } from "./perf.js";
import { addMistake } from "./sinif.js";
import { altBaslikSorulariYukle, zorlukEtiketi, soruFiltrele } from "./soru-depo.js";
import {
  gecerliKaynak,
  merkeziSoruyuUyarla,
  depoRefsTopla,
  depoReferanslariniCoz,
  soruCozumleriHazirla,
  soruGorselGetir,
  kaynakSeciciHTML,
  kaynakSeciciBagla,
  zorlukFiltreHTML,
  zorlukFiltreBagla
} from "./soru-kaynak.js";

export const DEGERLER = [100, 200, 300, 400, 500];
export const CEZA = [0, 10, 20, 25, 50];
export const KATLAR = [{ k: 1, w: 45 }, { k: 2, w: 30 }, { k: 3, w: 15 }, { k: 5, w: 10 }];
export const BAHIS = [10, 25, 50, 100];
export const SORU_SURE = [
  { v: 0, label: "Süre yok" },
  { v: 20, label: "20 saniye" },
  { v: 30, label: "30 saniye" },
  { v: 45, label: "45 saniye" },
  { v: 60, label: "60 saniye" },
  { v: 90, label: "90 saniye" }
];

const WHEEL_COLORS = ["#1e4278", "#2b6cb0", "#d99b08", "#b91c1c"];
const WHEEL_TEXT = ["#f8f4ec", "#ffffff", "#0e1a33", "#ffffff"];

const bos = () => ({ kod: "", cells: DEGERLER.map(pts => ({ pts, qid: "", gizli: false })) });
const yeniOyun = () => ({ tip: "jeopardy", title: "", cols: [bos(), bos(), bos(), bos(), bos()], ceza: 0, soruSure: 0 });
const fmt = n => Number(n || 0).toLocaleString("tr-TR");
const yuvarla = n => Math.round(n);

const CEZA_METIN = v => v ? `%${v} ceza` : "Ceza yok";

function altSecenekleri(secili) {
  return `<option value="">— konu seç —</option>` + SINIFLAR.map(g => `<optgroup label="${g}. sınıf">${KONU[g].map((t, i) =>
    t.altlar.map(a => `<option value="${a.id}" ${secili === a.id ? "selected" : ""}>${i + 1}. ${t.ad} › ${a.ad}</option>`).join("")).join("")}</optgroup>`).join("");
}

function miniBoardHTML(cols = []) {
  const count = Math.max(2, Math.min(6, cols.length || 5));
  const heads = Array.from({ length: count }, () => `<span class="jp-mini-head"></span>`).join("");
  const rows = DEGERLER.map((_, r) => Array.from({ length: count }, (__, ci) => {
    const cell = cols[ci]?.cells?.[r];
    const cls = cell?.gizli ? "hidden" : cell?.qid ? "filled" : "";
    return `<span class="jp-mini-cell ${cls}"></span>`;
  }).join("")).join("");
  return `<div class="jp-mini-board" style="--cols:${count}" aria-hidden="true">
    <div class="jp-mini-cols">${heads}</div>
    <div class="jp-mini-cols">${rows}</div>
  </div>`;
}


// Yeniden kullanılabilir, erişilebilir in-page modal (prompt/confirm yerine)
function openModal({ daily = false, compact = false, html, onClose, closeOnBackdrop = true, root }) {
  const backdrop = document.createElement("div");
  backdrop.className = "jp-modal-backdrop";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.innerHTML = `<div class="jp-modal ${daily ? "is-daily" : ""} ${compact ? "is-compact" : ""}">${html}</div>`;
  document.body.append(backdrop);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKey);
    backdrop.remove();
    if (onClose) onClose();
  };
  const onKey = e => { if (e.key === "Escape" && closeOnBackdrop) close(); };
  document.addEventListener("keydown", onKey);
  if (closeOnBackdrop) backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
  if (root) onDetach(root, () => { if (!closed) { closed = true; document.removeEventListener("keydown", onKey); backdrop.remove(); } });
  return { backdrop, box: backdrop.querySelector(".jp-modal"), close };
}

function confirmDialog({ title, text, confirmLabel = "Onayla", danger = false, root }) {
  return new Promise(resolve => {
    let decided = false;
    const finish = val => { if (decided) return; decided = true; modal.close(); resolve(val); };
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const modal = openModal({
      compact: true,
      root,
      onClose: () => { if (!decided) { decided = true; resolve(false); } },
      html: `<div class="jp-modal-head">
          <h2 class="jp-modal-title">${esc(title)}</h2>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <p style="margin:0;color:#dce6f5;line-height:1.5">${esc(text)}</p>
        <div class="jp-modal-footer">
          <button type="button" class="jp-btn subtle" data-cancel>Vazgeç</button>
          <button type="button" class="jp-btn ${danger ? "err" : "gold"}" data-ok>${esc(confirmLabel)}</button>
        </div>`
    });
    modal.box.querySelector("[data-x]").onclick = () => finish(false);
    modal.box.querySelector("[data-cancel]").onclick = () => finish(false);
    const okBtn = modal.box.querySelector("[data-ok]");
    okBtn.onclick = () => finish(true);
    okBtn.focus();
  });
}

// KATLAR ağırlıklarına göre orantılı SVG çark üretir
function wheelGeometry() {
  const total = KATLAR.reduce((t, x) => t + x.w, 0);
  let acc = 0;
  return KATLAR.map((x, idx) => {
    const start = (acc / total) * 360;
    const sweep = (x.w / total) * 360;
    acc += x.w;
    return { ...x, idx, start, sweep, mid: start + sweep / 2, end: start + sweep };
  });
}

function polar(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function wheelSVG() {
  const cx = 120, cy = 120, r = 104;
  const segs = wheelGeometry();
  const paths = segs.map(s => {
    const [x1, y1] = polar(cx, cy, r, s.start);
    const [x2, y2] = polar(cx, cy, r, s.end);
    const large = s.sweep > 180 ? 1 : 0;
    const [tx, ty] = polar(cx, cy, 66, s.mid);
    return `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z"
        fill="${WHEEL_COLORS[s.idx % WHEEL_COLORS.length]}" stroke="#ffe69c" stroke-width="2"/>
      <text x="${tx.toFixed(2)}" y="${ty.toFixed(2)}" fill="${WHEEL_TEXT[s.idx % WHEEL_TEXT.length]}"
        font-family="Fraunces Variable, Georgia, serif" font-size="22" font-weight="700"
        text-anchor="middle" dominant-baseline="central"
        transform="rotate(${s.mid.toFixed(1)} ${tx.toFixed(2)} ${ty.toFixed(2)})">${s.k}x</text>`;
  }).join("");
  return `<div class="jp-wheel-wrap" aria-hidden="true">
    <div class="jp-wheel-pointer"></div>
    <svg class="jp-wheel-svg" viewBox="0 0 240 240">
      <circle cx="${cx}" cy="${cy}" r="113" fill="#091529" stroke="#f2b705" stroke-width="5"/>
      <g class="jp-wheel-rot" data-wheel-rot>${paths}</g>
      <circle cx="${cx}" cy="${cy}" r="18" fill="#f2b705" stroke="#091529" stroke-width="4"/>
      <circle cx="${cx}" cy="${cy}" r="5" fill="#091529"/>
    </svg>
  </div>`;
}

function pickWeighted() {
  const segs = wheelGeometry();
  const total = KATLAR.reduce((t, x) => t + x.w, 0);
  let r = Math.random() * total;
  for (const s of segs) { if ((r -= s.w) < 0) return s; }
  return segs[0];
}

/* ====================== LİSTE EKRANI ====================== */
export async function jeopardyView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Jeopardy</h1>
        <p class="jp-page-sub">Kategorili ve puan değerli yarışmalar kur, akıllı tahtada gruplarla oyna.</p>
      </div>
      <a class="btn primary" href="#/jeopardy/yeni">＋ Yeni Jeopardy</a>
    </div>
    <div id="jl" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "jeopardy");
  } catch (e) {
    $("#jl").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#jl").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/jeopardy.svg" alt="">
        <h2>Henüz Jeopardy oyunu yok</h2>
        <p>Soru bankandaki soruları sütunlara ve puan değerlerine yerleştirip ilk tahta yarışmanı oluştur.</p>
        <a class="btn primary" href="#/jeopardy/yeni">İlk Jeopardy’ni kur</a>
      </div>`;
      return;
    }

    $("#jl").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const cols = c.cols || [];
      const totalCells = cols.reduce((sum, col) => sum + (col.cells?.length || 0), 0);
      const hiddenCount = cols.reduce((sum, col) => sum + (col.cells?.filter(h => h.gizli).length || 0), 0);
      const meta = [
        `${cols.length} sütun`,
        `${totalCells} soru`,
        CEZA_METIN(c.ceza || 0),
        c.soruSure > 0 ? `${c.soruSure} sn/soru` : null,
        hiddenCount ? `${hiddenCount} gizli kare` : null
      ].filter(Boolean).join(" · ");
      return `<article class="jp-game-card">
        ${miniBoardHTML(cols)}
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız Jeopardy")}</h2>
          <div class="jp-meta">${E(meta)}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/jeopardy/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/jeopardy/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn danger" data-del="${E(c.id)}" aria-label="${E(c.title || "Adsız Jeopardy")} oyununu sil">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-del]").forEach(btn => {
      btn.onclick = async () => {
        const game = list.find(x => x.id === btn.dataset.del);
        if (!game) return;
        const ok = await confirmDialog({
          title: "Oyunu sil",
          text: `"${game.title || "Adsız Jeopardy"}" kalıcı olarak silinecek. Soru bankandaki sorular korunur.`,
          confirmLabel: "Sil",
          danger: true,
          root: view
        });
        if (!ok) return;
        run(btn, async () => {
          await fb.deleteComp(uid, game.id);
          list = list.filter(x => x.id !== game.id);
          toast("Jeopardy silindi.");
          renderList();
        });
      };
    });
  }

  renderList();
}

/* ====================== KURULUM EKRANI ====================== */
export async function jeopardyBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;
  let bank, C;
  try {
    bank = await fb.listQuestions(uid);
    C = id === "yeni" ? yeniOyun() : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "jeopardy") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Jeopardy bulunamadı.</p><a class="btn" href="#/jeopardy">Jeopardy listesine dön</a></div></div>`;
    return;
  }
  let cid = id === "yeni" ? null : id;
  C.kaynak = gecerliKaynak(C.kaynak || "kisisel", true);
  C.zorluklar = Array.isArray(C.zorluklar) ? [...C.zorluklar] : [];
  const depoMap = await depoReferanslariniCoz(C.depoRefs);
  const cevapli = q => !!(q.answer || q.tur === "acik" || q.kaynak === "matatolye");
  const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
  const depoByKod = new Map();

  async function ensureDepoForCols() {
    if (C.kaynak === "kisisel") return;
    const kodlar = [...new Set(C.cols.map(c => c.kod).filter(Boolean))].filter(k => !depoByKod.has(k));
    if (!kodlar.length) return;
    await Promise.all(kodlar.map(async kod => {
      try {
        const res = await altBaslikSorulariYukle(kod);
        const list = (res?.sorular || []).map(merkeziSoruyuUyarla).filter(Boolean);
        for (const q of list) byId[q.id] = q;
        depoByKod.set(kod, list);
      } catch {
        depoByKod.set(kod, []);
      }
    }));
  }

  function soruSecenekleri(kod, secili) {
    const kisiselEsles = bank.filter(q => cevapli(q) && q.kod === kod);
    const kisiselListe = kisiselEsles.length ? kisiselEsles : bank.filter(cevapli);
    const merkeziHam = kod ? (depoByKod.get(kod) || []) : [];
    const merkeziListe = soruFiltrele(merkeziHam, { zorluklar: C.zorluklar });

    let liste = [];
    if (C.kaynak === "kisisel") liste = kisiselListe;
    else if (C.kaynak === "matatolye") liste = merkeziListe;
    else {
      const gorulen = new Set();
      for (const q of [...kisiselEsles, ...merkeziListe]) {
        if (!gorulen.has(q.id)) { gorulen.add(q.id); liste.push(q); }
      }
      if (!liste.length) liste = kisiselListe;
    }

    if (secili && byId[secili] && !liste.some(q => q.id === secili)) {
      liste = [byId[secili], ...liste];
    }

    let not = "";
    if (C.kaynak === "kisisel" && !kisiselEsles.length && kod) {
      not = `<option disabled>Bu konuda cevaplı soru yok; tüm banka gösteriliyor</option>`;
    } else if (C.kaynak === "matatolye" && kod && !merkeziListe.length) {
      not = `<option disabled>Bu alt başlıkta seçili zorlukta merkezi soru yok</option>`;
    } else if (C.kaynak === "matatolye" && !kod) {
      not = `<option disabled>Önce sütun konusunu seçin</option>`;
    }

    return `<option value="">— soru seç —</option>${not}${liste.map(q => {
      const lbl = q.kaynak === "matatolye"
        ? `${zorlukEtiketi(q.zorluk) || "Orta"} · MatAtölye · ${q.altBaslik || q.id}`
        : `${q.answer || "?"} · ${q.kod ? etiket(q.kod, true) : q.topic || "Konusuz"}${q.source ? " · " + q.source : ""}`;
      return `<option value="${E(q.id)}" ${q.id === secili ? "selected" : ""}>${E(lbl)}</option>`;
    }).join("")}`;
  }

  function stats() {
    const total = C.cols.length * DEGERLER.length;
    const filled = C.cols.reduce((sum, c) => sum + c.cells.filter(h => !!h.qid).length, 0);
    const hidden = C.cols.reduce((sum, c) => sum + c.cells.filter(h => h.gizli).length, 0);
    return { total, filled, hidden, ready: filled === total && C.cols.every(c => !!c.kod) };
  }

  function draw() {
    const st = stats();
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/jeopardy">← Jeopardy oyunları</a>
          <h1>${cid ? "Jeopardy düzenle" : "Yeni Jeopardy"}</h1>
        </div>
        <div class="jp-builder-actions">
          <span class="jp-readiness ${st.ready ? "ready" : ""}" id="jpReady">${st.filled} / ${st.total} kare hazır${st.hidden ? ` · ${st.hidden} gizli` : ""}</span>
          ${cid ? `<a class="btn" href="#/jeopardy/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="save">Kaydet</button>
        </div>
      </div>

      <div class="jp-settings-card" style="margin-top:4px">
        <label class="jp-field">Oyun başlığı
          <input id="jt" value="${E(C.title)}" maxlength="80" placeholder="Örn. 9-A Mutlak Değer Jeopardy">
        </label>
        <label class="jp-field">Yanlış cevap cezası
          <select id="jc">${CEZA.map(v => `<option value="${v}" ${+C.ceza === v ? "selected" : ""}>${v ? `Kare puanının %${v}’i` : "Ceza yok"}</option>`).join("")}</select>
        </label>
        <div class="jp-settings-meta">
          <span class="mu sm" style="font-variant-numeric:tabular-nums">${C.cols.length} / 6 sütun</span>
          <button type="button" class="btn" id="kolekle" ${C.cols.length >= 6 ? "disabled" : ""}>＋ Sütun ekle</button>
        </div>
      </div>

      <div class="gm-builder-toggles">
        <label class="jp-field" style="flex-direction:row;align-items:center;gap:8px;min-width:auto">
          <span>Soru süresi</span>
          <select id="jsure" style="width:auto;min-width:136px;margin:0">${SORU_SURE.map(o => `<option value="${o.v}" ${(+C.soruSure || 0) === o.v ? "selected" : ""}>${o.label}</option>`).join("")}</select>
        </label>
        <div id="jpSrcWrap" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${kaynakSeciciHTML(C.kaynak, { ikisiDahil: true })}
          ${C.kaynak !== "kisisel" ? zorlukFiltreHTML(C.zorluklar) : ""}
        </div>
      </div>

      <div class="jp-editor-scroll">
        <div class="jp-editor-grid" style="--cols:${C.cols.length}">
          ${C.cols.map((c, i) => `<section class="jp-col-card" aria-label="Sütun ${i + 1}">
            <div class="jp-col-head">
              <div class="jp-col-head-top">
                <span class="jp-col-index">Sütun ${i + 1}</span>
                <button type="button" class="jp-col-remove" data-kolsil="${i}" ${C.cols.length < 2 ? "disabled" : ""}>Sil</button>
              </div>
              <select data-kol="${i}" class="jkonu" aria-label="Sütun ${i + 1} konusu">${altSecenekleri(c.kod)}</select>
            </div>
            <div class="jp-col-cells">
              ${DEGERLER.map((pts, r) => {
                const h = c.cells[r];
                return `<div class="jp-cell-slot ${h.gizli ? "is-hidden" : ""}" data-slot="${i}:${r}">
                  <div class="jp-cell-slot-top">
                    <span class="jp-cell-pts">${pts}</span>
                    <span class="jp-cell-state ${h.qid ? "ok" : ""}" data-state="${i}:${r}">${h.qid ? "Hazır" : "Boş"}</span>
                  </div>
                  <select data-q="${i}:${r}" class="jq" aria-label="Sütun ${i + 1}, ${pts} puan sorusu">${soruSecenekleri(c.kod, h.qid)}</select>
                  <div class="jp-cell-tools">
                    <label class="jp-hidden-toggle ${h.gizli ? "on" : ""}" data-gwrap="${i}:${r}">
                      <input type="checkbox" data-g="${i}:${r}" ${h.gizli ? "checked" : ""}>
                      <span>${h.gizli ? "◆ Gizli kare" : "Gizli kare"}</span>
                    </label>
                    <button type="button" class="jp-preview-btn" data-prev="${i}:${r}" ${h.qid ? "" : "disabled"}>Önizle</button>
                  </div>
                </div>`;
              }).join("")}
            </div>
          </section>`).join("")}
        </div>
      </div>
      <p class="jp-builder-foot">Her sütun bir alt başlık, her satır bir puan değeridir. Gizli kareler tahtada bahis ve çarpan çarkı açar; kaydetmeden önce her kareye soru seçili olmalıdır.</p>
    </div>`;
    bind();
  }

  function updateReadiness() {
    const st = stats();
    const el = $("#jpReady");
    if (!el) return;
    el.classList.toggle("ready", st.ready);
    el.textContent = `${st.filled} / ${st.total} kare hazır${st.hidden ? ` · ${st.hidden} gizli` : ""}`;
  }

  function oku() {
    C.title = $("#jt").value.trim().slice(0, 80);
    C.ceza = +$("#jc").value;
    const js = $("#jsure");
    if (js) C.soruSure = +js.value || 0;
    C.cols.forEach((c, i) => {
      c.kod = view.querySelector(`[data-kol="${i}"]`).value;
      c.cells.forEach((h, r) => {
        h.qid = view.querySelector(`[data-q="${i}:${r}"]`).value;
        h.gizli = view.querySelector(`[data-g="${i}:${r}"]`).checked;
      });
    });
  }

  async function previewQuestion(ci, r) {
    const qid = C.cols[ci]?.cells[r]?.qid;
    if (!qid) return;
    const q = byId[qid];
    const modal = openModal({
      root: view,
      html: `<div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">${E(etiket(C.cols[ci].kod, true) || `Sütun ${ci + 1}`)}</p>
            <h2 class="jp-modal-title">${DEGERLER[r]} puan önizleme</h2>
          </div>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <div class="jp-question-frame" id="jpPrevFrame"><span style="color:#49566c">Görsel yükleniyor…</span></div>
        <p id="jpPrevAns" style="margin:0;color:#ffe69c;font-weight:700">${q?.answer ? `Cevap: ${E(q.answer)}` : ""}</p>
        <div class="jp-modal-footer"><button type="button" class="jp-btn gold" data-x2>Kapat</button></div>`
    });
    modal.box.querySelector("[data-x]").onclick = modal.close;
    modal.box.querySelector("[data-x2]").onclick = modal.close;
    const [src] = await Promise.all([
      soruGorselGetir(fb, uid, q || qid, C.depoRefs).catch(() => null),
      q?.kaynak === "matatolye" && !q.answer ? soruCozumleriHazirla([q]).catch(() => {}) : Promise.resolve()
    ]);
    const frame = modal.box.querySelector("#jpPrevFrame");
    if (frame) {
      frame.innerHTML = src
        ? `<img src="${E(src)}" alt="Soru görseli">`
        : `<span style="color:#7f1d1d">Soru görseli yüklenemedi.</span>`;
    }
    const ansEl = modal.box.querySelector("#jpPrevAns");
    if (ansEl && q?.answer) ansEl.textContent = `Cevap: ${q.answer}`;
  }

  function bind() {
    $("#jt").oninput = () => { C.title = $("#jt").value.trim().slice(0, 80); };
    $("#jc").onchange = () => { C.ceza = +$("#jc").value; };
    const js = $("#jsure");
    if (js) js.onchange = () => { C.soruSure = +js.value || 0; };
    const srcWrap = $("#jpSrcWrap");
    if (srcWrap) {
      kaynakSeciciBagla(srcWrap, async next => {
        oku();
        C.kaynak = gecerliKaynak(next, true);
        await ensureDepoForCols();
        draw();
      });
      if (C.kaynak !== "kisisel") {
        zorlukFiltreBagla(srcWrap, C.zorluklar, next => {
          oku();
          C.zorluklar = next;
          draw();
        });
      }
    }
    view.querySelectorAll("[data-kol]").forEach(el => el.onchange = async () => { oku(); await ensureDepoForCols(); draw(); });
    view.querySelectorAll("[data-kolsil]").forEach(el => el.onclick = () => {
      oku();
      if (C.cols.length > 1) C.cols.splice(+el.dataset.kolsil, 1);
      draw();
    });
    const k = $("#kolekle");
    if (k) k.onclick = () => { oku(); if (C.cols.length < 6) { C.cols.push(bos()); draw(); } };

    view.querySelectorAll("[data-q]").forEach(sel => sel.onchange = () => {
      const [ci, r] = sel.dataset.q.split(":").map(Number);
      C.cols[ci].cells[r].qid = sel.value;
      const state = view.querySelector(`[data-state="${ci}:${r}"]`);
      if (state) { state.textContent = sel.value ? "Hazır" : "Boş"; state.classList.toggle("ok", !!sel.value); }
      const pbtn = view.querySelector(`[data-prev="${ci}:${r}"]`);
      if (pbtn) pbtn.disabled = !sel.value;
      updateReadiness();
    });

    view.querySelectorAll("[data-g]").forEach(chk => chk.onchange = () => {
      const [ci, r] = chk.dataset.g.split(":").map(Number);
      C.cols[ci].cells[r].gizli = chk.checked;
      const wrap = view.querySelector(`[data-gwrap="${ci}:${r}"]`);
      if (wrap) {
        wrap.classList.toggle("on", chk.checked);
        const span = wrap.querySelector("span");
        if (span) span.textContent = chk.checked ? "◆ Gizli kare" : "Gizli kare";
      }
      const slot = view.querySelector(`[data-slot="${ci}:${r}"]`);
      if (slot) slot.classList.toggle("is-hidden", chk.checked);
      updateReadiness();
    });

    view.querySelectorAll("[data-prev]").forEach(btn => btn.onclick = () => {
      const [ci, r] = btn.dataset.prev.split(":").map(Number);
      previewQuestion(ci, r);
    });

    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.cols.some(c => !c.kod)) return toast("Her sütun için bir konu seç.", "err");
      if (C.cols.some(c => c.cells.some(h => !h.qid))) return toast("Boş kare var; her karede bir soru olmalı.", "err");
      const secilenler = C.cols.flatMap(c => c.cells.map(h => byId[h.qid]).filter(Boolean));
      const depoRefs = depoRefsTopla(secilenler);
      const payload = {
        tip: "jeopardy",
        title: C.title,
        cols: C.cols,
        ceza: C.ceza,
        soruSure: +C.soruSure || 0,
        kaynak: C.kaynak,
        zorluklar: C.zorluklar
      };
      if (Object.keys(depoRefs).length) payload.depoRefs = depoRefs;
      C.depoRefs = payload.depoRefs;
      cid = await fb.saveComp(uid, cid, payload);
      if (location.hash !== "#/jeopardy/" + cid) history.replaceState(null, "", "#/jeopardy/" + cid);
      toast("Jeopardy kaydedildi.");
      draw();
    });
  }

  await ensureDepoForCols();
  draw();
}

/* ====================== CANLI TAHTA (Öğretmen, tek cihaz) ====================== */
export async function jeopardyTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  document.body.classList.add("jp-live");
  let randomTimer = null;
  let openAnimTimer = null;
  let detached = false;
  onDetach(view, () => {
    detached = true;
    clearTimeout(randomTimer);
    clearTimeout(openAnimTimer);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Oyun hazırlanıyor…</p></div>`;
  let C;
  try {
    C = await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/jeopardy">Oyunlara dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "jeopardy") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Jeopardy bulunamadı.</p><a class="jp-btn gold" href="#/jeopardy">Oyunlara dön</a></div></div>`;
    return;
  }

  const KEY = "jep_" + id;
  const audio = createGameAudio();
  const soruSure = Math.max(0, Number(C.soruSure) || 0);
  const yeni = () => ({ teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }], used: {}, turn: 0 });
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || yeni(); } catch { S = yeni(); }
  if (!Array.isArray(S.teams) || S.teams.length < 2) S.teams = yeni().teams;
  if (!S.used || typeof S.used !== "object") S.used = {};
  if (typeof S.turn !== "number" || S.turn >= S.teams.length) S.turn = 0;

  let peekHidden = false;
  let victoryShown = false;
  let pickingRandom = false;
  const undoStack = [];
  const answerMap = new Map();

  // Öğretmenin istediğinde açabileceği cevapları arka planda sessizce hazırla
  fb.listQuestions(uid).then(bank => {
    if (detached) return;
    for (const q of bank) if (q.answer) answerMap.set(q.id, q.answer);
  }).catch(() => { });
  if (C.depoRefs && Object.keys(C.depoRefs).length) {
    depoReferanslariniCoz(C.depoRefs).then(async dMap => {
      if (detached) return;
      const list = Object.values(dMap);
      await soruCozumleriHazirla(list);
      for (const q of list) if (q.answer) answerMap.set(q.id, q.answer);
    }).catch(() => { });
  }

  const pushUndo = () => {
    undoStack.push({
      teams: S.teams.map(t => ({ ...t })),
      used: { ...S.used },
      turn: S.turn,
      kayit: !!S.kayit
    });
    if (undoStack.length > 30) undoStack.shift();
  };

  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  const imgs = {};
  const loadImg = async qid => (imgs[qid] ??= (await soruGorselGetir(fb, uid, qid, C.depoRefs).catch(() => null)) || "");
  const kk = (ci, r) => `${ci}:${r}`;
  const totalSquares = C.cols.length * DEGERLER.length;
  const usedCount = () => C.cols.reduce((t, c, ci) => t + c.cells.filter((_, r) => S.used[kk(ci, r)]).length, 0);
  const tamam = () => usedCount() >= totalSquares;
  const puan = i => S.teams[i]?.puan ?? 0;

  function draw() {
    const done = tamam();
    const opened = usedCount();
    if (done && !S.kayit) {
      S.kayit = true;
      kaydet();
      tahtaSonucu(fb, uid, "Jeopardy", C.title, S.teams);
    }

    const isFull = !!document.fullscreenElement;
    view.innerHTML = `<div class="jp-stage" id="jpStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/jeopardy" class="jp-hud-back">← Oyunlar</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Jeopardy")}</h1>
            <div class="jp-hud-meta">${opened} / ${totalSquares} kare · ${CEZA_METIN(C.ceza || 0)}${soruSure > 0 ? ` · ${soruSure} sn/soru` : ""}</div>
          </div>
        </div>
        <div class="jp-hud-controls">
          <button type="button" class="jp-ctrl" id="jpRandom" ${done || pickingRandom ? "disabled" : ""}>Rastgele kare</button>
          <button type="button" class="jp-ctrl" id="jpUndo" ${undoStack.length ? "" : "disabled"}>Geri al</button>
          <button type="button" class="jp-ctrl ${peekHidden ? "is-active" : ""}" id="jpPeek" aria-pressed="${peekHidden}">
            ${peekHidden ? "Gizliler açık" : "Gizlileri göster"}
          </button>
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="jpSound" aria-pressed="${!audio.isMuted()}">
            ${audio.isMuted() ? "Sessiz" : "Ses açık"}
          </button>
          <button type="button" class="jp-ctrl" id="jpFull">${isFull ? "Pencereden çık" : "Tam ekran"}</button>
          <button type="button" class="jp-ctrl" id="sifirla">Sıfırla</button>
        </div>
      </header>

      <section class="jp-teams" aria-label="Grup puanları">
        ${S.teams.map((t, i) => `<button type="button" class="jp-team ${i === S.turn ? "is-turn" : ""}" data-t="${i}" title="Düzenlemek için dokun">
          <div class="jp-team-top">
            <span class="jp-team-name">${E(t.ad)}</span>
            ${i === S.turn ? `<span class="jp-team-turn-label">Sıra</span>` : ""}
          </div>
          <div class="jp-team-score ${t.puan < 0 ? "neg" : ""}">${fmt(t.puan)}</div>
        </button>`).join("")}
        ${S.teams.length < 8 ? `<button type="button" class="jp-team-add" id="gekle">＋ Grup</button>` : ""}
      </section>

      <div class="jp-board-scroll">
        <div class="jp-grid" style="--cols:${C.cols.length}" role="grid" aria-label="Jeopardy soru tahtası">
          ${C.cols.map(c => `<div class="jp-cat" role="columnheader">${E(etiket(c.kod, true) || "Kategori")}</div>`).join("")}
          ${DEGERLER.map((pts, r) => C.cols.map((c, ci) => {
            const h = c.cells[r];
            const used = !!S.used[kk(ci, r)];
            const showMark = !used && peekHidden && h.gizli;
            return `<button type="button" class="jp-tile ${used ? "is-used" : ""} ${showMark ? "is-peek" : ""}"
              data-c="${ci}" data-r="${r}" ${used ? "disabled" : ""}
              aria-label="${E(etiket(c.kod, true) || "")} ${pts} puan${used ? ", oynandı" : ""}">
              ${used ? `<span class="jp-tile-check" aria-hidden="true">✓</span>` : `<span>${pts}</span>${showMark ? `<span class="jp-tile-mark">◆ Gizli</span>` : ""}`}
            </button>`;
          }).join("")).join("")}
        </div>
      </div>

      ${done ? `<div class="jp-complete-bar">
        <p>Tüm kareler açıldı. Oyun sonuçları kaydedildi.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="jp-btn gold" id="jpShowResults">Sonuçları göster</button>
          <button type="button" class="jp-btn subtle" id="jpReplay">Tekrar oyna</button>
        </div>
      </div>` : ""}
    </div>`;

    bind();
    if (done && !victoryShown) {
      victoryShown = true;
      audio.fanfare();
      showResults();
    }
  }

  function bind() {
    const prefersReduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const launchTile = (tileEl) => {
      if (!tileEl || openAnimTimer) return;
      const ci = +tileEl.dataset.c, r = +tileEl.dataset.r;
      audio.tileOpen();
      if (prefersReduced()) { openSquare(ci, r); return; }
      tileEl.classList.add("is-opening");
      openAnimTimer = setTimeout(() => {
        openAnimTimer = null;
        tileEl.classList.remove("is-opening");
        if (!detached) openSquare(ci, r);
      }, 210);
    };

    view.querySelectorAll(".jp-tile:not(:disabled)").forEach(b => {
      b.onclick = () => { if (!pickingRandom) launchTile(b); };
    });
    view.querySelectorAll(".jp-team").forEach(b => {
      b.onclick = () => editTeam(+b.dataset.t);
    });
    const addBtn = $("#gekle");
    if (addBtn) {
      addBtn.onclick = () => {
        if (S.teams.length >= 8) return;
        pushUndo();
        S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 });
        kaydet();
        draw();
      };
    }
    const undoBtn = $("#jpUndo");
    if (undoBtn) {
      undoBtn.onclick = () => {
        if (!undoStack.length) return;
        const snap = undoStack.pop();
        S = snap;
        victoryShown = false;
        kaydet();
        draw();
      };
    }
    const randBtn = $("#jpRandom");
    if (randBtn) {
      randBtn.onclick = () => {
        if (pickingRandom) return;
        const openTiles = [...view.querySelectorAll(".jp-tile:not(:disabled)")];
        if (!openTiles.length) return;
        pickingRandom = true;
        randBtn.disabled = true;
        let step = 0;
        const totalSteps = Math.min(8, Math.max(4, openTiles.length));
        let prev = null;
        const hop = () => {
          if (detached) return;
          if (prev) prev.classList.remove("is-picking");
          const pick = openTiles[Math.floor(Math.random() * openTiles.length)];
          pick.classList.add("is-picking");
          prev = pick;
          audio.randomHop(step);
          step++;
          if (step < totalSteps) {
            randomTimer = setTimeout(hop, 110 + step * 25);
          } else {
            randomTimer = setTimeout(() => {
              if (detached) return;
              pick.classList.remove("is-picking");
              pickingRandom = false;
              launchTile(pick);
            }, 260);
          }
        };
        hop();
      };
    }
    $("#jpPeek").onclick = () => { peekHidden = !peekHidden; draw(); };
    $("#jpSound").onclick = () => { audio.toggleMute(); draw(); };
    $("#jpFull").onclick = async () => {
      const stage = $("#jpStage");
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (stage?.requestFullscreen) await stage.requestFullscreen();
      } catch { toast("Tarayıcı tam ekran izni vermedi.", "err"); }
      draw();
    };
    $("#sifirla").onclick = async () => {
      const ok = await confirmDialog({
        title: "Oyunu sıfırla",
        text: "Tüm puanlar sıfırlanacak ve açılan kareler yeniden kapanacak.",
        confirmLabel: "Sıfırla",
        danger: true,
        root: view
      });
      if (!ok) return;
      undoStack.length = 0;
      S = yeni();
      victoryShown = false;
      kaydet();
      draw();
    };
    const resBtn = $("#jpShowResults");
    if (resBtn) resBtn.onclick = showResults;
    const replayBtn = $("#jpReplay");
    if (replayBtn) replayBtn.onclick = () => { undoStack.length = 0; S = yeni(); victoryShown = false; kaydet(); draw(); };
  }

  // Grup düzenleme modalı (ad değiştir, manuel puan düzelt, sıra ver, sil)
  function editTeam(i) {
    const t = S.teams[i];
    if (!t) return;
    let delta = 0;
    const modal = openModal({
      compact: true,
      root: view,
      html: `<div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">Grup ayarları</p>
            <h2 class="jp-modal-title">${E(t.ad)}</h2>
          </div>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <div class="jp-modal-form">
          <label class="jp-wager-label" for="jpTeamName">Grup adı</label>
          <input id="jpTeamName" class="jp-modal-input" maxlength="24" value="${E(t.ad)}">
          <div>
            <p class="jp-wager-label" style="margin-bottom:8px">Puan düzeltme · Güncel: <strong id="jpTeamScoreNow">${fmt(t.puan)}</strong></p>
            <div class="jp-score-adjust">
              <button type="button" class="jp-btn err" data-adj="-100">−100</button>
              <button type="button" class="jp-btn subtle" data-adj="-50">−50</button>
              <button type="button" class="jp-btn subtle" data-adj="50">+50</button>
              <button type="button" class="jp-btn ok" data-adj="100">+100</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="jp-btn subtle" id="jpSetTurn" ${S.turn === i ? "disabled" : ""}>${S.turn === i ? "Sıra bu grupta" : "Sırayı bu gruba ver"}</button>
            ${S.teams.length > 2 ? `<button type="button" class="jp-btn err" id="jpDelTeam">Grubu sil</button>` : ""}
          </div>
        </div>
        <div class="jp-modal-footer">
          <button type="button" class="jp-btn subtle" data-cancel>Vazgeç</button>
          <button type="button" class="jp-btn gold" id="jpTeamSave">Kaydet</button>
        </div>`
    });
    const input = modal.box.querySelector("#jpTeamName");
    const scoreNow = modal.box.querySelector("#jpTeamScoreNow");
    input.focus();
    input.select();
    modal.box.querySelector("[data-x]").onclick = modal.close;
    modal.box.querySelector("[data-cancel]").onclick = modal.close;
    modal.box.querySelectorAll("[data-adj]").forEach(btn => {
      btn.onclick = () => {
        delta += Number(btn.dataset.adj);
        scoreNow.textContent = fmt(t.puan + delta);
      };
    });
    const turnBtn = modal.box.querySelector("#jpSetTurn");
    if (turnBtn) {
      turnBtn.onclick = () => { pushUndo(); S.turn = i; kaydet(); modal.close(); draw(); };
    }
    const delBtn = modal.box.querySelector("#jpDelTeam");
    if (delBtn) {
      delBtn.onclick = async () => {
        modal.close();
        const ok = await confirmDialog({
          title: "Grubu sil",
          text: `"${t.ad}" ve puanı (${fmt(t.puan)}) silinecek.`,
          confirmLabel: "Sil",
          danger: true,
          root: view
        });
        if (!ok) return;
        pushUndo();
        S.teams.splice(i, 1);
        S.turn = Math.min(S.turn, S.teams.length - 1);
        kaydet();
        draw();
      };
    }
    const save = () => {
      pushUndo();
      const name = input.value.trim().slice(0, 24);
      if (name) t.ad = name;
      t.puan += delta;
      kaydet();
      modal.close();
      draw();
    };
    modal.box.querySelector("#jpTeamSave").onclick = save;
    input.onkeydown = e => { if (e.key === "Enter") save(); };
  }

  // Bitiş / podyum modalı
  function showResults() {
    const ranked = [...S.teams].sort((a, b) => b.puan - a.puan);
    const podiumOrder = ranked.length >= 3
      ? [{ t: ranked[1], rank: 2 }, { t: ranked[0], rank: 1 }, { t: ranked[2], rank: 3 }]
      : [{ t: ranked[1], rank: 2 }, { t: ranked[0], rank: 1 }];
    const modal = openModal({
      root: view,
      html: `<div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">Oyun tamamlandı</p>
            <h2 class="jp-modal-title">${E(C.title || "Jeopardy")} sonuçları</h2>
          </div>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <div class="jp-podium">
          ${podiumOrder.map(({ t, rank }) => `<div class="jp-podium-col rank-${rank}">
            <div class="jp-podium-name">${E(t.ad)}</div>
            <div class="jp-podium-score">${fmt(t.puan)} puan</div>
            <div class="jp-podium-step">${rank}</div>
          </div>`).join("")}
        </div>
        <div class="jp-standings">
          ${ranked.map((t, idx) => `<div class="jp-standing-row">
            <span class="jp-standing-rank">${idx + 1}.</span>
            <span class="jp-standing-name">${E(t.ad)}</span>
            <strong>${fmt(t.puan)} puan</strong>
          </div>`).join("")}
        </div>
        <div class="jp-modal-footer">
          <a class="jp-btn subtle" href="#/jeopardy">Oyunlara dön</a>
          <button type="button" class="jp-btn subtle" data-board>Tahtayı gör</button>
          <button type="button" class="jp-btn gold" data-replay>Tekrar oyna</button>
        </div>`
    });
    modal.box.querySelector("[data-x]").onclick = modal.close;
    modal.box.querySelector("[data-board]").onclick = modal.close;
    modal.box.querySelector("[data-replay]").onclick = () => {
      modal.close();
      S = yeni();
      victoryShown = false;
      kaydet();
      draw();
    };
  }

  // Kare modalı: normal kare veya gizli kare (bahis + SVG çark + soru)
  function openSquare(ci, r) {
    const c = C.cols[ci], h = c.cells[r], qid = h.qid;
    const n = S.teams.length, secen = S.turn;
    const ad = i => E(S.teams[i].ad);
    const catName = E(etiket(c.kod, true) || `Sütun ${ci + 1}`);
    const pen = yuvarla(h.pts * (C.ceza || 0) / 100);
    let spinTimer = null;
    let tickTimer = null;
    let qTimerId = null;
    let wheelAngle = 0;
    let snappedForSquare = false;

    const ensureSquareUndo = () => {
      if (!snappedForSquare) { snappedForSquare = true; pushUndo(); }
    };

    if (h.gizli) audio.daily();

    const modal = openModal({
      daily: !!h.gizli,
      root: view,
      onClose: () => {
        if (spinTimer) clearTimeout(spinTimer);
        if (tickTimer) clearInterval(tickTimer);
        if (qTimerId) clearInterval(qTimerId);
      },
      html: ""
    });

    const bitir = () => {
      if (qTimerId) clearInterval(qTimerId);
      ensureSquareUndo();
      S.used[kk(ci, r)] = true;
      S.turn = (secen + 1) % n;
      kaydet();
      modal.close();
      draw();
    };

    const head = (subtitle) => `<div class="jp-modal-head">
      <div>
        <p class="jp-modal-kicker">${subtitle}</p>
        <h2 class="jp-modal-title">${catName} · ${h.pts} puan</h2>
      </div>
      <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
    </div>`;

    const showQuestion = async (gz) => {
      let akt = secen;
      const denenen = [];
      let qLeft = soruSure;
      let qPaused = false;
      let answerShown = false;
      const dRef = C.depoRefs?.[qid] || null;
      if (!answerMap.get(qid) && dRef) {
        const tmp = { ...dRef, id: qid };
        await soruCozumleriHazirla([tmp]).catch(() => {});
        if (tmp.answer) answerMap.set(qid, tmp.answer);
      }
      const qAnswer = answerMap.get(qid) || "";

      const sonraki = () => {
        for (let j = 1; j < n; j++) {
          const i = (secen + j) % n;
          if (!denenen.includes(i)) return i;
        }
        return -1;
      };

      const render = (imgState) => {
        const imageHTML = imgState === "loading"
          ? `<span style="color:#49566c">Soru görseli yükleniyor…</span>`
          : imgState ? `<img src="${E(imgState)}" alt="Soru görseli">`
          : `<span style="color:#7f1d1d">Soru görseli yüklenemedi.</span>`;

        const subtitle = gz
          ? `Gizli kare · Bahis ${fmt(gz.bahis)} · Çarpan ${gz.k}x`
          : `${catName} · Seçen: ${ad(secen)}`;

        modal.box.innerHTML = `${head(subtitle)}
          ${gz ? `<div class="jp-spin-result">Çarpan: <strong>${gz.k}x</strong> · Doğru: <strong>+${fmt(gz.bahis * gz.k)}</strong> · Yanlış: <strong>−${fmt(gz.bahis)}</strong></div>` : ""}
          ${(soruSure > 0 || qAnswer) ? `<div class="jp-q-tools">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              ${soruSure > 0 ? `<span class="jp-q-timer ${qLeft <= 5 && qLeft > 0 ? "is-low" : ""}" id="jpQTimer">⏱ ${qLeft} sn</span>
              <button type="button" class="jp-ctrl" id="jpQPause">${qPaused ? "Devam" : "Duraklat"}</button>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              ${qAnswer ? `<button type="button" class="jp-ctrl" id="jpAnsBtn">${answerShown ? "Cevabı gizle" : "Cevabı göster"}</button>
              <span class="jp-answer-reveal" id="jpAnsBox" ${answerShown ? "" : "hidden"}>Cevap: ${E(qAnswer)}</span>` : ""}
              <button type="button" class="jp-ctrl" id="jpMistakeBtn">+ Hata defteri</button>
            </div>
          </div>` : ""}
          <div class="jp-question-frame" id="jpQFrame">${imageHTML}</div>
          <div class="jp-question-status" id="jpQStatus"></div>
          <div class="jp-answer-actions" id="jpQBtns"></div>`;

        modal.box.querySelector("[data-x]").onclick = modal.close;

        const misBtn = modal.box.querySelector("#jpMistakeBtn");
        if (misBtn) {
          misBtn.onclick = () => {
            addMistake({
              qid,
              kod: c.kod || dRef?.altBaslikKod || "",
              answer: qAnswer,
              game: "Jeopardy",
              kaynak: dRef ? "matatolye" : "kisisel",
              altBaslikKod: dRef?.altBaslikKod || "",
              gorselUrl: dRef?.gorselUrl || ""
            });
            misBtn.disabled = true;
            misBtn.textContent = "Eklendi ✓";
            toast("Soru hata defterine eklendi.");
          };
        }

        const ansBtn = modal.box.querySelector("#jpAnsBtn");
        const ansBox = modal.box.querySelector("#jpAnsBox");
        if (ansBtn && ansBox) {
          ansBtn.onclick = () => {
            answerShown = !answerShown;
            ansBox.hidden = !answerShown;
            ansBtn.textContent = answerShown ? "Cevabı gizle" : "Cevabı göster";
          };
        }

        const pBtn = modal.box.querySelector("#jpQPause");
        if (pBtn) {
          pBtn.onclick = () => {
            qPaused = !qPaused;
            pBtn.textContent = qPaused ? "Devam" : "Duraklat";
          };
        }

        if (soruSure > 0) {
          clearInterval(qTimerId);
          qTimerId = setInterval(() => {
            if (qPaused || qLeft <= 0) return;
            qLeft -= 1;
            const tEl = modal.box.querySelector("#jpQTimer");
            if (tEl) {
              tEl.textContent = qLeft === 0 ? "⏱ Süre doldu" : `⏱ ${qLeft} sn`;
              tEl.classList.toggle("is-low", qLeft <= 5);
            }
            if (qLeft <= 5 && qLeft > 0) audio.tick();
            if (qLeft === 0) {
              audio.timeout();
              clearInterval(qTimerId);
              if (pBtn) pBtn.disabled = true;
            }
          }, 1000);
        }

        updateTurnUI();
      };

      const updateTurnUI = () => {
        const st = modal.box.querySelector("#jpQStatus");
        const bt = modal.box.querySelector("#jpQBtns");
        if (!st || !bt) return;

        if (gz) {
          st.innerHTML = `<span>Cevap veren: <strong>${ad(secen)}</strong></span><span>Sadece seçen grup cevaplar</span>`;
          bt.innerHTML = `
            <button type="button" class="jp-btn ok" id="dgr">✓ Doğru (+${fmt(gz.bahis * gz.k)})</button>
            <button type="button" class="jp-btn err" id="ygr">✕ Yanlış (−${fmt(gz.bahis)})</button>
            <button type="button" class="jp-btn subtle" id="bos">Bilemedi (iade)</button>`;
          bt.querySelector("#dgr").onclick = () => {
            ensureSquareUndo();
            audio.ok();
            S.teams[secen].puan += gz.bahis * gz.k;
            toast(`${S.teams[secen].ad}: +${fmt(gz.bahis * gz.k)} puan`);
            bitir();
          };
          bt.querySelector("#ygr").onclick = () => {
            ensureSquareUndo();
            audio.err();
            S.teams[secen].puan -= gz.bahis;
            toast(`${S.teams[secen].ad}: −${fmt(gz.bahis)} puan`, "err");
            bitir();
          };
          bt.querySelector("#bos").onclick = bitir;
          return;
        }

        const triedText = denenen.length ? ` · Denenen: ${denenen.map(i => ad(i)).join(", ")}` : "";
        st.innerHTML = `<span>Cevap veren: <strong>${ad(akt)}</strong>${triedText}</span><span>Doğru değer: <strong>+${fmt(h.pts)}</strong></span>`;
        bt.innerHTML = `
          <button type="button" class="jp-btn ok" id="dgr">✓ Doğru (+${fmt(h.pts)})</button>
          <button type="button" class="jp-btn err" id="ygr">✕ Yanlış${pen ? ` (−${fmt(pen)})` : ""}</button>
          <button type="button" class="jp-btn subtle" id="bos">Pas (ceza yok)</button>
          <button type="button" class="jp-btn subtle" id="kap">Kapat</button>`;

        const nextGroup = (withPenalty) => {
          if (withPenalty) {
            ensureSquareUndo();
            audio.err();
            S.teams[akt].puan -= pen;
            if (pen) toast(`${S.teams[akt].ad}: −${fmt(pen)} puan`, "err");
          }
          denenen.push(akt);
          const nx = sonraki();
          if (nx < 0) return bitir();
          akt = nx;
          updateTurnUI();
        };

        bt.querySelector("#dgr").onclick = () => {
          ensureSquareUndo();
          audio.ok();
          S.teams[akt].puan += h.pts;
          toast(`${S.teams[akt].ad}: +${fmt(h.pts)} puan`);
          bitir();
        };
        bt.querySelector("#ygr").onclick = () => nextGroup(true);
        bt.querySelector("#bos").onclick = () => nextGroup(false);
        bt.querySelector("#kap").onclick = bitir;
      };

      const cached = imgs[qid];
      render(cached !== undefined ? cached : "loading");
      if (cached === undefined) {
        const src = await loadImg(qid);
        const frame = modal.box.querySelector("#jpQFrame");
        if (frame) {
          frame.innerHTML = src
            ? `<img src="${E(src)}" alt="Soru görseli">`
            : `<span style="color:#7f1d1d">Soru görseli yüklenemedi.</span>`;
        }
      }
    };

    if (!h.gizli) {
      modal.box.innerHTML = `${head(`Kareyi seçen: ${ad(secen)}`)}
        <div class="jp-reveal-stage">
          <div class="jp-reveal-pts">${h.pts}</div>
          <p class="jp-reveal-picker">Soru <strong>${ad(secen)}</strong> grubuna açılacak.</p>
          <button type="button" class="jp-btn gold" id="jpRevealBtn">Soruyu göster</button>
        </div>`;
      modal.box.querySelector("[data-x]").onclick = modal.close;
      const btn = modal.box.querySelector("#jpRevealBtn");
      btn.onclick = () => { audio.click(); showQuestion(null); };
      btn.focus();
      // Görseli arkada önceden indir ki tıklayınca anında açılsın
      loadImg(qid).catch(() => { });
      return;
    }

    // Gizli kare: bahis seçimi + SVG ağırlıklı çarpan çarkı
    let pct = 25;
    const basePts = Math.max(0, puan(secen));
    const calcWager = () => Math.max(0, yuvarla(basePts * pct / 100));

    modal.box.innerHTML = `${head(`◆ Gizli kare · Seçen: ${ad(secen)}`)}
      <div class="jp-daily-setup">
        <div class="jp-wager-panel">
          <p class="jp-wager-label">${ad(secen)} grubunun mevcut puanı: <strong>${fmt(puan(secen))}</strong></p>
          <div class="jp-wager-group" role="group" aria-label="Bahis yüzdesi">
            ${BAHIS.map(v => `<button type="button" class="jp-wager-btn ${v === pct ? "on" : ""}" data-pct="${v}">%${v}</button>`).join("")}
          </div>
          <p class="jp-wager-summary" id="jpWagerInfo">Bahis: <strong>${fmt(calcWager())} puan</strong>${basePts === 0 ? " (puan olmadığı için bahis 0)" : ""}</p>
          <p style="margin:0;color:#a8bad6;font-size:0.9rem;line-height:1.45">Çark 1x, 2x, 3x veya 5x çarpanını belirler. Bu soru yalnızca ${ad(secen)} grubuna gider.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="button" class="jp-btn gold" id="jpSpinBtn">Çarkı çevir</button>
          </div>
        </div>
        ${wheelSVG()}
      </div>
      <div id="jpSpinResult"></div>`;

    modal.box.querySelector("[data-x]").onclick = modal.close;
    const info = modal.box.querySelector("#jpWagerInfo");
    const spinBtn = modal.box.querySelector("#jpSpinBtn");
    const wheelRot = modal.box.querySelector("[data-wheel-rot]");
    const resBox = modal.box.querySelector("#jpSpinResult");
    const wagerBtns = modal.box.querySelectorAll("[data-pct]");

    wagerBtns.forEach(btn => {
      btn.onclick = () => {
        pct = +btn.dataset.pct;
        wagerBtns.forEach(b => b.classList.toggle("on", +b.dataset.pct === pct));
        info.innerHTML = `Bahis: <strong>${fmt(calcWager())} puan</strong>${basePts === 0 ? " (puan olmadığı için bahis 0)" : ""}`;
      };
    });

    // Görseli önceden hazırla
    loadImg(qid).catch(() => { });

    spinBtn.onclick = () => {
      const bahis = calcWager();
      spinBtn.disabled = true;
      wagerBtns.forEach(b => { b.disabled = true; });
      const chosen = pickWeighted();
      const jitter = (Math.random() - 0.5) * Math.min(14, chosen.sweep * 0.45);
      const targetAngle = 360 - (chosen.mid + jitter);
      wheelAngle = 360 * 5 + targetAngle;
      if (wheelRot) wheelRot.style.transform = `rotate(${wheelAngle}deg)`;
      resBox.innerHTML = `<div class="jp-spin-result">Çark dönüyor…</div>`;

      tickTimer = setInterval(() => audio.spinTick(), 130);
      setTimeout(() => { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }, 1650);

      spinTimer = setTimeout(() => {
        audio.bonus();
        resBox.innerHTML = `<div class="jp-spin-result">Çarpan: <strong>${chosen.k}x</strong> · Bahis: <strong>${fmt(bahis)}</strong> · Doğru: <strong>+${fmt(bahis * chosen.k)}</strong> · Yanlış: <strong>−${fmt(bahis)}</strong></div>
          <div style="display:flex;justify-content:center;margin-top:12px">
            <button type="button" class="jp-btn gold" id="jpOpenDailyQ">Soruyu aç</button>
          </div>`;
        const openBtn = resBox.querySelector("#jpOpenDailyQ");
        openBtn.onclick = () => showQuestion({ bahis, k: chosen.k });
        openBtn.focus();
      }, 2150);
    };
  }

  draw();
}
