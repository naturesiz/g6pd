import type { Report } from './check'
import { check } from './data'
import type { CheckEntry } from './history'
import type { Reading } from './ocr'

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
