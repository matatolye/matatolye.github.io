// MatAtölye · giriş, kayıt, e-posta doğrulama, onay bekleme, yönetici paneli + araçlara yönlendirme
import { fb } from "./fb.js";
import { ADMIN_EMAIL, SITE_NAME } from "./config.js";

const $ = s => document.querySelector(s);
const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let view = $("#view");
let routeGeneration = 0;
let user = null, profile = null, profUid = null, busy = false;

const logout = async () => { await fb.signOut(); location.hash = "#/giris" };
const isAdmin = () => !!user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

/* ---------- Hata mesajları (Firebase kodları → Türkçe) ---------- */
const ERR = {
  "auth/invalid-email": "E-posta adresi geçersiz.",
  "auth/email-already-in-use": "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.",
  "auth/weak-password": "Şifre en az 8 karakter olmalı.",
  "auth/invalid-credential": "E-posta ya da şifre hatalı.",
  "auth/wrong-password": "E-posta ya da şifre hatalı.",
  "auth/user-not-found": "E-posta ya da şifre hatalı.",
  "auth/too-many-requests": "Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.",
  "auth/network-request-failed": "İnternet bağlantısı yok gibi görünüyor.",
  "permission-denied": "Bu işlem için yetkin yok."
};
const msg = e => ERR[e?.code] || ("Bir sorun oluştu: " + (e?.message || e));
function toast(t, kind = "ok") { document.querySelectorAll(".toast").forEach(x => x.remove()); const d = document.createElement("div"); d.className = "toast " + kind; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 4200) }
async function run(btn, fn) {
  if (busy) return; busy = true; const old = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = "Lütfen bekle…" }
  try { await fn() } catch (e) { toast(msg(e), "err"); console.error(e) } finally { busy = false; if (btn) { btn.disabled = false; btn.textContent = old } }
}

/* ---------- Ekranlar ---------- */
const shell = (inner, wide) => `<div class="card ${wide ? "wide" : ""}">${inner}</div>`;

function loginView() {
  view.innerHTML = shell(`<h1>Giriş yap</h1>
  <form id=f><label>E-posta<input name=email type=email autocomplete=email required></label>
  <label>Şifre<input name=pw type=password autocomplete=current-password required></label>
  <button class="btn primary" id=go>Giriş yap</button></form>
  <p class=row><a href="#/kayit">Hesabın yok mu? Kayıt ol</a><a href="#" id=forgot>Şifremi unuttum</a></p>`);
  $("#f").onsubmit = e => { e.preventDefault(); const f = new FormData(e.target); run($("#go"), () => fb.signIn(String(f.get("email")).trim(), f.get("pw"))) };
  $("#forgot").onclick = e => { e.preventDefault(); const em = $("[name=email]").value.trim(); if (!em) return toast("Önce e-posta adresini yaz.", "err");
    run(null, async () => { await fb.resetPw(em); toast("Şifre sıfırlama bağlantısı e-postana gönderildi.") }) };
}

function registerView() {
  view.innerHTML = shell(`<h1>Öğretmen kaydı</h1>
  <p class=mu>Kaydın yönetici tarafından onaylandıktan sonra tüm araçları kullanabilirsin.</p>
  <form id=f>
   <label>Ad soyad<input name=name required maxlength=60 autocomplete=name></label>
   <label>Okul<input name=school required maxlength=100></label>
   <label>Branş<input name=branch required maxlength=40 value="Matematik"></label>
   <label>E-posta<input name=email type=email required autocomplete=email></label>
   <label>Şifre (en az 8 karakter)<input name=pw type=password minlength=8 required autocomplete=new-password></label>
   <label>Şifre (tekrar)<input name=pw2 type=password minlength=8 required autocomplete=new-password></label>
   <label class=check><input type=checkbox name=kvkk required> <span><a href="#/kvkk" target=_blank>Aydınlatma metnini</a> okudum; ad, okul, branş ve e-posta bilgilerimin hesabımı yönetmek için saklanmasını kabul ediyorum.</span></label>
   <button class="btn primary" id=go>Kayıt ol</button>
  </form><p><a href="#/giris">Zaten hesabın var mı? Giriş yap</a></p>`);
  $("#f").onsubmit = e => { e.preventDefault(); const f = new FormData(e.target);
    if (f.get("pw") !== f.get("pw2")) return toast("Şifreler aynı değil.", "err");
    const data = { name: String(f.get("name")).trim(), school: String(f.get("school")).trim(), branch: String(f.get("branch")).trim(), kvkk: true };
    run($("#go"), async () => {
      const cred = await fb.signUp(String(f.get("email")).trim(), f.get("pw"));
      await fb.createProfile(cred.user.uid, { ...data, email: cred.user.email });
      await fb.sendVerify();
      toast("Kayıt alındı. E-postana bir doğrulama bağlantısı gönderdik.");
      if (location.hash !== "#/") location.hash = "#/"; else await route();
    });
  };
}

