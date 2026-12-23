import { mapLimit } from "./perf.js";
// MatAtölye · Dijital test / ödev modu: öğretmen yayınlar, öğrenci okul dışında tablet ya da telefonda çözer
import { QR } from "./qr.js";
import { depoReferanslariniCoz, soruCozumleriHazirla, soruGorselGetir } from "./soru-kaynak.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = ms => new Date(ms).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" });
const loc = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); // datetime-local değeri
const SECENEK = { dy: ["D", "Y"], bosluk: [], acik: [], coktan: ["A", "B", "C", "D", "E"] };
const norm = s => String(s ?? "").trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, "");
// true: doğru, false: yanlış, null: cevap anahtarında cevap yok (puanlanmaz)
const dogruMu = (tur, verilen, cevap) => !cevap || tur === "acik" ? null : tur === "bosluk" ? norm(verilen) === norm(cevap) : String(verilen ?? "") === String(cevap);
const GORUNUM = { yok: "Sonuç gösterilmesin", puan: "Öğretmen sonuçları açınca puanı göster", dogru: "Ödev kapandıktan sonra puanı ve doğru cevapları göster" };
const linkOf = id => `${location.href.split("#")[0]}#/odev/${id}`;
const karisik = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Sadece okuma arayüzünün beklemesini sınırla. Firebase yazma isteği iptal edilmiş sayılmaz.
export function waitFor(promise, ms = 12000) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Bağlantı zaman aşımına uğradı. Yeniden dene.")), ms);
  })]).finally(() => clearTimeout(timer));
}
export const deadline = (bit, start, minutes) => Math.min(bit, minutes > 0 ? start + minutes * 60000 : bit);
const saveBlob = (blob, name) => { const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };

