// MatAtölye · Kim Milyoner Olmak İster?: liste, kademeli konu seçimiyle kurulum/kaydetme ve 3 jokerli canlı tahta.
import { etiket } from "./konular.js";
import { onDetach } from "./perf.js";
import {
  createGameAudio,
  confirmGameDialog,
  toggleStageFullscreen,
  fmtNum
} from "./game-common.js";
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

const PRIZES = [100, 250, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000, 250000, 1000000];
const SAFE_IDXS = new Set([2, 6, 11]);

function filterLabel(C) {
  if (C.kod) return etiket(C.kod, true) || C.kod;
  if (C.tema) return `${C.sinif || C.tema.split(".")[0]}. sınıf · Tema ${C.tema.split(".")[1]}`;
  if (C.sinif) return `${C.sinif}. sınıf`;
  return "Tüm konular";
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ====================== LİSTE EKRANI ====================== */
export async function milyonerView(ctx) {
  const { view, $, E, fb, uid, msg, toast, run } = ctx;
  view.innerHTML = `<div class="jp-workspace">
    <div class="jp-page-head">
      <div>
        <a class="jp-back-link" href="#/oyunlar" style="margin-bottom:6px">← Oyunlar</a>
        <h1>Kim Milyoner Olmak İster?</h1>
        <p class="jp-page-sub">Kayıtlı yarışmalarını aç veya sınıf ve konuya göre yeni bir ödül merdiveni oluştur.</p>
      </div>
      <a class="btn primary" href="#/milyoner/yeni">＋ Yeni yarışma</a>
    </div>
    <div id="mlList" class="mu" style="margin-top:16px">Yükleniyor…</div>
  </div>`;

  let list;
  try {
    list = (await fb.listComps(uid)).filter(c => c.tip === "milyoner");
  } catch (e) {
    $("#mlList").innerHTML = `<p class="err">${E(msg(e))}</p>`;
    return;
  }

  function renderList() {
    if (!list.length) {
      $("#mlList").innerHTML = `<div class="jp-empty">
        <img class="jp-empty-art" src="assets/oyunlar.webp" alt="">
        <h2>Henüz Milyoner yarışması yok</h2>
        <p>Sınıf ve alt başlık seçip basamak sayısını ayarlayarak ilk yarışmanı kaydet.</p>
        <a class="btn primary" href="#/milyoner/yeni">İlk yarışmayı kur</a>
      </div>`;
      return;
    }
    $("#mlList").innerHTML = `<div class="jp-list-grid">${list.map(c => {
      const qTxt = Array.isArray(c.qids) && c.qids.length ? `${c.qids.length} seçili soru` : filterLabel(c);
      const meta = [qTxt, `${c.stepCount || 10} basamak`, c.soruSure > 0 ? `${c.soruSure} sn` : "Süre yok"].join(" · ");
      return `<article class="jp-game-card">
        <div class="gm-mini-mem" style="grid-template-columns:1fr;place-items:center;font-family:'Fraunces Variable',Georgia,serif;color:#ffe69c;font-size:1.1rem">
          <span class="open" style="padding:10px 16px;border-radius:12px">1.000.000</span>
        </div>
        <div class="jp-card-body">
          <h2 class="jp-card-title">${E(c.title || "Adsız Milyoner")}</h2>
          <div class="jp-meta">${E(meta)}</div>
          <div class="jp-card-actions">
            <a class="btn primary jp-btn-play" href="#/milyoner/${E(c.id)}/tahta">Tahtada aç</a>
            <a class="btn" href="#/milyoner/${E(c.id)}">Düzenle</a>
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
        text: `"${game.title || "Adsız Milyoner"}" kalıcı olarak silinecek.`,
        confirmLabel: "Sil",
        danger: true,
        root: view
      });
      if (!ok) return;
      run(btn, async () => {
        await fb.deleteComp(uid, game.id);
        list = list.filter(x => x.id !== game.id);
        toast("Yarışma silindi.");
        renderList();
      });
    });
  }

  renderList();
}

