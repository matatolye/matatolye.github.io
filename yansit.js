// MatAtölye · Akıllı Tahta Yansıtma Stüdyosu (100% Firebase Firestore + WebRTC P2P — GitHub Pages Uyumlu)
import { QR } from "./qr.js";
import { onDetach } from "./perf.js";
import { createGameAudio, copyText } from "./game-common.js";
import { RTC_CONFIG } from "./rtc-config.js";
import {
  makeRoomCode,
  detectDeviceKind,
  supportsScreenShare,
  isPeerAlive,
  createPresenceController,
  createPeerMesh,
  createMathBoard,
  encodeCanvasForFirestore,
} from "./rt-client.js";
import { etiket } from "./konular.js";
import { soruSecModal, soruGorselGetir, gorselBoyutuOlc } from "./soru-kaynak.js";

function openBoardQuestionPicker({ fb, uid, E, root, toast, boardApi }) {
  soruSecModal({
    fb,
    uid,
    E,
    root,
    etiketFn: (k) => etiket(k, true),
    title: "Tahtaya soru ekle",
    onPick: async (q) => {
      const src = await soruGorselGetir(fb, uid, q).catch(() => null);
      if (!src) return toast("Soru görseli yüklenemedi.", "err");
      const size = await gorselBoyutuOlc(src).catch(() => null);
      const aspect = size && size.h ? Math.max(0.45, Math.min(2.6, size.w / size.h)) : (16 / 10);
      const lbl = q.altBaslik || (q.kod ? etiket(q.kod, true) : "") || q.topic || "Soru";
      boardApi.pushFrozenImage(src, aspect, String(lbl).slice(0, 80));
      toast("Soru tahtaya eklendi.");
    },
  });
}

const CAST_CODE_KEY = (uid) => `mt_cast_code_${uid}`;

function saveCastCode(uid, code) {
  try {
    if (code) localStorage.setItem(CAST_CODE_KEY(uid), code);
    else localStorage.removeItem(CAST_CODE_KEY(uid));
  } catch { }
}

function loadCastCode(uid) {
  try { return localStorage.getItem(CAST_CODE_KEY(uid)) || ""; } catch { return ""; }
}

const deviceLabel = (d) => (d === "tablet" ? "Tablet" : d === "phone" ? "Telefon" : "Bilgisayar");

function captureVideoFrame(videoEl) {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return null;
  const c = document.createElement("canvas");
  c.width = videoEl.videoWidth;
  c.height = videoEl.videoHeight;
  c.getContext("2d").drawImage(videoEl, 0, 0, c.width, c.height);
  return encodeCanvasForFirestore(c, 1260, 680_000);
}

