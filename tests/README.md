# MatAtölye yetki testleri

Node.js 22 veya 24 ve Java 21 ile depo kökünde çalıştırın.

```sh
npm install --no-save --package-lock=false firebase@11 @firebase/rules-unit-testing@4 firebase-tools@13.35.1
npx firebase emulators:exec --config tests/firebase.json --only firestore --project demo-mat "node tests/security.mjs"
```

Test yalnızca 127.0.0.1:8080 üzerindeki demo-mat emülatör verilerini sıfırlar.
Gerçek Firebase projesi veya kullanıcı hesabı gerekmez.

## Yayın kontrolü

Aktif ödev ve yarışmalar bittikten sonra mevcut kuralları yedekleyin. Önce
Firestore kurallarını, hemen ardından eşleşen web sürümünü yayınlayın.
Eski sekmeleri kapatıp yeniden açın. Önceki yerel ödev taslakları yeni
oturuma taşınmaz. Önceki yayımlanmış ödevler okunabilir.

İki farklı tarayıcıda öğretmen ve öğrenci olarak deneme ödevi ve yarışma
tamamlayın. Puan modunda öğretmen sonuç sayfasını açınca o ana kadarki
teslimlerin puanları yazılır. Yeni teslimler için tekrar açın. Ayrıntılı
cevaplar genel bitişten 10 saniye sonra görünür. Ağ gecikmesi için tanınan
10 saniye sunucunun teslim kabul süresine de eklenir.

Takma adlar ve anonim oturumlar kişi doğrulaması sağlamaz. Yarım kalan
yayınlar gizlenir ancak otomatik silinmez. Saklama ve silme politikasını
ayrıca belirleyin. Gerçek öğrenci verisiyle deneme yapmayın.

## Sürüm 26 işlev testleri

Node.js 22 veya 24 ile depo kökünde:

```sh
npm install --no-save --package-lock=false happy-dom@20.0.11 @napi-rs/canvas@0.1.100 pdf-lib@1.17.1
node --test tests/regression.mjs
```

Bu testler Firebase'in canlı projesine bağlanmaz. DOM ve ödev bağlantı
katmanı taklit edilir; tuval/JPEG çizimi ve PDF okuma gerçek yerel
kütüphanelerle yapılır. Kesme aracı için yapay iki sayfalı PDF motoru
kullanılır. Gerçek PDF.js, iPad Safari ve canlı Firebase davranışı ayrıca
elle doğrulanmalıdır.

Kontroller: importmap, A4 sayfa sınırları, çok sayfalı A/B anahtarı,
görsel hatası ve bellek sınırı, sayfalar arası soru parçaları, tekrar deneme
ve teslim doğrulaması. Firebase güvenlik kuralları bu sürümde değişmedi.


## Sürüm 28: ödev silme ve öneri kutusu

Önce bu sürümdeki firestore.rules dosyasını Firebase Console'da (Rules)
yayınlayın; ardından v28 web değişikliklerini yayınlayın. Eski sürüm ile
v28 kuralları uyumludur. Aktif bir ödevi silmek tüm teslimleri ve puanları
kalıcı olarak kaldırır; eski bağlantıyı tekrar kullanılmaz kılan yalnızca
sahip kimliği ve silme işaretleri tutulur. Silme yarıda kalırsa ödev
listesinde Silmeyi tamamla ile devam edilebilir. Test ve soru bankası
değişmez. Silme işlemi Firestore'da okuma/silme kotası tüketir.

Öneriler onaylı öğretmenler tarafından gönderilebilir, yalnız gönderen
ve yönetici okuyabilir, durum güncelleme ve mesaj silme yöneticidedir.
Öğretmenin doğrulanmış e-postası mesajla birlikte saklanır. Mesajlara
öğrenci kişisel bilgileri yazılmamalıdır.
