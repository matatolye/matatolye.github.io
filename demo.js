// MatAtölye · Tanıtım sayfası ve kayıt gerektirmeyen etkileşimli demo modu

const DEMO_QUESTIONS = [
  {
    id: "q1",
    grade: 6,
    topic: "6. Sınıf · Kesirler",
    level: "Kolay",
    stem: "Bir su deposunun 2/5’i doludur. Depoya 18 litre daha su eklendiğinde deponun yarısı dolmuş oluyor. Buna göre deponun tamamı kaç litre su alır?",
    choices: ["A) 120", "B) 150", "C) 180", "D) 200"],
    answer: "C",
    solution: "1/2 − 2/5 = 1/10’u 18 litre ise tamamı 18 × 10 = 180 litredir."
  },
  {
    id: "q2",
    grade: 7,
    topic: "7. Sınıf · Yüzdeler",
    level: "Orta",
    stem: "Etiket fiyatı 450 TL olan bir kitap setine önce %20 indirim, ardından indirimli fiyat üzerinden %10 ek indirim yapılıyor. Setin son satış fiyatı kaç TL olur?",
    choices: ["A) 315", "B) 324", "C) 330", "D) 340"],
    answer: "B",
    solution: "450 × 0,80 = 360 TL; 360 × 0,90 = 324 TL."
  },
  {
    id: "q3",
    grade: 7,
    topic: "7. Sınıf · Denklemler",
    level: "Kolay",
    stem: "3(x − 4) + 5 = 2x + 7 denklemini sağlayan x değeri aşağıdakilerden hangisidir?",
    choices: ["A) 10", "B) 12", "C) 14", "D) 16"],
    answer: "C",
    solution: "3x − 12 + 5 = 2x + 7 ⇒ 3x − 7 = 2x + 7 ⇒ x = 14."
  },
  {
    id: "q4",
    grade: 8,
    topic: "8. Sınıf · Üslü İfadeler",
    level: "Orta",
    stem: "(8⁴ · 4³) / 2¹⁵ işleminin sonucu aşağıdakilerden hangisine eşittir?",
    choices: ["A) 2", "B) 4", "C) 8", "D) 16"],
    answer: "C",
    solution: "8⁴ = 2¹², 4³ = 2⁶; 2¹⁸ / 2¹⁵ = 2³ = 8."
  },
  {
    id: "q5",
    grade: 8,
    topic: "8. Sınıf · Pisagor Bağıntısı",
    level: "Orta",
    stem: "Dik kenar uzunlukları 9 cm ve 12 cm olan bir dik üçgenin hipotenüs uzunluğu kaç santimetredir?",
    choices: ["A) 13", "B) 15", "C) 17", "D) 18"],
    answer: "B",
    solution: "9² + 12² = 81 + 144 = 225 ⇒ √225 = 15 cm."
  },
  {
    id: "q6",
    grade: 5,
    topic: "5. Sınıf · Açılar",
    level: "Kolay",
    stem: "İki iç açısının ölçüleri 48° ve 67° olan bir üçgenin üçüncü iç açısının ölçüsü kaç derecedir?",
    choices: ["A) 55°", "B) 65°", "C) 75°", "D) 85°"],
    answer: "B",
    solution: "180° − (48° + 67°) = 180° − 115° = 65°."
  }
];

const DEMO_TF_ITEMS = [
  {
    stmt: "En küçük asal sayı 1’dir.",
    truth: false,
    note: "1 asal sayı değildir; en küçük asal sayı 2’dir."
  },
  {
    stmt: "Bir tam sayının sıfırıncı kuvveti (0⁰ hariç) daima 1’e eşittir.",
    truth: true,
    note: "Sıfırdan farklı her a gerçek sayısı için a⁰ = 1’dir."
  },
  {
    stmt: "Kenar uzunlukları 5 cm, 12 cm ve 13 cm olan üçgen bir dik üçgendir.",
    truth: true,
    note: "5² + 12² = 25 + 144 = 169 = 13² sağlandığı için dik üçgendir."
  },
  {
    stmt: "İki negatif tam sayının çarpımı her zaman negatif olur.",
    truth: false,
    note: "Aynı işaretli iki tam sayının çarpımı pozitiftir."
  },
  {
    stmt: "Bir sayının %25’i o sayının çeyreğine (1/4’üne) eşittir.",
    truth: true,
    note: "25/100 sadeleştirildiğinde 1/4 elde edilir."
  }
];

