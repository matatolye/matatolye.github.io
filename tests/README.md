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
