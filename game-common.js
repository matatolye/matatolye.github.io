// MatAtölye · Ortak oyun yardımcıları (yeni lacivert & pirinç tasarım sistemi)
import { onDetach } from "./perf.js";

export const fmtNum = n => Number(n || 0).toLocaleString("tr-TR");
export const escHtml = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Tahta oyunlarının sonucunu "Geçmiş sonuçlar"a kaydeder (sıralama: ad ve puan). Hata olursa oyunu bozmaz. */
export function tahtaSonucu(fb, uid, tip, title, teams) {
  try {
    return fb.saveResult(uid, `${tip.replace(/\s/g, "")}_${Date.now()}`, {
      title: `${tip} · ${title || "Adsız"}`,
      kind: "grup",
      ranking: teams.map(t => ({ name: t.ad, tot: t.puan })).sort((a, b) => b.tot - a.tot)
    }).catch(e => console.warn(e));
  } catch (e) { console.warn(e); return null; }
}

/** Bir oyunun içine girildiğinde diğer oyunların adı görünmez; yalnızca temiz geri dönüş bağlantısı gösterilir. */
export const gameBackLink = (href = "#/oyunlar", label = "Oyunlar") =>
  `<a class="jp-back-link" href="${href}">← ${escHtml(label)}</a>`;

export const oyunSekmeleri = () =>
  `<div class="gm-back-row"><a class="jp-back-link" href="#/oyunlar">← Oyunlar</a></div>`;

/** Hafif ve bağlama uygun Web Audio ses efektleri (sessize alınabilir, oyunlar arası paylaşımlı ayar) */
export function createGameAudio(storageKey = "jp_muted") {
  let ac = null;
  let noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem(storageKey) === "1"; } catch { }
  const ctx = () => {
    if (muted) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ac) ac = new AC();
      if (ac.state === "suspended") ac.resume().catch(() => { });
      return ac;
    } catch { return null; }
  };
  const tone = (freq, dur = 0.14, type = "sine", vol = 0.08, delay = 0, freqEnd = 0) => {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd > 0) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.03);
  };
  const noise = (dur = 0.09, freqStart = 900, freqEnd = 2400, q = 1.6, vol = 0.06, delay = 0) => {
    const a = ctx(); if (!a) return;
    if (!noiseBuf) {
      const len = Math.floor(a.sampleRate * 0.25);
      noiseBuf = a.createBuffer(1, len, a.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t = a.currentTime + delay;
    const src = a.createBufferSource();
    src.buffer = noiseBuf;
    const filter = a.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(freqStart, t);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(g); g.connect(a.destination);
    src.start(t); src.stop(t + dur + 0.02);
  };
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  return {
    isMuted: () => muted,
    toggleMute: () => { muted = !muted; try { localStorage.setItem(storageKey, muted ? "1" : "0"); } catch { } return muted; },
    click: () => tone(520, 0.065, "triangle", 0.055, 0, 420),
    snap: () => { tone(310, 0.055, "triangle", 0.08, 0, 620); noise(0.035, 1800, 3200, 2.2, 0.04); },
    cardFlip: () => { noise(0.09, 700, 2600, 1.5, 0.065); tone(260, 0.075, "sine", 0.045, 0.01, 460); },
    cardClose: () => { noise(0.08, 1900, 650, 1.5, 0.045); tone(380, 0.07, "sine", 0.035, 0, 220); },
    whoosh: (dir = "right") => {
      if (dir === "left") { noise(0.16, 1700, 420, 1.2, 0.075); tone(300, 0.14, "sine", 0.04, 0, 180); }
      else if (dir === "up") { noise(0.15, 600, 2400, 1.4, 0.065); tone(380, 0.14, "sine", 0.04, 0, 620); }
      else { noise(0.16, 650, 2800, 1.2, 0.075); tone(340, 0.14, "sine", 0.045, 0, 640); }
    },
    tick: () => tone(840, 0.042, "square", 0.025, 0, 720),
    spinTick: () => { noise(0.028, 1400, 2400, 3.0, 0.045); tone(620, 0.035, "triangle", 0.04, 0, 420); },
    randomHop: (step = 0) => tone(360 + Math.min(8, step) * 58, 0.065, "triangle", 0.06, 0, 480 + Math.min(8, step) * 65),
    tileOpen: () => { tone(261.63, 0.18, "triangle", 0.07, 0); tone(392.0, 0.22, "triangle", 0.07, 0.06); tone(523.25, 0.28, "sine", 0.075, 0.12); },
    ok: () => { tone(523.25, 0.13, "triangle", 0.08, 0); tone(659.25, 0.15, "triangle", 0.08, 0.08); tone(783.99, 0.24, "triangle", 0.085, 0.16); },
    streak: (level = 1) => {
      const idx = Math.max(0, Math.min(PENTA.length - 1, level - 1));
      const root = PENTA[idx];
      tone(root, 0.12, "triangle", 0.085, 0);
      tone(root * 1.25, 0.14, "triangle", 0.085, 0.065);
      tone(root * 1.5, 0.26, "sine", 0.09, 0.13);
    },
    err: () => { tone(240, 0.16, "sawtooth", 0.045, 0, 195); tone(190, 0.24, "sawtooth", 0.045, 0.11, 145); },
    timeout: () => {
      tone(620, 0.16, "triangle", 0.075, 0, 480);
      tone(460, 0.24, "triangle", 0.075, 0.18, 320);
      tone(320, 0.28, "sine", 0.06, 0.36, 260);
    },
    daily: () => { tone(440, 0.12, "triangle", 0.08, 0); tone(554.37, 0.12, "triangle", 0.08, 0.08); tone(659.25, 0.14, "triangle", 0.08, 0.16); tone(880, 0.32, "triangle", 0.095, 0.24); },
    bonus: () => { [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => tone(f, 0.22, "triangle", 0.075, i * 0.065)); },
    fanfare: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.32, "triangle", 0.085, i * 0.1));
      tone(1318.5, 0.42, "sine", 0.07, 0.4);
      tone(1046.5, 0.48, "triangle", 0.065, 0.42);
    }
  };
}

