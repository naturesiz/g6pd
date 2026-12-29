import { CJK, foldCjk, hasCjkHeading, isCjkFood, isCjkMedicine } from './cjk'
import { type Brand, type Item, type Level, type List, type Scope, type Term, isStricterOrEqual, stricter } from './list'
import { type Drug, isQuiet } from './drugs'
import { WARNING_ITEM, findWarning } from './warning'
import { type Token, editDistance, plain, skeleton, tokenize } from './normalize'

export type Product = 'food' | 'medicine' | 'menu' | 'unknown'

export interface Match {
  item: Item
  /** Listedeki ad */
  term: string
  /** Metinde okunan hali */
  found: string
  start: number
  end: number
  level: Level
  /** Harfler birebir tutmuyor, yalnız benziyor */
  similar: boolean
  brand?: Brand
  /** Eşleşmenin geçtiği cümle; yalnız G6PD uyarısında */
  quote?: string
  /** Aile bu maddeyi bu cihazda onaylamış */
  approved: boolean
  /** Yazıdan değil, kullanıcının seçtiği ya da barkodu okunan ilacın kaydından geldi */
  picked?: boolean
}

/**
 * danger: listede kaçınılacak madde var
 * ask: sorulacak madde var ya da ilaç tanınmadı
 * unread: metin güvenilir okunamadı
 * partial: okundu ama içindekiler bölümünün tamamı görülmedi
 * clear: tam okundu, listedeki riskli maddelerden hiçbiri bulunmadı
 */
export type Verdict = 'danger' | 'ask' | 'unread' | 'partial' | 'clear'

export interface Report {
  verdict: Verdict
  matches: Match[]
  product: Product
  hasIngredientHeading: boolean
  /** Okunan ama ilaç kayıtlarında bulunmayan barkod */
  unknownBarcode?: string
  /** Sonucun dayandığı ilaç kaydı */
  drug?: Drug
}

export interface CheckOptions {
  readable: boolean
  complete: boolean
  product?: Product
  approved?: ReadonlySet<string>
  /** Kullanıcının seçtiği ya da barkodu okunan ilaçlar; en sıkısı geçerlidir */
  drugs?: Drug[]
}

/** ASA, PAS, TNT gibi harf kısaltmaları */
const isAcronym = (t: Term) => /^[A-Z]{2,4}$/.test(t.term) && t.item.category !== 'yiyecek'

/** Kelimede geçen harflerin bit kümesi; uzak adları pahalı karşılaştırmadan önce eler. */
function letters(key: string): number {
  let mask = 0
  for (let i = 0; i < key.length; i++) mask |= 1 << (key.charCodeAt(i) % 31)
  return mask
}

function bitCount(n: number): number {
  let count = 0
  for (let x = n; x; x &= x - 1) count++
  return count
}

/** Listedeki adla başlayıp başka bir şey anlatan kelimeler: baklava, baklagil */
const NOT_A_SUFFIX = /^(bakiava|bakiagi)/

/**
 * Gerçek ürün etiketlerinde sık geçen, listedeki bir ada yalnız harf olarak benzeyen kelimeler:
 * peppers/poppers, vaniline/aniline, navette/favette.
 */
const LOOKALIKES = new Set(
  ['peppers', 'pepper', 'vaniline', 'vanilina', 'navette', 'pyrimethanil'].map(skeleton),
)

/** Listedeki istisnalara ek: gerçek etiketlerde görülen, bakla olmayan "fava/fève" öbekleri */
const EXTRA_EXCEPTIONS = [
  'fève de tonka', 'fève tonka', 'fava de baunilha', 'favas de baunilha', 'fava di vaniglia', 'fèves de tonka',
  'fava de tonka', 'fave di tonka', 'haba de tonka', 'habas de tonka', 'fèves de soya', 'fève de soya',
].map((e) => tokenize(e).map((t) => t.key))