/* ---------- Öğretmen: yayınla ---------- */
export async function odevPublishModal(ctx, test) {
  const { fb, uid, toast, run } = ctx;
  const [bank, depoMap] = await Promise.all([
    fb.listQuestions(uid),
    depoReferanslariniCoz(test?.depoRefs)
  ]);
  const byId = Object.assign(Object.create(null), Object.fromEntries(bank.map(q => [q.id, q])), depoMap);
  const ids = (test.qs || []).filter(id => byId[id]);
  await soruCozumleriHazirla(ids.map(id => byId[id]));
  const cevapsiz = ids.filter(id => !byId[id].answer).length;
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class=mbox><div class=row><h3>Ödev olarak yayınla</h3><button class="btn sm ghost" id=ox>Kapat</button></div>
    <p class="mu sm">${ids.length} soru. Öğrenci bağlantıyı ya da QR kodunu açıp hesap açmadan çözer.</p>
    ${cevapsiz ? `<p class=err>${cevapsiz} sorunun cevabı işaretlenmemiş; onlar puanlanmaz.</p>` : ""}
    <label>Ödev adı<input id=ot value="${esc(test.title || test.exam || "Ödev")}" maxlength=100></label>
    <div class=row><label>Başlangıç<input id=ob type=datetime-local value="${loc(new Date())}"></label><label>Bitiş<input id=oe type=datetime-local value="${loc(new Date(Date.now() + 7 * 864e5))}"></label></div>
    <label>Süre sınırı (dakika, 0 = sınırsız)<input id=os type=number min=0 max=600 value="0"></label>
    <div class=fl>Öğrenci sonucu</div><div class=seg id=og>${Object.entries(GORUNUM).map(([k, t]) => `<button data-g=${k} class="${k === "puan" ? "on" : ""}">${t}</button>`).join("")}</div>
    <label class=row style="margin-top:10px"><input id=ok type=checkbox> Soru sırası her öğrencide karışık olsun</label>
    <div class=row style="margin-top:14px"><button class="btn primary commit" id=oy ${ids.length ? "" : "disabled"}>Yayınla</button></div></div>`;
  document.body.append(m);
  let gor = "puan";
  const close = () => m.remove();
  m.querySelector("#ox").onclick = close;
  m.querySelector("#og").onclick = e => { const g = e.target.dataset?.g; if (!g) return; gor = g; m.querySelectorAll("#og button").forEach(b => b.classList.toggle("on", b.dataset.g === g)); };
  const showLink = id => {
    const url = linkOf(id);
    m.querySelector(".mbox").innerHTML = `<div class=row><h3>Ödev yayında</h3><button class="btn sm ghost" id=ox2>Kapat</button></div>
      <div class=qrbig style="max-width:280px">${QR.svg(url, 280)}</div>
      <p class="mu sm"><a href="${esc(url)}" target=_blank>${esc(url)}</a></p>
      <button class="btn" id=cp>Bağlantıyı kopyala</button>
      <p class="mu sm">Sonuçları ve teslimleri “Ödevler” sayfasından takip edebilirsin.</p>`;
    m.querySelector("#ox2").onclick = close;
    m.querySelector("#cp").onclick = () => { navigator.clipboard?.writeText(url); toast("Bağlantı kopyalandı."); };
  };
  m.querySelector("#oy").onclick = e => run(e.target, async () => {
    const ad = m.querySelector("#ot").value.trim(), b = new Date(m.querySelector("#ob").value), en = new Date(m.querySelector("#oe").value);
    if (!ad) throw new Error("Ödev adı yaz.");
    if (!(en > b)) throw new Error("Bitiş tarihi başlangıçtan sonra olmalı.");
    if (ids.length > 200) throw new Error("Bir ödev en fazla 200 soru içerebilir.");
    const items = await mapLimit(ids, 6, async id => {
      const q = byId[id];
      const img = await soruGorselGetir(fb, uid, q, test.depoRefs);
      if (!img) throw new Error("Bir sorunun görseli bulunamadı.");
      return { img, tur: q.tur || "coktan", cevap: q.answer || "" };
    });
    const id = await fb.odevYayinla(uid, { title: ad.slice(0, 100), testTitle: test.title || "", baslangic: b, bitis: en,
      sure: Math.max(0, Math.min(600, +m.querySelector("#os").value || 0)), gorunum: gor, karistir: m.querySelector("#ok").checked }, items);
    showLink(id);
  });
}

/* ---------- Öğretmen: ödev listesi ---------- */
export async function odevListeView(ctx) {
  const { view, $, E, msg, fb, uid, toast, run } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>📝 Ödevler</h1><a class="btn" href="#/test">Testlerimden ödev yayınla</a></div><div id=ol class=mu>Yükleniyor…</div></div>`;
  try {
    const list = (await fb.odevListe(uid)).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    $("#ol").innerHTML = list.length ? `<div class=tw><table><tr><th>Ödev</th><th>Başlangıç</th><th>Bitiş</th><th>Öğrenci sonucu</th><th></th></tr>${list.map(o => `<tr><td><b>${E(o.title)}</b><br><span class="mu sm">${o.n} soru${o.sure ? ` · ${o.sure} dk` : ""}${o.karistir ? " · karışık" : ""}</span></td>
      <td class=sm>${fmt(o.baslangic.toMillis())}</td><td class=sm>${fmt(o.bitis.toMillis())}</td><td class=sm>${E(GORUNUM[o.gorunum] || "")}</td>
      <td class=acts>${o.deleting ? '<span class=mu>Silme tamamlanmadı</span>' : `<a class="btn sm primary" href="#/odevler/${E(o.id)}">Sonuçlar</a><button class="btn sm" data-link="${E(o.id)}">Bağlantı</button>`}<button class="btn sm danger" data-delete="${E(o.id)}">${o.deleting ? "Silmeyi tamamla" : "Sil"}</button></td></tr>`).join("")}</table></div>` : `<div class="drop mu">Henüz ödev yayınlamadın. Testlerimden bir testi “📝 Ödev” olarak yayınlayabilirsin.</div>`;
    $("#ol").querySelectorAll("[data-link]").forEach(b => b.onclick = () => { navigator.clipboard?.writeText(linkOf(b.dataset.link)); toast("Bağlantı kopyalandı."); });
    $("#ol").querySelectorAll("[data-delete]").forEach(b => b.onclick = () => {
      const o = list.find(x => x.id === b.dataset.delete);
      if (!confirm(`"${o.title}" ödevi, öğrenci teslimleri ve puanları kalıcı olarak silinecek. Özgün test ve soru bankan korunacak. Emin misin?`)) return;
      run(b, async () => {
        try { await fb.odevSil(o.id, uid); toast("Ödev silindi."); }
        catch (e) { toast("Silme tamamlanamadı; yeniden deneyebilirsin. " + msg(e), "err"); }
        if (view.isConnected) await odevListeView(ctx);
      });
    });
  } catch (e) { $("#ol").innerHTML = `<p class=err>${E(msg(e))}</p>`; }
}

