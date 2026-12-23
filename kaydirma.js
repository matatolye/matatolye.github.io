// MatAtölye · Doğru mu, Yanlış mı? (kaydırma): seri bonusu, görselli kartlar, ilerleme şeridi, duraklatma, klavye ve geri al.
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
import { soruReferansiOlustur, depoReferanslariniCoz, soruGorselGetir } from "./soru-kaynak.js";

export const KART_MAX = 20;
export const SURE_SECENEK = [10, 15, 20, 30, 45, 60];
export const PUAN_SECENEK = [5, 10, 20];

const karistir = a => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function miniSwipeHTML() {
  return `<div class="gm-mini-swipe" aria-hidden="true">
    <span class="gm-mini-side no">✕</span>
    <span class="gm-mini-card">D / Y</span>
    <span class="gm-mini-side ok">✓</span>
  </div>`;
}

const cloneSnap = S => ({
  teams: S.teams.map(t => ({ ...t })),
  i: S.i,
  grup: S.grup,
  acik: !!S.acik,
  hist: S.hist.map(h => (h ? { ...h } : null)),
  streak: S.streak || 0,
  lastGain: S.lastGain || 0,
  lastExtra: S.lastExtra || "",
  kayit: !!S.kayit
});

/** Kaydırma listesi */
export async function kaydirmaView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Doğru mu, Yanlış mı?</h1>
        <p class="jp-page-sub">Süre dolmadan ifadeleri ve görselleri kaydır; seri ve hız bonusuyla sınıfta yarış.</p>
      </div>
      <a class="btn primary" href="#/kaydirma/yeni">＋ Yeni kart oyunu</a>
    </div>
    <div id="kl" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "kaydirma");
  } catch (e) {
    $("#kl").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#kl").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/kaydirma.svg" alt="">
        <h2>Henüz kart oyunu yok</h2>
        <p>Doğru/yanlış ifadelerini, isteğe bağlı görselleri ve kısa açıklamalarını yazıp ilk desteni oluştur.</p>
        <a class="btn primary" href="#/kaydirma/yeni">İlk kart oyununu kur</a>
      </div>`;
      return;
    }

    $("#kl").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const count = c.kartlar?.length || 0;
      const imgCount = (c.kartlar || []).filter(k => k.img).length;
      const parts = [`${count} kart`, `Doğru +${c.puan || 10} puan`];
      if (imgCount) parts.push(`${imgCount} görselli`);
      if (c.combo !== false) parts.push("Seri bonusu");
      if (c.hizBonus) parts.push("Hız bonusu");
      return `<article class="jp-game-card">
        ${miniSwipeHTML()}
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız oyun")}</h2>
          <div class="jp-meta">${E(parts.join(" · "))}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/kaydirma/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/kaydirma/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn danger" data-del="${E(c.id)}" aria-label="${E(c.title || "Adsız oyun")} oyununu sil">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-del]").forEach(btn => {
      btn.onclick = async () => {
        const game = list.find(x => x.id === btn.dataset.del);
        if (!game) return;
        const ok = await confirmGameDialog({
          title: "Oyunu sil",
          text: `"${game.title || "Adsız oyun"}" kalıcı olarak silinecek.`,
          confirmLabel: "Sil",
          danger: true,
          root: view
        });
        if (!ok) return;
        run(btn, async () => {
          await fb.deleteComp(uid, game.id);
          list = list.filter(x => x.id !== game.id);
          toast("Kart oyunu silindi.");
          renderList();
        });
      };
    });
  }

  renderList();
}

