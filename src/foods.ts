/**
 * Bakla görselleri. Dosyayı src/assets/foods klasörüne aynı adla koymak yeterlidir
 * (taze-bakla.jpg gibi; jpg, png veya webp). Görsel yoksa çizim gösterilir.
 */
const files = import.meta.glob<string>('./assets/foods/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
})

const photo = (slug: string) =>
  Object.entries(files).find(([path]) => path.split('/').at(-1)!.replace(/\.\w+$/, '') === slug)?.[1]

export const foods = [
  { slug: 'taze-bakla', name: 'Taze bakla', about: 'Kalın, yeşil, tüylü kabuklu. İçinde iri yassı taneler olur.' },
  { slug: 'ic-bakla', name: 'İç bakla', about: 'Kabuğundan çıkarılmış yeşil taneler. Bezelyeden çok daha iri ve yassıdır.' },
  { slug: 'kuru-bakla', name: 'Kuru bakla', about: 'Kahverengi ya da bej, iri, yassı ve sert taneler.' },
  { slug: 'kavrulmus-bakla', name: 'Kavrulmuş bakla', about: 'Karışık kuruyemiş paketlerinde de olabilir.' },
  { slug: 'zeytinyagli-bakla', name: 'Zeytinyağlı bakla', about: 'Kabuklu bakla, dereotu ve yoğurtla sunulur.' },
  { slug: 'baklali-enginar', name: 'Baklalı enginar', about: 'Enginarın ortasına iç bakla konur. Bezelyeli olanla karışabilir.' },
  { slug: 'fava', name: 'Fava', about: 'Sarı ya da bej ezme. Kare kesilir, üstünde dereotu ve soğan olur.' },
  { slug: 'bakla-corbasi', name: 'Bakla çorbası', about: 'Açık renkli koyu çorba. Mercimek çorbasına benzeyebilir.' },
  { slug: 'ful-medames', name: 'Ful medames', about: 'Mısır ve Arap mutfağının bakla yemeği. Kahverengi, sulu, limonlu.' },
  { slug: 'falafel', name: 'Falafel', about: 'Nohutla da baklayla da yapılır. Sormadan yeme.' },
].map((f) => ({ ...f, photo: photo(f.slug) }))
