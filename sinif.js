// MatAtölye · Kalıcı Sınıf/Grup Profilleri, Hata Defteri, Konu Özeti ve A4 Yazdırılabilir Kartlar
import { KONU, SINIFLAR, etiket } from "./konular.js";
import { confirmGameDialog, openGameModal } from "./game-common.js";
import { soruGorselGetir } from "./soru-kaynak.js";
import { soruCozumGetir } from "./soru-depo.js";

function guvenliGorselUrl(u) {
  const s = String(u || "").trim().slice(0, 320);
  if (!s || /^(data:|javascript:|blob:)/i.test(s)) return "";
  return s;
}

let CLASSES_KEY, MISTAKES_KEY;
let activeUid = null;
let activeFb = null;
let syncedUid = null;
let syncPromise = null;
const syncListeners = new Set();

function notifySync() {
  syncListeners.forEach(fn => { try { fn(); } catch { } });
}

export function onTeacherDataSync(fn) {
  syncListeners.add(fn);
  return () => syncListeners.delete(fn);
}

export function selectTeacher(uid, fbRef) {
  if (!uid) return;
  const changed = activeUid !== uid;
  activeUid = uid;
  if (fbRef) activeFb = fbRef;
  CLASSES_KEY = "mt_classes_v1_" + uid;
  MISTAKES_KEY = "mt_mistakes_v1_" + uid;
  if (changed) {
    syncedUid = null;
    syncPromise = null;
  }
}

