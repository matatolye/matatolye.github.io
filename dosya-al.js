// MatAtölye · QR ile Dosya Al (öğretmen tahtası + hesapsız telefon gönderim ekranı)
import { QR } from "./qr.js";
import { onDetach } from "./perf.js";
import { createGameAudio, openGameModal, confirmGameDialog, copyText } from "./game-common.js";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const CHUNK_LEN = 650000; // base64 karakter (~487 KB ham veri; Firestore 1 MB limitinin çok altında)
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode(len = 20) {
  let s = "";
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  for (let i = 0; i < len; i++) s += CODE_CHARS[arr[i] % CODE_CHARS.length];
  return s;
}

const fmtSize = bytes => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const iconFor = (type, name = "") => {
  const n = name.toLowerCase();
  if (type.startsWith("image/")) return "IMG";
  if (type === "application/pdf" || n.endsWith(".pdf")) return "PDF";
  if (/word|doc/.test(type) || /\.(doc|docx)$/.test(n)) return "DOC";
  if (/sheet|excel|csv/.test(type) || /\.(xls|xlsx|csv)$/.test(n)) return "XLS";
  if (/presentation|powerpoint/.test(type) || /\.(ppt|pptx)$/.test(n)) return "PPT";
  return "DOSYA";
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      const idx = res.indexOf(",");
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(new Error("Dosya okunamadı."));
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(b64, type) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: type || "application/octet-stream" });
}

function saveActiveCode(uid, code) {
  try {
    if (code) localStorage.setItem(`mt_dosya_${uid}`, code);
    else localStorage.removeItem(`mt_dosya_${uid}`);
  } catch { }
}
function loadActiveCode(uid) {
  try { return localStorage.getItem(`mt_dosya_${uid}`) || ""; } catch { return ""; }
}