/** Tatlandırıcı asesülfam K'nin adında sülfanilamid (磺胺) geçer ama ilgisi yoktur. */
const EXTRA_CJK_EXCEPTIONS = [
  '乙酰磺胺酸', '乙醯磺胺酸',
  // G6PD eksikliğinin Çince adı bakla değildir; findWarning yakalar.
  '蚕豆病', '蚕豆症', '蠶豆病', '蠶豆症',
]

/** Harf benzerliği yalnız kaçınılacak maddelerde ve ilaçlarda aranır; K3, RN gibi kısa parçalı adlarda aranmaz. */
const allowsSimilar = (t: Term) =>
  (!t.brand || t.brand.level === 'danger' || t.brand.mixed) &&
  (t.item.level === 'danger' || (t.item.level === 'ask' && t.item.category === 'ilaç')) &&
  t.key.length >= 7 &&
  tokenize(t.term).every((w) => w.key.length >= 4 || w.key === 'de')

/** Ada bitişik gelebilecek Türkçe ekler ve çoğullar */
const SUFFIXES = new Set(
  [
    's', 'es', 'lı', 'li', 'lu', 'sı', 'si', 'su', 'nın', 'nin', 'nun', 'ın', 'in', 'un', 'lar', 'ler',
    'ları', 'leri', 'ların', 'lerin', 'larda', 'dan', 'den', 'tan', 'ten', 'da', 'de', 'ya', 'ye',
    'yı', 'yi', 'yu', 'ı', 'i', 'u', 'a', 'e', 'lık', 'lik', 'sında', 'sinde', 'nda', 'nde', 'sından',
    'dır', 'dir', 'la', 'le', 'yla', 'yle', 'larla', 'larlı',
  ].map(skeleton),
)

/** "Her film kaplı tablet ... içerir", "Each 5 ml contains": etkin maddenin kutudaki en sık yazılışı */
const PER_DOSE = new RegExp(
  [
    // 100 ml ve gram gıdaların besin değeri tablosunda da geçer; ilaçta ölçek 1-99 ml'dir.
    String.raw`\bher (bir )?(\d{1,2} ?ml|(\d+ ?(ml|mg|g) ?)?(\w+ ){0,3}?(tablet|kapsul|draje|pastil|olce[kg]|sase|ampul|flakon|fitil|doz)\w*)\b`,
    String.raw`\beach (\d{1,2} ?ml|(\w+[ -]){0,3}?(tablet|capsule|caplet|ampoule|vial|dose|spoonful|teaspoon))\b[^.]{0,20}contain`,
    String.raw`\bchaque (\w+ ){0,2}?(comprime|gelule|dose)[^.]{0,20}contient`,
    String.raw`\bcada (\w+ ){0,2}?(comprimido|capsula|dosis)[^.]{0,20}contiene`,
  ].join('|'),
)

const EXCIPIENTS =
  /\b((?<!islem )yardimci madde\w*|excipient\w*|excipiente\w*|eccipient\w*|inactive ingredient\w*|sonstige bestandteile|hilfsstoffe)\b/

const MEDICINE =
  /\b(tablet\w*|kapsul\w*|capsul\w*|kapsel\w*|gelule\w*|comprim\w*|suruptan|oksuruk\w*|syrup for|etkin madde\w*|etken madde\w*|active (ingredient|substance)\w*|principes? acti\w*|principio attivo|substances? active\w*|wirkstoff\w*|prospektus\w*|kullanma talimati|film kapli|suppositor\w*|fitil|merhem|ointment|pommade|pomada|antibioti\w*|antibiyoti\w*|takviye edici|(food|dietary) supplement\w*|supplement facts|complements? alimentaires?|complementos? alimenticios?|nahrungserganzung\w*|integratore|suplemento\w*|enjeksiyon\w*|enjektabl\w*|injection|injectable|inyectable|infuzyon\w*|intraven\w*|flakon|posology|posologi\w*|[1-9]\d{2,3} ?mg)\b/

