import type { Match } from './check'

const isFava = (name: string) => /bakla(?!va|giller)|\bfava\b|\bful\b|taamiya|doubanjiang/i.test(name)

const short = (text: string) => (text.length > 40 ? `${text.slice(0, 38)}…` : text)

/** Uyarının tek cümlelik nedeni */
export function whyOf({ item, brand, level, similar, term, quote }: Match): string {
  const { name } = item
  if (quote !== undefined) {
    return level === 'danger'
      ? 'Ürünün kendi yazısı, G6PD eksikliğinde kullanılmaması gerektiğini söylüyor.'
      : 'Ürünün kendi yazısı G6PD eksikliğinden söz ediyor. Doktora veya eczacıya bu cümleyi göster.'
  }
  if (similar) {
    return `Bu yazı listedeki “${term}” adına benziyor ama harfler tam tutmuyor. Paketten kontrol et.`
  }
  if (brand?.leafletForbids && level === 'danger') {
    return `${brand.name} adlı ilacın kendi kullanma talimatı, G6PD eksikliğinde kullanmayın diyor.`
  }
  const inside = brand ? `${brand.name} adlı ilacın içinde ${name} var. ` : ''
  if (level === 'danger') {
    if (item.category !== 'ilaç' && isFava(name)) {
      return `${inside}Bakla, G6PD eksikliğinde ani ve ağır kansızlığa yol açabilir.`
    }
    const kind = item.category === 'ilaç' ? 'kaçınılacak ilaçlar' : 'kaçınılacaklar'
    return `${inside}${name}, G6PD eksikliğinde ${kind} listesinde.`
  }
  return `${inside}${name} kesin yasak değil, ama G6PD eksikliğinde doktora sorulacaklar listesinde.`
}

/** Sonuç başlığının altındaki kısa açıklama: hangi kelime, hangi madde */
export function headline(matches: Match[], place = 'Etikette'): string | undefined {
  const [first, ...rest] = matches
  if (!first) return
  const { item, brand, found, similar, level } = first
  if (first.quote !== undefined) {
    const more = rest.length ? ` ${rest.length} madde daha var, hepsi aşağıda.` : ''
    return level === 'danger'
      ? `Yazıda G6PD eksikliğinde kullanılmaması gerektiği yazıyor.${more}`
      : `Yazıda G6PD eksikliğiyle ilgili bir uyarı var.${more}`
  }
  if (first.picked && brand) {
    const more = rest.length ? ` ${rest.length} madde daha var.` : ''
    return `Seçilen ilaç: ${brand.name}. İçinde listedeki ${level === 'danger' ? 'yasaklı' : 'sorulacak'} madde var: ${item.name}.${more}`
  }
  const name = brand && !similar ? brand.name : item.name.replace(/ \(.*\)$/, '')
  const seen = /^[\d ]+$/.test(found) ? `Barkod ${found}` : `${place} “${short(found)}” yazıyor`
  const list = level === 'danger' ? 'yasaklı' : 'sorulacak'
  const more = rest.length ? ` ${rest.length} ${place === 'Etikette' ? 'madde' : 'yemek'} daha var, hepsi aşağıda.` : ''
  if (similar) return `${seen}. Bu, listedeki ${name} olabilir.${more}`
  const kind = item.category === 'ilaç' ? 'ilaç' : 'madde'
  const same = found.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr')
  return `${seen}. ${same ? `Bu, listedeki ${list} bir ${kind}.` : `Bu, listedeki ${list} ${kind}: ${name}.`}${more}`
}