/* ---------- Öğretmen: sonuçlar ---------- */
export async function odevSonucView(ctx, id) {
  const { view, $, E, msg, fb, uid } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>Ödev sonuçları</h1><a class="btn" href="#/odevler">← Ödevler</a></div><div id=os class=mu>Yükleniyor…</div></div>`;
  try {
    const o = await fb.odevGet(id);
    if (!o || o.deleting || o.owner !== uid) { $("#os").innerHTML = `<p class=err>Bu ödev bulunamadı ya da sana ait değil.</p>`; return; }
    const [key, tl] = await Promise.all([fb.odevAnahtar(id, o.n), fb.odevTeslimler(id)]);
    const rows = tl.map(t => {
      const ok = key.map((k, i) => dogruMu(k.tur, t.cevaplar?.[i], k.cevap));
      return { uid: t.uid, ad: t.ad, at: t.at?.toMillis?.() || 0, ok, d: ok.filter(x => x === true).length, cevaplar: t.cevaplar || {} };
    }).sort((a, b) => b.d - a.d || a.ad.localeCompare(b.ad, "tr"));
    const sym = x => x === true ? "✓" : x === false ? "✗" : "–";
    $("#os").innerHTML = `<h2>${E(o.title)}</h2><p class="mu sm">${o.n} soru · ${rows.length} teslim · ${E(GORUNUM[o.gorunum])}</p>
      ${rows.length ? `<div class=tw><table><tr><th>Öğrenci</th><th>Doğru</th><th>Yüzde</th><th>Teslim</th>${key.map((_, i) => `<th>${i + 1}</th>`).join("")}</tr>
      ${rows.map(r => `<tr><td><b>${E(r.ad)}</b></td><td>${r.d} / ${o.n}</td><td>${Math.round(r.d * 100 / o.n)}%</td><td class=sm>${r.at ? fmt(r.at) : ""}</td>${r.ok.map(x => `<td class="${x === true ? "okc" : x === false ? "noc" : ""}">${sym(x)}</td>`).join("")}</tr>`).join("")}</table></div>
      <div class=row style="margin-top:12px"><button class="btn" id=ocsv>⬇️ Excel (CSV)</button></div>` : `<div class="drop mu">Henüz teslim yok. Bağlantıyı öğrencilerle paylaştığında teslimler burada görünür.</div>`}
      <p class="mu sm" style="margin-top:10px">Cevap anahtarı: ${key.map((k, i) => `${i + 1}) ${E(k.cevap || "?")}`).join(" · ")}</p>`;
    if (o.gorunum === "puan" && rows.length) {
      const status = document.createElement("p");
      $("#os").append(status);
      status.textContent = "Puanlar yayımlanıyor…";
      mapLimit(rows, 6, r => fb.puanKaydet(id, r.uid, r.d)).then(() => {
        status.textContent = "Puanlar yayımlandı. Öğrenciler ödev bağlantısını yeniden açabilir.";
      }).catch(() => { status.textContent = "Bazı puanlar yayımlanamadı. Sayfayı yenileyin."; });
    }
    const csvBtn = $("#ocsv");
    if (csvBtn) csvBtn.onclick = () => {
      const line = r => r.map(v => `"${String(v ?? "").replace(/^(?=\s*[=+@-])/, "'").replace(/"/g, '""')}"`).join(";");
      const txt = "﻿" + [line(["Öğrenci", "Doğru", "Toplam", "Yüzde", ...key.map((_, i) => `Soru ${i + 1}`)]),
        ...rows.map(r => line([r.ad, r.d, o.n, Math.round(r.d * 100 / o.n) + "%", ...r.ok.map(x => x === true ? "D" : x === false ? "Y" : "-")]))].join("\r\n");
      saveBlob(new Blob([txt], { type: "text/csv;charset=utf-8" }), `${o.title} - ödev sonuçları.csv`);
    };
  } catch (e) { $("#os").innerHTML = `<p class=err>${E(msg(e))}</p>`; }
}