function verifyView() {
  view.innerHTML = shell(`<h1>E-postanı doğrula</h1>
  <p><b>${E(user.email)}</b> adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra aşağıdaki düğmeye bas.</p>
  <p class=mu>E-posta gelmediyse gereksiz (spam) klasörüne de bak.</p>
  <div class=row><button class="btn primary" id=done>Doğruladım</button><button class=btn id=again>Bağlantıyı tekrar gönder</button><button class="btn ghost" id=out>Çıkış</button></div>`);
  $("#done").onclick = () => run($("#done"), async () => { user = await fb.reloadUser(); if (!user.emailVerified) toast("Henüz doğrulanmamış görünüyor. Bağlantıya tıkladığından emin ol.", "err"); await route() });
  $("#again").onclick = () => run($("#again"), async () => { await fb.sendVerify(); toast("Bağlantı tekrar gönderildi.") });
  $("#out").onclick = logout;
}

function statusView(title, text) {
  view.innerHTML = shell(`<h1>${title}</h1><p>${text}</p>
  <div class=row><button class=btn id=re>Durumu yenile</button><button class="btn ghost" id=out>Çıkış</button></div>`);
  $("#re").onclick = () => run($("#re"), route);
  $("#out").onclick = logout;
}

function homeView() {
  const tools = [
    ["✂️", "Kesme aracı", "PDF'ten soru kes, cevabını işaretle, bankana kaydet.", "#/kes"],
    ["🗂️", "Soru bankam", "Kestiğin soruları konu ve zorlukla düzenle.", "#/banka"],
    ["📝", "Test oluşturucu", "A4 test kâğıdı, A/B kitapçık ve cevap anahtarını PDF olarak hazırla.", "#/test"],
    ["🎮", "Oyunlar", "Yarışma, Jeopardy, eşleştirme, hafıza ve doğru mu yanlış mı oyunları.", "#/oyunlar"],
    ["💬", "Öneri / istek kutusu", "Fikrini, isteğini veya karşılaştığın hatayı bildir.", "#/oneri"]
  ];
  view.innerHTML = shell(`<h1>Hoş geldin, ${E(profile?.name || user.email)}</h1>
  <p class=mu>${E(profile?.school || "")}</p>
  <div class=tiles>${tools.map(([i, t, d, href]) => href ? `<a class=tile href="${href}"><div class=ic>${i}</div><b>${t}</b><p>${d}</p></a>` : `<div class="tile soon"><div class=ic>${i}</div><b>${t}</b><p>${d}</p><span class=chip>Yakında</span></div>`).join("")}</div>`, true);
}

function oyunlarView() {
  const oyunlar = [
    ["🏆", "Yarışma", "Grup ya da bireysel, QR ile katılımlı canlı sınıf yarışması.", "#/yarisma"],
    ["🎯", "Jeopardy", "Kategoriler ve puan değerli kareler; tahtada gruplar sırayla açar.", "#/jeopardy"],
    ["🔗", "Eşleştirme", "Terim-tanım ya da işlem-sonuç çiftlerini sırayla eşleştirin.", "#/eslestirme"],
    ["🧠", "Hafıza", "Kartları açıp aynı çiftleri bulun, eşleşen çift puan kazandırır.", "#/hafiza"],
    ["🃏", "Doğru mu, Yanlış mı?", "İfadeleri sınıfla birlikte çözün; süre, oy ve açıklama ile.", "#/kaydirma"]
  ];
  view.innerHTML = shell(`<div class=oyun-tiles>${oyunlar.map(([i, t, d, href]) => `<a class=oyun-tile href="${href}"><div class=ic>${i}</div><b>${t}</b><p>${d}</p></a>`).join("")}</div>`, true);
}