const LANDING_GAMES = [
  ["Yarışma", "QR kodla canlı yarışma başlat, sonuçları tahtada izle.", "assets/oyunlar.webp", "dy"],
  ["Jeopardy", "Kategori ve puan tablosuyla takım yarışması yap.", "assets/jeopardy.svg", "test"],
  ["Eşleştirme", "İşlemleri doğru sonuçlarıyla sürükle-bırak eşleştir.", "assets/eslestirme.svg", "dy"],
  ["Hafıza", "Aynı ifadeleri veya denk kartları tahtada bul.", "assets/hafiza.svg", "dy"],
  ["Doğru mu, Yanlış mı?", "Süre dolmadan sınıfça hızlı karar ver.", "assets/kaydirma.svg", "dy"],
  ["Çarkıfelek", "Rastgele öğrenci ve soru seç, tempoyu yükselt.", "assets/compass.svg", "cark"],
  ["Kim Milyoner?", "Ödül merdiveni ve 3 jokerle adım adım ilerle.", "assets/oyunlar.webp", "cark"],
  ["Çıkış Bileti", "Ders sonu 3–5 soruluk hızlı kazanım kontrolü yap.", "assets/test.webp", "test"]
];

/* ====================== TANITIM SAYFASI ====================== */
export function landingView(ctx) {
  const { view, E } = ctx;
  document.body.classList.add("landing-page");

  view.innerHTML = `<div class="lp-shell">
    <header class="lp-bar">
      <a href="#/" class="lp-brand" aria-label="MatAtölye ana sayfa">
        <img src="assets/logo.svg" alt="MatAtölye">
      </a>
      <nav class="lp-nav" aria-label="Sayfa bölümleri">
        <a href="#lp-araclar" data-jump="lp-araclar">Araçlar</a>
        <a href="#lp-oyunlar" data-jump="lp-oyunlar">Sınıf oyunları</a>
        <a href="#lp-nasil" data-jump="lp-nasil">Nasıl çalışır?</a>
        <a href="#/giris">Öğretmen girişi</a>
      </nav>
      <div class="lp-bar-cta">
        <a class="lp-btn primary" href="#/demo">Demoyu dene</a>
      </div>
    </header>

    <section class="lp-hero" aria-labelledby="lp-hero-title">
      <div class="lp-hero-copy">
        <p class="lp-meta">Matematik öğretmenleri için ücretsiz çalışma alanı · 5–8. sınıf · Hesapsız öğrenci katılımı</p>
        <h1 id="lp-hero-title">Dersini hazırla, tahtada oynat, tek yerden yönet.</h1>
        <p class="lp-lead">PDF’ten soru kesip kişisel soru bankanı oluştur, A/B kitapçıklı A4 test ve dijital ödev hazırla; öğrencilerin hesap açmadan QR kodla yarışmalara ve canlı derse katılsın.</p>
        <div class="lp-actions">
          <a class="lp-btn primary lg" href="#/demo">Demoyu dene</a>
          <a class="lp-btn outline lg" href="#/giris">Öğretmen girişi</a>
          <a class="lp-text-link" href="#/kayit">Ücretsiz kayıt ol →</a>
        </div>
        <dl class="lp-facts">
          <div>
            <dt>Cihaz içi PDF kesimi</dt>
            <dd>PDF dosyaları sunucuya yüklenmez, yalnızca kestiğin sorular bankana kaydedilir.</dd>
          </div>
          <div>
            <dt>Öğrenciler için sıfır kayıt</dt>
            <dd>Ödev, yarışma ve canlı dersler tek bağlantı ya da QR kodla açılır.</dd>
          </div>
          <div>
            <dt>Okul ağlarıyla uyumlu</dt>
            <dd>Akıllı tahta, tablet ve telefonlarda kurulumsuz tarayıcı üzerinden çalışır.</dd>
          </div>
        </dl>
      </div>

      <div class="lp-showcase" aria-label="Çalışma alanı önizlemesi">
        <div class="lp-showcase-head">
          <span>Öğretmen çalışma masası</span>
          <span>Önizlemek için bir araca tıkla</span>
        </div>
        <div class="lp-showcase-grid">
          <a class="lp-stage-tile" href="#/demo/test">
            <img src="assets/kes.webp" alt="">
            <div>
              <strong>Kesme aracı ve banka</strong>
              <span>PDF’ten kes, konu koduyla kaydet</span>
            </div>
          </a>
          <a class="lp-stage-tile" href="#/demo/test">
            <img src="assets/test.webp" alt="">
            <div>
              <strong>A4 test ve cevap anahtarı</strong>
              <span>Tek tıkla A/B kitapçık PDF</span>
            </div>
          </a>
          <a class="lp-stage-tile" href="#/demo/cark">
            <img src="assets/oyunlar.webp" alt="">
            <div>
              <strong>8 sınıf içi oyun</strong>
              <span>Çarkıfelek, Jeopardy, Milyoner</span>
            </div>
          </a>
          <a class="lp-stage-tile" href="#/demo/tahta">
            <img src="assets/banka.webp" alt="">
            <div>
              <strong>Akıllı tahta ve sınıflar</strong>
              <span>Kronometre, çizim, bulut sınıflar</span>
            </div>
          </a>
        </div>
      </div>
    </section>

    <section class="lp-section" id="lp-araclar" aria-labelledby="lp-araclar-title">
      <div class="lp-section-head">
        <h2 id="lp-araclar-title">Ders öncesi hazırlıktan ders sonu değerlendirmeye dört temel adım</h2>
        <p>Dağınık araçlar arasında geçiş yapmadan, matematik dersinin tüm akışını tek çalışma masasında topla.</p>
      </div>
      <div class="lp-bento">
        <article class="lp-cap wide">
          <span class="lp-num">01</span>
          <h3>PDF’ten soru kes ve kişisel soru bankanı kur</h3>
          <p>Elindeki PDF kaynaklarını doğrudan tarayıcıda aç, soruları tek ya da iki sütundan parçalı olarak kes. 5–8. sınıf konu dizini ve zorluk seviyesiyle etiketle; tüm cihazlarından aynı bankaya ulaş.</p>
        </article>
        <article class="lp-cap">
          <span class="lp-num">02</span>
          <h3>A4 test ve dijital ödev</h3>
          <p>Seçtiğin soruları 1 veya 2 sütunlu A4 sayfalara otomatik yerleştir, A/B kitapçık ve cevap anahtarı PDF’i indir ya da süreli çevrimiçi ödev bağlantısı paylaş.</p>
        </article>
        <article class="lp-cap">
          <span class="lp-num">03</span>
          <h3>Bulutla eşzamanlı sınıflar ve hata defteri</h3>
          <p>Sınıf listelerini bir kez kaydet; evdeki bilgisayarından ve okul akıllı tahtasından eriş. Oyunlarda zorlanılan soruları Hata Defterinde toplayıp konu yoğunluğunu gör.</p>
        </article>
        <article class="lp-cap wide">
          <span class="lp-num">04</span>
          <h3>QR dosya al, tahtaya yansıt ve canlı ders</h3>
          <p>Telefonundaki çalışma kağıdını QR kodla saniyeler içinde akıllı tahtaya gönder, ekranını yansıt veya ortak çizim tahtalı canlı ders odası aç. Tüm araçlar akıllı tahtada tek dokunuşla erişilebilecek şekilde tasarlandı.</p>
        </article>
      </div>
    </section>

    <section class="lp-section lp-games-band" id="lp-oyunlar" aria-labelledby="lp-oyunlar-title">
      <div class="lp-section-head row-head">
        <div>
          <h2 id="lp-oyunlar-title">Akıllı tahta için 8 hazır sınıf oyunu</h2>
          <p>Kendi soru bankandan saniyeler içinde oyun kur, sınıfta tam ekran tahta modunda oynat.</p>
        </div>
        <a class="lp-btn outline" href="#/demo/dy">Oyun demosunu aç</a>
      </div>
      <div class="lp-games-grid">
        ${LANDING_GAMES.map(([title, desc, img, tab]) => `
          <a class="lp-game-card" href="#/demo/${tab}">
            <img src="${E(img)}" alt="">
            <div>
              <h3>${E(title)}</h3>
              <p>${E(desc)}</p>
            </div>
          </a>`).join("")}
      </div>
    </section>

    <section class="lp-section" id="lp-nasil" aria-labelledby="lp-nasil-title">
      <div class="lp-section-head">
        <h2 id="lp-nasil-title">Üç adımda kullanmaya başla</h2>
        <p>Öğretmen hesapları e-posta doğrulaması ve yönetici onayı ile açılır; onay beklerken demoyu dilediğin gibi deneyebilirsin.</p>
      </div>
      <ol class="lp-steps">
        <li>
          <span class="lp-step-idx">1</span>
          <h3>Demoyu incele veya kayıt ol</h3>
          <p>Kayıt olmadan önce etkileşimli demo ile test oluşturucu, çarkıfelek, oyun ve tahta araçlarını hemen dene.</p>
        </li>
        <li>
          <span class="lp-step-idx">2</span>
          <h3>Kendi sorularını ve sınıflarını ekle</h3>
          <p>Hesabın onaylandığında PDF’lerden soru kes, sınıflarını oluştur; verilerin tüm cihazlarında hazır olsun.</p>
        </li>
        <li>
          <span class="lp-step-idx">3</span>
          <h3>Sınıfta QR ile anında başlat</h3>
          <p>Akıllı tahtada oyunu, testi ya da canlı dersi aç; öğrencilerin hesap açmadan saniyeler içinde katılsın.</p>
        </li>
      </ol>

      <div class="lp-final-cta">
        <div>
          <h2>Kayıt beklemeden şimdi göz at</h2>
          <p>Örnek matematik sorularıyla A4 test, Çarkıfelek, Doğru/Yanlış oyunu ve akıllı tahta araçlarını hemen test et.</p>
        </div>
        <div class="lp-actions">
          <a class="lp-btn primary lg" href="#/demo">Demoyu başlat</a>
          <a class="lp-btn light-outline lg" href="#/kayit">Öğretmen kaydı</a>
        </div>
      </div>
    </section>

    <footer class="lp-footer">
      <div class="lp-footer-brand">
        <img src="assets/mark.svg" alt="">
        <span>MatAtölye</span>
      </div>
      <div class="lp-footer-links">
        <a href="#/demo">Demo</a>
        <a href="#/giris">Öğretmen girişi</a>
        <a href="#/kayit">Kayıt ol</a>
        <a href="#/kvkk">Aydınlatma metni</a>
      </div>
    </footer>
  </div>`;

  view.querySelectorAll("[data-jump]").forEach(a => {
    a.onclick = e => {
      e.preventDefault();
      document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  });
}

/* ====================== ETKİLEŞİMLİ DEMO MODU ====================== */
export function demoView(ctx, rawTab = "test") {
  const { view, E, toast, current } = ctx;
  document.body.classList.add("demo-page");

  const validTabs = ["test", "cark", "dy", "tahta"];
  let activeTab = validTabs.includes(rawTab) ? rawTab : "test";

  // Demo state (yalnızca bellek içi)
  let gradeFilter = "all";
  let selectedIds = new Set(["q1", "q2", "q3", "q5"]);
  let cols = 2;
  let showKey = true;

  let wheelNames = ["Zeynep", "Kerem", "Elif", "Yusuf", "Defne", "Emir", "Mira", "Arda"];
  let wheelAngle = 0;
  let wheelSpinning = false;
  let wheelWinner = null;
  let wheelQuestion = null;
  let wheelReveal = false;
  let demoMistakes = 0;

  let tfIdx = 0;
  let tfScore = 0;
  let tfAnswered = null;
  let tfDone = false;

  let timerSec = 180;
  let timerRunning = false;
  let timerHandle = null;

  function cleanup() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
      timerRunning = false;
    }
  }

  function renderShell() {
    cleanup();
    view.innerHTML = `<div class="dm-shell">
      <header class="lp-bar dm-bar">
        <a href="#/" class="lp-brand" aria-label="MatAtölye tanıtım sayfası">
          <img src="assets/logo.svg" alt="MatAtölye">
        </a>
        <div class="dm-banner-text">Önizleme modu · Örnek sorularla çalışır, veriler kaydedilmez</div>
        <div class="dm-bar-actions">
          <a class="lp-btn outline sm" href="#/giris">Giriş yap</a>
          <a class="lp-btn primary sm" href="#/kayit">Kayıt ol</a>
        </div>
      </header>

      <div class="dm-main">
        <div class="dm-head">
          <div>
            <h1>Etkileşimli MatAtölye Demosu</h1>
            <p>Aşağıdaki dört aracı kayıt olmadan doğrudan deneyebilirsin.</p>
          </div>
          <div class="dm-tabs" role="tablist" aria-label="Demo araçları">
            <button type="button" role="tab" data-tab="test" aria-selected="${activeTab === "test"}" class="${activeTab === "test" ? "is-on" : ""}">A4 Test Oluşturucu</button>
            <button type="button" role="tab" data-tab="cark" aria-selected="${activeTab === "cark"}" class="${activeTab === "cark" ? "is-on" : ""}">Çarkıfelek</button>
            <button type="button" role="tab" data-tab="dy" aria-selected="${activeTab === "dy"}" class="${activeTab === "dy" ? "is-on" : ""}">Doğru mu, Yanlış mı?</button>
            <button type="button" role="tab" data-tab="tahta" aria-selected="${activeTab === "tahta"}" class="${activeTab === "tahta" ? "is-on" : ""}">Tahta Araçları</button>
          </div>
        </div>
        <div id="dmStage" class="dm-stage"></div>
      </div>
    </div>`;

    view.querySelectorAll("[data-tab]").forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        const nextHash = `#/demo/${activeTab}`;
        if (location.hash !== nextHash) history.replaceState(null, "", nextHash);
        renderShell();
      };
    });

    const stage = view.querySelector("#dmStage");
    if (activeTab === "test") renderTestDemo(stage);
    else if (activeTab === "cark") renderWheelDemo(stage);
    else if (activeTab === "dy") renderTfDemo(stage);
    else renderBoardDemo(stage);
  }

  /* 1) A4 Test Oluşturucu Demosu */
  function renderTestDemo(stage) {
    const filtered = DEMO_QUESTIONS.filter(q => {
      if (gradeFilter === "56") return q.grade === 5 || q.grade === 6;
      if (gradeFilter === "7") return q.grade === 7;
      if (gradeFilter === "8") return q.grade === 8;
      return true;
    });
    const picked = DEMO_QUESTIONS.filter(q => selectedIds.has(q.id));
    const bOrder = picked.length > 1 ? [...picked.slice(1), picked[0]] : picked;

    stage.innerHTML = `<div class="dm-split">
      <section class="dm-panel">
        <div class="dm-panel-head">
          <h2>Örnek soru bankası</h2>
          <div class="dm-seg" role="group" aria-label="Sınıf filtresi">
            <button type="button" data-gf="all" class="${gradeFilter === "all" ? "is-on" : ""}">Tümü</button>
            <button type="button" data-gf="56" class="${gradeFilter === "56" ? "is-on" : ""}">5–6. Sınıf</button>
            <button type="button" data-gf="7" class="${gradeFilter === "7" ? "is-on" : ""}">7. Sınıf</button>
            <button type="button" data-gf="8" class="${gradeFilter === "8" ? "is-on" : ""}">8. Sınıf</button>
          </div>
        </div>
        <p class="dm-sub">Sorulara tıklayarak sağdaki A4 çalışma kağıdına ekle veya çıkar.</p>
        <div class="dm-q-list">
          ${filtered.map(q => {
            const on = selectedIds.has(q.id);
            return `<button type="button" class="dm-q-card ${on ? "is-picked" : ""}" data-qid="${E(q.id)}">
              <div class="dm-q-meta">
                <span>${E(q.topic)} · ${E(q.level)}</span>
                <strong>${on ? "Testte ✓" : "+ Teste ekle"}</strong>
              </div>
              <p>${E(q.stem)}</p>
              <div class="dm-q-choices">${q.choices.map(c => `<span>${E(c)}</span>`).join("")}</div>
            </button>`;
          }).join("")}
        </div>
      </section>

      <section class="dm-panel dm-sheet-wrap">
        <div class="dm-panel-head">
          <h2>Canlı A4 test önizlemesi (${picked.length} soru)</h2>
          <div class="dm-controls">
            <div class="dm-seg" role="group" aria-label="Sütun düzeni">
              <button type="button" data-cols="1" class="${cols === 1 ? "is-on" : ""}">1 Sütun</button>
              <button type="button" data-cols="2" class="${cols === 2 ? "is-on" : ""}">2 Sütun</button>
            </div>
            <button type="button" class="lp-btn outline sm" id="dmToggleKey">${showKey ? "Anahtarı gizle" : "A/B anahtarı"}</button>
          </div>
        </div>
        <div class="dm-a4">
          <div class="dm-a4-head">
            <div>
              <strong>MATEMATİK ÇALIŞMA TESTİ · A KİTAPÇIĞI</strong>
              <span>Ad Soyad: ......................................... · Sınıf: .........</span>
            </div>
            <span>${picked.length} Soru</span>
          </div>
          ${picked.length === 0
            ? `<p class="dm-a4-empty">Soldaki listeden en az bir soru seçerek A4 yerleşimini gör.</p>`
            : `<ol class="dm-a4-grid cols-${cols}">
                ${picked.map((q, idx) => `<li>
                  <div class="dm-a4-q"><b>${idx + 1}.</b> ${E(q.stem)}</div>
                  <div class="dm-a4-ch">${q.choices.map(c => `<span>${E(c)}</span>`).join("")}</div>
                </li>`).join("")}
              </ol>`}
          ${showKey && picked.length ? `<div class="dm-a4-key">
            <div><b>A Kitapçığı:</b> ${picked.map((q, i) => `${i + 1}-${q.answer}`).join("  ·  ")}</div>
            <div><b>B Kitapçığı:</b> ${bOrder.map((q, i) => `${i + 1}-${q.answer}`).join("  ·  ")}</div>
          </div>` : ""}
        </div>
      </section>
    </div>`;

    stage.querySelectorAll("[data-gf]").forEach(b => b.onclick = () => {
      gradeFilter = b.dataset.gf;
      renderTestDemo(stage);
    });
    stage.querySelectorAll("[data-qid]").forEach(b => b.onclick = () => {
      const id = b.dataset.qid;
      if (selectedIds.has(id)) selectedIds.delete(id); else selectedIds.add(id);
      renderTestDemo(stage);
    });
    stage.querySelectorAll("[data-cols]").forEach(b => b.onclick = () => {
      cols = Number(b.dataset.cols);
      renderTestDemo(stage);
    });
    stage.querySelector("#dmToggleKey").onclick = () => {
      showKey = !showKey;
      renderTestDemo(stage);
    };
  }

  /* 2) Çarkıfelek Demosu */
  function renderWheelDemo(stage) {
    stage.innerHTML = `<div class="dm-split dm-wheel-split">
      <section class="dm-panel dm-wheel-panel">
        <div class="dm-panel-head">
          <h2>Sınıf Çarkıfeleği</h2>
          <span class="dm-sub-inline">${wheelNames.length} öğrenci · Örnek 7-A</span>
        </div>
        <div class="dm-wheel-stage">
          <div class="dm-wheel-pointer" aria-hidden="true">▼</div>
          <canvas id="dmWheelCanvas" width="340" height="340" aria-label="Öğrenci çarkı"></canvas>
        </div>
        <div class="dm-wheel-actions">
          <button type="button" class="lp-btn primary lg" id="dmSpinBtn" ${wheelSpinning || wheelNames.length < 2 ? "disabled" : ""}>${wheelSpinning ? "Dönüyor…" : "Çarkı çevir"}</button>
        </div>
        <details class="dm-class-edit">
          <summary>Örnek sınıf listesini düzenle</summary>
          <textarea id="dmNamesInput" rows="4" aria-label="Öğrenci isimleri">${E(wheelNames.join("\n"))}</textarea>
          <button type="button" class="lp-btn outline sm" id="dmApplyNames">Listeyi uygula</button>
        </details>
      </section>

      <section class="dm-panel dm-wheel-result">
        <h2>Seçilen öğrenci ve soru</h2>
        ${wheelWinner && wheelQuestion ? `
          <div class="dm-winner-box">
            <span>Sıradaki öğrenci</span>
            <strong>${E(wheelWinner)}</strong>
          </div>
          <div class="dm-demo-q">
            <p class="dm-q-kicker">${E(wheelQuestion.topic)} · ${E(wheelQuestion.level)}</p>
            <p class="dm-q-text">${E(wheelQuestion.stem)}</p>
            <div class="dm-q-choices">${wheelQuestion.choices.map(c => `<span>${E(c)}</span>`).join("")}</div>
            ${wheelReveal ? `<div class="dm-solution"><strong>Doğru cevap: ${E(wheelQuestion.answer)}</strong> — ${E(wheelQuestion.solution)}</div>` : ""}
            <div class="dm-q-actions">
              <button type="button" class="lp-btn primary sm" id="dmRevealBtn">${wheelReveal ? "Çözümü gizle" : "Cevabı göster"}</button>
              <button type="button" class="lp-btn outline sm" id="dmMistakeBtn">Hata defterine ekle${demoMistakes ? ` (${demoMistakes})` : ""}</button>
            </div>
          </div>
        ` : `
          <div class="dm-empty-box">
            <p><strong>Çarkı çevir</strong> düğmesine bas; çark rastgele bir öğrenci seçip karşına örnek matematik sorusunu getirsin.</p>
          </div>
        `}
      </section>
    </div>`;

    const canvas = stage.querySelector("#dmWheelCanvas");
    const drawWheel = angle => {
      if (!canvas) return;
      const ctx2 = canvas.getContext("2d");
      const w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2, r = w / 2 - 10;
      const palette = ["#0e1a33", "#1e3a5f", "#c99200", "#2b5280", "#16294a", "#d9a404", "#325c8a", "#0f2342"];
      ctx2.clearRect(0, 0, w, h);
      const count = Math.max(1, wheelNames.length);
      const slice = (Math.PI * 2) / count;
      for (let i = 0; i < count; i++) {
        const start = angle + i * slice - Math.PI / 2;
        const end = start + slice;
        ctx2.beginPath();
        ctx2.moveTo(cx, cy);
        ctx2.arc(cx, cy, r, start, end);
        ctx2.closePath();
        ctx2.fillStyle = palette[i % palette.length];
        ctx2.fill();
        ctx2.strokeStyle = "#fffdf9";
        ctx2.lineWidth = 2;
        ctx2.stroke();

        ctx2.save();
        ctx2.translate(cx, cy);
        ctx2.rotate(start + slice / 2);
        ctx2.textAlign = "right";
        ctx2.fillStyle = "#fffdf9";
        ctx2.font = "700 15px 'Hanken Grotesk Variable', system-ui, sans-serif";
        ctx2.fillText(wheelNames[i].slice(0, 14), r - 18, 5);
        ctx2.restore();
      }
      ctx2.beginPath();
      ctx2.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx2.fillStyle = "#f2b705";
      ctx2.fill();
      ctx2.lineWidth = 4;
      ctx2.strokeStyle = "#fffdf9";
      ctx2.stroke();
    };
    drawWheel(wheelAngle);

    stage.querySelector("#dmApplyNames").onclick = () => {
      const next = stage.querySelector("#dmNamesInput").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 16);
      if (next.length < 2) return toast("En az 2 isim gir.", "err");
      wheelNames = next;
      renderWheelDemo(stage);
    };

    stage.querySelector("#dmSpinBtn").onclick = () => {
      if (wheelSpinning || wheelNames.length < 2) return;
      wheelSpinning = true;
      wheelReveal = false;
      const btn = stage.querySelector("#dmSpinBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Dönüyor…"; }
      const startAngle = wheelAngle;
      const extra = Math.PI * 2 * (4 + Math.random() * 2) + Math.random() * Math.PI * 2;
      const duration = 2200;
      const t0 = performance.now();
      const step = now => {
        if (!current()) return;
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        wheelAngle = startAngle + extra * eased;
        drawWheel(wheelAngle);
        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          wheelSpinning = false;
          const norm = (((-wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const idx = Math.floor(norm / ((Math.PI * 2) / wheelNames.length)) % wheelNames.length;
          wheelWinner = wheelNames[idx];
          wheelQuestion = DEMO_QUESTIONS[Math.floor(Math.random() * DEMO_QUESTIONS.length)];
          renderWheelDemo(stage);
        }
      };
      requestAnimationFrame(step);
    };

    const revealBtn = stage.querySelector("#dmRevealBtn");
    if (revealBtn) revealBtn.onclick = () => {
      wheelReveal = !wheelReveal;
      renderWheelDemo(stage);
    };
    const mistakeBtn = stage.querySelector("#dmMistakeBtn");
    if (mistakeBtn) mistakeBtn.onclick = () => {
      demoMistakes += 1;
      toast("Örnek soru demo Hata Defterine eklendi.");
      renderWheelDemo(stage);
    };
  }

  /* 3) Doğru mu, Yanlış mı? Demosu */
  function renderTfDemo(stage) {
    if (tfDone) {
      stage.innerHTML = `<section class="dm-panel dm-tf-card">
        <p class="dm-q-kicker">Tur tamamlandı</p>
        <h2 class="dm-tf-score">${tfScore} / ${DEMO_TF_ITEMS.length} Doğru</h2>
        <p class="dm-sub">Gerçek sınıfta bu oyunu kendi soru bankandan oluşturup akıllı tahtada tam ekran oynatabilirsin.</p>
        <div class="dm-q-actions">
          <button type="button" class="lp-btn primary" id="dmTfRestart">Tekrar oyna</button>
          <a class="lp-btn outline" href="#/kayit">Öğretmen hesabı aç</a>
        </div>
      </section>`;
      stage.querySelector("#dmTfRestart").onclick = () => {
        tfIdx = 0; tfScore = 0; tfAnswered = null; tfDone = false;
        renderTfDemo(stage);
      };
      return;
    }

    const item = DEMO_TF_ITEMS[tfIdx];
    const isCorrect = tfAnswered !== null && tfAnswered === item.truth;
    stage.innerHTML = `<section class="dm-panel dm-tf-card">
      <div class="dm-panel-head">
        <span>Soru ${tfIdx + 1} / ${DEMO_TF_ITEMS.length}</span>
        <span>Skor: ${tfScore}</span>
      </div>
      <div class="dm-tf-progress"><div style="width:${Math.round(((tfIdx + (tfAnswered !== null ? 1 : 0)) / DEMO_TF_ITEMS.length) * 100)}%"></div></div>
      <h2 class="dm-tf-stmt">${E(item.stmt)}</h2>
      <div class="dm-tf-buttons">
        <button type="button" class="dm-tf-btn is-true ${tfAnswered === true ? "is-chosen" : ""}" data-ans="true" ${tfAnswered !== null ? "disabled" : ""}>Doğru</button>
        <button type="button" class="dm-tf-btn is-false ${tfAnswered === false ? "is-chosen" : ""}" data-ans="false" ${tfAnswered !== null ? "disabled" : ""}>Yanlış</button>
      </div>
      ${tfAnswered !== null ? `
        <div class="dm-tf-feedback ${isCorrect ? "ok" : "bad"}">
          <strong>${isCorrect ? "Doğru yanıt!" : "Yanlış yanıt."}</strong> ${E(item.note)}
        </div>
        <div class="dm-q-actions">
          <button type="button" class="lp-btn primary" id="dmTfNext">${tfIdx + 1 < DEMO_TF_ITEMS.length ? "Sonraki soru →" : "Sonucu gör"}</button>
        </div>
      ` : ""}
    </section>`;

    stage.querySelectorAll("[data-ans]").forEach(b => b.onclick = () => {
      const val = b.dataset.ans === "true";
      tfAnswered = val;
      if (val === item.truth) tfScore += 1;
      renderTfDemo(stage);
    });
    const nextBtn = stage.querySelector("#dmTfNext");
    if (nextBtn) nextBtn.onclick = () => {
      if (tfIdx + 1 < DEMO_TF_ITEMS.length) {
        tfIdx += 1;
        tfAnswered = null;
      } else {
        tfDone = true;
      }
      renderTfDemo(stage);
    };
  }

  /* 4) Akıllı Tahta Araçları Demosu */
  function renderBoardDemo(stage) {
    const fmt = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
    stage.innerHTML = `<div class="dm-split dm-board-split">
      <section class="dm-panel">
        <h2>Ders kronometresi</h2>
        <p class="dm-sub">Akıllı tahtada her sayfadan tek tıkla açılabilen süreyi burada dene.</p>
        <div class="dm-clock" id="dmClock">${fmt(timerSec)}</div>
        <div class="dm-seg" style="justify-content:center;margin-bottom:14px">
          <button type="button" data-preset="60">1 dk</button>
          <button type="button" data-preset="180">3 dk</button>
          <button type="button" data-preset="300">5 dk</button>
        </div>
        <div class="dm-q-actions" style="justify-content:center">
          <button type="button" class="lp-btn primary" id="dmTimerToggle">${timerRunning ? "Duraklat" : "Başlat"}</button>
          <button type="button" class="lp-btn outline" id="dmTimerReset">Sıfırla</button>
        </div>
      </section>

      <section class="dm-panel">
        <div class="dm-panel-head">
          <h2>Kareli karalama tahtası</h2>
          <div class="dm-wb-tools">
            <button type="button" class="dm-dot is-on" data-col="#0e1a33" style="background:#0e1a33" aria-label="Lacivert kalem"></button>
            <button type="button" class="dm-dot" data-col="#c9362e" style="background:#c9362e" aria-label="Kırmızı kalem"></button>
            <button type="button" class="dm-dot" data-col="#1d63b8" style="background:#1d63b8" aria-label="Mavi kalem"></button>
            <button type="button" class="dm-dot" data-col="#c99200" style="background:#c99200" aria-label="Sarı kalem"></button>
            <button type="button" class="lp-btn outline sm" id="dmWbErase">Silgi</button>
            <button type="button" class="lp-btn outline sm" id="dmWbClear">Temizle</button>
          </div>
        </div>
        <div class="dm-wb-box">
          <canvas id="dmWbCanvas" width="760" height="360"></canvas>
        </div>
      </section>
    </div>`;

    const clockEl = stage.querySelector("#dmClock");
    const toggleBtn = stage.querySelector("#dmTimerToggle");
    const syncClock = () => { if (clockEl) clockEl.textContent = fmt(timerSec); };

    stage.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
      cleanup();
      timerSec = Number(b.dataset.preset);
      syncClock();
      if (toggleBtn) toggleBtn.textContent = "Başlat";
    });
    toggleBtn.onclick = () => {
      if (timerRunning) {
        cleanup();
        toggleBtn.textContent = "Başlat";
      } else {
        if (timerSec <= 0) timerSec = 60;
        timerRunning = true;
        toggleBtn.textContent = "Duraklat";
        timerHandle = setInterval(() => {
          if (!current()) return cleanup();
          timerSec = Math.max(0, timerSec - 1);
          syncClock();
          if (timerSec === 0) {
            cleanup();
            if (toggleBtn) toggleBtn.textContent = "Başlat";
            toast("Süre doldu!");
          }
        }, 1000);
      }
    };
    stage.querySelector("#dmTimerReset").onclick = () => {
      cleanup();
      timerSec = 180;
      syncClock();
      if (toggleBtn) toggleBtn.textContent = "Başlat";
    };

    const canvas = stage.querySelector("#dmWbCanvas");
    const ctx2 = canvas.getContext("2d");
    let penColor = "#0e1a33";
    let erasing = false;
    let drawing = false;
    let prev = null;

    const pt = e => {
      const rect = canvas.getBoundingClientRect();
      return [(e.clientX - rect.left) * (canvas.width / rect.width), (e.clientY - rect.top) * (canvas.height / rect.height)];
    };
    canvas.onpointerdown = e => {
      drawing = true;
      prev = pt(e);
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = e => {
      if (!drawing || !prev) return;
      const cur = pt(e);
      ctx2.save();
      ctx2.lineCap = "round";
      ctx2.lineJoin = "round";
      if (erasing) {
        ctx2.globalCompositeOperation = "destination-out";
        ctx2.lineWidth = 24;
      } else {
        ctx2.strokeStyle = penColor;
        ctx2.lineWidth = 3.5;
      }
      ctx2.beginPath();
      ctx2.moveTo(prev[0], prev[1]);
      ctx2.lineTo(cur[0], cur[1]);
      ctx2.stroke();
      ctx2.restore();
      prev = cur;
    };
    canvas.onpointerup = canvas.onpointercancel = () => { drawing = false; prev = null; };

    stage.querySelectorAll("[data-col]").forEach(dot => dot.onclick = () => {
      penColor = dot.dataset.col;
      erasing = false;
      stage.querySelectorAll("[data-col]").forEach(x => x.classList.toggle("is-on", x === dot));
      stage.querySelector("#dmWbErase").classList.remove("is-on");
    });
    stage.querySelector("#dmWbErase").onclick = e => {
      erasing = !erasing;
      e.currentTarget.classList.toggle("is-on", erasing);
    };
    stage.querySelector("#dmWbClear").onclick = () => ctx2.clearRect(0, 0, canvas.width, canvas.height);
  }

  renderShell();
}
