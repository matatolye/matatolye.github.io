// MatAtölye · Firebase Tabanlı WebRTC P2P Mesh (Maks. 4 Kişi), Presence Temizliği ve Ortak PDF/Matematik Tahtası Motoru
import { openFile } from "./pdfmotor.js";
import { RTC_CONFIG } from "./rtc-config.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeRoomCode(len = 6) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[arr[i] % CODE_CHARS.length];
  return out;
}

export function detectDeviceKind() {
  const ua = navigator.userAgent || "";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    return "tablet";
  }
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return "phone";
  return "desktop";
}

export function supportsScreenShare() {
  return !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
}

export function isPeerAlive(peer, now = Date.now()) {
  if (!peer || peer.kicked || peer.online === false) return false;
  const last = Math.max(peer.beatMs || 0, peer.joinedAt || 0);
  if (!last) return true;
  return (now - last) < RTC_CONFIG.presenceStaleMs;
}

/* ====================== 1. FIREBASE PRESENCE & KOPMA TEMİZLİĞİ ====================== */
export function createPresenceController({ fb, code, myUid }) {
  let stopped = false;

  fb.prepToken().catch(() => { });
  const tokTimer = setInterval(() => {
    if (!stopped) fb.prepToken().catch(() => { });
  }, 25 * 60 * 1000);

  const beatTimer = setInterval(() => {
    if (!stopped) fb.roomPeerBeat(code, myUid).catch(() => { });
  }, RTC_CONFIG.presenceHeartbeatMs);

  const onUnload = () => {
    if (!stopped) fb.roomPeerLeaveBeacon(code, myUid);
  };
  const onVis = () => {
    if (!stopped && document.visibilityState === "visible") {
      fb.roomPeerBeat(code, myUid).catch(() => { });
    }
  };

  window.addEventListener("pagehide", onUnload);
  window.addEventListener("beforeunload", onUnload);
  document.addEventListener("visibilitychange", onVis);

  return {
    stop(leaveRoom = true) {
      if (stopped) return;
      stopped = true;
      clearInterval(tokTimer);
      clearInterval(beatTimer);
      window.removeEventListener("pagehide", onUnload);
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("visibilitychange", onVis);
      if (leaveRoom) fb.roomPeerLeave(code, myUid).catch(() => { });
    },
  };
}

/* ====================== 2. WEBRTC P2P MESH (PERFECT NEGOTIATION + ICE PACKING) ====================== */
async function applySenderBitrate(sender, maxBitrate) {
  if (!sender || !maxBitrate || typeof sender.getParameters !== "function") return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || !params.encodings.length) params.encodings = [{}];
    params.encodings[0].maxBitrate = maxBitrate;
    await sender.setParameters(params);
  } catch { }
}

