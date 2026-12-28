import type { Match, Report } from './check'
import { check } from './data'
import type { CheckEntry } from './history'
import type { Reading } from './ocr'
import type { Clip } from './spot'

interface Content extends Pick<CheckEntry, 'typed' | 'complete' | 'product' | 'script'> {
  photos: { reading?: Reading }[]
}

/** Asya yazılarında eksik okuma fark edilemez; fotoğraf varken sonuç en iyi "kontrol bitmedi" olur. */
export const isAsianPhoto = ({ script, photos }: Pick<Content, 'script' | 'photos'>) =>
  script !== 'latin' && photos.length > 0

export const textOf = ({ photos, typed }: Pick<Content, 'photos' | 'typed'>) =>
  [...photos.map((p) => p.reading?.text ?? ''), typed].filter((t) => t.trim()).join('\n\n')

export function reportOf(content: Content, approved: string[]): Report {
  const asian = isAsianPhoto(content)
  return check(textOf(content), {
    readable: content.photos.every((p) => (asian ? p.reading?.readable : p.reading?.clear)),
    complete: content.complete && !asian,
    product: content.product,
    approved: new Set(approved),
  })
}

/** Eşleşen kelimenin fotoğraftan kesilmiş resmi. Aynı madde bir fotoğrafta birkaç yerde yazabilir. */
export function clipOf(match: Match, photos: { reading?: Reading; clips?: Clip[] }[]): string | undefined {
  let at = 0
  let other: string | undefined
  for (const { reading, clips = [] } of photos) {
    if (!reading?.text.trim()) continue
    const same = clips.filter((c) => c.items.includes(match.item.id))
    const exact = same.find((c) => at + c.start === match.start)
    if (exact) return exact.url
    other ??= same[0]?.url
    at += reading.text.length + 2
  }
  return other
}

/**
 * Fark edilen kelimelerin yüzde kaçı net okundu? Okuyucunun hiç görmediği yazı bu orana girmez,
 * bu yüzden yüksek bir oran etiketin tamamının okunduğunu göstermez.
 */
export function readRate(photos: { reading?: Reading }[]): number | undefined {
  let good = 0
  let total = 0
  for (const { reading } of photos) {
    good += reading?.good ?? 0
    total += reading?.total ?? 0
  }
  // Yalnız barkodu okunan fotoğrafta yazı oranı yoktur.
  if (!total && photos.some((p) => p.reading?.text.startsWith('Barkod '))) return
  return total ? Math.min(100, Math.floor((100 * good) / total)) : 0
}
