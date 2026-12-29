import type { Level } from './list'
import { editDistance, plain, skeleton, tokenize } from './normalize'

export interface RawDrugs {
  version: string
  source_date: string
  ingredients: string[]
  url_prefix: string
  /** Ad, barkodlar, etkin madde sıra numaraları, hüküm, madde kimlikleri, talimat, bağlantı */
  drugs: [string, string[], number[], 3 | 2 | 1 | 0 | null, string[], 0 | 1 | 2 | 3, string][]
}

/** Türkiye'de ruhsatlı ilaçlar listesindeki bir ürün */
export interface Drug {
  name: string
  barcodes: string[]
  ingredients: string[]
  /** none: etkin maddesi listedeki riskli maddelerle eşleşmedi. unknown: içeriği bilinmiyor. İkisi de "güvenli" değildir. */
  level: Level | 'none' | 'unknown'
  items: string[]
  /** Kullanma talimatı G6PD için ne diyor? unread: talimat taranamadı */
  leaflet: 'forbids' | 'mentions' | 'silent' | 'unread'
  url: string
}

/** Adı, dozu ve biçimi dışında aynı olan ürünler */
export interface BrandGroup {
  name: string
  words: string[]
  drugs: Drug[]
}

export interface DrugList {
  drugs: Drug[]
  barcodes: Map<string, Drug>
  brands: Map<string, BrandGroup>
}

const LEVELS = { 3: 'danger', 2: 'ask', 1: 'info', 0: 'none' } as const
const LEAFLETS = ['unread', 'silent', 'mentions', 'forbids'] as const

/** Ürün adında markadan sonra gelen ilk doz ya da biçim kelimesi */
const FORM =
  /^(\d.*|%.*|mg|mcg|ml|gr?|iu|iv|im|sc|tablet\w*|tab|tb|film|fılm|fitil|kaplı|kapli|kapsul\w*|kap|kps|yumusak|sert|mikropellet\w*|krem\w*|surup\w*|surub\w*|ampul\w*|amp|flakon\w*|damla\w*|jel|merhem\w*|pomad\w*|pomat|sprey\w*|solusyon\w*|solution|suspansiyon\w*|cozelti\w*|enjeksiyon\w*|enjektabl\w*|enjektor\w*|enj|oral|sase|sachet|saşe|efervesan|eff?|draje\w*|dr|supozituvar\w*|supp?|losyon\w*|infuzyon\w*|inf|goz|burun|kulak|agiz|gargara|pastil\w*|cigneme|toz|granul\w*|transdermal|flaster|inhal\w*|inhaler|nebul\w*|aerosol|kartus\w*|kalem|kontrollu|uzatilmis|geciktirilmis|modifiye|enterik|dispersible|agizda|intraven\w*|deri|vajinal|ovul\w*|sampuan|tek|kullanimlik|icin|adet)$/

function brandWords(name: string): string[] {
  const words = plain(name).split(/[^\p{L}\p{N}%]+/u).filter(Boolean)
  const end = words.findIndex((w, i) => i > 0 && FORM.test(w))
  return words.slice(0, Math.min(end < 0 ? words.length : end, 5))
}

const keyOf = (words: string[]) => skeleton(words.join(''))

export function buildDrugs(raw: RawDrugs): DrugList {
  const barcodes = new Map<string, Drug>()
  const brands = new Map<string, BrandGroup>()
  const drugs = raw.drugs.map(([name, codes, ingredients, level, items, leaflet, url]) => {
    const drug: Drug = {
      name,
      barcodes: codes,
      ingredients: ingredients.map((i) => raw.ingredients[i]!),
      // Tanınmayan bir hüküm "eşleşme yok" sayılmaz.
      level: level === null ? 'unknown' : (LEVELS[level] ?? 'unknown'),
      items,
      leaflet: LEAFLETS[leaflet] ?? 'unread',
      url: url && raw.url_prefix + url,
    }
    for (const code of codes) barcodes.set(code.replace(/^0+/, ''), drug)
    const words = brandWords(name)
    const key = keyOf(words)
    const group = brands.get(key) ?? { name: titleOf(name, words.length), words, drugs: [] }
    group.drugs.push(drug)
    brands.set(key, group)
    return drug
  })
  return { drugs, barcodes, brands }
}

/** Markanın listedeki yazılışı, Türkçe harfleriyle */
function titleOf(name: string, count: number): string {
  let end = 0
  let seen = 0
  for (const m of name.matchAll(/[\p{L}\p{M}\p{N}%]+/gu)) {
    end = m.index + m[0].length
    if (++seen === count) break
  }
  return name.slice(0, end).toLocaleUpperCase('tr')
}