async function adminView() {
  view.innerHTML = shell(`<div class=row><h1>Yönetici paneli</h1><a class="btn" href="#/yonetici/oneri">💬 Gelen öneriler</a></div><div class=tabs><button class="tab on" data-t=pending>Bekleyen başvurular</button><button class=tab data-t=all>Tüm öğretmenler</button></div><div id=list class=mu>Yükleniyor…</div>`, true);
  // Öneri ekranının modülünü ve listesini yönetici başvurularıyla paralel hazırla.
  // Hata olursa öneri ekranı açıldığında normal yoldan yeniden dener.
  import("./feedback.js").catch(() => {});
  fb.feedbackList(user.uid, true).catch(() => {});
  let tab = "pending";
  const draw = async () => {
    const box = $("#list"); box.textContent = "Yükleniyor…";
    try {
      let rows = await fb.listUsers(tab === "pending" ? "pending" : null);
      rows.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      const counts = tab === "all" ? ["approved", "pending", "rejected", "suspended"].map(s => `${LBL[s]}: ${rows.filter(r => r.status === s).length}`).join(" · ") : "";
      if (!rows.length) { box.innerHTML = `<p class=mu>${tab === "pending" ? "Bekleyen başvuru yok." : "Henüz kayıtlı öğretmen yok."}</p>`; return }
      box.innerHTML = (counts ? `<p class=mu>${counts}</p>` : "") + `<div class=tw><table><tr><th>Ad soyad</th><th>Okul / branş</th><th>E-posta</th><th>Tarih</th><th>Durum</th><th></th></tr>` +
        rows.map(r => `<tr><td>${E(r.name)}</td><td>${E(r.school)}<br><span class=mu>${E(r.branch)}</span></td><td>${E(r.email)}</td><td>${r.createdAt?.seconds ? new Date(r.createdAt.seconds * 1000).toLocaleDateString("tr-TR") : "—"}</td>
        <td><span class="st ${E(r.status)}">${LBL[r.status] || E(r.status)}</span></td><td class=acts>${actions(r)}</td></tr>`).join("") + `</table></div>`;
      box.querySelectorAll("[data-act]").forEach(b => b.onclick = () => {
        const [act, uid] = [b.dataset.act, b.dataset.uid];
        if ((act === "rejected" || act === "suspended") && !confirm("Emin misin? Bu öğretmen araçlara erişemeyecek.")) return;
        run(b, async () => { await fb.setStatus(uid, act); toast("Güncellendi."); await draw() });
      });
    } catch (e) { box.innerHTML = `<p class=err>${E(msg(e))}</p>` }
  };
  document.querySelectorAll(".tab").forEach(t => t.onclick = () => { tab = t.dataset.t; document.querySelectorAll(".tab").forEach(x => x.classList.toggle("on", x === t)); draw() });
  draw();
}
const LBL = { pending: "Bekliyor", approved: "Onaylı", rejected: "Reddedildi", suspended: "Askıda" };
function actions(r) {
  const b = (act, t, cls = "") => `<button class="btn sm ${cls}" data-act=${act} data-uid="${E(r.id)}">${t}</button>`;
  if (r.status === "pending") return b("approved", "Onayla", "primary") + b("rejected", "Reddet", "danger");
  if (r.status === "approved") return b("suspended", "Askıya al", "danger");
  return b("approved", "Onayla", "primary");
}

function kvkkView() {
  view.innerHTML = shell(`<h1>Aydınlatma metni (taslak)</h1>
  <p>${SITE_NAME}, öğretmen hesaplarını yönetmek için ad soyad, okul, branş ve e-posta bilgilerini saklar.</p>
  <p>Ödev ve yarışmalarda katılımcı adı, oturum kimliği, cevaplar, zaman bilgileri ve sonuçlar Firebase üzerinde saklanabilir. Gerçek ad yerine öğretmenin tanıyacağı bir takma ad kullan. Yarışmadaki takma ad ve puanlar tahtada görünebilir.</p>
  <p>Öğretmen sonuçları inceleyebilir ve dışa aktarabilir. Ödev bağlantısı veya yarışma kodu paylaşıldığında sorular katılımcılara açılır. Ödev taslağı bu cihazda tutulur. Ortak cihazda kişisel bilgi girme.</p>
  <p class=mu>Bu metin taslaktır; yayına çıkmadan önce bir hukukçuya okutulacaktır.</p>`);
}

