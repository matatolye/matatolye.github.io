// MatAtölye · Hafıza kartları: 3D çevirme, görselli kartlar, 5 sn ön izleme, ayarlanabilir süre, bonus çift, seri ve geri al.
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

export const CIFT_MAX = 8;
export const PUAN_SECENEK = [5, 10, 20];
export const KAPANMA_SECENEK = [
  { v: 1000, label: "1 sn (Hızlı)" },
  { v: 1500, label: "1,5 sn (Dengeli)" },
  { v: 2000, label: "2 sn (Rahat)" },
  { v: 3000, label: "3 sn (Yavaş)" }
];

const karistir = a => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function miniMemHTML() {
  return `<div class="gm-mini-mem" aria-hidden="true">
    <span>?</span><span class="open">2²</span><span>?</span><span>?</span>
    <span>?</span><span>?</span><span class="open">4</span><span>?</span>
  </div>`;
}

const cloneSnap = S => ({
  teams: S.teams.map(t => ({ ...t })),
  turn: S.turn,
  acik: S.acik.slice(),
  eslen: { ...S.eslen },
  streak: S.streak || 0,
  bildiri: S.bildiri || "",
  durum: S.durum || "",
  kayit: !!S.kayit
});

/** Hafıza listesi */
export async function hafizaView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Hafıza</h1>
        <p class="jp-page-sub">3D çevrilen kartlardaki metin veya görsel çiftlerini bul, bonus ve seri puanı topla.</p>
      </div>
      <a class="btn primary" href="#/hafiza/yeni">＋ Yeni hafıza oyunu</a>
    </div>
    <div id="hl" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "hafiza");
  } catch (e) {
    $("#hl").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#hl").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/hafiza.svg" alt="">
        <h2>Henüz hafıza oyunu yok</h2>
        <p>Kısa sayı, terim veya soru bankası görsellerinden çiftler ekleyip ilk hafıza oyununu oluştur.</p>
        <a class="btn primary" href="#/hafiza/yeni">İlk hafıza oyununu kur</a>
      </div>`;
      return;
    }

    $("#hl").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const pairCount = c.pairs?.length || 0;
      const bonusCount = (c.pairs || []).filter(p => p.bonus).length;
      const imgCount = (c.pairs || []).filter(p => p.solImg || p.sagImg).length;
      const parts = [`${pairCount} çift (${pairCount * 2} kart)`, `+${c.puan || 10} puan`];
      if (imgCount) parts.push(`${imgCount} görselli`);
      if (bonusCount) parts.push(`${bonusCount} bonus`);
      if (c.onIzleme) parts.push("5 sn ön izleme");
      return `<article class="jp-game-card">
        ${miniMemHTML()}
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız hafıza oyunu")}</h2>
          <div class="jp-meta">${E(parts.join(" · "))}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/hafiza/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/hafiza/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn" data-print="${E(c.id)}">A4 Yazdır</button>
            <button type="button" class="btn danger" data-del="${E(c.id)}" aria-label="${E(c.title || "Adsız hafıza oyunu")} oyununu sil">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-print]").forEach(btn => {
      btn.onclick = () => {
        const game = list.find(x => x.id === btn.dataset.print);
        if (game) printCardPairs({ title: game.title || "Hafıza", pairs: game.pairs || [] });
      };
    });

    view.querySelectorAll("[data-del]").forEach(btn => {
      btn.onclick = async () => {
        const game = list.find(x => x.id === btn.dataset.del);
        if (!game) return;
        const ok = await confirmGameDialog({
          title: "Oyunu sil",
          text: `"${game.title || "Adsız hafıza oyunu"}" kalıcı olarak silinecek.`,
          confirmLabel: "Sil",
          danger: true,
          root: view
        });
        if (!ok) return;
        run(btn, async () => {
          await fb.deleteComp(uid, game.id);
          list = list.filter(x => x.id !== game.id);
          toast("Hafıza oyunu silindi.");
          renderList();
        });
      };
    });
  }

  renderList();
}

