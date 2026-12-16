// MatAtölye · Dijital test / ödev modu: öğretmen yayınlar, öğrenci okul dışında tablet ya da telefonda çözer
import { QR } from "./qr.js";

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
const saveBlob = (blob, name) => { const url = URL.createObjectURL(blob), a = document.createElement("a"); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };

/* ---------- Öğretmen: yayınla ---------- */
export async function odevPublishModal(ctx, test) {
  const { fb, uid, toast, run, msg } = ctx;
  const bank = await fb.listQuestions(uid), byId = Object.fromEntries(bank.map(q => [q.id, q]));
  const ids = (test.qs || []).filter(id => byId[id]);
  const cevapsiz = ids.filter(id => !byId[id].answer).length;
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class=mbox><div class=row><h3>📝 Ödev olarak yayınla</h3><button class="btn sm ghost" id=ox>✕ Kapat</button></div>
    <p class="mu sm">${ids.length} soru. Öğrenci bağlantıyı ya da QR kodunu açıp hesap açmadan çözer.</p>
    ${cevapsiz ? `<p class=err>${cevapsiz} sorunun cevabı işaretlenmemiş; onlar puanlanmaz.</p>` : ""}
    <label>Ödev adı<input id=ot value="${esc(test.title || test.exam || "Ödev")}" maxlength=100></label>
    <div class=row><label>Başlangıç<input id=ob type=datetime-local value="${loc(new Date())}"></label><label>Bitiş<input id=oe type=datetime-local value="${loc(new Date(Date.now() + 7 * 864e5))}"></label></div>
    <label>Süre sınırı (dakika, 0 = sınırsız)<input id=os type=number min=0 max=600 value="0"></label>
    <div class=fl>Öğrenci sonucu</div><div class=seg id=og>${Object.entries(GORUNUM).map(([k, t]) => `<button data-g=${k} class="${k === "puan" ? "on" : ""}">${t}</button>`).join("")}</div>
    <label class=row style="margin-top:10px"><input id=ok type=checkbox> Soru sırası her öğrencide karışık olsun</label>
    <div class=row style="margin-top:14px"><button class="btn primary" id=oy ${ids.length ? "" : "disabled"}>Yayınla</button></div></div>`;
  document.body.append(m);
  let gor = "puan";
  const close = () => m.remove();
  m.querySelector("#ox").onclick = close;
  m.querySelector("#og").onclick = e => { const g = e.target.dataset?.g; if (!g) return; gor = g; m.querySelectorAll("#og button").forEach(b => b.classList.toggle("on", b.dataset.g === g)); };
  const showLink = id => {
    const url = linkOf(id);
    m.querySelector(".mbox").innerHTML = `<div class=row><h3>✅ Ödev yayında</h3><button class="btn sm ghost" id=ox2>✕ Kapat</button></div>
      <div class=qrbig style="max-width:280px">${QR.svg(url, 280)}</div>
      <p class="mu sm"><a href="${esc(url)}" target=_blank>${esc(url)}</a></p>
      <button class="btn" id=cp>📋 Bağlantıyı kopyala</button>
      <p class="mu sm">Sonuçları ve teslimleri “Ödevler” sayfasından takip edebilirsin.</p>`;
    m.querySelector("#ox2").onclick = close;
    m.querySelector("#cp").onclick = () => { navigator.clipboard?.writeText(url); toast("Bağlantı kopyalandı."); };
  };
  m.querySelector("#oy").onclick = e => run(e.target, async () => {
    const ad = m.querySelector("#ot").value.trim(), b = new Date(m.querySelector("#ob").value), en = new Date(m.querySelector("#oe").value);
    if (!ad) throw new Error("Ödev adı yaz.");
    if (!(en > b)) throw new Error("Bitiş tarihi başlangıçtan sonra olmalı.");
    const items = [];
    for (const id of ids) {
      const img = await fb.getQuestionImg(uid, id);
      if (!img) throw new Error("Bir sorunun görseli bulunamadı.");
      items.push({ img, tur: byId[id].tur || "coktan", cevap: byId[id].answer || "" });
    }
    const id = await fb.odevYayinla(uid, { title: ad.slice(0, 100), testTitle: test.title || "", baslangic: b, bitis: en,
      sure: Math.max(0, Math.min(600, +m.querySelector("#os").value || 0)), gorunum: gor, karistir: m.querySelector("#ok").checked }, items);
    showLink(id);
  });
}

/* ---------- Öğretmen: ödev listesi ---------- */
export async function odevListeView(ctx) {
  const { view, $, E, msg, fb, uid, toast } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>📝 Ödevler</h1><a class="btn" href="#/test">Testlerimden ödev yayınla</a></div><div id=ol class=mu>Yükleniyor…</div></div>`;
  try {
    const list = (await fb.odevListe(uid)).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    $("#ol").innerHTML = list.length ? `<div class=tw><table><tr><th>Ödev</th><th>Başlangıç</th><th>Bitiş</th><th>Öğrenci sonucu</th><th></th></tr>${list.map(o => `<tr><td><b>${E(o.title)}</b><br><span class="mu sm">${o.n} soru${o.sure ? ` · ${o.sure} dk` : ""}${o.karistir ? " · karışık" : ""}</span></td>
      <td class=sm>${fmt(o.baslangic.toMillis())}</td><td class=sm>${fmt(o.bitis.toMillis())}</td><td class=sm>${E(GORUNUM[o.gorunum] || "")}</td>
      <td class=acts><a class="btn sm primary" href="#/odevler/${E(o.id)}">Sonuçlar</a><button class="btn sm" data-link="${E(o.id)}">Bağlantı</button></td></tr>`).join("")}</table></div>` : `<div class="drop mu">Henüz ödev yayınlamadın. Testlerimden bir testi “📝 Ödev” olarak yayınlayabilirsin.</div>`;
    $("#ol").querySelectorAll("[data-link]").forEach(b => b.onclick = () => { navigator.clipboard?.writeText(linkOf(b.dataset.link)); toast("Bağlantı kopyalandı."); });
  } catch (e) { $("#ol").innerHTML = `<p class=err>${E(msg(e))}</p>`; }
}

