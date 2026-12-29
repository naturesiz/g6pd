# G6PD Kontrol

G6PD eksikliği olan kişiler için iPhone ve iPad'de çalışan etiket kontrol uygulaması.
Ürünün içindekiler yazısının fotoğrafını okur ve [listeyle](data/g6pd_liste.json) karşılaştırır.
Kurulunca internetsiz çalışır, fotoğraflar cihazdan çıkmaz.
Latin harfleri dışında Japonca, Korece ve Çince etiketleri de okur; bu dillerin dosyaları (yaklaşık 15 MB) seçilince iner.

> Bu uygulama tıbbi cihaz değildir. Liste henüz bir doktor tarafından gözden geçirilmedi.

## Uyarının nedeni ve okunma oranı

- Kırmızı ve sarı sonuçta okunan kelime, listedeki karşılığı, kısa neden ve kelimenin fotoğraftan kesilmiş resmi görünür (`src/lib/reason.ts`, `src/lib/spot.ts`).
- "Net okunan yazı" yüzdesi, okuyucunun fark ettiği kelimelerin ne kadarını güvenle okuduğudur. Hiç fark etmediği yazıyı bilemez; sonucu bu oran değil, içindekiler bölümünün denetimi belirler.

## Okuyucu ve ilaç kayıtları

- Latin harflerini PaddleOCR (PP-OCRv5) okur ve ayrı iş parçacığında çalışır (`src/lib/paddle.ts`). Fotoğraf önce küçük, sonra ayrıntılı okunur; ilaç adı ilk okumada çıkar. İçindekiler görülüp risk çıkmazsa Tesseract ikinci kez okur.
- `data/g6pd_ilaclar_tr.json`: Türkiye'de ruhsatlı 24.070 barkodun adı, etkin maddesi ve kullanma talimatının G6PD sonucu. `src/lib/drugs.ts` kutudaki iri yazıdan adayları bulur; tek sonuca kendisi karar vermez, kullanıcı seçer.
- Etkin maddesi bilinmeyen ya da talimatı taranamayan ilaç "Önce sor" olur. Hiçbir ilaca "güvenli" denmez.
- Uygulama internette arama yapmaz: kayıtlar cihazdadır, bağlantı olmadan da çalışır.

## Prospektüs

`src/lib/warning.ts`, G6PD eksikliği veya favizm geçen cümleyi bulur. Cümle "kullanmayın" diyorsa ya da "aşağıdaki durumlarda KULLANMAYINIZ" başlığının altındaysa sonuç kırmızı, yalnız söz ediyorsa sarıdır. "Hemolitik anemi" aranmaz; ilgisiz ilaçların yan etkilerinde de geçer.

## Otomatik tarama

"Otomatik tara" kamerayı uygulamanın içinde açar (`src/screens/Live.tsx`, `src/lib/live.ts`). Kayıtlı barkod, ilacın adı, etkin madde ya da içindekiler başlığı, listedeki riskli bir ad veya G6PD uyarısı görününce kareyi kendisi yakalar. Yasak madde görülürse sonuç hemen çıkar; diğer kareler ayrıntılı okunur ve yalnız o karenin kontrol edildiği söylenir. iPhone, ana ekrandan açılan uygulamada kamera iznini her açılışta yeniden sorar ([WebKit 215884](https://bugs.webkit.org/show_bug.cgi?id=215884)).

## Barkod ve menü

- `src/lib/barcode.ts` her fotoğrafta barkod ve karekod arar (zxing-wasm, cihazda çalışır). Kayıtlı ilaç yasaksa yazı beklenmeden kırmızı çıkar. Kayıtlı olmayan barkod hiçbir zaman güvenli sayılmaz.
- Menü fotoğrafında her riskli yemek ayrı gösterilir. Bulunmazsa sonuç "Garsona sor" olur ve garson kartı açılır; menüden mavi sonuç çıkmaz.

## Ana ekran ve son kontroller

- Ekrana dokunulmazsa uygulama ana ekrana döner: 2 dakika, "Tehlikeli" ve "Önce sor" sonuçlarında ve Yardım'da 5 dakika (`src/App.tsx`, `idleLimit`). Etiket okunurken beklemez, son 15 saniyede haber verir.
- Son 10 kontrol yalnız cihazda saklanır (`src/lib/history.ts`). Sonuç değil okunan yazı tutulur; liste güncellenince eski kontrollerin sonucu da yenilenir.

## iPhone veya iPad'e kurma

1. Uygulamanın adresini Safari'de aç.
2. Paylaş düğmesine, sonra **Ana Ekrana Ekle**'ye dokun.
3. İnternet varken bir kez aç ve bir fotoğraf dene. Okuma dosyaları (yaklaşık 45 MB) o sırada iner.

## Sonuçlar

| Sonuç | Ne zaman |
| --- | --- |
| Tehlikeli, kullanma | Listede KAÇIN düzeyinde bir madde bulundu |
| Dur, önce ailene sor | SOR düzeyinde ya da KAÇIN maddesine benzeyen bir ad bulundu, veya ilacın etkin maddesi listede yok |
| Yazı okunamadı | Fotoğraf ya da içindekiler bölümü güvenle okunamadı |
| Kontrol bitmedi | İçindekiler bölümü görülmedi ya da tamamının çekildiği onaylanmadı |
| Listede yasaklı madde bulunmadı | Bölümün tamamı okundu, riskli madde çıkmadı |

Japonca, Korece ve Çince fotoğraflarda okuyucu bazı harfleri sessizce atlayabildiği için
"Listede yasaklı madde bulunmadı" sonucu verilmez; en iyi sonuç "Kontrol bitmedi" olur.

Uygulama bir ürüne hiçbir zaman "kesin güvenli" demez. Ebeveyn, doktorun izin verdiği SOR düzeyindeki
maddeleri 4 rakamlı şifreyle o cihazda onaylayabilir. KAÇIN düzeyi onaylanamaz.

## Listeyi güncelleme

- `data/g6pd_liste.json`: ana liste. Yenisiyle değiştirmek yeterlidir.
- `data/ek_terimler.json`: gerçek etiketlerde rastlanan, ana listede olmayan adlar.

`npm test` listedeki her adın bulunabildiğini kontrol eder. Liste, Türkiye'de satılan ilaç markalarını ve barkodlarını da içerir; markalar gıda etiketinde aranmaz.

## Bakla görselleri

Görselleri `src/assets/foods` klasörüne şu adlarla koy (jpg, png veya webp):
`taze-bakla`, `ic-bakla`, `kuru-bakla`, `kavrulmus-bakla`, `zeytinyagli-bakla`, `baklali-enginar`,
`fava`, `bakla-corbasi`, `ful-medames`, `falafel`. Hazır istek metinleri: [docs/gorseller.md](docs/gorseller.md).

## Kullanılan açık kaynaklar

Tesseract.js (Apache-2.0), PaddleOCR PP-OCRv5 modelleri (Apache-2.0), eSearch-OCR (Apache-2.0),
ONNX Runtime Web (MIT).

## Geliştirme

```sh
npm install
npm run dev
npm test
npm run build
```