export function createPeerMesh({ getMyId, sendSignal, onRemoteStream, onPeerClosed, onConnectionState }) {
  /** @type {Map<string, any>} */
  const conns = new Map();
  /** @type {Map<string, MediaStream>} */
  const localStreams = new Map(); // "main" | "screen"
  /** @type {Map<string, { list: any[], timer: any }>} */
  const iceBuffers = new Map();

  function queueIce(peerId, candidate) {
    let buf = iceBuffers.get(peerId);
    if (!buf) {
      buf = { list: [], timer: null };
      iceBuffers.set(peerId, buf);
    }
    buf.list.push(candidate.toJSON ? candidate.toJSON() : candidate);
    if (!buf.timer) {
      buf.timer = setTimeout(() => {
        const batch = buf.list.splice(0);
        buf.timer = null;
        if (batch.length && conns.has(peerId)) {
          sendSignal(peerId, "ice", { candidates: batch });
        }
      }, 130);
    }
  }

  function flushOrClearIce(peerId) {
    const buf = iceBuffers.get(peerId);
    if (!buf) return;
    if (buf.timer) clearTimeout(buf.timer);
    iceBuffers.delete(peerId);
  }

  function applyAllVideoBitrates(entry) {
    for (const [senderKey, sender] of entry.senders.entries()) {
      if (!senderKey.endsWith(":video")) continue;
      const isScreen = senderKey.startsWith("screen:");
      applySenderBitrate(sender, isScreen ? RTC_CONFIG.maxScreenBitrate : RTC_CONFIG.maxCameraBitrate);
    }
  }

  function attachLocalTracks(entry) {
    const pc = entry.pc;
    for (const [key, stream] of localStreams.entries()) {
      if (!stream) continue;
      for (const track of stream.getTracks()) {
        if (track.readyState === "ended") continue;
        const senderKey = `${key}:${track.kind}`;
        const existing = entry.senders.get(senderKey);
        if (existing) {
          if (existing.track !== track) {
            existing.replaceTrack(track).catch(() => { });
          }
        } else {
          try {
            const sender = pc.addTrack(track, stream);
            entry.senders.set(senderKey, sender);
          } catch { }
        }
      }
    }
  }

  async function runOffer(peerId, entry, offerOpts) {
    if (!conns.has(peerId)) return;
    const pc = entry.pc;
    if (pc.signalingState === "closed") return;
    if (entry.makingOffer || pc.signalingState !== "stable") {
      entry.pendingRenegotiate = true;
      return;
    }
    try {
      entry.makingOffer = true;
      entry.pendingRenegotiate = false;
      const offer = await pc.createOffer(offerOpts || undefined);
      if (!conns.has(peerId) || pc.signalingState !== "stable") return;
      await pc.setLocalDescription(offer);
      entry.hasNegotiated = true;
      sendSignal(peerId, "desc", {
        description: pc.localDescription.toJSON ? pc.localDescription.toJSON() : {
          type: pc.localDescription.type,
          sdp: pc.localDescription.sdp,
        },
      });
    } catch (err) {
      console.warn("WebRTC negotiation error:", err);
    } finally {
      entry.makingOffer = false;
    }
  }

  function scheduleOffer(peerId, entry, offerOpts) {
    entry.queue = entry.queue
      .then(() => runOffer(peerId, entry, offerOpts))
      .catch(() => { });
  }

  function ensurePeer(peerId) {
    if (conns.has(peerId)) return conns.get(peerId);
    const myId = getMyId();
    // Küçük UID "polite" (ilk görüşmede teklif bekler), büyük UID "impolite" (ilk teklifi başlatır) -> sıfır çakışma.
    const polite = String(myId) < String(peerId);
    const pc = new RTCPeerConnection({ iceServers: RTC_CONFIG.iceServers });

    const entry = {
      pc,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      hasNegotiated: false,
      pendingRenegotiate: false,
      fallbackTimer: null,
      fallbackStream: null,
      senders: new Map(),
      pendingIce: [],
      queue: Promise.resolve(),
    };
    conns.set(peerId, entry);

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) queueIce(peerId, candidate);
    };

    pc.onnegotiationneeded = () => {
      if (!conns.has(peerId)) return;
      // İlk bağlantıda sadece impolite taraf teklif başlatır; polite taraf çakışmayı önlemek için kısa süre bekler.
      if (!entry.hasNegotiated && entry.polite) {
        if (!entry.fallbackTimer) {
          entry.fallbackTimer = setTimeout(() => {
            entry.fallbackTimer = null;
            if (conns.has(peerId) && !entry.hasNegotiated && pc.signalingState === "stable") {
              scheduleOffer(peerId, entry);
            }
          }, 2600);
        }
        return;
      }
      scheduleOffer(peerId, entry);
    };

    pc.ontrack = (ev) => {
      let stream = ev.streams && ev.streams[0] ? ev.streams[0] : null;
      if (!stream) {
        if (!entry.fallbackStream) entry.fallbackStream = new MediaStream();
        if (!entry.fallbackStream.getTracks().some((t) => t.id === ev.track.id)) {
          entry.fallbackStream.addTrack(ev.track);
        }
        stream = entry.fallbackStream;
      }
      if (onRemoteStream) onRemoteStream(peerId, stream, ev.track, false);
      ev.track.onunmute = () => {
        if (conns.has(peerId) && onRemoteStream) onRemoteStream(peerId, stream, ev.track, false);
      };
      ev.track.onended = () => {
        if (onRemoteStream) onRemoteStream(peerId, stream, ev.track, true);
      };
    };

    pc.onconnectionstatechange = () => {
      if (onConnectionState) onConnectionState(peerId, pc.connectionState);
      if (pc.connectionState === "connected") {
        applyAllVideoBitrates(entry);
      } else if (pc.connectionState === "failed") {
        try { pc.restartIce(); } catch { }
        if (!entry.polite) scheduleOffer(peerId, entry, { iceRestart: true });
      }
    };

    attachLocalTracks(entry);

    // İlk teklifi başlatacak taraf dinleyici modundaysa (kamera/mikrofon yoksa) yine de karşı tarafın görüntüsünü alabilsin.
    if (!entry.polite && entry.senders.size === 0) {
      scheduleOffer(peerId, entry, { offerToReceiveAudio: true, offerToReceiveVideo: true });
    }

    return entry;
  }

  function handleSignal(fromId, kind, payload) {
    if (!fromId || !payload) return;
    const entry = ensurePeer(fromId);
    entry.queue = entry.queue.then(async () => {
      if (!conns.has(fromId)) return;
      const { pc } = entry;
      if (pc.signalingState === "closed") return;
      try {
        if (kind === "desc" && payload.description) {
          if (entry.fallbackTimer) {
            clearTimeout(entry.fallbackTimer);
            entry.fallbackTimer = null;
          }
          const desc = payload.description;
          const readyForOffer = !entry.makingOffer && (pc.signalingState === "stable" || entry.isSettingRemoteAnswerPending);
          const offerCollision = desc.type === "offer" && !readyForOffer;
          entry.ignoreOffer = !entry.polite && offerCollision;
          if (entry.ignoreOffer) return;

          if (offerCollision && entry.polite && pc.signalingState !== "stable") {
            try { await pc.setLocalDescription({ type: "rollback" }); } catch { }
          }

          entry.isSettingRemoteAnswerPending = desc.type === "answer";
          await pc.setRemoteDescription(desc);
          entry.isSettingRemoteAnswerPending = false;
          entry.hasNegotiated = true;

          while (entry.pendingIce.length) {
            const c = entry.pendingIce.shift();
            try { await pc.addIceCandidate(c); } catch { }
          }

          if (desc.type === "offer") {
            attachLocalTracks(entry);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendSignal(fromId, "desc", {
              description: pc.localDescription.toJSON ? pc.localDescription.toJSON() : {
                type: pc.localDescription.type,
                sdp: pc.localDescription.sdp,
              },
            });
            if (typeof pc.getTransceivers === "function" && pc.getTransceivers().some((t) => !t.mid && t.sender?.track)) {
              scheduleOffer(fromId, entry);
            }
          } else if (entry.pendingRenegotiate && pc.signalingState === "stable") {
            entry.pendingRenegotiate = false;
            await runOffer(fromId, entry);
          }
        } else if (kind === "ice") {
          const list = Array.isArray(payload.candidates) ? payload.candidates : (payload.candidate ? [payload.candidate] : []);
          for (const c of list) {
            if (!pc.remoteDescription) {
              entry.pendingIce.push(c);
            } else {
              try { await pc.addIceCandidate(c); } catch (err) {
                if (!entry.ignoreOffer) console.warn("ICE add error:", err);
              }
            }
          }
        }
      } catch (err) {
        entry.isSettingRemoteAnswerPending = false;
        console.warn("WebRTC signal error:", err);
      }
    });
  }

  function setLocalStream(key, stream) {
    const old = localStreams.get(key);
    if (stream) localStreams.set(key, stream);
    else localStreams.delete(key);

    for (const [peerId, entry] of conns.entries()) {
      const pc = entry.pc;
      let addedOrRemoved = false;
      for (const kind of ["video", "audio"]) {
        const senderKey = `${key}:${kind}`;
        const existing = entry.senders.get(senderKey);
        const newTrack = stream?.getTracks().find((t) => t.kind === kind && t.readyState !== "ended") || null;
        if (existing && newTrack) {
          existing.replaceTrack(newTrack).then(() => {
            if (kind === "video" && pc.connectionState === "connected") {
              applySenderBitrate(existing, key === "screen" ? RTC_CONFIG.maxScreenBitrate : RTC_CONFIG.maxCameraBitrate);
            }
          }).catch(() => { });
        } else if (existing && !newTrack) {
          try { pc.removeTrack(existing); } catch { }
          entry.senders.delete(senderKey);
          addedOrRemoved = true;
        } else if (!existing && newTrack && stream) {
          try {
            const s = pc.addTrack(newTrack, stream);
            entry.senders.set(senderKey, s);
            addedOrRemoved = true;
          } catch { }
        }
      }
      if (addedOrRemoved && entry.hasNegotiated) {
        scheduleOffer(peerId, entry);
      }
    }
    return old;
  }

  function connectTo(peerId) {
    if (!peerId || peerId === getMyId()) return;
    ensurePeer(peerId);
  }

  function removePeer(peerId) {
    flushOrClearIce(peerId);
    const entry = conns.get(peerId);
    if (!entry) return;
    if (entry.fallbackTimer) clearTimeout(entry.fallbackTimer);
    conns.delete(peerId);
    try { entry.pc.close(); } catch { }
    if (onPeerClosed) onPeerClosed(peerId);
  }

  function closeAll() {
    for (const peerId of Array.from(conns.keys())) removePeer(peerId);
    localStreams.clear();
  }

  return { connectTo, handleSignal, setLocalStream, removePeer, closeAll };
}

