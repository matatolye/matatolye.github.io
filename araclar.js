// MatAtölye · Akıllı Tahta Ders Araçları Çekmecesi (kronometre, rastgele seçici, 3D zar/yazı-tura, karalama tahtası, koyu mod)
import { createGameAudio } from "./game-common.js";
import { loadClasses, selectTeacher, syncTeacherData, onTeacherDataSync } from "./sinif.js";

const DARK_KEY = "mt_dark_board";
let mounted = false, resetPicker = () => {};
const escapeText = value => String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");

export function isDarkBoard() {
  try { return localStorage.getItem(DARK_KEY) === "1"; } catch { return false; }
}
export function applyDarkBoard(on) {
  document.body.classList.toggle("dark-board", !!on);
  try { localStorage.setItem(DARK_KEY, on ? "1" : "0"); } catch { }
}

const fmtClock = sec => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
};

/* ---------- Tam Ekran Karalama Tahtası (Ekran Üstü Çizim) ---------- */
function openWhiteboard() {
  if (document.getElementById("mtWb")) return;
  const wrap = document.createElement("div");
  wrap.id = "mtWb";
  wrap.className = "mt-wb";
  wrap.innerHTML = `
    <canvas class="mt-wb-canvas" id="mtWbCanvas"></canvas>
    <div class="mt-wb-bar" role="toolbar" aria-label="Çizim araçları">
      <button type="button" class="mt-wb-bg is-active" data-bg="transparent" title="Ekran üstü şeffaf">Şeffaf</button>
      <button type="button" class="mt-wb-bg" data-bg="dark" title="Koyu tahta">Tahta</button>
      <button type="button" class="mt-wb-bg" data-bg="grid" title="Kareli defter">Kareli</button>
      <span class="mt-wb-sep"></span>
      <button type="button" class="mt-wb-col is-active" data-col="#f2b705" style="background:#f2b705" aria-label="Altın sarı"></button>
      <button type="button" class="mt-wb-col" data-col="#e63946" style="background:#e63946" aria-label="Kırmızı"></button>
      <button type="button" class="mt-wb-col" data-col="#2563eb" style="background:#2563eb" aria-label="Mavi"></button>
      <button type="button" class="mt-wb-col" data-col="#0e1a33" style="background:#0e1a33" aria-label="Lacivert"></button>
      <button type="button" class="mt-wb-col" data-col="#ffffff" style="background:#ffffff" aria-label="Beyaz"></button>
      <span class="mt-wb-sep"></span>
      <button type="button" class="mt-wb-btn" id="mtWbErase">Silgi</button>
      <button type="button" class="mt-wb-btn" id="mtWbClear">Temizle</button>
      <button type="button" class="mt-wb-btn is-close" id="mtWbClose">Kapat</button>
    </div>`;
  document.body.append(wrap);

  const canvas = wrap.querySelector("#mtWbCanvas");
  const ctx = canvas.getContext("2d");
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const snap = canvas.width > 0 && canvas.height > 0 ? ctx.getImageData(0, 0, canvas.width, canvas.height) : null;
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (snap) try { ctx.putImageData(snap, 0, 0); } catch { }
  };
  resize();
  window.addEventListener("resize", resize);

  let color = "#f2b705";
  let erasing = false;
  let drawing = false;
  let last = null;

  canvas.onpointerdown = e => {
    drawing = true;
    last = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!drawing || !last) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (erasing) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.lineWidth = 28;
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
    }
    ctx.beginPath();
    ctx.moveTo(last[0], last[1]);
    ctx.lineTo(e.clientX, e.clientY);
    ctx.stroke();
    ctx.restore();
    last = [e.clientX, e.clientY];
  };
  const stop = () => { drawing = false; last = null; };
  canvas.onpointerup = stop;
  canvas.onpointercancel = stop;

  wrap.querySelectorAll(".mt-wb-bg").forEach(b => b.onclick = () => {
    wrap.querySelectorAll(".mt-wb-bg").forEach(x => x.classList.remove("is-active"));
    b.classList.add("is-active");
    wrap.dataset.mode = b.dataset.bg;
  });
  wrap.querySelectorAll(".mt-wb-col").forEach(b => b.onclick = () => {
    erasing = false;
    wrap.querySelector("#mtWbErase").classList.remove("is-active");
    wrap.querySelectorAll(".mt-wb-col").forEach(x => x.classList.remove("is-active"));
    b.classList.add("is-active");
    color = b.dataset.col;
  });
  wrap.querySelector("#mtWbErase").onclick = e => {
    erasing = !erasing;
    e.currentTarget.classList.toggle("is-active", erasing);
  };
  wrap.querySelector("#mtWbClear").onclick = () => ctx.clearRect(0, 0, canvas.width, canvas.height);
  const close = () => {
    window.removeEventListener("resize", resize);
    document.removeEventListener("keydown", onKey);
    wrap.remove();
  };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  wrap.querySelector("#mtWbClose").onclick = close;
}