/** Erişilebilir sayfa içi modal (prompt/confirm yerine) */
export function openGameModal({ daily = false, compact = false, html, onClose, closeOnBackdrop = true, root }) {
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

export function confirmGameDialog({ title, text, confirmLabel = "Onayla", danger = false, root }) {
  return new Promise(resolve => {
    let decided = false;
    const finish = val => { if (decided) return; decided = true; modal.close(); resolve(val); };
    const modal = openGameModal({
      compact: true,
      root,
      onClose: () => { if (!decided) { decided = true; resolve(false); } },
      html: `<div class="jp-modal-head">
          <h2 class="jp-modal-title">${escHtml(title)}</h2>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <p style="margin:0;color:#dce6f5;line-height:1.5">${escHtml(text)}</p>
        <div class="jp-modal-footer">
          <button type="button" class="jp-btn subtle" data-cancel>Vazgeç</button>
          <button type="button" class="jp-btn ${danger ? "err" : "gold"}" data-ok>${escHtml(confirmLabel)}</button>
        </div>`
    });
    modal.box.querySelector("[data-x]").onclick = () => finish(false);
    modal.box.querySelector("[data-cancel]").onclick = () => finish(false);
    const okBtn = modal.box.querySelector("[data-ok]");
    okBtn.onclick = () => finish(true);
    okBtn.focus();
  });
}

/** Grup düzenleme modalı: ad değiştir, manuel puan düzelt, sıra ver, sil */
export function editTeamDialog({ teams, index, turnIndex, root, onSave, onSetTurn, onDelete }) {
  const t = teams[index];
  if (!t) return;
  let delta = 0;
  const modal = openGameModal({
    compact: true,
    root,
    html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Grup ayarları</p>
          <h2 class="jp-modal-title">${escHtml(t.ad)}</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <div class="jp-modal-form">
        <label class="jp-wager-label" for="gmTeamName">Grup adı</label>
        <input id="gmTeamName" class="jp-modal-input" maxlength="24" value="${escHtml(t.ad)}">
        <div>
          <p class="jp-wager-label" style="margin-bottom:8px">Puan düzeltme · Güncel: <strong id="gmTeamScoreNow">${fmtNum(t.puan)}</strong></p>
          <div class="jp-score-adjust">
            <button type="button" class="jp-btn err" data-adj="-100">−100</button>
            <button type="button" class="jp-btn subtle" data-adj="-50">−50</button>
            <button type="button" class="jp-btn subtle" data-adj="50">+50</button>
            <button type="button" class="jp-btn ok" data-adj="100">+100</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${onSetTurn ? `<button type="button" class="jp-btn subtle" id="gmSetTurn" ${turnIndex === index ? "disabled" : ""}>${turnIndex === index ? "Sıra bu grupta" : "Sırayı bu gruba ver"}</button>` : ""}
          ${teams.length > 2 && onDelete ? `<button type="button" class="jp-btn err" id="gmDelTeam">Grubu sil</button>` : ""}
        </div>
      </div>
      <div class="jp-modal-footer">
        <button type="button" class="jp-btn subtle" data-cancel>Vazgeç</button>
        <button type="button" class="jp-btn gold" id="gmTeamSave">Kaydet</button>
      </div>`
  });
  const input = modal.box.querySelector("#gmTeamName");
  const scoreNow = modal.box.querySelector("#gmTeamScoreNow");
  input.focus(); input.select();
  modal.box.querySelector("[data-x]").onclick = modal.close;
  modal.box.querySelector("[data-cancel]").onclick = modal.close;
  modal.box.querySelectorAll("[data-adj]").forEach(btn => {
    btn.onclick = () => {
      delta += Number(btn.dataset.adj);
      scoreNow.textContent = fmtNum(t.puan + delta);
    };
  });
  const turnBtn = modal.box.querySelector("#gmSetTurn");
  if (turnBtn && onSetTurn) turnBtn.onclick = () => { modal.close(); onSetTurn(index); };
  const delBtn = modal.box.querySelector("#gmDelTeam");
  if (delBtn && onDelete) {
    delBtn.onclick = async () => {
      modal.close();
      const ok = await confirmGameDialog({
        title: "Grubu sil",
        text: `"${t.ad}" ve puanı (${fmtNum(t.puan)}) silinecek.`,
        confirmLabel: "Sil",
        danger: true,
        root
      });
      if (ok) onDelete(index);
    };
  }
  const save = () => {
    const name = input.value.trim().slice(0, 24) || t.ad;
    modal.close();
    onSave(name, delta);
  };
  modal.box.querySelector("#gmTeamSave").onclick = save;
  input.onkeydown = e => { if (e.key === "Enter") save(); };
}

/** Oyun sonu podyum modalı (tüm tahta oyunlarında tutarlı) */
export function resultsPodiumModal({ title, teams, backHref = "#/oyunlar", backLabel = "Oyunlara dön", extraHtml = "", root, onReplay }) {
  const ranked = [...teams].sort((a, b) => b.puan - a.puan);
  const podiumOrder = ranked.length >= 3
    ? [{ t: ranked[1], rank: 2 }, { t: ranked[0], rank: 1 }, { t: ranked[2], rank: 3 }]
    : ranked.length === 2
      ? [{ t: ranked[1], rank: 2 }, { t: ranked[0], rank: 1 }]
      : ranked.map((t, i) => ({ t, rank: i + 1 }));
  const modal = openGameModal({
    root,
    html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Oyun tamamlandı</p>
          <h2 class="jp-modal-title">${escHtml(title || "Sonuçlar")}</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <div class="jp-podium">
        ${podiumOrder.map(({ t, rank }) => `<div class="jp-podium-col rank-${rank}">
          <div class="jp-podium-name">${escHtml(t.ad)}</div>
          <div class="jp-podium-score">${fmtNum(t.puan)} puan</div>
          <div class="jp-podium-step">${rank}</div>
        </div>`).join("")}
      </div>
      <div class="jp-standings">
        ${ranked.map((t, idx) => `<div class="jp-standing-row">
          <span class="jp-standing-rank">${idx + 1}.</span>
          <span class="jp-standing-name">${escHtml(t.ad)}</span>
          ${t.meta ? `<span class="gm-standing-meta">${escHtml(t.meta)}</span>` : ""}
          <strong>${fmtNum(t.puan)} puan</strong>
        </div>`).join("")}
      </div>
      ${extraHtml}
      <div class="jp-modal-footer">
        <a class="jp-btn subtle" href="${backHref}">${escHtml(backLabel)}</a>
        <button type="button" class="jp-btn subtle" data-board>Tahtayı gör</button>
        <button type="button" class="jp-btn gold" data-replay>Tekrar oyna</button>
      </div>`
  });
  modal.box.querySelector("[data-x]").onclick = modal.close;
  modal.box.querySelector("[data-board]").onclick = modal.close;
  modal.box.querySelector("[data-replay]").onclick = () => { modal.close(); if (onReplay) onReplay(); };
  return modal;
}

/** Tam ekran aç/kapat yardımcısı */
export async function toggleStageFullscreen(stage, toast) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (stage?.requestFullscreen) await stage.requestFullscreen();
  } catch {
    if (toast) toast("Tarayıcı tam ekran izni vermedi.", "err");
  }
}

