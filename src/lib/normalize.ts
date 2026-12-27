/** Küçük harf, aksansız, yalnız harf ve rakam. "Sülfadiazin" -> "sulfadiazin" */
export function plain(text: string): string {
  return text
    .replace(/[İIı]/g, 'i')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

/**
 * Fotoğraf okumada sık karışan harfleri tek harfe indirger (l/1/ı, 0/o, 5/s, rn/m).
 * Liste ve okunan metin aynı işlemden geçtiği için "BAKIA" ile "BAKLA" eşleşir.
 */
export function skeleton(text: string): string {
  return plain(text)
    .replace(/[l1|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/5/g, 's')
    .replace(/8/g, 'b')
    .replace(/rn/g, 'm')
}

export interface Token {
  raw: string
  key: string
  start: number
  end: number
}

export function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  for (const m of text.matchAll(/[\p{L}\p{N}\p{M}|]+/gu)) {
    const key = skeleton(m[0])
    if (key) tokens.push({ raw: m[0], key, start: m.index, end: m.index + m[0].length })
  }
  return tokens
}

/** Sınırlı düzenleme uzaklığı. Sınır aşılırsa max + 1 döner. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const value = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost)
      row.push(value)
      if (value < best) best = value
    }
    if (best > max) return max + 1
    prev = row
  }
  return prev[b.length]!
}
