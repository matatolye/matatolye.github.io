// MatAtölye · Çarkıfelek: liste, kademeli konu seçimiyle kurulum/kaydetme ve kalan soru sayaçlı canlı tahta.
import { etiket } from "./konular.js";
import { onDetach } from "./perf.js";
import {
  createGameAudio,
  openGameModal,
  confirmGameDialog,
  toggleStageFullscreen
} from "./game-common.js";
import {
  loadClasses,
  addMistake,
  matchTopicFilter
} from "./sinif.js";
import { ZORLUKLAR, zorlukEtiketi, gecerliZorluk } from "./soru-depo.js";
import {
  gecerliKaynak,
  depoRefsTopla,
  depoReferanslariniCoz,
  depoSorulariniYukle,
  soruCozumleriHazirla,
  soruGorselGetir,
  mountKaynakliHavuz
} from "./soru-kaynak.js";

const WHEEL_PAL = ["#1e4278", "#2b6cb0", "#d99b08", "#0f766e", "#9a3412", "#4338ca", "#166534", "#b45309"];

function filterLabel(C) {
  if (C.kod) return etiket(C.kod, true) || C.kod;
  if (C.tema) return `${C.sinif || C.tema.split(".")[0]}. sınıf · Tema ${C.tema.split(".")[1]}`;
  if (C.sinif) return `${C.sinif}. sınıf`;
  return "Tüm konular";
}

function buildWheelSvg(items) {
  const cx = 180, cy = 180, r = 166;
  const shown = items.length > 20 ? items.slice(0, 20) : items;
  if (!shown.length) return "";
  const sweep = 360 / shown.length;
  const polar = (rad, deg) => {
    const a = (deg - 90) * Math.PI / 180;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  };
  const paths = shown.map((label, i) => {
    const s = i * sweep, e = s + sweep, mid = s + sweep / 2;
    const [x1, y1] = polar(r, s);
    const [x2, y2] = polar(r, e);
    const [tx, ty] = polar(r * 0.64, mid);
    const large = sweep > 180 ? 1 : 0;
    const shortLabel = String(label).length > 13 ? String(label).slice(0, 12) + "…" : String(label);
    return `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${large} 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z"
      fill="${WHEEL_PAL[i % WHEEL_PAL.length]}" stroke="#ffe69c" stroke-width="2"/>
      <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" fill="#fff" font-family="Hanken Grotesk Variable, system-ui, sans-serif"
        font-size="${shown.length > 12 ? 12 : 14}" font-weight="700" text-anchor="middle" dominant-baseline="central"
        transform="rotate(${(mid + 90).toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})">${shortLabel.replace(/[<>&]/g, "")}</text>`;
  }).join("");
  return `<div class="ck-wheel-wrap">
    <div class="ck-pointer" aria-hidden="true"></div>
    <svg class="ck-wheel-svg" viewBox="0 0 360 360">
      <circle cx="${cx}" cy="${cy}" r="175" fill="#091529" stroke="#f2b705" stroke-width="6"/>
      <g class="ck-wheel-rot" id="ckRot">${paths}</g>
      <circle cx="${cx}" cy="${cy}" r="22" fill="#f2b705" stroke="#091529" stroke-width="4"/>
    </svg>
  </div>`;
}