/* ====================== KURULUM / KAYDETME EKRANI ====================== */
export async function milyonerBuilder(ctx, id) {
  const { view, $, E, fb, uid, toast, run, msg } = ctx;
  view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="mu">Yükleniyor…</p></div></div>`;

  let bank, C;
  try {
    bank = await fb.listQuestions(uid);
    C = id === "yeni"
      ? { tip: "milyoner", title: "", sinif: "", tema: "", kod: "", qids: [], stepCount: 10, soruSure: 45 }
      : await fb.getComp(uid, id);
  } catch (e) {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">${E(msg(e))}</p></div></div>`;
    return;
  }
  if (!C || C.tip !== "milyoner") {
    view.innerHTML = `<div class="jp-workspace"><div class="card"><p class="err">Yarışma bulunamadı.</p><a class="btn" href="#/milyoner">Listeye dön</a></div></div>`;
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
  const hasAns = q => !!(q.answer || q.kaynak === "matatolye");
  let latestPool = [];

  function renderMatchInfo(matched) {
    for (const q of matched) byId[q.id] = q;
    const info = $("#mlMatchInfo");
    const listBox = $("#mlQPickList");
    if (info) {
      info.textContent = pickedIds.size
        ? `${pickedIds.size} soru elle seçildi (eşleşen cevaplı soru: ${matched.length}).`
        : `${matched.length} cevaplı soru uygun (en az 4 soru gerekir).`;
    }
    if (listBox) {
      if (!matched.length) {
        listBox.innerHTML = `<p class="mu sm">Bu filtrede cevaplı soru bulunamadı.</p>`;
        return;
      }
      listBox.innerHTML = matched.slice(0, 60).map(q => {
        const baslik = q.kaynak === "matatolye"
          ? (q.altBaslik || q.tema || "MatAtölye")
          : (q.kod ? etiket(q.kod, true) : "Konusuz");
        const ek = q.kaynak === "matatolye"
          ? ` · ${zorlukEtiketi(q.zorluk) || "Orta"} · MatAtölye`
          : ` · Cevap: ${q.answer}`;
        return `<label class="mt-qcheck">
        <input type="checkbox" data-qpick="${E(q.id)}" ${pickedIds.has(q.id) ? "checked" : ""}>
        <span><strong>${E(baslik)}</strong>${E(ek)}</span>
      </label>`;
      }).join("");
      listBox.querySelectorAll("[data-qpick]").forEach(chk => chk.onchange = () => {
        if (chk.checked) pickedIds.add(chk.dataset.qpick);
        else pickedIds.delete(chk.dataset.qpick);
        const iEl = $("#mlMatchInfo");
        if (iEl) iEl.textContent = pickedIds.size
          ? `${pickedIds.size} soru elle seçildi (eşleşen cevaplı soru: ${matched.length}).`
          : `${matched.length} cevaplı soru uygun (en az 4 soru gerekir).`;
      });
    }
  }

  function render() {
    view.innerHTML = `<div class="jp-workspace">
      <div class="jp-builder-bar">
        <div class="jp-builder-title-wrap">
          <a class="jp-back-link" href="#/milyoner">← Milyoner yarışmaları</a>
          <h1>${cid ? "Yarışmayı düzenle" : "Yeni Milyoner yarışması"}</h1>
        </div>
        <div class="jp-builder-actions">
          ${cid ? `<a class="btn" href="#/milyoner/${E(cid)}/tahta">Tahtada aç</a>` : ""}
          <button type="button" class="btn primary commit" id="mlSave">Kaydet</button>
        </div>
      </div>

      <section class="mt-panel-card" style="max-width:740px;margin-top:8px">
        <label class="jp-field">Oyun başlığı
          <input id="mlTitle" maxlength="80" placeholder="Örn. 10-B Sayılar Milyoner" value="${E(C.title)}">
        </label>
        <div style="margin-top:12px" id="mlCascade"></div>
        <p class="mu sm" id="mlMatchInfo" style="margin:8px 0 0"></p>
        <details style="margin-top:10px">
          <summary style="cursor:pointer;font-weight:700;font-size:0.9rem">İsteğe bağlı: soruları tek tek seç</summary>
          <div class="mt-qpick-box" id="mlQPickList" style="margin-top:8px"></div>
          <button type="button" class="btn sm" id="mlClearPick" style="margin-top:6px">Elle seçimi temizle</button>
        </details>
        <div class="mt-two-col" style="margin-top:12px">
          <label class="jp-field">Basamak sayısı
            <select id="mlSteps">
              <option value="8" ${+C.stepCount === 8 ? "selected" : ""}>8 soru</option>
              <option value="10" ${+C.stepCount === 10 ? "selected" : ""}>10 soru</option>
              <option value="12" ${+C.stepCount === 12 ? "selected" : ""}>12 soru</option>
            </select>
          </label>
          <label class="jp-field">Soru süresi
            <select id="mlSure">
              <option value="0" ${+C.soruSure === 0 ? "selected" : ""}>Süre yok</option>
              <option value="30" ${+C.soruSure === 30 ? "selected" : ""}>30 saniye</option>
              <option value="45" ${+C.soruSure === 45 ? "selected" : ""}>45 saniye</option>
              <option value="60" ${+C.soruSure === 60 ? "selected" : ""}>60 saniye</option>
            </select>
          </label>
        </div>
        <p class="mu sm" style="margin:12px 0 0">Baraj puanları: <strong>500</strong> ve <strong>10.000</strong>. Jokerler: <strong>50:50</strong>, <strong>Sınıf oylaması</strong> ve <strong>Soru değiştir</strong>.</p>
      </section>
    </div>`;

    mountKaynakliHavuz({
      container: $("#mlCascade"),
      bank,
      filterFn: hasAns,
      initial: filter,
      onChange: ({ kaynak, sinif, tema, kod, zorluklar, havuz }) => {
        filter = { kaynak, sinif, tema, kod, zorluklar };
        latestPool = havuz || [];
        renderMatchInfo(latestPool);
      }
    });

    $("#mlClearPick").onclick = () => {
      pickedIds.clear();
      renderMatchInfo(latestPool);
    };

    $("#mlSave").onclick = () => run($("#mlSave"), async () => {
      const title = $("#mlTitle").value.trim().slice(0, 80);
      const stepCount = +$("#mlSteps").value || 10;
      const soruSure = +$("#mlSure").value || 0;
      const pool = pickedIds.size
        ? [...pickedIds].map(x => byId[x]).filter(q => q && hasAns(q))
        : latestPool;
      if (!title) return toast("Yarışma başlığı yaz.", "err");
      if (pool.length < 4) return toast("En az 4 cevaplı soru gerekli.", "err");
      const depoRefs = pickedIds.size ? depoRefsTopla(pool) : {};
      C = {
        tip: "milyoner",
        title,
        kaynak: filter.kaynak || "kisisel",
        sinif: filter.sinif || "",
        tema: filter.tema || "",
        kod: filter.kod || "",
        zorluklar: filter.zorluklar || [],
        qids: [...pickedIds],
        stepCount,
        soruSure
      };
      if (Object.keys(depoRefs).length) C.depoRefs = depoRefs;
      cid = await fb.saveComp(uid, cid, C);
      if (location.hash !== "#/milyoner/" + cid) history.replaceState(null, "", "#/milyoner/" + cid);
      toast("Milyoner yarışması kaydedildi.");
      render();
    });
  }

  render();
}