const FOOD =
  /\b(icindekiler|ingredient\w*|ingredi?ente\w*|zutaten|besin ogeleri|besin degerleri|enerji|nutrition\w*|valeurs? nutriti\w*|nutricional\w*|nahrwert\w*|kcal|gida katki\w*)\b/

const HEADING =
  /\b(icindekiler|icerik|icerigi|bilesenler\w*|bilesim\w*|ingredient\w*|ingredi?ente\w*|composition|composicion|composizione|compositio|contents|contains|zutaten|zusammensetzung|sklad\w*|osszetevok|innehall|ingredienser|ingredienten|etkin madde\w*|etken madde\w*|active substance\w*|substances? active\w*|principes? acti\w*)\b/

export const hasHeading = (text: string) =>
  [HEADING, PER_DOSE, EXCIPIENTS].some((h) => h.test(plain(text).replace(/\s+/g, ' '))) || hasCjkHeading(text)

/** Menüde fiyatlar alt alta durur; tek fiyat market etiketinde de olur. */
const PRICE = /(₺|€|£|\$|¥|￥)\s?\d|\d\s?(₺|€|£|¥|TL\b|tl\b|円|元|원)/g
const MENU_PRICES = 4

export function detectProduct(text: string): Product {
  const flat = plain(text).replace(/\s+/g, ' ')
  if ([MEDICINE, PER_DOSE, EXCIPIENTS].some((m) => m.test(flat)) || isCjkMedicine(text)) return 'medicine'
  if (FOOD.test(flat) || isCjkFood(text)) return 'food'
  return (text.match(PRICE)?.length ?? 0) >= MENU_PRICES ? 'menu' : 'unknown'
}