/** Kurulum ekranı */
export async function kaydirmaBuilder(ctx, id) {
  const { view, $, E, toast, run, fb, uid, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;
  let C;
  try {
    C = id === "yeni"
      ? {
          tip: "kaydirma",
          title: "",
          puan: 10,
          combo: true,
          hizBonus: false,
          kartlar: [1, 2, 3].map(() => ({ metin: "", dogru: true, aciklama: "", sure: 20 }))
        }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "kaydirma") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Kart oyunu bulunamadı.</p><a class="btn" href="#/kaydirma">Oyun listesine dön</a></div></div>`;
    return;
  }
  if (C.combo === undefined) C.combo = true;
  if (C.hizBonus === undefined) C.hizBonus = false;
  if (!C.depoRefs || typeof C.depoRefs !== "object") C.depoRefs = {};

  let cid = id === "yeni" ? null : id;
  let detached = false;
  onDetach(view, () => { detached = true; });

  const thumbMap = new Map();
  const cardFilled = k => !!((k.metin || "").trim() || k.img);
  const readyCount = () => C.kartlar.filter(cardFilled).length;

  function updateReadiness() {
    const el = $("#gmReady");
    if (!el) return;
    const rc = readyCount();
    el.classList.toggle("ready", rc === C.kartlar.length && C.kartlar.length >= 3);
    el.textContent = `${rc} / ${C.kartlar.length} kart hazır`;
  }

  function oku() {
    const t = $("#kt"), p = $("#kp"), cb = $("#kCombo"), hz = $("#kHiz");
    if (t) C.title = t.value.trim().slice(0, 80);
    if (p) C.puan = +p.value;
    if (cb) C.combo = !!cb.checked;
    if (hz) C.hizBonus = !!hz.checked;
    view.querySelectorAll("[data-m]").forEach(el => {
      const i = +el.dataset.m;
      const d = view.querySelector(`[data-d="${i}"]`);
      const a = view.querySelector(`[data-a="${i}"]`);
      const s = view.querySelector(`[data-s="${i}"]`);
      if (!C.kartlar[i]) return;
      C.kartlar[i].metin = el.value.trim().slice(0, 200);
      if (d) C.kartlar[i].dogru = d.value === "d";
      if (a) C.kartlar[i].aciklama = a.value.trim().slice(0, 200);
      if (s) C.kartlar[i].sure = +s.value || 20;
    });
  }

  function draw() {
    const rc = readyCount();
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/kaydirma">← Doğru mu, Yanlış mı? oyunları</a>
          <h1>${cid ? "Kart oyunu düzenle" : "Yeni kart oyunu"}</h1>
        </div>
        <div class="jp-builder-actions">
          <span class="jp-readiness ${rc === C.kartlar.length && C.kartlar.length >= 3 ? "ready" : ""}" id="gmReady">${rc} / ${C.kartlar.length} kart hazır</span>
          ${cid ? `<a class="btn" href="#/kaydirma/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="save">Kaydet</button>
        </div>
      </div>

      <div class="jp-settings-card">
        <label class="jp-field">Oyun başlığı
          <input id="kt" value="${E(C.title)}" maxlength="80" placeholder="Örn. Kesir işlemleri doğru-yanlış">
        </label>
        <label class="jp-field">Her doğru cevap
          <select id="kp">${PUAN_SECENEK.map(v => `<option value="${v}" ${+C.puan === v ? "selected" : ""}>+${v} puan</option>`).join("")}</select>
        </label>
        <div class="jp-settings-meta">
          <span class="mu sm" style="font-variant-numeric:tabular-nums">${C.kartlar.length} / ${KART_MAX} kart</span>
          <button type="button" class="btn" id="ekle" ${C.kartlar.length >= KART_MAX ? "disabled" : ""}>＋ Kart ekle</button>
        </div>
      </div>

      <div class="gm-builder-toggles">
        <label class="check"><input type="checkbox" id="kCombo" ${C.combo !== false ? "checked" : ""}> Seri bonusu (üst üste doğruda +5 artan)</label>
        <label class="check"><input type="checkbox" id="kHiz" ${C.hizBonus ? "checked" : ""}> Hız bonusu (sürenin ilk yarısında +5)</label>
      </div>

      <div class="gm-pair-list">
        ${C.kartlar.map((k, i) => {
          const thumb = k.img ? (thumbMap.get(k.img) || "") : "";
          return `<div class="gm-swipe-card-edit">
            <div class="gm-swipe-card-head">
              <span class="jp-col-index" style="color:#0e1a33">Kart ${i + 1}</span>
              <div style="display:flex;gap:8px;align-items:center">
                <button type="button" class="gm-img-btn" style="min-height:36px;padding:0 10px" data-pick="${i}">${k.img ? "Görseli değiştir" : "Görsel ekle"}</button>
                <button type="button" class="btn sm danger" data-sil="${i}" ${C.kartlar.length <= 3 ? "disabled" : ""}>Sil</button>
              </div>
            </div>
            ${k.img ? `<div class="gm-img-chip">
              ${thumb ? `<img src="${E(thumb)}" alt="Kart görseli">` : `<span class="mu">Görsel</span>`}
              <span>Soru bankası görseli</span>
              <button type="button" class="btn sm danger" data-clr="${i}" aria-label="Görseli kaldır">×</button>
            </div>` : ""}
            <textarea data-m="${i}" maxlength="200" rows="2" placeholder="İfade (örn. (-3)² = -9)">${E(k.metin || "")}</textarea>
            <div class="gm-swipe-card-meta">
              <select data-d="${i}">
                <option value="d" ${k.dogru ? "selected" : ""}>Doğru</option>
                <option value="y" ${k.dogru ? "" : "selected"}>Yanlış</option>
              </select>
              <input data-a="${i}" value="${E(k.aciklama || "")}" maxlength="200" placeholder="Açıklama (cevap açılınca görünür)">
              <select data-s="${i}">${SURE_SECENEK.map(v => `<option value="${v}" ${+k.sure === v ? "selected" : ""}>${v} sn</option>`).join("")}</select>
            </div>
          </div>`;
        }).join("")}
      </div>
      <p class="jp-builder-foot">Süre dolunca cevap verilmeyen kartlar kapanır ve puan verilmez. En az 3 kart gereklidir; istersen metinle birlikte soru bankası görseli de ekleyebilirsin.</p>
    </div>`;

    view.querySelectorAll("[data-m]").forEach(el => {
      el.oninput = () => { C.kartlar[+el.dataset.m].metin = el.value; updateReadiness(); };
    });
    view.querySelectorAll("[data-pick]").forEach(btn => {
      btn.onclick = () => {
        oku();
        const idx = +btn.dataset.pick;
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
            C.kartlar[idx].img = q.id;
            draw();
          }
        });
      };
    });
    view.querySelectorAll("[data-clr]").forEach(btn => {
      btn.onclick = () => {
        oku();
        delete C.kartlar[+btn.dataset.clr].img;
        draw();
      };
    });
    view.querySelectorAll("[data-sil]").forEach(b => b.onclick = () => { oku(); C.kartlar.splice(+b.dataset.sil, 1); draw(); });
    const e = $("#ekle");
    if (e) e.onclick = () => { oku(); if (C.kartlar.length < KART_MAX) { C.kartlar.push({ metin: "", dogru: true, aciklama: "", sure: 20 }); draw(); } };

    $("#save").onclick = () => run($("#save"), async () => {
      oku();
      if (!C.title) return toast("Başlık yaz.", "err");
      if (C.kartlar.length < 3) return toast("En az 3 kart gerekli.", "err");
      if (C.kartlar.some(k => !cardFilled(k))) return toast("Her kartta ifade veya görsel olmalı.", "err");
      const cleanCards = C.kartlar.map(k => {
        const obj = {
          metin: (k.metin || "").trim().slice(0, 200),
          dogru: !!k.dogru,
          aciklama: (k.aciklama || "").trim().slice(0, 200),
          sure: +k.sure || 20
        };
        if (k.img) obj.img = k.img;
        return obj;
      });
      const usedIds = new Set(cleanCards.map(k => k.img).filter(Boolean));
      const cleanDepoRefs = {};
      for (const [k, v] of Object.entries(C.depoRefs || {})) {
        if (usedIds.has(k) && v?.kaynak === "matatolye") cleanDepoRefs[k] = v;
      }
      cid = await fb.saveComp(uid, cid, {
        tip: "kaydirma",
        title: C.title,
        kartlar: cleanCards,
        puan: C.puan,
        combo: C.combo !== false,
        hizBonus: !!C.hizBonus,
        depoRefs: cleanDepoRefs
      });
      if (location.hash !== "#/kaydirma/" + cid) history.replaceState(null, "", "#/kaydirma/" + cid);
      toast("Kart oyunu kaydedildi.");
      draw();
    });
  }

  draw();

  if (C.kartlar.some(k => k.img)) {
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

/** Doğru mu, Yanlış mı? canlı sınıf tahtası */
export async function kaydirmaTahta(ctx, id) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  let tm = null;
  let paused = false;
  let pausedLeftMs = 0;
  let detached = false;
  let lastTickSec = -1;

  const onKeyDown = e => {
    if (detached || document.querySelector(".jp-modal-backdrop")) return;
    if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
    if (bitti()) return;
    if (e.key === "ArrowLeft" && !S.acik) { e.preventDefault(); cevapla("y"); }
    else if (e.key === "ArrowRight" && !S.acik) { e.preventDefault(); cevapla("d"); }
    else if (e.key === "ArrowUp" && !S.acik) { e.preventDefault(); cevapla("e"); }
    else if ((e.key === " " || e.key === "Enter") && S.acik) { e.preventDefault(); sonraki(); }
    else if ((e.key === "p" || e.key === "P") && !S.acik) { e.preventDefault(); togglePause(); }
  };

  let sfxTimer = null;
  let justDealt = true;
  let justRevealed = false;

  document.body.classList.add("jp-live");
  document.addEventListener("keydown", onKeyDown);
  onDetach(view, () => {
    detached = true;
    clearInterval(tm);
    clearTimeout(sfxTimer);
    document.removeEventListener("keydown", onKeyDown);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Oyun hazırlanıyor…</p></div>`;
  let C;
  try {
    C = await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/kaydirma">Geri dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "kaydirma") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Kart oyunu bulunamadı.</p><a class="jp-btn gold" href="#/kaydirma">Geri dön</a></div></div>`;
    return;
  }

  const KEY = "kay_" + id;
  const audio = createGameAudio();
  const comboOn = C.combo !== false;
  const hizOn = !!C.hizBonus;
  const basePuan = Number(C.puan) || 10;

  const imgMap = new Map();
  const undoStack = [];

  const yeni = () => ({
    v: 2,
    teams: [{ ad: "Grup 1", puan: 0 }, { ad: "Grup 2", puan: 0 }],
    sira: karistir(C.kartlar.map((_, i) => i)),
    i: 0,
    grup: 0,
    acik: false,
    bitis: 0,
    hist: [],
    streak: 0,
    lastGain: 0,
    lastExtra: "",
    kayit: false
  });

  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
  if (!S || S.v !== 2 || S.sira?.length !== C.kartlar.length) S = yeni();
  if (!Array.isArray(S.teams) || S.teams.length < 2) S.teams = yeni().teams;
  if (typeof S.streak !== "number") S.streak = 0;

  const kaydet = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
  const bitti = () => S.i >= S.sira.length;
  const kart = () => C.kartlar[S.sira[S.i]];
  if (!S.acik && !bitti() && !S.bitis) S.bitis = Date.now() + (+kart().sure || 20) * 1000;
  kaydet();

  let victoryShown = false;

  function pushUndo() {
    undoStack.push(cloneSnap(S));
    if (undoStack.length > 30) undoStack.shift();
  }

  function togglePause() {
    if (S.acik || bitti()) return;
    if (!paused) {
      paused = true;
      pausedLeftMs = Math.max(1000, S.bitis - Date.now());
      clearInterval(tm);
    } else {
      paused = false;
      S.bitis = Date.now() + pausedLeftMs;
      kaydet();
    }
    draw();
  }

  function cevapla(v) {
    if (S.acik || bitti()) return;
    clearInterval(tm);
    clearTimeout(sfxTimer);
    pushUndo();
    const k = kart();
    const fullMs = (+k.sure || 20) * 1000;
    const leftMs = paused ? pausedLeftMs : Math.max(0, S.bitis - Date.now());
    paused = false;

    S.acik = true;
    justRevealed = true;
    justDealt = false;
    S.lastGain = 0;
    S.lastExtra = "";
    S.hist[S.i] = { d: k.dogru, v, g: S.grup };
    const t = S.teams[S.grup];

    if (v === "d" || v === "y" || v === "e") {
      audio.whoosh(v === "y" ? "left" : v === "e" ? "up" : "right");
    } else {
      audio.timeout();
    }

    if (t && (v === "d" || v === "y") && (v === "d") === k.dogru) {
      const streakBonus = comboOn ? (S.streak || 0) * 5 : 0;
      const speedBonus = hizOn && leftMs > fullMs / 2 ? 5 : 0;
      const gain = basePuan + streakBonus + speedBonus;
      S.streak = (S.streak || 0) + 1;
      const lvl = S.streak;
      t.puan += gain;
      S.lastGain = gain;
      S.lastExtra = [streakBonus > 0 ? `seri +${streakBonus}` : "", speedBonus > 0 ? `hız +${speedBonus}` : ""].filter(Boolean).join(", ");
      sfxTimer = setTimeout(() => { if (!detached) audio.streak(lvl); }, 95);
    } else {
      S.streak = 0;
      if (v === "d" || v === "y") {
        sfxTimer = setTimeout(() => { if (!detached) audio.err(); }, 95);
      }
    }
    kaydet();
    draw();
  }

  function sonraki() {
    clearTimeout(sfxTimer);
    paused = false;
    lastTickSec = -1;
    S.i++;
    S.acik = false;
    justDealt = true;
    justRevealed = false;
    S.grup = (S.grup + 1) % S.teams.length;
    S.bitis = bitti() ? 0 : Date.now() + (+kart().sure || 20) * 1000;
    if (!bitti()) audio.cardFlip();
    kaydet();
    draw();
  }

  function tik() {
    if (S.acik || bitti() || paused) return;
    const g = () => {
      const el = $("#sayac");
      if (!el) return clearInterval(tm);
      const kalan = Math.max(0, Math.ceil((S.bitis - Date.now()) / 1000));
      el.textContent = `${kalan} sn`;
      el.classList.toggle("is-low", kalan <= 5);
      if (kalan <= 3 && kalan > 0 && kalan !== lastTickSec) { lastTickSec = kalan; audio.tick(); }
      if (kalan <= 0) { clearInterval(tm); cevapla(null); }
    };
    clearInterval(tm);
    g();
    if (!S.acik && !paused) tm = setInterval(g, 250);
  }

  function bindKart() {
    const el = $("#kart");
    if (!el || S.acik || paused) return;
    let x0 = null, y0 = null;
    el.onpointerdown = e => { x0 = e.clientX; y0 = e.clientY; el.setPointerCapture(e.pointerId); el.style.transition = "none"; };
    el.onpointermove = e => {
      if (x0 === null) return;
      const dx = e.clientX - x0, dy = Math.min(0, e.clientY - y0);
      el.style.transform = `translate3d(${dx}px, ${dy}px, 18px) rotateY(${(dx / 18).toFixed(1)}deg) rotateX(${(-dy / 22).toFixed(1)}deg) rotateZ(${(dx / 38).toFixed(1)}deg)`;
    };
    const bitir = e => {
      if (x0 === null) return;
      const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (dy < -110 && -dy > Math.abs(dx)) return cevapla("e");
      if (dx > 110 && dx > Math.abs(dy)) return cevapla("d");
      if (dx < -110 && -dx > Math.abs(dy)) return cevapla("y");
      el.style.transition = "";
      el.style.transform = "";
    };
    el.onpointerup = bitir;
    el.onpointercancel = () => { x0 = null; el.style.transition = ""; el.style.transform = ""; };
  }

  const renk = h => (!h || (h.v !== "d" && h.v !== "y")) ? "is-skip" : ((h.v === "d") === h.d ? "is-ok" : "is-no");

  function dotsHTML() {
    return `<div class="gm-progress-dots" aria-label="Kart ilerlemesi">
      ${S.sira.map((_, idx) => {
        const h = S.hist[idx];
        let cls = "";
        if (idx === S.i && !S.acik) cls = "is-cur";
        else if (h) cls = renk(h);
        return `<span class="gm-dot ${cls}" title="Kart ${idx + 1}"></span>`;
      }).join("")}
    </div>`;
  }

  function showVictory() {
    const n = S.sira.length;
    const say = ti => {
      let d = 0, y = 0, e = 0;
      S.hist.forEach(h => {
        if (!h || h.g !== ti) return;
        if (h.v === "d" || h.v === "y") { if ((h.v === "d") === h.d) d++; else y++; } else e++;
      });
      return { d, y, e };
    };
    const enriched = S.teams.map((t, i) => {
      const s = say(i);
      return { ...t, meta: `${s.d}/${n} doğru · ${s.y} yanlış` };
    });
    const reviewHtml = `<div class="gm-swipe-review">
      ${S.sira.map((ci, i) => `<p><strong>${i + 1}.</strong> ${E(C.kartlar[ci].metin || "Görselli kart")} → ${C.kartlar[ci].dogru ? "Doğru" : "Yanlış"}${C.kartlar[ci].aciklama ? ` · ${E(C.kartlar[ci].aciklama)}` : ""}</p>`).join("")}
    </div>`;
    resultsPodiumModal({
      title: `${C.title || "Doğru mu, Yanlış mı?"} sonuçları`,
      teams: enriched,
      backHref: "#/kaydirma",
      backLabel: "Oyun listesi",
      extraHtml: reviewHtml,
      root: view,
      onReplay: replayGame
    });
  }

  function replayGame() {
    clearTimeout(sfxTimer);
    undoStack.length = 0;
    paused = false;
    lastTickSec = -1;
    justDealt = true;
    justRevealed = false;
    S = yeni();
    S.bitis = Date.now() + (+kart().sure || 20) * 1000;
    victoryShown = false;
    kaydet();
    draw();
  }

  function draw() {
    clearInterval(tm);
    const done = bitti();
    const isFull = !!document.fullscreenElement;
    if (done) {
      if (!S.kayit) { S.kayit = true; kaydet(); tahtaSonucu(fb, uid, "Kaydırma", C.title, S.teams); }
      view.innerHTML = `<div class="jp-stage" id="kayStage">
        <header class="jp-hud">
          <div class="jp-hud-left">
            <a href="#/kaydirma" class="jp-hud-back">← Geri dön</a>
            <div class="jp-hud-titles">
              <h1 class="jp-hud-title">${E(C.title || "Doğru mu, Yanlış mı?")}</h1>
              <div class="jp-hud-meta">${S.sira.length} / ${S.sira.length} kart tamamlandı</div>
            </div>
          </div>
          <div class="jp-hud-controls">
            <button type="button" class="jp-ctrl" id="gmFull">${isFull ? "Pencereden çık" : "Tam ekran"}</button>
            <button type="button" class="jp-ctrl" id="sifirla">Tekrar oyna</button>
          </div>
        </header>
        <div class="jp-complete-bar" style="margin:auto 0">
          <p>Tüm kartlar tamamlandı. Sonuçlar kaydedildi.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="jp-btn gold" id="gmShowResults">Sonuçları göster</button>
            <button type="button" class="jp-btn subtle" id="gmReplay">Tekrar oyna</button>
          </div>
        </div>
      </div>`;
      $("#gmFull").onclick = async () => { await toggleStageFullscreen($("#kayStage"), toast); draw(); };
      $("#sifirla").onclick = $("#gmReplay").onclick = replayGame;
      $("#gmShowResults").onclick = showVictory;
      if (!victoryShown) { victoryShown = true; audio.fanfare(); showVictory(); }
      return;
    }

    const k = kart(), h = S.hist[S.i];
    const imgSrc = k.img ? imgMap.get(k.img) : "";
    const metaParts = [`Kart ${S.i + 1} / ${S.sira.length}`, `Doğru +${fmtNum(basePuan)} puan`];
    if (comboOn) metaParts.push("Seri açık");
    if (hizOn) metaParts.push("Hız bonusu açık");

    const timerSec = paused ? Math.ceil(pausedLeftMs / 1000) : Math.max(0, Math.ceil((S.bitis - Date.now()) / 1000));

    view.innerHTML = `<div class="jp-stage" id="kayStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/kaydirma" class="jp-hud-back">← Geri dön</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Doğru mu, Yanlış mı?")}</h1>
            <div class="jp-hud-meta">${E(metaParts.join(" · "))}</div>
          </div>
        </div>
        <div class="jp-hud-controls">
          ${!S.acik ? `<button type="button" class="jp-ctrl ${paused ? "is-active" : ""}" id="gmPause">${paused ? "Devam" : "Duraklat"}</button>` : ""}
          <button type="button" class="jp-ctrl" id="gmUndo" ${undoStack.length ? "" : "disabled"}>Geri al</button>
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="gmSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="gmFull">${isFull ? "Pencereden çık" : "Tam ekran"}</button>
          <button type="button" class="jp-ctrl" id="sifirla">Sıfırla</button>
        </div>
      </header>

      <section class="jp-teams" aria-label="Grup puanları">
        ${S.teams.map((t, i) => `<button type="button" class="jp-team ${i === S.grup ? "is-turn" : ""}" data-t="${i}" title="Düzenlemek için dokun">
          <div class="jp-team-top">
            <span class="jp-team-name">${E(t.ad)}</span>
            <span style="display:flex;align-items:center;gap:6px">
              ${i === S.grup && comboOn && S.streak >= 2 ? `<span class="gm-streak-tag">${S.streak}× seri</span>` : ""}
              ${i === S.grup ? `<span class="jp-team-turn-label">Sıra</span>` : ""}
            </span>
          </div>
          <div class="jp-team-score ${t.puan < 0 ? "neg" : ""}">${fmtNum(t.puan)}</div>
        </button>`).join("")}
        ${S.teams.length < 8 ? `<button type="button" class="jp-team-add" id="gekle">＋ Grup</button>` : ""}
      </section>

      <div class="gm-swipe-arena">
        <div class="gm-swipe-top-bar">
          ${dotsHTML()}
          ${S.acik ? "" : `<div class="gm-timer-ring ${timerSec <= 5 ? "is-low" : ""}" id="sayac">${paused ? `${timerSec} sn (durdu)` : `${timerSec} sn`}</div>`}
        </div>
        <div class="gm-swipe-deck">
          ${S.sira.length - S.i > 2 ? `<div class="gm-swipe-ghost g2" aria-hidden="true"></div>` : ""}
          ${S.sira.length - S.i > 1 ? `<div class="gm-swipe-ghost g1" aria-hidden="true"></div>` : ""}
          <div class="gm-swipe-card ${S.acik ? renk(h) : ""} ${!S.acik && justDealt ? "is-deal-in" : ""} ${S.acik && justRevealed ? "is-flip-reveal" : ""}" id="kart">
            ${k.img ? (imgSrc ? `<img class="gm-swipe-img" src="${E(imgSrc)}" alt="${E(k.metin || "Soru görseli")}">` : `<span style="color:#49566c;font-size:0.9rem">Görsel yükleniyor…</span>`) : ""}
            ${k.metin ? `<div class="gm-swipe-statement">${E(k.metin)}</div>` : ""}
            ${S.acik ? `
              <div class="gm-swipe-verdict">${k.dogru ? "✓ Doğru" : "✕ Yanlış"}${S.lastGain > 0 ? ` · +${fmtNum(S.lastGain)}${S.lastExtra ? ` (${E(S.lastExtra)})` : ""}` : ""}</div>
              ${k.aciklama ? `<p class="gm-swipe-explain">${E(k.aciklama)}</p>` : ""}
              <p class="gm-swipe-explain" style="font-size:0.9rem;opacity:0.8">${h && h.v ? `${E(S.teams[h.g]?.ad || "")}: ${h.v === "d" ? "Doğru" : h.v === "y" ? "Yanlış" : "Emin değilim"} seçti` : "Süre doldu / cevap verilmedi."}</p>
            ` : `<p class="gm-swipe-explain" style="color:#49566c;font-size:0.9rem">${paused ? "Süre duraklatıldı. Devam etmek için üstten Devam’a bas." : `Sıra: <strong>${E(S.teams[S.grup].ad)}</strong> · Sola: Yanlış · Yukarı: Emin değil · Sağa: Doğru`}</p>`}
          </div>
        </div>
        <div class="gm-swipe-actions">
          ${S.acik
            ? `<button type="button" class="jp-btn gold" id="sonraki" style="max-width:300px">Sonraki kart →</button>`
            : `<button type="button" class="jp-btn err" data-ans="y" ${paused ? "disabled" : ""}>✕ Yanlış</button>
               <button type="button" class="jp-btn subtle" data-ans="e" ${paused ? "disabled" : ""}>? Emin değilim</button>
               <button type="button" class="jp-btn ok" data-ans="d" ${paused ? "disabled" : ""}>✓ Doğru</button>`}
        </div>
        <p class="gm-swipe-keys">Klavye: ← Yanlış · ↑ Emin değilim · → Doğru · Boşluk/Enter Sonraki · P Duraklat</p>
      </div>
    </div>`;

    justDealt = false;
    justRevealed = false;

    view.querySelectorAll("[data-ans]").forEach(b => b.onclick = () => cevapla(b.dataset.ans));
    const so = $("#sonraki");
    if (so) so.onclick = sonraki;
    const pauseBtn = $("#gmPause");
    if (pauseBtn) pauseBtn.onclick = togglePause;
    const undoBtn = $("#gmUndo");
    if (undoBtn) undoBtn.onclick = () => {
      if (!undoStack.length) return;
      clearInterval(tm);
      clearTimeout(sfxTimer);
      paused = false;
      lastTickSec = -1;
      const snap = undoStack.pop();
      Object.assign(S, snap);
      if (!S.acik && !bitti()) S.bitis = Date.now() + (+kart().sure || 20) * 1000;
      kaydet();
      draw();
    };
    view.querySelectorAll(".jp-team").forEach(b => b.onclick = () => {
      const idx = +b.dataset.t;
      editTeamDialog({
        teams: S.teams,
        index: idx,
        turnIndex: S.grup,
        root: view,
        onSave: (name, delta) => { pushUndo(); S.teams[idx].ad = name; S.teams[idx].puan += delta; kaydet(); draw(); },
        onSetTurn: i => { pushUndo(); S.grup = i; S.streak = 0; kaydet(); draw(); },
        onDelete: i => { pushUndo(); S.teams.splice(i, 1); S.grup = Math.min(S.grup, S.teams.length - 1); S.streak = 0; kaydet(); draw(); }
      });
    });
    const addBtn = $("#gekle");
    if (addBtn) addBtn.onclick = () => { pushUndo(); S.teams.push({ ad: "Grup " + (S.teams.length + 1), puan: 0 }); kaydet(); draw(); };
    $("#gmSound").onclick = () => { audio.toggleMute(); draw(); };
    $("#gmFull").onclick = async () => { await toggleStageFullscreen($("#kayStage"), toast); draw(); };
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

    if (!S.acik && !paused) { bindKart(); tik(); }
  }

  draw();

  // Görselli kartların yüksek çözünürlüklü görsellerini arka planda yükle
  const imgIds = [...new Set(C.kartlar.map(k => k.img).filter(Boolean))];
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
