// MatAtölye · giriş, kayıt, e-posta doğrulama, onay bekleme, yönetici paneli + araçlara yönlendirme
import { fb } from "./fb.js";
import { adminView } from "./admin.js";
import { ADMIN_EMAIL, SITE_NAME } from "./config.js";
let classroomTools;

const $ = s => document.querySelector(s);
const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let view = $("#view");
let routeGeneration = 0, authReady = false;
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
function toast(t, kind = "ok") {
  document.querySelectorAll(".toast").forEach(x => x.remove());
  const d = document.createElement("div");
  d.className = "toast " + kind;
  d.setAttribute("role", kind === "err" ? "alert" : "status");
  d.textContent = t;
  document.body.append(d);
  setTimeout(() => d.remove(), kind === "ok" ? 4200 : 6500);
}
async function run(btn, fn) {
  if (busy) return; busy = true; const old = btn?.textContent; if (btn) { btn.disabled = true; btn.textContent = "Lütfen bekle…" }
  try { await fn() } catch (e) { toast(msg(e), "err"); console.error(e) } finally { busy = false; if (btn) { btn.disabled = false; btn.textContent = old } }
}

/* ---------- Ekranlar ---------- */
const shell = (inner, wide) => `<div class="card ${wide ? "wide" : ""}">${inner}</div>`;

const loginArt = `<div class="login-art">
      <img class="login-logo" src="assets/logo.svg" alt="MatAtölye">
      <div class="login-figure" aria-hidden="true"><img src="assets/test.webp" alt=""></div>
    </div>`;

function loginView() {
  document.body.classList.add("login");
  view.innerHTML = `<section class="login-panel" aria-labelledby="login-title">
    ${loginArt}
    <div class="login-fields">
      <h1 id="login-title">Öğretmen girişi</h1>
      <p id="reset-note" hidden>Şifre sıfırlama bağlantısı için hesabına kayıtlı e-posta adresini yaz.</p>
      <form id="f">
        <label for="login-email">E-posta adresi</label>
        <input id="login-email" name="email" type="email" autocomplete="username" placeholder="ornek@okul.edu.tr" required>
        <div id="password-field">
          <label for="login-password">Şifre</label>
          <div class="password-box">
            <input id="login-password" name="pw" type="password" autocomplete="current-password" required>
            <button type="button" id="reveal" aria-label="Şifreyi göster" aria-pressed="false">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/>
              </svg>
            </button>
          </div>
          <button type="button" id="forgot">Şifremi unuttum</button>
        </div>
        <button class="btn primary" id="go">Giriş yap</button>
      </form>
      <button type="button" id="back-login" hidden>← Girişe dön</button>
      <p id="signup-link">Hesabın yok mu? <a href="#/kayit">Kayıt ol</a></p>
      <div class="login-demo-links">
        <a href="#/">← Tanıtım sayfası</a>
        <span aria-hidden="true">·</span>
        <a href="#/demo">Kayıt olmadan demoyu dene</a>
      </div>
    </div>
  </section>`;
  const email = $("#login-email"), pw = $("#login-password"), reveal = $("#reveal"), go = $("#go");
  function showPassword(visible) {
    pw.type = visible ? "text" : "password";
    reveal.setAttribute("aria-pressed", String(visible));
  }
  function resetMode(active) {
    if (busy) return;
    showPassword(false);
    pw.value = "";
    pw.disabled = $("#password-field").hidden = $("#signup-link").hidden = active;
    $("#back-login").hidden = $("#reset-note").hidden = !active;
    $("#login-title").textContent = active ? "Şifremi unuttum" : "Öğretmen girişi";
    go.textContent = active ? "Bağlantı gönder" : "Giriş yap";
    email.focus();
  }
  reveal.onclick = () => showPassword(pw.type === "password");
  $("#forgot").onclick = () => resetMode(true);
  $("#back-login").onclick = () => resetMode(false);
  $("#f").onsubmit = e => {
    e.preventDefault();
    const address = email.value.trim();
    if (!pw.disabled) return run(go, () => fb.signIn(address, pw.value));
    run(go, async () => {
      await fb.resetPw(address);
      toast("Bu adres kayıtlıysa şifre sıfırlama bağlantısı e-postana gönderildi.");
    });
  };
}

