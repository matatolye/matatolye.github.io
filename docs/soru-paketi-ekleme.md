# MatAtölye — Merkezi Soru Paketi Ekleme Kılavuzu

Bu kılavuz, **MatAtölye Soruları** merkezi soru deposuna yeni sınıf, tema ve alt başlık paketlerinin sürdürülebilir, güvenli ve Firebase kotasını tüketmeden nasıl ekleneceğini açıklar.

---

## 1. Depolama Mimarisi

Yayımlanabilir tüm merkezi soru paketleri GitHub Pages üzerinde statik dosya olarak `soru-deposu/` altında saklanır. Merkezi soru görselleri ve çözüm metinleri **Firebase Firestore veya Firebase Storage içine kaydedilmez**.

```text
soru-deposu/
  katalog.json
  10/
    sayilar/
      asal-carpanlar-ve-bolenler/
        index.json
        sorular/
          MAT-10-SAY-ASAL-T01-S01.webp
        cozumler/
          cozumler.json
      ebob-ekok/
        index.json
        sorular/
        cozumler/
      bolunebilme/
        index.json
        sorular/
        cozumler/
```

- **`katalog.json`**: Yalnızca sınıflar, paket üst verileri, alt başlık yolları ve sürüm bilgilerini tutar. Soru kayıtları bu dosyaya yazılmaz.
- **`index.json`**: Seçilen alt başlığın hafif soru listesidir. `cozum` ve `dogruCevap` alanlarını içermez; böylece öğretmen soru gezerken gereksiz veri indirilmez.
- **`cozumler/cozumler.json`**: Soru kimliği (`id`) anahtarlı çözüm ve doğru cevap haritasıdır. Yalnızca öğretmen modalda **Doğru Cevabı Göster** veya **Ayrıntılı Çözümü Göster** dediğinde tembel yüklenir.
- **Dosya yolları**: Tüm klasör adları küçük harf ASCII karakterlerle oluşturulur; arayüzdeki Türkçe başlıklar `konular.js` (TYMM) üzerinden gelir.

---

## 2. Soru Paketi Şeması

Gelen kaynak paket (`MatAtolye_<Sinif>_<Tema>_<Adet>Soru_v<Surum>.zip`) içinde en az şu dosyalar bulunur:

- `icerik.json` (`paketMeta` ve `sorular`)
- `Sorular-WebP.zip` (veya `sorular/` klasörü altında her soru için `<id>.webp`)

### `paketMeta` zorunlu alanları

- `paketAdi`: Benzersiz paket adı (örn. `MatAtolye_10_Sayilar_185Soru_v1`)
- `sinif`: `9`, `10`, `11` veya `12`
- `tema`: `konular.js` içindeki TYMM tema adı
- `statu`: Yayımlanabilir paketler için `"published"`, özel geliştirme paketleri için `"private_reference"`
- `yayimlanabilir`: Açık depoya aktarım için kesinlikle `true` olmalıdır (`false` olan paketler reddedilir)
- `surum`: Paket sürüm numarası (`1`, `2`, ...)

### Her soru kaydındaki 17 alan

`id`, `sinif`, `tema`, `altBaslik`, `ogrenmeCiktisi`, `ogrenmeCiktisiKodu`, `testKodu`, `soruNo`, `zorluk`, `soruTuru`, `dogruCevap`, `soruGorseli`, `soruPdfSayfa`, `soruKoordinatlari`, `cozumPdfSayfa`, `cozum`, `surum`

Kurallar:
- `id` değeri kalıcıdır ve sonradan değiştirilmez (örn. `MAT-10-SAY-ASAL-T01-S01`).
- `zorluk` alanı yalnızca `kolay`, `orta` veya `zor` olabilir. Hiçbir yerde renk adları (`Sarı`, `Mavi`, `Pembe`) kullanılmaz.
- WebP görselleri doğrudan paketten kopyalanır; PDF'ten yeniden kırpma veya yeniden sıkıştırma yapılmaz.
- Çözüm metinlerindeki matematiksel ifadeler `$...$` veya `$$...$$` sınırlayıcılarıyla yazılır; para birimi dolar işareti `\$` şeklinde kaçışlanır.

---

## 3. CLI Doğrulama ve Aktarım Adımları

Web arayüzünde paket yükleme ekranı bulunmaz; aktarım yalnızca geliştirici komut satırı aracı (`scripts/paket-donustur.mjs`) ile yapılır.

### 3.1. Yalnızca doğrulama (dosya yazmadan)

```bash
node scripts/paket-donustur.mjs \
  --girdi ./paketler/MatAtolye_10_Sayilar_v1.zip \
  --sadece-dogrula
```

Araç şu kontrolleri otomatik olarak çalıştırır:
1. JSON şeması ve 17 alanın eksiksizliği
2. Tüm soru `id` değerlerinin benzersizliği ve ASCII biçimi
3. Zorluk seviyelerinin yalnızca `kolay / orta / zor` olması
4. `konular.js` (TYMM) ile sınıf/tema/alt başlık ve öğrenme çıktısı kodu eşleşmesi
5. Her soruya ait WebP dosyasının varlığı ve geçerli `RIFF...WEBP` dosya başlığı
6. Çoktan seçmeli sorularda geçerli doğru cevap (`A–E`)
7. Çözüm metinlerinde dengeli `$` / `$$` LaTeX sınırlayıcıları (`\$` kaçışı korunarak)

### 3.2. Yayımlanabilir paketi açık depoya aktarma

`paketMeta.yayimlanabilir === true` ve `statu !== "private_reference"` onaylı bir paket için:

```bash
node scripts/paket-donustur.mjs \
  --girdi ./paketler/MatAtolye_10_Sayilar_Yayin_v1.zip \
  --hedef soru-deposu
```

### 3.3. `private_reference` paketi yalnızca özel yerel ortamda test etme

`yayimlanabilir: false` veya `statu: "private_reference"` paketler `soru-deposu/` klasörüne **kesinlikle yazılamaz** (`--ozel-izin` verilse dahi araç işlemi durdurur). Yerel entegrasyon testi yalnızca `.gitignore` ile korunan `private-deposu/` klasörüne yapılabilir:

```bash
node scripts/paket-donustur.mjs \
  --girdi ./yerel/MatAtolye_10_Sayilar_185Soru_v1.zip \
  --hedef private-deposu \
  --ozel-izin
```

---

## 4. Sürüm Güncelleme Kuralları

- Bir sorunun görseli, doğru cevabı veya çözüm metni düzeltildiğinde mevcut `id` korunur ve `--surum-artir` seçeneği ile o sorunun `surum` numarası artırılır.
- Görsel URL'leri `soru-depo.js` tarafından `?v=<surum>` parametresiyle çağrıldığından tarayıcı önbelleği temiz bir şekilde güncellenir.
- Kayıtlı test ve ödevler soru görselini kopyalamak yerine kalıcı `id` ve `surum` referansını tuttuğu için eski çalışmalar bozulmaz.

---

## 5. Yayın Öncesi Güvenlik Kontrol Listesi

1. `git status` çıktısında `private-deposu/`, `.aistudio/` veya `public/assets/aistudio/` dosyalarının izlenmediğini doğrulayın.
2. `soru-deposu/katalog.json` içinde `yayimlanabilir: false` veya `private_reference` kaydı bulunmadığını kontrol edin.
3. `npm run build && npm run lint` komutlarının hatasız geçtiğini doğrulayın.