function readLocal(key) {
  if (!key) return [];
  try {
    const arr = JSON.parse(localStorage.getItem(key));
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

function writeLocal(key, list) {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { }
}

/** Öğretmenin sınıf listelerini ve hata defterini Firestore ile eşzamanlar. */
export async function syncTeacherData(uid = activeUid, fbRef = activeFb, force = false) {
  if (uid) selectTeacher(uid, fbRef);
  const targetUid = activeUid;
  const api = fbRef || activeFb;
  if (!targetUid || !api?.getClasses || !api?.getMistakes) {
    return { classes: loadClasses(), mistakes: loadMistakes(), synced: false };
  }
  if (!force && syncedUid === targetUid && !syncPromise) {
    return { classes: loadClasses(), mistakes: loadMistakes(), synced: true };
  }
  if (syncPromise && !force) return syncPromise;

  const task = (async () => {
    try {
      const [remoteClasses, remoteMistakes] = await Promise.all([
        api.getClasses(targetUid, force),
        api.getMistakes(targetUid, force)
      ]);
      if (activeUid !== targetUid) return { classes: [], mistakes: [], synced: false };

      let finalClasses = readLocal(CLASSES_KEY);
      if (remoteClasses !== null) {
        finalClasses = remoteClasses;
        writeLocal(CLASSES_KEY, finalClasses);
      } else if (finalClasses.length > 0) {
        // İlk bulut geçişi: mevcut cihazdaki sınıf listelerini otomatik olarak buluta aktar.
        await api.saveClasses(targetUid, finalClasses).catch(() => { });
      }

      let finalMistakes = readLocal(MISTAKES_KEY);
      if (remoteMistakes !== null) {
        finalMistakes = remoteMistakes;
        writeLocal(MISTAKES_KEY, finalMistakes);
      } else if (finalMistakes.length > 0) {
        // İlk bulut geçişi: mevcut cihazdaki hata defterini buluta aktar.
        await api.saveMistakes(targetUid, finalMistakes).catch(() => { });
      }

      syncedUid = targetUid;
      notifySync();
      return { classes: finalClasses, mistakes: finalMistakes, synced: true };
    } catch {
      return { classes: loadClasses(), mistakes: loadMistakes(), synced: false };
    } finally {
      if (syncPromise === task) syncPromise = null;
    }
  })();

  syncPromise = task;
  return task;
}

export function loadClasses() {
  return readLocal(CLASSES_KEY);
}

export function saveClasses(list) {
  const clean = Array.isArray(list) ? list : [];
  writeLocal(CLASSES_KEY, clean);
  if (activeUid && activeFb?.saveClasses) {
    return activeFb.saveClasses(activeUid, clean).catch(() => null);
  }
  return Promise.resolve(clean);
}

export function loadMistakes() {
  return readLocal(MISTAKES_KEY);
}

export function saveMistakes(list) {
  const clean = (Array.isArray(list) ? list : []).slice(0, 200).map(m => {
    const out = {
      qid: String(m?.qid || "").slice(0, 80),
      kod: String(m?.kod || "").slice(0, 40),
      answer: String(m?.answer || "").slice(0, 80),
      game: String(m?.game || "").slice(0, 40),
      note: String(m?.note || "").slice(0, 200),
      count: Math.max(1, Math.min(999, Number(m?.count) || 1)),
      at: Number(m?.at) || Date.now()
    };
    if (m?.kaynak === "matatolye") {
      out.kaynak = "matatolye";
      const alt = String(m?.altBaslikKod || "").slice(0, 40);
      if (alt) out.altBaslikKod = alt;
      const url = guvenliGorselUrl(m?.gorselUrl);
      if (url) out.gorselUrl = url;
    }
    return out;
  }).filter(m => m.qid);
  writeLocal(MISTAKES_KEY, clean);
  if (activeUid && activeFb?.saveMistakes) {
    return activeFb.saveMistakes(activeUid, clean).catch(() => null);
  }
  return Promise.resolve(clean);
}

/** Oyun sırasında yanlış/pas yapılan soruyu Hata Defterine ekler (aynı qid varsa sayacı artırır). */
export function addMistake({ qid, kod = "", answer = "", game = "", note = "", kaynak = "", altBaslikKod = "", gorselUrl = "" }) {
  if (!qid) return false;
  const list = loadMistakes();
  const isCentral = kaynak === "matatolye";
  const safeUrl = isCentral ? guvenliGorselUrl(gorselUrl) : "";
  const safeAlt = isCentral ? String(altBaslikKod || kod || "").slice(0, 40) : "";
  const existing = list.find(x => x.qid === qid);
  if (existing) {
    existing.count = (existing.count || 1) + 1;
    existing.at = Date.now();
    if (game) existing.game = game;
    if (note) existing.note = note;
    if (answer && !existing.answer) existing.answer = answer;
    if (isCentral) {
      existing.kaynak = "matatolye";
      if (safeAlt) existing.altBaslikKod = safeAlt;
      if (safeUrl) existing.gorselUrl = safeUrl;
    }
  } else {
    const entry = { qid, kod, answer, game, note, count: 1, at: Date.now() };
    if (isCentral) {
      entry.kaynak = "matatolye";
      if (safeAlt) entry.altBaslikKod = safeAlt;
      if (safeUrl) entry.gorselUrl = safeUrl;
    }
    list.unshift(entry);
  }
  saveMistakes(list);
  return true;
}

export function removeMistake(qid) {
  return saveMistakes(loadMistakes().filter(x => x.qid !== qid));
}

/** Eşleştirme ve Hafıza oyunlarını A4 kesilebilir kartlar hâlinde yazdırır. */
export function printCardPairs({ title, pairs = [] }) {
  document.querySelectorAll(".mt-print-overlay").forEach(el => el.remove());
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const cards = [];
  pairs.forEach((p, idx) => {
    cards.push(`<div class="mt-print-card">${esc(p.sol || "Görselli kart")}<small>${idx + 1}. çift · A</small></div>`);
    cards.push(`<div class="mt-print-card">${esc(p.sag || "Görselli kart")}<small>${idx + 1}. çift · B</small></div>`);
  });
  const el = document.createElement("div");
  el.className = "mt-print-overlay";
  el.innerHTML = `<h1 class="mt-print-title">${esc(title || "Kart Etkinliği")} — Kesilebilir Kartlar</h1>
    <div class="mt-print-grid">${cards.join("")}</div>`;
  document.body.append(el);
  setTimeout(() => {
    window.print();
    setTimeout(() => el.remove(), 600);
  }, 60);
}

/** Sınıf / Tema / Alt başlık filtresine göre bir sorunun eşleşip eşleşmediğini kontrol eder. */
export function matchTopicFilter(q, filter = {}) {
  const k = String(q?.kod || "");
  if (filter.kod) return k === filter.kod;
  if (filter.tema) return k.startsWith(filter.tema + ".");
  if (filter.sinif) return k.startsWith(String(filter.sinif) + ".");
  return true;
}

/** Önce sınıf, sonra tema/konu, ardından alt başlık seçtiren kademeli konu filtresi. */
export function mountCascadeTopicFilter({ container, bank = [], initial = {}, filterFn = null, onChange }) {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const eligible = filterFn ? bank.filter(filterFn) : bank;

  // Kaydedilmiş kod varsa sınıf/tema alanlarını otomatik doldur
  let sinif = initial.sinif ? String(initial.sinif) : "";
  let tema = initial.tema || "";
  let kod = initial.kod || "";
  if (kod && !sinif) {
    const parts = kod.split(".");
    if (parts.length >= 3) { sinif = parts[0]; tema = `${parts[0]}.${parts[1]}`; }
  } else if (tema && !sinif) {
    sinif = tema.split(".")[0] || "";
  }

  const countFor = f => eligible.filter(q => matchTopicFilter(q, f)).length;

  function render() {
    const temas = sinif && KONU[sinif] ? KONU[sinif].map((t, i) => ({
      id: `${sinif}.${i + 1}`,
      ad: t.ad,
      altlar: t.altlar || []
    })) : [];
    const activeTema = temas.find(t => t.id === tema) || null;
    const altlar = activeTema ? activeTema.altlar : [];

    container.innerHTML = `<div class="mt-cascade">
      <label class="jp-field">1. Sınıf
        <select data-c-sinif>
          <option value="">Tüm sınıflar (${eligible.length})</option>
          ${SINIFLAR.map(g => {
            const n = countFor({ sinif: g });
            return `<option value="${g}" ${String(g) === sinif ? "selected" : ""}>${g}. sınıf (${n})</option>`;
          }).join("")}
        </select>
      </label>
      <label class="jp-field">2. Konu / Tema
        <select data-c-tema ${!sinif ? "disabled" : ""}>
          <option value="">${sinif ? "Tüm konular" : "Önce sınıf seç"}</option>
          ${temas.map(t => {
            const n = countFor({ sinif, tema: t.id });
            return `<option value="${esc(t.id)}" ${t.id === tema ? "selected" : ""}>${esc(t.ad)} (${n})</option>`;
          }).join("")}
        </select>
      </label>
      <label class="jp-field">3. Alt başlık
        <select data-c-kod ${!activeTema ? "disabled" : ""}>
          <option value="">${activeTema ? "Tüm alt başlıklar" : "Önce konu seç"}</option>
          ${altlar.map(a => {
            const n = countFor({ sinif, tema, kod: a.id });
            return `<option value="${esc(a.id)}" ${a.id === kod ? "selected" : ""}>${esc(a.ad)} (${n})</option>`;
          }).join("")}
        </select>
      </label>
    </div>`;

    const emit = () => {
      if (onChange) onChange({ sinif, tema, kod }, eligible.filter(q => matchTopicFilter(q, { sinif, tema, kod })));
    };
    container.querySelector("[data-c-sinif]").onchange = e => {
      sinif = e.target.value;
      tema = "";
      kod = "";
      render();
      emit();
    };
    container.querySelector("[data-c-tema]").onchange = e => {
      tema = e.target.value;
      kod = "";
      render();
      emit();
    };
    container.querySelector("[data-c-kod]").onchange = e => {
      kod = e.target.value;
      emit();
    };
  }

  render();
  return { getValue: () => ({ sinif, tema, kod }) };
}

/* ====================== SINIF VE GRUP PROFİLLERİ ====================== */
export async function siniflarView(ctx) {
  const { view, $, E, toast, fb, uid, current } = ctx;
  selectTeacher(uid, fb);
  let classes = loadClasses();
  let editingId = null;
  let results = [];
  let syncState = "syncing"; // syncing | cloud | offline

  fb.listResults(uid).then(r => { results = r || []; if (!current || current()) renderSummary(); }).catch(() => { });
  syncTeacherData(uid, fb, true).then(res => {
    if (current && !current()) return;
    classes = res.classes;
    syncState = res.synced ? "cloud" : "offline";
    render();
  });

  function renderSummary() {
    const box = $("#sfResultsBox");
    if (!box) return;
    if (!results.length) {
      box.innerHTML = `<p class="mu sm">Henüz kayıtlı oyun sonucu yok. Oyun oynadıkça özet burada görünür.</p>`;
      return;
    }
    box.innerHTML = results.slice(0, 8).map(r => {
      const top = r.ranking?.[0];
      return `<div class="mt-heat-row">
        <div>
          <strong>${E(r.title || "Oyun")}</strong>
          <div class="mu sm">${r.ranking?.length || 0} grup${top ? ` · 1. ${E(top.name)} (${top.tot} puan)` : ""}</div>
        </div>
        <span class="mu sm">${r.at?.toDate ? r.at.toDate().toLocaleDateString("tr-TR") : ""}</span>
      </div>`;
    }).join("");
  }

  function render() {
    const ed = editingId ? classes.find(c => c.id === editingId) : null;
    const syncNote = syncState === "cloud"
      ? "Hesabınla bulutta eşzamanlı — evdeki bilgisayarından ve okul tahtasından aynı listelere erişebilirsin."
      : syncState === "offline"
        ? "Çevrimdışı çalışma: değişiklikler bu cihazda tutulur, bağlantı geldiğinde buluta aktarılır."
        : "Bulutla eşzamanlanıyor…";
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-page-head">
        <div>
          <h1>Sınıflar ve Gruplar</h1>
          <p class="jp-page-sub">Sınıf listelerini bir kez kaydet; Tahta Araçları’ndaki rastgele öğrenci seçicide ve Çarkıfelek oyununda tek tıkla kullan.</p>
        </div>
      </div>

      <div class="mt-two-col">
        <section class="mt-panel-card">
          <h2>${ed ? "Sınıfı düzenle" : "Yeni sınıf ekle"}</h2>
          <label class="jp-field" style="margin-top:10px">Sınıf adı
            <input id="sfName" maxlength="40" placeholder="Örn. 7-A" value="${E(ed?.name || "")}">
          </label>
          <label class="jp-field" style="margin-top:10px">Öğrenci veya grup isimleri (her satıra bir isim)
            <textarea id="sfStudents" rows="7" style="width:100%;padding:10px;border:1.5px solid #d5cbb8;border-radius:10px;font:inherit" placeholder="Ali&#10;Ayşe&#10;Mehmet&#10;Zeynep">${E((ed?.students || []).join("\n"))}</textarea>
          </label>
          <div class="row" style="margin-top:12px">
            <button type="button" class="btn primary" id="sfSave">${ed ? "Güncelle" : "Sınıfı kaydet"}</button>
            ${ed ? `<button type="button" class="btn" id="sfCancel">Vazgeç</button>` : ""}
          </div>
          <p class="mu sm" style="margin:10px 0 0">${E(syncNote)}</p>
        </section>

        <section class="mt-panel-card">
          <h2>Son oyun sonuçları</h2>
          <div id="sfResultsBox" style="margin-top:10px"><p class="mu sm">Yükleniyor…</p></div>
        </section>
      </div>

      <h2 style="margin:22px 0 10px;font-family:'Fraunces Variable',Georgia,serif">Kayıtlı sınıflar (${classes.length})</h2>
      ${classes.length === 0 ? `<div class="mt-panel-card"><p class="mu">Henüz sınıf eklemedin. Sol taraftaki formdan ilk sınıfını oluşturabilirsin.</p></div>`
        : `<div class="mt-two-col">
            ${classes.map(c => `<article class="mt-class-card">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <h3>${E(c.name)}</h3>
                <span class="mu sm" style="font-weight:700">${c.students.length} isim</span>
              </div>
              <div class="mt-student-chips">
                ${c.students.slice(0, 18).map(s => `<span class="mt-student-chip">${E(s)}</span>`).join("")}
                ${c.students.length > 18 ? `<span class="mt-student-chip">+${c.students.length - 18} kişi</span>` : ""}
              </div>
              <div class="row" style="margin-top:auto">
                <button type="button" class="btn sm" data-edit="${E(c.id)}">Düzenle</button>
                <button type="button" class="btn sm danger" data-del="${E(c.id)}">Sil</button>
              </div>
            </article>`).join("")}
          </div>`}
    </div>`;

    renderSummary();

    $("#sfSave").onclick = async () => {
      const name = $("#sfName").value.trim().slice(0, 40);
      const students = $("#sfStudents").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 60);
      if (!name) return toast("Sınıf adı yaz.", "err");
      if (!students.length) return toast("En az bir isim ekle.", "err");
      const wasEdit = !!editingId;
      if (editingId) {
        const target = classes.find(c => c.id === editingId);
        if (target) { target.name = name; target.students = students; }
        editingId = null;
      } else {
        classes.unshift({ id: "cls_" + Date.now().toString(36), name, students });
      }
      render();
      const saved = await saveClasses(classes);
      syncState = saved ? "cloud" : "offline";
      toast(wasEdit ? "Sınıf güncellendi." : "Sınıf kaydedildi.");
      if (!current || current()) render();
    };
    const cancel = $("#sfCancel");
    if (cancel) cancel.onclick = () => { editingId = null; render(); };

    view.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => {
      editingId = b.dataset.edit;
      render();
      $("#sfName")?.focus();
    });
    view.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      const cls = classes.find(c => c.id === b.dataset.del);
      if (!cls) return;
      const ok = await confirmGameDialog({
        title: "Sınıfı sil",
        text: `"${cls.name}" listesi hesabından ve bu cihazdan silinecek.`,
        confirmLabel: "Sil",
        danger: true,
        root: view
      });
      if (!ok) return;
      classes = classes.filter(c => c.id !== cls.id);
      if (editingId === cls.id) editingId = null;
      render();
      const saved = await saveClasses(classes);
      syncState = saved ? "cloud" : "offline";
      toast("Sınıf silindi.");
      if (!current || current()) render();
    });
  }

  render();
}

/* ====================== HATA DEFTERİ & KONU ISI HARİTASI ====================== */
export async function hataDefteriView(ctx) {
  const { view, $, E, fb, uid, toast, current } = ctx;
  selectTeacher(uid, fb);
  let list = loadMistakes();
  let filterKod = "";
  let bankMap = new Map();
  let syncState = "syncing";

  fb.listQuestions(uid).then(bank => {
    if (current && !current()) return;
    bankMap = new Map(bank.map(q => [q.id, q]));
    render();
  }).catch(() => { });

  syncTeacherData(uid, fb, true).then(res => {
    if (current && !current()) return;
    list = res.mistakes;
    syncState = res.synced ? "cloud" : "offline";
    render();
  });

  function render() {
    const topicCounts = new Map();
    list.forEach(m => {
      const k = m.kod || "konusuz";
      topicCounts.set(k, (topicCounts.get(k) || 0) + (m.count || 1));
    });
    const sortedTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1]);
    const maxCount = sortedTopics[0]?.[1] || 1;
    const shown = filterKod ? list.filter(m => (m.kod || "konusuz") === filterKod) : list;
    const syncNote = syncState === "cloud"
      ? "Bulutta eşzamanlı — tüm cihazlarından erişebilirsin."
      : syncState === "offline"
        ? "Çevrimdışı — bağlantı kurulduğunda eşzamanlanır."
        : "Bulutla eşzamanlanıyor…";

    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-page-head">
        <div>
          <h1>Hata Defteri</h1>
          <p class="jp-page-sub">Oyunlarda sınıfta zorlanılan veya yanlış yapılan sorular burada toplanır; en çok takılınan konuları anında görebilirsin. · ${E(syncNote)}</p>
        </div>
        ${list.length ? `<button type="button" class="btn danger" id="hdClear">Tümünü temizle</button>` : ""}
      </div>

      ${list.length === 0 ? `<div class="jp-empty">
        <h2>Hata defteri tertemiz</h2>
        <p>Jeopardy, Çarkıfelek, Kim Milyoner veya Çıkış Bileti oyunlarında bir soru yanlış yapıldığında “Hata defterine ekle” düğmesiyle buraya kaydedebilirsin.</p>
        <a class="btn primary" href="#/oyunlar">Oyunlara git</a>
      </div>` : `
      <div class="mt-two-col" style="grid-template-columns:minmax(240px,320px) 1fr;align-items:start">
        <section class="mt-panel-card">
          <h2>Konu yoğunluğu</h2>
          <div style="margin-top:8px">
            <button type="button" class="mt-chip ${!filterKod ? "is-active" : ""}" id="hdAll" style="margin-bottom:8px;width:100%">Tüm konular (${list.length})</button>
            ${sortedTopics.map(([k, cnt]) => `
              <div class="mt-heat-row" style="cursor:pointer" data-f="${E(k)}">
                <div style="min-width:0">
                  <div style="font-weight:${filterKod === k ? 800 : 600};font-size:0.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                    ${k === "konusuz" ? "Konusuz" : E(etiket(k, true) || k)}
                  </div>
                  <div class="mt-heat-bar"><div style="width:${Math.round((cnt / maxCount) * 100)}%"></div></div>
                </div>
                <strong>${cnt}×</strong>
              </div>`).join("")}
          </div>
        </section>

        <section class="mt-panel-card">
          <h2>Tekrar edilecek sorular (${shown.length})</h2>
          <div class="da-file-list" style="margin-top:12px">
            ${shown.map(m => {
              const isCentral = m.kaynak === "matatolye";
              const q = isCentral ? null : bankMap.get(m.qid);
              const ans = m.answer || q?.answer || "";
              const tName = m.kod ? (etiket(m.kod, true) || m.kod) : (q?.topic || "Konusuz");
              return `<article class="da-file-item">
                <div class="da-file-thumb"><span>${m.count || 1}×</span></div>
                <div class="da-file-info">
                  <div class="da-file-name">${E(tName)} ${isCentral ? `<span class="mk-src-tag">MatAtölye Soruları</span>` : ""}</div>
                  <div class="da-file-meta">${m.game ? E(m.game) + " · " : ""}${ans ? `Cevap: ${E(ans)}` : (isCentral ? "MatAtölye Soruları" : "Soru Bankam")}</div>
                </div>
                <div class="da-file-btns">
                  <button type="button" class="btn sm primary" data-view="${E(m.qid)}">Göster</button>
                  <button type="button" class="btn sm" data-done="${E(m.qid)}">Öğrenildi</button>
                </div>
              </article>`;
            }).join("")}
          </div>
        </section>
      </div>`}
    </div>`;

    const allBtn = $("#hdAll");
    if (allBtn) allBtn.onclick = () => { filterKod = ""; render(); };
    view.querySelectorAll("[data-f]").forEach(el => el.onclick = () => { filterKod = el.dataset.f; render(); });
    const clr = $("#hdClear");
    if (clr) clr.onclick = async () => {
      const ok = await confirmGameDialog({
        title: "Hata defterini temizle",
        text: "Kaydedilen tüm tekrar soruları hesabından ve bu cihazdan kaldırılacak.",
        confirmLabel: "Temizle",
        danger: true,
        root: view
      });
      if (!ok) return;
      list = [];
      await saveMistakes(list);
      toast("Hata defteri temizlendi.");
      if (!current || current()) render();
    };
    view.querySelectorAll("[data-done]").forEach(b => b.onclick = async () => {
      await removeMistake(b.dataset.done);
      list = loadMistakes();
      toast("Soru öğrenildi olarak kaldırıldı.");
      if (!current || current()) render();
    });
    view.querySelectorAll("[data-view]").forEach(b => b.onclick = async () => {
      const qid = b.dataset.view;
      const m = list.find(x => x.qid === qid);
      const isCentral = m?.kaynak === "matatolye";
      const q = isCentral ? null : bankMap.get(qid);
      const ans = m?.answer || q?.answer || "";
      const modal = openGameModal({
        root: view,
        html: `<div class="jp-modal-head">
          <div>
            <p class="jp-modal-kicker">Hata defteri tekrarı${isCentral ? " · MatAtölye Soruları" : ""}</p>
            <h2 class="jp-modal-title">${E(m?.kod ? etiket(m.kod, true) : "Soru")}</h2>
          </div>
          <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
        </div>
        <div class="jp-question-frame" id="hdFrame"><span style="color:#49566c">Görsel yükleniyor…</span></div>
        <div id="hdAnsBox">${ans ? `<p style="margin:10px 0 0;color:#ffe69c;font-weight:700">Cevap: ${E(ans)}</p>` : ""}</div>
        <div class="jp-modal-footer">
          <button type="button" class="jp-btn ok" id="hdMarkOk">Öğrenildi (kaldır)</button>
          <button type="button" class="jp-btn subtle" data-x2>Kapat</button>
        </div>`
      });
      modal.box.querySelector("[data-x]").onclick = modal.close;
      modal.box.querySelector("[data-x2]").onclick = modal.close;
      modal.box.querySelector("#hdMarkOk").onclick = async () => {
        await removeMistake(qid);
        list = loadMistakes();
        modal.close();
        toast("Soru öğrenildi olarak işaretlendi.");
        if (!current || current()) render();
      };
      const target = isCentral
        ? { id: qid, kaynak: "matatolye", gorselUrl: m.gorselUrl || "", altBaslikKod: m.altBaslikKod || m.kod || "" }
        : qid;
      const src = await soruGorselGetir(fb, uid, target).catch(() => null);
      const frame = modal.box.querySelector("#hdFrame");
      if (frame) frame.innerHTML = src ? `<img src="${E(src)}" alt="Soru görseli">` : `<span style="color:#7f1d1d">Soru görseli bulunamadı.</span>`;
      if (isCentral && !ans) {
        const coz = await soruCozumGetir(m.altBaslikKod || m.kod, qid).catch(() => null);
        const ansBox = modal.box.querySelector("#hdAnsBox");
        if (coz?.dogruCevap && ansBox) {
          ansBox.innerHTML = `<p style="margin:10px 0 0;color:#ffe69c;font-weight:700">Cevap: ${E(coz.dogruCevap)}</p>`;
        }
      }
    });
  }

  render();
}