/* ---------- Öğrenci: çözme ekranı ---------- */
export async function odevOgrenciView(ctx, id) {
  const { view, $, E, msg, fb } = ctx;
  const uid = fb.user()?.uid, LS = `mt_odev_${uid}_${id}`;
  let draft = null, savedLocally = false, sending = false, now = () => Date.now(), clockTimer = null;
  const oku = () => {
    if (draft) return draft;
    try {
      const data = JSON.parse(localStorage.getItem(LS));
      if (data && data.expires >= Date.now() + (Number.isFinite(data.offset) ? data.offset : 0)) { savedLocally = true; return draft = data; }
      localStorage.removeItem(LS);
    } catch {}
    return null;
  };
  const yaz = s => { draft = s; try { localStorage.setItem(LS, JSON.stringify(s)); savedLocally = true; } catch { savedLocally = false; } };
  const kutu = html => { if (panel.isConnected) panel.innerHTML = html; };
  function retryScreen(message, retry) {
    kutu(`<p class=err>${E(message)}</p><button class="btn primary" id=oretry>Yeniden dene</button>`);
    const btn = panel.isConnected && panel.querySelector("#oretry");
    if (btn) btn.onclick = retry;
  }
  view.innerHTML = `<div class="card wide" id=oc><p class=mu>Ödev yükleniyor…</p></div>`;
  const panel = $("#oc");
  let o;
  try { o = await waitFor(fb.odevGet(id)); } catch (e) { if (e?.code === "permission-denied") return kutu(`<h2>Ödev açık değil</h2><p class=mu>Bu ödev kaldırılmış veya henüz yayımlanmamış olabilir. Öğretmenine danış.</p>`); return retryScreen(msg(e), () => location.reload()); }
  if (!panel.isConnected) return;
  if (!o || o.deleting) return kutu(`<h2>Ödev bulunamadı</h2><p class=mu>Bağlantıyı öğretmeninden kontrol et.</p>`);
  const bas = o.baslangic.toMillis(), bit = o.bitis.toMillis();

  // Daha önce teslim edilmişse yalnızca sonuç gösterilir
  let t;
  try { t = await waitFor(fb.odevTeslim(id, uid)); }
  catch (e) { return retryScreen("Teslim durumun kontrol edilemedi. " + msg(e), () => location.reload()); }
  if (!panel.isConnected) return;
  if (t) { try { localStorage.removeItem(LS); } catch {} return sonucGoster(t); }


  if (!oku()) {
    const sira = o.karistir ? karisik(o.n) : [...Array(o.n).keys()];
    kutu(`<h2>${E(o.title)}</h2><p class=mu>${o.n} soru${o.sure ? ` · süre ${o.sure} dakika` : ""} · ${fmt(bit)} tarihine kadar. <b>Ödev yalnızca bir kez teslim edilir.</b></p>
      <p class=mu>Başlangıç: ${fmt(bas)}. Ödevin açık olup olmadığı sunucuda kontrol edilir.</p>
      <label>Öğretmeninin tanıyacağı takma ad<input id=oad maxlength=60 placeholder="Gerçek adını yazma"></label>
      <div class=row style="margin-top:12px"><button class="btn primary" id=ogo>Başla</button></div>`);
    $("#ogo").onclick = () => { const ad = $("#oad").value.trim(); if (!ad) return alert("Takma adını yaz."); yaz({ ad, expires: bit + 10000, sira, c: {} }); odevGoster(); };
    return;
  }
  odevGoster();

  async function odevGoster() {
    const s = oku();
    kutu(`<p class=mu>Sorular yükleniyor…</p>`);
    let sorular;
    try {
      const start = await waitFor(fb.odevBaslat(id, uid));
      s.t0 = start.at;
      if (start.offset !== null) s.offset = start.offset;
      // Açık sayfada cihaz saati değişse bile sayaç tek yönde ilerler.
      const base = Date.now() + (Number.isFinite(s.offset) ? s.offset : 0), tick = performance.now();
      now = () => base + performance.now() - tick;
      yaz(s);
      if (now() >= deadline(bit, s.t0, o.sure)) return teslim(true);
      sorular = await waitFor(fb.odevSorular(id, o.n));
    } catch (e) {
      if (s.t0 && now() >= deadline(bit, s.t0, o.sure)) return teslim(true);
      return retryScreen(e?.code === "permission-denied" ? "Ödev şu anda açık değil veya süren dolmuş olabilir. Öğretmeninle kontrol et." : msg(e), odevGoster);
    }
    if (!panel.isConnected) return;
    const son = deadline(bit, s.t0, o.sure);
    if (now() >= son) return teslim(true);
    kutu(`<div class=row><h2>${E(o.title)}</h2><b id=okal class=mu></b></div><p class="mu sm">${E(s.ad)}</p>
      <div class=odevlist>${s.sira.map((i, n) => `<div class=oq><div class=ono>${n + 1}.</div>${sorular[i]?.img ? `<img src="${E(sorular[i].img)}" alt="">` : ""}
        ${(sorular[i]?.tur === "bosluk" || sorular[i]?.tur === "acik") ? `<input class=ansin data-i="${i}" maxlength=60 placeholder="Cevabın" value="${E(s.c[i] || "")}">`
          : `<div class="seg ans" data-i="${i}">${(SECENEK[sorular[i]?.tur] || SECENEK.coktan).map(c => `<button data-a="${c}" class="${s.c[i] === c ? "on" : ""}">${c}</button>`).join("")}</div>`}</div>`).join("")}</div>
      <div class=row style="margin-top:14px"><button class="btn primary" id=oteslim>Teslim et</button></div>`);
    const cur = () => oku();
    $("#oc").querySelectorAll(".seg.ans").forEach(seg => seg.onclick = e => {
      const a = e.target.dataset?.a; if (!a) return; const st = cur(), i = seg.dataset.i;
      st.c[i] = st.c[i] === a ? "" : a; yaz(st);
      seg.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.a === st.c[i]));
    });
    $("#oc").querySelectorAll("input.ansin").forEach(inp => inp.oninput = () => { const st = cur(); st.c[inp.dataset.i] = inp.value.trim().slice(0, 60); yaz(st); });
    $("#oteslim").onclick = () => teslim(false);
    let kalan = () => son - now();
    const tik = () => {
      const k = kalan(), el = panel.isConnected && panel.querySelector("#okal"); if (!el) return clearInterval(clockTimer);
      el.textContent = k > 0 ? `⏱ ${Math.floor(k / 60000)}:${String(Math.floor(k / 1000) % 60).padStart(2, "0")}` : "Süre doldu";
      if (k <= 0) { clearInterval(clockTimer); teslim(true); }
    };
    clearInterval(clockTimer); clockTimer = setInterval(tik, 250); tik();
  }

  async function teslim(otomatik) {
    if (sending || !panel.isConnected || fb.user()?.uid !== uid) return;
    const s = oku(); if (!s) return;
    if (!otomatik && !confirm("Ödevi teslim etmek istediğine emin misin? Bir daha değiştirilemez.")) return;
    sending = true; clearInterval(clockTimer);
    kutu("<p>Teslim gönderiliyor…</p><p class=mu>Bu sayfayı kapatma.</p>");
    const slow = setTimeout(() => {
      kutu(`<p>Teslim için bağlantı bekleniyor…</p><p class=mu>Yanıt gelene kadar sayfayı açık tut. ${savedLocally ? "Cevaplar bu cihazda saklanıyor." : "Yerel kayıt yapılamadı, sekmeyi kapatma."}</p>`);
    }, 6000);
    const cevaplar = Object.fromEntries(Object.entries(s.c).filter(([, v]) => String(v ?? "").trim()).map(([k,v]) => [k, String(v).trim()]));
    try {
      await fb.odevTeslimGonder(id, uid, { ad: s.ad, cevaplar });
      try { localStorage.removeItem(LS); } catch {}
      draft = null;
      return sonucGoster({ cevaplar });
    } catch (e) {
      clearTimeout(slow);
      // Ağ koptuysa sunucu kaydı almış olabilir. İkinci bir yazmadan önce doğrula.
      let existing;
      try { existing = await waitFor(fb.odevTeslim(id, uid), 5000); } catch {}
      if (existing) {
        try { localStorage.removeItem(LS); } catch {}
        draft = null; return sonucGoster(existing);
      }
      sending = false;
      retryScreen("Teslim doğrulanamadı. " + msg(e) + " Süre bittiyse öğretmeninle konuş.", () => teslim(true));
    } finally { clearTimeout(slow); }
  }

  async function sonucGoster(t) {
    kutu(`<p class=mu>Sonuç hazırlanıyor…</p>`);
    let key = null;
    const waiting = note => kutu(`<h2>✅ Ödevin teslim edildi</h2><p>${note}</p><p>Sonucunu görmek için bağlantıyı daha sonra yeniden aç.</p>`);
    if (o.gorunum === "puan") {
      try {
        const d = await waitFor(fb.puanOku(id, uid));
        if (d == null) return waiting("Öğretmenin sonuçları açtığında puanın yayımlanacak.");
        return kutu(`<h2>✅ Ödevin teslim edildi</h2><p>Puanın: ${Number(d)} / ${Number(o.n)} doğru (%${Math.round(d * 100 / o.n)})</p>`);
      } catch { return waiting("Puan şu anda okunamadı."); }
    }
    if (o.gorunum === "dogru") {
      try { key = await waitFor(fb.odevAnahtar(id, o.n)); }
      catch (e) { return waiting(e?.code === "permission-denied" ? "Doğru cevaplar ödev kapandıktan sonra açılacak." : "Sonuç şu anda okunamadı."); }
    }
    const kayit = t.cevaplar || {};
    if (!key) return kutu(`<h2>✅ Ödevin teslim edildi</h2><p class=mu>${E(o.title)} için sonuçlar öğretmen tarafından açıklanacak.</p>`);
    const ok = key.map((k, i) => dogruMu(k.tur, kayit[i], k.cevap));
    const d = ok.filter(x => x === true).length, puanli = ok.filter(x => x !== null).length;
    const ozet = `<h2>✅ Ödevin teslim edildi</h2><p class=big>Puanın: <b>${d}</b> / ${o.n} doğru (%${Math.round(d * 100 / o.n)})</p>${puanli < o.n ? `<p class="mu sm">Bazı soruların cevabı öğretmen tarafından işaretlenmediği için puanlanmadı.</p>` : ""}`;

    kutu(`${ozet}<div class=odevlist>${key.map((k, i) => `<div class=oq><div class=ono>${i + 1}.</div>
      <div>${ok[i] === true ? "✅ Doğru" : ok[i] === false ? `❌ Yanlış · senin cevabın: <b>${E(kayit[i] || "—")}</b> · doğru cevap: <b>${E(k.cevap || "?")}</b>` : "— Puanlanmadı"}</div></div>`).join("")}</div>`);
  }
}