/** Aynı markanın aynı sonucu veren ürünleri; kullanıcı ayrı ayrı dozlar arasında gereksiz seçim yapmaz. */
export interface DrugChoice {
  brand: string
  drugs: Drug[]
  /** Yazıdaki ad harfi harfine aynı */
  exact: boolean
}

/** Aynı madde listede "metronidazol" ve "metronidazole" diye geçebiliyor. */
const contentOf = (d: Drug) => JSON.stringify([d.level, d.items, d.ingredients.map((i) => skeleton(i).slice(0, 7)).sort()])
const outcomeOf = (d: Drug) => contentOf(d) + d.leaflet

/** Dozu ve biçimi: "500 mg tablet". Kutudaki adet ve yazım farkı sayılmaz. */
function doseOf(d: Drug): string {
  const flat = plain(d.name)
  const dose = /\d+([.,]\d+)?(?= ?(mg|mcg|g|iu|%))/.exec(flat)?.[0] ?? ''
  const form = /tab|kap|surup|surub|suspan|ampul|flakon|damla|krem|jel|merhem|pomad|sprey|fitil|supp|sase|losyon/.exec(flat)?.[0] ?? flat
  return `${dose} ${form.replace('surub', 'surup')}`
}

function choicesOf(group: BrandGroup, exact: boolean, numbers: ReadonlySet<string>): DrugChoice[] {
  const byOutcome = new Map<string, Drug[]>()
  for (const d of group.drugs) {
    // Aynı ürün iki kez kayıtlıysa ve yalnız birinin talimatı taranabildiyse ikisi tek seçenektir.
    const twin =
      d.leaflet === 'unread' &&
      group.drugs.find((o) => o.leaflet !== 'unread' && contentOf(o) === contentOf(d) && doseOf(o) === doseOf(d))
    const key = outcomeOf(twin || d)
    byOutcome.set(key, [...(byOutcome.get(key) ?? []), d])
  }
  // Kutuda okunan sayılarla (doz, adet) en çok uyuşan biçim öne geçer.
  const fit = (d: Drug) => (d.name.match(/\d+([.,]\d+)?/g) ?? []).filter((n) => numbers.has(n.replace(',', '.'))).length
  return [...byOutcome.values()]
    .map((drugs) =>
      [...drugs].sort((a, b) => Number(a.leaflet === 'unread') - Number(b.leaflet === 'unread') || fit(b) - fit(a)),
    )
    .sort((a, b) => fit(b[0]!) - fit(a[0]!))
    .map((drugs) => ({ brand: group.name, drugs, exact }))
}

/** Her kutuda yazan, marka olmayan kelimeler */
const COMMON =
  /^(tablet|film|kapsul|capsul|comprim|gelul|enterik|ecz|agizdan|oral|ilac|sanayi|ticaret|etkin$|madde|recete|icerir|adet|doz|coated|effervescent|efervesan|cozelti|solution|surup|sirop|krem|cream|merhem|sprey|damla|vitamin|bebek|cocuk|yetiskin|adult)/

const MAX_CHOICES = 8

/** Kutuda okunan yazının parçası; `size`, harflerin fotoğraftaki yüksekliğidir */
export interface SizedWord {
  text: string
  size: number
}

/**
 * Kutunun önündeki addan ilacı arar. Tek sonuca kendisi karar vermez: benzer adlar ve
 * "TYLOL" ile "TYLOL HOT" gibi uzantıları da döner, kullanıcı seçer.
 */
