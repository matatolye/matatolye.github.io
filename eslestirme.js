// MatAtölye · Eşleştirme oyunu: seri bonusu, görselli kartlar, renkli bağlantı, ipucu, süre ve geri al.
import {
  tahtaSonucu,
  fmtNum,
  createGameAudio,
  confirmGameDialog,
  editTeamDialog,
  resultsPodiumModal,
  toggleStageFullscreen,
  pickQuestionImageModal
} from "./game-common.js";
import { etiket } from "./konular.js";
import { onDetach } from "./perf.js";
import { printCardPairs } from "./sinif.js";
import { soruReferansiOlustur, depoReferanslariniCoz, soruGorselGetir } from "./soru-kaynak.js";

export const CIFT_MAX = 12;
export const PUAN_SECENEK = [5, 10, 20];
export const SURE_SECENEK = [
  { v: 0, label: "Süre yok" },
  { v: 60, label: "60 saniye" },
  { v: 90, label: "90 saniye" },
  { v: 120, label: "120 saniye" },
  { v: 180, label: "180 saniye" }
];

const PAIR_COLORS = [
  "#34d399",
  "#60a5fa",
  "#fbbf24",
  "#f472b6",
  "#a78bfa",
  "#2dd4bf",
  "#fb923c",
  "#a3e635"
];

const karistir = a => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

const fmtSure = s => {
  const n = Math.max(0, Math.floor(Number(s) || 0));
  const m = Math.floor(n / 60);
  const r = n % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
};

function miniMatchHTML(pairs = []) {
  const rows = Math.min(4, Math.max(2, pairs.length || 3));
  return `<div class="gm-mini-match" aria-hidden="true">${Array.from({ length: rows }, (_, i) => `
    <span class="gm-mini-bar ${i === 1 ? "gold" : ""}"></span>
    <span class="gm-mini-bar ${i === 2 ? "gold" : ""}"></span>`).join("")}</div>`;
}

const cloneSnap = S => ({
  teams: S.teams.map(t => ({ ...t })),
  turn: S.turn,
  eslen: { ...S.eslen },
  sel: S.sel ? { ...S.sel } : null,
  streak: S.streak || 0,
  bildiri: S.bildiri || "",
  durum: S.durum || "",
  sonNot: S.sonNot || "",
  sureDoldu: !!S.sureDoldu,
  kayit: !!S.kayit
});

/** Eşleştirme listesi */
export async function eslestirmeView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Eşleştirme</h1>
        <p class="jp-page-sub">İşlem, metin ve görsel çiftleri eşleştir; seri bonusu ve süreyle sınıfta yarış.</p>
      </div>
      <a class="btn primary" href="#/eslestirme/yeni">＋ Yeni eşleştirme</a>
    </div>
    <div id="el" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "eslestirme");
  } catch (e) {
    $("#el").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#el").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/eslestirme.svg" alt="">
        <h2>Henüz eşleştirme oyunu yok</h2>
        <p>Metin veya soru bankası görselleriyle çiftler ekleyip ilk eşleştirme oyununu kur.</p>
        <a class="btn primary" href="#/eslestirme/yeni">İlk eşleştirmeyi kur</a>
      </div>`;
      return;
    }

    $("#el").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const pairCount = c.pairs?.length || 0;
      const imgCount = (c.pairs || []).filter(p => p.solImg || p.sagImg).length;
      const parts = [`${pairCount} çift`, `Doğru +${c.puan || 10} puan`];
      if (imgCount) parts.push(`${imgCount} görselli`);
      if (c.sure > 0) parts.push(`${c.sure} sn`);
      if (c.combo !== false) parts.push("Seri bonusu");
      return `<article class="jp-game-card">
        ${miniMatchHTML(c.pairs)}
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız eşleştirme")}</h2>
          <div class="jp-meta">${E(parts.join(" · "))}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/eslestirme/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/eslestirme/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn" data-print="${E(c.id)}">A4 Yazdır</button>
            <button type="button" class="btn danger" data-del="${E(c.id)}" aria-label="${E(c.title || "Adsız eşleştirme")} oyununu sil">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-print]").forEach(btn => {
      btn.onclick = () => {
        const game = list.find(x => x.id === btn.dataset.print);
        if (game) printCardPairs({ title: game.title || "Eşleştirme", pairs: game.pairs || [] });
      };
    });

    view.querySelectorAll("[data-del]").forEach(btn => {
      btn.onclick = async () => {
        const game = list.find(x => x.id === btn.dataset.del);
        if (!game) return;
        const ok = await confirmGameDialog({
          title: "Oyunu sil",
          text: `"${game.title || "Adsız eşleştirme"}" kalıcı olarak silinecek.`,
          confirmLabel: "Sil",
          danger: true,
          root: view
        });
        if (!ok) return;
        run(btn, async () => {
          await fb.deleteComp(uid, game.id);
          list = list.filter(x => x.id !== game.id);
          toast("Eşleştirme silindi.");
          renderList();
        });
      };
    });
  }

  renderList();
}