/* ---------- Çekmece Arayüzü ---------- */
export function mountClassroomTools(uid, fbRef) {
  selectTeacher(uid, fbRef);
  syncTeacherData(uid, fbRef).catch(() => { });
  applyDarkBoard(isDarkBoard());
  if (mounted) { resetPicker(uid); return; }
  mounted = true;
  onTeacherDataSync(() => { if (open && tab === "pick") renderBody(); });

  const audio = createGameAudio();
  let open = false;
  let tab = "timer";

  // Kronometre / Geri sayım durumu
  let timerSec = 180;
  let timerMode = "down"; // down | up
  let timerRunning = false;
  let timerId = null;

  // Rastgele seçici durumu
  let selClassId = "";
  let pickedSet = new Set();
  let lastPicked = "";
  let pickTimer = null;

  // Zar & yazı-tura durumu (3D dönüş açıları korunur)
  let diceCount = 1;
  let diceVals = [6, 1];
  let dieRot = [{ rx: 0, ry: 180 }, { rx: 0, ry: 0 }];
  let diceBusy = false;
  let coinFace = "YAZI";
  let coinAngle = 0;
  let coinBusy = false;

  const FACE_ROT = {
    1: { rx: 0, ry: 0 },
    2: { rx: 0, ry: -90 },
    3: { rx: -90, ry: 0 },
    4: { rx: 90, ry: 0 },
    5: { rx: 0, ry: 90 },
    6: { rx: 0, ry: 180 },
  };
  const PIP_MAP = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const dieFaceHTML = n => {
    const active = new Set(PIP_MAP[n]);
    let cells = "";
    for (let i = 0; i < 9; i++) {
      if (active.has(i)) cells += `<span class="mt-pip${n === 1 ? " is-gold" : ""}"></span>`;
      else cells += `<span class="mt-pip-empty"></span>`;
    }
    return cells;
  };
  const dieCubeHTML = idx => {
    const r = dieRot[idx];
    return `
      <div class="mt-die-scene" data-die-idx="${idx}">
        <div class="mt-die-shadow"></div>
        <div class="mt-die-cube" style="transform: rotateX(${r.rx}deg) rotateY(${r.ry}deg)">
          <div class="mt-die-face f1">${dieFaceHTML(1)}</div>
          <div class="mt-die-face f2">${dieFaceHTML(2)}</div>
          <div class="mt-die-face f3">${dieFaceHTML(3)}</div>
          <div class="mt-die-face f4">${dieFaceHTML(4)}</div>
          <div class="mt-die-face f5">${dieFaceHTML(5)}</div>
          <div class="mt-die-face f6">${dieFaceHTML(6)}</div>
        </div>
      </div>`;
  };
  const coinEmblemSVG = `
    <svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="none" stroke="#f2b705" stroke-width="1.8" opacity="0.75"/>
      <polygon points="32,12 37,26 52,26 40,35 44,50 32,41 20,50 24,35 12,26 27,26" fill="none" stroke="#ffe69c" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M32 18 L32 46 M22 32 L42 32" stroke="#f2b705" stroke-width="1.5" stroke-linecap="round" opacity="0.8"/>
      <circle cx="32" cy="32" r="4" fill="#f2b705"/>
    </svg>`;
  const reducedMotion = () => {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
  };

  let activeTeacher = uid;
  resetPicker = next => {
    if (next === activeTeacher) return;
    activeTeacher = next;
    pickedSet.clear();
    lastPicked = "";
    selClassId = "";
    body.replaceChildren();
  };
  const root = document.createElement("div");
  root.id = "mtDockRoot";
  root.className = "mt-dock-root";
  root.innerHTML = `
    <button type="button" class="mt-dock-fab" id="mtDockFab" aria-expanded="false" aria-controls="mtDockPanel" title="Akıllı Tahta Araçları">
      <span>Araçlar</span>
    </button>
    <aside class="mt-dock-panel" id="mtDockPanel" hidden aria-label="Akıllı Tahta Ders Araçları">
      <div class="mt-dock-head">
        <h2>Tahta araçları</h2>
        <button type="button" class="mt-dock-close" id="mtDockClose" aria-label="Kapat">×</button>
      </div>
      <div class="mt-dock-tabs" role="tablist">
        <button type="button" data-tab="timer" class="is-active">Süre</button>
        <button type="button" data-tab="pick">Seçici</button>
        <button type="button" data-tab="dice">Zar</button>
      </div>
      <div class="mt-dock-body" id="mtDockBody"></div>
      <div class="mt-dock-foot">
        <button type="button" class="mt-dock-quick" id="mtOpenWb">Karalama tahtası</button>
        <a class="mt-dock-quick" href="#/dosya-al" id="mtOpenDrop">QR Dosya Al</a>
        <button type="button" class="mt-dock-quick ${isDarkBoard() ? "is-active" : ""}" id="mtToggleDark">${isDarkBoard() ? "Açık tema" : "Koyu tahta"}</button>
      </div>
    </aside>`;
  document.body.append(root);

  const fab = root.querySelector("#mtDockFab");
  const panel = root.querySelector("#mtDockPanel");
  const body = root.querySelector("#mtDockBody");

  const setOpen = next => {
    open = next;
    panel.hidden = !open;
    fab.setAttribute("aria-expanded", String(open));
    if (open) renderBody();
  };

  fab.onclick = () => setOpen(!open);
  root.querySelector("#mtDockClose").onclick = () => setOpen(false);
  root.querySelector("#mtOpenWb").onclick = () => { setOpen(false); openWhiteboard(); };
  root.querySelector("#mtOpenDrop").onclick = () => setOpen(false);
  root.querySelector("#mtToggleDark").onclick = e => {
    const next = !isDarkBoard();
    applyDarkBoard(next);
    e.currentTarget.classList.toggle("is-active", next);
    e.currentTarget.textContent = next ? "Açık tema" : "Koyu tahta";
  };

  root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
    tab = b.dataset.tab;
    root.querySelectorAll("[data-tab]").forEach(x => x.classList.toggle("is-active", x === b));
    renderBody();
  });

  function updateClockDOM() {
    const el = body.querySelector("#mtClockVal");
    if (!el) return;
    el.textContent = fmtClock(timerSec);
    el.classList.toggle("is-low", timerMode === "down" && timerSec <= 10 && timerSec > 0);
  }

  function stopTimer() {
    timerRunning = false;
    clearInterval(timerId);
    timerId = null;
  }

  function startTimer() {
    stopTimer();
    timerRunning = true;
    timerId = setInterval(() => {
      if (timerMode === "down") {
        timerSec = Math.max(0, timerSec - 1);
        if (timerSec <= 5 && timerSec > 0) audio.tick();
        if (timerSec === 0) {
          stopTimer();
          audio.timeout();
          const btn = body.querySelector("#mtTimerGo");
          if (btn) btn.textContent = "Başlat";
        }
      } else {
        timerSec += 1;
      }
      updateClockDOM();
    }, 1000);
  }

  function renderBody() {
    if (tab === "timer") {
      body.innerHTML = `
        <div class="mt-mode-row">
          <button type="button" class="mt-chip ${timerMode === "down" ? "is-active" : ""}" data-m="down">Geri sayım</button>
          <button type="button" class="mt-chip ${timerMode === "up" ? "is-active" : ""}" data-m="up">Kronometre</button>
        </div>
        <div class="mt-clock ${timerMode === "down" && timerSec <= 10 && timerSec > 0 ? "is-low" : ""}" id="mtClockVal">${fmtClock(timerSec)}</div>
        ${timerMode === "down" ? `<div class="mt-presets">
          <button type="button" data-p="60">1 dk</button>
          <button type="button" data-p="180">3 dk</button>
          <button type="button" data-p="300">5 dk</button>
          <button type="button" data-p="600">10 dk</button>
          <button type="button" data-add="30">+30 sn</button>
        </div>` : ""}
        <div class="mt-dock-actions">
          <button type="button" class="btn primary" id="mtTimerGo">${timerRunning ? "Duraklat" : "Başlat"}</button>
          <button type="button" class="btn" id="mtTimerReset">Sıfırla</button>
        </div>`;

      body.querySelectorAll("[data-m]").forEach(b => b.onclick = () => {
        stopTimer();
        timerMode = b.dataset.m;
        timerSec = timerMode === "down" ? 180 : 0;
        renderBody();
      });
      body.querySelectorAll("[data-p]").forEach(b => b.onclick = () => {
        stopTimer();
        timerSec = +b.dataset.p;
        renderBody();
      });
      const add = body.querySelector("[data-add]");
      if (add) add.onclick = () => { timerSec += 30; updateClockDOM(); };
      body.querySelector("#mtTimerGo").onclick = () => {
        if (timerRunning) { stopTimer(); renderBody(); }
        else {
          if (timerMode === "down" && timerSec === 0) timerSec = 60;
          startTimer();
          renderBody();
        }
      };
      body.querySelector("#mtTimerReset").onclick = () => {
        stopTimer();
        timerSec = timerMode === "down" ? 180 : 0;
        renderBody();
      };
      return;
    }

    if (tab === "pick") {
      const classes = loadClasses();
      if (!selClassId && classes.length) selClassId = classes[0].id;
      const cls = classes.find(c => c.id === selClassId) || null;
      const pool = cls ? cls.students.filter(s => s.trim()) : [];
      const remaining = pool.filter(s => !pickedSet.has(s));

      body.innerHTML = classes.length === 0 ? `
        <div class="mt-empty-tool">
          <p>Henüz kayıtlı sınıf yok.</p>
          <a class="btn primary sm" href="#/siniflar" id="mtGoClasses">Sınıf ekle</a>
        </div>` : `
        <label class="mt-field">Sınıf
          <select id="mtClassSel">${classes.map(c => `<option value="${escapeText(c.id)}" ${c.id === selClassId ? "selected" : ""}>${escapeText(c.name)} (${c.students.length})</option>`).join("")}</select>
        </label>
        <div class="mt-picked-card" id="mtPickedOut">${escapeText(lastPicked || "Hazır")}</div>
        <p class="mu sm" style="margin:6px 0 10px;text-align:center">${remaining.length} / ${pool.length} isim kaldı</p>
        <div class="mt-dock-actions">
          <button type="button" class="btn primary" id="mtPickGo" ${pool.length ? "" : "disabled"}>Rastgele seç</button>
          <button type="button" class="btn" id="mtPickReset">Sıfırla</button>
        </div>
        <div style="text-align:center;margin-top:8px"><a class="mt-link" href="#/siniflar" id="mtManageCls">Sınıfları düzenle</a></div>`;

      const goCls = body.querySelector("#mtGoClasses");
      if (goCls) goCls.onclick = () => setOpen(false);
      const manage = body.querySelector("#mtManageCls");
      if (manage) manage.onclick = () => setOpen(false);
      const sel = body.querySelector("#mtClassSel");
      if (sel) sel.onchange = () => { selClassId = sel.value; pickedSet.clear(); lastPicked = ""; renderBody(); };
      const reset = body.querySelector("#mtPickReset");
      if (reset) reset.onclick = () => { pickedSet.clear(); lastPicked = ""; renderBody(); };
      const pickBtn = body.querySelector("#mtPickGo");
      if (pickBtn) pickBtn.onclick = () => {
        if (!pool.length) return;
        const avail = pool.filter(s => !pickedSet.has(s));
        const list = avail.length ? avail : (pickedSet.clear(), pool);
        clearTimeout(pickTimer);
        let step = 0;
        const steps = 10;
        const out = body.querySelector("#mtPickedOut");
        pickBtn.disabled = true;
        const hop = () => {
          const r = list[Math.floor(Math.random() * list.length)];
          if (out) out.textContent = r;
          audio.randomHop(step);
          step++;
          if (step < steps) pickTimer = setTimeout(hop, 70 + step * 18);
          else {
            lastPicked = r;
            pickedSet.add(r);
            audio.bonus();
            renderBody();
          }
        };
        hop();
      };
      return;
    }

    if (tab === "dice") {
      const sumText = diceCount === 2 ? `Sonuç: ${diceVals[0]} + ${diceVals[1]} = ${diceVals[0] + diceVals[1]}` : `Sonuç: ${diceVals[0]}`;
      body.innerHTML = `
        <div class="mt-dice-stage">
          <div class="mt-dice-box" id="mtDiceBox">
            ${dieCubeHTML(0)}
            ${diceCount === 2 ? dieCubeHTML(1) : ""}
          </div>
          <div class="mt-roll-readout" id="mtDiceOut">${sumText}</div>
          <div class="mt-mode-row" style="justify-content:center;margin-top:8px">
            <button type="button" class="mt-chip ${diceCount === 1 ? "is-active" : ""}" data-dc="1">1 zar</button>
            <button type="button" class="mt-chip ${diceCount === 2 ? "is-active" : ""}" data-dc="2">2 zar</button>
          </div>
          <button type="button" class="btn primary wide" id="mtRollDie" style="margin-top:10px" ${diceBusy ? "disabled" : ""}>Zar at</button>
        </div>
        <hr class="mt-hr">
        <div class="mt-coin-stage">
          <div class="mt-coin-scene" id="mtCoinScene">
            <div class="mt-coin-shadow"></div>
            <div class="mt-coin-3d" id="mtCoin3d" style="transform: rotateY(${coinAngle}deg)">
              <div class="mt-coin-edge"></div>
              <div class="mt-coin-face is-yazi">
                <span class="mt-coin-rim"></span>
                <strong class="mt-coin-num">1</strong>
                <span class="mt-coin-label">YAZI</span>
              </div>
              <div class="mt-coin-face is-tura">
                <span class="mt-coin-rim"></span>
                ${coinEmblemSVG}
                <span class="mt-coin-label">TURA</span>
              </div>
            </div>
          </div>
          <div class="mt-roll-readout" id="mtCoinOut">Yüz: ${coinFace}</div>
          <button type="button" class="btn wide" id="mtFlipCoin" style="margin-top:8px" ${coinBusy ? "disabled" : ""}>Yazı / Tura at</button>
        </div>`;

      body.querySelectorAll("[data-dc]").forEach(b => b.onclick = () => {
        if (diceBusy) return;
        diceCount = +b.dataset.dc;
        renderBody();
      });

      body.querySelector("#mtRollDie").onclick = e => {
        if (diceBusy) return;
        const btn = e.currentTarget;
        const scenes = [...body.querySelectorAll(".mt-die-scene")];
        const cubes = scenes.map(s => s.querySelector(".mt-die-cube"));
        const out = body.querySelector("#mtDiceOut");
        diceBusy = true;
        btn.disabled = true;
        if (out) out.textContent = "Atılıyor…";
        audio.snap();

        const nextVals = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
        const instant = reducedMotion();
        const dur = instant ? 80 : 880;

        scenes.forEach((scene, i) => {
          const val = nextVals[i];
          const target = FACE_ROT[val];
          const cur = dieRot[i];
          // Her atışta en az 2-3 tam tur eklenir ve hedeflenen yüz kameraya bakar
          const extraX = instant ? 0 : (2 + Math.floor(Math.random() * 2)) * 360;
          const extraY = instant ? 0 : (2 + i + Math.floor(Math.random() * 2)) * 360;
          const baseX = Math.ceil(cur.rx / 360) * 360;
          const baseY = Math.ceil(cur.ry / 360) * 360;
          dieRot[i] = { rx: baseX + extraX + target.rx, ry: baseY + extraY + target.ry };
          if (!instant) scene.classList.add("is-tumbling");
          cubes[i].style.transform = `rotateX(${dieRot[i].rx}deg) rotateY(${dieRot[i].ry}deg)`;
        });

        setTimeout(() => {
          diceVals = nextVals;
          diceBusy = false;
          if (!body.isConnected) return;
          scenes.forEach(s => s.classList.remove("is-tumbling"));
          const label = body.querySelector("#mtDiceOut");
          if (label) {
            label.textContent = diceCount === 2
              ? `Sonuç: ${diceVals[0]} + ${diceVals[1]} = ${diceVals[0] + diceVals[1]}`
              : `Sonuç: ${diceVals[0]}`;
          }
          const rollBtn = body.querySelector("#mtRollDie");
          if (rollBtn) rollBtn.disabled = false;
          audio.ok();
        }, dur);
      };

      body.querySelector("#mtFlipCoin").onclick = e => {
        if (coinBusy) return;
        const btn = e.currentTarget;
        const scene = body.querySelector("#mtCoinScene");
        const coin = body.querySelector("#mtCoin3d");
        const out = body.querySelector("#mtCoinOut");
        coinBusy = true;
        btn.disabled = true;
        if (out) out.textContent = "Havada…";
        audio.cardFlip();

        const nextFace = Math.random() < 0.5 ? "YAZI" : "TURA";
        const targetMod = nextFace === "YAZI" ? 0 : 180;
        const instant = reducedMotion();
        const dur = instant ? 80 : 940;
        const base = Math.ceil(coinAngle / 360) * 360;
        const turns = instant ? 0 : (3 + Math.floor(Math.random() * 2)) * 360;
        coinAngle = base + turns + targetMod;

        if (!instant) scene.classList.add("is-flipping");
        coin.style.transform = `rotateY(${coinAngle}deg)`;

        setTimeout(() => {
          coinFace = nextFace;
          coinBusy = false;
          if (!body.isConnected) return;
          scene.classList.remove("is-flipping");
          const label = body.querySelector("#mtCoinOut");
          if (label) label.textContent = `Yüz: ${coinFace}`;
          const flipBtn = body.querySelector("#mtFlipCoin");
          if (flipBtn) flipBtn.disabled = false;
          audio.snap();
        }, dur);
      };
    }
  }
}

export function setClassroomToolsVisible(show) {
  const el = document.getElementById("mtDockRoot");
  if (!show) {
    document.body.classList.remove("dark-board");
    document.getElementById("mtWbClose")?.click();
    el?.querySelector("#mtDockClose")?.click();
  }
  if (el) el.hidden = !show;
}
