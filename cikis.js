// MatAtölye · Hızlı Tekrar / Çıkış Bileti: liste, kademeli konu seçimiyle kurulum/kaydetme ve canlı tahta.
import { etiket } from "./konular.js";
import { onDetach } from "./perf.js";
import { createGameAudio, confirmGameDialog, toggleStageFullscreen } from "./game-common.js";
import { addMistake, matchTopicFilter } from "./sinif.js";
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

function filterLabel(C) {
  if (C.kod) return etiket(C.kod, true) || C.kod;
  if (C.tema) return `${C.sinif || C.tema.split(".")[0]}. sınıf · Tema ${C.tema.split(".")[1]}`;
  if (C.sinif) return `${C.sinif}. sınıf`;
  return "Tüm konular";
}

/* ====================== LİSTE EKRANI ====================== */
export async function cikisView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Çıkış Bileti (Hızlı Tekrar)</h1>
        <p class="jp-page-sub">Kayıtlı ders sonu tekrar setlerini aç veya yeni bir çıkış bileti hazırla.</p>
      </div>
      <a class="btn primary" href="#/cikis/yeni">＋ Yeni çıkış bileti</a>
    </div>
    <div id="exList" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "cikis");
  } catch (e) {
    $("#exList").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#exList").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/test.webp" alt="">
        <h2>Henüz çıkış bileti yok</h2>
        <p>Sınıf ve alt başlık seçip 3–5 soruluk ilk hızlı tekrarını kaydet.</p>
        <a class="btn primary" href="#/cikis/yeni">İlk çıkış biletini kur</a>
      </div>`;
      return;
    }
    $("#exList").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const qTxt = Array.isArray(c.qids) && c.qids.length ? `${c.qids.length} seçili soru` : filterLabel(c);
      const meta = [qTxt, `${c.count || 4} soru`, c.perSec > 0 ? `${c.perSec} sn/soru` : "Süre yok"].join(" · ");
      return `<article class="jp-game-card">
        <div class="gm-mini-mem" style="grid-template-columns:1fr;place-items:center;font-family:'Fraunces Variable',Georgia,serif;color:#ffe69c;font-size:1.15rem">
          <span class="open" style="padding:10px 14px;border-radius:12px">ÇIKIŞ</span>
        </div>
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız çıkış bileti")}</h2>
          <div class="jp-meta">${E(meta)}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/cikis/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/cikis/${E(c.id)}">Düzenle</a>
            <button type="button" class="btn danger" data-del="${E(c.id)}">Sil</button>
          </div>
        </div>
      </article>`;
    }).join("")}</div>`;

    view.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => {
      const game = list.find(x => x.id === btn.dataset.del);
      if (!game) return;
      const ok = await confirmGameDialog({
        title: "Çıkış biletini sil",
        text: `"${game.title || "Adsız çıkış bileti"}" kalıcı olarak silinecek.`,
        confirmLabel: "Sil",
        danger: true,
        root: view
      });
      if (!ok) return;
      run(btn, async () => {
        await fb.deleteComp(uid, game.id);
        list = list.filter(x => x.id !== game.id);
        toast("Çıkış bileti silindi.");
        renderList();
      });
    });
  }

  renderList();
}

