# Yurt ve Yemekhane Sorun Günlüğü

KYK ve özel yurtlardaki sorunları tarihli kayda dönüştürür, tekrarları gösterir ve seçili kayıtlardan bir dilekçe veya şikâyet yazısı taslağı hazırlar.

[Tarayıcıda kullan](https://oguzhankaygin.github.io/yurt-sorun-gunlugu/)

## Kullanım

1. **Çevrimdışı kural modu.** Yurt türünü ve adını ayarla. Sorun ekle, kayıtları filtrele, haftalık sayımı ve tekrarları incele. Günlükten veya tekrar kartından kayıt seçerek taslağı kopyala, indir ya da A4 yazdır. KYK için başvuru tarihinden 30 gün sonrası adına takvim hatırlatıcısı oluşturabilirsin.
2. **Claude’da aç.** Seçili kayıtların belirli alanlarından bir istem hazırla. İstemi kendi Claude hesabında kullan. Tarayıcı panoya erişemezse istemi metin kutusundan kopyala.
3. **Claude’un yanıtını yapıştır.** JSON yanıtını doğrula. Doğrulamayı geçen paragrafı isteğe bağlı olarak taslağa ekle.

Arkadaşların günlüklerini JSON olarak dışa aktarıp paylaşabilir. Birden çok dosyayı seçerek birleştir. Dosya başına sınır 2 MB ve günlük kapasitesi 5.000 kayıttır. Aynı kimlik numaralı kayıt yeniden eklenmez.

## Gizlilik

Kayıtlar varsayılan olarak yalnızca açık sayfanın belleğinde durur. **Bu cihazda sakla** seçildiğinde günlük ve yurt ayarları tarayıcıda saklanır. **Verilerimi sil** bunları ve açık taslağı temizler. Dilekçeye girilen ad ve adres saklanmaz veya JSON dışa aktarımına ve Claude istemine eklenmez. Açıklamalara ve diğer serbest metin alanlarına kişi adı veya başka kişisel bilgi ekleme. Claude’a yapıştırdığın kayıt metinleri Claude’a gönderilir.

## Yerel çalıştırma ve test

```sh
python3 -m http.server -d docs
npm test
for file in docs/*.js docs/lib/*.js; do node --check "$file" || exit; done
```

Yerel adres [http://localhost:8000](http://localhost:8000). Testler Node.js 22 ile çalışır. Site bir kez açılıp çevrimdışı önbelleği hazır olduğunda bağlantısız kullanılabilir.

## Sınırlamalar

Bu araç hukuki danışmanlık değildir. Taslak öğrenci tarafından kontrol edilip imzalanır. Uygulama dilekçeyi iletmez ve başvurunun sonucunu izlemez. Özel yurt için yurt yönetimine şikâyet yazısı oluşturur. Ek dosya yükleme, ortak sunucu ve otomatik eşitleme bulunmaz. Claude doğrulaması, alıntı ve sayıları seçilen metinlerle karşılaştırır. Taslağın doğruluğunu göndermeden önce kontrol et.

## Gerekli bilgiler

- İsteğe bağlı: KYK yurtları için Gençlik ve Spor Bakanlığının resmî şikâyet/iletişim kanalı (doğrulanmış bağlantı). gsb.gov.tr kontrol sırasında (2026-12-01) sunucudan açılamadığı için eklenmedi; şimdilik yalnızca 3071 sayılı Kanun ve CİMER bağlantısı var.