/* ====================== CANLI TAHTA EKRANI ====================== */
export async function milyonerTahta(ctx, id) {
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

  view.innerHTML = `<div class="jp-stage"><p style="margin:auto;color:#a8bad6">Yarışma hazırlanıyor…</p></div>`;
  let C, bank;
  try {
    [C, bank] = await Promise.all([fb.getComp(uid, id), fb.listQuestions(uid)]);
  } catch (e) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p class="err">${E(msg(e))}</p><a class="jp-btn gold" href="#/milyoner">Listeye dön</a></div></div>`;
    return;
  }
  if (!C || C.tip !== "milyoner") {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Yarışma bulunamadı.</p><a class="jp-btn gold" href="#/milyoner">Listeye dön</a></div></div>`;
    return;
  }

  let allPool = [];
  if (Array.isArray(C.qids) && C.qids.length) {
    const depoMap = await depoReferanslariniCoz(C.depoRefs);
    const byId = Object.assign(Object.create(null), depoMap, Object.fromEntries(bank.map(q => [q.id, q])));
    allPool = C.qids.map(x => byId[x]).filter(q => q && (q.answer || q.kaynak === "matatolye"));
  } else {
    const kaynak = gecerliKaynak(C.kaynak || "kisisel", true);
    const zSet = new Set((C.zorluklar || []).map(gecerliZorluk).filter(Boolean));
    const kisisel = kaynak === "matatolye"
      ? []
      : bank.filter(q => q.answer && matchTopicFilter(q, C) && (!zSet.size || zSet.size >= ZORLUKLAR.length || zSet.has(gecerliZorluk(q.level))));
    const merkezi = kaynak === "kisisel"
      ? []
      : await depoSorulariniYukle({ sinif: C.sinif, tema: C.tema, kod: C.kod, zorluklar: C.zorluklar }).catch(() => []);
    const gorulen = new Set();
    for (const q of [...kisisel, ...merkezi]) {
      if (!gorulen.has(q.id)) { gorulen.add(q.id); allPool.push(q); }
    }
  }
  const soruSure = Math.max(0, Number(C.soruSure) || 0);
  const stepCount = Math.max(4, Math.min(12, Number(C.stepCount) || 10));
  const imgCache = new Map();

  let deck = [];
  let idx = 0;
  let eliminated = [];
  let pollData = null;
  let jokers = { fifty: true, poll: true, swap: false };
  let answerShown = false;
  let left = soruSure;
  let paused = false;
  let status = "play";
  let lastAward = 0;

  function initRun() {
    const sh = shuffle(allPool);
    const n = Math.min(stepCount, sh.length);
    deck = sh.slice(0, n);
    idx = 0;
    eliminated = [];
    pollData = null;
    answerShown = false;
    jokers = { fifty: true, poll: true, swap: sh.length > n };
    left = soruSure;
    paused = false;
    status = "play";
    lastAward = 0;
  }

  const safeScore = () => {
    let safe = 0;
    for (let i = 0; i < idx; i++) if (SAFE_IDXS.has(i)) safe = PRIZES[i];
    return safe;
  };

  function startTimer() {
    clearInterval(timerId);
    if (!soruSure || status !== "play") return;
    timerId = setInterval(() => {
      if (detached || paused || status !== "play") return;
      left = Math.max(0, left - 1);
      const el = $("#mlTimer");
      if (el) {
        el.textContent = left === 0 ? "⏱ Süre doldu" : `⏱ ${left} sn`;
        el.classList.toggle("is-low", left <= 8);
      }
      if (left <= 5 && left > 0) audio.tick();
      if (left === 0) { audio.timeout(); clearInterval(timerId); }
    }, 1000);
  }

  async function renderLive() {
    if (detached) return;
    const ladder = PRIZES.slice(0, deck.length);
    if (status !== "play") {
      clearInterval(timerId);
      const title = status === "win" ? "Büyük ödül!" : status === "walk" ? "Çekildi!" : "Elendi!";
      const lastQ = deck[idx];
      view.innerHTML = `<div class="jp-stage" id="mlStage">
        <header class="jp-hud">
          <div class="jp-hud-left">
            <a href="#/milyoner" class="jp-hud-back">← Oyunlar</a>
            <div class="jp-hud-titles"><h1 class="jp-hud-title">${E(C.title || "Kim Milyoner?")}</h1></div>
          </div>
        </header>
        <div style="margin:auto;text-align:center;max-width:560px;background:rgba(11,22,42,0.9);border:2px solid #f2b705;border-radius:22px;padding:34px">
          <p style="margin:0;color:#ffe69c;font-weight:800;letter-spacing:0.12em;text-transform:uppercase">${title}</p>
          <div style="font-family:'Fraunces Variable',Georgia,serif;font-size:3.2rem;color:#ffe69c;margin:10px 0">${fmtNum(lastAward)} puan</div>
          ${status === "fail" && lastQ?.answer ? `<p style="color:#dce6f5">Doğru cevap: <strong>${E(lastQ.answer)}</strong></p>` : ""}
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px">
            <button type="button" class="jp-btn gold" id="mlAgain">Tekrar oyna</button>
            ${status === "fail" && lastQ ? `<button type="button" class="jp-btn subtle" id="mlSaveMis">+ Hata defteri</button>` : ""}
          </div>
        </div>
      </div>`;
      $("#mlAgain").onclick = async () => { initRun(); await soruCozumleriHazirla(deck).catch(() => {}); renderLive(); };
      const sm = $("#mlSaveMis");
      if (sm) sm.onclick = () => {
        addMistake({
          qid: lastQ.id,
          kod: lastQ.kod || lastQ.altBaslikKod || "",
          answer: lastQ.answer || "",
          game: "Milyoner",
          kaynak: lastQ.kaynak || "kisisel",
          altBaslikKod: lastQ.altBaslikKod || lastQ.kod || "",
          gorselUrl: lastQ.gorselUrl || ""
        });
        sm.disabled = true; sm.textContent = "Eklendi ✓"; toast("Hata defterine eklendi.");
      };
      return;
    }

    const q = deck[idx];
    if (q.kaynak === "matatolye" && !q.answer) {
      await soruCozumleriHazirla([q]).catch(() => {});
    }
    const prize = ladder[idx];
    const cachedImg = imgCache.get(q.id);
    const ansUpper = String(q.answer || "").trim().toUpperCase();
    const isMC = /^[A-E]$/.test(ansUpper);
    const opts = isMC ? (ansUpper === "E" || q.kaynak === "matatolye" ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"]) : [];

    view.innerHTML = `<div class="jp-stage" id="mlStage">
      <header class="jp-hud">
        <div class="jp-hud-left">
          <a href="#/milyoner" class="jp-hud-back">← Oyunlar</a>
          <div class="jp-hud-titles">
            <h1 class="jp-hud-title">${E(C.title || "Kim Milyoner?")}</h1>
            <div class="jp-hud-meta">Soru ${idx + 1} / ${deck.length} · ${fmtNum(prize)} puan · Baraj: ${fmtNum(safeScore())}</div>
          </div>
        </div>
        <div class="jp-hud-controls">
          ${soruSure > 0 ? `<span class="gm-timer-pill ${left <= 8 && left > 0 ? "is-low" : ""}" id="mlTimer">⏱ ${left} sn</span>
          <button type="button" class="jp-ctrl" id="mlPause">${paused ? "Devam" : "Duraklat"}</button>` : ""}
          <button type="button" class="jp-ctrl ${audio.isMuted() ? "" : "is-active"}" id="mlSound">${audio.isMuted() ? "Sessiz" : "Ses açık"}</button>
          <button type="button" class="jp-ctrl" id="mlFull">${document.fullscreenElement ? "Pencereden çık" : "Tam ekran"}</button>
        </div>
      </header>

      <div class="ml-layout">
        <section>
          <div class="ml-jokers">
            <button type="button" class="ml-joker" id="jk50" ${jokers.fifty && isMC ? "" : "disabled"}>50:50 Yarı Yarıya</button>
            <button type="button" class="ml-joker" id="jkPoll" ${jokers.poll && isMC ? "" : "disabled"}>Sınıf Oylaması</button>
            <button type="button" class="ml-joker" id="jkSwap" ${jokers.swap ? "" : "disabled"}>Soru Değiştir</button>
            <button type="button" class="ml-joker" id="mlWalk" style="margin-left:auto">Çekil (${fmtNum(idx > 0 ? ladder[idx - 1] : 0)})</button>
          </div>
          <div class="jp-question-frame" id="mlFrame" style="min-height:280px">
            ${cachedImg ? `<img src="${E(cachedImg)}" alt="Soru görseli">` : `<span style="color:#49566c">Görsel yükleniyor…</span>`}
          </div>
          ${eliminated.length ? `<div class="jp-spin-result" style="margin-top:10px">Elenen şıklar: <strong>${eliminated.join(", ")}</strong></div>` : ""}
          ${pollData ? `<div class="ml-poll">${opts.map(o => `<div class="ml-poll-row"><strong>${o}</strong><div class="ml-poll-bar"><div style="width:${pollData[o] || 0}%"></div></div><span>%${pollData[o] || 0}</span></div>`).join("")}</div>` : ""}
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px">
            <button type="button" class="jp-ctrl" id="mlShowAns">${answerShown ? "Cevabı gizle" : "Cevabı göster"}</button>
            ${answerShown ? `<span class="jp-answer-reveal">Cevap: ${E(q.answer)}</span>` : ""}
            <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="jp-btn ok" id="mlOk">✓ Doğru</button>
              <button type="button" class="jp-btn err" id="mlErr">✕ Yanlış</button>
            </div>
          </div>
        </section>
        <aside class="ml-ladder" aria-label="Ödül merdiveni">
          ${ladder.map((p, i) => `<div class="ml-step ${SAFE_IDXS.has(i) ? "is-safe" : ""} ${i < idx ? "is-done" : ""} ${i === idx ? "is-cur" : ""}">
            <span>${i + 1}.</span><span>${fmtNum(p)}</span>
          </div>`).join("")}
        </aside>
      </div>
    </div>`;

    $("#mlSound").onclick = () => { audio.toggleMute(); renderLive(); };
    $("#mlFull").onclick = async () => { await toggleStageFullscreen($("#mlStage"), toast); renderLive(); };
    const pBtn = $("#mlPause");
    if (pBtn) pBtn.onclick = () => { paused = !paused; pBtn.textContent = paused ? "Devam" : "Duraklat"; };
    $("#mlShowAns").onclick = () => { answerShown = !answerShown; renderLive(); };

    $("#jk50").onclick = () => {
      if (!jokers.fifty || !isMC) return;
      jokers.fifty = false;
      const ans = String(q.answer).trim().toUpperCase();
      eliminated = shuffle(opts.filter(o => o !== ans)).slice(0, 2);
      audio.snap(); renderLive();
    };
    $("#jkPoll").onclick = () => {
      if (!jokers.poll || !isMC) return;
      jokers.poll = false;
      const ans = String(q.answer).trim().toUpperCase();
      const active = opts.filter(o => !eliminated.includes(o));
      const res = {};
      let rem = 100;
      const ansShare = 45 + Math.floor(Math.random() * 28);
      res[ans] = ansShare; rem -= ansShare;
      const others = active.filter(o => o !== ans);
      others.forEach((o, i) => {
        const share = i === others.length - 1 ? rem : Math.floor(Math.random() * Math.max(1, rem - 5));
        res[o] = Math.max(0, share); rem -= res[o];
      });
      pollData = res; audio.daily(); renderLive();
    };
    $("#jkSwap").onclick = async () => {
      if (!jokers.swap) return;
      jokers.swap = false;
      const usedIds = new Set(deck.map(x => x.id));
      const repl = shuffle(allPool.filter(x => !usedIds.has(x.id)))[0];
      if (!repl) return toast("Yedek soru kalmadı.", "err");
      if (repl.kaynak === "matatolye" && !repl.answer) {
        await soruCozumleriHazirla([repl]).catch(() => {});
      }
      deck[idx] = repl; eliminated = []; pollData = null; answerShown = false; left = soruSure;
      audio.cardFlip(); renderLive();
    };
    $("#mlWalk").onclick = () => {
      clearInterval(timerId); lastAward = idx > 0 ? ladder[idx - 1] : 0; status = "walk"; audio.bonus(); renderLive();
    };
    $("#mlOk").onclick = () => {
      if (idx + 1 >= deck.length) {
        clearInterval(timerId); lastAward = ladder[deck.length - 1]; status = "win"; audio.fanfare(); renderLive(); return;
      }
      audio.streak(Math.min(6, idx + 1)); idx += 1; eliminated = []; pollData = null; answerShown = false; left = soruSure; paused = false; renderLive();
    };
    $("#mlErr").onclick = () => {
      clearInterval(timerId); audio.err();
      addMistake({
        qid: q.id,
        kod: q.kod || q.altBaslikKod || "",
        answer: q.answer || "",
        game: "Milyoner",
        kaynak: q.kaynak || "kisisel",
        altBaslikKod: q.altBaslikKod || q.kod || "",
        gorselUrl: q.gorselUrl || ""
      });
      lastAward = safeScore(); status = "fail"; renderLive();
    };

    if (!cachedImg) {
      const src = await soruGorselGetir(fb, uid, q, C.depoRefs).catch(() => null);
      if (src) imgCache.set(q.id, src);
      const frame = $("#mlFrame");
      if (frame && !detached) frame.innerHTML = src ? `<img src="${E(src)}" alt="Soru görseli">` : `<span style="color:#7f1d1d">Görsel yüklenemedi.</span>`;
    }
    startTimer();
  }

  initRun();
  if (!deck.length) {
    view.innerHTML = `<div class="jp-stage"><div style="margin:auto;text-align:center"><p>Uygun cevaplı soru bulunamadı.</p><a class="jp-btn gold" href="#/milyoner/${E(id)}">Oyunu düzenle</a></div></div>`;
    return;
  }
  await soruCozumleriHazirla(deck).catch(() => {});
  renderLive();
}