export function createChecker(list: List) {
  const maxWindow = Math.max(...list.terms.map((t) => t.words))
  const exact = new Map<string, Term[]>()
  const substrings: (Term & { fold: string })[] = []
  const similarTo = new Map<number, (Term & { mask: number })[]>()
  for (const t of list.terms) {
    if (t.mode === 'search_only') continue
    if (t.mode === 'substring' || CJK.test(t.term)) {
      const fold = foldCjk(t.term).key
      // Tek harflik bir ad her yerde geçer.
      if (fold.length > 1) substrings.push({ ...t, fold })
      continue
    }
    exact.set(t.key, [...(exact.get(t.key) ?? []), t])
    if (allowsSimilar(t)) {
      const same = similarTo.get(t.key.length) ?? []
      same.push({ ...t, mask: letters(t.key) })
      similarTo.set(t.key.length, same)
    }
  }

  const exceptions = [...list.exceptions, ...EXTRA_EXCEPTIONS]

  /** İstisna öbeklerini metinden çıkarır; konumlar korunur. */
  function withoutExceptions(tokens: Token[]): Token[][] {
    const runs: Token[][] = [[]]
    for (let i = 0; i < tokens.length; i++) {
      const hit = exceptions.find((e) => e.every((w, n) => tokens[i + n]?.key === w))
      if (hit) {
        i += hit.length - 1
        runs.push([])
      } else runs.at(-1)!.push(tokens[i]!)
    }
    return runs
  }

  const cjkExceptions = [...list.exceptionTexts, ...EXTRA_CJK_EXCEPTIONS]
    .filter((e) => CJK.test(e))
    .map((e) => foldCjk(e).key)

  function findCjk(
    text: string,
    addAt: (t: Term, start: number, end: number, similar: boolean) => void,
  ) {
    const { key: raw, at } = foldCjk(text)
    let key = raw
    for (const e of cjkExceptions) key = key.replaceAll(e, '\0'.repeat(e.length))
    const add = (t: Term, from: number, length: number, similar: boolean) =>
      addAt(t, at[from]!, at[from + length - 1]! + 1, similar)

    for (const t of substrings) {
      const n = t.fold.length
      const from = key.indexOf(t.fold)
      if (from >= 0) {
        add(t, from, n, false)
        continue
      }
      // Uzun adda bir iki harf yanlış okunmuş ya da atlanmış olabilir.
      const serious = t.item.level === 'danger' || (t.item.level === 'ask' && t.item.category === 'ilaç')
      if (!serious || n < 5 || /\d/.test(t.fold)) continue
      const max = n >= 9 ? 2 : 1
      search: for (let i = 0; i < key.length; i++) {
        // İlk ve son harf tutmalı: 大豆 (soya) 蚕豆 değildir, しょうゆ de しょうゆ豆 değildir.
        if (key[i] !== t.fold[0]) continue
        for (let len = n - max; len <= n + max && i + len <= key.length; len++) {
          if (key[i + len - 1] !== t.fold[n - 1]) continue
          if (editDistance(key.slice(i, i + len), t.fold, max) <= max) {
            add(t, i, len, true)
            break search
          }
        }
      }
    }
  }

  /** Barkodun altındaki rakamlar okunduysa ürünü doğrudan bulur. */
  function findBarcodes(text: string) {
    const hits: { brand: Brand; start: number; end: number }[] = []
    for (const m of text.matchAll(/(?<!\d)\d(?:[ ]?\d){11,13}(?!\d)/g)) {
      const brand = list.barcodes.get(m[0].replace(/ /g, '').replace(/^0+/, ''))
      if (brand) hits.push({ brand, start: m.index, end: m.index + m[0].length })
    }
    return hits
  }

  function findMatches(text: string, product: Product, approved: ReadonlySet<string>): Match[] {
    const found: Match[] = []
    // Etiket türü bilinmiyorsa her satır geçerlidir ve en sıkısı kazanır.
    const kind = product === 'menu' ? 'food' : product
    const applies = (scope: Scope) => scope === 'all' || kind === 'unknown' || scope === kind

    const addAt = (t: Term, start: number, end: number, similar: boolean) => {
      if (!applies(t.item.scope) || !applies(t.scope)) return
      // Yazım benzerliğiyle marka aramak yalnız ilaç kutusunda anlamlıdır.
      if (similar && t.brand && product !== 'medicine') return
      found.push({
        item: t.item,
        term: t.term,
        found: text.slice(start, end).replace(/\s+/g, ' '),
        start,
        end,
        // Yalnız benzeyen bir ad kesin hüküm vermez ama yine de durdurur.
        level: similar ? 'ask' : t.item.level,
        similar,
        brand: t.brand,
        // Parasetamol onayı, içinde başka maddeler de olan bir grip ilacını onaylamaz.
        approved:
          !similar && !t.brand?.mixed && t.item.level === 'ask' && approved.has(t.item.id),
      })
    }

    if (CJK.test(text)) findCjk(text, addAt)

    for (const { brand, start, end } of findBarcodes(text)) {
      for (const item of brand.items) {
        addAt({ item, term: brand.name, brand, mode: 'word', key: '', words: 1, scope: 'all' }, start, end, false)
      }
    }

    const runs = withoutExceptions(tokenize(text))
    for (const tokens of runs) {
      const add = (t: Term, i: number, j: number) =>
        addAt(t, tokens[i]!.start, tokens[j]!.end, false)

      for (let i = 0; i < tokens.length; i++) {
        let joined = ''
        for (let j = i; j < Math.min(tokens.length, i + maxWindow); j++) {
          const before = joined.length
          joined += tokens[j]!.key
          const width = j - i + 1

          for (const t of exact.get(joined) ?? []) {
            // Kısa adlar parçalardan birleştirilmez; kısaltmalar yalnız büyük harfle geçerlidir.
            if (t.key.length < 8 && width !== t.words) continue
            if (isAcronym(t)) {
              // Fransızca "ne PAS congeler" yazısı PAS ilacı sanılmasın.
              if (product !== 'medicine' || tokens[i]!.raw !== tokens[i]!.raw.toUpperCase()) continue
            }
            add(t, i, j)
          }

          if (NOT_A_SUFFIX.test(joined)) continue
          for (let len = Math.max(4, before + 1); len < joined.length; len++) {
            const suffix = joined.slice(len)
            for (const t of exact.get(joined.slice(0, len)) ?? []) {
              if (t.words !== width) continue
              if (t.brand) continue
              if (t.mode === 'prefix' || (t.item.level !== 'info' && SUFFIXES.has(suffix))) add(t, i, j)
            }
          }
        }
      }
    }

    const covered = (start: number, end: number) =>
      found.some((m) => !m.similar && m.start < end && m.end > start)
    const similar: Match[] = []
    for (const tokens of runs) {
      for (let i = 0; i < tokens.length; i++) {
        let joined = ''
        for (let j = i; j < Math.min(tokens.length, i + 4); j++) {
          joined += tokens[j]!.key
          if (joined.length < 6 || NOT_A_SUFFIX.test(joined) || LOOKALIKES.has(joined)) continue
          if (covered(tokens[i]!.start, tokens[j]!.end)) continue
          const max = joined.length >= 11 ? 2 : 1
          const mask = letters(joined)
          for (let len = joined.length - max; len <= joined.length + max; len++) {
            for (const t of similarTo.get(len) ?? []) {
              if (bitCount(mask ^ t.mask) > 2 * max) continue
              if (t.words !== j - i + 1 && t.key.length < 10) continue
              if (editDistance(joined, t.key, max) <= max) {
                const n = found.length
                addAt(t, tokens[i]!.start, tokens[j]!.end, true)
                similar.push(...found.splice(n))
              }
            }
          }
        }
      }
    }
    if (product !== 'menu') return tidy([...found, ...similar])
    // Menüde her riskli yemek ayrı ayrı gösterilir; mercimek gibi yalnız bilgi olanlar kalabalık eder.
    return tidy([...found, ...similar].filter((m) => m.level !== 'info'), (m) => dishAt(text, m.start))
  }

  /** Parasetamol gibi tek maddeli, ailenin onayladığı ilaç */
  const isApproved = (d: Drug, approved: ReadonlySet<string>) =>
    d.level === 'ask' && d.ingredients.length === 1 && d.items.length > 0 && d.items.every((id) => approved.has(id))

  /** İlacın kaydındaki maddeler; yazıda ayrıca okunanlar tekrar edilmez. */
  function recordMatches(drug: Drug, at: number, seen: Match[], approved: ReadonlySet<string>): Match[] {
    const { level } = drug
    if (level === 'none' || level === 'unknown') return []
    const items = drug.items.flatMap((id) => list.items.find((i) => i.id === id) ?? [])
    const brand: Brand = {
      name: drug.name,
      level,
      mixed: drug.ingredients.length !== 1,
      ingredients: drug.ingredients.join(', '),
      leafletForbids: drug.leaflet === 'forbids',
      leafletUrl: drug.url,
      items,
    }
    return items
      .filter((item) => !seen.some((m) => m.item === item && !m.similar && isStricterOrEqual(m.level, item.level)))
      .map((item) => ({
        item,
        term: item.name,
        found: drug.name,
        start: at,
        end: at,
        // Ürünün hükmü maddelerinden sıkı olabilir: talimatı yasaklıyorsa sorulacak madde de yasaktır.
        level: item.level === 'info' && level !== 'info' && items.length > 1 ? item.level : stricter(item.level, level),
        similar: false,
        brand,
        approved: isApproved(drug, approved),
        picked: true,
      }))
  }

  return function check(text: string, options: CheckOptions): Report {
    const { drugs = [] } = options
    const product = drugs.length ? 'medicine' : options.product ?? (findBarcodes(text).length ? 'medicine' : detectProduct(text))
    const approved = options.approved ?? new Set<string>()
    const matches = findMatches(text, product, approved)
      // İlaç seçildiyse adı artık bellidir, benzeyen başka markalar aranmaz.
      .filter((m) => !drugs.length || !m.similar || !m.brand)
    for (const drug of drugs) matches.push(...recordMatches(drug, text.length, matches, approved))
    const warning = findWarning(text)
    if (warning) {
      const { level, start, end, sentence } = warning
      matches.push({
        item: WARNING_ITEM,
        term: WARNING_ITEM.name,
        found: text.slice(start, end).replace(/\s+/g, ' '),
        start,
        end,
        level,
        similar: false,
        quote: sentence,
        approved: false,
      })
      // Ürünün kendi uyarısı, listeden bulunanlardan önce gösterilir.
      matches.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || Number(!!b.quote) - Number(!!a.quote))
    }

    const hasIngredientHeading = hasHeading(text)

    const open = matches.filter((m) => !m.approved)
    const levels = drugs.filter((d) => !isApproved(d, approved)).map((d) => (d.level === 'danger' ? d.level : 'info'))
    const worst = [...open.map((m) => m.level), ...levels].reduce<Level>(stricter, 'info')

    let verdict: Verdict
    if (worst === 'danger') verdict = 'danger'
    else if (worst === 'ask') verdict = 'ask'
    // İçeriği bilinmeyen ya da talimatı taranamayan ilaç "sorun yok" sayılmaz.
    else if (drugs.length) verdict = drugs.every((d) => isQuiet(d) || isApproved(d, approved)) ? 'clear' : 'ask'
    else if (!options.readable) verdict = 'unread'
    // Menüde içindekiler yazmaz; en iyi sonuç "garsona sor"dur.
    else if (product === 'menu') verdict = 'partial'
    // İçindekiler başlığı yoksa ürünün yalnız ön yüzü çekilmiş olabilir.
    else if (!options.complete || !hasIngredientHeading) verdict = 'partial'
    // Listede hiç geçmeyen bir ilaç "sorun yok" sayılmaz.
    else if (product === 'medicine' && !matches.some((m) => m.approved)) verdict = 'ask'
    else verdict = 'clear'

    const unknownBarcode = [...text.matchAll(/^Barkod (\d{8,14})$/gm)].find((m) => !list.barcodes.has(m[1]!))?.[1]
    return { verdict, matches, product, hasIngredientHeading, unknownBarcode, drug: drugs[0] }
  }
}

