import { plain, skeleton, tokenize } from './normalize'

/** danger: kaçın. ask: önce sor. info: yasak değil, notu oku. */
export type Level = 'danger' | 'ask' | 'info'
/** Maddenin geçerli olduğu etiket türü */
export type Scope = 'all' | 'medicine' | 'food'
export type MatchMode = 'word' | 'prefix' | 'substring' | 'search_only'

export interface RawList {
  version: string
  rules: { exceptions: string[] }
  items: {
    id: string
    category: string
    verdict: string
    applies_to: string
    name_tr: string
    name_en: string
    note_tr: string
    message_tr: string
    sources_disagree: boolean
    source_positions: { source: string; position: string; url: string }[]
  }[]
  terms: { term: string; match: string; item_id: string; kind?: string; applies_to?: string }[]
  brands_tr?: {
    brand: string
    verdict: string
    item_ids: string[]
    ingredients: string[]
    leaflet_forbids: boolean
    leaflet_url: string
    barcodes: string[]
  }[]
}

/** Türkiye'de satılan bir ilaç ya da takviye markası */
export interface Brand {
  name: string
  /** Markanın bağlı olduğu maddelerin en sıkısı */
  level: Level
  /** Birden çok etkin madde içerir; tek bir maddenin aile onayı bu ürünü kapsamaz */
  mixed: boolean
  ingredients: string
  leafletForbids: boolean
  leafletUrl: string
  items: Item[]
}

export interface Item {
  id: string
  category: string
  name: string
  nameEn: string
  level: Level
  scope: Scope
  message: string
  note: string
  sourcesDisagree: boolean
  sources: { source: string; position: string; url: string }[]
  /** Türkçe ve İngilizce ad dahil, markalar dışındaki bütün adlar */
  names: string[]
  brands: Brand[]
}

export interface Term {
  item: Item
  term: string
  mode: MatchMode
  key: string
  words: number
  scope: Scope
  brand?: Brand
}

export interface List {
  version: string
  items: Item[]
  terms: Term[]
  /** "fèves de cacao" gibi, içinde riskli ad geçen ama ilgisiz öbekler */
  exceptions: string[][]
  exceptionTexts: string[]
  barcodes: Map<string, Brand>
  brandCount: number
}

const LEVELS: Record<string, Level> = { KAÇIN: 'danger', SOR: 'ask', BİLGİ: 'info' }
const SCOPES: Record<string, Scope> = {
  hepsi: 'all',
  'ilaç/takviye etiketi': 'medicine',
  'gıda etiketi': 'food',
}
const MODES = new Set<string>(['word', 'prefix', 'substring', 'search_only'])

const ORDER: Record<Level, number> = { danger: 2, ask: 1, info: 0 }
export const stricter = (a: Level, b: Level): Level => (ORDER[a] >= ORDER[b] ? a : b)
export const isStricterOrEqual = (a: Level, b: Level) => ORDER[a] >= ORDER[b]

/** Listeyi hazırlayanın çalışma notlarını ekranda göstermez. */
const cleanNote = (note: string) =>
  (note ?? '')
    .split(/(?<=[.!?])\s+/)
    .filter((s) => !/GPT|bulamadım|görebildim/.test(s))
    .join(' ')

