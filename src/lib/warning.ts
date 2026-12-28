import type { Item } from './list'
import { plain } from './normalize'

/** Prospektüste ya da pakette G6PD eksikliğinden söz eden cümle */
export interface Warning {
  /** danger: kullanmayın diyor. ask: yalnız söz ediyor. */
  level: 'danger' | 'ask'
  start: number
  end: number
  sentence: string
}

/** Uyarı, listedeki maddeler gibi kart olarak gösterilir. */
export const WARNING_ITEM: Item = {
  id: 'g6pd-uyarisi',
  category: 'uyarı',
  name: 'G6PD uyarısı',
  nameEn: 'G6PD warning',
  level: 'danger',
  scope: 'all',
  message: 'Bu yazı G6PD eksikliğinden söz ediyor. Doktora veya eczacıya sormadan kullanma.',
  note: '',
  sourcesDisagree: false,
  sources: [],
  names: ['G6PD uyarısı'],
  brands: [],
}

// Okuyucu G ile 6'yı, D ile O ve 0'ı karıştırabiliyor. Aralara boşluk ya da tire girebilir.
const NAMES = new RegExp(
  [
    String.raw`(?<![a-z0-9])[g6][ -]?6[ -]?p[ -]?[do0](h)?(?![a-ce-z0-9])`,
    String.raw`(glu[ck]o[sz][a-z]*|dextrose)[\s-]*[6gb][\s-]*(ph?|f)os(ph?|f)[a-z]*[\s-]*d[a-z]{0,3}[iy]?h?[iy]?drog[a-z]*`,
    String.raw`\bfa[vw]i[sz]m[a-z]*`,
    '蚕豆病|蚕豆症|蠶豆症|蠶豆病|そら豆中毒|ソラマメ中毒|잠두중독',
    String.raw`(葡萄糖|グルコース|ク.?ルコース|포도당)[\s-]*6[\s-]*(磷酸|リン酸|인산)`,
  ].join('|'),
  'g',
)

const FORBIDS = new RegExp(
  [
    String.raw`kullanmayin|kullanilmamal|kullanilmaz|kullanmamal|kontrendike|kontraendike|almayin|verilmemel|uygulanmamal`,
    String.raw`contra-?\s?indi[ck]|kontraindi[kz]|do not (use|take|give)|must not|should not|not be (used|given|taken)|avoid`,
    String.raw`ne (pas|jamais|doit pas|doivent pas)|n.?utilisez (pas|jamais)|ne prenez (pas|jamais)|no (use|tome|debe|deben|utilice|administrar)`,
    String.raw`non (usi|prenda|deve|devono|usare|prendere)|nicht (an|ein|ver)\w*|darf nicht|durfen nicht`,
    '禁用|禁忌|不得|不宜|忌用|使用しない|投与しない|服用しない|금기|투여하지|복용하지|사용하지',
  ].join('|'),
)

/** Kullanma talimatlarının bölüm başlıkları; maddeler başlığın altında tek tek yazılır. */
const SECTIONS =
  /(durum\w*|halle\w*)\s+(kullanmayiniz|dikkatli\s+kullaniniz)|(do not|don.t) (use|take)\b[^.]{0,40}\bif\b|warnings and precautions|contraindications/g

// Okuyucu madde imini yıldız, tire ya da tek harf olarak yazabiliyor.
const BREAK = String.raw`[.!?;](?=\s|$)|[。•●▪]|\n\s*\n|\n\s*[*+«°eo–-](?=\s)`

const MAX_SENTENCE = 260
const SECTION_REACH = 1800

/** Sade yazı ile asıl metin arasında yer eşlemesi */
function flatten(text: string) {
  let flat = ''
  const at: number[] = []
  let i = 0
  for (const char of text) {
    for (const c of plain(char)) {
      flat += c
      at.push(i)
    }
    i += char.length
  }
  at.push(text.length)
  return { flat, at }
}

export function findWarning(text: string): Warning | undefined {
  const { flat, at } = flatten(text)
  let first: Warning | undefined
  for (const m of flat.matchAll(NAMES)) {
    const from = m.index
    const to = from + m[0].length
    const before = flat.slice(Math.max(0, from - MAX_SENTENCE / 2), from)
    const after = flat.slice(to, to + MAX_SENTENCE / 2)
    // Nokta, madde imi ya da boş satır cümleyi bitirir; satır sonu bitirmez.
    const open = Math.max(...[...before.matchAll(new RegExp(BREAK, 'g'))].map((x) => x.index + x[0].length), 0)
    const close = after.search(new RegExp(BREAK))
    const start = from - before.length + open
    const end = to + (close < 0 ? after.length : close)

    const sections = [...flat.slice(Math.max(0, from - SECTION_REACH), from).matchAll(SECTIONS)]
    const section = sections.at(-1)?.[0] ?? ''
    const forbids =
      FORBIDS.test(flat.slice(start, end)) || /kullanmayiniz|(do not|don.t)|contraindications/.test(section)
    const warning: Warning = {
      level: forbids ? 'danger' : 'ask',
      start: at[from]!,
      end: at[to]!,
      sentence: text.slice(at[start]!, at[end]!).replace(/\s+/g, ' ').replace(/^[\s*•-]+|[\s,]+$/g, ''),
    }
    if (forbids) return warning
    first ??= warning
  }
  return first
}