/* ====================== LİSTE EKRANI ====================== */
export async function carkifelekView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Çarkıfelek</h1>
        <p class="jp-page-sub">Kayıtlı çark oyunlarını aç veya sınıf ve konuya göre yeni bir çarkıfelek oluştur.</p>
      </div>
      <a class="btn primary" href="#/carkifelek/yeni">＋ Yeni çarkıfelek</a>
    </div>
    <div id="ckList" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "carkifelek");
  } catch (e) {
    $("#ckList").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#ckList").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/compass.svg" alt="">
        <h2>Henüz çarkıfelek oyunu yok</h2>
        <p>Sınıf ve alt başlık seçip öğrencilerini ekleyerek ilk çarkıfelek oyununu kaydet.</p>
        <a class="btn primary" href="#/carkifelek/yeni">İlk çarkıfeleği kur</a>
      </div>`;
      return;
    }
    $("#ckList").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const namesCount = Array.isArray(c.names) ? c.names.length : 0;
      const qCount = Array.isArray(c.qids) && c.qids.length ? `${c.qids.length} seçili soru` : filterLabel(c);
      const meta = [qCount, `${namesCount} isim`, c.soruSure > 0 ? `${c.soruSure} sn` : "Süre yok"].join(" · ");
      return `<article class="jp-game-card">
        <div class="gm-mini-mem" style="grid-template-columns:1fr;place-items:center;font-family:'Fraunces Variable',Georgia,serif;color:#ffe69c;font-size:1.35rem">
          <span class="open" style="width:70px;height:70px;border-radius:999px;display:grid;place-items:center">ÇARK</span>
        </div>
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız çarkıfelek")}</h2>
          <div class="jp-meta">${E(meta)}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/carkifelek/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/carkifelek/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn danger" data-del="${E(c.id)}">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
      const game = list.find(x => x.id === btn.dataset.del);
      if (!game) return;
      const ok = await confirmGameDialog({
        title: "Oyunu sil",
        text: `"${game.title || "Adsız çarkıfelek"}" kalıcı olarak silinecek.`,
        confirmLabel: "Sil",
        danger: true,
        root: view
      });
      if (!ok) return;
      run(btn, async () => {
        await fb.deleteComp(uid, game.id);
        list = list.filter(x => x.id !== game.id);
        toast("Çarkıfelek silindi.");
        renderList();
      });
    });
  }

  renderList();
}