function registerView() {
  document.body.classList.add("login");
  view.innerHTML = `<section class="login-panel registration" aria-labelledby="register-title">
    ${loginArt}
    <div class="login-fields">
      <h1 id="register-title">Öğretmen kaydı</h1>
      <p class="register-note">E-posta adresini doğruladıktan ve yönetici kaydını onayladıktan sonra tüm araçları kullanabilirsin.</p>
      <form id="f">
        <div class="register-grid">
          <label>Ad soyad<input name=name required maxlength=60 autocomplete=name></label>
          <label>Okul<input name=school required maxlength=100 autocomplete=organization></label>
          <label>Branş<input name=branch required maxlength=40 value="Matematik"></label>
          <label>E-posta adresi<input name=email type=email required autocomplete=email></label>
          <label>Şifre <span>(en az 8 karakter)</span><input name=pw type=password minlength=8 required autocomplete=new-password></label>
          <label>Şifre tekrarı<input name=pw2 type=password minlength=8 required autocomplete=new-password></label>
        </div>
        <label class=check><input type=checkbox name=kvkk required> <span><a href="#/kvkk" target=_blank rel=noopener>Aydınlatma metnini</a> okudum; ad, okul, branş ve e-posta bilgilerimin hesabımı yönetmek için saklanmasını kabul ediyorum.</span></label>
        <button class="btn primary" id=go>Kayıt ol</button>
      </form>
      <p id="signup-link">Zaten hesabın var mı? <a href="#/giris">Giriş yap</a></p>
    </div>
  </section>`;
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

function accountStep(verified) {
  document.body.classList.add("login");
  view.innerHTML = `<section class="login-panel account-step" aria-labelledby="step-title">
    ${loginArt}
    <div class="login-fields">
      <ol class="account-progress" aria-label="Kayıt adımları">
        <li ${verified ? "" : 'aria-current="step"'}><span>${verified ? "✓" : "1"}</span>E-posta</li>
        <li ${verified ? 'aria-current="step"' : ""}><span>2</span>Yönetici onayı</li>
      </ol>
      ${verified ? `
        <h1 id="step-title">Yönetici onayı bekleniyor</h1>
        <p>E-posta adresini doğruladın. Yönetici kaydını onayladığında öğretmen araçlarını kullanabilirsin.</p>
        <p class="step-note">Durumu şimdi kontrol edebilir veya daha sonra tekrar giriş yapabilirsin.</p>
        <button class="btn primary" id="re">Durumu yenile</button>` : `
        <h1 id="step-title">E-postanı doğrula</h1>
        <p><strong>${E(user.email)}</strong> adresine gönderilen bağlantıyı aç. Ardından buraya dönüp “Doğruladım” düğmesine bas.</p>
        <p class="step-note">E-posta gelmediyse gereksiz posta klasörünü kontrol et.</p>
        <button class="btn primary" id="done">Doğruladım</button>
        <button class="btn" id="again">Bağlantıyı tekrar gönder</button>`}
      <button class="btn ghost" id="out">Çıkış yap</button>
      <div class="login-demo-links">
        <a href="#/demo">Onay beklerken demoyu incele →</a>
      </div>
    </div>
  </section>`;
  $("#out").onclick = logout;
  if (verified) {
    $("#re").onclick = () => run($("#re"), route);
    return;
  }
  $("#done").onclick = () => run($("#done"), async () => {
    user = await fb.reloadUser();
    if (!user.emailVerified) return toast("E-posta henüz doğrulanmadı. Gelen bağlantıyı açıp tekrar dene.", "err");
    await route();
  });
  $("#again").onclick = () => run($("#again"), async () => { await fb.sendVerify(); toast("Bağlantı tekrar gönderildi.") });
}

function statusView(title, text) {
  view.innerHTML = shell(`<h1>${title}</h1><p>${text}</p>
  <div class=row><button class=btn id=re>Durumu yenile</button><button class="btn ghost" id=out>Çıkış</button></div>`);
  $("#re").onclick = () => run($("#re"), route);
  $("#out").onclick = logout;
}

function initialsFor(name) {
  const parts = name.trim().split(/\s+/);
  return (parts[0].slice(0, 1) + (parts.length > 1 ? parts.at(-1).slice(0, 1) : "")).toLocaleUpperCase("tr-TR");
}

function profileView() {
  const { uid, email } = user;
  const fields = [["name","Ad soyad",60],["school","Okul",100],["branch","Branş",40]];
  view.innerHTML = `<section class="desk my-profile">
    <h1>Profilim</h1>
    <div class="profile-summary">
      <span aria-hidden="true">${E(initialsFor(profile.name || email))}</span>
      <div><h2>${E(profile.name)}</h2><p>${E(profile.school)}</p></div>
      <img src="assets/compass.svg" alt="">
    </div>
    <form class="card" id="details">
      <h2>Kişisel bilgiler</h2>
      <div class="profile-fields">${fields.map(([key,label,max]) =>
        `<label>${label}<input name="${key}" maxlength="${max}" value="${E(profile[key])}" required></label>`).join("")}</div>
      <div class="profile-actions">
        <button type="reset" class="btn">Vazgeç</button>
        <button class="btn primary commit" id="saveProfile">Kaydet</button>
      </div>
    </form>
    <section class="card">
      <h2>Hesap ve güvenlik</h2>
      <div class="profile-security">
        <div><b>E-posta adresi</b><p>${E(email)}</p></div>
        <span>✓ Doğrulandı</span>
      </div>
      <div class="profile-security">
        <div><b>Şifre</b><p>Şifreni değiştirmek için e-postana bir bağlantı gönder.</p></div>
        <button class="btn" id="resetLink">Bağlantı gönder</button>
      </div>
    </section>
  </section>`;
  const form = $("#details"), reset = $("#resetLink");
  form.onsubmit = e => {
    e.preventDefault();
    const data = {};
    for (const [key,label] of fields) {
      const input = form.elements.namedItem(key);
      data[key] = input.value.trim();
      if (!data[key]) { input.focus(); return toast(label + " alanını doldur.", "err"); }
    }
    run($("#saveProfile"), async () => {
      await fb.updateProfile(uid, data);
      if (profUid !== uid || user?.uid !== uid) return;
      Object.assign(profile, data);
      if (form.isConnected) {
        profileView();
        toast("Profilin güncellendi.");
      }
    });
  };
  reset.onclick = () => run(reset, async () => {
    await fb.resetPw(email);
    if (reset.isConnected) toast("Şifre değiştirme bağlantısı e-postana gönderildi.");
  });
}

function homeView() {
  if (isAdmin()) fb.listUsers().catch(() => {});
  document.body.classList.add("teacher-home");
  const name = profile?.name?.trim() || user.email || "";
  const initials = initialsFor(name);
  const tools = [
    ["kes", "Kesme aracı", "PDF’ten soru kes ve kaydet."],
    ["banka", "Soru Bankası", "Sorularını yönet ve hazır soruları keşfet."],
    ["test", "Test oluşturucu", "A4 test ve cevap anahtarı hazırla."],
    ["oyunlar", "Oyunlar", "Sınıf içi etkinlikleri başlat."]
  ];
  const quickLinks = [
    ["odevler", "Ödevler", "calendar"],
    ["siniflar", "Sınıflar & Gruplar", "users"],
    ["hata-defteri", "Hata Defteri", "mistakes"],
    ["dosya-al", "Dosya Al", "upload"],
    ["yansit", "Tahtaya Yansıt", "cast"],
    ["canli-ders", "Canlı Ders", "video"]
  ];
  view.innerHTML = `<div class="desk">
    <div class="welcome">
      <div><h1>Hoş geldin, ${E(name)}</h1><p>${E(profile?.school)}</p></div>
      <img src="assets/compass.svg" alt="">
      <a class="avatar" href="#/profil" aria-label="Profilim" title="Profilim">${E(initials)}</a>
    </div>
    <div class="desk-grid">${tools.map(([id, title, description]) => `
      <a class="tile" href="#/${id}">
        <img src="assets/${id}.webp" alt="">
        <div><b>${title}</b><p>${description}</p></div>
        ${icon("arrow")}
      </a>`).join("")}
    </div>
    <nav class="desk-quick" aria-label="Diğer araçlar">
      <span class="desk-quick-label">Diğer araçlar:</span>
      ${quickLinks.map(([routeId, label, ic]) => `<a href="#/${routeId}">${icon(ic)}<span>${label}</span></a>`).join("")}
    </nav>
  </div>`;
}

function oyunlarView() {
  document.body.classList.add("teacher-games");
  const games = [
    ["yarisma", "Yarışma", "QR kodla canlı yarışma başlat.", "assets/oyunlar.webp"],
    ["jeopardy", "Jeopardy", "Kategori ve puan seçin.", "assets/jeopardy.svg"],
    ["eslestirme", "Eşleştirme", "İşlemi sonucuyla eşleştirin.", "assets/eslestirme.svg"],
    ["hafiza", "Hafıza", "Aynı kartları bulun.", "assets/hafiza.svg"],
    ["kaydirma", "Doğru mu, Yanlış mı?", "Süre bitmeden oy verin.", "assets/kaydirma.svg"],
    ["carkifelek", "Çarkıfelek", "Rastgele öğrenci ve soru seçin.", "assets/compass.svg"],
    ["milyoner", "Kim Milyoner?", "Ödül merdiveni ve 3 joker.", "assets/oyunlar.webp"],
    ["cikis", "Çıkış Bileti", "Ders sonu 3–5 soruluk kontrol.", "assets/test.webp"]
  ];
  view.innerHTML = `<section class="desk games" aria-labelledby="games-title">
    <h1 id="games-title">Oyunlar</h1>
    <div class="gm-hub-bar">
      <input type="search" class="gm-hub-search" id="gamesSearch" placeholder="Oyun ara… (örn. çark, milyoner, hafıza)" aria-label="Oyun ara">
      <div class="gm-hub-shortcuts">
        <a class="btn sm" href="#/siniflar">Sınıflar & Gruplar</a>
        <a class="btn sm" href="#/hata-defteri">Hata Defteri</a>
      </div>
    </div>
    <div class="desk-grid" id="gamesGrid">${games.map(([id, title, description, img]) => `
      <a class="tile oyun-tile" href="#/${id}" data-search="${E((title + " " + description).toLocaleLowerCase("tr-TR"))}">
        <img src="${img}" alt="">
        <div><b>${title}</b><p>${description}</p></div>
        ${icon("arrow")}
      </a>`).join("")}
    </div>
  </section>`;
  const s = $("#gamesSearch");
  if (s) s.oninput = () => {
    const q = s.value.trim().toLocaleLowerCase("tr-TR");
    view.querySelectorAll("#gamesGrid .oyun-tile").forEach(el => {
      el.hidden = !!q && !el.dataset.search.includes(q);
    });
  };
}


function kvkkView() {
  view.innerHTML = shell(`<h1>Aydınlatma metni (taslak)</h1>
  <p>${SITE_NAME}, öğretmen hesaplarını yönetmek için ad soyad, okul, branş ve e-posta bilgilerini saklar.</p>
  <p>Ödev ve yarışmalarda katılımcı adı, oturum kimliği, cevaplar, zaman bilgileri ve sonuçlar Firebase üzerinde saklanabilir. Gerçek ad yerine öğretmenin tanıyacağı bir takma ad kullan. Yarışmadaki takma ad ve puanlar tahtada görünebilir.</p>
  <p>Öğretmen sonuçları inceleyebilir ve dışa aktarabilir. Ödev bağlantısı veya yarışma kodu paylaşıldığında sorular katılımcılara açılır. Ödev taslağı bu cihazda tutulur. Ortak cihazda kişisel bilgi girme.</p>
  <p class=mu>Bu metin taslaktır; yayına çıkmadan önce bir hukukçuya okutulacaktır.</p>`);
}

/* ---------- Yönlendirme ---------- */
const paths = {
  home: "M3 10 12 2l9 8v11h-6v-7H9v7H3Z",
  scissors: "M6 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM20 4 8.5 15.5M14.5 14.5 20 20M8.5 8.5 12 12",
  bank: "m12 2 5 3v6l5 3v6l-5 3-5-3-5 3-5-3v-6l5-3V5ZM7 5l5 3 5-3m-5 3v6m-5-3 10 6 5-3m-5 3v6M2 14l5 3 10-6M7 17v6m5-9v6",
  book: "M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15",
  test: "M9 5H5v17h14V5h-4M9 3h6v4H9ZM8 14l3 3 5-6",
  games: "M8 6h8q4 0 5 6l1 6q-1 5-6-2H8q-5 7-6 2l1-6q1-6 5-6ZM6 11h4m-2-2v4m7-1h.1m2-2h.1",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  mistakes: "M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Zm4 4h8m-8 4h5m-5 4h6",
  calendar: "M3 5h18v16H3ZM7 2v5m10-5v5M3 10h18",
  profile: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2Z",
  chat: "M12 3a10 9 0 0 0-8 14l-1 5 6-2a10 9 0 1 0 3-17Z",
  exit: "M11 3H4v18h7m-1-9h11m-5-5 5 5-5 5",
  admin: "M12 2 3 6v6q0 6 9 10 9-4 9-10V6ZM8 12l3 3 5-6",
  upload: "M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  cast: "M3 5h18v12H3ZM8 21h8m-4-4v4",
  video: "M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Zm13 3 5-3v10l-5-3Z",
  arrow: "M3 12h18m-8-8 8 8-8 8",
  toggle: "m12 5-7 7 7 7m7-14-7 7 7 7"
};
function icon(id) {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`;
}

const mobile = matchMedia("(max-width: 800px)");
let compact = false;
function syncMenu(open = false) {
  const button = $("#menuToggle");
  if (!button) return;
  const expanded = mobile.matches ? open : !compact;
  document.body.classList.toggle("compact", !mobile.matches && compact);
  document.body.classList.toggle("menu-open", mobile.matches && open);
  button.setAttribute("aria-expanded", String(expanded));
  button.setAttribute("aria-label", mobile.matches
    ? (open ? "Menüyü kapat" : "Menüyü aç")
    : (compact ? "Menüyü genişlet" : "Menüyü daralt"));
}
mobile.addEventListener("change", () => syncMenu());
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && document.body.classList.contains("menu-open")) {
    syncMenu();
    $("#menuToggle")?.focus();
  }
});

function nav() {
  document.body.classList.remove("starting");
  const n = $("#nav");
  const h = location.hash || "#/";
  const approved = user?.emailVerified && profile?.status === "approved";
  // Katılım, ödev çözümü, tanıtım, demo, canlı ders ve oyun tahtalarında öğretmen çalışma alanını açma.
  const desk = approved && !/^#\/(katil|dosya|odev|tahta|yansit-baglan|ders|demo|tanitim)(\/|$)/.test(h) && !h.endsWith("/tahta");
  document.body.classList.toggle("teacher", !!desk);
  document.body.classList.remove("compact", "menu-open");
  const brand = document.querySelector(".top .brand");
  if (brand) {
    brand.onclick = () => { if (mobile.matches) syncMenu(); };
    brand.innerHTML = desk
      ? '<img class="full-logo" src="assets/logo.svg" alt="MatAtölye"><img class="mark" src="assets/mark.svg" alt="MatAtölye">'
      : '<img class="full-logo" src="assets/logo.svg" alt="MatAtölye">';
    $("#menuToggle")?.remove();
    if (desk) {
      brand.insertAdjacentHTML("afterend", `<button type="button" id="menuToggle" aria-controls="nav">${icon("toggle")}</button>`);
      $("#menuToggle").onclick = () => {
        if (!mobile.matches) compact = !compact;
        syncMenu(!document.body.classList.contains("menu-open"));
      };
      syncMenu();
    }
  }
  if (!user || user.isAnonymous) {
    n.innerHTML = user ? '<a href="#/giris">Öğretmen girişi</a>' : "";
    return;
  }
  function link(route, label, id) {
    const href = "#/" + route;
    const active = route === "" ? (h === "#/" || h === "#") : (h === href || h.startsWith(href + "/"));
    return `<a href="${href}" class="${id === "chat" ? "support-link" : ""}${active ? " on" : ""}"
      title="${label}" ${active ? 'aria-current="page"' : ""}>${desk ? icon(id) : ""}<span>${label}</span></a>`;
  }
  const groupLabel = label => desk ? `<div class="nav-group" role="presentation">${label}</div>` : "";
  n.innerHTML = `${isAdmin() ? link("yonetici", "Yönetici", "admin") : ""}
    ${approved ? [
      link("", "Ana sayfa", "home"),
      groupLabel("Hazırlık"),
      link("kes", "Kesme aracı", "scissors"),
      link("banka", "Soru Bankası", "bank"),
      link("konular", "Konu dizini", "book"),
      link("test", "Testlerim", "test"),
      link("odevler", "Ödevler", "calendar"),
      groupLabel("Sınıf içi"),
      link("oyunlar", "Oyunlar", "games"),
      link("siniflar", "Sınıflar & Gruplar", "users"),
      link("hata-defteri", "Hata Defteri", "mistakes"),
      groupLabel("Tahta ve canlı"),
      link("dosya-al", "Dosya Al", "upload"),
      link("yansit", "Tahtaya Yansıt", "cast"),
      link("canli-ders", "Canlı Ders", "video")
    ].join("") : ""}
    <div class="nav-bottom">
      ${desk ? link("profil", "Profilim", "profile") : ""}
      ${approved ? link("oneri", "Öneri / istek", "chat") : ""}
      <span class="me">${E(user.email)}</span>
      <button class="btn sm ghost" id="logout" title="Çıkış">${desk ? icon("exit") : ""}<span>Çıkış</span></button>
    </div>`;
  $("#logout").onclick = logout;
  n.onclick = e => { if (mobile.matches && e.target.closest("a")) syncMenu(); };
}

async function route() {
  if (!authReady) return;
  compact = !!location.hash && location.hash !== "#/";
  const generation = ++routeGeneration;
  const target = view.cloneNode(false);
  // İlk oturum kontrolünde logo, durum ve yeniden deneme düğmesi yerinde kalsın.
  const startup = view.querySelector(".startup");
  if (startup) target.append(startup);
  function progress(text) {
    if (startup) startup.querySelector("#bootStatus").textContent = text;
    else target.innerHTML = shell('<p class=mu>' + E(text) + '</p>');
  }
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
  document.body.classList.remove("login", "yz", "tahta", "teacher-home", "teacher-games", "menu-open", "jp-live", "cd-live", "landing-page", "demo-page");   // yarışma teması yalnızca tahta ve telefon ekranında
  document.body.classList.toggle("tam", /\/tahta$/.test(h));   // oyun tahtaları kenar menüsüz, tam genişlik
  const gameScreen = /^\/(canli-ders|ders|yansit|yansit-baglan|siniflar|hata-defteri|dosya-al|dosya|carkifelek|milyoner|cikis|oyunlar|jeopardy|eslestirme|hafiza|kaydirma|yarisma|tahta|katil)(\/|$)/.test(h);
  document.body.classList.toggle("game-screen", gameScreen);
  document.querySelectorAll("link.game-style").forEach(link => { link.media = gameScreen ? "all" : "not all"; });
  classroomTools?.setClassroomToolsVisible(false);
  user = fb.user();
  if (profUid !== user?.uid) profile = null;
  if (h === "/kvkk") { nav(); return kvkkView(); }
  // Herkesin erişebileceği tanıtım ve etkileşimli demo ekranları
  if (h === "/tanitim") { nav(); return openTool(() => import("./demo.js"), "landingView", scope); }
  if (h === "/demo" || h.startsWith("/demo/")) { nav(); return openTool(() => import("./demo.js"), "demoView", scope, decodeURIComponent(h.slice(6))); }
  // Öğrenciler hesapsız (misafir) katılır
  if (h === "/katil" || h.startsWith("/katil/")) { nav(); return openTool(() => import("./yarisma.js"), "joinView", scope, decodeURIComponent(h.slice(7))); }
  // QR ile telefonda dosya gönderme: hesapsız anonim oturumla çalışır
  if (h.startsWith("/dosya/")) { nav(); return openTool(() => import("./dosya-al.js"), "dosyaGonderView", scope, decodeURIComponent(h.slice(7))); }
  // Akıllı tahtaya yansıtma gönderici cihaz ekranı (hesapsız)
  if (h === "/yansit-baglan" || h.startsWith("/yansit-baglan/")) { nav(); return openTool(() => import("./yansit.js"), "yansitBaglanView", { ...scope, profile }, decodeURIComponent(h.slice(15))); }
  // Canlı ders odası (öğretmen ve hesapsız öğrenciler)
  if (h === "/ders" || h.startsWith("/ders/")) { nav(); return openTool(() => import("./canli-ders.js"), "canliDersOdaView", { ...scope, profile }, decodeURIComponent(h.slice(6))); }
  // Ödev (öğrenci): hesapsız, anonim oturumla çözülür
  if (h.startsWith("/odev/")) { nav(); if (!fb.user()) { view.innerHTML = '<div class="card"><p class=mu>Yükleniyor…</p></div>'; fb.anon().catch(e => toast(msg(e), "err")); return; } return openTool(() => import("./odev.js"), "odevOgrenciView", scope, decodeURIComponent(h.slice(6))); }
  if (user?.isAnonymous) {
    if (h === "/kayit") return registerView();
    profile = null;
    nav();
    return h === "/giris" ? loginView() : openTool(() => import("./demo.js"), "landingView", scope);
  }
  if (!user) {
    profile = null;
    profUid = null;
    nav();
    if (h === "/kayit") return registerView();
    if (h === "/giris") return loginView();
    return openTool(() => import("./demo.js"), "landingView", scope);
  }
  if (h === "/kayit" || h === "/giris") { location.hash = "#/"; return }
  if (!user.emailVerified) { nav(); return accountStep(false) }
  // Profil her sayfa geçişinde yeniden indirilmez: onaylı kullanıcıda oturum boyunca bellekte kalır
  const knownAdminRoute = isAdmin() && profUid === user.uid && (h === "/yonetici" || h === "/yonetici/oneri");
  if (!knownAdminRoute && !(profile && profUid === user.uid && profile.status === "approved")) {
    const who = user.uid, adminRoute = isAdmin() && (h === "/yonetici" || h === "/yonetici/oneri");
    progress('Oturum doğrulanıyor…');
    try { await fb.syncToken() } catch (e) { console.error(e) }
    if (!current()) return;
    // Yöneticiye Firestore kuralları doğrulanmış yönetici e-postasıyla izin verir.
    // Öğretmen profili sonucu beklenmeden yönetici ekranı açılır; profil yalnız menüyü tamamlar.
    if (adminRoute) {
      nav();
      fb.getProfile(who).then(next => {
        if (current() && fb.user()?.uid === who) { profile = next; profUid = who; nav(); }
      }).catch(e => console.error(e));
      return h === "/yonetici" ? adminView({...scope,uid:who})
        : openTool(() => import("./feedback.js"), "feedbackView", {...scope,uid:who}, true);
    }
    progress('Profil bilgileri kontrol ediliyor…');
    let nextProfile, profileError = null;
    try { nextProfile = await fb.getProfile(who); } catch (e) { profileError = e; console.error(e) }
    if (!current() || fb.user()?.uid !== who) return;
    if (profileError) { nav(); return statusView("Profil kontrol edilemedi", "Bağlantını kontrol edip durumu yenile. Hesabın silinmiş veya reddedilmiş sayılmaz."); }
    profile = nextProfile; profUid = who;
  }
  nav();
  if (h === "/yonetici" && isAdmin()) return adminView({...scope,uid:user.uid});
  if (h === "/yonetici/oneri" && isAdmin()) return openTool(() => import("./feedback.js"), "feedbackView", {...scope, uid:user.uid}, true);
  if (!profile) return statusView("Profil bulunamadı", "Hesabına ait profil bilgisi yok. Çıkış yapıp yeniden kayıt olmayı dene ya da yöneticiye yaz.");
  if (profile.status === "pending") return isAdmin() ? adminView({...scope,uid:user.uid}) : accountStep(true);
  if (profile.status === "rejected") return statusView("Başvuru onaylanmadı", "Kaydın şu an için onaylanmadı. Bir yanlışlık olduğunu düşünüyorsan yöneticiyle iletişime geç.");
  if (profile.status === "suspended") return statusView("Hesap askıda", "Hesabın geçici olarak askıya alındı. Ayrıntı için yöneticiyle iletişime geç.");
  const ctx = { ...scope, uid: user.uid, profile };
  if (h === "/profil" && profile.status === "approved") return profileView();
  if (profile.status === "approved") {
    try {
      classroomTools ||= await import("./araclar.js");
      if (!current()) return;
      classroomTools.mountClassroomTools(user.uid, fb);
      classroomTools.setClassroomToolsVisible(true);
    } catch (e) {
      if (!current()) return;
      toast("Ders araçları yüklenemedi.", "err");
    }
  }
  if (h === "/oneri") return openTool(() => import("./feedback.js"), "feedbackView", ctx);
  if (h === "/dosya-al") return openTool(() => import("./dosya-al.js"), "dosyaAlView", ctx);
  if (h === "/yansit") return openTool(() => import("./yansit.js"), "yansitAlView", ctx);
  if (h === "/canli-ders") return openTool(() => import("./canli-ders.js"), "canliDersLobbyView", ctx);
  if (h === "/siniflar") return openTool(() => import("./sinif.js"), "siniflarView", ctx);
  if (h === "/hata-defteri") return openTool(() => import("./sinif.js"), "hataDefteriView", ctx);
  if (h === "/carkifelek") return openTool(() => import("./carkifelek.js"), "carkifelekView", ctx);
  if (h.startsWith("/carkifelek/") && h.endsWith("/tahta")) return openTool(() => import("./carkifelek.js"), "carkifelekTahta", ctx, decodeURIComponent(h.slice(12, -6)));
  if (h.startsWith("/carkifelek/")) return openTool(() => import("./carkifelek.js"), "carkifelekBuilder", ctx, decodeURIComponent(h.slice(12)));
  if (h === "/milyoner") return openTool(() => import("./milyoner.js"), "milyonerView", ctx);
  if (h.startsWith("/milyoner/") && h.endsWith("/tahta")) return openTool(() => import("./milyoner.js"), "milyonerTahta", ctx, decodeURIComponent(h.slice(10, -6)));
  if (h.startsWith("/milyoner/")) return openTool(() => import("./milyoner.js"), "milyonerBuilder", ctx, decodeURIComponent(h.slice(10)));
  if (h === "/cikis") return openTool(() => import("./cikis.js"), "cikisView", ctx);
  if (h.startsWith("/cikis/") && h.endsWith("/tahta")) return openTool(() => import("./cikis.js"), "cikisTahta", ctx, decodeURIComponent(h.slice(7, -6)));
  if (h.startsWith("/cikis/")) return openTool(() => import("./cikis.js"), "cikisBuilder", ctx, decodeURIComponent(h.slice(7)));
  if (h === "/kes") return openTool(() => import("./soru.js"), "kesView", ctx);
  if (h === "/banka") return openTool(() => import("./matatolye-sorular.js"), "bankaHubView", ctx);
  if (h === "/banka/benim") return openTool(() => import("./soru.js"), "bankaView", ctx);
  if (h === "/banka/matatolye" || h.startsWith("/banka/matatolye/")) {
    const parts = h.slice("/banka/matatolye".length).split("/").filter(Boolean).map(decodeURIComponent);
    return openTool(() => import("./matatolye-sorular.js"), "matatolyeSorularView", ctx, parts[0] || "", parts[1] || "", parts[2] || "");
  }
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

const bootStatus = $("#bootStatus");
if (bootStatus) bootStatus.textContent = "Oturum açılıyor…";
addEventListener("hashchange", route);
fb.onAuth(() => { authReady = true; route(); });
