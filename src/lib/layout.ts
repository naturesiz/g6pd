import type { RawLine } from './paddle.worker'

interface Piece extends RawLine {
  left: number
  right: number
  middle: number
  height: number
}

/** Aynı satırdaki parçaları soldan sağa, satırları yukarıdan aşağı dizer. Eğik fotoğrafta ve yan yana sütunlarda da çalışır. */
export function inReadingOrder(lines: RawLine[]): RawLine[][] {
  const slopes = lines
    .filter(({ box: [a, b, , d] }) => b![0] - a![0] > 2 * Math.abs(d![1] - a![1]))
    .map(({ box: [a, b] }) => Math.atan2(b![1] - a![1], b![0] - a![0]))
    .sort((a, b) => a - b)
  const angle = slopes[slopes.length >> 1] ?? 0
  const [cos, sin] = [Math.cos(-angle), Math.sin(-angle)]

  const pieces: Piece[] = lines
    .filter((l) => l.text.trim())
    .map((l) => {
      const xs = l.box.map(([x, y]) => x * cos - y * sin)
      const ys = l.box.map(([x, y]) => x * sin + y * cos)
      const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
      return { ...l, left: Math.min(...xs), right: Math.max(...xs), middle: (top + bottom) / 2, height: bottom - top }
    })
    .sort((a, b) => a.middle - b.middle)

  // Aynı hizadaki parçalar bir satırdır; araları çok açıksa ayrı sütundadırlar.
  const rows: Piece[][] = []
  for (const p of pieces) {
    const row = rows.findLast((r) => {
      const other = r.at(-1)!
      return Math.abs(other.middle - p.middle) < 0.5 * Math.min(other.height, p.height)
    })
    if (row) row.push(p)
    else rows.push([p])
  }
  const segments = rows.flatMap((row) => {
    row.sort((a, b) => a.left - b.left)
    const parts: Piece[][] = []
    for (const p of row) {
      const last = parts.at(-1)?.at(-1)
      if (last && p.left - last.right < 2.5 * Math.max(last.height, p.height)) parts.at(-1)!.push(p)
      else parts.push([p])
    }
    return parts
  })

  // Alt alta gelen satırlar birlikte okunur, yandaki sütun araya girmez.
  const columns: Piece[][][] = []
  for (const s of segments) {
    const [left, right, first] = [s[0]!.left, s.at(-1)!.right, s[0]!]
    const column = columns.find((c) => {
      const above = c.at(-1)!
      const [l, r, a] = [above[0]!.left, above.at(-1)!.right, above[0]!]
      const shared = Math.min(right, r) - Math.max(left, l)
      return (
        shared > 0.4 * Math.min(right - left, r - l) &&
        first.middle - a.middle < 2 * Math.max(first.height, a.height)
      )
    })
    if (column) column.push(s)
    else columns.push([s])
  }
  return columns.flat()
}