/** Yemeğin menüdeki satırı, fiyatsız. Fotoğraf birkaç kez okunduğu için aynı satır yazıda tekrar eder. */
function dishAt(text: string, at: number): string {
  const start = text.lastIndexOf('\n', at - 1) + 1
  const end = text.indexOf('\n', at)
  const line = text.slice(start, end < 0 ? undefined : end)
  const name = line.slice(0, Math.max(at - start + 3, line.search(/\d|\.{2}|…|\s{2}|$/)))
  return plain(name).replace(/[^\p{L}]/gu, '')
}

const LEVEL_RANK = { danger: 0, ask: 1, info: 2 }

/** Aynı maddeyi bir kez, en uzun ve en kesin eşleşmesiyle bırakır. */
function tidy(found: Match[], keyOf: (m: Match) => string | number = (m) => m.item.id): Match[] {
  const kept = found.filter(
    (m) =>
      !found.some(
        (o) =>
          o !== m &&
          !o.similar &&
          o.start <= m.start &&
          o.end >= m.end &&
          o.end - o.start > m.end - m.start &&
          (m.approved || !o.approved) &&
          isStricterOrEqual(o.level, m.level),
      ),
  )
  const byItem = new Map<string | number, Match>()
  for (const m of kept) {
    const prev = byItem.get(keyOf(m))
    // Onaysız eşleşme onaylının arkasında kaybolmaz.
    const better =
      !prev || (prev.similar && !m.similar) || (prev.approved && !m.approved && !m.similar) ||
      (prev.item !== m.item && LEVEL_RANK[m.level] < LEVEL_RANK[prev.level])
    if (better) byItem.set(keyOf(m), m)
  }
  return [...byItem.values()].sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.start - b.start)
}