/* ---------- Öğretmen: sonuçlar ---------- */
export async function odevSonucView(ctx, id) {
  const { view, $, E, msg, fb, uid } = ctx;
  view.innerHTML = `<div class="card wide"><div class=row><h1>Ödev sonuçları</h1><a class="btn" href="#/odevler">← Ödevler</a></div><div id=os class=mu>Yükleniyor…</div></div>`;
  try {
    const o = await fb.odevGet(id);
    if (!o || o.owner !== uid) { $("#os").innerHTML = `<p class=err>Bu ödev bulunamadı ya da sana ait değil.</p>`; return; }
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
      Promise.all(rows.map(r => fb.puanKaydet(id, r.uid, r.d))).then(() => {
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
  let draft = null, sending = false;
  const oku = () => {
    if (draft) return draft;
    try {
      const data = JSON.parse(localStorage.getItem(LS));
      if (data && data.expires >= Date.now()) return draft = data;
      localStorage.removeItem(LS);
    } catch {}
    return null;
  };
  const yaz = s => { draft = s; try { localStorage.setItem(LS, JSON.stringify(s)); } catch { } };
  const kutu = html => { if (panel.isConnected) panel.innerHTML = html; };
  view.innerHTML = `<div class="card wide" id=oc><p class=mu>Ödev yükleniyor…</p></div>`;
  const panel = $("#oc");
  let o;
  try { o = await fb.odevGet(id); } catch (e) { return kutu(`<p class=err>${E(msg(e))}</p>`); }
  if (!panel.isConnected) return;
  if (!o) return kutu(`<h2>Ödev bulunamadı</h2><p class=mu>Bağlantıyı öğretmeninden kontrol et.</p>`);
  const bas = o.baslangic.toMillis(), bit = o.bitis.toMillis();

  // Daha önce teslim edilmişse yalnızca sonuç gösterilir
  const t = await fb.odevTeslim(id, uid).catch(() => null);
  if (t) { try { localStorage.removeItem(LS); } catch {} return sonucGoster(t); }
  if (Date.now() < bas) return kutu(`<h2>${E(o.title)}</h2><p>Ödev <b>${fmt(bas)}</b> tarihinde başlayacak.</p><p class=mu>Sayfayı bu saatte yeniden aç.</p>`);
  if (Date.now() > bit && !oku()) return kutu(`<h2>${E(o.title)}</h2><p>Ödevin süresi dolmuş (${fmt(bit)}).</p>`);

  if (!oku()) {
    const sira = o.karistir ? karisik(o.n) : [...Array(o.n).keys()];
    kutu(`<h2>${E(o.title)}</h2><p class=mu>${o.n} soru${o.sure ? ` · süre ${o.sure} dakika` : ""} · ${fmt(bit)} tarihine kadar. <b>Ödev yalnızca bir kez teslim edilir.</b></p>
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
      s.t0 = await fb.odevBaslat(id, uid);
      if (Date.now() >= Math.min(bit, o.sure ? s.t0 + o.sure * 60000 : bit)) {
        if (Object.keys(s.c).length) return teslim(true);
        return kutu("<p>Süre doldu. Kayıtlı cevap bulunamadı.</p>");
      }
      sorular = await fb.odevSorular(id, o.n); } catch (e) { return kutu(`<p class=err>${E(msg(e))}</p>`); }
    if (!panel.isConnected) return;
    const son = Math.min(bit, o.sure ? s.t0 + o.sure * 60000 : bit);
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
    let kalan = () => son - Date.now();
    const tik = () => {
      const k = kalan(), el = panel.isConnected && panel.querySelector("#okal"); if (!el) return clearInterval(iv);
      el.textContent = k > 0 ? `⏱ ${Math.floor(k / 60000)}:${String(Math.floor(k / 1000) % 60).padStart(2, "0")}` : "Süre doldu";
      if (k <= 0) { clearInterval(iv); teslim(true); }
    };
    const iv = setInterval(tik, 1000); tik();
  }

  async function teslim(otomatik) {
    if (sending || !panel.isConnected || fb.user()?.uid !== uid) return;
    const s = oku();
    if (!otomatik && !confirm("Ödevi teslim etmek istediğine emin misin? Bir daha değiştirilemez.")) return;
    sending = true;
    kutu("<p>Teslim gönderiliyor…</p>");
    const cevaplar = Object.fromEntries(Object.entries(s.c).filter(([, v]) => v !== "" && v != null));
    try {
      await fb.odevTeslimGonder(id, uid, { ad: s.ad, cevaplar });
      try { localStorage.removeItem(LS); } catch {}
      return sonucGoster({ cevaplar });
    } catch (e) {
      kutu(`<p class=err>Teslim alınamadı: ${E(msg(e))}</p><p class=mu>Bağlantını kontrol edip sayfayı yenile. Süre bittiyse öğretmeninle konuş.</p>`);
    }
  }

  async function sonucGoster(t) {
    kutu(`<p class=mu>Sonuç hazırlanıyor…</p>`);
    let key = null;
    const waiting = note => kutu(`<h2>✅ Ödevin teslim edildi</h2><p>${note}</p><p>Sonucunu görmek için bağlantıyı daha sonra yeniden aç.</p>`);
    if (o.gorunum === "puan") {
      try {
        const d = await fb.puanOku(id, uid);
        if (d == null) return waiting("Öğretmenin sonuçları açtığında puanın yayımlanacak.");
        return kutu(`<h2>✅ Ödevin teslim edildi</h2><p>Puanın: ${Number(d)} / ${Number(o.n)} doğru (%${Math.round(d * 100 / o.n)})</p>`);
      } catch { return waiting("Puan şu anda okunamadı."); }
    }
    if (o.gorunum === "dogru" && Date.now() <= bit + 10000) return waiting("Doğru cevaplar ödev kapandıktan sonra açılacak.");
    if (o.gorunum === "dogru") { try { key = await fb.odevAnahtar(id, o.n); } catch (e) { return kutu(`<p class=err>${E(msg(e))}</p>`); } }
    const kayit = t.cevaplar || {};
    if (!key) return kutu(`<h2>✅ Ödevin teslim edildi</h2><p class=mu>${E(o.title)} için sonuçlar öğretmen tarafından açıklanacak.</p>`);
    const ok = key.map((k, i) => dogruMu(k.tur, kayit[i], k.cevap));
    const d = ok.filter(x => x === true).length, puanli = ok.filter(x => x !== null).length;
    const ozet = `<h2>✅ Ödevin teslim edildi</h2><p class=big>Puanın: <b>${d}</b> / ${o.n} doğru (%${Math.round(d * 100 / o.n)})</p>${puanli < o.n ? `<p class="mu sm">Bazı soruların cevabı öğretmen tarafından işaretlenmediği için puanlanmadı.</p>` : ""}`;

    kutu(`${ozet}<div class=odevlist>${key.map((k, i) => `<div class=oq><div class=ono>${i + 1}.</div>
      <div>${ok[i] === true ? "✅ Doğru" : ok[i] === false ? `❌ Yanlış · senin cevabın: <b>${E(kayit[i] || "—")}</b> · doğru cevap: <b>${E(k.cevap || "?")}</b>` : "— Puanlanmadı"}</div></div>`).join("")}</div>`);
  }
}