/** Hafıza kurulum ekranı */
export async function hafizaBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;
  let C;
  try {
    C = id === "yeni"
      ? {
          tip: "hafiza",
          title: "",
          pairs: [{ sol: "", sag: "" }, { sol: "", sag: "" }, { sol: "", sag: "" }],
          puan: 10,
          combo: true,
          kapanmaSure: 1500,
          onIzleme: false
        }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "hafiza") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Hafıza oyunu bulunamadı.</p><a class="btn" href="#/hafiza">Hafıza listesine dön</a></div></div>`;
    return;
  }
  if (C.combo === undefined) C.combo = true;
  if (!C.kapanmaSure) C.kapanmaSure = 1500;
  if (C.onIzleme === undefined) C.onIzleme = false;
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
    const t = $("#ht"), p = $("#hp"), cb = $("#hCombo"), pv = $("#hPreview"), dl = $("#hDelay");
    if (t) C.title = t.value.trim().slice(0, 80);
    if (p) C.puan = +p.value;
    if (cb) C.combo = !!cb.checked;
    if (pv) C.onIzleme = !!pv.checked;
    if (dl) C.kapanmaSure = +dl.value || 1500;
    view.querySelectorAll("[data-hsol]").forEach(el => {
      const idx = +el.dataset.hsol;
      if (C.pairs[idx]) C.pairs[idx].sol = el.value.trim().slice(0, 60);
    });
    view.querySelectorAll("[data-hsag]").forEach(el => {
      const idx = +el.dataset.hsag;
      if (C.pairs[idx]) C.pairs[idx].sag = el.value.trim().slice(0, 60);
    });
    view.querySelectorAll("[data-hbonus]").forEach(el => {
      const idx = +el.dataset.hbonus;
      if (C.pairs[idx]) C.pairs[idx].bonus = !!el.checked;
    });
  }

  function sideEditorHTML(p, i, side, placeholder) {
    const imgId = p[`${side}Img`] || "";
    const thumb = imgId ? (thumbMap.get(imgId) || "") : "";
    const val = p[side] || "";
    return `<div class="gm-side-box">
      <div class="gm-side-row">
        <input data-h${side}="${i}" value="${E(val)}" maxlength="60" placeholder="${placeholder}">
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
          <a class="jp-back-link" href="#/hafiza">← Hafıza oyunları</a>
          <h1>${cid ? "Hafıza oyunu düzenle" : "Yeni hafıza oyunu"}</h1>
        </div>
        <div class="jp-builder-actions">
          <span class="jp-readiness ${rc === C.pairs.length && C.pairs.length >= 2 ? "ready" : ""}" id="gmReady">${rc} / ${C.pairs.length} çift hazır</span>
          ${cid ? `<a class="btn" href="#/hafiza/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="save">Kaydet</button>
        </div>
      </div>

      <div class="jp-settings-card">
        <label class="jp-field">Oyun başlığı
          <input id="ht" value="${E(C.title)}" maxlength="80" placeholder="Örn. Asal sayılar hafıza">
        </label>
        <label class="jp-field">Her eşleşme puanı
          <select id="hp">${PUAN_SECENEK.map(v => `<option value="${v}" ${+C.puan === v ? "selected" : ""}>+${v} puan</option>`).join("")}</select>
        </label>
        <div class="jp-settings-meta">
          <span class="mu sm" style="font-variant-numeric:tabular-nums">${C.pairs.length} / ${CIFT_MAX} çift (${C.pairs.length * 2} kart)</span>
          <button type="button" class="btn" id="hekle" ${C.pairs.length >= CIFT_MAX ? "disabled" : ""}>＋ Çift ekle</button>
        </div>
      </div>

      <div class="gm-builder-toggles">
        <label class="check"><input type="checkbox" id="hCombo" ${C.combo !== false ? "checked" : ""}> Seri bonusu (üst üste eşleşmede +5 artan)</label>
        <label class="check"><input type="checkbox" id="hPreview" ${C.onIzleme ? "checked" : ""}> Oyun başında 5 sn ön izleme</label>
        <label class="jp-field" style="flex-direction:row;align-items:center;gap:8px;min-width:auto">
          <span>Kapanma süresi</span>
          <select id="hDelay" style="width:auto;min-width:148px;margin:0">${KAPANMA_SECENEK.map(o => `<option value="${o.v}" ${+C.kapanmaSure === o.v ? "selected" : ""}>${o.label}</option>`).join("")}</select>
        </label>
      </div>

      <div class="gm-pair-list">
        ${C.pairs.map((p, i) => `<div class="gm-pair-card">
          <span class="gm-pair-idx">${i + 1}</span>
          ${sideEditorHTML(p, i, "sol", "Birinci kart (örn. 4)")}
          <span class="gm-pair-arrow" aria-hidden="true">↔</span>
          ${sideEditorHTML(p, i, "sag", "Eşi (örn. 2²)")}
          <button type="button" class="btn sm danger" data-hsil="${i}" ${C.pairs.length <= 2 ? "disabled" : ""}>Sil</button>
          <div class="gm-pair-extra">
            <label class="check" style="margin:0;min-height:34px;font-size:0.86rem;font-weight:600;color:#92400e">
              <input type="checkbox" data-hbonus="${i}" ${p.bonus ? "checked" : ""}> ★ Bonus çift (2× puan + sıra sende kalır)
            </label>
          </div>
        </div>`).join("")}
      </div>
      <p class="jp-builder-foot">Kısa ifadeler veya net soru görselleri sınıf tahtasında çok rahat okunur. İstersen bir veya birkaç çifti sürpriz Bonus çift (2× puan) yapabilirsin.</p>
    </div>`;

    view.querySelectorAll("[data-hsol],[data-hsag]").forEach(inp => {
      inp.oninput = () => {
        const idx = inp.dataset.hsol ?? inp.dataset.hsag;
        if (inp.dataset.hsol !== undefined) C.pairs[+idx].sol = inp.value;
        else C.pairs[+idx].sag = inp.value;
        updateReadiness();
      };
    });

    view.querySelectorAll("[data-hbonus]").forEach(cb => {
      cb.onchange = () => { C.pairs[+cb.dataset.hbonus].bonus = !!cb.checked; };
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

    view.querySelectorAll("[data-hsil]").forEach(b => b.onclick = () => { oku(); C.pairs.splice(+b.dataset.hsil, 1); draw(); });
    const e = $("#hekle");
    if (e) e.onclick = () => { oku(); if (C.pairs.length < CIFT_MAX) { C.pairs.push({ sol: "", sag: "" }); draw(); } };

    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.pairs.length < 2) return toast("En az 2 çift gerekli.", "err");
      if (C.pairs.some(p => !sideFilled(p, "sol") || !sideFilled(p, "sag"))) {
        return toast("Her çiftin iki kartında da metin veya görsel olmalı.", "err");
      }
      const cleanPairs = C.pairs.map(p => {
        const obj = { sol: (p.sol || "").trim().slice(0, 60), sag: (p.sag || "").trim().slice(0, 60) };
        if (p.solImg) obj.solImg = p.solImg;
        if (p.sagImg) obj.sagImg = p.sagImg;
        if (p.bonus) obj.bonus = true;
        return obj;
      });
      const usedIds = new Set(cleanPairs.flatMap(p => [p.solImg, p.sagImg]).filter(Boolean));
      const cleanDepoRefs = {};
      for (const [k, v] of Object.entries(C.depoRefs || {})) {
        if (usedIds.has(k) && v?.kaynak === "matatolye") cleanDepoRefs[k] = v;
      }
      cid = await fb.saveComp(uid, cid, {
        tip: "hafiza",
        title: C.title,
        pairs: cleanPairs,
        puan: C.puan,
        combo: C.combo !== false,
        kapanmaSure: +C.kapanmaSure || 1500,
        onIzleme: !!C.onIzleme,
        depoRefs: cleanDepoRefs
      });
      if (location.hash !== "#/hafiza/" + cid) history.replaceState(null, "", "#/hafiza/" + cid);
      toast("Hafıza oyunu kaydedildi.");
      draw();
    });
  }

  draw();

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