/* ====================== KURULUM / KAYDETME EKRANI ====================== */
export async function cikisBuilder(ctx, id) {
  const { view, $, E, fb, uid, toast, run, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;

  let bank, C;
  try {
    bank = await fb.listQuestions(uid);
    C = id === "yeni"
      ? { tip: "cikis", title: "", sinif: "", tema: "", kod: "", qids: [], count: 4, perSec: 60 }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "cikis") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Çıkış bileti bulunamadı.</p><a class="btn" href="#/cikis">Listeye dön</a></div></div>`;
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
    const info = $("#exMatchInfo");
    const listBox = $("#exQPickList");
    if (info) {
      info.textContent = pickedIds.size
        ? `${pickedIds.size} soru elle seçildi (eşleşen: ${matched.length}).`
        : `Bu filtreyle ${matched.length} soru uygun.`;
    }
    if (listBox) {
      if (!matched.length) { listBox.innerHTML = `<p class="mu sm">Bu filtrede soru bulunamadı.</p>`; return; }
      listBox.innerHTML = matched.slice(0, 60).map(q => {
        const baslik = q.kaynak === "matatolye"
          ? (q.altBaslik || q.tema || "MatAtölye")
          : (q.kod ? etiket(q.kod, true) : "Konusuz");
        const ek = q.kaynak === "matatolye"
          ? ` · ${zorlukEtiketi(q.zorluk) || "Orta"} · MatAtölye`
          : (q.answer ? ` · Cevap: ${q.answer}` : "");
        return `<label class="mt-qcheck">
        <input type="checkbox" data-qpick="${E(q.id)}" ${pickedIds.has(q.id) ? "checked" : ""}>
        <span><strong>${E(baslik)}</strong>${E(ek)}</span>
      </label>`;
      }).join("");
      listBox.querySelectorAll("[data-qpick]").forEach(chk => chk.onchange = () => {
        if (chk.checked) pickedIds.add(chk.dataset.qpick);
        else pickedIds.delete(chk.dataset.qpick);
        const iEl = $("#exMatchInfo");
        if (iEl) iEl.textContent = pickedIds.size
          ? `${pickedIds.size} soru elle seçildi (eşleşen: ${matched.length}).`
          : `Bu filtreyle ${matched.length} soru uygun.`;
      });
    }
  }

  function render() {
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/cikis">← Çıkış biletleri</a>
          <h1>${cid ? "Çıkış biletini düzenle" : "Yeni çıkış bileti"}</h1>
        </div>
        <div class="jp-builder-actions">
          ${cid ? `<a class="btn" href="#/cikis/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="exSave">Kaydet</button>
        </div>
      </div>

      <section class="mt-panel-card" style="max-width:720px;margin-top:8px">
        <label class="jp-field">Başlık
          <input id="exTitle" maxlength="80" placeholder="Örn. 8-A Pisagor Çıkış Bileti" value="${E(C.title)}">
        </label>
        <div style="margin-top:12px" id="exCascade"></div>
        <p class="mu sm" id="exMatchInfo" style="margin:8px 0 0"></p>
        <details style="margin-top:10px">
          <summary style="cursor:pointer;font-weight:700;font-size:0.9rem">İsteğe bağlı: soruları tek tek seç</summary>
          <div class="mt-qpick-box" id="exQPickList" style="margin-top:8px"></div>
          <button type="button" class="btn sm" id="exClearPick" style="margin-top:6px">Elle seçimi temizle</button>
        </details>
        <div class="mt-two-col" style="margin-top:12px">
          <label class="jp-field">Soru sayısı (otomatik seçimde)
            <select id="exCnt">
              <option value="3" ${+C.count === 3 ? "selected" : ""}>3 soru</option>
              <option value="4" ${+C.count === 4 ? "selected" : ""}>4 soru</option>
              <option value="5" ${+C.count === 5 ? "selected" : ""}>5 soru</option>
            </select>
          </label>
          <label class="jp-field">Soru başına süre
            <select id="exSec">
              <option value="30" ${+C.perSec === 30 ? "selected" : ""}>30 saniye</option>
              <option value="60" ${+C.perSec === 60 ? "selected" : ""}>60 saniye</option>
              <option value="90" ${+C.perSec === 90 ? "selected" : ""}>90 saniye</option>
              <option value="0" ${+C.perSec === 0 ? "selected" : ""}>Süre yok</option>
            </select>
          </label>
        </div>
      </section>
    </div>`;

    mountKaynakliHavuz({
      container: $("#exCascade"),
      bank,
      initial: filter,
      onChange: ({ kaynak, sinif, tema, kod, zorluklar, havuz }) => {
        filter = { kaynak, sinif, tema, kod, zorluklar };
        latestPool = havuz || [];
        renderMatchInfo(latestPool);
      }
    });

    $("#exClearPick").onclick = () => {
      pickedIds.clear();
      renderMatchInfo(latestPool);
    };

    $("#exSave").onclick = () => run($("#exSave"), async () => {
      const title = $("#exTitle").value.trim().slice(0, 80);
      const count = +$("#exCnt").value || 4;
      const perSec = +$("#exSec").value || 0;
      const pool = pickedIds.size
        ? [...pickedIds].map(x => byId[x]).filter(Boolean)
        : latestPool;
      if (!title) return toast("Başlık yaz.", "err");
      if (!pool.length) return toast("Seçili filtrede soru bulunamadı.", "err");
      const depoRefs = pickedIds.size ? depoRefsTopla(pool) : {};
      C = {
        tip: "cikis",
        title,
        kaynak: filter.kaynak || "kisisel",
        sinif: filter.sinif || "",
        tema: filter.tema || "",
        kod: filter.kod || "",
        zorluklar: filter.zorluklar || [],
        qids: [...pickedIds],
        count,
        perSec
      };
      if (Object.keys(depoRefs).length) C.depoRefs = depoRefs;
      cid = await fb.saveComp(uid, cid, C);
      if (location.hash !== "#/cikis/" + cid) history.replaceState(null, "", "#/cikis/" + cid);
      toast("Çıkış bileti kaydedildi.");
      render();
    });
  }

  render();
}

/* ====================== CANLI TAHTA EKRANI ====================== */
export async function cikisTahta(ctx, id) {
  const { view, $, E, fb, uid, toast, msg } = ctx;
  const audio = createGameAudio();
  document.body.classList.add("jp-live");

  let timerId = null;
  let detached = false;
  onDetach(view, () => {
    detached = true;
    clearInterval(timerId);
    if (!document.querySelector(".jp-stage")) document.body.classList.remove("jp-live");
  });

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Çıkış bileti hazırlanıyor…</p></div>`;
  let C, bank;
  try {
    [C, bank] = await Promise.all([fb.getComp(uid, id), fb.listQuestions(uid)]);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/cikis">Listeye dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "cikis") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Çıkış bileti bulunamadı.</p><a class="jp-btn gold" href="#/cikis">Listeye dön</a></div></div>`;
    return;
  }

  let allPool = [];
  if (Array.isArray(C.qids) && C.qids.length) {
    const depoMap = await depoReferanslariniCoz(C.depoRefs);
    const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
    allPool = C.qids.map(x => byId[x]).filter(Boolean);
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
      if (!gorulen.has(q.id)) { gorulen.add(q.id); allPool.push(q); }
    }
  }
  const perSec = Math.max(0, Number(C.perSec) || 0);
  const deck = Array.isArray(C.qids) && C.qids.length
    ? allPool
    : [...allPool].sort(() => Math.random() - 0.5).slice(0, Math.min(Number(C.count) || 4, allPool.length));

  if (!deck.length) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Uygun soru bulunamadı.</p><a class="jp-btn gold" href="#/cikis/${E(id)}">Düzenle</a></div></div>`;
    return;
  }
  await soruCozumleriHazirla(deck).catch(() => {});

  let tallies = deck.map(() => ({ ok: 0, err: 0 }));
  let idx = 0;
  let left = perSec;
  let shownAns = false;
  const imgCache = new Map();

  function startTimer() {
    clearInterval(timerId);
    if (!perSec || idx >= deck.length) return;
    timerId = setInterval(() => {
      if (detached || idx >= deck.length) return;
      left = Math.max(0, left - 1);
      const el = $("#exTimer");
      if (el) {
        el.textContent = left === 0 ? "⏱ Süre doldu" : `⏱ ${left} sn`;
        el.classList.toggle("is-low", left <= 5);
      }
      if (left <= 5 && left > 0) audio.tick();
      if (left === 0) { audio.timeout(); clearInterval(timerId); }
    }, 1000);
  }

  async function renderLive() {
    if (detached) return;
    if (idx >= deck.length) {
      clearInterval(timerId);
      audio.fanfare();
      view.innerHTML = `<div class="jp-stage" id="exStage">
        <header class="jp-hud">
          <div class="jp-hud-left">
            <a href="#/cikis" class="jp-hud-back">← Oyunlar</a>
            <div class="jp-hud-titles"><h1 class="jp-hud-title">${E(C.title || "Çıkış Bileti")} · Özet</h1></div>
          </div>
        </header>
        <div class="ex-card">
          <h2 style="margin:0 0 12px;font-family:'Fraunces Variable',Georgia,serif">Sınıf Performansı</h2>
          ${deck.map((q, i) => {
            const t = tallies[i];
            const tot = t.ok + t.err;
            const pct = tot ? Math.round((t.ok / tot) * 100) : 0;
            return `<div class="mt-heat-row">
              <div>
                <strong>${i + 1}. ${E(q.kod ? etiket(q.kod, true) : "Soru")}</strong>
                <div class="mu sm">Doğru: ${t.ok} · Yanlış: ${t.err} ${tot ? `(%${pct})` : ""}</div>
              </div>
              <button type="button" class="btn sm ${t.err > t.ok ? "danger" : ""}" data-mis="${i}">Hata defterine ekle</button>
            </div>`;
          }).join("")}
          <div class="row" style="margin-top:16px;justify-content:flex-end">
            <a class="btn" href="#/hata-defteri">Hata defterini aç</a>
            <button type="button" class="btn primary" id="exAgain">Tekrar oynat</button>
          </div>
        </div>
      </div>`;
      $("#exAgain").onclick = () => {
        tallies = deck.map(() => ({ ok: 0, err: 0 }));
        idx = 0; left = perSec; shownAns = false;
        renderLive();
      };
      view.querySelectorAll("[data-mis]").forEach(b => b.onclick = () => {
        const q = deck[+b.dataset.mis];
        addMistake({
          qid: q.id,
          kod: q.kod || q.altBaslikKod || "",
          answer: q.answer || "",
          game: "Çıkış Bileti",
          kaynak: q.kaynak || "kisisel",
          altBaslikKod: q.altBaslikKod || q.kod || "",
          gorselUrl: q.gorselUrl || ""
        });
        b.disabled = true; b.textContent = "Eklendi ✓"; toast("Hata defterine eklendi.");
      });
      return;
    }

    const q = deck[idx];
    const t = tallies[idx];
    const cached = imgCache.get(q.id);
    view.innerHTML = `<div class="jp-stage" id="exStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/cikis" class="jp-hud-back">← Oyunlar</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Çıkış Bileti")} · Soru ${idx + 1} / ${deck.length}</h1>
            <div class="jp-hud-meta">${E(q.kod ? etiket(q.kod, true) : filterLabel(C))}</div>
          </div>
        </div>
        <div class="jp-hud-controls">
          ${perSec > 0 ? `<span class="gm-timer-pill ${left <= 5 && left > 0 ? "is-low" : ""}" id="exTimer">⏱ ${left} sn</span>` : ""}
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="exSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="exFull">${document.fullscreenElement ? "Pencereden çık" : "Tam ekran"}</button>
        </div>
      </header>
      <div class="ex-card">
        <div class="ex-img-box" id="exFrame">
          ${cached ? `<img src="${E(cached)}" alt="Soru görseli">` : `<span class="mu">Görsel yükleniyor…</span>`}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-top:14px">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            ${q.answer ? `<button type="button" class="btn" id="exAnsBtn">${shownAns ? "Cevabı gizle" : "Cevabı göster"}</button>
            ${shownAns ? `<strong style="color:#065f46;font-size:1.1rem">Cevap: ${E(q.answer)}</strong>` : ""}` : ""}
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn" id="exOkBtn">✓ Doğru (${t.ok})</button>
            <button type="button" class="btn danger" id="exErrBtn">✕ Yanlış (${t.err})</button>
            <button type="button" class="btn primary" id="exNext">${idx + 1 === deck.length ? "Özeti gör →" : "Sonraki soru →"}</button>
          </div>
        </div>
      </div>
    </div>`;

    $("#exSound").onclick = () => { audio.toggleMute(); renderLive(); };
    $("#exFull").onclick = async () => { await toggleStageFullscreen($("#exStage"), toast); renderLive(); };
    const ab = $("#exAnsBtn");
    if (ab) ab.onclick = () => { shownAns = !shownAns; renderLive(); };
    $("#exOkBtn").onclick = () => { t.ok += 1; audio.ok(); $("#exOkBtn").textContent = `✓ Doğru (${t.ok})`; };
    $("#exErrBtn").onclick = () => { t.err += 1; audio.err(); $("#exErrBtn").textContent = `✕ Yanlış (${t.err})`; };
    $("#exNext").onclick = () => {
      if (t.err > t.ok) {
        addMistake({
          qid: q.id,
          kod: q.kod || q.altBaslikKod || "",
          answer: q.answer || "",
          game: "Çıkış Bileti",
          kaynak: q.kaynak || "kisisel",
          altBaslikKod: q.altBaslikKod || q.kod || "",
          gorselUrl: q.gorselUrl || ""
        });
      }
      audio.cardFlip();
      idx += 1; left = perSec; shownAns = false;
      renderLive();
    };

    if (!cached) {
      const src = await soruGorselGetir(fb, uid, q, C.depoRefs).catch(() => null);
      if (src) imgCache.set(q.id, src);
      const frame = $("#exFrame");
      if (frame && !detached) frame.innerHTML = src ? `<img src="${E(src)}" alt="Soru görseli">` : `<span class="err">Görsel yüklenemedi.</span>`;
    }
    startTimer();
  }

  renderLive();
}
