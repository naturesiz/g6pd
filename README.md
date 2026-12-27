# G6PD Kontrol

G6PD eksikliği olan kişiler için iPhone ve iPad'de çalışan etiket kontrol uygulaması.
Ürünün içindekiler yazısının fotoğrafını okur ve [listeyle](data/g6pd_liste.json) karşılaştırır.
Kurulunca internetsiz çalışır, fotoğraflar cihazdan çıkmaz.

> Bu uygulama tıbbi cihaz değildir. Liste henüz bir doktor tarafından gözden geçirilmedi.

## iPhone veya iPad'e kurma

1. Uygulamanın adresini Safari'de aç.
2. Paylaş düğmesine, sonra **Ana Ekrana Ekle**'ye dokun.
3. İnternet varken bir kez aç ve bir fotoğraf dene. Okuma dosyaları (yaklaşık 12 MB) o sırada iner.

## Sonuçlar

| Sonuç | Ne zaman |
| --- | --- |
| Tehlikeli, kullanma | Listede KAÇIN düzeyinde bir madde bulundu |
| Dur, önce ailene sor | SOR düzeyinde ya da KAÇIN maddesine benzeyen bir ad bulundu, veya ilacın etkin maddesi listede yok |
| Yazı okunamadı | Fotoğraf ya da içindekiler bölümü güvenle okunamadı |
| Kontrol bitmedi | İçindekiler bölümü görülmedi ya da tamamının çekildiği onaylanmadı |
| Listede yasaklı madde bulunmadı | Bölümün tamamı okundu, riskli madde çıkmadı |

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

## Geliştirme

```sh
npm install
npm run dev
npm test
npm run build
```