/** Eşleştirme kurulum ekranı */
export async function eslestirmeBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;
  let C;
  try {
    C = id === "yeni"
      ? {
          tip: "eslestirme",
          title: "",
          pairs: [{ sol: "", sag: "" }, { sol: "", sag: "" }, { sol: "", sag: "" }],
          puan: 10,
          combo: true,
          sure: 0
        }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "eslestirme") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Eşleştirme bulunamadı.</p><a class="btn" href="#/eslestirme">Eşleştirme listesine dön</a></div></div>`;
    return;
  }
  if (C.combo === undefined) C.combo = true;
  if (C.sure === undefined) C.sure = 0;
  if (!C.depoRefs || typeof C.depoRefs !== "object") C.depoRefs = {};

  let cid = id === "yeni" ? null : id;
  let detached = false;
  onDetach(view, () => { detached = true; });

  const thumbMap = new Map();
  const sideFilled = (p, side) => !!((p[side] || "").trim() || p[`${side}Img`]);
  const readyCount = () => C.pairs.filter(p => sideFilled(p, "sol") && sideFilled(p, "sag")).length;

  function updateReadiness() {
    const el = $("#gmReady");
    if (!el) return;
    const rc = readyCount();
    el.classList.toggle("ready", rc === C.pairs.length && C.pairs.length >= 2);
    el.textContent = `${rc} / ${C.pairs.length} çift hazır`;
  }

  function oku() {
    const t = $("#et"), p = $("#ep"), cb = $("#eCombo"), sr = $("#eSure");
    if (t) C.title = t.value.trim().slice(0, 80);
    if (p) C.puan = +p.value;
    if (cb) C.combo = !!cb.checked;
    if (sr) C.sure = +sr.value || 0;
    view.querySelectorAll("[data-sol]").forEach(el => {
      const idx = +el.dataset.sol;
      if (C.pairs[idx]) C.pairs[idx].sol = el.value.trim().slice(0, 120);
    });
    view.querySelectorAll("[data-sag]").forEach(el => {
      const idx = +el.dataset.sag;
      if (C.pairs[idx]) C.pairs[idx].sag = el.value.trim().slice(0, 120);
    });
    view.querySelectorAll("[data-not]").forEach(el => {
      const idx = +el.dataset.not;
      if (C.pairs[idx]) C.pairs[idx].not = el.value.trim().slice(0, 140);
    });
  }

  function sideEditorHTML(p, i, side, placeholder) {
    const imgId = p[`${side}Img`] || "";
    const thumb = imgId ? (thumbMap.get(imgId) || "") : "";
    const val = p[side] || "";
    return `<div class="gm-side-box">
      <div class="gm-side-row">
        <input data-${side}="${i}" value="${E(val)}" maxlength="120" placeholder="${placeholder}">
        <button type="button" class="gm-img-btn" data-pick-side="${side}" data-pick-idx="${i}" title="Soru bankasından görsel seç">${imgId ? "Değiştir" : "Görsel"}</button>
      </div>
      ${imgId ? `<div class="gm-img-chip">
        ${thumb ? `<img src="${E(thumb)}" alt="Seçili soru görseli">` : `<span class="mu">Görsel</span>`}
        <span>${val ? E(val) : "Soru bankası görseli"}</span>
        <button type="button" class="btn sm danger" data-clr-side="${side}" data-clr-idx="${i}" aria-label="Görseli kaldır">×</button>
      </div>` : ""}
    </div>`;
  }

  function draw() {
    const rc = readyCount();
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/eslestirme">← Eşleştirme oyunları</a>
          <h1>${cid ? "Eşleştirme düzenle" : "Yeni eşleştirme"}</h1>
        </div>
        <div class="jp-builder-actions">
          <span class="jp-readiness ${rc === C.pairs.length && C.pairs.length >= 2 ? "ready" : ""}" id="gmReady">${rc} / ${C.pairs.length} çift hazır</span>
          ${cid ? `<a class="btn" href="#/eslestirme/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="save">Kaydet</button>
        </div>
      </div>

      <div class="jp-settings-card">
        <label class="jp-field">Oyun başlığı
          <input id="et" value="${E(C.title)}" maxlength="80" placeholder="Örn. Mutlak değer tanımları">
        </label>
        <label class="jp-field">Her doğru eşleştirme
          <select id="ep">${PUAN_SECENEK.map(v => `<option value="${v}" ${+C.puan === v ? "selected" : ""}>+${v} puan</option>`).join("")}</select>
        </label>
        <div class="jp-settings-meta">
          <span class="mu sm" style="font-variant-numeric:tabular-nums">${C.pairs.length} / ${CIFT_MAX} çift</span>
          <button type="button" class="btn" id="ekle" ${C.pairs.length >= CIFT_MAX ? "disabled" : ""}>＋ Çift ekle</button>
        </div>
      </div>

      <div class="gm-builder-toggles">
        <label class="check"><input type="checkbox" id="eCombo" ${C.combo !== false ? "checked" : ""}> Seri bonusu (üst üste doğruda +5 artan puan)</label>
        <label class="jp-field" style="flex-direction:row;align-items:center;gap:8px;min-width:auto">
          <span>Süre</span>
          <select id="eSure" style="width:auto;min-width:128px;margin:0">${SURE_SECENEK.map(o => `<option value="${o.v}" ${+C.sure === o.v ? "selected" : ""}>${o.label}</option>`).join("")}</select>
        </label>
      </div>

      <div class="gm-pair-list">
        ${C.pairs.map((p, i) => `<div class="gm-pair-card">
          <span class="gm-pair-idx">${i + 1}</span>
          ${sideEditorHTML(p, i, "sol", "Sol ifade (örn. 3² + 4²)")}
          <span class="gm-pair-arrow" aria-hidden="true">↔</span>
          ${sideEditorHTML(p, i, "sag", "Karşılığı (örn. 25)")}
          <button type="button" class="btn sm danger" data-sil="${i}" ${C.pairs.length <= 2 ? "disabled" : ""}>Sil</button>
          <div class="gm-pair-extra">
            <input data-not="${i}" value="${E(p.not || "")}" maxlength="140" placeholder="İsteğe bağlı ipucu / açıklama (yanlışta veya eşleşince görünür)">
          </div>
        </div>`).join("")}
      </div>
      <p class="jp-builder-foot">Her kartta metin, soru bankasından görsel veya ikisini birlikte kullanabilirsin. Tahtada iki sütun da karıştırılır.</p>
    </div>`;

    view.querySelectorAll("[data-sol],[data-sag],[data-not]").forEach(inp => {
      inp.oninput = () => {
        if (inp.dataset.sol !== undefined) C.pairs[+inp.dataset.sol].sol = inp.value;
        else if (inp.dataset.sag !== undefined) C.pairs[+inp.dataset.sag].sag = inp.value;
        else C.pairs[+inp.dataset.not].not = inp.value;
        updateReadiness();
      };
    });

    view.querySelectorAll("[data-pick-side]").forEach(btn => {
      btn.onclick = () => {
        oku();
        const side = btn.dataset.pickSide;
        const idx = +btn.dataset.pickIdx;
        pickQuestionImageModal({
          fb,
          uid,
          E,
          root: view,
          etiketFn: etiket,
          onPick: q => {
            const thumb = q.gorselUrl || q.thumb;
            if (thumb) thumbMap.set(q.id, thumb);
            const ref = soruReferansiOlustur(q);
            if (ref) C.depoRefs[q.id] = ref;
            C.pairs[idx][`${side}Img`] = q.id;
            draw();
          }
        });
      };
    });

    view.querySelectorAll("[data-clr-side]").forEach(btn => {
      btn.onclick = () => {
        oku();
        const side = btn.dataset.clrSide;
        const idx = +btn.dataset.clrIdx;
        delete C.pairs[idx][`${side}Img`];
        draw();
      };
    });

    view.querySelectorAll("[data-sil]").forEach(b => b.onclick = () => { oku(); C.pairs.splice(+b.dataset.sil, 1); draw(); });
    const e = $("#ekle");
    if (e) e.onclick = () => { oku(); if (C.pairs.length < CIFT_MAX) { C.pairs.push({ sol: "", sag: "" }); draw(); } };

    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.pairs.length < 2) return toast("En az 2 çift gerekli.", "err");
      if (C.pairs.some(p => !sideFilled(p, "sol") || !sideFilled(p, "sag"))) {
        return toast("Her çiftin iki yanında da metin veya görsel olmalı.", "err");
      }
      const cleanPairs = C.pairs.map(p => {
        const obj = { sol: (p.sol || "").trim().slice(0, 120), sag: (p.sag || "").trim().slice(0, 120) };
        if (p.solImg) obj.solImg = p.solImg;
        if (p.sagImg) obj.sagImg = p.sagImg;
        if ((p.not || "").trim()) obj.not = p.not.trim().slice(0, 140);
        return obj;
      });
      const usedIds = new Set(cleanPairs.flatMap(p => [p.solImg, p.sagImg]).filter(Boolean));
      const cleanDepoRefs = {};
      for (const [k, v] of Object.entries(C.depoRefs || {})) {
        if (usedIds.has(k) && v?.kaynak === "matatolye") cleanDepoRefs[k] = v;
      }
      cid = await fb.saveComp(uid, cid, {
        tip: "eslestirme",
        title: C.title,
        pairs: cleanPairs,
        puan: C.puan,
        combo: C.combo !== false,
        sure: +C.sure || 0,
        depoRefs: cleanDepoRefs
      });
      if (location.hash !== "#/eslestirme/" + cid) history.replaceState(null, "", "#/eslestirme/" + cid);
      toast("Eşleştirme kaydedildi.");
      draw();
    });
  }

  draw();

  // Mevcut görsellerin küçük önizlemelerini arka planda yükle (kişisel + merkezi)
  if (C.pairs.some(p => p.solImg || p.sagImg)) {
    Promise.all([
      fb.listQuestions(uid).catch(() => []),
      depoReferanslariniCoz(C.depoRefs).catch(() => ({}))
    ]).then(([bank, depoMap]) => {
      if (detached) return;
      let changed = false;
      for (const q of bank) {
        if (q.thumb && !thumbMap.has(q.id)) { thumbMap.set(q.id, q.thumb); changed = true; }
      }
      for (const q of Object.values(depoMap)) {
        const src = q.gorselUrl || q.thumb;
        if (src && !thumbMap.has(q.id)) { thumbMap.set(q.id, src); changed = true; }
      }
      if (changed) { oku(); draw(); }
    }).catch(() => { });
  }
}

/** Eşleştirme canlı sınıf tahtası */
export async function eslestirmeTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  let timerId = null;
  let shakeTimer = null;
  let matchTimer = null;
  let detached = false;

  document.body.classList.add("jp-live");
  onDetach(view, () => {
    detached = true;
    clearInterval(timerId);
    clearTimeout(shakeTimer);
    clearTimeout(matchTimer);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Oyun hazırlanıyor…</p></div>`;
  let C;
  try {
    C = await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/eslestirme">Geri dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "eslestirme") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Eşleştirme bulunamadı.</p><a class="jp-btn gold" href="#/eslestirme">Geri dön</a></div></div>`;
    return;
  }

  const KEY = "esl_" + id;
  const audio = createGameAudio();
  const comboOn = C.combo !== false;
  const totalSure = Math.max(0, Number(C.sure) || 0);
  const basePuan = Number(C.puan) || 10;

  const imgMap = new Map();
  const undoStack = [];
  let paused = false;
  let pendingShake = null;
  let pendingMatch = null;

  const yeni = () => ({
    teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }],
    turn: 0,
    eslen: {},
    sol: karistir(C.pairs.map((_, i) => i)),
    sag: karistir(C.pairs.map((_, i) => i)),
    sel: null,
    streak: 0,
    bildiri: "",
    durum: "",
    sonNot: "",
    kalan: totalSure,
    sureDoldu: false,
    kayit: false
  });

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.sol?.length !== C.pairs.length) S = yeni();
  if (!Array.isArray(S.teams) || S.teams.length < 2) S.teams = yeni().teams;
  if (typeof S.streak !== "number") S.streak = 0;
  if (totalSure > 0 && typeof S.kalan !== "number") S.kalan = totalSure;
  if (S.sureDoldu === undefined) S.sureDoldu = false;

  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  kaydet();

  let victoryShown = false;
  const matchedCount = () => Object.keys(S.eslen).length;
  const bitti = () => matchedCount() === C.pairs.length;
  const oyunSonlandi = () => bitti() || S.sureDoldu;

  const orderOf = idx => {
    const v = S.eslen[idx];
    if (typeof v === "number") return v;
    const keys = Object.keys(S.eslen);
    return Math.max(1, keys.indexOf(String(idx)) + 1);
  };

  function updateTimerDOM() {
    const pill = $("#gmTimerPill");
    if (!pill) return;
    pill.textContent = `⏱ ${fmtSure(S.kalan)}`;
    pill.classList.toggle("is-low", S.kalan <= 10 && S.kalan > 0);
  }

  function startTimer() {
    clearInterval(timerId);
    if (!totalSure || oyunSonlandi()) return;
    timerId = setInterval(() => {
      if (detached || paused || oyunSonlandi()) return;
      S.kalan = Math.max(0, (S.kalan || 0) - 1);
      kaydet();
      updateTimerDOM();
      if (S.kalan <= 5 && S.kalan > 0) audio.tick();
      if (S.kalan === 0) {
        clearInterval(timerId);
        audio.timeout();
        S.sureDoldu = true;
        S.sel = null;
        S.durum = "err";
        S.bildiri = "Süre doldu! Eşleşen çiftlerin puanları kaydedildi.";
        kaydet();
        draw();
      }
    }, 1000);
  }

  function pushUndo() {
    undoStack.push(cloneSnap(S));
    if (undoStack.length > 30) undoStack.shift();
  }

  function showVictory() {
    const titleText = S.sureDoldu && !bitti()
      ? `${C.title || "Eşleştirme"} · Süre doldu`
      : `${C.title || "Eşleştirme"} sonuçları`;
    resultsPodiumModal({
      title: titleText,
      teams: S.teams,
      backHref: "#/eslestirme",
      backLabel: "Eşleştirme listesi",
      root: view,
      onReplay: replayGame
    });
  }

  function replayGame() {
    undoStack.length = 0;
    paused = false;
    pendingShake = null;
    pendingMatch = null;
    clearTimeout(matchTimer);
    S = yeni();
    victoryShown = false;
    kaydet();
    draw();
    startTimer();
  }

  function cardContentHTML(pair, side) {
    const imgId = pair[`${side}Img`] || "";
    const text = (pair[side] || "").trim();
    const imgSrc = imgId ? imgMap.get(imgId) : "";
    const parts = [];
    if (imgId) {
      if (imgSrc) parts.push(`<img class="gm-card-img" data-img-id="${E(imgId)}" src="${E(imgSrc)}" alt="${E(text || "Soru görseli")}">`);
      else parts.push(`<span class="mu" data-img-ph="${E(imgId)}" style="font-size:0.85rem;color:#a8bad6">Görsel yükleniyor…</span>`);
    }
    if (text) parts.push(`<span>${E(text)}</span>`);
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;flex:1;min-width:0">${parts.join("")}</div>`;
  }

  function draw() {
    const done = bitti();
    const ended = oyunSonlandi();
    if (ended && !S.kayit) {
      S.kayit = true;
      kaydet();
      tahtaSonucu(fb, uid, "Eşleştirme", C.title, S.teams);
    }

    const sel = S.sel;
    const isFull = !!document.fullscreenElement;
    const cardHTML = (side, idx) => {
      const pair = C.pairs[idx];
      const matched = S.eslen[idx] !== undefined;
      const ord = matched ? orderOf(idx) : 0;
      const color = matched ? PAIR_COLORS[(ord - 1) % PAIR_COLORS.length] : "";
      const secili = sel && sel.side === side && sel.idx === idx;
      const hasImg = !!pair[`${side}Img`];
      const disabled = matched || S.sureDoldu;
      const styleAttr = matched ? ` style="--pair-c:${color}"` : "";
      return `<button type="button" class="gm-match-card ${hasImg ? "has-img" : ""} ${matched ? "is-matched-color" : ""} ${secili ? "is-selected" : ""}" data-side="${side}" data-idx="${idx}"${styleAttr} ${disabled ? "disabled" : ""}>
        ${matched ? `<span class="gm-match-num" aria-hidden="true">${ord}</span>` : ""}
        ${cardContentHTML(pair, side)}
      </button>`;
    };

    const metaParts = [`${matchedCount()} / ${C.pairs.length} eşleşti`, `Doğru +${fmtNum(basePuan)} puan`];
    if (comboOn) metaParts.push("Seri bonusu açık");

    view.innerHTML = `<div class="jp-stage" id="eslStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/eslestirme" class="jp-hud-back">← Geri dön</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Eşleştirme")}</h1>
            <div class="jp-hud-meta">${E(metaParts.join(" · "))}</div>
          </div>
        </div>
        <div class="jp-hud-controls">
          ${totalSure > 0 ? `<span class="gm-timer-pill ${S.kalan <= 10 && S.kalan > 0 ? "is-low" : ""}" id="gmTimerPill">⏱ ${fmtSure(S.kalan)}</span>` : ""}
          ${totalSure > 0 && !ended ? `<button type="button" class="jp-ctrl ${paused ? "is-active" : ""}" id="gmPause">${paused ? "Devam" : "Duraklat"}</button>` : ""}
          <button type="button" class="jp-ctrl" id="gmUndo" ${undoStack.length && !S.sureDoldu ? "" : "disabled"}>Geri al</button>
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="gmSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="gmFull">${isFull ? "Pencereden çık" : "Tam ekran"}</button>
          <button type="button" class="jp-ctrl" id="sifirla">Sıfırla</button>
        </div>
      </header>

      <section class="jp-teams" aria-label="Grup puanları">
        ${S.teams.map((t, i) => `<button type="button" class="jp-team ${i === S.turn ? "is-turn" : ""}" data-t="${i}" title="Düzenlemek için dokun">
          <div class="jp-team-top">
            <span class="jp-team-name">${E(t.ad)}</span>
            <span style="display:flex;align-items:center;gap:6px">
              ${i === S.turn && comboOn && S.streak >= 2 ? `<span class="gm-streak-tag">${S.streak}× seri</span>` : ""}
              ${i === S.turn ? `<span class="jp-team-turn-label">Sıra</span>` : ""}
            </span>
          </div>
          <div class="jp-team-score ${t.puan < 0 ? "neg" : ""}">${fmtNum(t.puan)}</div>
        </button>`).join("")}
        ${S.teams.length < 8 ? `<button type="button" class="jp-team-add" id="gekle">＋ Grup</button>` : ""}
      </section>

      <div class="gm-stage-note ${S.durum === "ok" ? "is-ok" : S.durum === "err" ? "is-err" : ""}">
        <span>${ended ? (done ? "Tüm çiftler eşleştirildi!" : "Süre doldu!") : paused ? "Süre duraklatıldı. Devam etmek için üstten <strong>Devam</strong> düğmesine bas." : `Sıra: <strong>${E(S.teams[S.turn].ad)}</strong> · Bir sol ve bir sağ kart seç.`}</span>
        ${S.bildiri ? `<span>${E(S.bildiri)}</span>` : ""}
        ${S.sonNot ? `<span class="gm-match-note">💡 ${E(S.sonNot)}</span>` : ""}
      </div>

      <div class="gm-match-cols">
        <div class="gm-match-col">
          <div class="gm-match-col-head">Sol sütun</div>
          ${S.sol.map(i => cardHTML("sol", i)).join("")}
        </div>
        <div class="gm-match-col">
          <div class="gm-match-col-head">Sağ sütun</div>
          ${S.sag.map(i => cardHTML("sag", i)).join("")}
        </div>
      </div>

      ${ended ? `<div class="jp-complete-bar">
        <p>${done ? "Tüm çiftler eşleştirildi. Sonuçlar kaydedildi." : `Süre doldu (${matchedCount()} / ${C.pairs.length} çift). Sonuçlar kaydedildi.`}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="jp-btn gold" id="gmShowResults">Sonuçları göster</button>
          <button type="button" class="jp-btn subtle" id="gmReplay">Tekrar oyna</button>
        </div>
      </div>` : ""}
    </div>`;

    if (pendingShake) {
      const { solIdx, sagIdx } = pendingShake;
      pendingShake = null;
      const elA = view.querySelector(`.gm-match-card[data-side="sol"][data-idx="${solIdx}"]`);
      const elB = view.querySelector(`.gm-match-card[data-side="sag"][data-idx="${sagIdx}"]`);
      [elA, elB].forEach(el => {
        if (!el) return;
        el.classList.add("gm-shake");
      });
      clearTimeout(shakeTimer);
      shakeTimer = setTimeout(() => {
        [elA, elB].forEach(el => el?.classList.remove("gm-shake"));
      }, 380);
    }

    if (pendingMatch !== null) {
      const mIdx = pendingMatch;
      pendingMatch = null;
      const elA = view.querySelector(`.gm-match-card[data-side="sol"][data-idx="${mIdx}"]`);
      const elB = view.querySelector(`.gm-match-card[data-side="sag"][data-idx="${mIdx}"]`);
      [elA, elB].forEach(el => el?.classList.add("is-just-matched"));
      clearTimeout(matchTimer);
      matchTimer = setTimeout(() => {
        [elA, elB].forEach(el => el?.classList.remove("is-just-matched"));
      }, 620);
    }

    view.querySelectorAll(".gm-match-card:not(:disabled)").forEach(b => b.onclick = () => tikla(b.dataset.side, +b.dataset.idx));
    view.querySelectorAll(".jp-team").forEach(b => b.onclick = () => {
      const idx = +b.dataset.t;
      editTeamDialog({
        teams: S.teams,
        index: idx,
        turnIndex: S.turn,
        root: view,
        onSave: (name, delta) => { pushUndo(); S.teams[idx].ad = name; S.teams[idx].puan += delta; kaydet(); draw(); },
        onSetTurn: i => { pushUndo(); S.turn = i; S.streak = 0; kaydet(); draw(); },
        onDelete: i => { pushUndo(); S.teams.splice(i, 1); S.turn = Math.min(S.turn, S.teams.length - 1); S.streak = 0; kaydet(); draw(); }
      });
    });

    const addBtn = $("#gekle");
    if (addBtn) addBtn.onclick = () => { pushUndo(); S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };

    const pauseBtn = $("#gmPause");
    if (pauseBtn) pauseBtn.onclick = () => { paused = !paused; draw(); };

    const undoBtn = $("#gmUndo");
    if (undoBtn) undoBtn.onclick = () => {
      if (!undoStack.length) return;
      const snap = undoStack.pop();
      Object.assign(S, snap);
      kaydet();
      draw();
      if (totalSure > 0 && !oyunSonlandi()) startTimer();
    };

    $("#gmSound").onclick = () => { audio.toggleMute(); draw(); };
    $("#gmFull").onclick = async () => { await toggleStageFullscreen($("#eslStage"), toast); draw(); };
    $("#sifirla").onclick = async () => {
      const ok = await confirmGameDialog({
        title: "Oyunu sıfırla",
        text: "Kartlar yeniden karıştırılacak ve tüm puanlar sıfırlanacak.",
        confirmLabel: "Sıfırla",
        danger: true,
        root: view
      });
      if (!ok) return;
      replayGame();
    };

    const resBtn = $("#gmShowResults");
    if (resBtn) resBtn.onclick = showVictory;
    const repBtn = $("#gmReplay");
    if (repBtn) repBtn.onclick = replayGame;

    if (ended && !victoryShown) {
      victoryShown = true;
      clearInterval(timerId);
      audio.fanfare();
      showVictory();
    }
  }

  function tikla(side, idx) {
    if (paused || S.sureDoldu) return;
    S.bildiri = "";
    S.durum = "";
    S.sonNot = "";
    if (!S.sel || S.sel.side === side) {
      audio.snap();
      S.sel = { side, idx };
      kaydet();
      return draw();
    }
    pushUndo();
    const a = S.sel.side === "sol" ? S.sel.idx : idx;
    const b = S.sel.side === "sol" ? idx : S.sel.idx;
    S.sel = null;
    if (a === b) {
      const ord = matchedCount() + 1;
      S.eslen[a] = ord;
      const streakBonus = comboOn ? S.streak * 5 : 0;
      const gain = basePuan + streakBonus;
      S.streak = (S.streak || 0) + 1;
      audio.streak(S.streak);
      pendingMatch = a;
      S.teams[S.turn].puan += gain;
      S.durum = "ok";
      S.sonNot = (C.pairs[a].not || "").trim();
      const bonusTxt = streakBonus > 0 ? ` (seri +${fmtNum(streakBonus)})` : "";
      S.bildiri = bitti() ? "" : `✓ Doğru eşleşme (+${fmtNum(gain)}${bonusTxt}). Sıra ${S.teams[S.turn].ad} grubunda.`;
    } else {
      audio.err();
      S.streak = 0;
      S.turn = (S.turn + 1) % S.teams.length;
      S.durum = "err";
      const hint = (C.pairs[a].not || C.pairs[b].not || "").trim();
      if (hint) S.sonNot = hint;
      S.bildiri = `✕ Eşleşmedi. Sıra ${S.teams[S.turn].ad} grubuna geçti.`;
      pendingShake = { solIdx: a, sagIdx: b };
    }
    kaydet();
    draw();
  }

  draw();
  startTimer();

  // Görselli kartların yüksek çözünürlüklü görsellerini arka planda yükle
  const imgIds = [...new Set(C.pairs.flatMap(p => [p.solImg, p.sagImg]).filter(Boolean))];
  if (imgIds.length) {
    Promise.all(imgIds.map(async qid => {
      try {
        const src = await soruGorselGetir(fb, uid, qid, C.depoRefs);
        if (src) imgMap.set(qid, src);
      } catch { }
    })).then(() => {
      if (!detached) draw();
    });
  }
}
