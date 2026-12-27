import { hasHeading } from './check'
import { CJK, endsCjkIngredients, foldCjk } from './cjk'
import { plain, skeleton } from './normalize'

export interface Line {
  text: string
  /** Satırdaki kelimelerin harf sayısına göre ağırlıklı güveni, 0-100 */
  confidence: number
}

/** İçindekiler bölümünden sonra gelen başlıklar */
const AFTER =
  /\b(traces?|trazas|iz miktarda|eser miktarda|may contain|peut contenir|puede contener|kann spuren|conserver|conservar|store|storage|saklama|besin|nutrition\w*|nutriti\w*|nahrwert\w*|energi\w*|enerji|uretici|best before)\b/

const MIN_CONFIDENCE = 72
const MAX_LINES = 25

/**
 * Fotoğrafın geneli okunsa da içindekilerde tek bulanık satır riskli bir maddeyi gizleyebilir.
 * Gerçek örnek: "farine de fèves" satırı "fine de ves" diye okunmuştu.
 */
export function ingredientsAreClear(lines: Line[]): boolean {
  const start = lines.findIndex((l) => hasHeading(l.text))
  // Başlık yoksa bulanıklık değil eksiklik vardır; onu kontrol adımı yakalar.
  if (start < 0) return true
  for (let i = start; i < Math.min(lines.length, start + MAX_LINES); i++) {
    const { text, confidence } = lines[i]!
    if (i > start && (AFTER.test(plain(text)) || endsCjkIngredients(text))) break
    if ((text.match(/\p{L}/gu) ?? []).length >= (CJK.test(text) ? 5 : 10) && confidence < MIN_CONFIDENCE) return false
  }
  return true
}

/** Bir okumada güvenle görülen, ama diğer okumanın yazısında hiç geçmeyen kelimelerin sayısı */
export function missedWords(sure: string[], text: string): number {
  const compact = (t: string) =>
    (CJK.test(t) ? foldCjk(t).key : skeleton(t)).replace(/[^\p{L}\p{N}]/gu, '')
  const seen = compact(text)
  const words = new Set(sure.map(compact).filter((w) => w.length >= (CJK.test(w) ? 2 : 5)))
  return [...words].filter((w) => !seen.includes(w)).length
}