/* ====================== 3. CANLI SES SEVİYESİ ALGILAYICI ====================== */
export function createSpeakingMonitor(stream, onLevel) {
  if (!stream || !stream.getAudioTracks().length) return () => { };
  let ctx, src, analyser, rafId, stopped = false;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (stopped) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i];
      onLevel((sum / data.length) > 16);
      rafId = requestAnimationFrame(tick);
    };
    tick();
  } catch {
    return () => { };
  }
  return () => {
    stopped = true;
    if (rafId) cancelAnimationFrame(rafId);
    try { src?.disconnect(); } catch { }
    try { ctx?.close(); } catch { }
  };
}

/* ====================== 4. ORTAK MATEMATİK TAHTASI & PDF MOTORU (FİRESTORE KOTA DOSTU) ====================== */
function packPoints(pts) {
  if (!Array.isArray(pts) || !pts.length) return "";
  const out = [];
  for (let i = 0; i < pts.length && out.length < 3600; i++) {
    out.push(Math.round(pts[i][0] * 10000), Math.round(pts[i][1] * 10000));
  }
  return out.join(",");
}

function unpackPoints(str) {
  if (Array.isArray(str)) return str;
  if (typeof str !== "string" || !str) return [];
  const nums = str.split(",");
  const pts = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    const x = Number(nums[i]) / 10000;
    const y = Number(nums[i + 1]) / 10000;
    if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
  }
  return pts;
}