/** extra: gerçek etiketlerde rastlanan, ana listede henüz olmayan adlar */
export function buildList(raw: RawList, extra: RawList['terms'] = []): List {
  const byId = new Map<string, Item>()
  for (const r of raw.items) {
    if (!r.id || !r.name_tr || !r.name_en) throw new Error(`Liste: eksik ad (id: ${r.id})`)
    if (byId.has(r.id)) throw new Error(`Liste: ${r.id} iki kez geçiyor`)
    byId.set(r.id, {
      id: r.id,
      category: r.category,
      name: r.name_tr,
      nameEn: r.name_en,
      // Tanınmayan bir hüküm asla "bilgi" düzeyine düşmez.
      level: LEVELS[r.verdict] ?? 'ask',
      scope: SCOPES[r.applies_to] ?? 'all',
      message: r.message_tr,
      note: cleanNote(r.note_tr),
      sourcesDisagree: r.sources_disagree,
      sources: r.source_positions ?? [],
      names: [r.name_tr, r.name_en],
      brands: [],
    })
  }

  const brands = new Map<string, Brand>()
  const barcodes = new Map<string, Brand>()
  for (const b of raw.brands_tr ?? []) {
    const linked = b.item_ids.map((id) => {
      const item = byId.get(id)
      if (!item) throw new Error(`Liste: "${b.brand}" markası bilinmeyen maddeye bağlı (${id})`)
      return item
    })
    const brand: Brand = {
      name: b.brand,
      level: linked.reduce<Level>((l, i) => stricter(l, i.level), LEVELS[b.verdict] ?? 'ask'),
      // İçeriği yazmayan marka da tek maddeli sayılmaz.
      mixed: !b.ingredients.length || b.ingredients.some((i) => /[,+/&;]|\s(ve|and|ile)\s/i.test(i)),
      ingredients: b.ingredients[0] ?? '',
      leafletForbids: b.leaflet_forbids,
      leafletUrl: b.leaflet_url ?? '',
      items: linked,
    }
    brands.set(plain(b.brand), brand)
    for (const item of linked) item.brands.push(brand)
    for (const code of b.barcodes) barcodes.set(code.replace(/^0+/, ''), brand)
  }

  const terms: Term[] = []
  for (const t of [...raw.terms, ...extra]) {
    const item = byId.get(t.item_id)
    if (!item) throw new Error(`Liste: "${t.term}" bilinmeyen maddeye bağlı (${t.item_id})`)
    const brand = t.kind === 'brand_tr' ? brands.get(plain(t.term)) : undefined
    if (t.kind === 'brand_tr' && !brand) throw new Error(`Liste: "${t.term}" markasının kaydı yok`)
    if (!brand && !item.names.some((n) => plain(n) === plain(t.term))) item.names.push(t.term)
    const tokens = tokenize(t.term)
    terms.push({
      item,
      term: t.term,
      mode: MODES.has(t.match) ? (t.match as MatchMode) : 'word',
      key: tokens.map((x) => x.key).join(''),
      words: tokens.length,
      scope: t.applies_to ? (SCOPES[t.applies_to] ?? 'all') : item.scope,
      brand,
    })
  }
  return {
    version: raw.version,
    items: [...byId.values()],
    terms: terms.filter((t) => t.key),
    barcodes,
    brandCount: brands.size,
    exceptionTexts: raw.rules.exceptions,
    exceptions: raw.rules.exceptions.map((e) => tokenize(e).map((t) => t.key)),
  }
}

export interface SearchHit {
  item: Item
  /** Aramayla eşleşen ad */
  term: string
  brand?: Brand
}

const compact = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

interface Prepared {
  joined: string
  loose: string
  words: string[]
}
const cache = new Map<string, Prepared>()
/** Her tuşta binlerce adı yeniden sadeleştirmemek için sonucu saklar. */
function prepared(name: string): Prepared {
  let p = cache.get(name)
  if (!p) {
    const joined = compact(name)
    p = { joined, loose: skeleton(joined), words: plain(name).split(/[^\p{L}\p{N}]+/u) }
    cache.set(name, p)
  }
  return p
}

/**
 * En az 3 harfle (Çince, Japonca, Korecede 1) adın başından ya da ortasından arar.
 * Barkod numarası da yazılabilir.
 */
export function search(list: List, items: Item[], query: string): SearchHit[] {
  const q = compact(query)
  if (/^\d{12,14}$/.test(q)) {
    const brand = list.barcodes.get(q.replace(/^0+/, ''))
    return (brand?.items ?? [])
      .filter((i) => items.includes(i))
      .map((item) => ({ item, term: brand!.name, brand }))
  }
  if (q.length < 3 && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(q)) return []
  const loose = skeleton(q)
  const hits: (SearchHit & { score: number })[] = []

  const scoreOf = (name: string) => {
    const p = prepared(name)
    return p.joined === q ? 0
      : p.joined.startsWith(q) ? 1
      : p.words.some((w) => w.startsWith(q)) ? 2
      : p.joined.includes(q) ? 3
      : q.length >= 5 && p.loose.includes(loose) ? 4
      : 9
  }
  for (const item of items) {
    let best: { term: string; score: number; brand?: Brand } = { term: '', score: 9 }
    const consider = (term: string, brand?: Brand) => {
      const score = scoreOf(term)
      // Aynı uzaklıktaki markalardan en sıkısı gösterilir.
      const stricterBrand =
        score === best.score && brand && best.brand && ORDER[brand.level] > ORDER[best.brand.level]
      // Marka adı tam yazıldıysa ürünün kendisi gösterilir, aynı adlı eş anlam değil.
      const exactBrand = score === 0 && best.score === 0 && brand && !best.brand
      if (score < best.score || stricterBrand || exactBrand) best = { term, score, brand }
    }
    item.names.forEach((n) => consider(n))
    item.brands.forEach((b) => consider(b.name, b))
    if (best.score < 9) hits.push({ item, ...best })
  }
  const levelOf = (h: SearchHit) => ORDER[h.brand?.level ?? h.item.level]
  return hits
    .sort(
      (a, b) =>
        a.score - b.score ||
        levelOf(b) - levelOf(a) ||
        ORDER[b.item.level] - ORDER[a.item.level] ||
        a.item.name.localeCompare(b.item.name, 'tr'),
    )
    .map(({ item, term, brand }) => ({ item, term, brand }))
}