/* ====================== 1. AKILLI TAHTA ALICI EKRANI (#/yansit) ====================== */
export async function yansitAlView(ctx) {
  const { view, $, E, fb, uid, profile, toast, msg } = ctx;
  const audio = createGameAudio();
  const hostName = profile?.name?.trim() || "Öğretmen";

  let detached = false;
  let roomCode = loadCastCode(uid);
  let roomDoc = null;
  let peers = new Map();
  let remoteStreams = new Map(); // peerId -> MediaStream
  let activeMediaPeerId = null;
  let showQrDrawer = false;
  let mutedAudio = false;
  let mathBoard = null;
  let currentPageKey = "";

  let unsubRoom = null;
  let unsubPeers = null;
  let unsubSignals = null;
  let unsubStrokes = null;
  let presence = null;
  let pruneTimer = null;

  view.innerHTML = `<div class="rt-page">
    <div class="rt-head">
      <div class="rt-head-left">
        <a class="jp-back-link" href="#/" style="margin-bottom:4px">← Ana sayfa</a>
        <h1>Tahtaya Yansıt</h1>
        <p class="rt-sub">Bilgisayar ekranını, telefon belge kamerasını veya tablet PDF çözümünü Firebase üzerinden anında bu tahtaya aktar.</p>
      </div>
      <div class="rt-head-actions">
        <span class="rt-conn-meta" id="ynStatus">Oturum hazırlanıyor…</span>
        <button type="button" class="btn sm" id="ynToggleQr">QR / Bağlantı</button>
        <button type="button" class="btn sm" id="ynOpenBoard">PDF & Tahta</button>
        <button type="button" class="btn sm" id="ynFullscreen">Tam Ekran</button>
        <button type="button" class="btn sm" id="ynNewCode">Yeni Kod</button>
      </div>
    </div>

    <div class="rt-qr-strip" id="ynQrStrip" hidden></div>

    <div class="rt-stage-shell" id="ynStageShell">
      <div class="rt-idle-grid" id="ynIdleView">
        <section class="rt-qr-panel">
          <div class="rt-qr-frame" id="ynMainQr"></div>
          <div class="rt-code-display" id="ynCodeDisplay">------</div>
          <div class="rt-qr-btns">
            <button type="button" class="btn primary" id="ynCopyLink">Bağlantıyı kopyala</button>
            <a class="btn" id="ynOpenSender" href="#/yansit-baglan" target="_blank" rel="noopener">Gönderici ekranını aç</a>
          </div>
          <p class="rt-qr-note">QR kodu telefon/tabletle okut veya bu kodu başka bir bilgisayardan <strong>#/yansit-baglan</strong> sayfasına gir.</p>
        </section>

        <section class="rt-guide-panel">
          <h2>Bağlı cihazla neler yapabilirsin?</h2>
          <div class="rt-mode-list">
            <div class="rt-mode-row">
              <div class="rt-mode-num">01</div>
              <div>
                <strong>Bilgisayar Ekranını Yansıt</strong>
                <p>Laptop veya Windows tabletten tam ekran, tek pencere ya da sekme görüntüsünü düşük bant genişliğinde (10–15 fps) tahtaya ver.</p>
              </div>
            </div>
            <div class="rt-mode-row">
              <div class="rt-mode-num">02</div>
              <div>
                <strong>Telefonu Belge Kamerası Yap</strong>
                <p>iPhone veya Android telefonun arka kamerasıyla defter, kitap ya da öğrenci çözümünü yansıt; tek tuşla kareyi dondurup üzerinde çöz.</p>
              </div>
            </div>
            <div class="rt-mode-row">
              <div class="rt-mode-num">03</div>
              <div>
                <strong>Tablet / Telefondan PDF Aç & Kalemle Çöz</strong>
                <p>iPad, Android tablet veya bilgisayardan PDF aç; kalem, fosforlu, koordinat düzlemi ve lazer işaretçi ile tahtaya eşzamanlı yaz.</p>
              </div>
            </div>
          </div>
          <div class="rt-guide-foot">
            <button type="button" class="btn primary" id="ynStartBoardNow">Boş Matematik Tahtasını / PDF'i Şimdi Aç</button>
          </div>
        </section>
      </div>

      <div class="rt-video-stage" id="ynVideoStage" hidden>
        <video id="ynRemoteVideo" autoplay playsinline></video>
        <div class="rt-stage-bar">
          <span class="rt-stage-label" id="ynVideoLabel">Canlı Yansıtma</span>
          <div class="rt-stage-bar-btns">
            <button type="button" class="rt-bar-btn" id="ynMuteBtn">Ses Açık</button>
            <button type="button" class="rt-bar-btn is-gold" id="ynFreezeBtn">Kareyi Dondur & Üzerinde Çöz</button>
            <button type="button" class="rt-bar-btn" id="ynSwitchBoardBtn">Tahtaya Geç</button>
            <button type="button" class="rt-bar-btn" id="ynFsInnerBtn">Tam Ekran</button>
          </div>
        </div>
      </div>

      <div class="rt-board-stage" id="ynBoardStage" hidden>
        <div class="rt-board-mount" id="ynBoardMount"></div>
      </div>
    </div>
  </div>`;

  const shareUrl = () => `${location.origin}${location.pathname}#/yansit-baglan/${roomCode}`;

  const mesh = createPeerMesh({
    getMyId: () => uid,
    sendSignal: (to, kind, payload) => {
      if (roomCode) fb.roomSignalSend(roomCode, to, uid, kind, payload).catch(() => { });
    },
    onRemoteStream(peerId, stream, track, ended) {
      if (detached) return;
      if (ended) {
        const hasLive = stream.getVideoTracks().some((t) => t.readyState === "live");
        if (!hasLive) {
          remoteStreams.delete(peerId);
          if (activeMediaPeerId === peerId) activeMediaPeerId = null;
          syncStageView();
        }
        return;
      }
      remoteStreams.set(peerId, stream);
      activeMediaPeerId = peerId;
      syncStageView();
    },
  });

  function showRulesWarning(err) {
    const shell = $("#ynStageShell");
    if (!shell) return;
    const isPerm = err?.code === "permission-denied";
    shell.innerHTML = `<div class="da-panel">
      <div class="da-card">
        <h2>${isPerm ? "Firestore güvenlik kuralı gerekiyor" : "Yansıtma oturumu açılamadı"}</h2>
        <p class="mu">${isPerm
          ? "Bu özelliğin canlı sitede çalışması için güncellenen firestore.rules dosyasını Firebase Console → Firestore Database → Rules bölümünden yayınlaman gerekir."
          : E(msg(err))}</p>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn primary" id="ynRetryBtn">Yeniden dene</button>
          <a class="btn" href="#/">Ana sayfaya dön</a>
        </div>
      </div>
    </div>`;
    $("#ynRetryBtn").onclick = () => startSession(true);
  }

  function clearListeners() {
    if (unsubRoom) { unsubRoom(); unsubRoom = null; }
    if (unsubPeers) { unsubPeers(); unsubPeers = null; }
    if (unsubSignals) { unsubSignals(); unsubSignals = null; }
    if (unsubStrokes) { unsubStrokes(); unsubStrokes = null; }
    if (presence) { presence.stop(true); presence = null; }
    if (pruneTimer) { clearInterval(pruneTimer); pruneTimer = null; }
    currentPageKey = "";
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

  function renderHeaderStatus() {
    const el = $("#ynStatus");
    if (!el || !roomCode) return;
    const guests = Array.from(peers.values()).filter((p) => p.id !== uid && isPeerAlive(p));
    el.textContent = guests.length > 0
      ? `Kod: ${roomCode} · ${guests.length} cihaz bağlı`
      : `Kod: ${roomCode} · Cihaz bekleniyor`;
  }

  function renderQrInfo() {
    if (!roomCode) return;
    const url = shareUrl();
    let svg = "";
    try { svg = QR.svg(url, 220); } catch { }
    const mainQr = $("#ynMainQr");
    if (mainQr) mainQr.innerHTML = svg;
    const codeEl = $("#ynCodeDisplay");
    if (codeEl) codeEl.textContent = roomCode;
    const senderLink = $("#ynOpenSender");
    if (senderLink) senderLink.href = url;

    const strip = $("#ynQrStrip");
    if (strip) {
      let miniSvg = "";
      try { miniSvg = QR.svg(url, 132); } catch { }
      strip.innerHTML = `
        <div class="rt-qr-mini">${miniSvg}</div>
        <div class="rt-qr-strip-info">
          <div class="rt-code-inline">${E(roomCode)}</div>
          <p class="mu sm" style="margin:4px 0 8px">Yeni cihaz bağlamak için QR kodu okutun veya bağlantıyı paylaşın.</p>
          <div class="row" style="justify-content:flex-start;gap:8px">
            <button type="button" class="btn sm primary" id="ynStripCopy">Bağlantıyı kopyala</button>
            <a class="btn sm" href="${E(url)}" target="_blank" rel="noopener">Gönderici ekranı</a>
            <button type="button" class="btn sm ghost" id="ynStripClose">Gizle</button>
          </div>
        </div>`;
      strip.querySelector("#ynStripCopy").onclick = async () => {
        const ok = await copyText(url);
        toast(ok ? "Yansıtma bağlantısı kopyalandı." : "Kopyalanamadı.", ok ? "ok" : "err");
      };
      strip.querySelector("#ynStripClose").onclick = () => {
        showQrDrawer = false;
        strip.hidden = true;
      };
    }
  }

  function ensureBoardMounted() {
    if (mathBoard) return;
    const mount = $("#ynBoardMount");
    if (!mount) return;
    mathBoard = createMathBoard({
      container: mount,
      canDraw: () => true,
      canLoadDoc: () => true,
      canClear: () => true,
      getMyUid: () => uid,
      onStrokeCommit: (strokeId, data) => fb.roomStrokeAdd(roomCode, strokeId, data).catch(() => { }),
      onUndoStroke: (strokeId) => fb.roomStrokeDelete(roomCode, strokeId).catch(() => { }),
      onClearPage: (pageKey) => fb.roomStrokesClear(roomCode, pageKey).catch(() => { }),
      onBgChange: (boardBg) => fb.roomUpdate(roomCode, { boardBg }).catch(() => { }),
      onPageChange: (p) => fb.roomUpdate(roomCode, {
        castMode: "board",
        pageKey: p.pageKey,
        pageImg: p.pageImg,
        aspect: p.aspect,
        pageNum: p.pageNum,
        pageTotal: p.pageTotal,
        docName: p.docName,
      }).catch((e) => toast(msg(e), "err")),
      onLaserMove: (l) => fb.roomUpdate(roomCode, {
        laser: { peerId: uid, name: hostName, x: l.x, y: l.y, active: l.active, at: Date.now() },
      }).catch(() => { }),
      onPickBankQuestion: (boardApi) => openBoardQuestionPicker({ fb, uid, E, root: view, toast, boardApi }),
      toast,
    });
    if (roomDoc) {
      mathBoard.applyRoomMeta(roomDoc);
      watchStrokesFor(roomDoc.pageKey);
    }
  }

  function syncStageView() {
    const idleEl = $("#ynIdleView");
    const vidStage = $("#ynVideoStage");
    const boardStage = $("#ynBoardStage");
    const videoEl = $("#ynRemoteVideo");
    if (!idleEl || !vidStage || !boardStage) return;

    const castMode = roomDoc?.castMode || "idle";
    const activeStream = activeMediaPeerId ? remoteStreams.get(activeMediaPeerId) : null;
    const showVideo = (castMode === "screen" || castMode === "camera") && activeStream;
    const showBoard = castMode === "board";

    idleEl.hidden = showVideo || showBoard;
    vidStage.hidden = !showVideo;
    boardStage.hidden = !showBoard;

    if (showVideo && videoEl) {
      videoEl.autoplay = true;
      videoEl.playsInline = true;
      videoEl.setAttribute("webkit-playsinline", "");
      if (videoEl.srcObject !== activeStream) {
        videoEl.srcObject = activeStream;
        videoEl.muted = mutedAudio;
        videoEl.onloadedmetadata = () => { videoEl.play().catch(() => { }); };
        videoEl.play().catch(() => {
          videoEl.muted = true;
          mutedAudio = true;
          videoEl.play().catch(() => { });
          const mb = $("#ynMuteBtn");
          if (mb) mb.textContent = "Sesi Aç";
        });
      } else if (videoEl.paused) {
        videoEl.play().catch(() => {
          videoEl.muted = true;
          mutedAudio = true;
          videoEl.play().catch(() => { });
        });
      }
      const peer = peers.get(activeMediaPeerId);
      const lbl = $("#ynVideoLabel");
      if (lbl) {
        lbl.textContent = `${castMode === "camera" ? "Belge Kamerası" : "Canlı Ekran"} · ${peer?.name || "Bağlı Cihaz"}`;
      }
    }

    if (showBoard) {
      ensureBoardMounted();
      requestAnimationFrame(() => mathBoard?.resize());
    }
  }

  async function startSession(forceNew = false) {
    clearListeners();
    mesh.closeAll();
    remoteStreams.clear();
    activeMediaPeerId = null;

    try {
      if (!forceNew && roomCode) {
        const existing = await fb.roomGet(roomCode);
        const expMs = existing?.expiresAt?.toMillis?.() || 0;
        if (!existing || existing.owner !== uid || !existing.open || existing.kind !== "cast" || expMs < Date.now()) {
          roomCode = "";
        }
      }
      if (!roomCode || forceNew) {
        const oldCode = roomCode;
        roomCode = makeRoomCode(6);
        await fb.roomCreate(roomCode, uid, {
          kind: "cast",
          hostName,
          title: "Akıllı Tahta Yansıtma",
          maxPeers: RTC_CONFIG.maxParticipants,
          castMode: "idle",
        }, RTC_CONFIG.roomTtlMs);
        saveCastCode(uid, roomCode);
        if (forceNew && oldCode) fb.roomEnd(oldCode).catch(() => { });
      }

      await fb.roomPeerJoin(roomCode, uid, {
        name: hostName,
        role: "host",
        device: detectDeviceKind(),
        canDraw: true,
        canShare: true,
      });
      if (detached) return;

      presence = createPresenceController({ fb, code: roomCode, myUid: uid });
      renderQrInfo();
      renderHeaderStatus();

      const seenGuests = new Set();
      let initialPeers = true;

      unsubRoom = fb.roomWatch(roomCode, (docData) => {
        if (detached || !docData) return;
        roomDoc = docData;
        if (mathBoard) mathBoard.applyRoomMeta(docData);
        if (docData.castMode === "board" || mathBoard) watchStrokesFor(docData.pageKey);
        syncStageView();
      }, showRulesWarning);

      unsubPeers = fb.roomPeersWatch(roomCode, (list) => {
        if (detached) return;
        const now = Date.now();
        const nextMap = new Map();
        const aliveIds = new Set();
        for (const p of list) {
          if (!isPeerAlive(p, now)) continue;
          nextMap.set(p.id, p);
          aliveIds.add(p.id);
          if (p.id !== uid) {
            if (!initialPeers && !seenGuests.has(p.id)) {
              audio.ok();
              toast(`${p.name} (${deviceLabel(p.device)}) bağlandı.`);
            }
            seenGuests.add(p.id);
            mesh.connectTo(p.id);
            if (p.sharing) activeMediaPeerId = p.id;
          }
        }
        initialPeers = false;
        for (const oldId of peers.keys()) {
          if (oldId !== uid && !aliveIds.has(oldId)) {
            mesh.removePeer(oldId);
            remoteStreams.delete(oldId);
            if (activeMediaPeerId === oldId) activeMediaPeerId = null;
          }
        }
        peers = nextMap;
        renderHeaderStatus();
        syncStageView();
      }, showRulesWarning);

      unsubSignals = fb.roomSignalsWatch(roomCode, uid, (sig) => {
        if (!detached) mesh.handleSignal(sig.from, sig.kind, sig.payload);
      });

      pruneTimer = setInterval(async () => {
        if (detached || !roomCode) return;
        try {
          const list = await fb.roomPeersList(roomCode);
          const now = Date.now();
          for (const p of list) {
            if (p.id !== uid && !isPeerAlive(p, now)) {
              fb.roomPeerLeave(roomCode, p.id).catch(() => { });
            }
          }
        } catch { }
      }, 18000);
    } catch (e) {
      showRulesWarning(e);
    }
  }

  $("#ynCopyLink").onclick = async () => {
    const ok = await copyText(shareUrl());
    toast(ok ? "Yansıtma bağlantısı kopyalandı." : "Kopyalanamadı.", ok ? "ok" : "err");
  };
  $("#ynToggleQr").onclick = () => {
    showQrDrawer = !showQrDrawer;
    const strip = $("#ynQrStrip");
    if (strip) strip.hidden = !showQrDrawer;
  };
  const openBoardAction = () => {
    if (!roomCode) return;
    fb.roomUpdate(roomCode, { castMode: "board" }).catch(() => { });
  };
  $("#ynOpenBoard").onclick = openBoardAction;
  $("#ynStartBoardNow").onclick = openBoardAction;
  $("#ynSwitchBoardBtn").onclick = openBoardAction;

  const toggleFullscreen = () => {
    const shell = $("#ynStageShell");
    if (!shell) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
    else shell.requestFullscreen?.().catch(() => toast("Tam ekran bu tarayıcıda desteklenmiyor.", "err"));
  };
  $("#ynFullscreen").onclick = toggleFullscreen;
  $("#ynFsInnerBtn").onclick = toggleFullscreen;

  $("#ynMuteBtn").onclick = () => {
    const videoEl = $("#ynRemoteVideo");
    mutedAudio = !mutedAudio;
    if (videoEl) videoEl.muted = mutedAudio;
    $("#ynMuteBtn").textContent = mutedAudio ? "Sesi Aç" : "Ses Açık";
  };

  $("#ynFreezeBtn").onclick = () => {
    const videoEl = $("#ynRemoteVideo");
    const snap = captureVideoFrame(videoEl);
    if (!snap) return toast("Canlı görüntü henüz hazır değil.", "err");
    ensureBoardMounted();
    mathBoard.pushFrozenImage(snap.dataUrl, snap.aspect, "Dondurulmuş Kare");
    toast("Kare donduruldu! Artık kalemle üzerinde soru çözebilirsin.");
  };

  $("#ynNewCode").onclick = () => {
    startSession(true);
    toast("Yeni yansıtma kodu oluşturuluyor…");
  };

  onDetach(view, () => {
    detached = true;
    clearListeners();
    mathBoard?.destroy();
    mesh.closeAll();
  });

  startSession(false);
}

/* ====================== 2. GÖNDERİCİ CİHAZ EKRANI (#/yansit-baglan/:code) ====================== */
export async function yansitBaglanView(ctx, rawCode = "") {
  const { view, $, E, fb, toast, msg } = ctx;
  const device = detectDeviceKind();
  const canScreen = supportsScreenShare();
  const code = String(rawCode || "").trim().toUpperCase();

  let detached = false;
  let senderName = deviceLabel(device);
  let myUid = null;
  let activeTab = canScreen ? "screen" : "board";
  let activeStream = null;
  let activeShareKind = null;
  let facingMode = "environment";
  let peers = new Map();
  let roomDoc = null;
  let mathBoard = null;
  let currentPageKey = "";

  let unsubRoom = null;
  let unsubPeers = null;
  let unsubSignals = null;
  let unsubStrokes = null;
  let presence = null;

  function stopMediaStream(updatePeer = true) {
    if (activeStream) {
      activeStream.getTracks().forEach((t) => { try { t.stop(); } catch { } });
      activeStream = null;
    }
    activeShareKind = null;
    mesh?.setLocalStream("main", null);
    if (updatePeer && myUid && code) {
      fb.roomPeerUpdate(code, myUid, { sharing: false, shareKind: null }).catch(() => { });
      if (activeTab !== "board") fb.roomUpdate(code, { castMode: "idle" }).catch(() => { });
    }
    const pv = $("#ysPreview");
    if (pv) pv.srcObject = null;
    updateMediaUI();
  }

  let mesh = null;

  onDetach(view, () => {
    detached = true;
    stopMediaStream(false);
    if (unsubRoom) unsubRoom();
    if (unsubPeers) unsubPeers();
    if (unsubSignals) unsubSignals();
    if (unsubStrokes) unsubStrokes();
    presence?.stop(true);
    mathBoard?.destroy();
    mesh?.closeAll();
  });

  if (!code) {
    view.innerHTML = `<div class="da-phone-wrap">
      <div class="da-phone-card">
        <div class="da-phone-brand"><img src="assets/logo.svg" alt="MatAtölye"></div>
        <h1>Tahtaya Bağlan</h1>
        <p class="mu sm">Akıllı tahtadaki 6 haneli yansıtma kodunu girerek ekranını, kameranı veya PDF tahtanı yansıt.</p>
        <form id="ysCodeForm" style="margin-top:14px;text-align:left">
          <label>Tahta kodu
            <input id="ysCodeIn" maxlength="10" required placeholder="Örn. K7M4P2" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800;text-align:center;font-size:1.3rem">
          </label>
          <button type="submit" class="btn primary wide">Tahtaya Bağlan</button>
        </form>
      </div>
    </div>`;
    $("#ysCodeForm").onsubmit = (e) => {
      e.preventDefault();
      const c = ($("#ysCodeIn").value || "").trim().toUpperCase();
      if (c) location.hash = `#/yansit-baglan/${encodeURIComponent(c)}`;
    };
    return;
  }

  view.innerHTML = `<div class="rt-sender-wrap">
    <div class="rt-sender-top">
      <div class="rt-sender-brand">
        <img src="assets/logo.svg" alt="MatAtölye">
        <span class="rt-code-inline">${E(code)}</span>
      </div>
      <span class="rt-conn-meta" id="ysStatus">Tahtaya bağlanıyor…</span>
    </div>

    <div class="rt-sender-tabs" role="tablist">
      <button type="button" class="rt-tab ${activeTab === "screen" ? "is-active" : ""}" data-tab="screen">Ekran Paylaş</button>
      <button type="button" class="rt-tab ${activeTab === "camera" ? "is-active" : ""}" data-tab="camera">Belge Kamerası</button>
      <button type="button" class="rt-tab ${activeTab === "board" ? "is-active" : ""}" data-tab="board">PDF & Kalem Tahtası</button>
    </div>

    <div class="rt-sender-body" id="ysBody">
      <div class="rt-sender-card" id="ysScreenPane" ${activeTab === "screen" ? "" : "hidden"}>
        ${canScreen ? `
          <h2>Bilgisayar Ekranını Tahtaya Yansıt</h2>
          <p class="mu">Tam ekran, tek bir pencere veya tarayıcı sekmesi seçebilirsin (internet dostu 10–15 fps).</p>
          <label class="check" style="margin:12px 0">
            <input type="checkbox" id="ysAudioCheck" checked>
            <span>Sekme / sistem sesini de aktar (desteklenen tarayıcılarda)</span>
          </label>
          <div class="rt-sender-actions">
            <button type="button" class="btn primary" id="ysStartScreen">Ekran Paylaşımını Başlat</button>
            <button type="button" class="btn danger" id="ysStopScreen" hidden>Paylaşımı Durdur</button>
            <button type="button" class="btn" id="ysSnapScreen" hidden>Kareyi Tahtaya Dondur</button>
          </div>
        ` : `
          <h2>Bu Tarayıcı Ekran Paylaşımını Desteklemiyor</h2>
          <p class="mu">iPadOS / iOS Safari ve çoğu mobil tarayıcı işletim sistemi kısıtı nedeniyle ekran yakalamaya izin vermez. Sorun değil — aşağıdaki <strong>canlı araçlar</strong> bu cihazda eksiksiz çalışır:</p>
          <div class="rt-sender-actions" style="margin-top:12px">
            <button type="button" class="btn primary" id="ysGoBoard">PDF & Kalem Tahtasını Aç</button>
            <button type="button" class="btn" id="ysGoCamera">Belge Kamerasını Aç</button>
          </div>
        `}
      </div>

      <div class="rt-sender-card" id="ysCameraPane" ${activeTab === "camera" ? "" : "hidden"}>
        <h2>Canlı Belge Kamerası</h2>
        <p class="mu">Defter, kitap veya öğrenci çözümünü kamerayla tahtaya yansıt; istediğin anda kareyi dondurup üzerinde çiz.</p>
        <div class="rt-sender-actions" style="margin-top:12px">
          <button type="button" class="btn primary" id="ysStartCam">Kamerayı Başlat</button>
          <button type="button" class="btn" id="ysFlipCam" hidden>Kamerayı Çevir</button>
          <button type="button" class="btn" id="ysSnapCam" hidden>Kareyi Dondur & Kalemle Çöz</button>
          <button type="button" class="btn danger" id="ysStopCam" hidden>Kamerayı Durdur</button>
        </div>
      </div>

      <div class="rt-preview-box" id="ysPreviewBox" hidden>
        <video id="ysPreview" autoplay playsinline muted></video>
      </div>

      <div class="rt-sender-board-wrap" id="ysBoardPane" ${activeTab === "board" ? "" : "hidden"}>
        <div class="rt-board-mount" id="ysBoardMount"></div>
      </div>
    </div>
  </div>`;

  function watchStrokesFor(pageKey) {
    const key = pageKey || "default";
    if (key === currentPageKey && unsubStrokes) return;
    currentPageKey = key;
    if (unsubStrokes) { unsubStrokes(); unsubStrokes = null; }
    unsubStrokes = fb.roomStrokesWatch(code, key, (list) => {
      if (!detached && mathBoard) mathBoard.setStrokes(list);
    });
  }

  function ensureSenderBoard() {
    if (mathBoard) return;
    const mount = $("#ysBoardMount");
    if (!mount) return;
    mathBoard = createMathBoard({
      container: mount,
      canDraw: () => true,
      canLoadDoc: () => true,
      canClear: () => true,
      getMyUid: () => myUid || "",
      onStrokeCommit: (strokeId, data) => fb.roomStrokeAdd(code, strokeId, data).catch(() => { }),
      onUndoStroke: (strokeId) => fb.roomStrokeDelete(code, strokeId).catch(() => { }),
      onClearPage: (pageKey) => fb.roomStrokesClear(code, pageKey).catch(() => { }),
      onBgChange: (boardBg) => fb.roomUpdate(code, { boardBg }).catch(() => { }),
      onPageChange: (p) => fb.roomUpdate(code, {
        castMode: "board",
        pageKey: p.pageKey,
        pageImg: p.pageImg,
        aspect: p.aspect,
        pageNum: p.pageNum,
        pageTotal: p.pageTotal,
        docName: p.docName,
      }).catch((e) => toast(msg(e), "err")),
      onLaserMove: (l) => fb.roomUpdate(code, {
        laser: { peerId: myUid, name: senderName, x: l.x, y: l.y, active: l.active, at: Date.now() },
      }).catch(() => { }),
      onPickBankQuestion: (fb.user() && !fb.user().isAnonymous)
        ? (boardApi) => openBoardQuestionPicker({ fb, uid: fb.user().uid, E, root: view, toast, boardApi })
        : null,
      toast,
      compact: device !== "desktop",
    });
    if (roomDoc) {
      mathBoard.applyRoomMeta(roomDoc);
      watchStrokesFor(roomDoc.pageKey);
    }
  }

  function updateMediaUI() {
    const pvBox = $("#ysPreviewBox");
    const isScreen = activeShareKind === "screen";
    const isCam = activeShareKind === "camera";
    if (pvBox) pvBox.hidden = !(activeStream && activeTab !== "board");

    const startSc = $("#ysStartScreen");
    const stopSc = $("#ysStopScreen");
    const snapSc = $("#ysSnapScreen");
    if (startSc) startSc.hidden = isScreen;
    if (stopSc) stopSc.hidden = !isScreen;
    if (snapSc) snapSc.hidden = !isScreen;

    const startCm = $("#ysStartCam");
    const flipCm = $("#ysFlipCam");
    const snapCm = $("#ysSnapCam");
    const stopCm = $("#ysStopCam");
    if (startCm) startCm.hidden = isCam;
    if (flipCm) flipCm.hidden = !isCam;
    if (snapCm) snapCm.hidden = !isCam;
    if (stopCm) stopCm.hidden = !isCam;
  }

  function switchTab(nextTab) {
    activeTab = nextTab;
    view.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("is-active", b.dataset.tab === nextTab));
    $("#ysScreenPane").hidden = nextTab !== "screen";
    $("#ysCameraPane").hidden = nextTab !== "camera";
    $("#ysBoardPane").hidden = nextTab !== "board";

    if (nextTab === "board") {
      ensureSenderBoard();
      fb.roomUpdate(code, { castMode: "board" }).catch(() => { });
      requestAnimationFrame(() => mathBoard?.resize());
    } else if (activeShareKind === nextTab) {
      fb.roomUpdate(code, { castMode: nextTab }).catch(() => { });
    }
    updateMediaUI();
  }

  // Firebase anonim giriş ve odaya katılım
  try {
    if (!fb.user()) await fb.anon();
    if (detached) return;
    myUid = fb.user().uid;

    const existing = await fb.roomGet(code);
    const expMs = existing?.expiresAt?.toMillis?.() || 0;
    if (!existing || existing.kind !== "cast" || !existing.open || expMs < Date.now()) {
      $("#ysBody").innerHTML = `<div class="rt-sender-card">
        <h2>Oturum bulunamadı</h2>
        <p class="err">Bu yansıtma oturumu kapalı veya süresi dolmuş. Tahtadaki güncel QR kodu tekrar okut.</p>
        <a class="btn primary" href="#/yansit-baglan">Başka kod gir</a>
      </div>`;
      return;
    }

    const activePeers = (await fb.roomPeersList(code)).filter((p) => p.id !== myUid && isPeerAlive(p));
    if (activePeers.length >= (existing.maxPeers || RTC_CONFIG.maxParticipants)) {
      $("#ysBody").innerHTML = `<div class="rt-sender-card">
        <h2>Oda dolu</h2>
        <p class="err">Bu oturumda en fazla ${RTC_CONFIG.maxParticipants} cihaz bağlı olabilir.</p>
      </div>`;
      return;
    }

    await fb.roomPeerJoin(code, myUid, {
      name: senderName,
      role: "guest",
      device,
      canDraw: true,
      canShare: true,
    });
    if (detached) return;

    presence = createPresenceController({ fb, code, myUid });
    $("#ysStatus").textContent = `Tahtaya bağlı · ${code}`;

    mesh = createPeerMesh({
      getMyId: () => myUid,
      sendSignal: (to, kind, payload) => fb.roomSignalSend(code, to, myUid, kind, payload).catch(() => { }),
    });

    unsubRoom = fb.roomWatch(code, (docData) => {
      if (detached) return;
      if (!docData || !docData.open) {
        toast("Tahta oturumu kapatıldı.");
        location.hash = "#/yansit-baglan";
        return;
      }
      roomDoc = docData;
      if (mathBoard) mathBoard.applyRoomMeta(docData);
      if (activeTab === "board" || mathBoard) watchStrokesFor(docData.pageKey);
    });

    unsubPeers = fb.roomPeersWatch(code, (list) => {
      if (detached) return;
      const now = Date.now();
      const aliveIds = new Set();
      for (const p of list) {
        if (!isPeerAlive(p, now)) continue;
        aliveIds.add(p.id);
        peers.set(p.id, p);
        if (p.id !== myUid) mesh.connectTo(p.id);
      }
      for (const oldId of Array.from(peers.keys())) {
        if (!aliveIds.has(oldId)) {
          peers.delete(oldId);
          mesh.removePeer(oldId);
        }
      }
    });

    unsubSignals = fb.roomSignalsWatch(code, myUid, (sig) => {
      if (!detached) mesh.handleSignal(sig.from, sig.kind, sig.payload);
    });

    if (activeTab === "board") {
      ensureSenderBoard();
      fb.roomUpdate(code, { castMode: "board" }).catch(() => { });
    }
  } catch (e) {
    $("#ysBody").innerHTML = `<div class="rt-sender-card">
      <h2>Bağlanılamadı</h2>
      <p class="err">${E(msg(e))}</p>
    </div>`;
    return;
  }

  async function startScreenShare() {
    if (!canScreen) {
      return toast("Bu tarayıcı ekran paylaşımını desteklemiyor. PDF & Kalem Tahtasını kullanabilirsin.", "err");
    }
    stopMediaStream(false);
    try {
      const wantAudio = !!$("#ysAudioCheck")?.checked;
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: RTC_CONFIG.screenConstraints,
        audio: wantAudio,
      });
      activeStream = stream;
      activeShareKind = "screen";
      const vt = stream.getVideoTracks()[0];
      if (vt) vt.onended = () => stopMediaStream(true);

      const pv = $("#ysPreview");
      if (pv) pv.srcObject = stream;
      mesh.setLocalStream("main", stream);
      for (const p of peers.values()) {
        if (p.id !== myUid) mesh.connectTo(p.id);
      }
      await fb.roomPeerUpdate(code, myUid, { sharing: true, shareKind: "screen" });
      await fb.roomUpdate(code, { castMode: "screen" });
      updateMediaUI();
      toast("Ekranın akıllı tahtaya yansıtılıyor!");
    } catch (err) {
      if (err?.name !== "NotAllowedError") toast("Ekran paylaşımı başlatılamadı.", "err");
    }
  }

  async function startCameraShare() {
    stopMediaStream(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode }, ...RTC_CONFIG.docCameraConstraints },
        audio: false,
      });
      activeStream = stream;
      activeShareKind = "camera";
      const pv = $("#ysPreview");
      if (pv) pv.srcObject = stream;
      mesh.setLocalStream("main", stream);
      for (const p of peers.values()) {
        if (p.id !== myUid) mesh.connectTo(p.id);
      }
      await fb.roomPeerUpdate(code, myUid, { sharing: true, shareKind: "camera" });
      await fb.roomUpdate(code, { castMode: "camera" });
      updateMediaUI();
      toast("Belge kamerası tahtaya yansıtılıyor!");
    } catch {
      toast("Kamera izni alınamadı veya kamera bulunamadı.", "err");
    }
  }

  function freezeToBoard() {
    const pv = $("#ysPreview");
    const snap = captureVideoFrame(pv);
    if (!snap) return toast("Önce canlı görüntü başlamalı.", "err");
    switchTab("board");
    ensureSenderBoard();
    mathBoard.pushFrozenImage(snap.dataUrl, snap.aspect, "Belge Kamerası Karesi");
    toast("Kare tahtaya aktarıldı! Şimdi kalemle üzerinde çözebilirsin.");
  }

  view.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => switchTab(b.dataset.tab); });
  const btnStartSc = $("#ysStartScreen");
  if (btnStartSc) btnStartSc.onclick = startScreenShare;
  const btnStopSc = $("#ysStopScreen");
  if (btnStopSc) btnStopSc.onclick = () => stopMediaStream(true);
  const btnSnapSc = $("#ysSnapScreen");
  if (btnSnapSc) btnSnapSc.onclick = freezeToBoard;
  const btnGoBoard = $("#ysGoBoard");
  if (btnGoBoard) btnGoBoard.onclick = () => switchTab("board");
  const btnGoCam = $("#ysGoCamera");
  if (btnGoCam) btnGoCam.onclick = () => switchTab("camera");

  $("#ysStartCam").onclick = startCameraShare;
  $("#ysStopCam").onclick = () => stopMediaStream(true);
  $("#ysSnapCam").onclick = freezeToBoard;
  $("#ysFlipCam").onclick = () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    startCameraShare();
  };
}