/* ====================== KURULUM / KAYDETME EKRANI ====================== */
export async function carkifelekBuilder(ctx, id) {
  const { view, $, E, fb, uid, toast, run, msg } = ctx;
  const classes = loadClasses();
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;

  let bank, C;
  try {
    bank = await fb.listQuestions(uid);
    C = id === "yeni"
      ? {
          tip: "carkifelek",
          title: "",
          sinif: "",
          tema: "",
          kod: "",
          qids: [],
          names: ["Grup 1", "Grup 2", "Grup 3", "Grup 4"],
          soruSure: 45
        }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "carkifelek") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Çarkıfelek oyunu bulunamadı.</p><a class="btn" href="#/carkifelek">Listeye dön</a></div></div>`;
    return;
  }

  let cid = id === "yeni" ? null : id;
  let pickedIds = new Set(Array.isArray(C.qids) ? C.qids : []);
  const depoMap = await depoReferanslariniCoz(C.depoRefs);
  const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
  let filter = {
    kaynak: gecerliKaynak(C.kaynak || "kisisel", true),
    sinif: C.sinif || "",
    tema: C.tema || "",
    kod: C.kod || "",
    zorluklar: Array.isArray(C.zorluklar) ? [...C.zorluklar] : []
  };
  let latestPool = [];

  function renderMatchInfo(matched) {
    for (const q of matched) byId[q.id] = q;
    const info = $("#ckMatchInfo");
    const listBox = $("#ckQPickList");
    if (info) {
      info.textContent = pickedIds.size
        ? `${pickedIds.size} soru elle seçildi (eşleşen: ${matched.length}).`
        : `Bu filtreyle ${matched.length} soru oyuna dahil edilecek.`;
    }
    if (listBox) {
      if (!matched.length) {
        listBox.innerHTML = `<p class="mu sm">Bu filtreye uygun soru bulunamadı.</p>`;
        return;
      }
      listBox.innerHTML = matched.slice(0, 60).map(q => {
        const checked = pickedIds.has(q.id);
        const baslik = q.kaynak === "matatolye"
          ? (q.altBaslik || q.tema || "MatAtölye")
          : (q.kod ? etiket(q.kod, true) : "Konusuz");
        const ek = q.kaynak === "matatolye"
          ? ` · ${zorlukEtiketi(q.zorluk) || "Orta"} · MatAtölye`
          : (q.answer ? ` · Cevap: ${q.answer}` : "");
        return `<label class="mt-qcheck">
          <input type="checkbox" data-qpick="${E(q.id)}" ${checked ? "checked" : ""}>
          <span><strong>${E(baslik)}</strong>${E(ek)}</span>
        </label>`;
      }).join("");
      listBox.querySelectorAll("[data-qpick]").forEach(chk => chk.onchange = () => {
        if (chk.checked) pickedIds.add(chk.dataset.qpick);
        else pickedIds.delete(chk.dataset.qpick);
        const iEl = $("#ckMatchInfo");
        if (iEl) {
          iEl.textContent = pickedIds.size
            ? `${pickedIds.size} soru elle seçildi (eşleşen: ${matched.length}).`
            : `Bu filtreyle ${matched.length} soru oyuna dahil edilecek.`;
        }
      });
    }
  }

  function render() {
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/carkifelek">← Çarkıfelek oyunları</a>
          <h1>${cid ? "Çarkıfeleği düzenle" : "Yeni çarkıfelek"}</h1>
        </div>
        <div class="jp-builder-actions">
          ${cid ? `<a class="btn" href="#/carkifelek/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="ckSave">Kaydet</button>
        </div>
      </div>

      <div class="mt-two-col">
        <section class="mt-panel-card">
          <h2>Oyun ayarları</h2>
          <label class="jp-field" style="margin-top:10px">Oyun başlığı
            <input id="ckTitle" maxlength="80" placeholder="Örn. 9-A Mutlak Değer Çarkı" value="${E(C.title)}">
          </label>
          <div style="margin-top:12px" id="ckCascade"></div>
          <p class="mu sm" id="ckMatchInfo" style="margin:8px 0 0"></p>
          <details style="margin-top:10px">
            <summary style="cursor:pointer;font-weight:700;font-size:0.9rem">İsteğe bağlı: soruları tek tek seç</summary>
            <div class="mt-qpick-box" id="ckQPickList" style="margin-top:8px"></div>
            <button type="button" class="btn sm" id="ckClearPick" style="margin-top:6px">Elle seçimi temizle (tümünü kullan)</button>
          </details>
          <label class="jp-field" style="margin-top:12px">Soru süresi
            <select id="ckSure">
              <option value="0" ${+C.soruSure === 0 ? "selected" : ""}>Süre yok</option>
              <option value="20" ${+C.soruSure === 20 ? "selected" : ""}>20 saniye</option>
              <option value="30" ${+C.soruSure === 30 ? "selected" : ""}>30 saniye</option>
              <option value="45" ${+C.soruSure === 45 ? "selected" : ""}>45 saniye</option>
              <option value="60" ${+C.soruSure === 60 ? "selected" : ""}>60 saniye</option>
            </select>
          </label>
        </section>

        <section class="mt-panel-card">
          <h2>Çarktaki isimler</h2>
          ${classes.length ? `<label class="jp-field" style="margin-top:10px">Kayıtlı sınıf listesi aktar
            <select id="ckCls">
              <option value="">— Sınıf seç —</option>
              ${classes.map(c => `<option value="${E(c.id)}">${E(c.name)} (${c.students.length} kişi)</option>`).join("")}
            </select>
          </label>` : `<p class="mu sm">İpucu: <a href="#/siniflar">Sınıflar & Gruplar</a> ekranından listeni kaydedebilirsin.</p>`}
          <label class="jp-field" style="margin-top:10px">İsimler (her satıra bir isim)
            <textarea id="ckNames" rows="8" style="width:100%;padding:10px;border:1.5px solid #d5cbb8;border-radius:10px;font:inherit">${E((C.names || []).join("\n"))}</textarea>
          </label>
        </section>
      </div>
    </div>`;

    mountKaynakliHavuz({
      container: $("#ckCascade"),
      bank,
      initial: filter,
      onChange: ({ kaynak, sinif, tema, kod, zorluklar, havuz }) => {
        filter = { kaynak, sinif, tema, kod, zorluklar };
        latestPool = havuz || [];
        renderMatchInfo(latestPool);
      }
    });

    $("#ckClearPick").onclick = () => {
      pickedIds.clear();
      renderMatchInfo(latestPool);
    };
    const clsSel = $("#ckCls");
    if (clsSel) clsSel.onchange = () => {
      const c = classes.find(x => x.id === clsSel.value);
      if (c) $("#ckNames").value = c.students.join("\n");
    };

    $("#ckSave").onclick = () => run($("#ckSave"), async () => {
      const title = $("#ckTitle").value.trim().slice(0, 80);
      const names = $("#ckNames").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 20);
      const soruSure = +$("#ckSure").value || 0;
      const pool = pickedIds.size
        ? [...pickedIds].map(x => byId[x]).filter(Boolean)
        : latestPool;
      if (!title) return toast("Oyun başlığı yaz.", "err");
      if (names.length < 2) return toast("Çark için en az 2 isim gir.", "err");
      if (!pool.length) return toast("Seçili filtrede soru bulunamadı.", "err");
      const depoRefs = pickedIds.size ? depoRefsTopla(pool) : {};
      C = {
        tip: "carkifelek",
        title,
        kaynak: filter.kaynak || "kisisel",
        sinif: filter.sinif || "",
        tema: filter.tema || "",
        kod: filter.kod || "",
        zorluklar: filter.zorluklar || [],
        qids: [...pickedIds],
        names,
        soruSure
      };
      if (Object.keys(depoRefs).length) C.depoRefs = depoRefs;
      cid = await fb.saveComp(uid, cid, C);
      if (location.hash !== "#/carkifelek/" + cid) history.replaceState(null, "", "#/carkifelek/" + cid);
      toast("Çarkıfelek kaydedildi.");
      render();
    });
  }

  render();
}

/* ====================== CANLI TAHTA EKRANI ====================== */
export async function carkifelekTahta(ctx, id) {
  const { view, $, E, fb, uid, toast, msg } = ctx;
  const audio = createGameAudio();
  document.body.classList.add("jp-live");

  let detached = false;
  let spinTimer = null;
  let tickTimer = null;
  let qTimer = null;

  onDetach(view, () => {
    detached = true;
    clearTimeout(spinTimer);
    clearInterval(tickTimer);
    clearInterval(qTimer);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Çarkıfelek hazırlanıyor…</p></div>`;

  let C, bank;
  try {
    [C, bank] = await Promise.all([fb.getComp(uid, id), fb.listQuestions(uid)]);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/carkifelek">Listeye dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "carkifelek") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Oyun bulunamadı.</p><a class="jp-btn gold" href="#/carkifelek">Listeye dön</a></div></div>`;
    return;
  }

  let pool = [];
  if (Array.isArray(C.qids) && C.qids.length) {
    const depoMap = await depoReferanslariniCoz(C.depoRefs);
    const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
    pool = C.qids.map(x => byId[x]).filter(Boolean);
  } else {
    const kaynak = gecerliKaynak(C.kaynak || "kisisel", true);
    const zSet = new Set((C.zorluklar || []).map(gecerliZorluk).filter(Boolean));
    const kisisel = kaynak === "matatolye"
      ? []
      : bank.filter(q => matchTopicFilter(q, C) && (!zSet.size || zSet.size >= ZORLUKLAR.length || zSet.has(gecerliZorluk(q.level))));
    const merkezi = kaynak === "kisisel"
      ? []
      : await depoSorulariniYukle({ sinif: C.sinif, tema: C.tema, kod: C.kod, zorluklar: C.zorluklar }).catch(() => []);
    const gorulen = new Set();
    for (const q of [...kisisel, ...merkezi]) {
      if (!gorulen.has(q.id)) { gorulen.add(q.id); pool.push(q); }
    }
  }
  const items = Array.isArray(C.names) && C.names.length >= 2 ? C.names : ["Grup 1", "Grup 2"];
  const soruSure = Math.max(0, Number(C.soruSure) || 0);
  if (!pool.length) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Seçili kaynak ve filtrede soru bulunamadı.</p><a class="jp-btn gold" href="#/carkifelek/${E(id)}">Oyunu düzenle</a></div></div>`;
    return;
  }

  let scores = Object.fromEntries(items.map(n => [n, 0]));
  let askedIds = new Set();
  let angle = 0;
  let spinning = false;
  let lastPicked = "";

  const remainingCount = () => Math.max(0, pool.length - askedIds.size);

  function pickQuestion() {
    let avail = pool.filter(q => !askedIds.has(q.id));
    if (!avail.length) return null;
    const q = avail[Math.floor(Math.random() * avail.length)];
    askedIds.add(q.id);
    return q;
  }

  async function openQuestionModal(who, q) {
    if (q.kaynak === "matatolye" && !q.answer) {
      await soruCozumleriHazirla([q]).catch(() => {});
    }
    let left = soruSure;
    let paused = false;
    let shownAns = false;
    const modal = openGameModal({
      root: view,
      onClose: () => { clearInterval(qTimer); renderLive(); },
      html: `<div class="jp-modal-head">
        <div>
          <p class="jp-modal-kicker">Çarkıfelek · ${E(q.kod ? etiket(q.kod, true) : (q.altBaslik || "Soru"))} · Kalan: ${remainingCount()} / ${pool.length}</p>
          <h2 class="jp-modal-title">Sıra: ${E(who)}</h2>
        </div>
        <button type="button" class="jp-close" data-x aria-label="Kapat">×</button>
      </div>
      <div class="jp-q-tools">
        <div style="display:flex;gap:8px;align-items:center">
          ${soruSure > 0 ? `<span class="jp-q-timer" id="ckQTimer">⏱ ${left} sn</span>
          <button type="button" class="jp-ctrl" id="ckQPause">Duraklat</button>` : ""}
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          ${q.answer ? `<button type="button" class="jp-ctrl" id="ckAnsBtn">Cevabı göster</button>
          <span class="jp-answer-reveal" id="ckAnsBox" hidden>Cevap: ${E(q.answer)}</span>` : ""}
        </div>
      </div>
      <div class="jp-question-frame" id="ckQFrame"><span style="color:#49566c">Görsel yükleniyor…</span></div>
      <div class="jp-answer-actions">
        <button type="button" class="jp-btn ok" id="ckOk">✓ Doğru (+10)</button>
        <button type="button" class="jp-btn err" id="ckErr">✕ Yanlış</button>
        <button type="button" class="jp-btn subtle" id="ckMistake">+ Hata defteri</button>
      </div>`
    });
    modal.box.querySelector("[data-x]").onclick = modal.close;

    const ansBtn = modal.box.querySelector("#ckAnsBtn");
    const ansBox = modal.box.querySelector("#ckAnsBox");
    if (ansBtn && ansBox) {
      ansBtn.onclick = () => {
        shownAns = !shownAns;
        ansBox.hidden = !shownAns;
        ansBtn.textContent = shownAns ? "Cevabı gizle" : "Cevabı göster";
      };
    }
    const pBtn = modal.box.querySelector("#ckQPause");
    if (pBtn) pBtn.onclick = () => { paused = !paused; pBtn.textContent = paused ? "Devam" : "Duraklat"; };

    if (soruSure > 0) {
      clearInterval(qTimer);
      qTimer = setInterval(() => {
        if (paused || left <= 0) return;
        left -= 1;
        const el = modal.box.querySelector("#ckQTimer");
        if (el) {
          el.textContent = left === 0 ? "⏱ Süre doldu" : `⏱ ${left} sn`;
          el.classList.toggle("is-low", left <= 5);
        }
        if (left <= 5 && left > 0) audio.tick();
        if (left === 0) { audio.timeout(); clearInterval(qTimer); }
      }, 1000);
    }

    const mistakePayload = () => ({
      qid: q.id,
      kod: q.kod || q.altBaslikKod || "",
      answer: q.answer || "",
      game: "Çarkıfelek",
      kaynak: q.kaynak || "kisisel",
      altBaslikKod: q.altBaslikKod || q.kod || "",
      gorselUrl: q.gorselUrl || ""
    });

    modal.box.querySelector("#ckOk").onclick = () => {
      scores[who] = (scores[who] || 0) + 10;
      audio.ok();
      toast(`${who}: +10 puan`);
      modal.close();
    };
    modal.box.querySelector("#ckErr").onclick = () => {
      audio.err();
      addMistake(mistakePayload());
      toast("Hata defterine kaydedildi.", "err");
      modal.close();
    };
    modal.box.querySelector("#ckMistake").onclick = () => {
      addMistake(mistakePayload());
      toast("Soru hata defterine eklendi.");
    };

    const src = await soruGorselGetir(fb, uid, q, C.depoRefs).catch(() => null);
    const frame = modal.box.querySelector("#ckQFrame");
    if (frame) frame.innerHTML = src ? `<img src="${E(src)}" alt="Soru görseli">` : `<span style="color:#7f1d1d">Soru görseli yüklenemedi.</span>`;
  }

  function renderLive() {
    if (detached) return;
    const rem = remainingCount();
    const sorted = [...items].sort((a, b) => (scores[b] || 0) - (scores[a] || 0));

    view.innerHTML = `<div class="jp-stage" id="ckStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/carkifelek" class="jp-hud-back">← Oyunlar</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Çarkıfelek")}</h1>
            <div class="jp-hud-meta">${E(filterLabel(C))} · Kalan soru: <strong>${rem} / ${pool.length}</strong></div>
          </div>
        </div>
        <div class="jp-hud-controls">
          <span class="gm-timer-pill" style="${rem === 0 ? "border-color:#ef4444;color:#fecaca" : ""}">Kalan: ${rem} / ${pool.length}</span>
          <button type="button" class="jp-ctrl" id="ckRefill">Soruları yenile</button>
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="ckSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="ckFull">${document.fullscreenElement ? "Pencereden çık" : "Tam ekran"}</button>
        </div>
      </header>

      <div class="ck-layout">
        <div style="text-align:center">
          ${buildWheelSvg(items)}
          <div style="margin-top:18px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            ${rem > 0
              ? `<button type="button" class="jp-btn gold" id="ckSpin" style="min-width:190px;font-size:1.1rem">Çarkı çevir</button>`
              : `<button type="button" class="jp-btn gold" id="ckRefillMain" style="min-width:210px">Tüm sorular bitti · Yenile</button>`}
            ${lastPicked && rem > 0 ? `<button type="button" class="jp-btn subtle" id="ckOpenAgain">${E(lastPicked)} için yeni soru</button>` : ""}
          </div>
        </div>
        <section style="background:rgba(11,22,42,0.85);border:1.5px solid rgba(242,183,5,0.3);border-radius:18px;padding:18px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px">
            <h2 style="margin:0;font-family:'Fraunces Variable',Georgia,serif;color:#ffe69c">Puan tablosu</h2>
            <span style="font-size:0.88rem;font-weight:700;color:#dce6f5;background:rgba(242,183,5,0.16);border:1px solid rgba(242,183,5,0.4);padding:4px 10px;border-radius:999px">Kalan soru: ${rem} / ${pool.length}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;max-height:54vh;overflow:auto">
            ${sorted.map(n => `<div style="padding:10px 12px;border-radius:12px;background:${n === lastPicked ? "rgba(242,183,5,0.22)" : "rgba(255,255,255,0.06)"};border:1px solid ${n === lastPicked ? "#f2b705" : "rgba(255,255,255,0.12)"}">
              <div style="font-weight:700;font-size:0.9rem;color:#f8f4ec;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${E(n)}</div>
              <div style="font-family:'Fraunces Variable',Georgia,serif;font-size:1.3rem;color:#ffe69c">${scores[n] || 0}</div>
            </div>`).join("")}
          </div>
        </section>
      </div>
    </div>`;

    const doRefill = () => {
      askedIds.clear();
      toast("Tüm sorular yeniden kullanıma açıldı.");
      renderLive();
    };
    $("#ckRefill").onclick = doRefill;
    const rfMain = $("#ckRefillMain");
    if (rfMain) rfMain.onclick = doRefill;

    $("#ckSound").onclick = () => { audio.toggleMute(); renderLive(); };
    $("#ckFull").onclick = async () => { await toggleStageFullscreen($("#ckStage"), toast); renderLive(); };
    const ag = $("#ckOpenAgain");
    if (ag) ag.onclick = () => {
      const q = pickQuestion();
      if (q) openQuestionModal(lastPicked, q);
      else renderLive();
    };

    const rot = $("#ckRot");
    if (rot) rot.style.transform = `rotate(${angle}deg)`;

    const spBtn = $("#ckSpin");
    if (spBtn) spBtn.onclick = () => {
      if (spinning || remainingCount() === 0) return;
      spinning = true;
      spBtn.disabled = true;
      const idx = Math.floor(Math.random() * items.length);
      const sweep = 360 / items.length;
      const targetMid = idx * sweep + sweep / 2;
      const spins = 5 * 360;
      const curMod = angle % 360;
      angle += spins + (360 - targetMid - curMod + 360) % 360;
      const el = $("#ckRot");
      if (el) el.style.transform = `rotate(${angle}deg)`;

      tickTimer = setInterval(() => audio.spinTick(), 130);
      setTimeout(() => { clearInterval(tickTimer); tickTimer = null; }, 2800);

      spinTimer = setTimeout(() => {
        if (detached) return;
        spinning = false;
        lastPicked = items[idx];
        audio.bonus();
        const q = pickQuestion();
        renderLive();
        if (q) openQuestionModal(lastPicked, q);
      }, 3450);
    };
  }

  renderLive();
}
