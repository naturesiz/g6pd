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
  terms: { term: string; match: string; item_id: string }[]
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
  /** Türkçe ve İngilizce ad dahil bütün adlar */
  names: string[]
}

export interface Term {
  item: Item
  term: string
  mode: MatchMode
  key: string
  words: number
}

export interface List {
  version: string
  items: Item[]
  terms: Term[]
  /** "fèves de cacao" gibi, içinde riskli ad geçen ama ilgisiz öbekler */
  exceptions: string[][]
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
    .filter((s) => !/GPT/.test(s))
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
    })
  }

  const terms: Term[] = []
  for (const t of [...raw.terms, ...extra]) {
    const item = byId.get(t.item_id)
    if (!item) throw new Error(`Liste: "${t.term}" bilinmeyen maddeye bağlı (${t.item_id})`)
    if (!item.names.some((n) => plain(n) === plain(t.term))) item.names.push(t.term)
    const tokens = tokenize(t.term)
    terms.push({
      item,
      term: t.term,
      mode: MODES.has(t.match) ? (t.match as MatchMode) : 'word',
      key: tokens.map((x) => x.key).join(''),
      words: tokens.length,
    })
  }
  return {
    version: raw.version,
    items: [...byId.values()],
    terms: terms.filter((t) => t.key),
    exceptions: raw.rules.exceptions.map((e) => tokenize(e).map((t) => t.key)),
  }
}

export interface SearchHit {
  item: Item
  /** Aramayla eşleşen ad */
  term: string
}

const compact = (text: string) => plain(text).replace(/[^\p{L}\p{N}]/gu, '')

/** En az 3 harfle (Çince, Japonca, Korecede 1) adın başından ya da ortasından arar. */
export function search(items: Item[], query: string): SearchHit[] {
  const q = compact(query)
  if (q.length < 3 && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(q)) return []
  const loose = skeleton(q)
  const hits: (SearchHit & { score: number })[] = []

  for (const item of items) {
    let best: { term: string; score: number } | null = null
    for (const term of item.names) {
      const joined = compact(term)
      const wordStart = plain(term)
        .split(/[^\p{L}\p{N}]+/u)
        .some((w) => w.startsWith(q))
      const score =
        joined === q ? 0
        : joined.startsWith(q) ? 1
        : wordStart ? 2
        : joined.includes(q) ? 3
        : q.length >= 5 && skeleton(joined).includes(loose) ? 4
        : 9
      if (score < 9 && (!best || score < best.score)) best = { term, score }
    }
    if (best) hits.push({ item, ...best })
  }
  return hits
    .sort(
      (a, b) =>
        a.score - b.score ||
        ORDER[b.item.level] - ORDER[a.item.level] ||
        a.item.name.localeCompare(b.item.name, 'tr'),
    )
    .map(({ item, term }) => ({ item, term }))
}