/* ====================== ÖĞRETMEN TAHTASI: DOSYA AL ====================== */
export async function dosyaAlView(ctx) {
  const { view, $, E, fb, uid, msg, toast } = ctx;
  const audio = createGameAudio();
  let unsubFiles = null;
  let detached = false;
  let code = loadActiveCode(uid);
  let files = [];
  const blobCache = new Map();

  onDetach(view, () => {
    detached = true;
    if (unsubFiles) unsubFiles();
    blobCache.forEach(url => { try { URL.revokeObjectURL(url); } catch { } });
    blobCache.clear();
  });

  const shareUrl = c => `${location.origin}${location.pathname}#/dosya/${c}`;

  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/" style="margin-bottom:6px">← Ana sayfa</a>
        <h1>QR ile Dosya Al</h1>
        <p class="jp-page-sub">Telefonundan QR kodu okut; fotoğraf, PDF veya belgeyi anında bu tahtaya gönder.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap" id="daHeadBtns"></div>
    </div>
    <div id="daBody"><div class="card"><p class="mu">Oturum hazırlanıyor…</p></div></div>
  </div>`;

  function showRulesWarning(err) {
    const body = $("#daBody");
    if (!body) return;
    const isPerm = err?.code === "permission-denied";
    body.innerHTML = `<div class="da-panel">
      <div class="da-card">
        <h2>${isPerm ? "Firestore güvenlik kuralı gerekiyor" : "Oturum açılamadı"}</h2>
        <p class="mu">${isPerm
          ? "Bu özelliğin canlı sitede çalışması için güncellenen firestore.rules dosyasını Firebase Console → Firestore Database → Rules bölümünden yayınlamanız gerekir."
          : E(msg(err))}</p>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn primary" id="daRetry">Yeniden dene</button>
          <a class="btn" href="#/">Ana sayfaya dön</a>
        </div>
      </div>
    </div>`;
    $("#daRetry").onclick = () => startSession(true);
  }

  async function ensureBlobUrl(f) {
    if (blobCache.has(f.id)) return blobCache.get(f.id);
    const chunks = await fb.getDosyaChunks(code, f.id, f.chunks);
    const safeType = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(f.type) ? f.type : "application/octet-stream";
    const blob = base64ToBlob(chunks.join(""), safeType);
    if (blob.size !== f.size || blob.size > MAX_BYTES) throw new Error("Dosya boyutu doğrulanamadı.");
    const url = URL.createObjectURL(blob);
    blobCache.set(f.id, url);
    return url;
  }

  function render() {
    if (detached) return;
    const url = shareUrl(code);
    let qrSvg = "";
    try { qrSvg = QR.svg(url, 220); } catch { qrSvg = `<p class="err">QR üretilemedi.</p>`; }

    const headBtns = $("#daHeadBtns");
    if (headBtns) {
      headBtns.innerHTML = `
        <button type="button" class="btn" id="daNew">Yeni kod üret</button>
        <button type="button" class="btn danger" id="daClose">Oturumu kapat ve temizle</button>`;
      $("#daNew").onclick = async () => {
        const ok = await confirmGameDialog({
          title: "Yeni QR kodu üret",
          text: "Mevcut oturum kapatılıp geçici dosyalar temizlenecek ve yeni bir QR kodu oluşturulacak.",
          confirmLabel: "Yeni kod",
          danger: true,
          root: view
        });
        if (!ok) return;
        try { await cleanupSession(); } catch (e) { toast(msg(e), "err"); return; }
        await startSession(true);
      };
      $("#daClose").onclick = async () => {
        const ok = await confirmGameDialog({
          title: "Oturumu kapat",
          text: "Gelen tüm geçici dosyalar sunucudan silinecek. İndirmek istediğin dosyaları önceden kaydettiğinden emin ol.",
          confirmLabel: "Kapat ve temizle",
          danger: true,
          root: view
        });
        if (!ok) return;
        try { await cleanupSession(); } catch (e) { toast(msg(e), "err"); return; }
        toast("Dosya oturumu kapatıldı ve temizlendi.");
        location.hash = "#/";
      };
    }

    const body = $("#daBody");
    if (!body) return;
    body.innerHTML = `<div class="da-grid">
      <section class="da-qr-card" aria-label="QR bağlantı kartı">
        <div class="da-qr-box">${qrSvg}</div>
        <div class="da-code-pill">${E(code)}</div>
        <p class="da-hint">1. Telefon kamerasıyla QR kodu okut.<br>2. Dosyanı seçip <strong>Gönder</strong>’e bas.<br>3. Dosya anında sağdaki listeye düşer (en fazla 5 MB).</p>
        <div class="da-actions">
          <button type="button" class="btn primary" id="daCopy">Bağlantıyı kopyala</button>
          <a class="btn" href="${E(url)}" target="_blank" rel="noopener">Gönderim ekranını aç</a>
        </div>
        <p class="da-expire">Oturum 30 dakika geçerlidir. İşiniz bitince “Oturumu kapat ve temizle”ye basmanız önerilir.</p>
      </section>

      <section class="da-inbox-card" aria-label="Gelen dosyalar">
        <div class="da-inbox-head">
          <h2>Gelen dosyalar</h2>
          <span class="jp-readiness ${files.length ? "ready" : ""}">${files.length} dosya</span>
        </div>
        ${files.length === 0 ? `
          <div class="da-empty">
            <div class="da-pulse-dot" aria-hidden="true"></div>
            <p><strong>Telefon bağlantısı bekleniyor…</strong></p>
            <p class="mu sm">PDF, görsel, Word, Excel veya sunum gönderebilirsiniz.</p>
          </div>` : `
          <div class="da-file-list">
            ${files.map(f => {
              const badge = iconFor(f.type || "", f.name);
              const cachedUrl = blobCache.get(f.id);
              const isImg = (f.type || "").startsWith("image/");
              return `<article class="da-file-item">
                <div class="da-file-thumb ${isImg && cachedUrl ? "has-img" : ""}">
                  ${isImg && cachedUrl ? `<img src="${E(cachedUrl)}" alt="${E(f.name)}">` : `<span>${badge}</span>`}
                </div>
                <div class="da-file-info">
                  <div class="da-file-name" title="${E(f.name)}">${E(f.name)}</div>
                  <div class="da-file-meta">${fmtSize(f.size || 0)}${f.note ? ` · ${E(f.note)}` : ""}</div>
                </div>
                <div class="da-file-btns">
                  <button type="button" class="btn sm primary" data-prev="${E(f.id)}">Aç</button>
                  <button type="button" class="btn sm" data-dl="${E(f.id)}">İndir</button>
                  <button type="button" class="btn sm danger" data-del="${E(f.id)}" aria-label="Dosyayı sil">Sil</button>
                </div>
              </article>`;
            }).join("")}
          </div>`}
      </section>
    </div>`;

    $("#daCopy").onclick = async () => {
      const ok = await copyText(url);
      toast(ok ? "Bağlantı kopyalandı." : "Bağlantı kopyalanamadı.", ok ? "ok" : "err");
    };

    body.querySelectorAll("[data-dl]").forEach(btn => btn.onclick = async () => {
      const f = files.find(x => x.id === btn.dataset.dl);
      if (!f) return;
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = "…";
      try {
        const bUrl = await ensureBlobUrl(f);
        const a = document.createElement("a");
        a.href = bUrl;
        a.download = f.name || "dosya";
        document.body.append(a);
        a.click();
        a.remove();
        toast(`"${f.name}" indirildi.`);
      } catch (e) { toast(msg(e), "err"); }
      finally { btn.disabled = false; btn.textContent = old; }
    });

    body.querySelectorAll("[data-prev]").forEach(btn => btn.onclick = async () => {
      const f = files.find(x => x.id === btn.dataset.prev);
      if (!f) return;
      btn.disabled = true;
      try {
        const bUrl = await ensureBlobUrl(f);
        const isImg = (f.type || "").startsWith("image/");
        const isPdf = f.type === "application/pdf";
        const modal = openGameModal({
          root: view,
          html: `<div class="jp-modal-head">
            <div>
              <p class="jp-modal-kicker">Gelen dosya · ${fmtSize(f.size || 0)}</p>
              <h2 class="jp-modal-title">${E(f.name)}</h2>
            </div>
            <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
          </div>
          <div class="da-preview-frame">
            ${isImg ? `<img src="${E(bUrl)}" alt="${E(f.name)}">`
              : isPdf ? `<iframe src="${E(bUrl)}" title="${E(f.name)}"></iframe>`
              : `<div style="text-align:center;padding:24px;color:#0e1a33"><strong>${E(f.name)}</strong><p style="margin:8px 0 0;color:#49566c">Bu dosya türü tarayıcıda doğrudan önizlenemiyor. İndirip bilgisayarınızda açabilirsiniz.</p></div>`}
          </div>
          <div class="jp-modal-footer">
            <a class="jp-btn gold" href="${E(bUrl)}" download="${E(f.name)}">Dosyayı indir</a>
            <button type="button" class="jp-btn subtle" data-x2>Kapat</button>
          </div>`
        });
        modal.box.querySelector("[data-x]").onclick = modal.close;
        modal.box.querySelector("[data-x2]").onclick = modal.close;
        if (isImg) render();
      } catch (e) { toast(msg(e), "err"); }
      finally { btn.disabled = false; }
    });

    body.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
      const f = files.find(x => x.id === btn.dataset.del);
      if (!f) return;
      btn.disabled = true;
      try {
        await fb.deleteDosyaFile(code, f.id, f.chunks || 0);
        const u = blobCache.get(f.id);
        if (u) { URL.revokeObjectURL(u); blobCache.delete(f.id); }
        toast("Dosya kaldırıldı.");
      } catch (e) { toast(msg(e), "err"); btn.disabled = false; }
    });
  }

  async function cleanupSession() {
    if (unsubFiles) { unsubFiles(); unsubFiles = null; }
    if (code) await fb.deleteDosyaSession(code);
    code = "";
    files = [];
    saveActiveCode(uid, "");
    blobCache.forEach(url => { try { URL.revokeObjectURL(url); } catch { } });
    blobCache.clear();

  }

  async function startSession(forceNew = false) {
    if (unsubFiles) { unsubFiles(); unsubFiles = null; }
    try {
      if (!forceNew && code) {
        const existing = await fb.getDosyaSession(code);
        const expMs = existing?.expiresAt?.toMillis?.() || 0;
        if (!existing || existing.owner !== uid || !existing.open || expMs < Date.now()) {
          if (existing?.owner === uid) await fb.deleteDosyaSession(code);
          code = "";
        }
      }
      if (!code || forceNew) {
        code = makeCode(20);
        await fb.createDosyaSession(code, uid, 30 * 60 * 1000);
        saveActiveCode(uid, code);
      }
      let initialLoad = true;
      const seenIds = new Set();
      unsubFiles = fb.watchDosyaFiles(code, list => {
        if (detached) return;
        let hasNew = false;
        list.forEach(f => {
          if (!initialLoad && !seenIds.has(f.id)) hasNew = true;
          seenIds.add(f.id);
        });
        initialLoad = false;
        files = list;
        if (hasNew) {
          audio.ok();
          toast("Yeni dosya tahtaya ulaştı!");
        }
        render();
        // Görsel dosyalarının küçük önizlemelerini arka planda yükle
        list.filter(f => (f.type || "").startsWith("image/") && !blobCache.has(f.id)).forEach(f => {
          ensureBlobUrl(f).then(() => { if (!detached) render(); }).catch(() => { });
        });
      }, err => {
        if (!detached) showRulesWarning(err);
      });
    } catch (e) {
      showRulesWarning(e);
    }
  }

  startSession(false);
}

/* ====================== TELEFON EKRANI: DOSYA GÖNDER ====================== */
export async function dosyaGonderView(ctx, rawCode) {
  const { view, $, E, fb, toast, msg } = ctx;
  const code = String(rawCode || "").trim().toUpperCase();
  let selectedFile = null;
  let detached = false;
  onDetach(view, () => { detached = true; });

  view.innerHTML = `<div class="da-phone-wrap">
    <div class="da-phone-card">
      <div class="da-phone-brand">
        <img src="assets/logo.svg" alt="MatAtölye">
      </div>
      <h1>Tahtaya Dosya Gönder</h1>
      <div class="da-code-pill" style="margin:6px auto 14px">${E(code || "—")}</div>
      <div id="dgBody"><p class="mu center">Bağlantı kontrol ediliyor…</p></div>
    </div>
  </div>`;

  if (!code) {
    $("#dgBody").innerHTML = `<p class="err center">Geçersiz oturum kodu.</p>`;
    return;
  }

  try {
    if (!fb.user()) await fb.anon();
    const session = await fb.getDosyaSession(code);
    const expMs = session?.expiresAt?.toMillis?.() || 0;
    if (!session || !session.open || expMs < Date.now()) {
      $("#dgBody").innerHTML = `<p class="err center">Bu oturum kapalı veya süresi dolmuş. Tahtadaki güncel QR kodu tekrar okutun.</p>`;
      return;
    }
  } catch (e) {
    $("#dgBody").innerHTML = `<p class="err center">${E(msg(e))}</p>`;
    return;
  }

  const renderForm = (sentMsg = "") => {
    if (detached) return;
    const body = $("#dgBody");
    if (!body) return;
    body.innerHTML = `
      ${sentMsg ? `<div class="da-sent-ok">✓ ${E(sentMsg)}</div>` : ""}
      <label class="da-dropzone" id="dgDrop">
        <input type="file" id="dgFile" hidden accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv">
        <div class="da-drop-icon" aria-hidden="true">↑</div>
        <strong id="dgFileName">${selectedFile ? E(selectedFile.name) : "Dosya veya fotoğraf seç"}</strong>
        <span class="mu sm" id="dgFileSize">${selectedFile ? fmtSize(selectedFile.size) : "En fazla 5 MB · PDF, fotoğraf, belge"}</span>
      </label>
      <label class="jp-field" style="margin-top:12px">Kısa not (isteğe bağlı)
        <input id="dgNote" maxlength="120" placeholder="Örn. 7-A çalışma kâğıdı">
      </label>
      <div class="da-progress" id="dgProg" hidden><div id="dgProgBar"></div></div>
      <p class="mu sm center" id="dgStatus" style="margin:6px 0 0"></p>
      <button type="button" class="btn primary wide" id="dgSend" style="margin-top:14px" ${selectedFile ? "" : "disabled"}>Tahtaya gönder</button>`;

    const input = $("#dgFile");
    const sendBtn = $("#dgSend");
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > MAX_BYTES) {
        selectedFile = null;
        toast("Dosya çok büyük (en fazla 5 MB).", "err");
        renderForm();
        return;
      }
      if (f.size <= 0) {
        toast("Boş dosya gönderilemez.", "err");
        return;
      }
      selectedFile = f;
      $("#dgFileName").textContent = f.name;
      $("#dgFileSize").textContent = fmtSize(f.size);
      sendBtn.disabled = false;
    };

    sendBtn.onclick = async () => {
      if (!selectedFile) return;
      sendBtn.disabled = true;
      const prog = $("#dgProg");
      const bar = $("#dgProgBar");
      const st = $("#dgStatus");
      prog.hidden = false;
      bar.style.width = "10%";
      st.textContent = "Dosya hazırlanıyor…";
      try {
        const b64 = await fileToBase64(selectedFile);
        const chunks = [];
        for (let i = 0; i < b64.length; i += CHUNK_LEN) {
          chunks.push(b64.slice(i, i + CHUNK_LEN));
        }
        if (chunks.length > 12) throw new Error("Dosya çok büyük (en fazla 5 MB).");
        const note = ($("#dgNote")?.value || "").trim();
        const uid = fb.user()?.uid;
        if (!uid) await fb.anon();
        await fb.sendDosyaFile(
          code,
          { name: selectedFile.name, type: selectedFile.type, size: selectedFile.size, note },
          chunks,
          fb.user().uid,
          (done, total) => {
            const pct = Math.round((done / total) * 100);
            bar.style.width = `${pct}%`;
            st.textContent = `Gönderiliyor… %${pct}`;
          }
        );
        const sentName = selectedFile.name;
        selectedFile = null;
        toast("Dosya tahtaya gönderildi!");
        renderForm(`"${sentName}" tahtaya gönderildi. Başka bir dosya daha gönderebilirsin.`);
      } catch (e) {
        st.textContent = "";
        prog.hidden = true;
        sendBtn.disabled = false;
        toast(msg(e), "err");
      }
    };
  };

  renderForm();
}