/** Soru bankasından görsel seçme modalı (Eşleştirme ve Hafıza ortak) */
export async function pickQuestionImageModal({ fb, uid, E, root, etiketFn, onPick }) {
  const modal = openGameModal({
    root,
    html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Soru bankası</p>
          <h2 class="jp-modal-title">Kart görseli seç</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <input type="search" id="gmPickSearch" class="jp-modal-input" placeholder="Konu, kaynak veya cevap ara…">
      <div id="gmPickGrid" class="gm-picker-grid"><p style="color:#a8bad6;margin:12px 0">Sorular yükleniyor…</p></div>`
  });
  modal.box.querySelector("[data-x]").onclick = modal.close;
  let bank = [];
  try {
    bank = await fb.listQuestions(uid);
  } catch {
    const g = modal.box.querySelector("#gmPickGrid");
    if (g) g.innerHTML = `<p style="color:#fca5a5">Soru bankası yüklenemedi.</p>`;
    return;
  }

  const grid = modal.box.querySelector("#gmPickGrid");
  const search = modal.box.querySelector("#gmPickSearch");

  const labelOf = q => {
    const t = q.kod && etiketFn ? etiketFn(q.kod, true) : q.topic || "Konusuz";
    return [t, q.answer ? `Cevap: ${q.answer}` : "", q.source || ""].filter(Boolean).join(" · ");
  };

  function render() {
    if (!grid) return;
    const term = (search?.value || "").trim().toLocaleLowerCase("tr-TR");
    const items = bank.filter(q => {
      if (!q.thumb) return false;
      if (!term) return true;
      return labelOf(q).toLocaleLowerCase("tr-TR").includes(term);
    }).slice(0, 60);

    if (!items.length) {
      grid.innerHTML = `<p style="color:#a8bad6;margin:12px 0">${bank.length ? "Aramaya uygun görselli soru bulunamadı." : "Bankanda henüz görselli soru yok."}</p>`;
      return;
    }

    grid.innerHTML = items.map(q => `<button type="button" class="gm-picker-item" data-qid="${escHtml(q.id)}">
      <div class="gm-picker-thumb"><img src="${escHtml(q.thumb)}" alt="Soru önizleme"></div>
      <span>${escHtml(labelOf(q))}</span>
    </button>`).join("");

    grid.querySelectorAll("[data-qid]").forEach(btn => {
      btn.onclick = () => {
        const picked = bank.find(x => x.id === btn.dataset.qid);
        modal.close();
        if (picked && onPick) onPick(picked);
      };
    });
  }

  if (search) search.oninput = render;
  render();
}

/** Metni panoya kopyalar (Clipboard API + güvenli yedek yöntem) */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return !!ok;
  } catch {
    return false;
  }
}