function renderBoardBackground(ctx, w, h, bg) {
  if (bg === "dark") {
    ctx.fillStyle = "#0e1a33";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255, 230, 156, 0.08)";
    ctx.lineWidth = 1;
    const step = Math.max(24, Math.round(w / 28));
    for (let x = step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    return;
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  if (bg === "grid" || bg === "coord") {
    const step = Math.max(24, Math.round(w / 28));
    ctx.strokeStyle = bg === "coord" ? "#e5ecf6" : "#dce6f4";
    ctx.lineWidth = 1;
    for (let x = step; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = step; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  }

  if (bg === "coord") {
    const cx = Math.round(w / 2);
    const cy = Math.round(h / 2);
    const step = Math.max(24, Math.round(w / 28));
    ctx.save();
    ctx.strokeStyle = "#14305a";
    ctx.fillStyle = "#14305a";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, cy); ctx.lineTo(w - 14, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, h - 14); ctx.lineTo(cx, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 12, cy); ctx.lineTo(w - 22, cy - 5); ctx.lineTo(w - 22, cy + 5); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx, 12); ctx.lineTo(cx - 5, 22); ctx.lineTo(cx + 5, 22); ctx.closePath(); ctx.fill();
    ctx.font = `600 ${Math.max(10, Math.round(step * 0.34))}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = -12; i <= 12; i++) {
      if (i === 0) continue;
      const x = cx + i * step;
      if (x > 26 && x < w - 26) {
        ctx.beginPath(); ctx.moveTo(x, cy - 4); ctx.lineTo(x, cy + 4); ctx.stroke();
        if (Math.abs(i) % 2 === 0 || step >= 34) ctx.fillText(String(i), x, cy + 7);
      }
      const y = cy - i * step;
      if (y > 26 && y < h - 26) {
        ctx.beginPath(); ctx.moveTo(cx - 4, y); ctx.lineTo(cx + 4, y); ctx.stroke();
        if (Math.abs(i) % 2 === 0 || step >= 34) {
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.fillText(String(i), cx - 8, y);
          ctx.textAlign = "center"; ctx.textBaseline = "top";
        }
      }
    }
    ctx.font = `700 ${Math.max(12, Math.round(step * 0.44))}px system-ui, sans-serif`;
    ctx.fillText("x", w - 18, cy + 10);
    ctx.fillText("y", cx + 14, 14);
    ctx.restore();
  }
}

function drawSingleStroke(ctx, s, w, h, bg) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const lw = Math.max(1.5, (s.width || 0.004) * w);

  if (s.tool === "eraser") {
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineWidth = lw * 3.4;
    ctx.strokeStyle = "#000000";
  } else if (s.tool === "highlighter") {
    ctx.globalCompositeOperation = bg === "dark" ? "lighter" : "multiply";
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = lw * 3.8;
    ctx.strokeStyle = s.color || "#f2b705";
  } else {
    ctx.globalCompositeOperation = "source-over";
    ctx.lineWidth = lw;
    ctx.strokeStyle = s.color || "#0e1a33";
  }

  if (s.tool === "line") {
    ctx.beginPath();
    ctx.moveTo(s.x1 * w, s.y1 * h);
    ctx.lineTo(s.x2 * w, s.y2 * h);
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (s.tool === "rect") {
    ctx.strokeRect(s.x1 * w, s.y1 * h, (s.x2 - s.x1) * w, (s.y2 - s.y1) * h);
    ctx.restore();
    return;
  }
  if (s.tool === "circle") {
    const cx = ((s.x1 + s.x2) / 2) * w;
    const cy = ((s.y1 + s.y2) / 2) * h;
    const rx = Math.abs(s.x2 - s.x1) * w / 2;
    const ry = Math.abs(s.y2 - s.y1) * h / 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const pts = s._pts || (s._pts = unpackPoints(s.pts));
  if (!pts.length) { ctx.restore(); return; }
  if (pts.length === 1) {
    ctx.fillStyle = s.tool === "eraser" ? "#000" : (s.color || "#0e1a33");
    ctx.beginPath();
    ctx.arc(pts[0][0] * w, pts[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
    const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
    ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * w, last[1] * h);
  ctx.stroke();
  ctx.restore();
}

export function encodeCanvasForFirestore(canvas, maxW = 1260, maxChars = 700_000) {
  let src = canvas;
  if (canvas.width > maxW) {
    const scale = maxW / canvas.width;
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(canvas.width * scale));
    out.height = Math.max(1, Math.round(canvas.height * scale));
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.imageSmoothingQuality = "high";
    octx.drawImage(canvas, 0, 0, out.width, out.height);
    src = out;
  }
  let q = 0.8;
  let dataUrl = src.toDataURL("image/jpeg", q);
  while (dataUrl.length > maxChars && q > 0.35) {
    q -= 0.1;
    dataUrl = src.toDataURL("image/jpeg", q);
  }
  if (dataUrl.length > maxChars) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(src.width * 0.75));
    out.height = Math.max(1, Math.round(src.height * 0.75));
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(src, 0, 0, out.width, out.height);
    dataUrl = out.toDataURL("image/jpeg", 0.65);
  }
  return { dataUrl, aspect: src.width / src.height };
}

export function createMathBoard({
  container,
  canDraw = () => true,
  canLoadDoc = () => true,
  canClear = () => true,
  getMyUid = () => "",
  onStrokeCommit,
  onUndoStroke,
  onClearPage,
  onBgChange,
  onPageChange,
  onLaserMove,
  onPickBankQuestion = null,
  toast,
  compact = false,
}) {
  const uid = "mb_" + Math.random().toString(36).slice(2, 8);
  let state = {
    bg: "white",
    pageKey: "default",
    pageImg: null,
    aspect: 16 / 10,
    pageNum: 1,
    pageTotal: 1,
    docName: "",
  };
  let remoteStrokes = [];
  let localPdf = null;
  let localDocId = "";
  let loadedBgImg = null;
  let loadedBgSrc = null;

  let tool = "pen";
  let color = "#0e1a33";
  let width = 0.0038;
  let activeStroke = null;
  let lastLaserTs = 0;
  let destroyed = false;
  const lasers = new Map();

  container.innerHTML = `<div class="mb-root ${compact ? "is-compact" : ""}" id="${uid}">
    <div class="mb-toolbar" role="toolbar" aria-label="Tahta araçları">
      <div class="mb-group" data-draw-controls>
        <button type="button" class="mb-btn is-active" data-tool="pen">Kalem</button>
        <button type="button" class="mb-btn" data-tool="highlighter">Fosforlu</button>
        <button type="button" class="mb-btn" data-tool="line">Çizgi</button>
        <button type="button" class="mb-btn" data-tool="rect">Kutu</button>
        <button type="button" class="mb-btn" data-tool="circle">Çember</button>
        <button type="button" class="mb-btn" data-tool="laser">Lazer</button>
        <button type="button" class="mb-btn" data-tool="eraser">Silgi</button>
      </div>
      <div class="mb-group mb-colors" data-draw-controls>
        <button type="button" class="mb-swatch is-active" data-col="#0e1a33" style="background:#0e1a33" aria-label="Lacivert"></button>
        <button type="button" class="mb-swatch" data-col="#dc2626" style="background:#dc2626" aria-label="Kırmızı"></button>
        <button type="button" class="mb-swatch" data-col="#2563eb" style="background:#2563eb" aria-label="Mavi"></button>
        <button type="button" class="mb-swatch" data-col="#059669" style="background:#059669" aria-label="Yeşil"></button>
        <button type="button" class="mb-swatch" data-col="#f2b705" style="background:#f2b705" aria-label="Altın sarı"></button>
        <button type="button" class="mb-swatch" data-col="#ffffff" style="background:#ffffff" aria-label="Beyaz"></button>
        <select class="mb-size" id="${uid}_size" aria-label="Kalem kalınlığı">
          <option value="0.0024">İnce</option>
          <option value="0.0038" selected>Orta</option>
          <option value="0.0068">Kalın</option>
        </select>
      </div>
      <div class="mb-group" data-bg-controls>
        <select class="mb-size" id="${uid}_bg" aria-label="Tahta zemini">
          <option value="white">Beyaz tahta</option>
          <option value="grid">Kareli defter</option>
          <option value="coord">Koordinat düzlemi</option>
          <option value="dark">Koyu tahta</option>
        </select>
      </div>
      <div class="mb-group" data-doc-controls>
        <label class="mb-btn mb-file-btn" title="PDF veya soru görseli aç">
          <input type="file" id="${uid}_file" accept="application/pdf,image/*" hidden>
          PDF / Görsel Aç
        </label>
        ${typeof onPickBankQuestion === "function" ? `<button type="button" class="mb-btn" id="${uid}_pickq" title="Soru Bankam veya MatAtölye Soruları'ndan tahtaya ekle">Soru Ekle</button>` : ""}
        <div class="mb-pager" id="${uid}_pager" hidden>
          <button type="button" class="mb-btn" id="${uid}_prev" aria-label="Önceki sayfa">‹</button>
          <span class="mb-page-lbl" id="${uid}_pagelbl">1 / 1</span>
          <button type="button" class="mb-btn" id="${uid}_next" aria-label="Sonraki sayfa">›</button>
          <button type="button" class="mb-btn" id="${uid}_closedoc" title="PDF'i kapat">×</button>
        </div>
      </div>
      <div class="mb-group mb-actions">
        <button type="button" class="mb-btn" id="${uid}_undo" data-draw-controls>Geri al</button>
        <button type="button" class="mb-btn is-danger" id="${uid}_clear" data-clear-controls>Temizle</button>
        <button type="button" class="mb-btn" id="${uid}_save" title="Çözümü PNG olarak kaydet">PNG İndir</button>
      </div>
    </div>
    <div class="mb-stage-wrap" id="${uid}_wrap">
      <div class="mb-board-box" id="${uid}_box">
        <canvas class="mb-layer-bg" id="${uid}_bgcv"></canvas>
        <canvas class="mb-layer-ink" id="${uid}_inkcv"></canvas>
        <div class="mb-lasers" id="${uid}_lasers" aria-hidden="true"></div>
      </div>
      <div class="mb-readonly-banner" id="${uid}_ro" hidden>Salt izleme modu · Çizim yetkisi öğretmende</div>
    </div>
  </div>`;

  const root = container.querySelector(`#${uid}`);
  const wrap = root.querySelector(`#${uid}_wrap`);
  const box = root.querySelector(`#${uid}_box`);
  const bgCv = root.querySelector(`#${uid}_bgcv`);
  const inkCv = root.querySelector(`#${uid}_inkcv`);
  const lasersEl = root.querySelector(`#${uid}_lasers`);
  const bgCtx = bgCv.getContext("2d");
  const inkCtx = inkCv.getContext("2d");
  const pagerEl = root.querySelector(`#${uid}_pager`);
  const pageLbl = root.querySelector(`#${uid}_pagelbl`);
  const bgSel = root.querySelector(`#${uid}_bg`);
  const roBanner = root.querySelector(`#${uid}_ro`);

  function updatePermissionUI() {
    const drawOk = !!canDraw();
    const docOk = !!canLoadDoc();
    const clearOk = !!canClear();
    root.querySelectorAll("[data-draw-controls]").forEach((el) => { el.hidden = !drawOk; });
    root.querySelectorAll("[data-bg-controls]").forEach((el) => { el.hidden = !drawOk; });
    root.querySelectorAll("[data-doc-controls]").forEach((el) => { el.hidden = !docOk; });
    root.querySelectorAll("[data-clear-controls]").forEach((el) => { el.hidden = !clearOk; });
    roBanner.hidden = drawOk;
    inkCv.style.cursor = drawOk ? (tool === "laser" ? "pointer" : "crosshair") : "default";
  }

  function layoutAndRender() {
    if (destroyed) return;
    const rect = wrap.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 16);
    const availH = Math.max(200, rect.height - 16);
    const aspect = state.aspect || (16 / 10);

    let bw = availW;
    let bh = bw / aspect;
    if (bh > availH) { bh = availH; bw = bh * aspect; }
    bw = Math.max(200, Math.floor(bw));
    bh = Math.max(150, Math.floor(bh));

    box.style.width = `${bw}px`;
    box.style.height = `${bh}px`;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(bw * dpr);
    const ch = Math.round(bh * dpr);
    if (bgCv.width !== cw || bgCv.height !== ch) {
      bgCv.width = cw;
      bgCv.height = ch;
      inkCv.width = cw;
      inkCv.height = ch;
    }
    drawBackgroundLayer();
    redrawInkLayer();
  }

  function drawBackgroundLayer() {
    const w = bgCv.width;
    const h = bgCv.height;
    bgCtx.clearRect(0, 0, w, h);
    renderBoardBackground(bgCtx, w, h, state.bg);
    if (state.pageImg && loadedBgImg && loadedBgSrc === state.pageImg) {
      bgCtx.drawImage(loadedBgImg, 0, 0, w, h);
    }
  }

  function redrawInkLayer() {
    const w = inkCv.width;
    const h = inkCv.height;
    inkCtx.clearRect(0, 0, w, h);
    for (const s of remoteStrokes) drawSingleStroke(inkCtx, s, w, h, state.bg);
    if (activeStroke) drawSingleStroke(inkCtx, activeStroke, w, h, state.bg);
  }

  function syncBgImage(src) {
    if (!src) {
      loadedBgImg = null;
      loadedBgSrc = null;
      drawBackgroundLayer();
      return;
    }
    if (src === loadedBgSrc && loadedBgImg) { drawBackgroundLayer(); return; }
    const img = new Image();
    img.onload = () => {
      if (destroyed) return;
      loadedBgImg = img;
      loadedBgSrc = src;
      drawBackgroundLayer();
    };
    img.src = src;
  }

  function updatePagerUI() {
    if (localPdf && state.pageTotal > 0) {
      pagerEl.hidden = false;
      pageLbl.textContent = `${state.pageNum} / ${state.pageTotal}`;
    } else if (state.pageImg) {
      pagerEl.hidden = false;
      pageLbl.textContent = state.docName ? `${state.pageNum}/${state.pageTotal}` : "Görsel";
    } else {
      pagerEl.hidden = true;
    }
    bgSel.value = state.bg || "white";
  }

  function applyRoomMeta(room) {
    if (!room) return;
    state = {
      bg: room.boardBg || "white",
      pageKey: room.pageKey || "default",
      pageImg: room.pageImg || null,
      aspect: room.aspect || (16 / 10),
      pageNum: room.pageNum || 1,
      pageTotal: room.pageTotal || 1,
      docName: room.docName || "",
    };
    syncBgImage(state.pageImg);
    updatePagerUI();
    layoutAndRender();
    if (room.laser && room.laser.peerId !== getMyUid()) {
      const fresh = (Date.now() - (room.laser.at || 0)) < 3500;
      showLaser(room.laser.peerId, room.laser.name, room.laser.x, room.laser.y, !!room.laser.active && fresh);
    }
  }

  function setStrokes(list) {
    remoteStrokes = Array.isArray(list) ? list : [];
    redrawInkLayer();
  }

  function getNormPos(e) {
    const r = inkCv.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height))),
    ];
  }

  function showLaser(peerId, name, x, y, active) {
    let entry = lasers.get(peerId);
    if (!active) {
      if (entry) { clearTimeout(entry.timer); entry.el.remove(); lasers.delete(peerId); }
      return;
    }
    if (!entry) {
      const el = document.createElement("div");
      el.className = "mb-laser-dot";
      el.innerHTML = `<span>${String(name || "").slice(0, 18)}</span>`;
      lasersEl.append(el);
      entry = { el, timer: null };
      lasers.set(peerId, entry);
    }
    entry.el.style.left = `${x * 100}%`;
    entry.el.style.top = `${y * 100}%`;
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => { entry.el.remove(); lasers.delete(peerId); }, 1800);
  }

  // Pointer drawing — kalem kalkınca tek bir Firestore yazması yapılır!
  inkCv.onpointerdown = (e) => {
    if (!canDraw()) return;
    e.preventDefault();
    inkCv.setPointerCapture(e.pointerId);
    const [x, y] = getNormPos(e);

    if (tool === "laser") {
      showLaser("me", "", x, y, true);
      if (onLaserMove) onLaserMove({ x, y, active: true });
      return;
    }

    const strokeId = "st_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    if (tool === "line" || tool === "rect" || tool === "circle") {
      activeStroke = { id: strokeId, author: getMyUid(), pageKey: state.pageKey, tool, color, width, x1: x, y1: y, x2: x, y2: y };
    } else {
      activeStroke = { id: strokeId, author: getMyUid(), pageKey: state.pageKey, tool, color, width, _pts: [[x, y]] };
    }
    redrawInkLayer();
  };

  inkCv.onpointermove = (e) => {
    if (!canDraw()) return;
    const [x, y] = getNormPos(e);
    if (tool === "laser" && e.buttons > 0) {
      showLaser("me", "", x, y, true);
      const now = performance.now();
      if (now - lastLaserTs > 220) {
        lastLaserTs = now;
        if (onLaserMove) onLaserMove({ x, y, active: true });
      }
      return;
    }
    if (!activeStroke) return;
    if (activeStroke.tool === "line" || activeStroke.tool === "rect" || activeStroke.tool === "circle") {
      activeStroke.x2 = x;
      activeStroke.y2 = y;
    } else {
      const pts = activeStroke._pts;
      const prev = pts[pts.length - 1];
      if (prev && Math.hypot(x - prev[0], y - prev[1]) < 0.0032) return;
      pts.push([x, y]);
    }
    redrawInkLayer();
  };

  function finishStroke() {
    if (tool === "laser") {
      showLaser("me", "", 0, 0, false);
      if (onLaserMove) onLaserMove({ x: 0, y: 0, active: false });
      return;
    }
    if (!activeStroke) return;
    const done = activeStroke;
    activeStroke = null;
    const payload = done.tool === "line" || done.tool === "rect" || done.tool === "circle"
      ? {
          author: getMyUid(),
          pageKey: state.pageKey,
          tool: done.tool,
          color: done.color,
          width: done.width,
          x1: Number(done.x1.toFixed(4)),
          y1: Number(done.y1.toFixed(4)),
          x2: Number(done.x2.toFixed(4)),
          y2: Number(done.y2.toFixed(4)),
        }
      : {
          author: getMyUid(),
          pageKey: state.pageKey,
          tool: done.tool,
          color: done.color,
          width: done.width,
          pts: packPoints(done._pts),
        };
    // Optimistic render until onSnapshot returns it
    remoteStrokes = [...remoteStrokes, { id: done.id, ...payload, _pts: done._pts }];
    redrawInkLayer();
    if (onStrokeCommit) onStrokeCommit(done.id, payload);
  }

  inkCv.onpointerup = finishStroke;
  inkCv.onpointercancel = finishStroke;

  root.querySelectorAll("[data-tool]").forEach((btn) => {
    btn.onclick = () => {
      tool = btn.dataset.tool;
      root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("is-active", b === btn));
      updatePermissionUI();
    };
  });

  root.querySelectorAll("[data-col]").forEach((btn) => {
    btn.onclick = () => {
      color = btn.dataset.col;
      if (tool === "eraser" || tool === "laser") {
        tool = "pen";
        root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("is-active", b.dataset.tool === "pen"));
      }
      root.querySelectorAll("[data-col]").forEach((b) => b.classList.toggle("is-active", b === btn));
    };
  });

  root.querySelector(`#${uid}_size`).onchange = (e) => { width = Number(e.target.value) || 0.0038; };

  bgSel.onchange = () => {
    if (!canDraw()) return;
    state.bg = bgSel.value;
    if (state.bg === "dark" && color === "#0e1a33") {
      color = "#f2b705";
      root.querySelectorAll("[data-col]").forEach((b) => b.classList.toggle("is-active", b.dataset.col === "#f2b705"));
    }
    drawBackgroundLayer();
    redrawInkLayer();
    if (onBgChange) onBgChange(state.bg);
  };

  root.querySelector(`#${uid}_undo`).onclick = () => {
    if (!canDraw() || !remoteStrokes.length) return;
    const myUid = getMyUid();
    const canDelAny = !!canClear();
    let target = null;
    for (let i = remoteStrokes.length - 1; i >= 0; i--) {
      if (canDelAny || remoteStrokes[i].author === myUid) {
        target = remoteStrokes[i];
        break;
      }
    }
    if (target && onUndoStroke) onUndoStroke(target.id);
  };

  root.querySelector(`#${uid}_clear`).onclick = () => {
    if (!canClear()) return;
    if (onClearPage) onClearPage(state.pageKey);
  };

  root.querySelector(`#${uid}_save`).onclick = () => {
    const merged = document.createElement("canvas");
    merged.width = bgCv.width;
    merged.height = bgCv.height;
    const mctx = merged.getContext("2d");
    mctx.drawImage(bgCv, 0, 0);
    mctx.drawImage(inkCv, 0, 0);
    const a = document.createElement("a");
    a.href = merged.toDataURL("image/png");
    a.download = `matatolye-tahta-${Date.now()}.png`;
    document.body.append(a);
    a.click();
    a.remove();
    if (toast) toast("Tahta görüntüsü PNG olarak indirildi.");
  };

  async function renderAndSyncPdfPage(pageNum) {
    if (!localPdf || !onPageChange) return;
    const safePage = Math.max(1, Math.min(localPdf.numPages, pageNum));
    try {
      if (toast) toast(`Sayfa ${safePage}/${localPdf.numPages} hazırlanıyor…`);
      const { canvas } = await localPdf.page(safePage);
      const { dataUrl, aspect } = encodeCanvasForFirestore(canvas);
      onPageChange({
        pageKey: `${localDocId}_p${safePage}`,
        pageImg: dataUrl,
        aspect,
        pageNum: safePage,
        pageTotal: localPdf.numPages,
        docName: state.docName,
      });
    } catch (err) {
      if (toast) toast("Sayfa yüklenemedi: " + (err?.message || err), "err");
    }
  }

  root.querySelector(`#${uid}_file`).onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canLoadDoc()) return;
    try {
      if (localPdf?.close) { try { localPdf.close(); } catch { } }
      if (toast) toast("Dosya açılıyor…");
      localPdf = await openFile(file, 1300);
      localDocId = "doc_" + Date.now().toString(36);
      state.docName = file.name.slice(0, 80);
      await renderAndSyncPdfPage(1);
    } catch (err) {
      if (toast) toast("Dosya açılamadı: " + (err?.message || err), "err");
    }
  };

  root.querySelector(`#${uid}_prev`).onclick = () => {
    if (localPdf && state.pageNum > 1) renderAndSyncPdfPage(state.pageNum - 1);
  };
  root.querySelector(`#${uid}_next`).onclick = () => {
    if (localPdf && state.pageNum < localPdf.numPages) renderAndSyncPdfPage(state.pageNum + 1);
  };
  root.querySelector(`#${uid}_closedoc`).onclick = () => {
    if (!canLoadDoc() || !onPageChange) return;
    if (localPdf?.close) { try { localPdf.close(); } catch { } }
    localPdf = null;
    onPageChange({
      pageKey: "default",
      pageImg: null,
      aspect: 16 / 10,
      pageNum: 1,
      pageTotal: 1,
      docName: "",
    });
  };

  const ro = new ResizeObserver(() => layoutAndRender());
  ro.observe(wrap);
  updatePermissionUI();
  layoutAndRender();

  const api = {
    applyRoomMeta,
    setStrokes,
    refreshPermissions: updatePermissionUI,
    pushFrozenImage(dataUrl, aspect, label = "Dondurulmuş Görüntü") {
      if (onPageChange) {
        onPageChange({
          pageKey: "snap_" + Date.now().toString(36),
          pageImg: dataUrl,
          aspect: aspect || (16 / 9),
          pageNum: 1,
          pageTotal: 1,
          docName: label,
        });
      }
    },
    resize: layoutAndRender,
    destroy() {
      destroyed = true;
      ro.disconnect();
      lasers.forEach((l) => clearTimeout(l.timer));
      lasers.clear();
      if (localPdf?.close) { try { localPdf.close(); } catch { } }
    },
  };

  const pickBtn = root.querySelector(`#${uid}_pickq`);
  if (pickBtn && typeof onPickBankQuestion === "function") {
    pickBtn.onclick = () => { if (canLoadDoc()) onPickBankQuestion(api); };
  }

  return api;
}