/** Hafıza canlı sınıf tahtası */
export async function hafizaTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  let zamanlayici = null;
  let previewTimer = null;
  let matchPopTimer = null;
  let closeSoundTimer = null;
  let previewLeft = 0;
  let detached = false;

  document.body.classList.add("jp-live");
  onDetach(view, () => {
    detached = true;
    clearTimeout(zamanlayici);
    clearInterval(previewTimer);
    clearTimeout(matchPopTimer);
    clearTimeout(closeSoundTimer);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Oyun hazırlanıyor…</p></div>`;
  let C;
  try {
    C = await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/hafiza">Geri dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "hafiza") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Hafıza oyunu bulunamadı.</p><a class="jp-btn gold" href="#/hafiza">Geri dön</a></div></div>`;
    return;
  }

  const KEY = "hafiza_" + id;
  const audio = createGameAudio();
  const comboOn = C.combo !== false;
  const closeDelay = Math.max(600, Math.min(4000, Number(C.kapanmaSure) || 1200));
  const basePuan = Number(C.puan) || 10;

  const imgMap = new Map();
  const undoStack = [];
  let victoryShown = false;

  const deste = () => karistir(C.pairs.flatMap((p, i) => [
    { p: i, m: p.sol || "", img: p.solImg || "" },
    { p: i, m: p.sag || "", img: p.sagImg || "" }
  ]));

  const yeni = () => ({
    teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }],
    turn: 0,
    deck: deste(),
    acik: [],
    eslen: {},
    streak: 0,
    bildiri: "",
    durum: "",
    onIzlemeDone: false,
    kayit: false
  });

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.deck?.length !== C.pairs.length * 2) S = yeni();
  if (!Array.isArray(S.teams) || S.teams.length < 2) S.teams = yeni().teams;
  if (typeof S.streak !== "number") S.streak = 0;

  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  kaydet();

  const matchedCount = () => Object.keys(S.eslen).length;
  const bitti = () => matchedCount() === C.pairs.length;

  function pushUndo() {
    undoStack.push(cloneSnap(S));
    if (undoStack.length > 30) undoStack.shift();
  }

  function clearTimers() {
    clearTimeout(zamanlayici); zamanlayici = null;
    clearInterval(previewTimer); previewTimer = null;
    clearTimeout(matchPopTimer); matchPopTimer = null;
    clearTimeout(closeSoundTimer); closeSoundTimer = null;
    previewLeft = 0;
  }

  function cardFrontHTML(k) {
    const imgId = k.img || "";
    const text = (k.m || "").trim();
    const isBonus = !!C.pairs[k.p]?.bonus;
    const parts = [];
    if (imgId) {
      const src = imgMap.get(imgId);
      if (src) parts.push(`<img src="${E(src)}" alt="${E(text || "Kart görseli")}">`);
      else parts.push(`<span class="mu" data-hf-ph="${E(imgId)}" style="font-size:0.78rem">Yükleniyor…</span>`);
    }
    if (text) parts.push(`<span>${E(text)}</span>`);
    if (isBonus) parts.push(`<span class="hf-bonus-label">★ Bonus 2×</span>`);
    return parts.join("");
  }

  function showVictory() {
    resultsPodiumModal({
      title: `${C.title || "Hafıza"} sonuçları`,
      teams: S.teams,
      backHref: "#/hafiza",
      backLabel: "Hafıza listesi",
      root: view,
      onReplay: replayGame
    });
  }

  function replayGame() {
    clearTimers();
    undoStack.length = 0;
    S = yeni();
    victoryShown = false;
    kaydet();
    renderShell();
    if (C.onIzleme) startPreview();
  }

  function startPreview() {
    if (bitti() || previewLeft > 0) return;
    clearTimeout(zamanlayici); zamanlayici = null;
    S.onIzlemeDone = true;
    S.acik = [];
    previewLeft = 5;
    kaydet();
    syncUI();
    audio.cardFlip();
    clearInterval(previewTimer);
    previewTimer = setInterval(() => {
      if (detached) return clearInterval(previewTimer);
      previewLeft -= 1;
      if (previewLeft <= 0) {
        clearInterval(previewTimer);
        previewTimer = null;
        previewLeft = 0;
        audio.cardClose();
      } else if (previewLeft <= 2) {
        audio.tick();
      }
      syncUI();
    }, 1000);
  }

  function renderTeamsHTML() {
    return `${S.teams.map((t, i) => `<button type="button" class="jp-team ${i === S.turn ? "is-turn" : ""}" data-t="${i}" title="Düzenlemek için dokun">
      <div class="jp-team-top">
        <span class="jp-team-name">${E(t.ad)}</span>
        <span class="hf-team-badges" style="display:flex;align-items:center;gap:6px">
          ${i === S.turn && comboOn && S.streak >= 2 ? `<span class="gm-streak-tag">${S.streak}× seri</span>` : ""}
          ${i === S.turn ? `<span class="jp-team-turn-label">Sıra</span>` : ""}
        </span>
      </div>
      <div class="jp-team-score ${t.puan < 0 ? "neg" : ""}">${fmtNum(t.puan)}</div>
    </button>`).join("")}
    ${S.teams.length < 8 ? `<button type="button" class="jp-team-add" id="gekle">＋ Grup</button>` : ""}`;
  }

  function bindTeams() {
    view.querySelectorAll(".jp-team").forEach(b => b.onclick = () => {
      const idx = +b.dataset.t;
      editTeamDialog({
        teams: S.teams,
        index: idx,
        turnIndex: S.turn,
        root: view,
        onSave: (name, delta) => { pushUndo(); S.teams[idx].ad = name; S.teams[idx].puan += delta; kaydet(); syncUI(true); },
        onSetTurn: i => { pushUndo(); S.turn = i; S.streak = 0; kaydet(); syncUI(true); },
        onDelete: i => { pushUndo(); S.teams.splice(i, 1); S.turn = Math.min(S.turn, S.teams.length - 1); S.streak = 0; kaydet(); syncUI(true); }
      });
    });
    const addBtn = $("#gekle");
    if (addBtn) addBtn.onclick = () => { pushUndo(); S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); syncUI(true); };
  }

  /** Sadece sınıfları ve metinleri güncelleyerek 3D çevirme animasyonunu korur */
  function syncUI(rebuildTeams = false) {
    const done = bitti();
    if (done && !S.kayit) {
      S.kayit = true;
      kaydet();
      tahtaSonucu(fb, uid, "Hafıza", C.title, S.teams);
    }

    const meta = $("#hfMeta");
    if (meta) {
      const parts = [`${matchedCount()} / ${C.pairs.length} çift`, `Eşleşme +${fmtNum(basePuan)} puan`];
      if (comboOn) parts.push("Seri bonusu açık");
      meta.textContent = parts.join(" · ");
    }

    const undoBtn = $("#gmUndo");
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;

    const pvBtn = $("#gmPreviewBtn");
    if (pvBtn) pvBtn.disabled = done || previewLeft > 0 || S.acik.length >= 2;

    const pvBar = $("#gmPreviewBar");
    if (pvBar) {
      if (previewLeft > 0) {
        pvBar.hidden = false;
        pvBar.textContent = `Kartlar kapanıyor: ${previewLeft} sn…`;
      } else {
        pvBar.hidden = true;
      }
    }

    const soundBtn = $("#gmSound");
    if (soundBtn) {
      soundBtn.textContent = audio.isMuted() ? "Sessiz" : "Ses açık";
      soundBtn.classList.toggle("is-active", !audio.isMuted());
    }

    const fullBtn = $("#gmFull");
    if (fullBtn) fullBtn.textContent = document.fullscreenElement ? "Pencereden çık" : "Tam ekran";

    const teamsWrap = $("#hfTeams");
    if (teamsWrap) {
      if (rebuildTeams) {
        teamsWrap.innerHTML = renderTeamsHTML();
        bindTeams();
      } else {
        const cards = teamsWrap.querySelectorAll(".jp-team");
        if (cards.length !== S.teams.length) {
          teamsWrap.innerHTML = renderTeamsHTML();
          bindTeams();
        } else {
          S.teams.forEach((t, i) => {
            const c = cards[i];
            c.classList.toggle("is-turn", i === S.turn);
            const nameEl = c.querySelector(".jp-team-name");
            if (nameEl) nameEl.textContent = t.ad;
            const scoreEl = c.querySelector(".jp-team-score");
            if (scoreEl) {
              scoreEl.textContent = fmtNum(t.puan);
              scoreEl.classList.toggle("neg", t.puan < 0);
            }
            const badges = c.querySelector(".hf-team-badges");
            if (badges) {
              badges.innerHTML = `${i === S.turn && comboOn && S.streak >= 2 ? `<span class="gm-streak-tag">${S.streak}× seri</span>` : ""}${i === S.turn ? `<span class="jp-team-turn-label">Sıra</span>` : ""}`;
            }
          });
        }
      }
    }

    const note = $("#hfNote");
    if (note) {
      note.classList.toggle("is-ok", S.durum === "ok");
      note.classList.toggle("is-err", S.durum === "err");
      note.innerHTML = `<span>${done ? "Tüm çiftler bulundu!" : previewLeft > 0 ? "Ön izleme açık — kartların yerini aklında tut!" : `Sıra: <strong>${E(S.teams[S.turn].ad)}</strong> · İki kart aç.`}</span>${S.bildiri ? `<span>${E(S.bildiri)}</span>` : ""}`;
    }

    view.querySelectorAll(".hf-card").forEach(btn => {
      const i = +btn.dataset.i;
      const k = S.deck[i];
      if (!k) return;
      const matched = S.eslen[k.p] !== undefined;
      const flipped = matched || previewLeft > 0 || S.acik.includes(i);
      const isBonus = !!C.pairs[k.p]?.bonus;
      btn.classList.toggle("is-matched", matched);
      btn.classList.toggle("is-flipped", flipped && !matched);
      btn.classList.toggle("is-bonus", isBonus && (flipped || matched));
      btn.disabled = matched || previewLeft > 0 || S.acik.length >= 2;
      btn.setAttribute("aria-label", flipped ? (k.m || "Görselli kart") : `Kapalı kart ${i + 1}`);
    });

    const completeBar = $("#hfComplete");
    if (completeBar) completeBar.hidden = !done;

    if (done && !victoryShown) {
      victoryShown = true;
      audio.fanfare();
      showVictory();
    }
  }

  function renderShell() {
    const isFull = !!document.fullscreenElement;
    const compact = S.deck.length === 6;

    view.innerHTML = `<div class="jp-stage" id="hafStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/hafiza" class="jp-hud-back">← Geri dön</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Hafıza")}</h1>
            <div class="jp-hud-meta" id="hfMeta"></div>
          </div>
        </div>
        <div class="jp-hud-controls">
          <button type="button" class="jp-ctrl" id="gmPreviewBtn">5 sn ön izleme</button>
          <button type="button" class="jp-ctrl" id="gmUndo" ${undoStack.length ? "" : "disabled"}>Geri al</button>
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="gmSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="gmFull">${isFull ? "Pencereden çık" : "Tam ekran"}</button>
          <button type="button" class="jp-ctrl" id="sifirla">Sıfırla</button>
        </div>
      </header>

      <section class="jp-teams" id="hfTeams" aria-label="Grup puanları">
        ${S.teams.map((t, i) => `<button type="button" class="jp-team ${i === S.turn ? "is-turn" : ""}" data-t="${i}" title="Düzenlemek için dokun">
          <div class="jp-team-top">
            <span class="jp-team-name">${E(t.ad)}</span>
            <span class="hf-team-badges" style="display:flex;align-items:center;gap:6px">
              ${i === S.turn && comboOn && S.streak >= 2 ? `<span class="gm-streak-tag">${S.streak}× seri</span>` : ""}
              ${i === S.turn ? `<span class="jp-team-turn-label">Sıra</span>` : ""}
            </span>
          </div>
          <div class="jp-team-score ${t.puan < 0 ? "neg" : ""}">${fmtNum(t.puan)}</div>
        </button>`).join("")}
        ${S.teams.length < 8 ? `<button type="button" class="jp-team-add" id="gekle">＋ Grup</button>` : ""}
      </section>

      <div class="gm-preview-bar" id="gmPreviewBar" hidden></div>

      <div class="gm-stage-note" id="hfNote"></div>

      <div class="gm-mem-grid ${compact ? "is-compact-grid" : ""}" id="hfGrid">
        ${S.deck.map((k, i) => `<button type="button" class="hf-card" data-i="${i}" aria-label="Kapalı kart ${i + 1}">
          <div class="hf-inner">
            <div class="hf-face hf-back">?</div>
            <div class="hf-face hf-front">${cardFrontHTML(k)}</div>
          </div>
        </button>`).join("")}
      </div>

      <div class="jp-complete-bar" id="hfComplete" hidden>
        <p>Tüm çiftler bulundu. Sonuçlar kaydedildi.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="jp-btn gold" id="gmShowResults">Sonuçları göster</button>
          <button type="button" class="jp-btn subtle" id="gmReplay">Tekrar oyna</button>
        </div>
      </div>
    </div>`;

    view.querySelectorAll(".hf-card").forEach(b => b.onclick = () => tikla(+b.dataset.i));
    bindTeams();

    $("#gmPreviewBtn").onclick = startPreview;
    $("#gmUndo").onclick = () => {
      if (!undoStack.length) return;
      clearTimers();
      const snap = undoStack.pop();
      Object.assign(S, snap);
      kaydet();
      syncUI(true);
    };
    $("#gmSound").onclick = () => { audio.toggleMute(); syncUI(); };
    $("#gmFull").onclick = async () => { await toggleStageFullscreen($("#hafStage"), toast); syncUI(); };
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
    $("#gmShowResults").onclick = showVictory;
    $("#gmReplay").onclick = replayGame;

    syncUI(false);

    if (S.acik.length === 2 && !zamanlayici) {
      zamanlayici = setTimeout(() => { zamanlayici = null; sonuc(); }, closeDelay);
    }
  }

  function tikla(i) {
    if (previewLeft > 0) return;
    if (S.acik.includes(i) || S.acik.length >= 2) return;
    const k = S.deck[i];
    if (!k || S.eslen[k.p] !== undefined) return;
    S.bildiri = "";
    S.durum = "";
    audio.cardFlip();
    S.acik.push(i);
    kaydet();
    syncUI();
    if (S.acik.length === 2 && !zamanlayici) {
      zamanlayici = setTimeout(() => { zamanlayici = null; sonuc(); }, closeDelay);
    }
  }

  function sonuc() {
    if (S.acik.length !== 2) return;
    pushUndo();
    const pairIndices = [...S.acik];
    const [a, b] = pairIndices.map(i => S.deck[i]);
    let matchedPop = false;
    S.acik = [];
    if (a.p === b.p) {
      matchedPop = true;
      const isBonus = !!C.pairs[a.p]?.bonus;
      const pts = isBonus ? basePuan * 2 : basePuan;
      const streakBonus = comboOn ? S.streak * 5 : 0;
      const gain = pts + streakBonus;
      S.streak = (S.streak || 0) + 1;
      S.eslen[a.p] = true;
      S.teams[S.turn].puan += gain;
      S.durum = "ok";
      if (isBonus) audio.bonus();
      else audio.streak(S.streak);
      const extra = [isBonus ? "Bonus 2×" : "", streakBonus > 0 ? `seri +${fmtNum(streakBonus)}` : ""].filter(Boolean).join(", ");
      S.bildiri = bitti() ? "" : `✓ Eşleşti (+${fmtNum(gain)}${extra ? ` · ${extra}` : ""}). Sıra ${S.teams[S.turn].ad} grubunda.`;
    } else {
      audio.err();
      clearTimeout(closeSoundTimer);
      closeSoundTimer = setTimeout(() => { if (!detached) audio.cardClose(); }, 280);
      S.streak = 0;
      S.turn = (S.turn + 1) % S.teams.length;
      S.durum = "err";
      S.bildiri = `✕ Eşleşmedi. Sıra ${S.teams[S.turn].ad} grubuna geçti.`;
    }
    kaydet();
    syncUI();
    if (matchedPop) {
      const els = pairIndices.map(i => view.querySelector(`.hf-card[data-i="${i}"]`)).filter(Boolean);
      els.forEach(el => el.classList.add("is-just-matched"));
      clearTimeout(matchPopTimer);
      matchPopTimer = setTimeout(() => {
        els.forEach(el => el.classList.remove("is-just-matched"));
      }, 640);
    }
  }

  renderShell();

  if (C.onIzleme && !S.onIzlemeDone && matchedCount() === 0 && S.acik.length === 0) {
    startPreview();
  }

  // Kart görsellerini arka planda yükleyip DOM içindeki yüzleri güncelle
  const imgIds = [...new Set(C.pairs.flatMap(p => [p.solImg, p.sagImg]).filter(Boolean))];
  if (imgIds.length) {
    Promise.all(imgIds.map(async qid => {
      try {
        const src = await soruGorselGetir(fb, uid, qid, C.depoRefs);
        if (src) imgMap.set(qid, src);
      } catch { }
    })).then(() => {
      if (detached) return;
      view.querySelectorAll(".hf-card").forEach(btn => {
        const k = S.deck[+btn.dataset.i];
        const front = btn.querySelector(".hf-front");
        if (k && front) front.innerHTML = cardFrontHTML(k);
      });
    });
  }
}
