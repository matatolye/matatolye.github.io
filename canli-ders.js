// MatAtölye · Canlı Özel Ders / Mini Grup Odası (Maks. 4 Kişi P2P Mesh · 100% Firebase Firestore · GitHub Pages Uyumlu)
import { QR } from "./qr.js";
import { onDetach } from "./perf.js";
import { createGameAudio, copyText, openGameModal } from "./game-common.js";
import { RTC_CONFIG } from "./rtc-config.js";
import {
  makeRoomCode,
  detectDeviceKind,
  supportsScreenShare,
  isPeerAlive,
  createPresenceController,
  createPeerMesh,
  createMathBoard,
  createSpeakingMonitor,
} from "./rt-client.js";
import { etiket } from "./konular.js";
import { soruSecModal, soruGorselGetir, gorselBoyutuOlc } from "./soru-kaynak.js";

const LAUNCH_PREF_KEY = "mt_class_launch_v2";

function saveLaunchPrefs(prefs) {
  try { sessionStorage.setItem(LAUNCH_PREF_KEY, JSON.stringify(prefs)); } catch { }
}
function consumeLaunchPrefs(code) {
  try {
    const raw = sessionStorage.getItem(LAUNCH_PREF_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.code && code && data.code !== code) return null;
    sessionStorage.removeItem(LAUNCH_PREF_KEY);
    return data;
  } catch {
    return null;
  }
}

function initialsOf(name = "") {
  const parts = String(name || "K").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "K";
  const a = parts[0][0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] || "");
  return (a + b).toLocaleUpperCase("tr-TR");
}