/* ---------- Yönlendirme ---------- */
function nav() {
  const n = $("#nav");
  if (!user || user.isAnonymous) { n.innerHTML = user ? `<a href="#/giris">Öğretmen girişi</a>` : ""; return }
  n.innerHTML = `${isAdmin() ? `<a href="#/yonetici">Yönetici</a>` : ""}${profile?.status === "approved" ? `<a href="#/">Ana sayfa</a><a href="#/banka">Soru bankam</a><a href="#/konular">Konu dizini</a><a href="#/test">Testlerim</a><a href="#/oyunlar">Oyunlar</a><a href="#/odevler">Ödevler</a><a href="#/oneri">Öneri / istek</a>` : ""}<span class=me>${E(user.email)}</span><button class="btn sm ghost" id=logout>Çıkış</button>`;
  // Bulunulan sayfanın bağlantısı vurgulanır
  const h0 = location.hash || "#/";
  n.querySelectorAll("a").forEach(a => { const k = a.getAttribute("href"); a.classList.toggle("on", k === "#/" ? h0 === "#/" : (h0 === k || h0.startsWith(k + "/"))); });
  $("#logout").onclick = logout;
}

async function route() {
  const generation = ++routeGeneration;
  const target = view.cloneNode(false);
  view.replaceWith(target); view = target;
  const current = () => generation === routeGeneration && target.isConnected;
  const scope = {view:target, $:s => current() ? $(s) : target.querySelector(s), E, toast, run, msg, fb, current};
  async function openTool(loader, name, ctx, ...args) {
    target.innerHTML = '<div class="card"><p class="mu">Yükleniyor…</p></div>';
    try {
      const module = await loader();
      if (current()) await module[name](ctx, ...args);
    } catch (e) { if (current()) target.innerHTML = `<div class="card"><p class="err">${E(msg(e))}</p><button class="btn" id=routeRetry>Yeniden dene</button></div>`; if (current()) $("#routeRetry").onclick = route; }
  }
  const h = location.hash.replace(/^#/, "") || "/";
  document.body.classList.remove("yz", "tahta");   // yarışma teması yalnızca tahta ve telefon ekranında
  document.body.classList.toggle("tam", /\/tahta$/.test(h));   // oyun tahtaları kenar menüsüz, tam genişlik
  if (h === "/kvkk") return kvkkView();
  user = fb.user();
  if (profUid !== user?.uid) profile = null;
  // Öğrenciler hesapsız (misafir) katılır
  if (h === "/katil" || h.startsWith("/katil/")) { nav(); return openTool(() => import("./yarisma.js"), "joinView", scope, decodeURIComponent(h.slice(7))); }
  // Ödev (öğrenci): hesapsız, anonim oturumla çözülür
  if (h.startsWith("/odev/")) { nav(); if (!fb.user()) { view.innerHTML = '<div class="card"><p class=mu>Yükleniyor…</p></div>'; fb.anon().catch(e => toast(msg(e), "err")); return; } return openTool(() => import("./odev.js"), "odevOgrenciView", scope, decodeURIComponent(h.slice(6))); }
  if (user?.isAnonymous) { if (h === "/kayit") return registerView(); profile = null; nav(); return loginView(); }
  if (!user) { profile = null; profUid = null; nav(); return h === "/kayit" ? registerView() : loginView() }
  if (h === "/kayit" || h === "/giris") { location.hash = "#/"; return }
  if (!user.emailVerified) { nav(); return verifyView() }
  // Profil her sayfa geçişinde yeniden indirilmez: onaylı kullanıcıda oturum boyunca bellekte kalır
  if (!(profile && profUid === user.uid && profile.status === "approved")) {
    const who = user.uid;
    try { await fb.syncToken() } catch (e) { console.error(e) }
    if (!current()) return;
    let nextProfile;
    try { nextProfile = await fb.getProfile(who); } catch (e) { nextProfile = null; console.error(e) }
    if (!current() || fb.user()?.uid !== who) return;
    profile = nextProfile; profUid = who;
  }
  nav();
  if (h === "/yonetici" && isAdmin()) return adminView();
  if (h === "/yonetici/oneri" && isAdmin()) return openTool(() => import("./feedback.js"), "feedbackView", {...scope, uid:user.uid}, true);
  if (!profile) return statusView("Profil bulunamadı", "Hesabına ait profil bilgisi yok. Çıkış yapıp yeniden kayıt olmayı dene ya da yöneticiye yaz.");
  if (profile.status === "pending") return isAdmin() ? adminView() : statusView("Onay bekleniyor ⏳", "Kaydın alındı. Yönetici onayladıktan sonra tüm araçları kullanabileceksin. Onaylandığında bu sayfayı yenilemen yeterli.");
  if (profile.status === "rejected") return statusView("Başvuru onaylanmadı", "Kaydın şu an için onaylanmadı. Bir yanlışlık olduğunu düşünüyorsan yöneticiyle iletişime geç.");
  if (profile.status === "suspended") return statusView("Hesap askıda", "Hesabın geçici olarak askıya alındı. Ayrıntı için yöneticiyle iletişime geç.");
  const ctx = { ...scope, uid: user.uid, profile };
  if (h === "/oneri") return openTool(() => import("./feedback.js"), "feedbackView", ctx);
  if (h === "/kes") return openTool(() => import("./soru.js"), "kesView", ctx);
  if (h === "/banka") return openTool(() => import("./soru.js"), "bankaView", ctx);
  if (h === "/konular") return openTool(() => import("./soru.js"), "dizinView", ctx);
  if (h === "/test") return openTool(() => import("./test.js"), "testsView", ctx);
  if (h.startsWith("/test/")) return openTool(() => import("./test.js"), "builderView", ctx, decodeURIComponent(h.slice(6)));
  if (h === "/oyunlar") return oyunlarView();
  if (h === "/yarisma") return openTool(() => import("./yarisma.js"), "compsView", ctx);
  if (h === "/jeopardy") return openTool(() => import("./jeopardy.js"), "jeopardyView", ctx);
  if (h.startsWith("/jeopardy/") && h.endsWith("/tahta")) return openTool(() => import("./jeopardy.js"), "jeopardyTahta", ctx, decodeURIComponent(h.slice(10, -6)));
  if (h.startsWith("/jeopardy/")) return openTool(() => import("./jeopardy.js"), "jeopardyBuilder", ctx, decodeURIComponent(h.slice(10)));
  if (h === "/eslestirme") return openTool(() => import("./eslestirme.js"), "eslestirmeView", ctx);
  if (h === "/kaydirma") return openTool(() => import("./kaydirma.js"), "kaydirmaView", ctx);
  if (h.startsWith("/kaydirma/") && h.endsWith("/tahta")) return openTool(() => import("./kaydirma.js"), "kaydirmaTahta", ctx, decodeURIComponent(h.slice(10, -6)));
  if (h.startsWith("/kaydirma/")) return openTool(() => import("./kaydirma.js"), "kaydirmaBuilder", ctx, decodeURIComponent(h.slice(10)));
  if (h === "/hafiza") return openTool(() => import("./hafiza.js"), "hafizaView", ctx);
  if (h.startsWith("/hafiza/") && h.endsWith("/tahta")) return openTool(() => import("./hafiza.js"), "hafizaTahta", ctx, decodeURIComponent(h.slice(8, -6)));
  if (h.startsWith("/hafiza/")) return openTool(() => import("./hafiza.js"), "hafizaBuilder", ctx, decodeURIComponent(h.slice(8)));
  if (h.startsWith("/eslestirme/") && h.endsWith("/tahta")) return openTool(() => import("./eslestirme.js"), "eslestirmeTahta", ctx, decodeURIComponent(h.slice(12, -6)));
  if (h.startsWith("/eslestirme/")) return openTool(() => import("./eslestirme.js"), "eslestirmeBuilder", ctx, decodeURIComponent(h.slice(12)));
  if (h === "/odevler") return openTool(() => import("./odev.js"), "odevListeView", ctx);
  if (h.startsWith("/odevler/")) return openTool(() => import("./odev.js"), "odevSonucView", ctx, decodeURIComponent(h.slice(9)));
  if (h.startsWith("/yarisma/")) return openTool(() => import("./yarisma.js"), "compBuilder", ctx, decodeURIComponent(h.slice(9)));
  if (h.startsWith("/tahta/")) return openTool(() => import("./yarisma.js"), "boardView", ctx, decodeURIComponent(h.slice(7)));
  return homeView();
}

addEventListener("hashchange", route);
fb.onAuth(() => route());