export function findDrugs(list: DrugList, words: SizedWord[]): DrugChoice[] {
  const biggest = Math.max(...words.map((w) => w.size)) || 1
  const parts = words.flatMap(({ text, size }) =>
    // "PAROL500" bitişik okunabiliyor.
    tokenize(text.replace(/(\p{L}{3})(?=\d)/gu, '$1 ')).map((t) => ({ key: t.key, raw: t.raw, size: size / biggest })),
  )
  const numbers = new Set(words.flatMap((w) => (w.text.match(/\d+([.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'))))

  const found = new Map<string, { score: number; exact: boolean }>()
  const consider = (key: string, score: number, exact: boolean) => {
    const before = found.get(key)
    if (!before || before.score < score) found.set(key, { score, exact })
  }
  const similar = similarIndex(list)
  for (let i = 0; i < parts.length; i++) {
    let joined = ''
    let size = 1
    for (let j = i; j < Math.min(parts.length, i + 5); j++) {
      joined += parts[j]!.key
      size = Math.min(size, parts[j]!.size)
      if (joined.length > 40) break
      if (joined.length < 3 || size < 0.45) continue
      if (/^\d+$/.test(parts[i]!.raw) || (i === j && COMMON.test(plain(parts[i]!.raw)))) break
      const length = Math.min(joined.length, 12) / 24
      if (list.brands.has(joined)) consider(joined, size + 0.6 + length, true)
      // Küçük yazıdaki kelimeler marka değildir; yalnız iri yazıda okuma hatası aranır.
      if (size < 0.5 || joined.length < 6) continue
      const max = joined.length >= 9 ? 2 : 1
      for (let n = joined.length - max; n <= joined.length + max; n++) {
        for (const { key, mask } of similar.get(n) ?? []) {
          if (key === joined || bitCount(mask ^ letters(joined)) > 2 * max) continue
          const distance = editDistance(joined, key, max)
          if (distance <= max) consider(key, size + length - 0.15 * distance, false)
        }
      }
    }
  }
  // İri yazıda ad bulunduysa küçük yazıdan çıkanlar (firma adı gibi) gösterilmez.
  const ranked = [...found].sort((a, b) => b[1].score - a[1].score)
  const top = ranked[0]?.[1].score ?? 0
  const strong = ranked.filter(([, f]) => f.score > top - 0.6).slice(0, 4)

  const shown = new Set<string>()
  const choices: DrugChoice[] = []
  const add = (key: string, exact: boolean) => {
    if (shown.has(key)) return
    shown.add(key)
    choices.push(...choicesOf(list.brands.get(key)!, exact, numbers))
  }
  for (const [key, { exact }] of strong) add(key, exact)
  for (const [key] of strong) {
    const { words: base } = list.brands.get(key)!
    for (const [other, group] of list.brands) {
      if (group.words.length > base.length && base.every((w, n) => group.words[n] === w)) add(other, false)
    }
  }
  return choices.slice(0, MAX_CHOICES)
}

function letters(key: string): number {
  let mask = 0
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i) - 97
    if (c >= 0 && c < 26) mask |= 1 << c
  }
  return mask
}
function bitCount(n: number): number {
  let count = 0
  for (let x = n; x; x &= x - 1) count++
  return count
}

const indexes = new WeakMap<DrugList, Map<number, { key: string; mask: number }[]>>()
function similarIndex(list: DrugList) {
  let index = indexes.get(list)
  if (!index) {
    index = new Map()
    for (const key of list.brands.keys()) {
      if (key.length < 5) continue
      index.set(key.length, [...(index.get(key.length) ?? []), { key, mask: letters(key) }])
    }
    indexes.set(list, index)
  }
  return index
}

/** Yazılan adla başlayan ilaçlar; barkod da yazılabilir. */
export function searchDrugs(list: DrugList, query: string, limit = 30): DrugChoice[] {
  const q = plain(query).replace(/[^\p{L}\p{N}]/gu, '')
  if (/^\d{12,14}$/.test(q)) {
    const drug = list.barcodes.get(q.replace(/^0+/, ''))
    return drug ? [{ brand: drug.name, drugs: [drug], exact: true }] : []
  }
  const words = plain(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!words.length || q.length < 3) return []
  const numbers = new Set(words.filter((w) => /^\d/.test(w)))
  const name = words.filter((w) => !numbers.has(w)).join('')
  if (name.length < 3) return []
  const loose = skeleton(name)
  return [...list.brands]
    .filter(([key]) => key.startsWith(loose))
    .sort((a, b) => a[0].length - b[0].length || a[1].name.localeCompare(b[1].name, 'tr'))
    .flatMap(([key, group]) => choicesOf(group, key === loose, numbers))
    .slice(0, limit)
}

/** Kaydın tek başına gösterileceği düzey. Eşleşme olmaması "güvenli" diye yazılmaz. */
export function levelOf(d: Drug): Level {
  if (d.level === 'danger' || d.level === 'ask') return d.level
  return isQuiet(d) ? 'info' : 'ask'
}

/** Etkin maddesi listede eşleşmedi ve kendi talimatı da tarandı, G6PD geçmiyor. */
export const isQuiet = (d: Drug) => (d.level === 'none' || d.level === 'info') && d.leaflet === 'silent'

/** "25 MG 20 FİLM TABLET" gibi, markadan sonraki kısım */
export const formOf = (choice: DrugChoice, drug: Drug) =>
  drug.name.slice(choice.brand.length).replace(/^[\s,.-]+/, '') || drug.name