function fmtElapsed(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`
    : `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function fmtClockTime(ts) {
  const d = new Date(ts || Date.now());
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/* ====================== 1. CANLI DERS LOBİSİ (#/canli-ders) ====================== */
export async function canliDersLobbyView(ctx) {
  const { view, $, E, fb, uid, profile, toast, msg } = ctx;
  const teacherName = profile?.name?.trim() || "Öğretmen";

  view.innerHTML = `<div class="rt-page">
    <div class="rt-head">
      <div class="rt-head-left">
        <a class="jp-back-link" href="#/" style="margin-bottom:4px">← Ana sayfa</a>
        <h1>Canlı Ders · Mini Grup</h1>
        <p class="rt-sub">Özel ders ve en fazla ${RTC_CONFIG.maxParticipants} kişilik (1 öğretmen + 3 öğrenci) mini grup odaları · Ayrı sunucu gerektirmez.</p>
      </div>
    </div>

    <div class="cd-lobby-grid">
      <section class="cd-lobby-card is-primary">
        <h2>Yeni Özel Ders / Grup Odası Aç</h2>
        <p class="mu sm">Oda Firebase üzerinde açılır; öğrenciler hesap açmadan QR kod veya 6 haneli kodla hemen katılır.</p>
        <form id="cdCreateForm" style="margin-top:14px">
          <label>Ders başlığı
            <input id="cdTitle" maxlength="80" required value="Canlı Matematik Dersi" placeholder="Örn. 8-A LGS Özel Ders">
          </label>
          <label>Öğretmen adı (sınıfta görünen)
            <input id="cdHostName" maxlength="40" required value="${E(teacherName)}">
          </label>
          <div class="cd-check-list">
            <label class="check"><input type="checkbox" id="cdStartMic"> <span>Mikrofonum açık başla</span></label>
            <label class="check"><input type="checkbox" id="cdStartCam"> <span>Kameram açık başla (480p–720p)</span></label>
            <label class="check"><input type="checkbox" id="cdAllowDraw"> <span>Öğrenciler ortak PDF/matematik tahtasına çizebilsin</span></label>
          </div>
          <button type="submit" class="btn primary wide" id="cdCreateBtn">Canlı Dersi Başlat</button>
        </form>
      </section>

      <section class="cd-lobby-card">
        <h2>Mevcut Derse Kodla Katıl</h2>
        <p class="mu sm">Açık bir canlı dersin 6 haneli oda kodunu girerek katıl.</p>
        <form id="cdJoinForm" style="margin-top:14px">
          <label>Ders kodu
            <input id="cdJoinCode" maxlength="10" required placeholder="Örn. M8K4P2" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800;text-align:center;font-size:1.25rem">
          </label>
          <button type="submit" class="btn wide" id="cdJoinBtn">Derse Katıl</button>
        </form>

        <hr class="mt-hr">
        <div class="cd-feature-notes">
          <div class="cd-note-item"><strong>En Fazla 4 Kişi (P2P Mesh)</strong> · Görüntü ve ses doğrudan cihazlar arasında akar; internet ve işlemci dostu 480p–720p kalite.</div>
          <div class="cd-note-item"><strong>Aynı Anda Kamera + Ekran Paylaşımı</strong> · Öğretmen (veya izin verilen öğrenci) 10–15 fps ekran paylaşımı açarken kamera ve ses kesilmez.</div>
          <div class="cd-note-item"><strong>iPad & Mobil Dostu</strong> · Ekran paylaşımı desteklemeyen tarayıcılarda kamera, ses ve ortak PDF/kalem tahtası sorunsuz devam eder.</div>
        </div>
      </section>
    </div>
  </div>`;

  $("#cdCreateForm").onsubmit = async (e) => {
    e.preventDefault();
    const title = ($("#cdTitle").value || "").trim() || "Canlı Matematik Dersi";
    const name = ($("#cdHostName").value || "").trim() || teacherName;
    const mic = !!$("#cdStartMic").checked;
    const cam = !!$("#cdStartCam").checked;
    const allowStudentDraw = !!$("#cdAllowDraw").checked;
    const btn = $("#cdCreateBtn");
    btn.disabled = true;
    btn.textContent = "Oda oluşturuluyor…";

    try {
      const code = makeRoomCode(6);
      await fb.roomCreate(code, uid, {
        kind: "class",
        title,
        hostName: name,
        allowStudentDraw,
        maxPeers: RTC_CONFIG.maxParticipants,
      }, RTC_CONFIG.roomTtlMs);
      saveLaunchPrefs({ code, name, mic, cam });
      location.hash = `#/ders/${code}`;
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Canlı Dersi Başlat";
      if (err?.code === "permission-denied") {
        toast("Önce güncellenen firestore.rules dosyasını Firebase Console'dan yayınlamalısın.", "err");
      } else {
        toast(msg(err), "err");
      }
    }
  };

  $("#cdJoinForm").onsubmit = async (e) => {
    e.preventDefault();
    const code = ($("#cdJoinCode").value || "").trim().toUpperCase();
    if (!code) return;
    const btn = $("#cdJoinBtn");
    btn.disabled = true;
    try {
      const room = await fb.roomGet(code);
      if (!room || !room.open) return toast("Bu kodla açık bir canlı ders bulunamadı.", "err");
      if (room.locked && room.owner !== uid) return toast("Bu ders odası şu an kilitli.", "err");
      location.hash = `#/ders/${encodeURIComponent(code)}`;
    } catch (err) {
      toast(msg(err), "err");
    } finally {
      btn.disabled = false;
    }
  };
}

/* ====================== 2. CANLI DERS ODASI (#/ders/:code) ====================== */
export async function canliDersOdaView(ctx, rawCode = "") {
  const { view, $, E, fb, profile, toast, msg } = ctx;
  const audio = createGameAudio();
  const roomCode = String(rawCode || "").trim().toUpperCase();
  const canScreen = supportsScreenShare();

  let detached = false;
  let previewStream = null;
  let localStream = null;
  let screenStream = null;
  let stopSpeakMonitor = null;

  let myUid = null;
  let myRole = "guest";
  let myName = profile?.name?.trim() || "";
  let roomDoc = null;
  let wantMic = false;
  let wantCam = false;
  let isSharingScreen = false;
  let handRaised = false;
  let lastForceMuteSeq = 0;

  // Görünüm & Odak Kontrolleri (Zoom benzeri)
  let layoutMode = "auto"; // auto | gallery
  let minimizeCams = false; // Kamera şeridini küçült
  let minimizeStage = false; // Paylaşılan ekranı/tahtayı küçült
  let pinnedPeerId = null;
  let sideTab = null; // null | "chat" | "people"
  let unreadChat = 0;
  let lastChatCount = 0;
  let lastReactionId = "";
  let startTs = Date.now();
  let clockTimer = null;
  let pruneTimer = null;

  let peers = new Map(); // uid -> peerObj
  const remoteStreams = new Map(); // uid -> MediaStream[]
  const videoStreamCache = new Map(); // key -> { sig, stream }
  const audioStreamCache = new Map(); // peerId -> { sig, stream }
  const speakingPeers = new Set();
  const speakMonitors = new Map(); // streamId -> cleanup
  const isAppleTouch = /iPad|iPhone|iPod/i.test(navigator.userAgent || "")
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let audioBlocked = false;
  let chatList = [];

  let unsubRoom = null;
  let unsubPeers = null;
  let unsubSignals = null;
  let unsubStrokes = null;
  let unsubChat = null;
  let presence = null;
  let mesh = null;
  let mathBoard = null;
  let currentPageKey = "";

  function stopTracks(stream) {
    if (!stream) return;
    stream.getTracks().forEach((t) => { try { t.stop(); } catch { } });
  }

  function unlockRoomMedia() {
    if (detached) return;
    let stillBlocked = false;
    const jobs = [];
    view.querySelectorAll("video, audio").forEach((el) => {
      if (!el.srcObject) return;
      const p = el.play();
      if (p && typeof p.catch === "function") {
        jobs.push(p.catch(() => { if (el.tagName === "AUDIO" && !el.muted) stillBlocked = true; }));
      }
    });
    Promise.all(jobs).then(() => {
      audioBlocked = stillBlocked;
      const btn = $("#cdAudioUnlockBtn");
      if (btn) btn.hidden = !audioBlocked;
    });
  }

  function onRoomGesture() {
    if (audioBlocked) unlockRoomMedia();
  }

  function cleanupAll(leavePeer = true) {
    detached = true;
    document.body.classList.remove("cd-live");
    window.removeEventListener("pointerdown", onRoomGesture);
    if (clockTimer) clearInterval(clockTimer);
    if (pruneTimer) clearInterval(pruneTimer);
    if (stopSpeakMonitor) stopSpeakMonitor();
    speakMonitors.forEach((fn) => { try { fn(); } catch { } });
    speakMonitors.clear();
    videoStreamCache.clear();
    audioStreamCache.clear();
    if (unsubRoom) unsubRoom();
    if (unsubPeers) unsubPeers();
    if (unsubSignals) unsubSignals();
    if (unsubStrokes) unsubStrokes();
    if (unsubChat) unsubChat();
    presence?.stop(leavePeer);
    stopTracks(previewStream);
    stopTracks(localStream);
    stopTracks(screenStream);
    mathBoard?.destroy();
    mesh?.closeAll();
  }

  onDetach(view, () => cleanupAll(true));

  if (!roomCode) {
    view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card">
      <div class="da-phone-brand"><img src="assets/logo.svg" alt="MatAtölye"></div>
      <h1>Canlı Derse Katıl</h1>
      <form id="cdAskCode" style="margin-top:12px;text-align:left">
        <label>Oda kodu
          <input id="cdAskCodeIn" maxlength="10" required placeholder="Örn. M8K4P2" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800;text-align:center;font-size:1.3rem">
        </label>
        <button type="submit" class="btn primary wide">Devam Et</button>
      </form>
    </div></div>`;
    $("#cdAskCode").onsubmit = (e) => {
      e.preventDefault();
      const c = ($("#cdAskCodeIn").value || "").trim().toUpperCase();
      if (c) location.hash = `#/ders/${encodeURIComponent(c)}`;
    };
    return;
  }

  async function acquireLocalMedia(audioOn, videoOn) {
    if (!audioOn && !videoOn) return null;
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: audioOn ? RTC_CONFIG.audioConstraints : false,
        video: videoOn ? RTC_CONFIG.cameraConstraints : false,
      });
    } catch {
      if (audioOn && videoOn) {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: RTC_CONFIG.audioConstraints, video: false });
          wantCam = false;
          toast("Kamera açılamadı, yalnızca mikrofonla devam ediliyor.");
          return audioOnly;
        } catch { }
      }
      wantMic = false;
      wantCam = false;
      toast("Kamera/mikrofon izni alınamadı. Dinleyici olarak katılabilirsin.");
      return null;
    }
  }

  /* ---------- ADIM 1: FİREBASE OTURUMU & ODA DOĞRULAMASI ---------- */
  view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card"><p class="mu center">Ders odası kontrol ediliyor…</p></div></div>`;

  let initialRoom = null;
  let initialAlivePeers = [];
  try {
    if (!fb.user()) await fb.anon();
    if (detached) return;
    myUid = fb.user().uid;
    initialRoom = await fb.roomGet(roomCode);
    const expMs = initialRoom?.expiresAt?.toMillis?.() || 0;
    if (!initialRoom || initialRoom.kind !== "class" || !initialRoom.open || expMs < Date.now()) {
      view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card">
        <div class="da-phone-brand"><img src="assets/logo.svg" alt="MatAtölye"></div>
        <h1>Ders Odası Bulunamadı</h1>
        <div class="da-code-pill" style="margin:8px auto 12px">${E(roomCode)}</div>
        <p class="mu">Bu kodla aktif bir canlı ders yok ya da oturum sonlanmış.</p>
        <div class="row" style="justify-content:center;margin-top:14px">
          <a class="btn primary" href="#/canli-ders">Canlı Ders Lobisi</a>
          <a class="btn" href="#/">Ana sayfa</a>
        </div>
      </div></div>`;
      return;
    }
    const allPeers = await fb.roomPeersList(roomCode);
    initialAlivePeers = allPeers.filter((p) => isPeerAlive(p));
  } catch (err) {
    const isPerm = err?.code === "permission-denied";
    view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card">
      <h1>${isPerm ? "Firestore güvenlik kuralı gerekiyor" : "Odaya bağlanılamadı"}</h1>
      <p class="mu">${isPerm ? "Güncellenen firestore.rules dosyasını Firebase Console → Firestore Database → Rules bölümünden yayınlayın." : E(msg(err))}</p>
      <a class="btn primary" href="#/">Ana sayfa</a>
    </div></div>`;
    return;
  }

  roomDoc = initialRoom;
  const isOwner = initialRoom.owner === myUid;
  myRole = isOwner ? "host" : "guest";
  const maxPeers = Math.min(RTC_CONFIG.maxParticipants, initialRoom.maxPeers || RTC_CONFIG.maxParticipants);
  const othersAlive = initialAlivePeers.filter((p) => p.id !== myUid);

  if (!isOwner && initialRoom.locked) {
    view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card">
      <h1>Oda Kilitli</h1>
      <p class="mu">Öğretmen bu dersi yeni katılımlara kilitledi.</p>
      <a class="btn" href="#/">Ana sayfa</a>
    </div></div>`;
    return;
  }

  if (!isOwner && othersAlive.length >= maxPeers) {
    view.innerHTML = `<div class="da-phone-wrap"><div class="da-phone-card">
      <h1>Mini Grup Odası Dolu</h1>
      <p class="mu">Bu özel ders odası en fazla <strong>${maxPeers} katılımcı</strong> (1 öğretmen + ${maxPeers - 1} öğrenci) destekler ve şu an dolu.</p>
      <a class="btn" href="#/">Ana sayfa</a>
    </div></div>`;
    return;
  }

  /* ---------- ADIM 2: ÖN GİRİŞ (GREEN ROOM) VEYA ÖĞRETMEN DOĞRUDAN BAŞLATMA ---------- */
  const launch = isOwner ? consumeLaunchPrefs(roomCode) : null;
  if (launch) {
    myName = launch.name || initialRoom.hostName || myName || "Öğretmen";
    wantMic = !!launch.mic;
    wantCam = !!launch.cam;
  } else {
    myName = myName || (isOwner ? initialRoom.hostName : "");
    view.innerHTML = `<div class="cd-prejoin-wrap">
      <div class="cd-prejoin-card">
        <div class="cd-prejoin-preview">
          <video id="cdPreVid" autoplay playsinline muted></video>
          <div class="cd-prejoin-avatar" id="cdPreAv">${E(initialsOf(myName || "Ö"))}</div>
          <div class="cd-prejoin-toggles">
            <button type="button" class="cd-dock-btn is-on" id="cdPreMic">Mikrofon Açık</button>
            <button type="button" class="cd-dock-btn is-on" id="cdPreCam">Kamera Açık</button>
          </div>
        </div>
        <div class="cd-prejoin-form">
          <img src="assets/logo.svg" alt="MatAtölye" style="height:30px;margin-bottom:10px">
          <p class="cd-pre-kicker">Mini Grup Dersi · Kod ${E(roomCode)} · ${initialAlivePeers.length}/${maxPeers} katılımcı</p>
          <h1>${E(initialRoom.title)}</h1>
          <p class="mu sm" style="margin:0 0 12px">Öğretmen: <strong>${E(initialRoom.hostName || "Öğretmen")}</strong></p>
          ${!canScreen ? `<p class="cd-compat-note">Bu tarayıcıda ekran paylaşımı desteklenmiyor; kamera, ses ve ortak tahta sorunsuz çalışır.</p>` : ""}
          <form id="cdPreForm">
            <label>Adın Soyadın
              <input id="cdPreName" maxlength="40" required value="${E(myName)}" placeholder="Örn. Zeynep Kaya">
            </label>
            <button type="submit" class="btn primary wide">Derse Katıl</button>
          </form>
        </div>
      </div>
    </div>`;

    const preVid = $("#cdPreVid");
    const preAv = $("#cdPreAv");
    const preMic = $("#cdPreMic");
    const preCam = $("#cdPreCam");
    preVid.playsInline = true;
    preVid.muted = true;
    preVid.setAttribute("webkit-playsinline", "");

    let preJoinDone = false;
    let previewReq = 0;

    const refreshPreview = async () => {
      const seq = ++previewReq;
      stopTracks(previewStream);
      previewStream = null;
      const fresh = (wantCam || wantMic) ? await acquireLocalMedia(wantMic, wantCam) : null;
      if (detached || preJoinDone || seq !== previewReq) {
        stopTracks(fresh);
        return;
      }
      previewStream = fresh;
      const hasVid = !!previewStream?.getVideoTracks().length && wantCam;
      preVid.srcObject = hasVid ? previewStream : null;
      preVid.hidden = !hasVid;
      preAv.hidden = hasVid;
      if (hasVid) preVid.play().catch(() => { });
      preMic.textContent = wantMic ? "Mikrofon Açık" : "Mikrofon Kapalı";
      preMic.classList.toggle("is-on", wantMic);
      preMic.classList.toggle("is-off", !wantMic);
      preCam.textContent = wantCam ? "Kamera Açık" : "Kamera Kapalı";
      preCam.classList.toggle("is-on", wantCam);
      preCam.classList.toggle("is-off", !wantCam);
    };

    $("#cdPreName").oninput = (e) => { preAv.textContent = initialsOf(e.target.value || "Ö"); };
    preMic.onclick = () => {
      wantMic = !wantMic;
      if (previewStream?.getAudioTracks().length) {
        previewStream.getAudioTracks().forEach((t) => { t.enabled = wantMic; });
        preMic.textContent = wantMic ? "Mikrofon Açık" : "Mikrofon Kapalı";
        preMic.classList.toggle("is-on", wantMic);
        preMic.classList.toggle("is-off", !wantMic);
      } else {
        refreshPreview();
      }
    };
    preCam.onclick = () => { wantCam = !wantCam; refreshPreview(); };
    refreshPreview();

    await new Promise((resolve) => {
      $("#cdPreForm").onsubmit = (e) => {
        e.preventDefault();
        preJoinDone = true;
        myName = ($("#cdPreName").value || "").trim() || "Öğrenci";
        localStream = previewStream;
        previewStream = null;
        resolve();
      };
    });
    if (detached) return;
  }

  /* ---------- ADIM 3: MEDYA VE CANLI SINIF ARAYÜZÜ ---------- */
  if (!localStream && (wantMic || wantCam)) {
    localStream = await acquireLocalMedia(wantMic, wantCam);
  }
  if (detached) return;
  if (localStream) {
    localStream.getAudioTracks().forEach((t) => { t.enabled = wantMic; });
    localStream.getVideoTracks().forEach((t) => { t.enabled = wantCam; });
    stopSpeakMonitor = createSpeakingMonitor(localStream, (spk) => {
      const active = spk && wantMic;
      const had = speakingPeers.has(myUid);
      if (active !== had) {
        if (active) speakingPeers.add(myUid);
        else speakingPeers.delete(myUid);
        updateSpeakingRings();
      }
    });
  }

  document.body.classList.add("cd-live");

  view.innerHTML = `<div class="cd-room">
    <header class="cd-topbar">
      <div class="cd-top-left">
        <strong class="cd-room-title" id="cdRoomTitle">${E(roomDoc.title)}</strong>
        <span class="cd-top-sep" aria-hidden="true">·</span>
        <button type="button" class="cd-code-btn" id="cdCopyCodeBtn" title="Davet bağlantısını kopyala">
          <span id="cdRoomCode">${E(roomCode)}</span>
        </button>
        <span class="cd-top-sep" aria-hidden="true">·</span>
        <span class="cd-timer" id="cdTimer">00:00</span>
        <span class="cd-cap-txt" id="cdCapTxt">1/${maxPeers}</span>
      </div>
      <div class="cd-top-right">
        <button type="button" class="cd-top-btn is-gold" id="cdAudioUnlockBtn" hidden>🔊 Sesi Aç</button>
        <button type="button" class="cd-top-btn" id="cdMiniCamBtn" hidden>Kameraları Küçült</button>
        <button type="button" class="cd-top-btn" id="cdMiniStageBtn" hidden>Ekranı Küçült</button>
        <button type="button" class="cd-top-btn" id="cdLayoutBtn">Görünüm: Odak</button>
        <button type="button" class="cd-top-btn" id="cdLockBtn" hidden>Oda Açık</button>
        <button type="button" class="cd-top-btn is-gold" id="cdInviteBtn">Davet / QR</button>
      </div>
    </header>

    <div class="cd-body">
      <section class="cd-main-area" id="cdMainArea">
        <div class="cd-reactions-layer" id="cdReactions" aria-hidden="true"></div>
        <div class="cd-stage-pane" id="cdStagePane" hidden>
          <div class="cd-board-host" id="cdBoardHost" hidden></div>
          <div class="cd-spotlight-host" id="cdSpotlightHost" hidden></div>
        </div>
        <div class="cd-tiles-area" id="cdTilesArea"></div>
        <button type="button" class="cd-restore-stage" id="cdRestoreStage" hidden>Paylaşılan Ekranı / Tahtayı Büyüt</button>
      </section>

      <aside class="cd-drawer" id="cdDrawer" hidden>
        <div class="cd-drawer-head">
          <div class="cd-drawer-tabs">
            <button type="button" class="cd-dtab" data-dtab="chat">Sohbet</button>
            <button type="button" class="cd-dtab" data-dtab="people">Katılımcılar</button>
          </div>
          <button type="button" class="cd-dclose" id="cdDrawerClose" aria-label="Paneli kapat">×</button>
        </div>
        <div class="cd-drawer-body" id="cdChatPane" hidden>
          <div class="cd-chat-list" id="cdChatList"></div>
          <form class="cd-chat-form" id="cdChatForm">
            <input id="cdChatInput" maxlength="600" placeholder="Sınıfa mesaj yaz…" autocomplete="off">
            <button type="submit" class="btn sm primary">Gönder</button>
          </form>
        </div>
        <div class="cd-drawer-body" id="cdPeoplePane" hidden>
          <div class="cd-host-bar" id="cdHostControls" hidden>
            <button type="button" class="btn sm" id="cdMuteAll">Tümünü Sessize Al</button>
            <button type="button" class="btn sm" id="cdLowerHands">Elleri İndir</button>
            <button type="button" class="btn sm" id="cdGlobalDraw">Tahta İzni: Kapalı</button>
          </div>
          <div class="cd-people-list" id="cdPeopleList"></div>
        </div>
      </aside>
    </div>

    <footer class="cd-dock" role="toolbar" aria-label="Ders kontrolleri">
      <div class="cd-dock-group">
        <button type="button" class="cd-dock-btn" id="cdBtnMic">Mikrofon</button>
        <button type="button" class="cd-dock-btn" id="cdBtnCam">Kamera</button>
      </div>
      <div class="cd-dock-group">
        <button type="button" class="cd-dock-btn" id="cdBtnScreen">Ekran Paylaş</button>
        <button type="button" class="cd-dock-btn" id="cdBtnBoard" hidden>Ortak Tahta / PDF</button>
        <button type="button" class="cd-dock-btn" id="cdBtnHand">El Kaldır</button>
        <div class="cd-react-wrap">
          <button type="button" class="cd-dock-btn" id="cdBtnReact">Tepki</button>
          <div class="cd-react-pop" id="cdReactPop" hidden>
            <button type="button" data-react="👍">👍</button>
            <button type="button" data-react="👏">👏</button>
            <button type="button" data-react="✅">✅</button>
            <button type="button" data-react="❓">❓</button>
            <button type="button" data-react="🎉">🎉</button>
          </div>
        </div>
      </div>
      <div class="cd-dock-group">
        <button type="button" class="cd-dock-btn" id="cdBtnChat">Sohbet</button>
        <button type="button" class="cd-dock-btn" id="cdBtnPeople">Katılımcılar</button>
        <button type="button" class="cd-dock-btn is-leave" id="cdBtnLeave">Ayrıl</button>
      </div>
    </footer>
  </div>`;

  clockTimer = setInterval(() => {
    const el = $("#cdTimer");
    if (el) el.textContent = fmtElapsed((Date.now() - startTs) / 1000);
  }, 1000);

  function canIDraw() {
    if (myRole === "host") return true;
    const me = peers.get(myUid);
    return !!(roomDoc?.allowStudentDraw || me?.canDraw);
  }

  function canIShareScreen() {
    if (myRole === "host") return true;
    return !!peers.get(myUid)?.canShare;
  }

  function inviteUrl() {
    return `${location.origin}${location.pathname}#/ders/${roomCode}`;
  }

  function openInviteModal() {
    const url = inviteUrl();
    let qrSvg = "";
    try { qrSvg = QR.svg(url, 220); } catch { }
    const m = openGameModal({
      root: view,
      html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Öğrenci Daveti · Maks. ${maxPeers} Kişi</p>
          <h2 class="jp-modal-title">${E(roomDoc?.title || "Canlı Ders")}</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <div class="cd-invite-body">
        <div class="rt-qr-frame">${qrSvg}</div>
        <div class="rt-code-display" style="margin:10px 0">${E(roomCode)}</div>
        <p class="mu sm" style="margin:0 0 12px">Öğrenciler QR kodu okutarak ya da bağlantıya tıklayarak hesap açmadan derse katılabilir.</p>
        <div class="cd-invite-url">${E(url)}</div>
      </div>
      <div class="jp-modal-footer">
        <button type="button" class="jp-btn gold" id="cdModalCopy">Davet Bağlantısını Kopyala</button>
        <button type="button" class="jp-btn subtle" data-x2>Kapat</button>
      </div>`,
    });
    m.box.querySelector("[data-x]").onclick = m.close;
    m.box.querySelector("[data-x2]").onclick = m.close;
    m.box.querySelector("#cdModalCopy").onclick = async () => {
      const ok = await copyText(url);
      toast(ok ? "Ders davet bağlantısı kopyalandı." : "Kopyalanamadı.", ok ? "ok" : "err");
    };
  }

  function spawnReaction(name, kind) {
    const layer = $("#cdReactions");
    if (!layer) return;
    const item = document.createElement("div");
    item.className = "cd-react-float";
    item.style.left = `${16 + Math.random() * 68}%`;
    item.innerHTML = `<span class="cd-react-glyph">${E(kind)}</span><span class="cd-react-who">${E(name)}</span>`;
    layer.append(item);
    setTimeout(() => item.remove(), 2600);
  }

  function watchStrokesFor(pageKey) {
    const key = pageKey || "default";
    if (key === currentPageKey && unsubStrokes) return;
    currentPageKey = key;
    if (unsubStrokes) { unsubStrokes(); unsubStrokes = null; }
    unsubStrokes = fb.roomStrokesWatch(roomCode, key, (list) => {
      if (!detached && mathBoard) mathBoard.setStrokes(list);
    });
  }

  function ensureClassBoard() {
    if (mathBoard) return;
    const host = $("#cdBoardHost");
    if (!host) return;
    mathBoard = createMathBoard({
      container: host,
      canDraw: () => canIDraw(),
      canLoadDoc: () => myRole === "host",
      canClear: () => myRole === "host",
      getMyUid: () => myUid,
      onStrokeCommit: (strokeId, data) => fb.roomStrokeAdd(roomCode, strokeId, data).catch(() => { }),
      onUndoStroke: (strokeId) => fb.roomStrokeDelete(roomCode, strokeId).catch(() => { }),
      onClearPage: (pageKey) => fb.roomStrokesClear(roomCode, pageKey).catch(() => { }),
      onBgChange: (boardBg) => fb.roomUpdate(roomCode, { boardBg }).catch(() => { }),
      onPageChange: (p) => fb.roomUpdate(roomCode, {
        pageKey: p.pageKey,
        pageImg: p.pageImg,
        aspect: p.aspect,
        pageNum: p.pageNum,
        pageTotal: p.pageTotal,
        docName: p.docName,
      }).catch((e) => toast(msg(e), "err")),
      onLaserMove: (l) => fb.roomUpdate(roomCode, {
        laser: { peerId: myUid, name: myName, x: l.x, y: l.y, active: l.active, at: Date.now() },
      }).catch(() => { }),
      onPickBankQuestion: (myRole === "host" && fb.user() && !fb.user().isAnonymous)
        ? (boardApi) => {
          const teacherUid = fb.user().uid;
          soruSecModal({
            fb,
            uid: teacherUid,
            E,
            root: view,
            etiketFn: (k) => etiket(k, true),
            title: "Canlı ders tahtasına soru ekle",
            onPick: async (q) => {
              const src = await soruGorselGetir(fb, teacherUid, q).catch(() => null);
              if (!src) return toast("Soru görseli yüklenemedi.", "err");
              const size = await gorselBoyutuOlc(src).catch(() => null);
              const aspect = size && size.h ? Math.max(0.45, Math.min(2.6, size.w / size.h)) : (16 / 10);
              const lbl = q.altBaslik || (q.kod ? etiket(q.kod, true) : "") || q.topic || "Soru";
              boardApi.pushFrozenImage(src, aspect, String(lbl).slice(0, 80));
              toast("Soru ortak tahtaya eklendi.");
            },
          });
        }
        : null,
      toast,
      compact: true,
    });
    if (roomDoc) {
      mathBoard.applyRoomMeta(roomDoc);
      watchStrokesFor(roomDoc.pageKey);
    }
  }

  function updateSpeakingRings() {
    view.querySelectorAll("[data-tile-peer]").forEach((el) => {
      el.classList.toggle("is-speaking", speakingPeers.has(el.dataset.tilePeer));
    });
  }

  function getCachedTrackStream(cache, key, tracks) {
    const live = (tracks || []).filter((t) => t && t.readyState === "live");
    if (!live.length) {
      cache.delete(key);
      return null;
    }
    const sig = live.map((t) => t.id).sort().join("|");
    const prev = cache.get(key);
    if (prev && prev.sig === sig) return prev.stream;
    const stream = new MediaStream(live);
    cache.set(key, { sig, stream });
    return stream;
  }

  function getPeerVideoStreams(peerId) {
    if (peerId === myUid) {
      return {
        cam: wantCam && localStream?.getVideoTracks().some((t) => t.readyState === "live") ? localStream : null,
        screen: isSharingScreen && screenStream ? screenStream : null,
      };
    }
    const peer = peers.get(peerId);
    const list = (remoteStreams.get(peerId) || []).filter((s) =>
      s.getVideoTracks().some((t) => t.readyState === "live")
    );
    const camAllowed = peer ? peer.video !== false : true;
    if (peer?.sharing) {
      if (peer.screenStreamId) {
        const scr = list.find((s) => s.id === peer.screenStreamId) || null;
        const cam = list.find((s) => s.id !== peer.screenStreamId) || null;
        if (scr) return { cam: camAllowed ? cam : null, screen: scr };
      }
      if (list.length >= 2) return { cam: camAllowed ? list[0] : null, screen: list[list.length - 1] };
      if (list.length === 1) return { cam: null, screen: list[0] };
    }
    return { cam: camAllowed ? (list[0] || null) : null, screen: null };
  }

  // Video öğeleri Safari/iPadOS autoplay kilidine takılmaması için her zaman muted oynatılır; uzak ses ayrı <audio> öğesinden gelir.
  function attachVideoEl(videoEl, stream, cacheKey) {
    if (!videoEl) return;
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    videoEl.setAttribute("webkit-playsinline", "");
    videoEl.muted = true;
    const target = stream
      ? (cacheKey ? getCachedTrackStream(videoStreamCache, cacheKey, stream.getVideoTracks()) : stream)
      : null;
    if (videoEl.srcObject !== target) {
      videoEl.srcObject = target || null;
      if (target) {
        videoEl.onloadedmetadata = () => { videoEl.play().catch(() => { }); };
        videoEl.play().catch(() => { });
      } else {
        videoEl.onloadedmetadata = null;
      }
    } else if (target && videoEl.paused) {
      videoEl.play().catch(() => { });
    }
  }

  function attachAudioEl(audioEl, stream, muted) {
    if (!audioEl) return;
    audioEl.autoplay = true;
    audioEl.playsInline = true;
    audioEl.muted = !!muted;
    const tryPlay = () => {
      const p = audioEl.play();
      if (p && typeof p.then === "function") {
        p.catch(() => {
          if (!muted) {
            audioBlocked = true;
            const btn = $("#cdAudioUnlockBtn");
            if (btn) btn.hidden = false;
          }
        });
      }
    };
    if (audioEl.srcObject !== stream) {
      audioEl.srcObject = stream || null;
      if (stream && !muted) tryPlay();
    } else if (stream && !muted && audioEl.paused) {
      tryPlay();
    }
  }

  function renderStageAndTiles() {
    if (detached) return;
    const mainArea = $("#cdMainArea");
    const stagePane = $("#cdStagePane");
    const boardHost = $("#cdBoardHost");
    const spotHost = $("#cdSpotlightHost");
    const tilesArea = $("#cdTilesArea");
    const restoreBtn = $("#cdRestoreStage");
    if (!mainArea || !stagePane || !tilesArea) return;

    const allPeers = Array.from(peers.values()).sort((a, b) => {
      if (a.role === "host" && b.role !== "host") return -1;
      if (b.role === "host" && a.role !== "host") return 1;
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      return (a.joinedAt || 0) - (b.joinedAt || 0);
    });

    const boardActive = !!roomDoc?.boardActive;
    const sharingPeer = allPeers.find((p) => p.sharing && getPeerVideoStreams(p.id).screen);
    const pinnedPeer = pinnedPeerId ? peers.get(pinnedPeerId) : null;

    const stageAvailable = boardActive || !!sharingPeer || (!!pinnedPeer && layoutMode !== "gallery");
    const showStage = stageAvailable && !minimizeStage && layoutMode !== "gallery";
    const showBoard = showStage && boardActive;
    const showScreenSpot = showStage && !showBoard && !!sharingPeer;
    const showPinSpot = showStage && !showBoard && !showScreenSpot && !!pinnedPeer;

    mainArea.classList.toggle("has-stage", showStage);
    mainArea.classList.toggle("is-cams-mini", showStage && minimizeCams);
    stagePane.hidden = !showStage;
    boardHost.hidden = !showBoard;
    spotHost.hidden = !(showScreenSpot || showPinSpot);
    restoreBtn.hidden = !(stageAvailable && (minimizeStage || layoutMode === "gallery"));

    const miniCamBtn = $("#cdMiniCamBtn");
    if (miniCamBtn) {
      miniCamBtn.hidden = !showStage;
      miniCamBtn.textContent = minimizeCams ? "Kameraları Göster" : "Kameraları Küçült";
    }
    const miniStageBtn = $("#cdMiniStageBtn");
    if (miniStageBtn) {
      miniStageBtn.hidden = !stageAvailable;
      miniStageBtn.textContent = minimizeStage ? "Ekranı Büyüt" : "Ekranı Küçült";
    }

    if (showBoard) {
      ensureClassBoard();
      mathBoard?.refreshPermissions();
      requestAnimationFrame(() => mathBoard?.resize());
    }

    if (showScreenSpot) {
      const { screen } = getPeerVideoStreams(sharingPeer.id);
      let vid = spotHost.querySelector("video.cd-spot-vid");
      if (!vid) {
        spotHost.innerHTML = `<video class="cd-spot-vid" autoplay playsinline muted></video>
          <div class="cd-spot-caption">
            <span id="cdSpotLbl"></span>
            <button type="button" class="cd-unpin-btn" id="cdSpotMini">Ekranı Küçült</button>
          </div>`;
        vid = spotHost.querySelector("video.cd-spot-vid");
        spotHost.querySelector("#cdSpotMini").onclick = () => {
          minimizeStage = true;
          renderStageAndTiles();
        };
      }
      attachVideoEl(vid, screen, sharingPeer.id === myUid ? null : `scr:${sharingPeer.id}`);
      const lbl = spotHost.querySelector("#cdSpotLbl");
      if (lbl) lbl.textContent = `${sharingPeer.name} ekranını paylaşıyor`;
    } else if (showPinSpot) {
      const { cam } = getPeerVideoStreams(pinnedPeer.id);
      let vid = spotHost.querySelector("video.cd-spot-vid.is-cam");
      if (cam && !vid) {
        spotHost.innerHTML = `<div class="cd-spot-tile">
          <video class="cd-spot-vid is-cam" autoplay playsinline muted></video>
          <div class="cd-spot-caption">
            <span id="cdPinLbl"></span>
            <button type="button" class="cd-unpin-btn" id="cdUnpinBtn">Sabitlemeyi Kaldır</button>
          </div>
        </div>`;
        vid = spotHost.querySelector("video.cd-spot-vid.is-cam");
        spotHost.querySelector("#cdUnpinBtn").onclick = () => { pinnedPeerId = null; renderStageAndTiles(); };
      } else if (!cam) {
        spotHost.innerHTML = `<div class="cd-spot-tile">
          <div class="cd-tile-av is-lg">${E(initialsOf(pinnedPeer.name))}</div>
          <div class="cd-spot-caption">
            <span id="cdPinLbl"></span>
            <button type="button" class="cd-unpin-btn" id="cdUnpinBtn">Sabitlemeyi Kaldır</button>
          </div>
        </div>`;
        spotHost.querySelector("#cdUnpinBtn").onclick = () => { pinnedPeerId = null; renderStageAndTiles(); };
      }
      const lbl = spotHost.querySelector("#cdPinLbl");
      if (lbl) lbl.textContent = `${pinnedPeer.name}${pinnedPeer.role === "host" ? " · Öğretmen" : ""}`;
      if (cam && vid) attachVideoEl(vid, cam, pinnedPeer.id === myUid ? null : `pin:${pinnedPeer.id}`);
    }

    const count = allPeers.length;
    tilesArea.dataset.count = showStage
      ? "strip"
      : (count <= 1 ? "1" : count === 2 ? "2" : "4");

    const existingTiles = new Map();
    tilesArea.querySelectorAll("[data-tile-peer]").forEach((el) => existingTiles.set(el.dataset.tilePeer, el));
    const keepIds = new Set(allPeers.map((p) => p.id));
    for (const [pid, el] of existingTiles.entries()) {
      if (!keepIds.has(pid)) el.remove();
    }

    for (const p of allPeers) {
      const isMe = p.id === myUid;
      const { cam } = getPeerVideoStreams(p.id);
      const rStreams = isMe ? [] : (remoteStreams.get(p.id) || []);
      const remoteAudioTracks = isMe ? [] : rStreams.flatMap((s) => s.getAudioTracks().filter((t) => t.readyState === "live"));
      const audioStream = !isMe ? getCachedTrackStream(audioStreamCache, p.id, remoteAudioTracks) : null;

      let tile = existingTiles.get(p.id);
      if (!tile) {
        tile = document.createElement("div");
        tile.className = "cd-tile";
        tile.dataset.tilePeer = p.id;
        tile.innerHTML = `
          <video class="cd-tile-vid" autoplay playsinline muted></video>
          <audio class="cd-tile-aud" autoplay playsinline></audio>
          <div class="cd-tile-av"></div>
          <div class="cd-tile-hand" hidden>✋ Söz istiyor</div>
          <div class="cd-tile-foot">
            <span class="cd-tile-name"></span>
            <span class="cd-tile-flags"></span>
          </div>`;
        tile.onclick = () => {
          if (boardActive || sharingPeer) return;
          layoutMode = "auto";
          minimizeStage = false;
          pinnedPeerId = pinnedPeerId === p.id ? null : p.id;
          renderStageAndTiles();
          renderDockAndTopbar();
        };
        tilesArea.append(tile);
      }

      tile.classList.toggle("is-me", isMe);
      tile.classList.toggle("is-host", p.role === "host");
      tile.classList.toggle("is-speaking", speakingPeers.has(p.id));
      tile.classList.toggle("is-pinned", pinnedPeerId === p.id);

      const vidEl = tile.querySelector(".cd-tile-vid");
      const audEl = tile.querySelector(".cd-tile-aud");
      const avEl = tile.querySelector(".cd-tile-av");
      const handEl = tile.querySelector(".cd-tile-hand");
      const nameEl = tile.querySelector(".cd-tile-name");
      const flagsEl = tile.querySelector(".cd-tile-flags");

      if (cam) {
        vidEl.hidden = false;
        avEl.hidden = true;
        attachVideoEl(vidEl, cam, isMe ? null : `cam:${p.id}`);
      } else {
        vidEl.hidden = true;
        attachVideoEl(vidEl, null, null);
        avEl.hidden = false;
        avEl.textContent = initialsOf(p.name);
      }
      attachAudioEl(audEl, isMe ? null : audioStream, isMe);

      handEl.hidden = !p.handRaised;
      nameEl.textContent = `${p.name}${isMe ? " (Sen)" : ""}${p.role === "host" ? " · Öğretmen" : ""}`;
      const flags = [];
      if (!p.audio) flags.push("Sessiz");
      if (p.sharing) flags.push("Ekran");
      if (p.role !== "host" && (roomDoc?.allowStudentDraw || p.canDraw)) flags.push("Tahta");
      flagsEl.textContent = flags.join(" · ");
    }
  }

  function renderDockAndTopbar() {
    if (detached) return;
    const isHost = myRole === "host";
    $("#cdRoomTitle").textContent = roomDoc?.title || "Canlı Ders";
    $("#cdCapTxt").textContent = `${peers.size}/${maxPeers} kişi`;

    const lockBtn = $("#cdLockBtn");
    lockBtn.hidden = !isHost;
    lockBtn.textContent = roomDoc?.locked ? "Oda Kilitli" : "Oda Açık";
    lockBtn.classList.toggle("is-warn", !!roomDoc?.locked);

    const micBtn = $("#cdBtnMic");
    micBtn.textContent = wantMic ? "Mikrofon Açık" : "Mikrofon Kapalı";
    micBtn.classList.toggle("is-off", !wantMic);

    const camBtn = $("#cdBtnCam");
    camBtn.textContent = wantCam ? "Kamera Açık" : "Kamera Kapalı";
    camBtn.classList.toggle("is-off", !wantCam);

    const scrBtn = $("#cdBtnScreen");
    scrBtn.hidden = !canIShareScreen();
    scrBtn.textContent = isSharingScreen ? "Paylaşımı Durdur" : (canScreen ? "Ekran Paylaş" : "Ekran (Destek Yok)");
    scrBtn.classList.toggle("is-active", isSharingScreen);

    const brdBtn = $("#cdBtnBoard");
    brdBtn.hidden = !isHost;
    brdBtn.textContent = roomDoc?.boardActive ? "Tahtayı Kapat" : "Ortak Tahta / PDF";
    brdBtn.classList.toggle("is-active", !!roomDoc?.boardActive);

    const handBtn = $("#cdBtnHand");
    handBtn.textContent = handRaised ? "El İndir" : "El Kaldır";
    handBtn.classList.toggle("is-active", handRaised);

    const chatBtn = $("#cdBtnChat");
    chatBtn.textContent = unreadChat > 0 ? `Sohbet (${unreadChat})` : "Sohbet";
    chatBtn.classList.toggle("is-active", sideTab === "chat");

    const pplBtn = $("#cdBtnPeople");
    const raisedCount = Array.from(peers.values()).filter((p) => p.handRaised).length;
    pplBtn.textContent = raisedCount > 0 ? `Katılımcılar (${peers.size} · ✋${raisedCount})` : `Katılımcılar (${peers.size}/${maxPeers})`;
    pplBtn.classList.toggle("is-active", sideTab === "people");

    $("#cdBtnLeave").textContent = isHost ? "Dersi Bitir" : "Ayrıl";
    $("#cdLayoutBtn").textContent = layoutMode === "gallery" ? "Görünüm: Izgara" : "Görünüm: Odak";

    const gDrawBtn = $("#cdGlobalDraw");
    if (gDrawBtn) {
      gDrawBtn.textContent = roomDoc?.allowStudentDraw ? "Tahta İzni: Herkes" : "Tahta İzni: Kapalı";
      gDrawBtn.classList.toggle("primary", !!roomDoc?.allowStudentDraw);
    }
  }

  function renderDrawer() {
    const drawer = $("#cdDrawer");
    const chatPane = $("#cdChatPane");
    const peoplePane = $("#cdPeoplePane");
    const hostControls = $("#cdHostControls");
    if (!drawer) return;

    drawer.hidden = !sideTab;
    chatPane.hidden = sideTab !== "chat";
    peoplePane.hidden = sideTab !== "people";
    hostControls.hidden = myRole !== "host";

    drawer.querySelectorAll("[data-dtab]").forEach((b) => b.classList.toggle("is-active", b.dataset.dtab === sideTab));

    if (sideTab === "chat") {
      unreadChat = 0;
      const listEl = $("#cdChatList");
      if (listEl) {
        listEl.innerHTML = chatList.length === 0
          ? `<p class="mu sm center" style="margin-top:24px">Henüz mesaj yok.</p>`
          : chatList.map((m) => `
            <div class="cd-chat-msg ${m.role === "host" ? "is-host" : ""}">
              <div class="cd-chat-meta">
                <strong>${E(m.name)}${m.role === "host" ? " · Öğretmen" : ""}</strong>
                <span>${fmtClockTime(m.ts)}</span>
              </div>
              <div class="cd-chat-text">${E(m.text)}</div>
            </div>`).join("");
        listEl.scrollTop = listEl.scrollHeight;
      }
    }

    if (sideTab === "people") {
      const listEl = $("#cdPeopleList");
      const sorted = Array.from(peers.values()).sort((a, b) => {
        if (a.role === "host" && b.role !== "host") return -1;
        if (b.role === "host" && a.role !== "host") return 1;
        if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
        return a.name.localeCompare(b.name, "tr");
      });
      const isHost = myRole === "host";
      listEl.innerHTML = sorted.map((p) => `
        <div class="cd-person-row">
          <div class="cd-person-info">
            <div class="cd-person-name">${E(p.name)}${p.id === myUid ? " (Sen)" : ""}</div>
            <div class="cd-person-sub">
              ${p.role === "host" ? "Öğretmen" : "Öğrenci"}
              · ${p.audio ? "Ses açık" : "Sessiz"}
              ${p.handRaised ? " · ✋ Söz istiyor" : ""}
              ${p.role !== "host" && (roomDoc?.allowStudentDraw || p.canDraw) ? " · Tahta" : ""}
              ${p.role !== "host" && p.canShare ? " · Ekran" : ""}
            </div>
          </div>
          ${isHost && p.role !== "host" ? `
            <div class="cd-person-acts">
              ${p.handRaised ? `<button type="button" class="btn sm" data-pact="lower-hand" data-pid="${E(p.id)}">El İndir</button>` : ""}
              ${p.audio ? `<button type="button" class="btn sm" data-pact="mute-one" data-pid="${E(p.id)}">Sustur</button>` : ""}
              <button type="button" class="btn sm ${p.canDraw ? "primary" : ""}" data-pact="toggle-draw" data-pid="${E(p.id)}">${p.canDraw ? "Tahtayı Al" : "Tahta Ver"}</button>
              <button type="button" class="btn sm ${p.canShare ? "primary" : ""}" data-pact="toggle-share" data-pid="${E(p.id)}">${p.canShare ? "Ekranı Al" : "Ekran İzni"}</button>
              <button type="button" class="btn sm danger" data-pact="kick" data-pid="${E(p.id)}">Çıkar</button>
            </div>` : ""}
        </div>`).join("");

      listEl.querySelectorAll("[data-pact]").forEach((btn) => {
        btn.onclick = () => {
          const act = btn.dataset.pact;
          const pid = btn.dataset.pid;
          const target = peers.get(pid);
          if (!target) return;
          if (act === "lower-hand") fb.roomPeerUpdate(roomCode, pid, { handRaised: false }).catch(() => { });
          else if (act === "mute-one") fb.roomPeerUpdate(roomCode, pid, { audio: false, forceMuteSeq: (target.forceMuteSeq || 0) + 1 }).catch(() => { });
          else if (act === "toggle-draw") fb.roomPeerUpdate(roomCode, pid, { canDraw: !target.canDraw }).catch(() => { });
          else if (act === "toggle-share") fb.roomPeerUpdate(roomCode, pid, { canShare: !target.canShare }).catch(() => { });
          else if (act === "kick") fb.roomPeerUpdate(roomCode, pid, { kicked: true, online: false }).catch(() => { });
        };
      });
    }

    renderDockAndTopbar();
    if (roomDoc?.boardActive && !minimizeStage) requestAnimationFrame(() => mathBoard?.resize());
  }

  /* ---------- ADIM 4: FİRESTORE ABONELİKLERİ VE WEBRTC P2P MESH ---------- */
  mesh = createPeerMesh({
    getMyId: () => myUid,
    sendSignal: (to, kind, payload) => fb.roomSignalSend(roomCode, to, myUid, kind, payload).catch(() => { }),
    onRemoteStream(peerId, stream, track, ended) {
      if (detached) return;
      let list = remoteStreams.get(peerId) || [];
      if (ended) {
        list = list.filter((s) => s.getTracks().some((t) => t.readyState === "live"));
        remoteStreams.set(peerId, list);
        renderStageAndTiles();
        return;
      }
      if (!list.some((s) => s.id === stream.id)) {
        list.push(stream);
        remoteStreams.set(peerId, list);
        stream.onremovetrack = () => {
          if (detached) return;
          const cur = (remoteStreams.get(peerId) || []).filter((s) => s.getTracks().some((t) => t.readyState === "live"));
          remoteStreams.set(peerId, cur);
          renderStageAndTiles();
        };
      }
      if (!isAppleTouch && stream.getAudioTracks().length && !speakMonitors.has(stream.id)) {
        const stop = createSpeakingMonitor(stream, (spk) => {
          const had = speakingPeers.has(peerId);
          if (spk !== had) {
            if (spk) speakingPeers.add(peerId);
            else speakingPeers.delete(peerId);
            updateSpeakingRings();
          }
        });
        speakMonitors.set(stream.id, stop);
      }
      renderStageAndTiles();
    },
    onPeerClosed(peerId) {
      remoteStreams.delete(peerId);
      audioStreamCache.delete(peerId);
      videoStreamCache.delete(`cam:${peerId}`);
      videoStreamCache.delete(`scr:${peerId}`);
      videoStreamCache.delete(`pin:${peerId}`);
      speakingPeers.delete(peerId);
      renderStageAndTiles();
    },
  });

  if (localStream) mesh.setLocalStream("main", localStream);

  try {
    await fb.roomPeerJoin(roomCode, myUid, {
      name: myName || (myRole === "host" ? "Öğretmen" : "Öğrenci"),
      role: myRole,
      device: detectDeviceKind(),
      audio: wantMic,
      video: wantCam,
      canDraw: myRole === "host",
      canShare: myRole === "host",
    });
  } catch (err) {
    toast(msg(err), "err");
    cleanupAll(false);
    location.hash = "#/canli-ders";
    return;
  }
  if (detached) return;

  presence = createPresenceController({ fb, code: roomCode, myUid });

  unsubRoom = fb.roomWatch(roomCode, (docData) => {
    if (detached) return;
    if (!docData || !docData.open) {
      toast("Öğretmen dersi sonlandırdı.");
      cleanupAll(false);
      location.hash = myRole === "host" ? "#/canli-ders" : "#/";
      return;
    }
    const prevBoardActive = !!roomDoc?.boardActive;
    roomDoc = docData;
    if (!prevBoardActive && docData.boardActive) minimizeStage = false;
    if (docData.reaction && docData.reaction.id && docData.reaction.id !== lastReactionId) {
      lastReactionId = docData.reaction.id;
      if ((Date.now() - (docData.reaction.at || 0)) < 5000) {
        spawnReaction(docData.reaction.name, docData.reaction.kind);
      }
    }
    if (mathBoard) {
      mathBoard.applyRoomMeta(docData);
      mathBoard.refreshPermissions();
    }
    if (docData.boardActive || mathBoard) watchStrokesFor(docData.pageKey);
    renderStageAndTiles();
    renderDockAndTopbar();
  });

  let initialPeersLoaded = false;
  unsubPeers = fb.roomPeersWatch(roomCode, (list) => {
    if (detached) return;
    const now = Date.now();
    const nextMap = new Map();
    const aliveIds = new Set();

    for (const p of list) {
      if (p.id === myUid) {
        if (p.kicked) {
          toast("Öğretmen tarafından dersten çıkarıldınız.", "err");
          cleanupAll(true);
          location.hash = "#/";
          return;
        }
        if ((p.forceMuteSeq || 0) > lastForceMuteSeq) {
          lastForceMuteSeq = p.forceMuteSeq;
          wantMic = false;
          if (localStream) localStream.getAudioTracks().forEach((t) => { t.enabled = false; });
          toast("Öğretmen mikrofonunuzu sessize aldı.");
        }
        handRaised = !!p.handRaised;
        if (!p.canShare && myRole !== "host" && isSharingScreen) stopScreenShare();
      }

      if (!isPeerAlive(p, now)) continue;
      nextMap.set(p.id, p);
      aliveIds.add(p.id);

      const prev = peers.get(p.id);
      if (p.id !== myUid) {
        if (initialPeersLoaded && !prev) {
          audio.ok();
          toast(`${p.name} derse katıldı.`);
        }
        if (prev && !prev.handRaised && p.handRaised) {
          audio.tick();
          toast(`${p.name} söz istiyor ✋`);
        }
        mesh.connectTo(p.id);
      }
    }

    for (const oldId of peers.keys()) {
      if (oldId !== myUid && !aliveIds.has(oldId)) {
        const left = peers.get(oldId);
        mesh.removePeer(oldId);
        remoteStreams.delete(oldId);
        speakingPeers.delete(oldId);
        if (pinnedPeerId === oldId) pinnedPeerId = null;
        if (left && initialPeersLoaded) toast(`${left.name} dersten ayrıldı.`);
      }
    }

    initialPeersLoaded = true;
    peers = nextMap;
    mathBoard?.refreshPermissions();
    renderStageAndTiles();
    renderDrawer();
  });

  unsubSignals = fb.roomSignalsWatch(roomCode, myUid, (sig) => {
    if (!detached) mesh.handleSignal(sig.from, sig.kind, sig.payload);
  });

  unsubChat = fb.roomChatWatch(roomCode, (list) => {
    if (detached) return;
    if (lastChatCount > 0 && list.length > lastChatCount && sideTab !== "chat") {
      const newest = list[list.length - 1];
      if (newest && newest.sender !== myUid) unreadChat += (list.length - lastChatCount);
    }
    lastChatCount = list.length;
    chatList = list;
    renderDrawer();
  });

  // Öğretmen kopan/bayatlayan katılımcıları otomatik temizler
  if (myRole === "host") {
    pruneTimer = setInterval(async () => {
      if (detached) return;
      try {
        const list = await fb.roomPeersList(roomCode);
        const now = Date.now();
        for (const p of list) {
          if (p.id !== myUid && !p.kicked && !isPeerAlive(p, now)) {
            fb.roomPeerLeave(roomCode, p.id).catch(() => { });
          }
        }
      } catch { }
    }, 15000);
  }

  /* ---------- KONTROL DÜĞMELERİ ---------- */
  window.addEventListener("pointerdown", onRoomGesture);
  $("#cdAudioUnlockBtn").onclick = () => {
    unlockRoomMedia();
    toast("Katılımcı sesleri açıldı.");
  };
  $("#cdCopyCodeBtn").onclick = async () => {
    const ok = await copyText(inviteUrl());
    toast(ok ? `Davet bağlantısı kopyalandı (${roomCode}).` : "Kopyalanamadı.", ok ? "ok" : "err");
  };
  $("#cdInviteBtn").onclick = openInviteModal;

  $("#cdMiniCamBtn").onclick = () => {
    minimizeCams = !minimizeCams;
    renderStageAndTiles();
  };
  $("#cdMiniStageBtn").onclick = () => {
    minimizeStage = !minimizeStage;
    renderStageAndTiles();
  };
  $("#cdRestoreStage").onclick = () => {
    minimizeStage = false;
    layoutMode = "auto";
    renderStageAndTiles();
    renderDockAndTopbar();
  };
  $("#cdLayoutBtn").onclick = () => {
    layoutMode = layoutMode === "gallery" ? "auto" : "gallery";
    if (layoutMode === "gallery") pinnedPeerId = null;
    else minimizeStage = false;
    renderStageAndTiles();
    renderDockAndTopbar();
  };

  $("#cdLockBtn").onclick = () => {
    if (myRole !== "host") return;
    const next = !roomDoc?.locked;
    fb.roomUpdate(roomCode, { locked: next }).catch(() => { });
    toast(next ? "Oda yeni katılımlara kilitlendi." : "Oda kilidi açıldı.");
  };

  $("#cdBtnMic").onclick = async () => {
    wantMic = !wantMic;
    if (wantMic && (!localStream || !localStream.getAudioTracks().length)) {
      const fresh = await acquireLocalMedia(true, wantCam);
      if (fresh) {
        stopTracks(localStream);
        localStream = fresh;
        mesh.setLocalStream("main", localStream);
      }
    }
    if (localStream) localStream.getAudioTracks().forEach((t) => { t.enabled = wantMic; });
    fb.roomPeerUpdate(roomCode, myUid, { audio: wantMic }).catch(() => { });
    renderDockAndTopbar();
  };

  $("#cdBtnCam").onclick = async () => {
    wantCam = !wantCam;
    if (wantCam && (!localStream || !localStream.getVideoTracks().length)) {
      const fresh = await acquireLocalMedia(wantMic, true);
      if (fresh) {
        stopTracks(localStream);
        localStream = fresh;
        localStream.getAudioTracks().forEach((t) => { t.enabled = wantMic; });
        mesh.setLocalStream("main", localStream);
      }
    } else if (localStream) {
      localStream.getVideoTracks().forEach((t) => { t.enabled = wantCam; });
    }
    fb.roomPeerUpdate(roomCode, myUid, { video: wantCam }).catch(() => { });
    renderStageAndTiles();
    renderDockAndTopbar();
  };

  async function stopScreenShare() {
    stopTracks(screenStream);
    screenStream = null;
    isSharingScreen = false;
    mesh.setLocalStream("screen", null);
    fb.roomPeerUpdate(roomCode, myUid, { sharing: false, shareKind: null, screenStreamId: null }).catch(() => { });
    renderStageAndTiles();
    renderDockAndTopbar();
  }

  $("#cdBtnScreen").onclick = async () => {
    if (!canIShareScreen()) return toast("Ekran paylaşımı için öğretmenden izin gerekiyor.", "err");
    if (isSharingScreen) return stopScreenShare();
    if (!canScreen) {
      return toast("Bu tarayıcı (ör. iPadOS/iOS Safari) ekran paylaşımını desteklemiyor. Kamera, ses ve Ortak Tahta / PDF ile devam edebilirsin.", "err");
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: RTC_CONFIG.screenConstraints,
        audio: true,
      });
      screenStream = stream;
      isSharingScreen = true;
      minimizeStage = false;
      layoutMode = "auto";
      const vt = stream.getVideoTracks()[0];
      if (vt) vt.onended = () => stopScreenShare();
      mesh.setLocalStream("screen", stream);
      await fb.roomPeerUpdate(roomCode, myUid, { sharing: true, shareKind: "screen", screenStreamId: stream.id });
      if (roomDoc?.boardActive && myRole === "host") {
        await fb.roomUpdate(roomCode, { boardActive: false });
      }
      renderStageAndTiles();
      renderDockAndTopbar();
      toast("Ekranın paylaşılıyor (10–15 fps · kameran ve sesin açık kalır).");
    } catch (err) {
      if (err?.name !== "NotAllowedError") toast("Ekran paylaşımı başlatılamadı.", "err");
    }
  };

  $("#cdBtnBoard").onclick = () => {
    if (myRole !== "host") return;
    const next = !roomDoc?.boardActive;
    if (next) { minimizeStage = false; layoutMode = "auto"; }
    fb.roomUpdate(roomCode, { boardActive: next }).catch(() => { });
  };

  $("#cdBtnHand").onclick = () => {
    handRaised = !handRaised;
    fb.roomPeerUpdate(roomCode, myUid, { handRaised }).catch(() => { });
    renderDockAndTopbar();
  };

  const reactPop = $("#cdReactPop");
  $("#cdBtnReact").onclick = (e) => {
    e.stopPropagation();
    reactPop.hidden = !reactPop.hidden;
  };
  reactPop.querySelectorAll("[data-react]").forEach((btn) => {
    btn.onclick = () => {
      reactPop.hidden = true;
      fb.roomUpdate(roomCode, {
        reaction: { id: "r_" + Date.now().toString(36), peerId: myUid, name: myName, kind: btn.dataset.react, at: Date.now() },
      }).catch(() => { });
    };
  });
  view.addEventListener("click", () => { if (reactPop) reactPop.hidden = true; });

  const toggleDrawer = (tab) => { sideTab = sideTab === tab ? null : tab; renderDrawer(); };
  $("#cdBtnChat").onclick = () => toggleDrawer("chat");
  $("#cdBtnPeople").onclick = () => toggleDrawer("people");
  $("#cdDrawerClose").onclick = () => { sideTab = null; renderDrawer(); };
  view.querySelectorAll("[data-dtab]").forEach((b) => { b.onclick = () => { sideTab = b.dataset.dtab; renderDrawer(); }; });

  $("#cdChatForm").onsubmit = (e) => {
    e.preventDefault();
    const inp = $("#cdChatInput");
    const text = (inp.value || "").trim();
    if (!text) return;
    inp.value = "";
    fb.roomChatSend(roomCode, myUid, myName, myRole, text).catch((err) => toast(msg(err), "err"));
  };

  $("#cdMuteAll").onclick = () => {
    for (const p of peers.values()) {
      if (p.role !== "host") {
        fb.roomPeerUpdate(roomCode, p.id, { audio: false, forceMuteSeq: (p.forceMuteSeq || 0) + 1 }).catch(() => { });
      }
    }
    toast("Tüm öğrenciler sessize alındı.");
  };
  $("#cdLowerHands").onclick = () => {
    for (const p of peers.values()) {
      if (p.handRaised) fb.roomPeerUpdate(roomCode, p.id, { handRaised: false }).catch(() => { });
    }
    toast("Tüm eller indirildi.");
  };
  $("#cdGlobalDraw").onclick = () => {
    fb.roomUpdate(roomCode, { allowStudentDraw: !roomDoc?.allowStudentDraw }).catch(() => { });
  };

  $("#cdBtnLeave").onclick = () => {
    if (myRole !== "host") {
      cleanupAll(true);
      location.hash = "#/";
      return;
    }
    const m = openGameModal({
      root: view,
      html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Canlı Ders</p>
          <h2 class="jp-modal-title">Oturumdan ayrıl</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <p style="margin:0 0 16px;color:#334155">Dersi tüm öğrenciler için tamamen sonlandırıp geçici verileri temizleyebilir ya da sadece kendin ayrılabilirsin.</p>
      <div class="jp-modal-footer">
        <button type="button" class="jp-btn subtle" id="cdOnlyLeave">Sadece Ayrıl</button>
        <button type="button" class="jp-btn danger" id="cdEndAll">Dersi Herkes İçin Bitir</button>
      </div>`,
    });
    m.box.querySelector("[data-x]").onclick = m.close;
    m.box.querySelector("#cdOnlyLeave").onclick = () => {
      m.close();
      cleanupAll(true);
      location.hash = "#/canli-ders";
    };
    m.box.querySelector("#cdEndAll").onclick = async () => {
      m.close();
      cleanupAll(false);
      await fb.roomEnd(roomCode);
      location.hash = "#/canli-ders";
    };
  };

  renderStageAndTiles();
  renderDockAndTopbar();
}
